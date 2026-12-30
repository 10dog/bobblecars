// Spots goal-line saves: shots that would have crossed the line if one particular car, piece or power-up had not been there. Pure, no DOM.
import { AX, STEP, TUNE, PIECE } from './rules.js';

const AHEAD = 105;   // how far ahead to look for the goal, in steps
const FAST = 85;     // a ball has to be heading for the line at least this fast
const NEAR = 135;    // and be this far into the defender's half

// How many steps until `team` concedes if everything plays on from here, or 0 if it does not.
function concedes(m, team) {
  for (let i = 1; i <= AHEAD; i++) {
    const end = m.step();
    if (m.scored !== null) return m.scored === 1 - team ? i : 0;
    if (end) return 0;
  }
  return 0;
}
const sameCar = (b, c) => !!b && b.team === c.team && b.i === c.i;
// The same position with only the thing that touched the ball taken away.
function without(m, cause) {
  const c = m.clone();
  if (cause.piece !== undefined) c.fields.splice(cause.piece, 1);
  else if (cause.fx) c.fx[cause.fx] = false;
  else if (cause.horn) { const b = c.bobbles.find(q => sameCar(q, cause)); if (b) b.honk = false; }
  else c.bobbles = c.bobbles.filter(q => !sameCar(q, cause));
  return c;
}

// was: the match just before the touch. now: just after it. cause: { team, i } for a car, { team, piece } for a placed piece,
// { team, fx } for a whole-pitch power-up; kind is the power-up to name, if any. Returns the save, or null.
export function saveFrom(was, now, cause) {
  const { team } = cause, own = was.home[team], b = was.ball;
  if (was.scored !== null || now.scored !== null || b.vx * own < FAST || b.x * own < NEAR) return null;
  const steps = concedes(without(was, cause), team);
  if (!steps || concedes(now.clone(), team)) return null; // was never going in, or still is
  return { team, i: cause.i, kind: cause.kind || null, close: Math.abs(b.x) > AX - 55, eta: steps * STEP, t: now.t };
}

const MARKS = [['big', 'bighead'], ['honk', 'honk'], ['magnet', 'magnet'], ['handbrake', 'handbrake'], ['nos', 'nos'], ['late', 'late']];
// The solid piece a bounce at (x, y) came off, or -1.
const solidAt = (m, x, y) => m.fields.findIndex(f => {
  const p = PIECE[f.kind]; if (!p.solid || !p.hx) return false;
  const dx = x - f.x, dy = y - f.y, c = Math.cos(f.a), s = Math.sin(f.a);
  return Math.abs(dx * c + dy * s) < p.hx + 3 && Math.abs(dy * c - dx * s) < p.hy + 3;
});
const pieceAt = (m, kind, x, y) => m.fields.findIndex(f => f.kind === kind && Math.hypot(f.x - x, f.y - y) < PIECE[kind].r + 22);

// Watches one turn. Call reset() at launch, before() and after() round every step, and say() with every event the match sends.
export class SaveWatch {
  constructor() { this.reset(); }
  // uses: the power-ups played this turn, as the log keeps them.
  reset(uses = []) { this.list = []; this.uses = [...uses]; this.helped = {}; this.causes = []; this.was = null; this.last = null; this.n = 0; }
  before(m) { const b = m.ball; this.causes.length = 0; this.was = m.scored === null && Math.abs(b.vx) >= FAST && b.x * Math.sign(b.vx) >= NEAR ? m.clone() : null; }
  say(k, d) {
    if (/^(boost|oil|roundabout)$/.test(k) && !d.ball) { this.helped[d.team * 4 + d.i] = k; return; }
    const last = this.last; if (k === 'knock' && d.ball) this.last = { team: d.a.team, i: d.a.i };
    const m = this.was; if (!m) return;
    const team = m.home[0] === Math.sign(m.ball.vx) ? 0 : 1, add = c => this.causes.push({ team, ...c });
    const piece = n => { const f = m.fields[n]; if (f?.team === team) add({ piece: n, kind: f.kind }); };
    const played = fx => { if (m.fx[fx] && this.uses.some(u => u.t === team && u.k === fx)) add({ fx, kind: fx }); };
    if (k === 'knock') { if (d.ball && d.hit >= 25 && d.a.team === team && !sameCar(last, d.a)) this.car(m, d.a); } // the last car to touch it is only tidying up after itself
    else if (k === 'honk') { if (d.team === team) add({ i: d.i, horn: true, kind: 'honk' }); }
    else if (/^(boost|goo|ramp)$/.test(k)) { if (d.ball) piece(pieceAt(m, k, m.ball.x, m.ball.y)); }
    else if (!d.b?.ball) return;
    else if (k === 'cone') piece(pieceAt(m, 'cones', d.x, d.y));
    else if (k === 'bumper') played('bumpers');
    else if (k === 'wall' || k === 'post') { const n = solidAt(m, d.x, d.y); if (n >= 0) piece(n); else if (Math.abs(d.x) > AX - 12) played('small'); }
  }
  car(m, { team, i }) {
    const b = m.bobbles.find(q => q.team === team && q.i === i);
    this.causes.push({ team, i, kind: this.helped[team * 4 + i] || MARKS.find(([k]) => b?.[k])?.[1] || null });
  }
  // Says what was saved in this step, if anything.
  after(m) {
    const { was } = this; this.was = null; if (!was) return null;
    // A Magnet bends the ball without touching it, so look in on those every so often.
    if (this.n++ % 10 === 0) for (const b of was.bobbles) if (b.magnet && was.home[b.team] === Math.sign(was.ball.vx) && Math.hypot(b.x - was.ball.x, b.y - was.ball.y) < TUNE.magnet.reach + b.r) this.car(was, b);
    let best = null;
    for (const c of this.causes) { const s = saveFrom(was, m, c); if (s && (!best || s.eta < best.eta)) best = s; }
    if (best) this.list.push(best);
    return best;
  }
  // The save of the turn: the one closest to going in.
  get best() { return this.list.reduce((a, b) => a && a.eta <= b.eta ? a : b, null); }
}
