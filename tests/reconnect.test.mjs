// Dropping out, coming back, changing your mind: rooms.mjs driven directly, then src/net.js on top of it.
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { rooms, newClient, handleMsg, leaveRoom, dropClient, dropQuiet, HOLD_MS, QUIET_MS } from '../rooms.mjs';
import { Net } from '../src/net.js';
import { Match } from '../src/rules.js';

// A player on a pretend socket. got: everything the room sent, as it would arrive.
function player() {
  const got = [], c = newClient({ send: m => got.push(JSON.parse(JSON.stringify(m))) });
  return {
    c, got,
    send: m => handleMsg(c, JSON.parse(JSON.stringify(m))),
    last: type => got.filter(m => m.type === type).at(-1),
    all: type => got.filter(m => m.type === type),
    clear: () => { got.length = 0; },
    drop: () => dropClient(c),
  };
}
const types = p => p.got.map(m => m.type);
const plan = (...v) => [0, 1, 2, 3].map(i => v[i] || null);
const GO = plan([.5, 0], [.4, .1], [.3, -.1], [.2, 0]), BACK = plan([-.5, 0]);

// Seats players on the given sides (-1 is the bench), the first one hosting, and starts.
function room(sides, more = {}) {
  const ps = sides.map(() => player());
  ps[0].send({ type: 'create', name: 'P0', club: 'van', mode: 'qualifier', ...more });
  const { code } = ps[0].last('room');
  ps.slice(1).forEach((p, i) => p.send({ type: 'join', code, name: `P${i + 1}` }));
  ps.forEach((p, i) => p.send({ type: 'seat', side: sides[i] }));
  ps[0].send({ type: 'start' });
  return { ps, code, tokens: ps.map(p => p.last('you').token), r: rooms.get(code) };
}
function kicked(sides) {
  const g = room(sides);
  for (const s of [0, 1]) (g.ps[sides.indexOf(s)] || g.ps[0]).send({ type: 'form', side: s, form: s ? 'zone' : 'forward' });
  assert.ok(g.ps[0].last('kickoff'));
  g.ps.forEach(p => p.clear());
  return g;
}
function rejoin(code, token, more = {}) { const p = player(); p.send({ type: 'rejoin', code, token, ...more }); return p; }
function clocked(t) { mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'] }); t.after(() => { mock.timers.reset(); rooms.clear(); }); }

test('unready takes a plan back until the launch, and tells everyone', () => {
  const { ps: [a, b] } = kicked([0, 1]);
  a.send({ type: 'unready', turn: 1 });
  assert.equal(a.got.length, 0); // nothing to take back
  a.send({ type: 'plan', turn: 1, plan: GO });
  a.send({ type: 'unready', turn: 2 });
  assert.equal(a.last('player_unready'), undefined);
  a.send({ type: 'unready', turn: 1 });
  for (const p of [a, b]) assert.deepEqual(p.last('player_unready'), { type: 'player_unready', id: a.c.id, side: 0, turn: 1 });
  b.send({ type: 'plan', turn: 1, plan: BACK });
  assert.equal(b.last('launch'), undefined);
  a.send({ type: 'plan', turn: 1, plan: plan([.9, 0]) });
  assert.deepEqual(b.last('launch').plans, [plan([.9, 0]), BACK]);

  // After the launch it is too late, and a repeated plan cannot launch the same turn twice
  a.clear();
  a.send({ type: 'unready', turn: 1 });
  a.send({ type: 'plan', turn: 1, plan: GO }); b.send({ type: 'plan', turn: 1, plan: GO });
  assert.deepEqual(a.got, []);
});

test('a line that goes quiet mid-match is treated as a drop, but not in the lobby', t => {
  clocked(t);
  const { ps: [a, b], code, tokens, r } = kicked([0, 1]); const { id } = b.c; let closed = 0; b.c.ws.close = () => { closed++; };
  const wait = () => { for (let n = 0; n <= QUIET_MS; n += 10_000) { mock.timers.tick(10_000); a.send({ type: 'ping' }); dropQuiet(); } };
  mock.timers.tick(QUIET_MS - 1000); b.send({ type: 'ping' }); a.send({ type: 'ping' }); dropQuiet();
  assert.equal(a.last('player_dropped'), undefined); // slow, but still talking
  wait();
  assert.equal(a.last('player_dropped').id, id); assert.equal(closed, 1);
  assert.ok(rejoin(code, tokens[1]).last('resume')); assert.equal(a.last('player_back').id, id);
  a.send({ type: 'lobby' }); wait();
  assert.equal(r.clients.size, 2);
});

test('unready against the computer: a late computer plan never launches alone or gets reused', () => {
  const { ps: [a, b], r } = kicked([0, 0]);
  a.send({ type: 'plan', turn: 1, plan: GO }); b.send({ type: 'plan', turn: 1, plan: GO });
  const first = a.last('need_bot');
  assert.deepEqual([first.turn, first.side], [1, 1]);
  b.send({ type: 'unready', turn: 1 });
  a.send({ type: 'bot_plan', turn: 1, plan: plan([-1, 0]), ask: first.ask });
  assert.equal(a.last('launch'), undefined);
  assert.equal(r.botPlan, null);

  b.send({ type: 'plan', turn: 1, plan: GO });
  const second = a.last('need_bot');
  assert.notEqual(second.ask, first.ask);
  a.send({ type: 'bot_plan', turn: 1, plan: plan([-1, 0]), ask: first.ask }); // slow answer to the first question
  assert.equal(a.last('launch'), undefined);

  // A power-up changes the position, so the computer is asked again
  b.send({ type: 'power', kind: 'nos', at: { i: 2, team: 0 }, turn: 1 });
  const third = a.last('need_bot');
  assert.notEqual(third.ask, second.ask);
  a.send({ type: 'bot_plan', turn: 1, plan: BACK, ask: third.ask });
  assert.deepEqual(a.last('launch').plans[1], BACK);

  a.send({ type: 'bot_plan', turn: 1, plan: BACK }); a.send({ type: 'bot_plan', turn: 2, plan: BACK });
  assert.equal(r.botPlan, null);
  assert.equal(a.all('launch').length, 1);
});

test('a power-up for a turn that has launched, or for the other side, is ignored', () => {
  const { ps: [a, b], r } = kicked([0, 1]);
  b.send({ type: 'plan', turn: 1, plan: BACK });
  a.send({ type: 'power', kind: 'nos', at: { i: 1, team: 0, junk: 'x', x: 'NaN' }, turn: 1 });
  assert.deepEqual(b.last('power'), { type: 'power', side: 0, kind: 'nos', at: { i: 1, team: 0 }, turn: 1, unlocked: true });
  b.send({ type: 'power', side: 0, kind: 'nos', at: {}, turn: 1 });
  a.send({ type: 'power', side: 1, kind: 'nos', at: {}, turn: 1 }); // the host has no say over a side with a player
  a.send({ type: 'power', kind: { big: 1 }, at: {}, turn: 1 });
  a.send({ type: 'power', kind: 'x'.repeat(99), at: {}, turn: 1 });
  a.send({ type: 'plan', turn: 1, plan: GO }); b.send({ type: 'plan', turn: 1, plan: BACK });
  b.send({ type: 'plan', turn: 2, plan: BACK });
  a.send({ type: 'power', kind: 'goo', at: { x: 1, y: 2 }, turn: 1 });
  assert.equal(b.all('power').length, 1);
  assert.equal(r.plans.size, 1); // and it unlocked nobody
  assert.deepEqual(r.kicks[0].turns, [{ turn: 1, powers: [{ side: 0, kind: 'nos', at: { i: 1, team: 0 } }], plans: [GO, BACK] }]);
  for (let i = 0; i < 50; i++) a.send({ type: 'power', kind: 'goo', at: {}, turn: 2 });
  assert.equal(r.entry.powers.length, 8);
});

test('forms: own side only, stale kickoff index rejected, and a repeat after the kickoff does not count for the next one', () => {
  const { ps: [a, b], r } = room([0, 1]);
  b.send({ type: 'form', side: 0, form: 'wall' });
  assert.deepEqual(r.forms, [null, null]);
  a.send({ type: 'form', form: 'forward', kick: 1 }); // wrong kickoff index
  assert.deepEqual(r.forms, [null, null]);
  a.send({ type: 'form', form: 'forward', kick: 0 }); b.send({ type: 'form', form: 'zone', kick: 0 });
  assert.deepEqual(a.last('kickoff').forms, ['forward', 'zone']);
  assert.equal(a.last('kickoff').kick, 0);
  b.send({ type: 'form', form: 'box' });
  assert.deepEqual(r.forms, [null, null]);

  // After turn 1 launches, kickoffDue() is true again, but a stale kick: 0 form must be ignored
  a.send({ type: 'plan', turn: 1, plan: GO }); b.send({ type: 'plan', turn: 1, plan: BACK });
  b.send({ type: 'form', form: 'box', kick: 0 });
  assert.deepEqual(r.forms, [null, null]);
  b.send({ type: 'form', form: 'box', kick: 1 });
  assert.deepEqual(r.forms, [null, 'box']);
});

test('silent benched host times out in dropQuiet and hands over host duties for the CPU side', t => {
  clocked(t);
  const { ps: [host, p1], r } = kicked([-1, 0]);
  let closed = 0; host.c.ws.close = () => { closed++; };
  p1.send({ type: 'plan', turn: 1, plan: GO });
  assert.equal(host.last('need_bot').side, 1);
  p1.clear();
  for (let n = 0; n <= QUIET_MS; n += 5_000) {
    mock.timers.tick(5_000);
    p1.send({ type: 'ping' });
    dropQuiet();
  }
  assert.equal(closed, 1);
  assert.equal(r.host, p1.c.id);
  assert.equal(p1.last('need_bot').side, 1);
});

test('host drop during rest/replay hands over host and asks new host for CPU formation', t => {
  clocked(t);
  const { ps: [a, b], r } = kicked([0, 0]);
  a.send({ type: 'plan', turn: 1, plan: GO }); b.send({ type: 'plan', turn: 1, plan: GO });
  a.send({ type: 'bot_plan', turn: 1, plan: BACK, ask: a.last('need_bot').ask });
  assert.ok(b.last('launch'));
  b.clear();
  // Host drops while clients are in post-goal rest/replay before picking next formations
  a.drop();
  assert.equal(r.host, b.c.id);
  assert.deepEqual(b.last('need_form'), { type: 'need_form', side: 1 });
});

test('plans are cut down to four pairs of numbers', () => {
  const { ps: [a, b] } = kicked([0, 1]);
  a.send({ type: 'plan', turn: 1, plan: [[1, 'x'], [.1, .2, 9], 'hi', { 0: 1, 1: 1 }, [1, 1]] });
  b.send({ type: 'plan', turn: 1, plan: 'nope' });
  assert.deepEqual(b.last('launch').plans, [plan(null, [.1, .2]), plan()]);
});

test('drop and rejoin: same seat, same cars, the whole match so far', t => {
  clocked(t);
  const { ps: [a, b, c], code, tokens } = kicked([0, 0, 1]);
  assert.equal(new Set(tokens).size, 3);
  assert.match(tokens[0], /^[0-9a-f]{32}$/);
  c.send({ type: 'power', kind: 'cones', at: { x: 10, y: 20, a: 0 }, turn: 1 });
  a.send({ type: 'plan', turn: 1, plan: plan([.1, 0], [.2, 0]) });
  b.send({ type: 'plan', turn: 1, plan: plan(null, null, [.3, 0], [.4, 0]) });
  c.send({ type: 'plan', turn: 1, plan: BACK });
  c.send({ type: 'power', kind: 'goo', at: { x: -40, y: 9 }, turn: 2 });
  a.send({ type: 'plan', turn: 2, plan: plan([.7, 0]) }); b.send({ type: 'plan', turn: 2, plan: plan(null, null, [.8, 0]) });
  [a, b, c].forEach(p => p.clear());

  a.drop();
  assert.equal(a.got.length, 0);
  assert.deepEqual(types(b), ['player_dropped', 'room']);
  assert.deepEqual(b.got[0], { type: 'player_dropped', id: a.c.id, name: 'P0', side: 0, until: HOLD_MS });
  assert.deepEqual(b.got[1].players.map(p => [p.id, !!p.away]), [[a.c.id, true], [b.c.id, false], [c.c.id, false]]);
  assert.equal(b.got[1].host, b.c.id);
  mock.timers.tick(HOLD_MS - 1);

  const a2 = rejoin(code, tokens[0]);
  assert.deepEqual(types(a2), ['you', 'resume', 'room']);
  assert.deepEqual(a2.got[0], { type: 'you', id: b.got[0].id, token: tokens[0] });
  const { start, kicks, forms, plan: own, turn, locked, mates, skips } = a2.got[1];
  assert.equal(start.type, 'match_start');
  assert.deepEqual(start.seats.map(s => s.map(p => p.cars)), [[[0, 1], [2, 3]], [[0, 1, 2, 3]]]);
  assert.deepEqual(kicks, [{ forms: ['forward', 'zone'], turns: [
    { turn: 1, powers: [{ side: 1, kind: 'cones', at: { x: 10, y: 20, a: 0 } }], plans: [plan([.1, 0], [.2, 0], [.3, 0], [.4, 0]), BACK] },
    { turn: 2, powers: [{ side: 1, kind: 'goo', at: { x: -40, y: 9 } }], plans: null },
  ] }]);
  assert.deepEqual([forms, own, turn, skips], [[false, false], plan([.7, 0]), 2, undefined]);
  assert.deepEqual(locked, [a2.c.id, b.c.id]);
  assert.deepEqual(mates, [{ id: b.c.id, turn: 2, plan: plan(null, null, [.8, 0]) }]);
  assert.equal(a2.got[2].phase, 'match');
  assert.ok(!a2.got[2].players.some(p => p.away));
  assert.deepEqual(b.last('player_back'), { type: 'player_back', id: a2.c.id, name: 'P0', side: 0 });
  assert.ok(![...b.got, ...c.got].some(m => JSON.stringify(m).includes(tokens[0])));

  // The old hold is over, and the pair still own the cars they started with
  mock.timers.tick(HOLD_MS * 2);
  assert.equal(b.last('opp_left'), undefined);
  a2.send({ type: 'unready', turn: 2 }); a2.send({ type: 'plan', turn: 2, plan: plan([.1, .1], [.1, .1], [.9, .9]) });
  c.send({ type: 'plan', turn: 2, plan: BACK });
  assert.deepEqual(c.last('launch').plans[0], plan([.1, .1], [.1, .1], [.8, 0]));
});

test('a held player who has not locked in blocks the launch; one who has does not', t => {
  clocked(t);
  const { ps: [a, b], code, tokens } = kicked([0, 1]);
  a.send({ type: 'plan', turn: 1, plan: GO });
  a.drop();
  b.send({ type: 'plan', turn: 1, plan: BACK });
  assert.equal(b.last('launch').turn, 1);
  b.send({ type: 'plan', turn: 2, plan: BACK });
  assert.equal(b.all('launch').length, 1);
  const a2 = rejoin(code, tokens[0]);
  assert.deepEqual([a2.last('resume').kicks[0].turns.length, a2.last('resume').turn, a2.last('resume').plan], [1, 2, null]);
  a2.send({ type: 'plan', turn: 2, plan: GO });
  assert.equal(b.last('launch').turn, 2);
});

test('nobody back in time: same as leaving, and everything is cleaned up', t => {
  clocked(t);
  const { ps: [a, b], code, tokens } = kicked([0, 1]);
  a.drop(); a.drop();
  mock.timers.tick(HOLD_MS);
  assert.deepEqual(b.last('opp_left'), { type: 'opp_left', name: 'P0' });
  assert.deepEqual([b.last('room').phase, b.last('room').players.length, b.all('opp_left').length], ['lobby', 1, 1]);
  assert.equal(rejoin(code, tokens[0]).got[0].type, 'rejoin_failed');
  b.drop(); // a lobby drop is a plain leave
  assert.equal(rooms.has(code), false);
});

test('an empty room waits for a held player, then goes', t => {
  clocked(t);
  const one = kicked([0, 1]);
  one.ps[0].drop(); one.ps[1].drop();
  mock.timers.tick(HOLD_MS - 1);
  assert.ok(rooms.has(one.code));
  mock.timers.tick(1);
  assert.ok(!rooms.has(one.code));

  // Bench players and spectators are not held. A deliberate leave is always instant, and lets go of anyone being held.
  const two = kicked([-1, 0, 1]);
  two.ps[0].drop();
  assert.deepEqual(types(two.ps[1]).slice(0, 1), ['room']);
  assert.equal(two.r.host, two.ps[1].c.id);
  two.ps[1].drop();
  two.ps[2].send({ type: 'leave' });
  assert.ok(!rooms.has(two.code));
  assert.equal(two.ps[1].c.held, null);
  mock.timers.tick(HOLD_MS * 2);
  assert.equal(two.ps[1].got.filter(m => m.type === 'opp_left').length, 0);
});

test('going back to the lobby lets go of held players', t => {
  clocked(t);
  const { ps: [a, b], code, tokens, r } = kicked([0, 1]);
  a.drop();
  b.send({ type: 'lobby' });
  assert.deepEqual(b.last('room').players.map(p => p.id), [b.c.id]);
  assert.deepEqual([r.kicks, r.start, a.c.held], [[], null, null]);
  assert.equal(rejoin(code, tokens[0]).got[0].type, 'rejoin_failed');
});

test('rejoin with a bad token or code is refused', () => {
  const { ps: [a], code, tokens } = kicked([0, 1]);
  for (const [c, k] of [[code, 'nope'], [code, undefined], [code, null], ['ZZZZZ', tokens[0]]]) {
    const p = rejoin(c, k);
    assert.deepEqual(types(p), ['rejoin_failed']);
    assert.equal(p.c.room, null);
  }
  assert.equal(a.got.length, 0);
});

test('a live socket: soft asks are refused, others take over', t => {
  clocked(t);
  const { ps: [a, b], code, tokens, r } = kicked([0, 1]);
  const soft = rejoin(code, tokens[0], { soft: true });
  assert.deepEqual([soft.got.length, soft.got[0].type, soft.got[0].live], [1, 'rejoin_failed', true]);
  assert.equal(a.got.length, 0);

  const { id } = a.c, a2 = rejoin(code, tokens[0]);
  assert.deepEqual(types(a), ['replaced']);
  assert.deepEqual(types(a2), ['you', 'resume', 'room']);
  assert.deepEqual([a2.c.id, a2.c.seat, [...r.clients][0] === a2.c], [id, 0, true]);
  assert.equal(b.last('player_back'), undefined); // nobody was told they had gone
  a.drop(); leaveRoom(a.c); a.send({ type: 'plan', turn: 1, plan: GO });
  mock.timers.tick(HOLD_MS * 2);
  assert.deepEqual([r.clients.size, r.plans.size, r.phase], [2, 0, 'match']);
  a2.drop();
  assert.deepEqual(types(rejoin(code, tokens[0], { soft: true })), ['you', 'resume', 'room']);
});

test('rejoining in the lobby gives the seat back without a match', () => {
  const a = player();
  a.send({ type: 'create', name: 'A', club: 'van', mode: 'qualifier' });
  a.send({ type: 'seat', side: 1 }); a.send({ type: 'ready', ready: true });
  const a2 = rejoin(a.last('room').code.toLowerCase(), a.last('you').token);
  assert.deepEqual(types(a2), ['you', 'room']);
  assert.deepEqual(a2.last('room').players, [{ id: a2.c.id, name: 'A', seat: 1, ready: true }]);
});

test('the host drops: someone here takes over the computer', t => {
  clocked(t);
  const { ps: [a, b], code, tokens, r } = kicked([0, 0]);
  a.send({ type: 'plan', turn: 1, plan: GO }); b.send({ type: 'plan', turn: 1, plan: GO });
  assert.equal(b.last('need_bot'), undefined);
  const asked = a.last('need_bot');
  a.drop();
  assert.equal(r.host, b.c.id);
  assert.deepEqual([b.last('need_bot').turn, b.last('need_bot').side], [1, 1]);
  const a2 = rejoin(code, tokens[0]);
  assert.equal(r.host, b.c.id); // it stays with whoever has it
  a2.send({ type: 'bot_plan', turn: 1, plan: BACK, ask: asked.ask });
  assert.equal(b.last('launch'), undefined);
  assert.equal(b.last('need_form'), undefined);
  b.send({ type: 'bot_plan', turn: 1, plan: BACK, ask: b.last('need_bot').ask });
  assert.deepEqual(a2.last('launch').plans, [GO, BACK]);

  // Between kickoffs it is the formation that is missing. The room view naming the new host comes first
  a2.clear(); b.drop();
  assert.deepEqual(types(a2).slice(-2), ['room', 'need_form']);
  assert.deepEqual(a2.last('need_form'), { type: 'need_form', side: 1 });
  a2.send({ type: 'form', side: 1, form: 'box' });
  assert.deepEqual(r.forms, [null, 'box']);
  assert.deepEqual(rejoin(code, tokens[1]).last('resume').forms, [false, true]);
});

test('playing the computer alone: a refresh picks up every question left open', t => {
  clocked(t);
  const { ps: [a], code, tokens } = room([1]);
  a.drop();
  let me = rejoin(code, tokens[0]);
  assert.deepEqual(types(me), ['you', 'resume', 'room', 'need_form']);
  assert.deepEqual([me.last('resume').kicks, me.last('need_form').side, me.last('room').host], [[], 0, me.c.id]);
  me.send({ type: 'form', side: 0, form: 'forward' }); me.send({ type: 'form', form: 'zone' });
  me.send({ type: 'plan', turn: 1, plan: BACK });
  me.drop();
  me = rejoin(code, tokens[0]);
  assert.deepEqual(types(me), ['you', 'resume', 'room', 'need_bot']);
  assert.deepEqual(me.last('resume').plan, BACK);
  me.send({ type: 'bot_plan', turn: 1, plan: GO });
  assert.deepEqual(me.last('launch').plans, [GO, BACK]);
});

test('skipping the replay counts only players who are here', t => {
  clocked(t);
  const { ps: [a, b, c], code, tokens } = kicked([0, 0, 1]);
  for (const p of [a, b, c]) p.send({ type: 'plan', turn: 1, plan: GO });
  a.send({ type: 'replay_skip' });
  c.drop();
  assert.deepEqual(a.last('replay_skip'), { type: 'replay_skip', count: 1, total: 2 });
  const c2 = rejoin(code, tokens[2]);
  assert.deepEqual(c2.last('resume').skips, { count: 2, total: 3 }); // back without a replay to watch
  assert.deepEqual(b.last('replay_skip'), { type: 'replay_skip', count: 2, total: 3 });
  assert.equal(a.last('replay_done'), undefined);
  b.drop();
  assert.deepEqual(a.all('replay_done').length, 1);
});

test('venue: picked at the start or by the host in the lobby, and nothing else gets in', () => {
  const a = player(), b = player();
  a.send({ type: 'create', name: 'A', club: 'van', venue: 'moon' });
  assert.equal(a.last('room').venue, 'stadium');
  b.send({ type: 'join', code: a.last('room').code });
  b.send({ type: 'venue', venue: 'park' }); a.send({ type: 'venue', venue: 'moon' });
  assert.equal(a.last('room').venue, 'stadium');
  a.send({ type: 'venue', venue: 'park' });
  assert.equal(b.last('room').venue, 'park');
  const { ps: [h] } = room([0], { venue: 'park' });
  assert.deepEqual([h.last('room').venue, h.last('match_start').venue], ['park', 'park']);
  h.send({ type: 'venue', venue: 'stadium' });
  assert.equal(h.last('room').venue, 'park');
});

// --- The log against the real physics ---
const play = (m, plans) => { m.launch(plans); while (!m.step()); return m.settle(); };
function rebuild({ start, kicks }) {
  const m = new Match(start.mode, start.seed, start.pool);
  let end = 'goal', open = false; // open: the turn being planned already has power-ups in the log
  for (const k of kicks) {
    end = 'turn';
    m.kickoff(...k.forms);
    for (const t of k.turns) {
      m.startTurn();
      assert.equal(m.turn, t.turn);
      for (const p of t.powers) m.use(p.side, p.at);
      if (t.plans) end = play(m, t.plans); else open = true;
    }
  }
  if (end !== 'goal' && end !== 'end' && !open) m.startTurn();
  return m;
}

test('a match rebuilt from the resume log is exactly the match that was played', t => {
  clocked(t);
  const { ps: [a, second], code, tokens, r } = room([0, 1]);
  let b = second, n = 7, used = 0, goals = 0, kick = true, end = '';
  const rnd = () => (n = n * 16807 % 2147483647) / 2147483647;
  r.start.seed = 12345; // the room rolls its own; pinned so this test always plays the same match
  const m = new Match(r.start.mode, r.start.seed, r.start.pool), forms = [['forward', 'zone'], ['wall', 'spear'], ['twin', 'box']];
  // b loses its connection and has to work out where the match is from what the room sends
  const check = () => {
    b.drop(); b = rejoin(code, tokens[1]);
    const log = b.last('resume'), again = rebuild(log);
    assert.deepEqual([again.score, again.turn, again.hand], [m.score, m.turn, m.hand]);
    assert.deepEqual(again.all, m.all);
    assert.deepEqual({ ...again }, { ...m });
    return log;
  };
  // Everyone charges the ball, more or less
  const charge = side => m.bobbles.filter(q => q.team === side).map(q => { const w = Math.atan2(m.ball.y - q.y, m.ball.x - q.x) + (rnd() - .5) * .6, p = .4 + rnd() * .6; return [Math.cos(w) * p, Math.sin(w) * p]; });
  while (m.turn < 60 && end !== 'end') {
    if (kick) {
      const f = forms[goals % 3];
      a.send({ type: 'form', form: f[0] }); b.send({ type: 'form', form: f[1] });
      m.kickoff(...a.last('kickoff').forms);
    }
    m.startTurn();
    check();
    for (const side of [0, 1]) {
      const kind = m.hand[side]; if (!kind) continue;
      (side ? b : a).send({ type: 'power', kind, at: { x: (rnd() - .5) * 300, y: (rnd() - .5) * 200, a: rnd() * 6, i: 1, team: side }, turn: m.turn });
      const heard = a.last('power');
      if (m.use(heard.side, heard.at)) used++;
    }
    a.send({ type: 'plan', turn: m.turn, plan: charge(0) });
    check();
    b.send({ type: 'plan', turn: m.turn, plan: charge(1) });
    end = play(m, a.last('launch').plans);
    kick = end === 'goal';
    if (kick) { goals++; assert.equal(check().turn, m.turn + 1); }
  }
  check();
  assert.ok(used > 2 && goals > 1, `needs power-ups and goals to mean anything (${used}, ${goals})`);
});

// --- src/net.js ---
const flush = async () => { for (let i = 0; i < 20; i++) await null; };
const shelf = () => { const d = new Map(); return { getItem: k => d.get(k) ?? null, setItem: (k, v) => d.set(k, String(v)), removeItem: k => d.delete(k), d }; };
// A browser with one shared localStorage. Each tab() is a page with its own sessionStorage; cut() pulls the network cable.
function browser() {
  const net = { up: true, sockets: [], deaf: false }, localStorage = shelf();
  class Socket {
    constructor(url) {
      this.url = url; this.readyState = 0; net.sockets.push(this);
      queueMicrotask(() => {
        if (this.readyState) return;
        if (!net.up) { this.readyState = 3; this.onerror?.(); this.onclose?.(); return; }
        this.readyState = 1;
        this.client = newClient({ send: m => { const data = JSON.stringify(m); if (!net.deaf) queueMicrotask(() => { if (this.readyState === 1) this.onmessage?.({ data }); }); }, close: () => queueMicrotask(() => this.close()) });
        this.onopen?.();
      });
    }
    send(d) { if (!net.deaf) handleMsg(this.client, JSON.parse(d)); }
    close() { if (this.readyState > 1) return; this.readyState = 3; if (this.client && !net.deaf) dropClient(this.client); queueMicrotask(() => this.onclose?.()); }
  }
  const location = { protocol: 'https:', host: 'x.test', pathname: '/game/index.html' };
  const tab = (sessionStorage = shelf(), extra = {}) => { const got = [], n = new Net(m => got.push({ ...m, on: n.online, side: n.side }), { WebSocket: Socket, location, sessionStorage, localStorage, ...extra }); return { n, got, sessionStorage, types: () => got.map(m => m.type) }; };
  return { net, tab, localStorage, cut: () => { for (const s of net.sockets) s.close(); } };
}
async function hosting(b, tab = b.tab()) {
  await tab.n.create('Me', 'van', 'qualifier', null, 'park'); await flush();
  tab.n.send({ type: 'seat', side: 0 }); tab.n.send({ type: 'start' }); await flush();
  assert.equal(tab.n.room.phase, 'lobby'); // the room view is from before the start
  tab.got.length = 0;
  return tab;
}

test('net: a lost connection comes back by itself', async t => {
  clocked(t);
  const b = browser(), a = await hosting(b), { id } = a.n;
  assert.equal(b.net.sockets[0].url, `wss://x.test/game/ws?room=${a.n.room.code}`);
  assert.equal(a.n.room.venue, 'park');
  b.net.up = false; b.cut(); await flush();
  assert.deepEqual(a.types(), ['reconnecting']);
  assert.deepEqual([a.n.online, a.n.reconnecting, a.n.side], [true, true, 0]);
  a.n.send({ type: 'lobby' });
  for (let i = 0; i < 8; i++) { mock.timers.tick(5000); await flush(); }
  assert.ok(b.net.sockets.length > 5);
  b.net.up = true;
  mock.timers.tick(5000); await flush();
  assert.deepEqual(a.types(), ['reconnecting', 'resume', 'room', 'need_form']);
  assert.deepEqual([a.n.id, a.n.online, a.n.reconnecting, a.n.room.phase], [id, true, false, 'match']);
  a.n.leave();
  assert.equal(rooms.size, 0);
});

test('net: gives up when the hold is over, or at once when the room says no', async t => {
  clocked(t);
  const b = browser(), a = await hosting(b);
  b.net.up = false; b.cut(); await flush();
  for (let i = 0; i < 130; i++) { mock.timers.tick(500); await flush(); }
  assert.deepEqual(a.got.map(m => [m.type, m.on]), [['reconnecting', true], ['disconnected', false]]);
  assert.equal(a.n.saved(), null);

  b.net.up = true;
  const c = await hosting(b);
  rooms.clear(); b.cut(); await flush();
  assert.deepEqual(c.types(), ['reconnecting', 'disconnected']);
});

test('net: a silent line is dropped in ~10s (2x 5s) and picked up again', async t => {
  clocked(t);
  const b = browser(), a = await hosting(b);
  for (let i = 0; i < 20; i++) { mock.timers.tick(5000); await flush(); }
  assert.deepEqual(a.got, []);
  b.net.deaf = true;
  mock.timers.tick(5000); await flush();
  assert.deepEqual(a.got, []);
  mock.timers.tick(5000); b.net.deaf = false; await flush();
  assert.deepEqual(a.types(), ['reconnecting', 'resume', 'room', 'need_form']); // took over the socket the room still thought was fine
});

test('net: hidden tab pauses miss-counting and wake-up ping detects dead line in 2.5s and cuts backoff', async t => {
  clocked(t);
  const listeners = { doc: {}, win: {} };
  const doc = { hidden: false, addEventListener: (k, fn) => { listeners.doc[k] = fn; } };
  const win = { addEventListener: (k, fn) => { listeners.win[k] = fn; } };
  const b = browser(), a = await hosting(b, b.tab(shelf(), { document: doc, window: win }));

  // Backgrounded tab: even on a deaf line, pings do not trigger false disconnect
  doc.hidden = true;
  b.net.deaf = true;
  for (let i = 0; i < 6; i++) { mock.timers.tick(5000); await flush(); }
  assert.deepEqual(a.got, []);

  // Returning to foreground fires immediate wake-up ping with 2.5s deadline
  doc.hidden = false;
  listeners.doc.visibilitychange();
  mock.timers.tick(2400); await flush();
  assert.deepEqual(a.got, []);
  b.net.up = false; // first reconnect attempt fails immediately and enters backoff wait
  mock.timers.tick(200); await flush();
  assert.deepEqual(a.types(), ['reconnecting']);

  // While in reconnect backoff, coming back online cuts the wait short immediately (without ticking the backoff timer)
  b.net.deaf = false;
  b.net.up = true;
  listeners.win.online();
  await flush();
  assert.deepEqual(a.types(), ['reconnecting', 'resume', 'room', 'need_form']);
  a.n.leave();
});

test('net: failed live resync disconnects cleanly and destroy removes wake listeners', async () => {
  const removed = [];
  const doc = { hidden: false, addEventListener() {}, removeEventListener: k => removed.push(`doc:${k}`) };
  const win = { addEventListener() {}, removeEventListener: k => removed.push(`win:${k}`) };
  const b = browser(), a = await hosting(b, b.tab(shelf(), { document: doc, window: win }));

  // If the room disappears before a live resync, rejoin_failed must emit disconnected instead of hanging
  rooms.clear();
  assert.equal(a.n.resync(), true);
  await flush();
  assert.deepEqual(a.types(), ['disconnected']);

  a.n.destroy();
  assert.deepEqual(removed, ['doc:visibilitychange', 'win:focus', 'win:online']);
});

test('net: leaving is heard by the room and stops the retries', async t => {
  clocked(t);
  const b = browser(), a = await hosting(b), other = b.tab();
  a.n.leave();
  assert.equal(rooms.size, 0);
  assert.deepEqual([a.n.online, a.n.saved(), a.got.length], [false, null, 0]);
  await hosting(b, other);
  b.net.up = false; b.cut(); await flush();
  other.n.leave();
  const tries = b.net.sockets.length;
  for (let i = 0; i < 20; i++) { mock.timers.tick(5000); await flush(); }
  assert.deepEqual([b.net.sockets.length, other.types()], [tries, ['reconnecting']]);
});

test('net: a refreshed or reopened tab gets its seat back, and tabs do not fight', async t => {
  clocked(t);
  const b = browser(), a = await hosting(b), { id, room: { code } } = a.n;
  assert.deepEqual(a.n.saved(), { code });

  // A second tab sees the seat but may not take it, and leaves the saved copy alone
  const spare = b.tab();
  assert.deepEqual(spare.n.saved(), { code });
  assert.equal(await spare.n.resume(), false);
  assert.deepEqual([spare.got, spare.n.online, spare.n.saved()], [[], false, { code }]);

  // Refresh: same sessionStorage, and the old page may still look open
  const fresh = b.tab(a.sessionStorage);
  assert.equal(await fresh.n.resume(), true);
  assert.deepEqual(fresh.types().slice(0, 2), ['resume', 'room']);
  assert.deepEqual([fresh.got[0].on, fresh.got[0].side, fresh.n.id], [true, 0, id]); // ready to use by the time resume is heard
  await flush();
  assert.deepEqual(a.got.map(({ type, text }) => [type, text]), [['disconnected', 'This match was opened in another tab']]);
  assert.equal(a.n.online, false);

  // Closed and opened again: only the shared copy is left
  b.cut(); fresh.n.leave = null; fresh.n.away = null; fresh.n.ws = null;
  b.localStorage.setItem('headknockRoom', JSON.stringify({ code, token: fresh.n.token, t: Date.now() }));
  const reopened = b.tab();
  assert.equal(await reopened.n.resume(), true);

  assert.equal(await b.tab(shelf()).n.resume(), false);
  mock.timers.setTime(Date.now() + 10 * 60000);
  assert.equal(b.tab().n.saved(), null);
  assert.equal(await b.tab().n.resume(), false);
});

test('net: resume and storage never throw', async t => {
  clocked(t);
  const bad = { getItem() { throw Error('blocked'); }, setItem() { throw Error('blocked'); }, removeItem() { throw Error('blocked'); } };
  const n = new Net(() => {}, { sessionStorage: bad, localStorage: bad });
  assert.deepEqual([n.saved(), await n.resume()], [null, false]);
  n.leave();
  const b = browser(), a = await hosting(b);
  b.net.up = false;
  const again = b.tab(a.sessionStorage);
  assert.equal(await again.n.resume(), false);
  assert.ok(again.n.saved()); // the server was only out of reach, so the seat may still be there
});
