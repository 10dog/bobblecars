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

// Training's forecast: a dotted ball line with a ring where it stops, and a fainter line for each car that moves.
export function forecastDraw(g, m, plans, colour) {
  debugGuess(m, plans); const { path, scored } = DBG.guess, last = m.all.length - 1;
  m.all.forEach((b, i) => {
    const pts = path.map(f => f[i]), end = pts.at(-1), ball = i === last; if (Math.max(...pts.map(p => Math.hypot(p[0] - b.x, p[1] - b.y))) < 2) return;
    const c = ball ? scored === null ? '#ffffff' : '#8ef07a' : colour(b.team), w = ball ? 3 : 2; pts.forEach((p, n) => { if (n % (ball ? 2 : 3) === 0) px(g, ...P(...p), w, w, c); });
    for (let n = 0; n < 24; n++) px(g, ...P(end[0] + Math.cos(n / 24 * TAU) * b.r, end[1] + Math.sin(n / 24 * TAU) * b.r, end[2]), w, w, c);
  });
}

const offText = d => { const o = Math.round(d.off * 10) / 10; return Math.abs(o) < .5 ? 'dead centre' : `${Math.abs(o)} off centre`; };
export function debugDraw(g, m, plans, phase, who, sel, colour) {
  const at = (x, y, z = 0) => P(x, y, z), dots = (pts, c, w) => { for (const p of pts) px(g, ...at(...p), w, w, c); };
  const loop = (pts, c, shut = true) => pts.forEach((p, i) => { if (i || shut) line(g, at(...pts.at(i - 1)), at(...p), 1, c); }), circle = (x, y, r, c, z = 0) => loop(Array.from({ length: 28 }, (_, i) => [x + Math.cos(i / 28 * TAU) * r, y + Math.sin(i / 28 * TAU) * r, z]), c);
  const mine = phase === 'plan', shown = mine ? [0, 1].map(t => t === who ? plans[t] : []) : plans; if (mine || phase === 'show') debugGuess(m, shown);
  if (DBG.boxes) {
    const p = padOf(m.fx.bumpers), W1 = '#73bed3', GOAL_W = m.goalW;
    for (const s of [-1, 1]) {
      loop([[-AX + ROUND, AY * s], [AX - ROUND, AY * s]], W1, false);
      loop([[AX * s, -AY + ROUND], [AX * s, -GOAL_W], [(AX + DEEP) * s, -GOAL_W], [(AX + DEEP) * s, GOAL_W], [AX * s, GOAL_W], [AX * s, AY - ROUND]], W1, false);
      for (const q of [-1, 1]) {
        const c = (u, w) => [s * (AX - ROUND + u), q * (AY - ROUND + w)];
        loop(Array.from({ length: 9 }, (_, i) => c(Math.cos(i / 8 * TAU / 4) * ROUND, Math.sin(i / 8 * TAU / 4) * ROUND)), W1, false);
        loop([-1, 1].map(k => c((p.face + k * p.half) * HALF, (p.face - k * p.half) * HALF)), '#e8c170', false);
      }
    }
    for (const [x, y] of postsOf(GOAL_W)) circle(x, y, 4, '#e8c170');
    for (const bx of m.boxes) circle(bx.x, bx.y, 19, '#e8c170');
    for (const f of m.fields) {
      const q = PIECE[f.kind], c = Math.cos(f.a || 0), s = Math.sin(f.a || 0);
      if (f.kind === 'cones') conesOf(f).forEach(([x, y], i) => { if (!(f.down >> i & 1)) circle(x, y, q.cone, '#e8c170'); });
      else if (q.hx) loop([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [f.x + i * q.hx * c - j * q.hy * s, f.y + i * q.hx * s + j * q.hy * c]), '#e8c170');
      else circle(f.x, f.y, q.r, '#e8c170');
      if (f.kind === 'boost') line(g, at(f.x, f.y), at(f.x + c * 60, f.y + s * 60), 1, '#e8c170');
    }
  }
  const tint = i => i === m.all.length - 1 ? '#ebede9' : colour(m.all[i].team);
  if (DBG.guess && DBG.forecast) m.all.forEach((b, i) => { const a = DBG.guess.path.map(f => f[i]); if (Math.hypot(a.at(-1)[0] - a[0][0], a.at(-1)[1] - a[0][1]) > 1) { dots(a, tint(i), 2); circle(a.at(-1)[0], a.at(-1)[1], b.r, tint(i)); } });
  if (!mine && DBG.paths) m.all.forEach((b, i) => loop(DBG.trail.map(f => f.at[i]), tint(i), false));
  for (const d of mine || !DBG.paths ? [] : DBG.hits) { line(g, at(d.x - d.nx * 14, d.y - d.ny * 14), at(d.x + d.nx * 14, d.y + d.ny * 14), 1, '#df84a5'); px(g, ...at(d.x, d.y), 3, 3, '#df84a5'); }
  if (DBG.boxes) m.all.forEach((b, i) => { circle(b.x, b.y, b.r, tint(i), b.z); px(g, ...at(b.x, b.y, b.z), 2, 2, '#ebede9'); if (Math.hypot(b.vx, b.vy) > 5) line(g, at(b.x, b.y, b.z), at(b.x + b.vx * .2, b.y + b.vy * .2, b.z), 1, '#a8ca58'); });
  const out = [`hitbox radius: robot ${m.bobbles[0].r}, ball ${m.ball.r}`, 'angles: 0 right, 90 up'], a = sel && plans[sel.team][sel.i], f = DBG.guess?.first, name = b => b.ball ? 'ball' : `P${b.team + 1} #${b.i + 1}`;
  if (mine) { if (a) out.push(`aim ${name(sel)}: ${deg(...a)}  power ${Math.round(Math.hypot(...a) * 100)}%`); out.push(f ? `forecast: ${name(f.a)} hits ball ${offText(f)}, ball leaves at ${deg(...f.bv)}` : 'forecast: nobody hits the ball', DBG.guess?.scored != null ? 'forecast: GOAL' : '', '(forecast ignores the other team)'); }
  else { out.push(`time ${m.t.toFixed(2)}s  ball ${Math.round(Math.hypot(m.ball.vx, m.ball.vy))}/s at ${deg(m.ball.vx, m.ball.vy)}`); for (const d of DBG.hits.slice(-3)) out.push(`${d.t.toFixed(2)}s ${name(d.a)} > ${name(d.b)}: ${Math.round(d.hit)} hard, ${offText(d)}, leaves at ${deg(...d.bv)}`); }
  DBG.text = out.filter(Boolean).join('\n');
}

const TUNE0 = JSON.parse(JSON.stringify(TUNE));
const SLIDERS = {
  Robots: [
    ['Launch speed', 'launch', 100, 1200, 10, 'How fast a robot sets off with a full-length arrow. Higher means harder hits and longer runs.'],
    ['Hitbox size', 'bobble.r', 8, 35, .5, 'How big the robot is for hitting things. Bigger makes the ball easier to hit and gaps harder to fit through.'],
    ['Weight', 'bobble.mass', .2, 4, .1, 'Heavier robots knock the ball and other robots further, and get pushed back less themselves.'],
    ['Air drag', 'bobble.drag', 0, 4, .05, 'Slows fast robots the most. Higher makes big launches die down sooner.'],
    ['Floor friction', 'bobble.rub', 0, 200, 5, 'Slows robots by the same amount at any speed. Higher makes them stop cleanly instead of creeping along.'],
    ['Wall bounce', 'bobble.bounce', 0, 1.2, .01, 'How much speed is kept off a wall. 0 stops dead, 1 keeps it all, above 1 speeds up.']],
  Ball: [
    ['Hitbox size', 'ball.r', 6, 35, .5, 'How big the ball is. The picture grows too. The whole ball has to cross the line to score.'],
    ['Weight', 'ball.mass', .1, 3, .02, 'A lighter ball flies off faster when hit. A heavy one barely moves and pushes robots back.'],
    ['Air drag', 'ball.drag', 0, 4, .02, 'Slows a fast ball the most. Higher takes the sting out of long shots.'],
    ['Floor friction', 'ball.rub', 0, 200, 2, 'Slows the ball by the same amount at any speed. Higher stops slow rolls sooner, like longer grass.'],
    ['Wall bounce', 'ball.bounce', 0, 1.2, .01, 'How much speed the ball keeps off a wall. 0 stops dead, 1 keeps it all.']],
  Hits: [
    ['Bounciness', 'hit', 1, 2.4, .05, 'How hard things spring apart when they collide. 1 is a dull thud, 2 is a perfect bounce, above 2 adds speed.'],
    ['Pad width', 'pad.wide', 10, 90, 1, 'How wide the corner pads are. Wider catches more shots along the walls.'],
    ['Pad thickness', 'pad.out', 2, 60, 1, 'How far the corner pads stick out into the pitch.'],
    ['Pad height', 'pad.tall', 10, 90, 1, 'How tall the corner pads are. Anything flying higher than this clears them.'],
    ['Pad pop', 'pad.pop', 0, 400, 4, 'How far a gentle touch rolls back out of a corner pad. The pitch is 660 long.'],
    ['Pad bounce', 'pad.back', 0, 1.5, .05, 'How much of a hard hit a corner pad gives back, on top of the pop.'],
    ['Pad top speed', 'pad.top', 100, 1200, 10, 'The fastest a corner pad can throw anything out.'],
    ['Spin: from hits', 'spin.grip', 0, 1, .05, 'How much an off-centre hit spins the ball. 0 is none.'],
    ['Spin: bend', 'spin.curve', 0, .08, .005, 'How much a spinning ball curves as it rolls.'],
    ['Spin: off walls', 'spin.wall', 0, 1, .05, 'How much spin changes the angle the ball leaves a wall or pad.'],
    ['Spin: fade', 'spin.fade', 0, 4, .1, 'How quickly the ball stops spinning.']],
  Powers: [
    ['Boost: minimum', 'boost.least', 100, 1200, 10, 'Boost: the slowest anything leaves it, however slowly it rolled on.'],
    ['Boost: multiply', 'boost.times', 1, 4, .1, 'Boost: how many times faster things leave than they arrived.'],
    ['Boost: maximum', 'boost.top', 200, 1600, 10, 'Boost: the fastest anything can leave it.'],
    ['Big pads: width', 'pad.bigWide', 10, 110, 1, 'Big Bumpers: how wide the corner pads grow.'],
    ['Big pads: thick', 'pad.bigOut', 2, 80, 1, 'Big Bumpers: how far the corner pads grow into the pitch.'],
    ['Big pads: height', 'pad.bigTall', 10, 110, 1, 'Big Bumpers: how tall the corner pads grow.'],
    ['Big pads: pop', 'pad.bigPop', 0, 500, 5, 'Big Bumpers: how far a gentle touch rolls back out.'],
    ['Big pads: bounce', 'pad.bigBack', 0, 1.5, .05, 'Big Bumpers: how much of a hard hit comes back, on top of the pop.'],
    ['Big pads: top speed', 'pad.bigTop', 100, 1400, 10, 'Big Bumpers: the fastest a corner pad can throw anything out.'],
    ['Big Lad: size', 'bighead.r', 15, 45, .5, 'Big Lad: how big that car is for hitting things.'],
    ['Big Lad: weight', 'bighead.mass', .5, 5, .1, 'Big Lad: heavier shoves everything harder.'],
    ['Big Lad: speed', 'bighead.launch', .2, 1.5, .05, 'Big Lad: its launch speed compared with a normal car. 1 is the same.'],
    ['Big Lad: kick', 'bighead.kick', 1, 3, .05, 'Big Lad: extra speed on the ball when it hits it. 1 is none.'],
    ['Beach Ball: size', 'beach.r', 10, 50, .5, 'Beach Ball: how big the ball gets.'],
    ['Beach Ball: weight', 'beach.mass', .1, 2, .05, 'Beach Ball: lighter gets knocked further by every touch.'],
    ['Gravity', 'grav', 100, 1200, 10, 'How fast things fall after a Ramp or a Beach Ball bounce. Lower means longer, higher jumps.']],
  Timing: [
    ['Aim time', 'planTime', 5, 60, 1, 'Seconds you get to line up your moves. Takes effect next turn.'],
    ['Move time limit', 'longest', 2, 15, .5, 'A turn normally ends when everything stops. If something is still rolling after this many seconds, it ends anyway.'],
    ['Turns per box', 'boxEvery.0', 1, 6, 1, 'A new power-up box appears after this many turns. Takes effect after the next box.']],
};

const tuneAt = (p, o = TUNE) => p.split('.').reduce((a, k) => a[k], o);
const tuneSet = (p, v) => { const k = p.split('.'), last = k.pop(); k.reduce((a, q) => a[q], TUNE)[last] = v; };
const tuneAll = Object.values(SLIDERS).flat();
export const tuned = () => Object.fromEntries(tuneAll.filter(s => tuneAt(s[1]) !== tuneAt(s[1], TUNE0)).map(s => [s[1], tuneAt(s[1])]));
try { const old = JSON.parse(localStorage.headknockTune || '{}'); for (const [, p, lo, hi] of tuneAll) if (typeof old[p] === 'number' && old[p] >= lo && old[p] <= hi) tuneSet(p, old[p]); } catch {}

export function tunePanel(el, game) {
  const check = (k, t, tip) => `<label class="check" data-tip="${tip}"><input type="checkbox" data-c="${k}" ${DBG[k] ? 'checked' : ''}>${t}</label>`, tabs = ['Test', ...Object.keys(SLIDERS), 'Replays'], tab = t => { DBG.tab = t; el.querySelectorAll('[data-tab]').forEach(b => b.setAttribute('aria-pressed', b.dataset.tab === t)); el.querySelectorAll('section').forEach(s => s.hidden = s.dataset.in !== t); el.scrollTop = 0; if (t === 'Replays') viewerList(); };
  el.innerHTML = `<div class="btns"><button data-do="again" data-tip="Puts everything back to the start of this turn, with your same aim and the same enemy moves.">Redo turn (R)</button><button data-do="shut">Close (D)</button></div><div class="tabs">${tabs.map(t => `<button data-tab="${t}">${t}</button>`).join('')}</div>
  <section data-in="Test">${check('freeze', 'Stop the aim clock', 'Take as long as you like to aim.')}${check('move', 'Drag things around', 'Drag any robot or the ball to put it where you want. Untick to aim again.')}${check('boxes', 'Show hitboxes', 'The real edges of everything. Two circles touching is a hit. Green lines are speed and direction.')}${check('forecast', 'Show forecast', 'Dots show where everything will go if the other team stays still.')}${check('paths', 'Show real paths', 'Solid lines show where things really went. Pink ticks are hits.')}<label data-tip="Slow motion. 0.1 is a tenth of normal speed.">Game speed<input type="range" data-speed min=".1" max="1" step=".1" value="${DBG.speed}"><output>${DBG.speed}</output></label><select aria-label="Give yourself a power-up"><option value="">Give me a power-up</option>${Object.entries(POWERS).map(([k, p]) => `<option value="${k}">${p.name}</option>`).join('')}</select><pre id="dbg"></pre></section>
  ${Object.entries(SLIDERS).map(([h, l]) => `<section data-in="${h}">` + l.map(([n, p, lo, hi, st, tip]) => `<label data-tip="${tip}">${n}<input type="range" data-p="${p}" min="${lo}" max="${hi}" step="${st}"><output></output></label>`).join('') + '</section>').join('')}
  <section data-in="Replays"></section>
  <div class="btns"><button data-do="reset" data-tip="Every number back to normal.">Reset all</button><button data-do="copy" data-tip="Copies only the numbers you changed.">Copy changes</button></div><textarea readonly aria-label="Changed numbers"></textarea>`;
  const tip = $tip(); let soon; const say = (r, ms) => { clearTimeout(soon); if (!r) { tip.hidden = true; return; } soon = setTimeout(() => { if (!r.isConnected) return; const b = r.getBoundingClientRect(), p = el.getBoundingClientRect(); tip.textContent = r.dataset.tip; tip.hidden = false; const under = p.left < 240; tip.style.left = (under ? 10 : p.left - tip.offsetWidth - 8) + 'px'; tip.style.top = Math.max(6, Math.min(innerHeight - tip.offsetHeight - 6, under ? b.top - tip.offsetHeight - 6 : b.top - 4)) + 'px'; }, ms); };
  let row = null; el.onpointerover = e => { const r = e.target.closest('[data-tip]'); if (r === row) return; row = r; tip.hidden = true; say(r, e.pointerType === 'mouse' ? 450 : 0); }; el.onpointerleave = () => { row = null; say(null); }; el.onscroll = () => say(null);
  const show = () => { el.querySelectorAll('[data-p]').forEach(i => { const v = tuneAt(i.dataset.p); i.value = v; i.nextElementSibling.textContent = v; i.parentNode.classList.toggle('off', v !== tuneAt(i.dataset.p, TUNE0)); }); const t = tuned(); el.querySelector('textarea').value = Object.keys(t).length ? JSON.stringify(t, null, 1) : 'Nothing changed'; try { localStorage.headknockTune = JSON.stringify(t); } catch {} game.changed(); };
  el.oninput = e => { const i = e.target; if (i.dataset.p) { tuneSet(i.dataset.p, +i.value); show(); } else if ('speed' in i.dataset) { DBG.speed = +i.value; i.nextElementSibling.textContent = i.value; } else if (i.dataset.c) DBG[i.dataset.c] = i.checked; };
  el.onchange = e => { if (e.target.tagName === 'SELECT' && e.target.value) { game.give(e.target.value); e.target.value = ''; } e.target.blur(); };
  el.onclick = e => { const n = e.target.closest('[data-tab]'); if (n) { tab(n.dataset.tab); n.blur(); return; } const b = e.target.closest('[data-do]'); if (!b) return; const d = b.dataset.do; b.blur(); if (d === 'again') game.again(); if (d === 'shut') game.shut(); if (d === 'reset') { for (const s of tuneAll) tuneSet(s[1], tuneAt(s[1], TUNE0)); show(); } if (d === 'copy') { const t = el.querySelector('textarea'); t.select(); if (!document.execCommand('copy')) navigator.clipboard?.writeText(t.value).catch(() => {}); } };
  viewerInit(el.querySelector('[data-in=Replays]'), game.theatre);
  tab(DBG.tab || 'Test'); show();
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
