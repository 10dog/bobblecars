// Room rules for online play. Used by server.mjs (local) and worker.mjs (Cloudflare).
// --- Room management ---
const CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
// How long a player who lost their connection keeps their seat. HOLD_MS in the environment shortens it for testing.
export const HOLD_MS = Number(globalThis.process?.env?.HOLD_MS) || 60_000;
export const QUIET_MS = 20_000; // a player's screen pings every 5s, so this long without a word means the line is dead
const MAX_TURNS = 1000, MAX_POWERS = 8; // log limits: turns in a match, power-ups a side can play in one turn
const VENUES = ['stadium', 'park', 'indoor', 'cage', 'winter'];
export const rooms = new Map();
let nextId = 1, asks = 0;
const randomBytes = n => crypto.getRandomValues(new Uint8Array(n));
const makeToken = () => [...randomBytes(16)].map(b => b.toString(16).padStart(2, '0')).join('');

// held: null, or { until, timer } while the player's connection is lost and their seat is being kept.
export function newClient(ws = null) {
  return { id: nextId++, name: 'Player', seat: -1, ready: false, room: null, ws, token: null, held: null, heard: Date.now() };
}

function makeCode() {
  for (let n = 0; n < 40; n++) {
    let c = '';
    const b = randomBytes(4);
    for (let i = 0; i < 4; i++) c += CHARS[b[i] % CHARS.length];
    if (!rooms.has(c)) return c;
  }
  return String(Date.now()).slice(-4);
}

// Everything kept in a room comes from strangers, so only plain, short values get in.
const word = (v, or) => String(v || or).slice(0, 24);
const cleanPool = pool => Array.isArray(pool) ? pool.slice(0, 64).map(k => word(k, '')) : null;
const cleanPlan = plan => [0, 1, 2, 3].map(i => {
  const p = Array.isArray(plan) ? plan[i] : null;
  return Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]) ? [p[0], p[1]] : null;
});
const cleanSpot = at => Object.fromEntries(['x', 'y', 'a', 'i', 'team'].filter(k => Number.isFinite(at?.[k])).map(k => [k, at[k]]));

const isSeated = c => c.seat === 0 || c.seat === 1;
const sidePlayers = (r, s) => [...r.clients].filter(c => c.seat === s);
const seatedPlayers = r => [...r.clients].filter(isSeated);
const hostOf = r => [...r.clients].find(c => c.id === r.host);
const cpuSide = r => sidePlayers(r, 0).length === 0 ? 0 : sidePlayers(r, 1).length === 0 ? 1 : -1;
// The side a message is about, or -1 if this client has no say there. The host also speaks for the computer's side.
function sideFor(r, client, side) {
  const s = side === 0 || side === 1 ? side : client.seat;
  return (s === 0 || s === 1) && (client.seat === s || (client.id === r.host && sidePlayers(r, s).length === 0)) ? s : -1;
}

const newEntry = turn => ({ turn, powers: [], plans: null });
// planTurn is the turn being planned; it goes up by one at each launch. kicks and entry are the match log:
// physics is deterministic, so match_start plus these rebuild the match exactly. ask: the need_bot still unanswered.
const freshMatch = () => ({
  forms: [null, null], plans: new Map(), skips: new Set(), botPlan: null, ask: 0,
  planTurn: 1, start: null, kicks: [], entry: newEntry(1),
});

function roomView(r) {
  return {
    type: 'room',
    code: r.code,
    host: r.host,
    mode: r.mode,
    bot: r.bot,
    venue: r.venue,
    pool: r.pool ? [...r.pool] : null,
    clubs: [...r.clubs],
    kits: [...r.kits],
    phase: r.phase,
    players: [...r.clients].map(c => ({
      id: c.id, name: c.name, seat: c.seat, ready: c.ready,
      ...(c.held ? { away: true, until: Math.max(0, c.held.until - Date.now()) } : {}),
    })),
  };
}

function tell(c, msg) { if (!c.held) c.ws.send(msg); }
function broadcast(r, msg, exceptId = null) {
  for (const c of r.clients) if (c.id !== exceptId) tell(c, msg);
}

function release(c) {
  clearTimeout(c.held?.timer);
  c.held = c.room = c.token = null;
  c.seat = -1;
}

function toLobby(r) {
  r.phase = 'lobby';
  Object.assign(r, freshMatch());
  for (const c of r.clients) {
    c.ready = false;
    if (c.held) { r.clients.delete(c); release(c); } // seats are only kept during a match
  }
}

// Makes sure the host is someone who is here. Says whether it changed.
function pickHost(r) {
  const host = hostOf(r), next = [...r.clients].find(c => !c.held);
  if ((host && !host.held) || !next) return false;
  r.host = next.id;
  return true;
}

// Someone new, or newly back, is running the computer's side: ask again for whatever it still owes.
function askHost(r) {
  const s = cpuSide(r), host = hostOf(r);
  if (r.phase !== 'match' || s < 0 || !host || host.held) return;
  r.ask = 0;
  // Only the clients know if a goal went in, so this can also arrive mid-play. They ignore it then.
  if (!r.forms[s] && kickoffDue(r)) tell(host, { type: 'need_form', side: s });
  tryLaunch(r);
}
const kickoffDue = r => !r.kicks.length || r.kicks.at(-1).turns.length > 0;

// The skip vote counts seated players who are here.
function tallySkips(r) {
  if (!r.skips.size) return;
  const seated = seatedPlayers(r).filter(c => !c.held), count = seated.filter(c => r.skips.has(c.id)).length;
  broadcast(r, { type: 'replay_skip', count, total: seated.length });
  if (count && count >= seated.length) {
    r.skips.clear();
    broadcast(r, { type: 'replay_done' });
  }
}

// Leaving on purpose, or not coming back in time.
export function leaveRoom(client) {
  const r = client.room;
  if (!r) return;
  const quit = r.phase === 'match' && isSeated(client);
  r.clients.delete(client);
  release(client);
  if (quit) {
    toLobby(r);
    broadcast(r, { type: 'opp_left', name: client.name });
  }
  if (r.clients.size === 0) { rooms.delete(r.code); return; }
  const moved = pickHost(r);
  broadcast(r, roomView(r));
  if (moved) askHost(r);
}

// A lost connection. Mid-match the player keeps their seat, and their place in the order that decides who owns which cars.
export function dropClient(client) {
  const r = client.room;
  if (!r || client.held) return;
  if (r.phase !== 'match' || !isSeated(client)) { leaveRoom(client); return; }
  client.held = { until: Date.now() + HOLD_MS, timer: setTimeout(() => leaveRoom(client), HOLD_MS) };
  client.held.timer.unref?.();
  broadcast(r, { type: 'player_dropped', id: client.id, name: client.name, side: client.seat, until: HOLD_MS });
  const moved = pickHost(r);
  broadcast(r, roomView(r));
  tallySkips(r);
  if (moved) askHost(r);
}

// Wifi that dies without closing the socket. Call this every few seconds. Only mid-match: a tab left in the background of a lobby pings rarely and is fine.
// The socket is closed too, so a screen that was only asleep notices and comes straight back.
export function dropQuiet() {
  const late = Date.now() - QUIET_MS;
  for (const r of [...rooms.values()]) if (r.phase === 'match') for (const c of [...r.clients]) if ((isSeated(c) || c.id === r.host) && !c.held && c.heard < late) { dropClient(c); try { c.ws.close?.(); } catch {} }
}

// Everything a returning player needs to rebuild the match. The other side's arrows stay secret: only who is locked in is shown.
function resumeFor(r, client, voting) {
  const kicks = r.kicks.map(k => ({ forms: k.forms, turns: [...k.turns] })), here = seatedPlayers(r).filter(c => !c.held);
  if (kicks.length && r.entry.powers.length) kicks.at(-1).turns.push(r.entry);
  const mates = isSeated(client) ? sidePlayers(r, client.seat).filter(c => c !== client && r.plans.has(c.id)) : [];
  return {
    type: 'resume', start: r.start, kicks, forms: r.forms.map(Boolean), turn: r.planTurn,
    plan: r.plans.get(client.id) || null,
    locked: [...r.plans.keys()],
    mates: mates.map(c => ({ id: c.id, turn: r.planTurn, plan: r.plans.get(c.id) })),
    ...(voting ? { skips: { count: here.filter(c => r.skips.has(c.id)).length, total: here.length } } : {}),
  };
}

function rejoin(client, msg) {
  const token = String(msg.token || ''), fail = (text, more) => client.ws.send({ type: 'rejoin_failed', text, ...more });
  if (client.room && client.token !== token) leaveRoom(client);
  const r = rooms.get(String(msg.code || '').trim().toUpperCase());
  const old = token && r && [...r.clients].find(c => c.token === token);
  if (!old) { fail('That match is over'); return; }
  const wasHeld = !!old.held;
  if (old !== client) {
    if (msg.soft && !wasHeld) { fail('That match is open in another tab', { live: true }); return; }
    const { id, name, seat, ready } = old, ws = old.ws;
    release(old);
    old.id = nextId++;
    Object.assign(client, { id, name, seat, ready, token, room: r });
    r.clients = new Set([...r.clients].map(c => c === old ? client : c));
    if (!wasHeld) { ws.send({ type: 'replaced' }); ws.close?.(); }
  }
  pickHost(r);
  client.ws.send({ type: 'you', id: client.id, token });
  // Coming back means missing the replay, so it counts as a vote to skip it.
  const voting = r.phase === 'match' && isSeated(client) && [...r.skips].some(id => id !== client.id);
  if (r.phase === 'match' && isSeated(client)) r.skips.add(client.id);
  if (r.phase === 'match') client.ws.send(resumeFor(r, client, voting));
  if (wasHeld) broadcast(r, { type: 'player_back', id: client.id, name: client.name, side: client.seat }, client.id);
  broadcast(r, roomView(r));
  if (voting) tallySkips(r);
  if (r.host === client.id) askHost(r);
}

// Shows a player's arrows to teammates only. The other side never gets them before launch.
function showMates(r, client, turn, plan) {
  for (const c of sidePlayers(r, client.seat)) if (c !== client) tell(c, { type: 'mate_plan', id: client.id, turn, plan });
}

function tryLaunch(r) {
  const seated = seatedPlayers(r);
  if (!seated.length || !seated.every(c => r.plans.has(c.id))) return;
  const cpu = cpuSide(r);
  if (cpu >= 0 && !r.botPlan) {
    const host = hostOf(r);
    if (!r.ask && host && !host.held) { r.ask = ++asks; tell(host, { type: 'need_bot', turn: r.planTurn, side: cpu, ask: r.ask }); }
    return;
  }
  const merged = [[null, null, null, null], [null, null, null, null]];
  for (const s of [0, 1]) {
    const list = sidePlayers(r, s);
    if (list.length === 0) {
      merged[s] = r.botPlan;
    } else {
      list.forEach((c, idx) => {
        const p = r.plans.get(c.id);
        const cars = list.length === 1 ? [0, 1, 2, 3] : (idx === 0 ? [0, 1] : [2, 3]);
        for (const i of cars) merged[s][i] = p[i];
      });
    }
  }
  const turn = r.planTurn;
  r.entry.plans = merged;
  r.kicks.at(-1).turns.push(r.entry);
  r.planTurn = turn + 1;
  r.entry = newEntry(r.planTurn);
  r.plans = new Map();
  r.skips.clear();
  dropBot(r);
  broadcast(r, { type: 'launch', turn, plans: merged });
}
// The computer's plan was for a position or a set of plans that no longer stands.
function dropBot(r) { r.botPlan = null; r.ask = 0; }

export function handleMsg(client, msg) {
  const { type } = msg || {};
  client.heard = Date.now();
  if (type === 'ping') { client.ws.send({ type: 'pong' }); return; }
  if (client.held) return;
  if (type === 'rejoin') { rejoin(client, msg); return; }

  if (type === 'create') {
    leaveRoom(client);
    const want = typeof msg.code === 'string' ? msg.code.trim().toUpperCase() : '';
    const code = /^[A-Z0-9]{4}$/.test(want) && !rooms.has(want) ? want : makeCode();
    client.name = String(msg.name || 'Player 1').slice(0, 18);
    client.seat = -1;
    client.ready = false;
    client.token = makeToken();
    const club0 = word(msg.club, 'van');
    const club1 = club0 === 'bus' ? 'van' : 'bus';
    const r = {
      code, host: client.id, mode: word(msg.mode, 'qualifier'), bot: 'normal',
      venue: VENUES.includes(msg.venue) ? msg.venue : VENUES[0],
      pool: cleanPool(msg.pool), clubs: [club0, club1], kits: [0, 0], phase: 'lobby', clients: new Set([client]),
      ...freshMatch(),
    };
    rooms.set(code, r);
    client.room = r;
    client.ws.send({ type: 'you', id: client.id, token: client.token });
    broadcast(r, roomView(r));
    return;
  }

  if (type === 'join') {
    const code = String(msg.code || '').trim().toUpperCase();
    const r = rooms.get(code);
    if (!r) { client.ws.send({ type: 'err', text: `Room ${code || '????'} not found` }); return; }
    if (r.phase !== 'lobby') { client.ws.send({ type: 'err', text: 'Match already in progress' }); return; }
    if (r.clients.size >= 4) { client.ws.send({ type: 'err', text: 'Room is full' }); return; }
    leaveRoom(client);
    client.name = String(msg.name || `Player ${r.clients.size + 1}`).slice(0, 18);
    client.seat = -1;
    client.ready = false;
    client.token = makeToken();
    r.clients.add(client);
    client.room = r;
    client.ws.send({ type: 'you', id: client.id, token: client.token });
    broadcast(r, roomView(r));
    return;
  }

  const r = client.room;
  if (!r) return;

  if (type === 'leave') { leaveRoom(client); return; }

  if (type === 'seat' && r.phase === 'lobby') {
    const want = msg.side === 0 ? 0 : msg.side === 1 ? 1 : -1;
    if (want !== -1 && client.seat !== want && sidePlayers(r, want).length >= 2) {
      client.ws.send({ type: 'err', text: 'That side already has 2 players' });
      return;
    }
    client.seat = want;
    client.ready = false;
    broadcast(r, roomView(r));
    return;
  }

  if (type === 'club' && r.phase === 'lobby') {
    const s = msg.side === 1 ? 1 : 0;
    const want = word(msg.club, r.clubs[s]);
    if ((client.seat === s || client.id === r.host) && want !== r.clubs[1 - s]) {
      r.clubs[s] = want;
      r.kits[s] = 0;
      broadcast(r, roomView(r));
    }
    return;
  }

  if (type === 'kit' && r.phase === 'lobby') {
    const s = msg.side === 1 ? 1 : 0;
    if (client.seat === s || client.id === r.host) {
      r.kits[s] = msg.away ? 1 : 0;
      broadcast(r, roomView(r));
    }
    return;
  }

  if (type === 'mode' && r.phase === 'lobby' && client.id === r.host) {
    r.mode = word(msg.mode, r.mode);
    broadcast(r, roomView(r));
    return;
  }

  if (type === 'bot' && r.phase === 'lobby' && client.id === r.host) {
    r.bot = word(msg.level, r.bot);
    broadcast(r, roomView(r));
    return;
  }

  if (type === 'pool' && r.phase === 'lobby' && client.id === r.host) {
    r.pool = cleanPool(msg.pool);
    broadcast(r, roomView(r));
    return;
  }

  if (type === 'venue' && r.phase === 'lobby' && client.id === r.host) {
    if (!VENUES.includes(msg.venue)) return;
    r.venue = msg.venue;
    broadcast(r, roomView(r));
    return;
  }

  if (type === 'ready' && r.phase === 'lobby') {
    client.ready = !!msg.ready;
    broadcast(r, roomView(r));
    return;
  }

  if (type === 'start' && r.phase === 'lobby' && client.id === r.host) {
    const s0 = sidePlayers(r, 0), s1 = sidePlayers(r, 1);
    if (s0.length === 0 && s1.length === 0) {
      client.ws.send({ type: 'err', text: 'At least one player must join Left or Right' });
      return;
    }
    r.phase = 'match';
    Object.assign(r, freshMatch());
    const seed = new DataView(randomBytes(4).buffer).getUint32(0);
    const atk = randomBytes(1)[0] & 1;
    const buildSeat = list => list.map((c, idx) => ({
      id: c.id,
      name: c.name,
      cars: list.length === 1 ? [0, 1, 2, 3] : (idx === 0 ? [0, 1] : [2, 3]),
    }));
    r.start = {
      type: 'match_start',
      seed,
      atk,
      mode: r.mode,
      bot: r.bot,
      venue: r.venue,
      pool: r.pool ? [...r.pool] : null,
      clubs: [...r.clubs],
      kits: [...r.kits],
      seats: [buildSeat(s0), buildSeat(s1)],
    };
    broadcast(r, r.start);
    return;
  }

  if (type === 'form' && r.phase === 'match') {
    const s = sideFor(r, client, msg.side);
    if (s < 0 || !kickoffDue(r)) return; // a repeat of the last one must not count towards the next kickoff
    if (msg.kick !== undefined && Number(msg.kick) !== r.kicks.length) return;
    r.forms[s] = word(msg.form, 'zone');
    broadcast(r, { type: 'opp_form', side: s }, client.id);
    if (r.forms[0] && r.forms[1]) {
      const forms = [...r.forms];
      r.forms = [null, null];
      r.plans = new Map();
      r.skips = new Set();
      dropBot(r);
      r.kicks.push({ forms, turns: [] });
      broadcast(r, { type: 'kickoff', forms, kick: r.kicks.length - 1 });
    }
    return;
  }

  if (type === 'power' && r.phase === 'match') {
    const s = sideFor(r, client, msg.side), { kind } = msg, { turn, powers } = r.entry;
    if (s < 0 || typeof kind !== 'string' || !kind || kind.length > 24) return;
    // Once a turn has launched every screen drops its late power-ups, so the room and the log do too.
    if (Number(msg.turn) !== turn || powers.filter(p => p.side === s).length >= MAX_POWERS) return;
    let unlocked = false;
    for (const c of sidePlayers(r, 1 - s)) {
      if (r.plans.delete(c.id)) unlocked = true;
    }
    const at = cleanSpot(msg.at);
    powers.push({ side: s, kind, at });
    dropBot(r);
    broadcast(r, { type: 'power', side: s, kind, at, turn, unlocked });
    tryLaunch(r); // everyone may still be locked in, with the computer's plan to work out again
    return;
  }

  if (type === 'aim' && r.phase === 'match' && isSeated(client)) {
    showMates(r, client, Number(msg.turn || 0), cleanPlan(msg.plan));
    return;
  }

  if (type === 'plan' && r.phase === 'match' && isSeated(client)) {
    const turn = Number(msg.turn);
    if (turn !== r.planTurn || turn > MAX_TURNS || !r.kicks.length) return;
    const plan = cleanPlan(msg.plan);
    r.plans.set(client.id, plan);
    showMates(r, client, turn, plan);
    broadcast(r, { type: 'player_ready', id: client.id, name: client.name, side: client.seat, turn }, client.id);
    tryLaunch(r);
    return;
  }

  // Too late once the turn has launched: planTurn has moved on, and the launch message is already on its way.
  if (type === 'unready' && r.phase === 'match') {
    if (Number(msg.turn) !== r.planTurn || !r.plans.delete(client.id)) return;
    dropBot(r);
    broadcast(r, { type: 'player_unready', id: client.id, side: client.seat, turn: r.planTurn });
    return;
  }

  if (type === 'bot_plan' && r.phase === 'match' && client.id === r.host) {
    // Only an answer to the question still open. ask tells a slow answer to an earlier one apart.
    if (Number(msg.turn) !== r.planTurn || !r.ask || (msg.ask !== undefined && msg.ask !== r.ask)) return;
    r.botPlan = cleanPlan(msg.plan);
    tryLaunch(r);
    return;
  }

  if (type === 'replay_skip' && r.phase === 'match' && isSeated(client)) {
    r.skips.add(client.id);
    tallySkips(r);
    return;
  }

  if (type === 'lobby' && client.id === r.host) {
    toLobby(r);
    broadcast(r, roomView(r));
  }
}
