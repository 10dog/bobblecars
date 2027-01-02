// Debug panel: hitboxes, forecast, live TUNE sliders, and turn redo tools (D key).
import { TUNE, AX, AY, DEEP, ROUND, padOf, POWERS, PIECE, HALF, postsOf, conesOf } from './rules.js';
import { TAU } from './bots.js';
import { CLUBS } from './cars.js';
import { flat, P, px, line } from './stage.js';

export const DBG = { on: false, boxes: true, forecast: true, paths: true, freeze: false, move: false, speed: 1, key: '', guess: null, trail: [], hits: [], text: '' };
const flatDeg = (x, y) => { const [u, v] = flat(x, y); return (Math.atan2(-v, u) * 180 / Math.PI + 360) % 360; };
const deg = (x, y) => `${Math.round(flatDeg(x, y) * 10) / 10}°`;

export function debugReset() { DBG.key = ''; DBG.guess = null; DBG.trail = []; DBG.hits = []; }
export function debugHit(d, m) { DBG.hits.push({ ...d, av: [d.a.vx, d.a.vy], bv: [d.b.vx, d.b.vy], a: d.a, b: d.b, t: m.t }); if (DBG.hits.length > 40) DBG.hits.shift(); }
export function debugTrail(m) { const n = DBG.trail.length; if (!n || m.t - DBG.trail[n - 1].t > .025) DBG.trail.push({ t: m.t, at: m.all.map(b => [b.x, b.y, b.z]) }); }

export function debugGuess(m, plans) {
  const key = JSON.stringify([TUNE, plans, m.fields, m.fx, m.home, m.all.map(b => [b.x, b.y, b.r, b.ghost, b.late, b.nos, b.handbrake, b.honk, b.magnet])]); if (key === DBG.key) return; DBG.key = key;
  const c = m.clone(), path = []; let first = null; c.say = (k, d) => { if (k === 'knock' && d.ball && !first) first = { ...d, bv: [d.b.vx, d.b.vy] }; }; c.launch(plans);
  for (let i = 0, end = false; !end && i < 1000; i++) { if (i % 3 === 0) path.push(c.all.map(b => [b.x, b.y, b.z])); end = c.step(); } DBG.guess = { path, first, scored: c.scored };
}

const at = (x, y, z = 0) => P(x, y, z);
const drawLoop = (g, pts, c, shut = true, w = 1) => pts.forEach((p, i) => { if (i || shut) line(g, at(...pts.at(i - 1)), at(...p), w, c); });
const drawCircle = (g, x, y, r, c, z = 0, w = 1) => drawLoop(g, Array.from({ length: 32 }, (_, i) => [x + Math.cos(i / 32 * TAU) * r, y + Math.sin(i / 32 * TAU) * r, z]), c, true, w);
const drawDot = (g, x, y, w, c) => { px(g, x - 1, y - 1, w + 2, w + 2, '#14181c'); px(g, x, y, w, w, c); };

// Shared hitbox overlay used by both Training's Hitboxes toggle and the D debug panel.
export function drawHitboxes(g, m, colour) {
  const p = padOf(m.fx.bumpers), W1 = '#73bed3', GOAL_W = m.goalW;
  for (const s of [-1, 1]) {
    drawLoop(g, [[-AX + ROUND, AY * s], [AX - ROUND, AY * s]], W1, false);
    drawLoop(g, [[AX * s, -AY + ROUND], [AX * s, -GOAL_W], [(AX + DEEP) * s, -GOAL_W], [(AX + DEEP) * s, GOAL_W], [AX * s, GOAL_W], [AX * s, AY - ROUND]], W1, false);
    for (const q of [-1, 1]) {
      const c = (u, w) => [s * (AX - ROUND + u), q * (AY - ROUND + w)];
      drawLoop(g, Array.from({ length: 9 }, (_, i) => c(Math.cos(i / 8 * TAU / 4) * ROUND, Math.sin(i / 8 * TAU / 4) * ROUND)), W1, false);
      drawLoop(g, [-1, 1].map(k => c((p.face + k * p.half) * HALF, (p.face - k * p.half) * HALF)), '#e8c170', false, 2);
    }
  }
  for (const [x, y] of postsOf(GOAL_W)) drawCircle(g, x, y, 4, '#e8c170', 0, 2);
  for (const bx of m.boxes) drawCircle(g, bx.x, bx.y, 19, '#e8c170');
  for (const f of m.fields) {
    const q = PIECE[f.kind], c = Math.cos(f.a || 0), s = Math.sin(f.a || 0);
    if (f.kind === 'cones') conesOf(f).forEach(([x, y], i) => { if (!(f.down >> i & 1)) drawCircle(g, x, y, q.cone, '#e8c170', 0, 2); });
    else if (q.hx) drawLoop(g, [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [f.x + i * q.hx * c - j * q.hy * s, f.y + i * q.hx * s + j * q.hy * c]), '#e8c170', true, 2);
    else drawCircle(g, f.x, f.y, q.r, '#e8c170', 0, 2);
    if (f.kind === 'boost') line(g, at(f.x, f.y), at(f.x + c * 60, f.y + s * 60), 2, '#e8c170');
  }
  const tint = i => i === m.all.length - 1 ? '#ffffff' : colour(m.all[i].team);
  m.all.forEach((b, i) => {
    drawCircle(g, b.x, b.y, b.r, tint(i), b.z, 2);
    const [cx, cy] = at(b.x, b.y, b.z);
    drawDot(g, cx - 1, cy - 1, 3, '#ebede9');
    if (Math.hypot(b.vx, b.vy) > 5) line(g, [cx, cy], at(b.x + b.vx * .2, b.y + b.vy * .2, b.z), 2, '#a8ca58');
  });
}

// Training's forecast: outlined dots for the ball and moving cars, plus a crisp end ring.
export function forecastDraw(g, m, plans, colour) {
  debugGuess(m, plans); const { path, scored } = DBG.guess, last = m.all.length - 1;
  m.all.forEach((b, i) => {
    const pts = path.map(f => f[i]), end = pts.at(-1), ball = i === last;
    if (Math.max(...pts.map(p => Math.hypot(p[0] - b.x, p[1] - b.y))) < 2) return;
    const c = ball ? scored === null ? '#ffffff' : '#8ef07a' : colour(b.team), w = ball ? 4 : 3;
    pts.forEach((p, n) => { if (n % (ball ? 2 : 3) === 0) { const [x, y] = at(...p); drawDot(g, x - (w >> 1), y - (w >> 1), w, c); } });
    drawCircle(g, end[0], end[1], b.r, c, end[2], ball ? 2 : 1);
  });
}

const offText = d => { const o = Math.round(d.off * 10) / 10; return Math.abs(o) < .5 ? 'dead centre' : `${Math.abs(o)} off centre`; };
export function debugDraw(g, m, plans, phase, who, sel, colour) {
  const mine = phase === 'plan', shown = mine ? [0, 1].map(t => t === who ? plans[t] : []) : plans;
  if (mine || phase === 'show') debugGuess(m, shown);
  if (DBG.boxes) drawHitboxes(g, m, colour);
  const tint = i => i === m.all.length - 1 ? '#ebede9' : colour(m.all[i].team);
  if (DBG.guess && DBG.forecast) m.all.forEach((b, i) => {
    const a = DBG.guess.path.map(f => f[i]);
    if (Math.hypot(a.at(-1)[0] - a[0][0], a.at(-1)[1] - a[0][1]) > 1) {
      for (const p of a) { const [x, y] = at(...p); drawDot(g, x - 1, y - 1, 2, tint(i)); }
      drawCircle(g, a.at(-1)[0], a.at(-1)[1], b.r, tint(i));
    }
  });
  if (!mine && DBG.paths) m.all.forEach((b, i) => drawLoop(g, DBG.trail.map(f => f.at[i]), tint(i), false, 2));
  for (const d of mine || !DBG.paths ? [] : DBG.hits) {
    line(g, at(d.x - d.nx * 14, d.y - d.ny * 14), at(d.x + d.nx * 14, d.y + d.ny * 14), 2, '#df84a5');
    const [hx, hy] = at(d.x, d.y); drawDot(g, hx - 2, hy - 2, 4, '#df84a5');
  }
  const out = [`Car r: ${m.bobbles[0].r}  ·  Ball r: ${m.ball.r}`];
  const a = sel && plans[sel.team][sel.i], f = DBG.guess?.first, name = b => b.ball ? 'Ball' : `P${b.team + 1} #${b.i + 1}`;
  if (mine) {
    if (a) out.push(`Aim ${name(sel)}: ${deg(...a)} · ${Math.round(Math.hypot(...a) * 100)}%`);
    out.push(f ? `Hit: ${name(f.a)} (${offText(f)}) -> ${deg(...f.bv)}` : 'Hit: none');
    if (DBG.guess?.scored != null) out.push('Result: GOAL');
  } else {
    out.push(`Time ${m.t.toFixed(2)}s · Ball ${Math.round(Math.hypot(m.ball.vx, m.ball.vy))}/s @ ${deg(m.ball.vx, m.ball.vy)}`);
    for (const d of DBG.hits.slice(-3)) out.push(`${d.t.toFixed(2)}s ${name(d.a)} > ${name(d.b)}: ${offText(d)} -> ${deg(...d.bv)}`);
  }
  DBG.text = out.join('\n');
}

const TUNE0 = JSON.parse(JSON.stringify(TUNE));
const SLIDERS = {
  Cars: [
    ['Launch speed', 'launch', 100, 1200, 10, 'How fast a car sets off with a full-length arrow.'],
    ['Hitbox size', 'bobble.r', 8, 35, .5, 'Collision circle radius for cars.'],
    ['Weight', 'bobble.mass', .2, 4, .1, 'Heavier cars knock the ball and other cars further.'],
    ['Air drag', 'bobble.drag', 0, 4, .05, 'Slows fast cars the most.'],
    ['Floor friction', 'bobble.rub', 0, 200, 5, 'Constant braking friction; higher stops cars cleanly.'],
    ['Wall bounce', 'bobble.bounce', 0, 1.2, .01, 'Speed kept off a wall.']],
  Ball: [
    ['Hitbox size', 'ball.r', 6, 35, .5, 'Ball radius (visuals scale to match).'],
    ['Weight', 'ball.mass', .1, 3, .02, 'Lighter ball flies further when struck.'],
    ['Air drag', 'ball.drag', 0, 4, .02, 'Slows a fast ball the most.'],
    ['Floor friction', 'ball.rub', 0, 200, 2, 'Constant rolling friction on the turf.'],
    ['Wall bounce', 'ball.bounce', 0, 1.2, .01, 'Speed kept off a wall.']],
  Hits: [
    ['Bounciness', 'hit', 1, 2.4, .05, 'Collision restitution. 2 is perfectly elastic.'],
    ['Spin: grip', 'spin.grip', 0, 1, .05, 'How much an off-centre hit spins the ball.'],
    ['Spin: curve', 'spin.curve', 0, .08, .005, 'How much spin bends the ball as it rolls.'],
    ['Spin: walls', 'spin.wall', 0, 1, .05, 'How much spin deflects wall and pad rebounds.'],
    ['Spin: fade', 'spin.fade', 0, 4, .1, 'How quickly spin decays.'],
    ['Pad width', 'pad.wide', 10, 90, 1, 'Corner bumper width.'],
    ['Pad thickness', 'pad.out', 2, 60, 1, 'How far corner bumpers stick into the pitch.'],
    ['Pad height', 'pad.tall', 10, 90, 1, 'Height of corner bumpers.'],
    ['Pad pop', 'pad.pop', 0, 400, 4, 'Minimum pop distance off a corner bumper.'],
    ['Pad bounce', 'pad.back', 0, 1.5, .05, 'Extra rebound kept from a hard hit.'],
    ['Pad top speed', 'pad.top', 100, 1200, 10, 'Speed cap off a corner bumper.']],
  Powers: [
    ['Boost: min', 'boost.least', 100, 1200, 10, 'Minimum speed leaving a Boost pad.'],
    ['Boost: mult', 'boost.times', 1, 4, .1, 'Speed multiplier on a Boost pad.'],
    ['Boost: max', 'boost.top', 200, 1600, 10, 'Maximum speed leaving a Boost pad.'],
    ['Big Lad: size', 'bighead.r', 15, 45, .5, 'Big Lad car hitbox radius.'],
    ['Big Lad: weight', 'bighead.mass', .5, 5, .1, 'Big Lad mass.'],
    ['Big Lad: speed', 'bighead.launch', .2, 1.5, .05, 'Big Lad launch speed multiplier.'],
    ['Big Lad: kick', 'bighead.kick', 1, 3, .05, 'Extra speed on the ball when Big Lad hits it.'],
    ['Beach Ball: size', 'beach.r', 10, 50, .5, 'Beach Ball radius.'],
    ['Beach Ball: weight', 'beach.mass', .1, 2, .05, 'Beach Ball mass.'],
    ['Big pads: width', 'pad.bigWide', 10, 110, 1, 'Big Bumpers width.'],
    ['Big pads: thick', 'pad.bigOut', 2, 80, 1, 'Big Bumpers thickness.'],
    ['Big pads: pop', 'pad.bigPop', 0, 500, 5, 'Big Bumpers minimum pop distance.'],
    ['Big pads: bounce', 'pad.bigBack', 0, 1.5, .05, 'Big Bumpers rebound multiplier.'],
    ['Big pads: top', 'pad.bigTop', 100, 1400, 10, 'Big Bumpers speed cap.'],
    ['Gravity', 'grav', 100, 1200, 10, 'Gravity for Ramp and Beach Ball airtime.']],
  Timing: [
    ['Aim time', 'planTime', 5, 60, 1, 'Turn planning clock in seconds.'],
    ['Max turn time', 'longest', 2, 15, .5, 'Hard cap on a rolling turn.'],
    ['Turns per crate', 'boxEvery.0', 1, 6, 1, 'Turns between supply crate drops.']],
};

const tuneAt = (p, o = TUNE) => p.split('.').reduce((a, k) => a[k], o);
const tuneSet = (p, v) => { const k = p.split('.'), last = k.pop(); k.reduce((a, q) => a[q], TUNE)[last] = v; };
const tuneAll = Object.values(SLIDERS).flat();
export const tuned = () => Object.fromEntries(tuneAll.filter(s => tuneAt(s[1]) !== tuneAt(s[1], TUNE0)).map(s => [s[1], tuneAt(s[1])]));
try { const old = JSON.parse(localStorage.headknockTune || '{}'); for (const [, p, lo, hi] of tuneAll) if (typeof old[p] === 'number' && old[p] >= lo && old[p] <= hi) tuneSet(p, old[p]); } catch {}

export function tunePanel(el, game) {
  const pill = (k, t, tip, on = DBG[k]) => `<button type="button" class="dpill" data-c="${k}" aria-pressed="${!!on}" data-tip="${tip}">${t}</button>`;
  const tabs = ['Test', ...Object.keys(SLIDERS), 'Replays'];
  const tab = t => {
    DBG.tab = t;
    el.querySelectorAll('[data-tab]').forEach(b => b.setAttribute('aria-pressed', b.dataset.tab === t));
    el.querySelectorAll('section').forEach(s => s.hidden = s.dataset.in !== t);
    const body = el.querySelector('.dbody'); if (body) body.scrollTop = 0;
    if (t === 'Replays') viewerList();
  };
  el.innerHTML = `<div class="dhead"><b>Debug</b><div class="dacts"><button data-do="again" data-tip="Replay this turn from the start (R)">Redo</button><button data-do="shut" title="Close (D)">✕</button></div></div>
  <div class="tabs">${tabs.map(t => `<button data-tab="${t}">${t}</button>`).join('')}</div>
  <div class="dbody">
    <section data-in="Test">
      <div class="dgrid">
        ${pill('boxes', 'Hitboxes', 'Show true collision circles, walls, posts, and velocity vectors.')}
        ${pill('forecast', 'Forecast', 'Show predicted paths if opponents stay still.')}
        ${pill('paths', 'Real paths', 'Show actual trails and pink collision ticks during play.')}
        ${pill('topdown', 'Top-Down', 'Switch between normal angled view and flat top-down 2D view.', game.topDown?.())}
        ${pill('move', 'Drag any', 'Drag any car or the ball directly on the pitch.')}
        ${pill('freeze', 'Stop clock', 'Freeze the turn planning timer.')}
      </div>
      <div class="dblock">
        <span class="dlbl">Speed</span>
        <div class="dchips">${[1, .5, .25, .1].map(s => `<button type="button" data-spd="${s}" aria-pressed="${DBG.speed === s}">${s}x</button>`).join('')}</div>
      </div>
      <div class="dblock">
        <span class="dlbl">Give power-up</span>
        <select aria-label="Give yourself a power-up"><option value="">Choose item…</option>${Object.entries(POWERS).map(([k, p]) => `<option value="${k}">${p.name}</option>`).join('')}</select>
      </div>
      <div class="dblock">
        <span class="dlbl">Live readout</span>
        <pre id="dbg"></pre>
      </div>
    </section>
    ${Object.entries(SLIDERS).map(([h, l]) => `<section data-in="${h}" class="dsliders">` + l.map(([n, p, lo, hi, st, tip]) => `<div class="dsrow" data-tip="${tip}"><div class="dsmeta"><span>${n}</span><button type="button" class="dsval" data-reset-one="${p}" title="Click to reset to default"></button></div><input type="range" data-p="${p}" min="${lo}" max="${hi}" step="${st}"></div>`).join('') + '</section>').join('')}
    <section data-in="Replays"></section>
  </div>
  <div class="dfoot"><button data-do="reset" data-tip="Reset all physics sliders to defaults.">Reset all</button><button data-do="copy" id="dcopy" data-tip="Copy changed TUNE values as JSON.">No changes</button></div>`;

  const tip = $tip(); let soon;
  const say = (r, ms) => {
    clearTimeout(soon);
    if (!r) { tip.hidden = true; return; }
    soon = setTimeout(() => {
      if (!r.isConnected) return;
      const b = r.getBoundingClientRect(), p = el.getBoundingClientRect();
      tip.textContent = r.dataset.tip; tip.hidden = false;
      const under = p.left < 240;
      tip.style.left = (under ? 10 : p.left - tip.offsetWidth - 8) + 'px';
      tip.style.top = Math.max(6, Math.min(innerHeight - tip.offsetHeight - 6, under ? b.top - tip.offsetHeight - 6 : b.top - 4)) + 'px';
    }, ms);
  };
  let row = null;
  el.onpointerover = e => { const r = e.target.closest('[data-tip]'); if (r === row) return; row = r; tip.hidden = true; say(r, e.pointerType === 'mouse' ? 450 : 0); };
  el.onpointerleave = () => { row = null; say(null); };
  el.querySelector('.dbody').onscroll = () => say(null);

  const show = () => {
    el.querySelectorAll('[data-p]').forEach(i => {
      const v = tuneAt(i.dataset.p), def = tuneAt(i.dataset.p, TUNE0);
      i.value = v;
      const wrap = i.closest('.dsrow'), val = wrap.querySelector('.dsval');
      val.textContent = v;
      wrap.classList.toggle('off', v !== def);
    });
    const t = tuned(), n = Object.keys(t).length;
    const cp = el.querySelector('#dcopy');
    if (cp) { cp.textContent = n ? `Copy ${n} change${n > 1 ? 's' : ''}` : 'No changes'; cp.disabled = !n; }
    try { localStorage.headknockTune = JSON.stringify(t); } catch {}
    game.changed();
  };
  el.oninput = e => {
    const i = e.target;
    if (i.dataset.p) { tuneSet(i.dataset.p, +i.value); show(); }
  };
  el.onchange = e => {
    if (e.target.tagName === 'SELECT' && e.target.value) { game.give(e.target.value); e.target.value = ''; }
    e.target.blur();
  };
  el.onclick = e => {
    const n = e.target.closest('[data-tab]'); if (n) { tab(n.dataset.tab); n.blur(); return; }
    const one = e.target.closest('[data-reset-one]');
    if (one) { const p = one.dataset.resetOne; tuneSet(p, tuneAt(p, TUNE0)); show(); one.blur(); return; }
    const pBtn = e.target.closest('[data-c]');
    if (pBtn) {
      const k = pBtn.dataset.c;
      if (k === 'topdown') { const next = !game.topDown?.(); game.setTopDown?.(next); pBtn.setAttribute('aria-pressed', next); }
      else { DBG[k] = !DBG[k]; pBtn.setAttribute('aria-pressed', DBG[k]); }
      pBtn.blur(); return;
    }
    const spd = e.target.closest('[data-spd]');
    if (spd) {
      DBG.speed = +spd.dataset.spd;
      el.querySelectorAll('[data-spd]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.spd === DBG.speed));
      spd.blur(); return;
    }
    const b = e.target.closest('[data-do]'); if (!b) return;
    const d = b.dataset.do; b.blur();
    if (d === 'again') game.again();
    if (d === 'shut') game.shut();
    if (d === 'reset') { for (const s of tuneAll) tuneSet(s[1], tuneAt(s[1], TUNE0)); show(); }
    if (d === 'copy') {
      const txt = JSON.stringify(tuned(), null, 2);
      navigator.clipboard?.writeText(txt).catch(() => {});
      b.textContent = 'Copied!'; setTimeout(show, 900);
    }
  };
  viewerInit(el.querySelector('[data-in=Replays]'), game.theatre);
  tab(DBG.tab && tabs.includes(DBG.tab) ? DBG.tab : 'Test'); show();
}

// --- Replay viewer: the Replays tab. game.js lends it the stage (theatre); this side is the controls and the camera.
// V: { box, th, log, turns, n: turn shown, film, play, speed, loop, cam, at/look: where the camera is easing to, orbit: free camera }
let V = null;
const CAMS = { normal: 'Normal', ball: 'Ball', left: 'Left goal', right: 'Right goal', side: 'Low side', free: 'Free' }, SPEEDS = [1, .5, .25];
const when = t => new Date(t).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }), code = k => CLUBS[k]?.code || '???', num = n => Number(n) || 0;
function viewerInit(box, th) {
  V = { box, th, turns: null, play: true, speed: 1, loop: false, cam: 'normal' };
  box.onclick = e => { const b = e.target.closest('[data-v]'); if (!b) return; e.stopPropagation(); b.blur(); viewerDo(b.dataset.v, b.dataset.k); };
  box.oninput = e => { e.stopPropagation(); if (e.target.type !== 'range') return; V.play = false; V.cut = true; V.th.seek(+e.target.value); viewerShow(); };
  box.onchange = e => { e.stopPropagation(); if (e.target.tagName === 'SELECT') viewerTurn(+e.target.value); if (e.target.type === 'checkbox') V.loop = e.target.checked; e.target.blur(); };
}
function viewerList() {
  if (V.turns) return; const list = V.th.list(), no = V.th.blocked;
  V.box.innerHTML = `<p class="note">${no || (list.length ? 'Your latest matches on this device.' : 'No matches saved yet. Play one and it shows up here.')}</p>` + list.map((e, i) => `<button class="match" data-v="open" data-k="${i}" ${no ? 'disabled' : ''}><b>${code(e.log.clubs[0])} ${num(e.score?.[0])}–${num(e.score?.[1])} ${code(e.log.clubs[1])}</b><span>${num(e.turns)} turns · ${when(num(e.at))}${e.done ? '' : ' · unfinished'}${e.edited ? ' · debug tools used' : ''}</span></button>`).join('');
  V.list = list;
}
function viewerOpen(entry) {
  const read = V.th.open(entry.log); if (!read) { V.box.querySelector('.note').textContent = V.th.blocked || 'That match could not be read.'; return; }
  const off = entry.score && read.score.join() !== entry.score.join();
  Object.assign(V, { log: entry.log, turns: read.turns, play: true }); addViewerInput(true);
  const name = t => `Turn ${t.n}${t.goal !== null ? ` · Goal ${code(entry.log.clubs[t.goal])} ${t.score.join('–')}` : t.save ? ` · Save ${code(entry.log.clubs[t.save.team])}` : ''}`, row = l => `<div class="btns">${l.join('')}</div>`, btn = (v, t, k = '') => `<button data-v="${v}" data-k="${k}">${t}</button>`;
  V.box.innerHTML = `${row([btn('list', 'All matches'), btn('hide', 'Hide panel (H)')])}<p class="note"><b>${code(entry.log.clubs[0])} ${read.score.join('–')} ${code(entry.log.clubs[1])}</b>${off ? `<br>Plays out differently from the ${entry.score.map(num).join('–')} on record: the rules or tuning have changed since.` : ''}</p>
  <select aria-label="Turn">${read.turns.map((t, i) => `<option value="${i}">${name(t)}</option>`).join('')}</select>
  ${row([btn('turn', '◀ Turn', -1), btn('turn', 'Turn ▶', 1), btn('key', 'Next goal / save')])}
  <input type="range" min="0" step=".01" aria-label="Time in this turn"><output class="time"></output>
  ${row([btn('play', ''), btn('step', '−1 frame', -1), btn('step', '+1 frame', 1)])}
  <h4>Speed</h4>${row(SPEEDS.map(s => btn('speed', s + 'x', s)))}<h4>Camera</h4>${row(Object.entries(CAMS).map(([k, t]) => btn('cam', t, k)))}
  <label class="check"><input type="checkbox" ${V.loop ? 'checked' : ''}>Loop this turn</label>
  <p class="note">Drag to look around, Shift-drag to slide, wheel to zoom. Space plays, ← → steps frames, ↑ ↓ change turn, 1–6 pick a camera, H hides everything.</p>`;
  viewerTurn(0);
}
function viewerTurn(n) { V.n = Math.max(0, Math.min(V.turns.length - 1, n)); V.film = V.th.turn(V.turns[V.n]); V.cut = true; const s = V.box.querySelector('select'), r = V.box.querySelector('[type=range]'); s.value = V.n; r.max = V.film.end; viewerShow(); }
function viewerShow() {
  const { box, film } = V, q = s => box.querySelector(s); q('[type=range]').value = film.t; q('.time').textContent = `${film.t.toFixed(2)} / ${film.end.toFixed(2)}s`; q('[data-v=play]').textContent = V.play ? 'Pause' : 'Play';
  for (const b of box.querySelectorAll('[data-v=speed],[data-v=cam]')) b.setAttribute('aria-pressed', b.dataset.k === String(b.dataset.v === 'cam' ? V.cam : V.speed));
}
function viewerDo(v, k) {
  if (v === 'open') return viewerOpen(V.list[k]);
  if (v === 'list') { viewerShut(); return viewerList(); }
  if (v === 'hide') { document.body.classList.toggle('clean'); return; }
  if (v === 'turn') return viewerTurn(V.n + +k);
  if (v === 'key') { const hit = t => t.goal !== null || t.save, n = V.turns.findIndex((t, i) => i > V.n && hit(t)); return viewerTurn(n < 0 ? Math.max(0, V.turns.findIndex(hit)) : n); }
  if (v === 'play') { V.play = !V.play; if (V.play && V.film.t >= V.film.end) V.th.seek(0); }
  if (v === 'step') { V.play = false; V.cut = true; V.th.seek(V.film.t + k / 60); }
  if (v === 'speed') V.speed = +k;
  if (v === 'cam') { if (k === 'free') freeLook(); V.cam = k; V.cut = true; }
  viewerShow();
}
export function viewerKey(k) {
  if (!V?.turns) return false; const n = Object.keys(CAMS)[k - 1];
  if (k === ' ') viewerDo('play'); else if (k === 'ArrowLeft') viewerDo('step', -1); else if (k === 'ArrowRight') viewerDo('step', 1); else if (k === 'ArrowUp') viewerDo('turn', -1); else if (k === 'ArrowDown') viewerDo('turn', 1);
  else if (n) viewerDo('cam', n); else if (/^h$/i.test(k)) viewerDo('hide'); else if (k === 'Escape') { if (document.body.classList.contains('clean')) viewerDo('hide'); else viewerDo('list'); } else return false;
  return true;
}
// Runs once a frame in place of the usual replay clock.
export function viewerTick(dt) {
  const f = V?.film; if (!f) return;
  if (V.play) {
    if (f.t < f.end) { V.th.seek(f.t + dt * V.speed); viewerShow(); }
    else if (V.loop) viewerTurn(V.n); else if (V.n < V.turns.length - 1) viewerTurn(V.n + 1); else { V.play = false; viewerShow(); }
  }
  const { x, y, z } = V.film.m.ball, end = s => ({ at: [s * (AX + DEEP + 70), 82, y * .15], look: [x * .7, 6, y * .7], fov: 44 });
  const to = V.cam === 'ball' ? { at: [x, 95 + z * .5, y + 185], look: [x, 8 + z, y], fov: 38 } : V.cam === 'left' ? end(-1) : V.cam === 'right' ? end(1) : V.cam === 'side' ? { at: [x * .75, 34, AY + 60], look: [x, 10 + z, y], fov: 46 } : V.cam === 'free' ? orbitCam(V.orbit) : null;
  if (to && !V.cut && V.eye && V.cam !== 'free') { const k = 1 - Math.exp(-dt * 6); for (const p of ['at', 'look']) to[p] = to[p].map((v, i) => V.eye[p][i] + (v - V.eye[p][i]) * k); }
  V.eye = to; V.cut = false; V.th.stage.setFree(to);
}
const orbitCam = ({ on: [x, y, z], turn, rise, far, fov }) => ({ at: [x + far * Math.cos(rise) * Math.sin(turn), y + far * Math.sin(rise), z + far * Math.cos(rise) * Math.cos(turn)], look: [x, y, z], fov });
// Free look carries on from whatever the camera is showing now, turning about the spot on the pitch it points at.
function freeLook() {
  if (V.cam === 'free') return; const { at, dir, fov } = V.th.stage.eye(), far = Math.max(60, Math.min(2400, dir[1] < -.02 ? (at[1] - 8) / -dir[1] : 300));
  V.orbit = { on: at.map((v, i) => v + dir[i] * far), turn: Math.atan2(-dir[0], -dir[2]), rise: Math.asin(-dir[1]), far, fov };
}
let grab = null;
const look = {
  pointerdown: e => { grab = { id: e.pointerId, x: e.clientX, y: e.clientY, far: 0, slide: e.shiftKey || e.button > 0 }; e.target.setPointerCapture(e.pointerId); },
  pointermove: e => {
    if (!grab || e.pointerId !== grab.id) return; const dx = e.clientX - grab.x, dy = e.clientY - grab.y; grab.far += Math.abs(dx) + Math.abs(dy); if (grab.far < 5) return; grab.x = e.clientX; grab.y = e.clientY;
    if (V.cam !== 'free') viewerDo('cam', 'free'); const o = V.orbit, c = Math.cos(o.turn), s = Math.sin(o.turn), k = o.far * .0012;
    if (grab.slide) { o.on[0] -= (dx * c + dy * s) * k; o.on[2] -= (dy * c - dx * s) * k; } else { o.turn -= dx * .006; o.rise = Math.max(.02, Math.min(1.54, o.rise + dy * .005)); }
  },
  pointerup: e => { if (grab && grab.far < 5 && document.body.classList.contains('clean')) viewerDo('hide'); grab = null; }, // a plain tap brings the panel back
  pointercancel: () => { grab = null; },
  wheel: e => { e.preventDefault(); if (V.cam !== 'free') viewerDo('cam', 'free'); V.orbit.far = Math.max(30, Math.min(2600, V.orbit.far * Math.exp(e.deltaY * .001))); },
  contextmenu: e => e.preventDefault(),
};
function addViewerInput(on) { const c = V.th.stage.canvas; for (const [k, f] of Object.entries(look)) { c.removeEventListener(k, f); if (on) c.addEventListener(k, f, { passive: false }); } }
// Hands the stage back. Also runs when the whole D panel closes.
export function viewerShut() { if (!V?.turns) return; addViewerInput(false); document.body.classList.remove('clean'); grab = null; V.turns = V.film = V.eye = null; V.cam = 'normal'; V.th.close(); }

export const $tip = () => { let t = document.querySelector('#tip'); if (!t) { t = document.createElement('div'); t.id = 'tip'; t.setAttribute('role', 'tooltip'); document.body.append(t); } t.hidden = true; return t; };
