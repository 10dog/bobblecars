// The tutorial: a first-to-2 match against Barry. Turns 1-3 are guided: no clock, set crates, and Barry draws his arrows where you can see them.
// Pure state, no DOM: src/game.js asks what to show and tells it what happened. The player is always team 0 and Barry team 1.
import { AX, AY, clamp } from './rules.js';

// Everything the banner says. Change the words freely; keep the names. Short lines (about 65 letters) fit a phone. '' says nothing.
export const LINES = {
  open: 'First to 2 goals. Barry’s arrows show where he is going.',        // turn 1
  noCars: 'Nobody moved! Drag from a car to aim. You can aim all 4.',      // turn 2, if nothing was aimed on turn 1
  oneCar: 'You can aim all 4 of your cars every turn, not just one.',      // turn 2, if one car was aimed on turn 1
  goalYou: 'Goal! Everyone lines up again. One more wins it.',             // the turn after an early goal
  goalBarry: 'Barry scored. Everyone lines up again, no harm done.',
  crate: 'A crate! Drive a car into it to grab the power-up.',             // a new crate, turns 2-3
  crateLeft: 'That crate is still up for grabs.',                          // nobody took it
  mine: {                                                                  // the turn after you grab one
    boost: 'You got a Boost! Tap it, then place it on the pitch.',
    bighead: 'You got Big Lad! Tap it, then pick a car to make huge.',
  },
  barry: {                                                                 // the turn Barry plays one he grabbed
    boost: 'Barry has put down a Boost. It flings whatever crosses it.',
    bighead: 'Barry has played Big Lad. His big car hits much harder.',
  },
  live: 'Barry’s arrows are hidden now and the clock is on. Good luck!',   // turn 4
};

export const GUIDED = 3;                     // turns with Barry's arrows showing and no clock
export const CRATES = ['boost', 'bighead'];  // what the first crates hold, in order
export const MOST_LINES = 2;                 // lines on the banner at once
export const YOU = 0, BARRY = 1;
export const LEVEL = 'easy';                 // from BOTS in src/bot.js
const SHAPES = { Attack: 'option', Defence: 'zone' };
// How Barry draws, in seconds: before he starts, one drag, a pause to look, a correction, between cars, and catching up once the player is ready.
export const PACE = { first: .7, drag: .75, look: .3, fix: .45, gap: .2, hurry: .4 };

const len = p => p ? Math.hypot(...p) : 0;
const aimed = plan => [0, 1, 2, 3].filter(i => len(plan[i]) > .04).length;
// Both sides' formations. There is no picker in the tutorial.
export const lineUp = attacker => [0, 1].map(t => SHAPES[t === attacker ? 'Attack' : 'Defence']);

// Barry's hand on his arrows. Each car has a track of [time, arrow] keys; the last key is always exactly the plan he will launch.
export class Sketch {
  constructor(rnd = Math.random) { this.rnd = rnd; this.t = 0; this.plan = null; this.tracks = [0, 1, 2, 3].map(() => [[0, [0, 0]]]); }
  at(i) {
    const keys = this.tracks[i], n = keys.findIndex(k => k[0] > this.t); if (n < 0) return keys.at(-1)[1]; if (!n) return keys[0][1];
    const [t0, a] = keys[n - 1], [t1, b] = keys[n], q = (this.t - t0) / (t1 - t0), e = q * q * (3 - 2 * q);
    return [a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e];
  }
  get arrows() { return [0, 1, 2, 3].map(i => this.at(i)); }
  get done() { return !!this.plan && this.tracks.every(k => k.at(-1)[0] <= this.t); }
  start(plan) {
    const now = this.arrows; this.plan = [0, 1, 2, 3].map(i => plan[i] ? [...plan[i]] : [0, 0]); this.t = 0;
    this.tracks = now.map(p => [[0, p]]);
  }
  // Draws a plan one car at a time from wherever the arrows are now. Each drag lands a bit off and is then corrected; the first car is
  // well off, and he only comes back to put it right at the end.
  draw(plan) {
    this.start(plan); const P = PACE, { rnd } = this, order = [0, 1, 2, 3].filter(i => len(this.plan[i]) > .04 || len(this.at(i)) > .04).map(i => [rnd(), i]).sort((a, b) => a[0] - b[0]).map(o => o[1]);
    let t = P.first, last = null;
    const go = (i, wait, took, v) => { const k = this.tracks[i]; t += wait; k.push([t, k.at(-1)[1]]); t += took; k.push([t, v]); };
    order.forEach((i, n) => {
      const [x, y] = this.plan[i], big = !n && order.length > 1, turn = (rnd() < .5 ? -1 : 1) * (big ? .5 + rnd() * .3 : .12 + rnd() * .16), s = big ? .7 : .85 + rnd() * .12, c = Math.cos(turn) * s, d = Math.sin(turn) * s;
      go(i, n ? P.gap : 0, P.drag, [x * c - y * d, x * d + y * c]);
      if (big) last = i; else go(i, P.look, P.fix, this.plan[i]);
    });
    if (last !== null) go(last, P.look, P.fix, this.plan[last]);
  }
  // The player is ready: everything slides straight to the plan.
  hurry(plan) { this.start(plan); this.tracks.forEach((k, i) => k.push([PACE.hurry, this.plan[i]])); }
}

export class Tutorial {
  constructor(rnd = Math.random) {
    this.rnd = rnd; this.turn = 0; this.crates = 0; this.forced = null; this.sketch = null; this.moved = null;
    this.mine = this.shown = null; this.goal = null; this.dropped = false; this.taught = new Set();
  }
  // Turns are counted over the whole match, so a goal never sends the guide back to the start.
  get guided() { return this.turn <= GUIDED; }
  get clock() { return !this.guided; }
  // Barry's arrows as they should be drawn right now, or null when they are hidden.
  get arrows() { return this.sketch?.arrows || null; }

  // Starts the next turn of the match. Until both set crates have dropped, the pool holds just the next one, whatever Match Items says.
  // `forced` goes in the match log so replays can do the same.
  startTurn(m) {
    this.forced = this.crates < CRATES.length ? [CRATES[this.crates]] : null;
    const pool = m.pool; if (this.forced) m.pool = [...this.forced];
    m.startTurn(); m.pool = pool;
    this.dropped = !!m.fresh.length; if (this.forced && this.dropped) this.crates++;
    this.turn = m.turn; this.sketch = this.guided ? new Sketch(this.rnd) : null;
    const took = this.moved ? m.picked || [] : [];
    this.goal = this.moved ? m.scored ?? null : null; this.mine = this.once('mine', took[YOU]); this.shown = null;
  }
  // Barry's power-up for this turn. He always plays a set one the turn after he gets it; the rest are up to him.
  use(m, club, botUse) {
    const k = m.hand[BARRY]; if (!k) return null;
    let used = k === 'boost' ? m.use(BARRY, boostSpot(m, club, botUse)) && k : botUse(m, BARRY, club);
    if (!used && k === 'bighead') used = m.use(BARRY, { i: nearest(m)[0].i }) && k;
    this.shown = this.once('barry', used);
    return used || null;
  }
  // Each power-up is explained once per side.
  once(who, k) { const id = who + k; if (!k || !LINES[who][k] || this.taught.has(id)) return null; this.taught.add(id); return k; }
  // The plan Barry will really launch, from the one the computer came up with: the first time he plays a set power-up, it has to be seen working.
  settle(m, plan) { return this.shown ? showOff(m, plan, this.shown) : plan; }
  draw(plan) { this.sketch?.draw(plan); }
  tick(dt) { if (this.sketch) this.sketch.t += dt; }
  // Both sides are locked in: note what the player did and finish any half-drawn arrows.
  reveal(plans) { this.moved = [...this.moved || [], aimed(plans[YOU])]; this.sketch?.hurry(plans[BARRY]); }
  launched() { this.sketch = null; }

  // Whether to point at the player's power-up button: only on the turn after they grab a set one.
  points(m) { return !!this.mine && m.hand[YOU] === this.mine; }
  // What the banner says while the player is aiming.
  say(m) {
    const L = LINES, out = [], g = this.guided;
    if (this.turn === 1) out.push(L.open);
    if (this.turn === GUIDED + 1) out.push(L.live);
    if (this.points(m)) out.push(L.mine[this.mine]);
    if (this.shown) out.push(L.barry[this.shown]);
    if (this.turn === 2 && this.moved[0] < 2) out.push(this.moved[0] ? L.oneCar : L.noCars);
    if (g && m.boxes.length) out.push(this.dropped ? L.crate : L.crateLeft);
    if (g && this.goal !== null) out.push(this.goal === YOU ? L.goalYou : L.goalBarry);
    return out.filter(Boolean).slice(0, MOST_LINES);
  }
}

const nearest = (m, x = m.ball.x, y = m.ball.y) => m.bobbles.filter(b => b.team === BARRY).sort((p, q) => Math.hypot(p.x - x, p.y - y) - Math.hypot(q.x - x, q.y - y));
// Somewhere a Boost is sure to fit: the free spot nearest the point between one of Barry's cars (his closest) and the ball, facing the player's goal.
export function stripSpot(m, b = nearest(m)[0]) {
  const wx = (b.x + m.ball.x) / 2, wy = (b.y + m.ball.y) / 2, goal = -m.home[BARRY] * AX; let best = null, d = 1e9;
  for (let x = -AX + 40; x <= AX - 40; x += 10) for (let y = -AY + 40; y <= AY - 40; y += 10) {
    const far = Math.hypot(x - wx, y - wy), a = Math.atan2(-y, goal - x); if (far < d && m.canPlace('boost', x, y, a)) { d = far; best = { x, y, a }; }
  }
  return best || {};
}
// Where Barry puts his Boost: his own choice if one of his cars could then cross it, otherwise right in front of him.
function boostSpot(m, club, botUse) {
  const works = at => { const s = m.clone(); return s.use(BARRY, at) && tryOut(s, showOff(s, REST, 'boost'), 'boost').seen; };
  for (let n = 0; n < 2; n++) { const s = m.clone(), f = botUse(s, BARRY, club) && s.fields.at(-1); if (f && works({ x: f.x, y: f.y, a: f.a })) return { x: f.x, y: f.y, a: f.a }; }
  const spots = nearest(m).map(b => stripSpot(m, b)); return spots.find(works) || spots[0];
}
const REST = [[0, 0], [0, 0], [0, 0], [0, 0]];
// Plays a plan out with the player standing still. Says whether the power-up did anything, and who scored.
function tryOut(m, plan, k) {
  const s = m.clone(); let seen = false; s.say = (what, b) => { if (what === k && (b.ball || b.team === BARRY)) seen = true; };
  s.launch([[], plan]); while (!s.step()); return { seen, scored: s.scored };
}
// Leaves a plan alone if its power-up already does something. If not, sends one car to make it happen, but never into his own net.
export function showOff(m, plan, k) {
  const to = (b, x, y, base = plan) => { const d = Math.hypot(x - b.x, y - b.y) || 1; return base.map((p, i) => i === b.i ? [(x - b.x) / d, (y - b.y) / d] : p); };
  if (k === 'bighead') {
    const b = m.bobbles.find(q => q.team === BARRY && q.big); if (!b || len(plan[b.i]) > .35) return plan;
    return [to(b, m.ball.x, m.ball.y), to(b, 0, clamp(b.y, -60, 60))].find(p => tryOut(m, p, k).scored !== YOU) || plan;
  }
  const f = m.fields.find(q => q.kind === k && q.team === BARRY); if (!f || tryOut(m, plan, k).seen) return plan;
  const cars = nearest(m, f.x, f.y); // the rest of the plan goes too if it would only get in the way
  return [...cars.map(b => to(b, f.x, f.y)), ...cars.map(b => to(b, f.x, f.y, REST))].find(p => { const r = tryOut(m, p, k); return r.seen && r.scored !== YOU; }) || plan;
}
