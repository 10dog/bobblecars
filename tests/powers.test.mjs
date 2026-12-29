import test from 'node:test';
import assert from 'node:assert/strict';
import { TUNE, Match, AX, GOAL_W, SMALL_W, PIECE, POWERS, STEP, conesOf, launchOf, pickPower } from '../src/rules.js';
import { botUse, think } from '../src/bot.js';

// Every body parked along the bottom wall, out of the way. Tests move in what they need.
function lab() {
  const m = new Match('qualifier', 1);
  m.kickoff('forward', 'box');
  m.launch([[], []]);
  m.bobbles.forEach((b, i) => { b.x = -170 + i * 45; b.y = 190; });
  Object.assign(m.ball, { x: 200, y: 150 });
  return m;
}
const speed = b => Math.hypot(b.vx, b.vy);
const run = (m, n) => { for (let i = 0; i < n; i++) m.step(); return m; };
const put = (m, kind, x, y, a = 0) => { m.hand[0] = kind; assert.ok(m.use(0, { x, y, a }), `${kind} placed`); return m.fields.at(-1); };
const give = (m, kind, i = 0) => { m.hand[0] = kind; assert.ok(m.use(0, { i }), `${kind} used`); return m.bobbles[i]; };
const events = m => { const l = []; m.say = (k, d) => l.push([k, d]); return l; };
// Launches team 0's first car along (x, y) and nothing else.
const go = (m, x, y = 0) => m.launch([[[x, y]], []]);

test('every power-up can be used, cleared, cloned and replayed the same', () => {
  for (const [kind, p] of Object.entries(POWERS)) {
    const make = () => {
      const m = new Match('qualifier', 5); m.kickoff('forward', 'box'); m.hand[0] = kind;
      assert.ok(m.use(0, p.use === 'field' ? { x: 30, y: 60, a: .5 } : { i: 1, team: 0 }), kind);
      assert.equal(m.hand[0], null);
      m.launch([[[1, .5], [.9, 0], [1, .1], [.7, -.4]], [[-1, .3], [-1, 0], [-.8, .2], [-1, -.2]]]);
      return m;
    };
    const a = make(), b = make(); run(a, 60); run(b, 60);
    const c = Match.from(JSON.parse(JSON.stringify(b.clone())));
    for (const q of [a, b, c]) for (let i = 0; i < 900 && !q.step(); i++);
    const end = q => JSON.stringify([q.all.map(o => [o.x, o.y, o.z, o.vx, o.vy]), q.fields, q.t, q.scored]);
    assert.equal(end(a), end(b), kind); assert.equal(end(a), end(c), `${kind} through postMessage`);
    for (const o of a.all) assert.ok([o.x, o.y, o.z, o.vx, o.vy].every(Number.isFinite), kind);
    a.clearTurn();
    assert.ok(!a.fields.length && !Object.keys(a.fx).length && a.bobbles.every(o => !o.ghost && !o.late && !o.nos && !o.handbrake && !o.honk && !o.magnet && !o.oily) && !a.ball.loose, kind);
  }
});

test('Oil Slick makes cars and the ball slide further, and wears off', () => {
  for (const pick of [m => m.bobbles[0], m => m.ball]) {
    const far = oily => { const m = lab(), b = pick(m); if (oily) put(m, 'oil', -120, -60); Object.assign(b, { x: -200, y: -60, vx: 330 }); run(m, 60); if (oily) assert.ok(b.oily); run(m, 60); const v = speed(b); run(m, 60); if (oily) assert.ok(b.oiled <= 0); return v; };
    assert.ok(far(true) > far(false) + 60, `${far(true)} vs ${far(false)}`);
  }
});

test('Late Run holds still, then launches at full speed', () => {
  const m = lab(), b = give(m, 'late'); Object.assign(b, { x: -200, y: -60 });
  go(m, 1); run(m, Math.floor(TUNE.late.hold / STEP) - 2);
  assert.equal(b.x, -200); assert.ok(!m.resting);
  run(m, 5);
  assert.ok(speed(b) > TUNE.launch * .95 && b.x > -200);
  const idle = lab(); give(idle, 'late'); idle.launch([[], []]); run(idle, 20); assert.ok(idle.resting); // no aim, nothing to wait for
});

test('NOS launches 1.45 times faster', () => {
  const m = lab(), b = give(m, 'nos'); go(m, 1);
  assert.ok(Math.abs(speed(b) - TUNE.launch * 1.45) < .01); assert.equal(launchOf(b), speed(b));
});

test('Speed Camera brakes fast cars and leaves slow cars and the ball alone', () => {
  const cross = (pick, v) => { const m = lab(), log = events(m), b = pick(m); put(m, 'camera', -100, -60); Object.assign(b, { x: -150, y: -60, vx: v }); run(m, 70); return { b, shots: log.filter(e => e[0] === 'camera').length }; };
  const free = v => { const m = lab(), b = m.bobbles[0]; Object.assign(b, { x: -150, y: -60, vx: v }); run(m, 70); return b.x; };
  const fast = cross(m => m.bobbles[0], 560), slow = cross(m => m.bobbles[0], 200), ball = cross(m => m.ball, 560);
  assert.equal(fast.shots, 1); assert.ok(speed(fast.b) < 1 && fast.b.x < -30, `stopped at ${fast.b.x}`);
  assert.equal(slow.shots, 0); assert.equal(slow.b.x, free(200));
  assert.equal(ball.shots, 0); assert.ok(speed(ball.b) > 300);
});

test('Speed Camera box and pole are not solid', () => {
  const m = lab(), b = m.ball; put(m, 'camera', 0, -60); Object.assign(b, { x: -60, y: -60 + PIECE.camera.hy + 6, vx: 300 });
  run(m, 60); assert.ok(b.x > 40 && Math.abs(b.y - (-60 + PIECE.camera.hy + 6)) < .01);
});

test('Handbrake passes the hit on, then stops the car dead where it hit', () => {
  const kick = brake => { const m = lab(), b = m.bobbles[0]; if (brake) give(m, 'handbrake'); Object.assign(b, { x: -150, y: -60, vx: 500 }); Object.assign(m.ball, { x: -90, y: -60 }); let at = null; m.say = k => { if (k === 'handbrake') at = b.x; }; run(m, 40); return { m, b, at }; };
  const a = kick(true), n = kick(false);
  assert.ok(a.at !== null && Math.abs(a.b.x - a.at) < .01 && speed(a.b) === 0);
  assert.equal(a.m.ball.vx, n.m.ball.vx); assert.ok(n.b.x > a.b.x + 10);
  const m = lab(), b = give(m, 'handbrake'), foe = m.bobbles[4]; Object.assign(b, { x: -150, y: -60, vx: 500 }); Object.assign(foe, { x: -100, y: -60 }); run(m, 40);
  assert.equal(speed(b), 0); assert.ok(speed(foe) > 200);
});

test('Small Goals narrows the mouth for shots, posts and cars parked in the goal', () => {
  assert.ok(SMALL_W < GOAL_W);
  const shoot = small => { const m = lab(); if (small) { m.hand[0] = 'small'; m.use(0); } Object.assign(m.ball, { x: AX - 60, y: (SMALL_W + GOAL_W) / 2, vx: 500 }); for (let i = 0; i < 60 && m.scored === null; i++) m.step(); return m.scored; };
  assert.equal(shoot(false), 0); assert.equal(shoot(true), null);
  const m = lab(), log = events(m); m.hand[0] = 'small'; m.use(0); assert.equal(m.goalW, SMALL_W);
  Object.assign(m.ball, { x: AX - 40, y: SMALL_W, vx: 400 }); run(m, 20); assert.ok(log.some(e => e[0] === 'post'));
  const p = lab(), b = p.bobbles[0]; Object.assign(b, { x: AX + 30, y: GOAL_W - b.r }); p.hand[0] = 'small'; p.use(0);
  assert.ok(b.y <= SMALL_W - b.r + .02, `car left at ${b.y}`);
  p.startTurn(); assert.equal(p.goalW, GOAL_W);
});

test('Honk shoves only what is close, and nothing far away', () => {
  const m = lab(), b = give(m, 'honk'), near = m.bobbles[4], far = m.bobbles[5];
  Object.assign(b, { x: 0, y: -60 }); Object.assign(near, { x: 45, y: -60 }); Object.assign(far, { x: -200, y: -60 }); Object.assign(m.ball, { x: 0, y: -100 });
  m.launch([[], []]);
  assert.ok(near.vx > 120 && near.vy === 0); assert.ok(m.ball.vy < -150); assert.equal(speed(far), 0); assert.equal(speed(b), 0);
});

test('Through Ball: the kick connects, then the ball passes through every car', () => {
  const shoot = on => { const m = lab(); if (on) { m.hand[0] = 'through'; m.use(0); } const [k, wall] = [m.bobbles[0], m.bobbles[4]]; Object.assign(m.ball, { x: -100, y: -60 }); Object.assign(k, { x: -140, y: -60, vx: 500 }); Object.assign(wall, { x: 100, y: -60 }); run(m, 80); return { m, wall }; };
  const on = shoot(true), off = shoot(false);
  assert.ok(on.m.ball.loose && on.m.ball.x > on.wall.x + 40); assert.equal(speed(on.wall), 0); assert.equal(on.wall.x, 100);
  assert.ok(speed(off.wall) > 20 || off.wall.x > 101);
  on.m.clearTurn(); assert.ok(!on.m.ball.loose);
});

test('Through Ball shuts only the goal its user attacks, also after Swap Goals', () => {
  const shoot = (team, side, swap) => { const m = lab(), log = events(m); m.hand[team] = 'through'; m.use(team); if (swap) { m.hand[0] = 'swap'; m.use(0); } Object.assign(m.ball, { x: side * (AX - 60), y: 0, vx: side * 500 }); for (let i = 0; i < 60 && m.scored === null; i++) m.step(); return { scored: m.scored, hit: log.some(e => e[0] === 'barrier'), vx: m.ball.vx * side }; };
  for (const team of [0, 1]) for (const swap of [false, true]) {
    const theirs = (team ? -1 : 1) * (swap ? -1 : 1), shut = shoot(team, theirs, swap), open = shoot(team, -theirs, swap);
    assert.equal(shut.scored, null); assert.ok(shut.hit && shut.vx < -100, 'bounced back into play');
    assert.equal(open.scored, 1 - team); assert.ok(!open.hit);
  }
});

test('Roadworks Cones stop the ball, and a car knocks out only the cone it hits', () => {
  const m = lab(), log = events(m), f = put(m, 'cones', 0, -60);
  assert.equal(conesOf(f).length, 3); assert.ok(Math.abs(conesOf(f)[1][1] - conesOf(f)[0][1] - TUNE.ball.r * 2) < .01);
  Object.assign(m.ball, { x: -60, y: -60, vx: 300 }); run(m, 60);
  assert.ok(m.ball.vx < 0 && log.some(e => e[0] === 'cone' && !e[1].off)); assert.equal(f.down, 0);
  Object.assign(m.ball, { x: 200, y: 150, vx: 0, vy: 0 });
  const car = m.bobbles[0], free = lab(), same = free.bobbles[0], from = { x: -60, y: -60 - 27 - 14, vx: 300 };
  Object.assign(car, from); Object.assign(same, from); run(m, 60); run(free, 60);
  assert.equal(f.down, 1); assert.equal(car.x, same.x, 'cones never slow a car');
  // The gap the car left is open; the cones still standing are not.
  Object.assign(car, { x: -300, y: 100, vx: 0, vy: 0 }); Object.assign(m.ball, { x: -60, y: -60 - 27 - 14, vx: 300, vy: 0, spin: 0 }); run(m, 60); assert.ok(m.ball.x > 20);
  Object.assign(m.ball, { x: -60, y: -60 + 27, vx: 300, vy: 0, spin: 0 }); run(m, 40); assert.ok(m.ball.x < 0);
});

test('Magnet bends a close ball in, but not a far or a resting one', () => {
  const pass = (on, y, v = 300) => { const m = lab(), b = m.bobbles[0]; if (on) give(m, 'magnet'); Object.assign(b, { x: 0, y: -60 }); m.launch([[], []]); Object.assign(m.ball, { x: -90, y: -60 + y, vx: v, vy: 0 }); run(m, 50); return m.ball; };
  const bent = pass(true, 60), plain = pass(false, 60);
  assert.ok(bent.y < plain.y - 3 && bent.y > plain.y - 60, `${bent.y} vs ${plain.y}`);
  assert.equal(pass(true, 160).y, pass(false, 160).y); assert.equal(pass(true, 60, 0).x, -90);
});

test('Speed Bump slows a car once per crossing and ignores the ball', () => {
  const cross = (pick, on) => { const m = lab(), log = events(m), b = pick(m); if (on) put(m, 'bump', -100, -60); Object.assign(b, { x: -150, y: -60, vx: 400 }); run(m, 60); return { v: speed(b), n: log.filter(e => e[0] === 'bump').length }; };
  const car = m => m.bobbles[0], ball = m => m.ball;
  assert.equal(cross(car, true).n, 1); assert.ok(cross(car, true).v < cross(car, false).v * .6);
  assert.equal(cross(ball, true).v, cross(ball, false).v);
});

test('Mini-Roundabout sweeps cars round clockwise and the ball rolls straight over', () => {
  for (const v of [420, 580, 860]) for (const off of [-12, 0, 12]) {
    const m = lab(), b = m.bobbles[0]; put(m, 'roundabout', 0, -60); Object.assign(b, { x: -70, y: -60 + off, vx: v });
    let round = 0, last = null, out = false;
    for (let i = 0; i < 200 && !out; i++) { m.step(); const d = Math.hypot(b.x, b.y + 60); if (d < PIECE.roundabout.r) { const a = Math.atan2(b.y + 60, b.x); if (last !== null) round += Math.atan2(Math.sin(a - last), Math.cos(a - last)); last = a; } else if (last !== null) out = true; }
    // y runs down the screen, so clockwise from above is a growing angle.
    assert.ok(out && round > 2.4 && round < 5, `${v} ${off}: out ${out}, went ${round}`); assert.ok(speed(b) <= v);
  }
  const roll = on => { const m = lab(); if (on) put(m, 'roundabout', 0, -60); Object.assign(m.ball, { x: -70, y: -60, vx: 300 }); run(m, 80); return [m.ball.x, m.ball.y]; };
  assert.deepEqual(roll(true), roll(false));
});

test('Boost works across its whole rectangle and nowhere else', () => {
  const at = (x, y, a) => { const m = lab(), log = events(m); put(m, 'boost', 0, -60, a); Object.assign(m.ball, { x, y: -60 + y, vx: 20 }); m.step(); return log.some(e => e[0] === 'boost'); };
  assert.ok(at(18, 14, 0) && at(-14, 18, Math.PI / 2)); assert.ok(!at(0, 24, 0) && !at(28, 0, 0));
});

test('the bot can play every power-up, and keeps thinking with it in play', () => {
  for (const kind of Object.keys(POWERS)) {
    const m = new Match('qualifier', 3); m.kickoff('forward', 'zone'); m.hand[1] = kind; Object.assign(m.ball, { x: 120, y: 20 });
    let used = null; for (let i = 0; i < 12 && !used; i++) used = botUse(m, 1, 'van');
    assert.equal(used, kind); assert.equal(m.hand[1], null);
    for (const v of think(m, 1, 'easy', 'van')) assert.ok(v.every(Number.isFinite));
  }
});

test('custom item pool restricts crate drops and empty pool spawns no crates', () => {
  const pool = ['boost', 'nos'];
  for (let i = 0; i < 20; i++) assert.ok(pool.includes(pickPower(i / 20, pool)));
  assert.equal(pickPower(0.5, []), null);

  const m = new Match('qualifier', 7, pool);
  m.kickoff('forward', 'zone');
  for (let t = 0; t < 12; t++) { m.startTurn(); for (const b of m.boxes) assert.ok(pool.includes(b.kind)); m.boxes = []; }
  assert.deepEqual(m.clone().pool, pool);

  const none = new Match('qualifier', 7, []);
  none.kickoff('forward', 'zone');
  for (let t = 0; t < 10; t++) none.startTurn();
  assert.equal(none.boxes.length, 0);
});
