// The rules and deterministic physics. No drawing, no sound, no Math.random.
export const TUNE = {
  planTime: 15,            // seconds to aim
  boxEvery: [3],           // turns between boxes, repeating
  launch: 600,             // top launch speed
  bobble: { r: 17.5, mass: 1, drag: .8, rub: 170, bounce: .5 },
  ball: { r: 13.5, mass: .42, drag: .62, rub: 18, bounce: .82 },
  // side-spin on the ball: how much a glancing hit gives, the most it can have, how much it bends a roll, how much it bends a wall bounce, how fast it fades
  spin: { grip: .7, top: 24, curve: .015, wall: .22, fade: .9 },
  boost: { least: 640, times: 2, top: 950 },
  hit: 1.75,               // how springy knocks are: 1 dead, 2 perfectly bouncy
  // corner bumpers: half width, how far they stick out, height, how far a gentle touch pops out, how much of a hard hit comes back, fastest exit
  pad: { wide: 27, out: 10, tall: 38, pop: 108, back: .8, top: 480, bigWide: 37, bigOut: 23, bigTall: 46, bigPop: 200, bigBack: 1, bigTop: 660 },
  bighead: { r: 25, mass: 1.9, launch: .85, kick: 1.45 },
  beach: { r: 19, mass: .34, grav: .68, bounce: .52, lift: .22 },
  oil: { time: .8, grip: .1 },                       // how long tyres stay oily, share of friction left
  late: { hold: .4 },
  nos: { launch: 1.45 },
  camera: { limit: 260 },                            // the slowest speed that gets flashed
  brake: { rub: 2600, time: .6 },                    // extra friction and light-up time while a car brakes
  honk: { reach: 95, car: 200, ball: 270 },          // how far the blast goes, and the push right next to the car
  magnet: { reach: 100, pull: 620 },
  bump: { keep: .5 },                                // share of speed left after a Speed Bump
  grav: 420,
  longest: 7,
};

export const AX = 330, AY = 219, GOAL_W = 105, GOAL_H = 48, DEEP = 56, BOX_Y = 144, ROUND = 53, TRIM = 16, STEP = 1 / 120;
export const SMALL_W = 63; // half width of the mouth under Small Goals

export const MODES = {
  scrimmage: { name: 'Scrimmage', goals: 1, turns: 30 },
  qualifier: { name: 'Qualifier', goals: 3, turns: 90 },
  champion: { name: 'Champion', goals: 5, turns: 150 },
  tutorial: { name: 'Tutorial', goals: 2, turns: 60, hidden: true }, // hidden: never offered in a lobby
};

export const FORMATIONS = {
  forward: { name: 'Forward', side: 'Attack', note: ['Strong early attack', 'Nobody at the back'], at: [[-67, -42], [-134, -95], [-134, 0], [-134, 95]] },
  option: { name: 'Option', side: 'Attack', note: ['Flexible', 'One at the back'], at: [[-68, -71], [-111, 0], [-68, 71], [-188, 0]] },
  slant: { name: 'Slant', side: 'Attack', note: ['Close to the box', 'Nobody at the back'], at: [[-60, -127], [-86, -43], [-112, 45], [-139, 119]] },
  wings: { name: 'Wings', side: 'Attack', note: ['Wide to the flanks', 'Nobody at the back'], at: [[-72, -130], [-72, 130], [-136, -46], [-136, 46]] },
  spear: { name: 'Spear', side: 'Attack', note: ['Direct centre shot', 'One at the back'], at: [[-62, 0], [-120, -76], [-120, 76], [-196, 0]] },
  twin: { name: 'Twin', side: 'Attack', note: ['Two up front', 'Open middle at back'], at: [[-74, -46], [-74, 46], [-164, -92], [-164, 92]] },
  box: { name: 'Box', side: 'Defence', note: ['Covers the middle', 'One at the back'], at: [[-230, 0], [-164, -69], [-164, 69], [-98, 0]] },
  zone: { name: 'Zone', side: 'Defence', note: ['Covers the width', 'One in goal'], at: [[-267, 0], [-133, -122], [-133, 0], [-133, 122]] },
  rush: { name: 'Rush', side: 'Defence', note: ['Pushes up early', 'One at the back'], at: [[-230, 0], [-133, 0], [-98, -66], [-98, 66]] },
  wall: { name: 'Wall', side: 'Defence', note: ['Two across the goal', 'Open centre line'], at: [[-224, -52], [-224, 52], [-118, -110], [-118, 110]] },
  wedge: { name: 'Wedge', side: 'Defence', note: ['Deep keeper & wings', 'Narrow front line'], at: [[-252, 0], [-172, -96], [-172, 96], [-96, 0]] },
  counter: { name: 'Counter', side: 'Defence', note: ['Staggered counter', 'One in goal'], at: [[-244, 0], [-166, -124], [-106, -34], [-106, 98]] },
};

export const padOf = big => {
  const p = TUNE.pad;
  return big
    ? { half: Math.max(p.wide, p.bigWide), face: ROUND - Math.max(p.out, p.bigOut), h: p.bigTall, pop: p.bigPop, back: p.bigBack, top: p.bigTop }
    : { half: p.wide, face: ROUND - p.out, h: p.tall, pop: p.pop, back: p.back, top: p.top };
};

export const POWERS = {
  beach: { name: 'Beach Ball', use: 'now', weight: 1.5, text: 'Floaty ball that pops up on contact.' },
  moveball: { name: 'Move Ball', use: 'now', resets: true, weight: 1, text: 'Ball back to the middle. Clock restarts.' },
  swap: { name: 'Swap Goals', use: 'now', resets: true, weight: 1, text: 'The goals trade ends this turn. Clock restarts.' },
  bumpers: { name: 'Big Bumpers', use: 'now', weight: 3, text: 'Corner bumpers grow and hit harder.' },
  boost: { name: 'Boost', use: 'field', aim: true, weight: 3, text: 'Flings whatever crosses it the way it points. Drag to turn it.' },
  goo: { name: 'Sticky Goo', use: 'field', weight: 3, text: 'Stops whatever touches it dead.' },
  ramp: { name: 'Ramp', use: 'field', aim: true, weight: 3, text: 'Launches whatever runs up it. Drag to turn it.' },
  block: { name: 'Block', use: 'field', aim: true, weight: 3, text: 'A solid square block. Drag to turn it.' },
  oil: { name: 'Oil Slick', use: 'field', weight: 3, text: 'Whatever crosses it loses its grip and slides much further.' },
  camera: { name: 'Speed Camera', use: 'field', aim: true, weight: 3, text: 'Fast cars get flashed and slam on the brakes. Slow cars and the ball are fine. Drag to turn it.' },
  cones: { name: 'Roadworks Cones', use: 'field', aim: true, weight: 3, text: 'Three cones that stop the ball. Any car knocks them flying. Drag to turn them.' },
  bump: { name: 'Speed Bump', use: 'field', aim: true, weight: 3, text: 'Slows every car that crosses it. The ball rolls straight over. Drag to turn it.' },
  roundabout: { name: 'Mini-Roundabout', use: 'field', weight: 3, text: 'Cars get swept round it clockwise. The ball rolls straight over.' },
  small: { name: 'Small Goals', use: 'now', weight: 2, text: 'Both goals shrink for this turn.' },
  through: { name: 'Through Ball', use: 'now', weight: 2, text: 'After its first touch the ball passes through every car. It cannot go in their goal, but yours stays open.' },
  late: { name: 'Late Run', use: 'bobble', any: true, weight: 3, text: 'Any car, yours or theirs, waits on the handbrake, then sets off late.' },
  nos: { name: 'NOS', use: 'bobble', weight: 2.5, text: 'One of your cars launches much faster.' },
  handbrake: { name: 'Handbrake', use: 'bobble', weight: 3, text: 'One of your cars stops dead at its first hit on the ball or a car.' },
  honk: { name: 'Honk', use: 'bobble', weight: 3, text: 'One of your cars blasts its horn at launch, shoving everything close by.' },
  magnet: { name: 'Magnet', use: 'bobble', weight: 3, text: 'One of your cars gently pulls nearby balls to its bonnet.' },
  bighead: { name: 'Big Lad', use: 'bobble', weight: 3, text: 'One car gets bigger, heavier, and kicks harder.' },
  ghost: { name: 'Ghosted', use: 'bobble', weight: 3, text: 'One car passes straight through other cars.' },
  moveplayer: { name: 'Move Car', use: 'bobble', any: true, resets: true, weight: 1.5, text: 'Any car, yours or theirs, goes to the middle. Clock restarts.' },
};

const POWER_LIST = Object.entries(POWERS);
const MEMORY = 4; // how many of the latest crates a new one tries not to repeat
// avoid: kinds (or groups of kinds) not to give, the most important first. They are let back in from the end until something is left.
export function pickPower(roll, pool = null, avoid = []) {
  const all = pool ? POWER_LIST.filter(([k]) => pool.includes(k)) : POWER_LIST; let list = all;
  if (!all.length) return null;
  for (let n = avoid.length; n >= 0; n--) { const no = avoid.slice(0, n).flat(); list = all.filter(([k]) => !no.includes(k)); if (list.length) break; }
  const total = list.reduce((sum, [, p]) => sum + (p.weight || 1), 0);
  let at = roll * total;
  for (const [k, p] of list) { at -= p.weight || 1; if (at <= 0) return k; }
  return list[0][0];
}

export const PIECE = {
  boost: { hx: 20, hy: 16, r: 26 },
  goo: { r: 26 },
  oil: { r: 27 },
  ramp: { hx: 20, hy: 16, r: 21, h: 15, solid: true },
  block: { hx: 13, hy: 13, r: 18.5, h: 24, solid: true },
  camera: { hx: 15, hy: 32, r: 36 },                  // the painted lines; the camera itself is only scenery
  cones: { hx: 6.5, hy: 33.5, r: 34.5, h: 17, cone: 6.5, gap: 27, solid: true },
  bump: { hx: 6, hy: 36, r: 37 },
  roundabout: { r: 38, lane: 26 },                    // lane: how far from the middle cars go round
};
// Where the three cones of a row stand.
export const conesOf = f => [-1, 0, 1].map(i => [f.x - Math.sin(f.a) * i * PIECE.cones.gap, f.y + Math.cos(f.a) * i * PIECE.cones.gap]);
// A car's top launch speed with whatever it is carrying.
export const launchOf = b => TUNE.launch * (b.big ? TUNE.bighead.launch : 1) * (b.nos ? TUNE.nos.launch : 1);
// Per-turn car power-ups that are just a mark on the car.
const MARKS = ['ghost', 'late', 'nos', 'handbrake', 'honk', 'magnet'];
// Everything on a body that has to be back at nothing between turns.
const IDLE = { vx: 0, vy: 0, vz: 0, z: 0, skip: 0, zip: 0, hop: 0, oiled: 0, brake: 0, wait: 0, bump: 0, lap: 0 };

export const HALF = Math.SQRT1_2;
export const CORNERS = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
export const postsOf = w => [[-AX, -w], [-AX, w], [AX, -w], [AX, w]];
const WIDE = postsOf(GOAL_W), NARROW = postsOf(SMALL_W);
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

const PASSES = 3;          // collision passes per step, so pile-ups and wall pinches settle
// Deep overlaps (landing on something, a bumper growing) are worked out over a few steps instead of in one jump.
const ease = (gap, speed) => Math.min(gap, 2 + speed * STEP);
// The speed that rolls a body this far before it stops: friction run backwards from rest.
export function speedToRoll(q, far) { const k = Math.exp(q.drag * STEP); let v = 1, x = 0; for (let i = 0; i < 1500 && x < far; i++) { v = (v + q.rub * STEP) * k; x += v * STEP; } return v; }

export class Match {
  constructor(mode = 'qualifier', seed = 1, pool = null) {
    this.mode = mode; this.seed = seed >>> 0; this.pool = Array.isArray(pool) ? pool.filter(k => POWERS[k]) : null;
    this.score = [0, 0]; this.turn = 0; this.hand = [null, null]; this.boxes = []; this.boxId = 0; this.recent = [];
    this.t = 0; this.untilBox = 2; this.boxNo = 0; this.fields = []; this.fx = {}; this.home = [-1, 1]; this.golden = false; this.winner = null; this.bobbles = []; this.ball = null; this.lastTouch = null; this.say = null;
  }
  rnd() { let t = this.seed = this.seed + 0x6D2B79F5 >>> 0; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }
  // Rebuilds a match from its plain data, e.g. after a trip through postMessage.
  static from(data) { return Object.assign(Object.create(Match.prototype), data); }
  clone() { const m = Match.from(this); m.say = null; m.pool = this.pool ? [...this.pool] : null; m.score = [...this.score]; m.hand = [...this.hand]; m.boxes = this.boxes.map(b => ({ ...b })); m.recent = [...this.recent]; m.fields = this.fields.map(f => ({ ...f })); m.fx = { ...this.fx }; m.home = [...this.home]; m.bobbles = this.bobbles.map(b => ({ ...b })); m.ball = { ...this.ball }; m.lastTouch = this.lastTouch ? { ...this.lastTouch } : null; return m; }
  get box() { return this.boxes[0] || null; }
  get goalW() { return this.fx.small ? SMALL_W : GOAL_W; } // half width of the goal mouth right now
  // Through Ball shuts the goal its user attacks. fx.through has bit 1 for team 0 and bit 2 for team 1.
  shut(side) { return !!this.fx.through && [0, 1].some(t => this.fx.through >> t & 1 && this.home[1 - t] === side); }
  get all() { return [...this.bobbles, this.ball]; }

  kickoff(f0, f1) {
    this.clearTurn(); this.lastTouch = null; const body = (x, y, o) => ({ x, y, ...IDLE, ...o });
    this.bobbles = [f0, f1].flatMap((f, team) => FORMATIONS[f].at.map(([x, y], i) => body(team ? -x : x, y, { team, i, r: TUNE.bobble.r, mass: TUNE.bobble.mass })));
    const a = [f0, f1].map(f => FORMATIONS[f].side === 'Attack'); this.ball = body(a[0] === a[1] ? 0 : a[0] ? -26 : 26, 0, { ball: true, spin: 0, r: TUNE.ball.r, mass: TUNE.ball.mass });
  }
  resize() { for (const b of this.bobbles) { const t = b.big ? TUNE.bighead : TUNE.bobble; b.r = t.r; b.mass = t.mass; } if (this.ball) { const t = this.fx.beach ? TUNE.beach : TUNE.ball; this.ball.r = t.r; this.ball.mass = t.mass; } this.separate(); }
  // Eases apart anything overlapping. Only moves bodies: nobody gains speed and nothing makes a sound.
  separate() {
    if (!this.ball) return; const all = this.all, say = this.say, was = all.map(b => [b.vx, b.vy]); this.say = null;
    for (const b of all) b.vx = b.vy = 0;
    for (let n = 0; n < 40 && this.solve(all); n++);
    all.forEach((b, i) => { [b.vx, b.vy] = was[i]; }); this.say = say;
  }
  clearTurn() { this.fields = []; this.fx = {}; this.home = [-1, 1]; for (const b of this.bobbles) { b.big = b.oily = false; for (const k of MARKS) b[k] = false; } if (this.ball) this.ball.loose = this.ball.oily = false; this.resize(); }
  startTurn() {
    this.clearTurn(); this.turn++; this.fresh = [];
    if (this.pool && !this.pool.length) return;
    if (this.boxes.length < 2 && --this.untilBox <= 0) {
      const taken = new Set(this.boxes.map(b => Math.sign(b.y)));
      const open = [-1, 1].filter(s => !taken.has(s));
      if (open.length) {
        const side = open.length === 1 ? open[0] : (this.rnd() < .5 ? -1 : 1);
        const kind = pickPower(this.rnd(), this.pool, [this.boxes.map(b => b.kind), this.hand, ...this.recent]);
        if (kind) {
          const b = { id: ++this.boxId, x: 0, y: side * BOX_Y, kind };
          this.boxes.push(b); this.fresh.push(b.id); this.boxNo++; this.recent = [kind, ...this.recent].slice(0, MEMORY);
        }
      }
      this.untilBox = TUNE.boxEvery[this.boxNo % TUNE.boxEvery.length];
    }
  }
  canPlace(kind, x, y, a = 0) {
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(a)) return false;
    const p = PIECE[kind], c = Math.cos(a), s = Math.sin(a);
    const ex = p.hx ? Math.abs(c) * p.hx + Math.abs(s) * p.hy : p.r;
    const ey = p.hx ? Math.abs(s) * p.hx + Math.abs(c) * p.hy : p.r;
    if (Math.abs(x) > AX - ex - 8 || Math.abs(y) > AY - ey - 8) return false;
    // Stay clear of corner bumpers (using Big Bumpers size so growing pads never swallow a piece).
    const bp = padOf(true), u = Math.abs(x) - AX + ROUND, w = Math.abs(y) - AY + ROUND;
    const d = (u + w) * HALF, along = (u - w) * HALF, bound = p.hx ? Math.hypot(p.hx, p.hy) : p.r;
    if (Math.abs(along) < bp.half + bound && d > bp.face - bound - 2) return false;
    for (const b of this.all) {
      const dx = b.x - x, dy = b.y - y;
      if (p.hx) {
        const lx = dx * c + dy * s, ly = -dx * s + dy * c;
        const qx = clamp(lx, -p.hx, p.hx), qy = clamp(ly, -p.hy, p.hy);
        if (Math.hypot(lx - qx, ly - qy) <= (p.solid ? b.r + 2 : b.r * .4 + 3)) return false;
      } else {
        if (Math.hypot(dx, dy) <= p.r + b.r * .4 + 3) return false;
      }
    }
    const rA = p.hx ? Math.max(p.hx, p.hy) : p.r;
    for (const f of this.fields) {
      const q = PIECE[f.kind], rB = q.hx ? Math.max(q.hx, q.hy) : q.r;
      if (Math.hypot(f.x - x, f.y - y) <= rA + rB + 2) return false;
    }
    return true;
  }
  freeSpot(b) { for (let d = 0; d < 200; d += 6) for (let k = 0; k < 12; k++) { const x = Math.cos(k * Math.PI / 6) * d, y = Math.sin(k * Math.PI / 6) * d; if (Math.abs(y) < AY - 20 && this.all.every(o => o === b || Math.hypot(o.x - x, o.y - y) > o.r + b.r + 1) && this.fields.every(f => Math.hypot(f.x - x, f.y - y) > PIECE[f.kind].r + b.r + 1)) return [x, y]; } return [b.x, b.y]; }
  use(team, at = {}) {
    const k = this.hand[team], p = POWERS[k]; if (!p) return false;
    if (p.use === 'field') { const a = at.a ?? (team ? Math.PI : 0); if (!this.canPlace(k, at.x, at.y, a)) return false; this.fields.push({ kind: k, x: at.x, y: at.y, a, team, ...(k === 'cones' ? { down: 0 } : {}) }); }
    else if (p.use === 'bobble') {
      const side = p.any ? at.team ?? team : team, b = this.bobbles.find(q => q.team === side && q.i === at.i); if (!b) return false;
      if (k === 'bighead') { b.big = true; this.resize(); } else if (MARKS.includes(k)) b[k] = true; else [b.x, b.y] = this.freeSpot(b);
    }
    else if (k === 'beach') { this.fx.beach = true; this.resize(); } else if (k === 'bumpers') { this.fx.bumpers = true; this.separate(); }
    else if (k === 'moveball') [this.ball.x, this.ball.y] = this.freeSpot(this.ball); else if (k === 'swap') this.home = [1, -1];
    else if (k === 'small') { this.fx.small = true; this.separate(); } else if (k === 'through') this.fx.through |= 1 << team;
    this.hand[team] = null; return true;
  }
  launch(plans) {
    for (const b of this.bobbles) { let [x, y] = plans[b.team][b.i] || [0, 0]; const l = Math.hypot(x, y), s = launchOf(b) / Math.max(1, l); b.vx = x * s; b.vy = y * s; b.face = l > .01 ? Math.atan2(y, x) : b.team ? Math.PI : 0; }
    this.t = 0; this.scored = null; this.picked = [null, null]; this.ball.loose = false;
    // Late Run sits still with its speed saved up. Horns go once everyone has set off.
    for (const b of this.bobbles) if (b.late && (b.vx || b.vy)) { b.wait = TUNE.late.hold; b.goX = b.vx; b.goY = b.vy; b.vx = b.vy = 0; }
    for (const b of this.bobbles) if (b.honk && !b.wait) this.blast(b);
  }
  // Honk: shoves everything near the car straight away from it, less with distance.
  blast(b) {
    const H = TUNE.honk;
    for (const o of this.all) { if (o === b) continue; const dx = o.x - b.x, dy = o.y - b.y, d = Math.hypot(dx, dy) || .01, gap = d - b.r - o.r; if (gap >= H.reach) continue; const v = (o.ball ? H.ball : H.car / o.mass) * (1 - .7 * Math.max(0, gap) / H.reach); o.vx += dx / d * v; o.vy += dy / d * v; }
    this.say?.('honk', b);
  }
  // Magnet: bends the ball towards the front of the car. Short reach, gentle, and off once both are still.
  attract(b, dt) {
    const k = this.ball, M = TUNE.magnet, v = Math.hypot(b.vx, b.vy); if (v > 20) b.face = Math.atan2(b.vy, b.vx);
    if (k.z > 30 || Math.hypot(k.vx - b.vx, k.vy - b.vy) < 25) return;
    const dx = b.x + Math.cos(b.face) * b.r - k.x, dy = b.y + Math.sin(b.face) * b.r - k.y, d = Math.hypot(dx, dy); if (d < 6 || d > M.reach) return;
    const pull = M.pull * (1 - d / M.reach) * dt; k.vx += dx / d * pull; k.vy += dy / d * pull;
  }
  get resting() { return this.t > TUNE.longest || this.t > .15 && this.all.every(b => b.wait <= 0 && b.z <= 0 && b.vx * b.vx + b.vy * b.vy < 25); }
  step() {
    const dt = STEP, all = this.all; this.t += dt;
    for (const b of all) this.move(b, dt);
    for (const b of this.bobbles) if (b.magnet) this.attract(b, dt);
    for (const b of all) this.touch(b);
    for (let n = 0; n < PASSES && this.solve(all); n++);
    const b = this.ball; if (Math.abs(b.x) > AX + b.r) { if (this.scored === null) this.scored = this.home[0] === Math.sign(b.x) ? 1 : 0; return true; }
    return this.resting;
  }
  // One collision pass. Walls go last so nothing ends a pass outside. Says whether anything was overlapping.
  solve(all) {
    this.busy = false;
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) this.knock(all[i], all[j]);
    for (const b of all) { this.solid(b); this.walls(b); }
    return this.busy;
  }
  move(b, dt) {
    b.x += b.vx * dt; b.y += b.vy * dt; if (b.skip > 0) b.skip -= dt; if (b.zip > 0) b.zip -= dt; if (b.hop > 0) b.hop -= dt; if (b.oiled > 0) b.oiled -= dt; if (b.brake > 0) b.brake -= dt; if (b.bump > 0) b.bump -= dt;
    if (b.wait > 0 && (b.wait -= dt) <= 0) { b.wait = 0; b.vx = b.goX; b.vy = b.goY; this.say?.('late', b); if (b.honk) this.blast(b); }
    if (b.spin) { b.spin *= Math.exp(-TUNE.spin.fade * dt); if (Math.abs(b.spin) < .05) b.spin = 0; } const q = b.ball ? TUNE.ball : TUNE.bobble, beach = b.ball && this.fx.beach;
    if (b.z > 0 || b.vz > 0) { b.vz -= TUNE.grav * (beach ? TUNE.beach.grav : 1) * dt; b.z += b.vz * dt; if (b.z <= 0) { b.z = 0; const up = -b.vz * (b.ball ? beach ? TUNE.beach.bounce : .5 : .15); b.vz = up > 25 ? up : 0; if (up > 25) this.say?.('land', b); } return; }
    const v = Math.hypot(b.vx, b.vy), grip = b.oiled > 0 ? TUNE.oil.grip : 1; if (!v) return; const n = Math.max(0, v * Math.exp(-q.drag * grip * dt) - (q.rub + (b.brake > 0 || b.wait > 0 ? TUNE.brake.rub : 0)) * grip * dt) / v; b.vx *= n; b.vy *= n;
    if (b.spin) { const a = b.spin * TUNE.spin.curve * dt, c = Math.cos(a), s = Math.sin(a); [b.vx, b.vy] = [b.vx * c - b.vy * s, b.vx * s + b.vy * c]; }
  }
  knock(a, b) {
    if (!a.ball && !b.ball && (a.ghost || b.ghost) || b.loose) return; const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || .01, gap = a.r + b.r - d; if (gap <= 0 || Math.abs(a.z - b.z) > 34) return;
    const nx = dx / d, ny = dy / d, ia = 1 / a.mass, ib = 1 / b.mass, rx = a.vx - b.vx, ry = a.vy - b.vy, speed = Math.hypot(rx, ry), part = ease(gap, speed) / (ia + ib); if (gap > .01) this.busy = true;
    a.x -= nx * part * ia; a.y -= ny * part * ia; b.x += nx * part * ib; b.y += ny * part * ib;
    const hit = rx * nx + ry * ny; if (hit <= 0) return; const slide = rx * ny - ry * nx, off = slide / speed * (a.r + b.r);
    const j = TUNE.hit * hit / (ia + ib), kick = b.ball && a.big ? TUNE.bighead.kick : 1;
    a.vx -= nx * j * ia; a.vy -= ny * j * ia; b.vx += nx * j * ib * kick; b.vy += ny * j * ib * kick; if (b.ball && this.fx.beach) b.vz = Math.max(b.vz, hit * TUNE.beach.lift);
    // A glancing hit drags the ball's skin round with it, but only as hard as the two are pressed together.
    if (b.ball) { const S = TUNE.spin, most = hit * .08; b.spin = clamp(b.spin + clamp((slide / b.r - b.spin) * S.grip, -most, most), -S.top, S.top); this.lastTouch = { team: a.team, i: a.i }; if (this.fx.through && hit > 20) b.loose = true; }
    this.say?.('knock', { x: a.x + nx * a.r, y: a.y + ny * a.r, hit, nx, ny, off, ball: !!b.ball, a, b });
    // Handbrake: the hit goes through as normal, then the car stops on the spot.
    for (const c of [a, b]) if (c.handbrake) { c.handbrake = false; c.vx = c.vy = 0; c.brake = TUNE.brake.time; this.say?.('handbrake', c); }
  }
  // Pushes a body out of something solid along (nx, ny) and turns it round. spring(speed in) gives the speed out; corner marks a bumper; kind overrides event name.
  bounce(b, nx, ny, gap, spring, corner = null, kind = null) {
    b.x += nx * gap; b.y += ny * gap; if (gap > .01) this.busy = true; const v = b.vx * nx + b.vy * ny; if (v >= 0) return;
    const out = spring(-v); b.vx += nx * (out - v); b.vy += ny * (out - v);
    if (b.spin) {
      const cap = Math.hypot(b.vx, b.vy), S = TUNE.spin, side = clamp(b.spin * b.r * S.wall, v * .45, -v * .45);
      b.vx -= ny * side; b.vy += nx * side; b.spin *= .55;
      const now = Math.hypot(b.vx, b.vy);
      if (now > cap && now > .01) { const k = cap / now; b.vx *= k; b.vy *= k; }
    }
    this.say?.(kind || (corner ? 'bumper' : 'wall'), { x: b.x - nx * b.r, y: b.y - ny * b.r, hit: -v, b, corner });
  }
  round(b, x, y, r, e, kind = null) { const dx = b.x - x, dy = b.y - y, d = Math.hypot(dx, dy) || .01, gap = r + b.r - d; if (gap > 0) this.bounce(b, dx / d, dy / d, gap, v => v * e, null, kind); }
  // The corner bumper is a flat face across the corner. d runs out towards the corner, along runs across it.
  pad(b, e) {
    const p = padOf(this.fx.bumpers); if (b.z >= p.h) return; const sx = Math.sign(b.x) || 1, sy = Math.sign(b.y) || 1, u = Math.abs(b.x) - AX + ROUND, w = Math.abs(b.y) - AY + ROUND, d = (u + w) * HALF, along = (u - w) * HALF;
    if (d <= p.face - b.r || Math.abs(along) >= p.half + b.r) return;
    let out = d - p.face, side = along - clamp(along, -p.half, p.half), far = Math.hypot(out, side); if (out >= 0) { side = 0; far = -out; out = -1; } else { out /= far; side /= far; }
    const gap = b.r - far; if (gap <= 0) return;
    // The pop adds its own energy to whatever bounces back. It has to re-cock first, so a pinched body isn't fired over and over.
    const ready = b.hop <= 0, spring = v => ready ? Math.min(p.top, Math.hypot(v * p.back, speedToRoll(b.ball ? TUNE.ball : TUNE.bobble, p.pop))) : v * e, into = (b.vx * sx * (out + side) + b.vy * sy * (out - side)) < 0;
    this.bounce(b, sx * (out + side) * HALF, sy * (out - side) * HALF, ease(gap, Math.hypot(b.vx, b.vy)), spring, ready ? [sx, sy] : null); if (into && ready) b.hop = .15;
  }
  // Things that act on whatever touches them, once per step: boxes and field power-ups.
  touch(b) {
    if (!b.ball && this.scored === null && b.z < 30 && this.boxes.length) {
      for (let i = this.boxes.length - 1; i >= 0; i--) {
        const box = this.boxes[i];
        if (Math.hypot(b.x - box.x, b.y - box.y) < b.r + 19) {
          this.hand[b.team] = this.picked[b.team] = box.kind;
          this.boxes.splice(i, 1);
          this.say?.('box', { ...box, b });
          break;
        }
      }
    }
    for (const f of this.fields) {
      const p = PIECE[f.kind], dx = b.x - f.x, dy = b.y - f.y;
      if (f.kind === 'boost') { const v = Math.hypot(b.vx, b.vy); if (b.zip <= 0 && b.z < 4 && v > 12 && this.over(b, f)) { const n = Math.min(TUNE.boost.top, Math.max(v * TUNE.boost.times, TUNE.boost.least)), c = Math.cos(f.a), s = Math.sin(f.a); b.vx = c * n; b.vy = s * n; b.zip = .4; this.say?.('boost', b); } }
      else if (f.kind === 'goo' && b.z < 4 && Math.hypot(dx, dy) < p.r + b.r * .4) { if (Math.hypot(b.vx, b.vy) > 20) this.say?.('goo', b); b.vx = b.vy = b.vz = 0; if (b.ball) b.spin = 0; }
      else if (f.kind === 'oil') { if (b.z < 4 && Math.hypot(dx, dy) < p.r + b.r * .4 && Math.hypot(b.vx, b.vy) > 12) { if (b.oiled <= 0) this.say?.('oil', b); b.oiled = TUNE.oil.time; b.oily = true; } }
      else if (b.ball) continue; // the rest only act on cars
      else if (f.kind === 'camera') { if (b.brake <= 0 && b.z < 4 && Math.hypot(b.vx, b.vy) > TUNE.camera.limit && this.over(b, f)) { b.brake = TUNE.brake.time; f.shot = this.t; this.say?.('camera', { f, b }); } }
      else if (f.kind === 'bump') { if (b.z < 4 && this.over(b, f)) { if (b.bump <= 0 && Math.hypot(b.vx, b.vy) > 12) { b.vx *= TUNE.bump.keep; b.vy *= TUNE.bump.keep; this.say?.('bump', b); } b.bump = .15; } }
      else if (f.kind === 'roundabout') this.circle(b, f);
      else if (f.kind === 'cones' && b.z < p.h) conesOf(f).forEach(([x, y], i) => { if (!(f.down >> i & 1) && Math.hypot(b.x - x, b.y - y) < b.r + p.cone) { f.down |= 1 << i; this.say?.('cone', { x, y, b, off: true }); } });
    }
  }
  // Is a body's middle on (or nearly on) a flat rectangle?
  over(b, f) { const p = PIECE[f.kind], dx = b.x - f.x, dy = b.y - f.y, c = Math.cos(f.a), s = Math.sin(f.a), m = b.r * .4; return Math.abs(dx * c + dy * s) < p.hx + m && Math.abs(dy * c - dx * s) < p.hy + m; }
  // Mini-Roundabout: turns a car into the lane, takes it half way round clockwise as seen from above, then lets go.
  // b.lap is how far round is left to go; -1 means it has been round and has to leave before going again.
  circle(b, f) {
    const p = PIECE.roundabout, dx = b.x - f.x, dy = b.y - f.y, d = Math.hypot(dx, dy) || .01, v = Math.hypot(b.vx, b.vy);
    if (d > p.r) { if (b.lap && !this.fields.some(q => q.kind === 'roundabout' && Math.hypot(b.x - q.x, b.y - q.y) <= p.r)) b.lap = 0; return; } if (b.z >= 4 || v < 30 || b.lap < 0) return;
    const at = Math.atan2(dy, dx); if (!b.lap) { b.lap = Math.PI; this.say?.('roundabout', b); } else { const by = Math.atan2(Math.sin(at - b.at), Math.cos(at - b.at)); if (by > 0) b.lap -= by; if (b.lap <= 0) { b.lap = -1; return; } }
    b.at = at; const to = at + Math.PI / 2 - clamp((p.lane - d) / p.lane * 1.6, -1, 1), now = Math.atan2(b.vy, b.vx), most = v * STEP / 11, turn = clamp(Math.atan2(Math.sin(to - now), Math.cos(to - now)), -most, most);
    b.vx = Math.cos(now + turn) * v; b.vy = Math.sin(now + turn) * v;
  }
  // A ramp is a plain slope. Whatever is on it follows the surface, so it only ever trades speed for height.
  climb(b, p, c, s, top) {
    const e = b.vx ** 2 + b.vy ** 2 + b.vz ** 2;
    const capTop = Math.min(top, b.z + e / (2 * TUNE.grav));
    const pay = e ? Math.sqrt(Math.max(0, 1 - 2 * TUNE.grav * Math.max(0, capTop - b.z - .05) / e)) : 0; b.z = capTop; b.vx *= pay; b.vy *= pay; b.vz *= pay;
    const on = b.vx * c + b.vy * s, k = p.h / (p.hx * 2), len = Math.hypot(1, k), into = b.vz - on * k; if (into >= 0) return;
    if (on > 120 && b.skip <= 0) { b.skip = .35; this.say?.('ramp', b); }
    const along = (on + b.vz * k) / len, flat = along / len - on; b.vx += c * flat; b.vy += s * flat; b.vz = along * k / len;
  }
  // Ramps and Blocks: turned rectangles you bounce off, except up the low end of a ramp. Cones only stop the ball.
  solid(b) {
    for (const f of this.fields) {
      const p = PIECE[f.kind]; if (!p.solid || b.z > p.h) continue;
      if (f.kind === 'cones') { if (b.ball) conesOf(f).forEach(([x, y], i) => { if (!(f.down >> i & 1)) this.round(b, x, y, p.cone, .7, 'cone'); }); continue; }
      const dx = b.x - f.x, dy = b.y - f.y, c = Math.cos(f.a), s = Math.sin(f.a), lx = dx * c + dy * s, ly = -dx * s + dy * c, qx = clamp(lx, -p.hx, p.hx), qy = clamp(ly, -p.hy, p.hy); let ox = lx - qx, oy = ly - qy, d = Math.hypot(ox, oy); if (d >= b.r) continue;
      const v = Math.hypot(b.vx, b.vy);
      if (f.kind === 'ramp') { const top = (qx + p.hx) / (p.hx * 2) * p.h; if (b.z > top) continue; if (top - b.z < 8) { if (d < .01) this.climb(b, p, c, s, top); continue; } }
      if (d < .01) { const px = p.hx - Math.abs(lx), py = p.hy - Math.abs(ly); if (px < py) { ox = Math.sign(lx) || 1; oy = 0; d = -px; } else { ox = 0; oy = Math.sign(ly) || 1; d = -py; } } else { ox /= d; oy /= d; }
      this.bounce(b, ox * c - oy * s, ox * s + oy * c, ease(b.r - d, v), q => q * .85);
    }
  }
  walls(b) {
    const e = (b.ball ? TUNE.ball : TUNE.bobble).bounce, back = v => v * e; this.pad(b, e);
    const u = Math.abs(b.x) - AX + ROUND, w = Math.abs(b.y) - AY + ROUND, far = Math.hypot(u, w);
    if (u > 0 && w > 0 && far > ROUND - b.r) this.bounce(b, -Math.sign(b.x) * u / far, -Math.sign(b.y) * w / far, far - ROUND + b.r, back);
    if (b.z < GOAL_H) for (const [x, y] of this.fx.small ? NARROW : WIDE) this.round(b, x, y, 4, .8, 'post');
    if (Math.abs(b.y) > AY - b.r) this.bounce(b, 0, -Math.sign(b.y), Math.abs(b.y) - AY + b.r, back);
    const ax = Math.abs(b.x), ay = Math.abs(b.y), top = b.ball ? b.z + b.r * 1.6 : b.z, W = this.goalW;
    if (b.ball && ax > AX - b.r && ay < W && this.scored === null && this.shut(Math.sign(b.x))) return this.bounce(b, -Math.sign(b.x), 0, ax - AX + b.r, back, null, 'barrier');
    if (ax > AX + 2 || ax > AX - b.r && ay < W && top < GOAL_H) {
      if (ax > AX && ay > W - b.r) this.bounce(b, 0, -Math.sign(b.y), ay - W + b.r, back);
      if (ax > AX + DEEP - b.r) this.bounce(b, -Math.sign(b.x), 0, ax - AX - DEEP + b.r, b.ball ? v => v * .25 : back);
    } else if (ax > AX - b.r) this.bounce(b, -Math.sign(b.x), 0, ax - AX + b.r, back, null, ay < W && top >= GOAL_H && b.z < GOAL_H + 14 ? 'post' : null);
  }
  settle() {
    if (this.scored === null) for (const b of this.all) Object.assign(b, IDLE);
    if (this.scored === null) this.ball.spin = 0;
    const M = MODES[this.mode], s = this.score;
    if (this.scored !== null) { s[this.scored]++; if (s[this.scored] >= M.goals || this.golden) { this.winner = this.scored; return 'end'; } }
    if (this.turn >= M.turns && !this.golden) { if (s[0] !== s[1]) { this.winner = s[0] > s[1] ? 0 : 1; return 'end'; } this.golden = true; return 'golden'; }
    return this.scored !== null ? 'goal' : 'turn';
  }
}
