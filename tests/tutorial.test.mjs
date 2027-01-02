import test from 'node:test';
import assert from 'node:assert/strict';
import { Match, MODES } from '../src/rules.js';
import { think, botUse } from '../src/bot.js';
import { Tutorial, Sketch, LINES, CRATES, GUIDED, BARRY, YOU, PACE, lineUp, showOff, stripSpot } from '../src/tutorial.js';

const still = [undefined, undefined, undefined, undefined], one = [[.5, 0], ...still.slice(1)], all = still.map(() => [.3, 0]);
const begin = (pool = null, seed = 7) => { const m = new Match('tutorial', seed, pool), g = new Tutorial(); m.kickoff(...lineUp(0)); g.startTurn(m); return { m, g }; };
// Plays the current turn without physics: what was aimed, who picked the crate up, and who scored.
function turn({ m, g }, mine = all, { grab = null, goal = null } = {}) {
  g.reveal([mine, all]); m.launch([mine, all]); g.launched(); m.scored = goal;
  if (grab !== null) { const box = m.boxes.shift(); m.hand[grab] = m.picked[grab] = box.kind; }
  const r = m.settle(); if (r === 'goal') m.kickoff(...lineUp(1 - goal));
  if (r !== 'end') g.startTurn(m);
  return r;
}

test('the tutorial is a hidden first-to-2 mode', () => {
  assert.equal(MODES.tutorial.goals, 2); assert.equal(MODES.tutorial.hidden, true);
  const t = begin(); assert.equal(turn(t, all, { goal: YOU }), 'goal'); assert.equal(turn(t, all, { goal: YOU }), 'end'); assert.equal(t.m.winner, YOU);
});

test('turns keep counting through an early goal', () => {
  const t = begin(); assert.deepEqual(t.g.say(t.m), [LINES.open]); assert.equal(t.g.clock, false);
  turn(t, all, { goal: BARRY }); assert.equal(t.g.turn, 2); assert.ok(t.g.say(t.m).includes(LINES.goalBarry)); assert.ok(!t.g.say(t.m).includes(LINES.open));
  turn(t, all, { goal: YOU }); assert.equal(t.g.turn, 3); assert.ok(t.g.say(t.m).includes(LINES.goalYou)); assert.ok(t.g.arrows);
  turn(t); assert.equal(t.g.turn, 4); assert.equal(t.g.arrows, null); assert.equal(t.g.clock, true);
});

test('turn 2 nudges a player who aimed one car or none, and nobody else', () => {
  for (const [plan, line] of [[one, LINES.oneCar], [still, LINES.noCars], [all, null]]) {
    const t = begin(); turn(t, plan); const said = t.g.say(t.m);
    assert.equal(said.includes(LINES.oneCar), line === LINES.oneCar); assert.equal(said.includes(LINES.noCars), line === LINES.noCars);
    assert.ok(said.includes(LINES.crate)); turn(t, one); assert.ok(!t.g.say(t.m).includes(LINES.oneCar));
  }
});

test('the first two crates are Boost then Big Lad whatever Match Items says', () => {
  for (const pool of [null, [], ['goo'], ['bighead']]) for (let seed = 1; seed < 9; seed++) {
    const t = begin(pool, seed), seen = [], forced = [];
    for (let n = 0; n < 8; n++) { if (t.m.fresh.length) seen.push([t.m.turn, t.m.boxes.at(-1).kind]); forced.push(t.g.forced); assert.deepEqual(t.m.pool, pool); turn(t, all, { grab: t.m.boxes.length ? YOU : null }); }
    assert.deepEqual(seen.slice(0, 2), [[2, CRATES[0]], [5, CRATES[1]]]);
    assert.deepEqual(forced.slice(0, 6), [['boost'], ['boost'], ['bighead'], ['bighead'], ['bighead'], null]);
    if (pool) assert.ok(seen.slice(2).every(([, k]) => pool.includes(k))); if (pool?.length === 0) assert.equal(seen.length, 2);
  }
});

test('the same crates come back when a match is replayed from its seed and the logged pools', () => {
  const t = begin(['goo'], 99), r = new Match('tutorial', 99, ['goo']); r.kickoff(...lineUp(0));
  for (let n = 0; n < 9; n++) {
    const was = r.pool; if (t.g.forced) r.pool = t.g.forced; r.startTurn(); r.pool = was;
    assert.deepEqual(r.boxes, t.m.boxes); assert.equal(r.seed, t.m.seed);
    r.launch([all, all]); r.scored = null; r.settle(); turn(t);
  }
});

test('grabbing a crate points at the power-up on the next turn only', () => {
  const t = begin(); turn(t); turn(t, all, { grab: YOU });
  assert.ok(t.g.points(t.m)); assert.ok(t.g.say(t.m).includes(LINES.mine.boost));
  const u = { m: t.m.clone(), g: t.g }; assert.ok(u.m.use(YOU, stripSpot(u.m))); assert.equal(t.g.points(u.m), false);
  turn(t); assert.equal(t.g.points(t.m), false); assert.equal(t.m.hand[YOU], 'boost');
});

test('Barry always plays a set power-up the turn after he grabs it, even after a goal', () => {
  for (const goal of [null, YOU]) for (const no of [botUse, () => null]) {
    const t = begin(); turn(t); assert.equal(t.g.use(t.m, 'bus', no), null); turn(t, all, { grab: BARRY, goal });
    assert.equal(t.m.turn, 3); assert.equal(t.g.use(t.m, 'bus', no), 'boost'); assert.equal(t.m.fields[0].kind, 'boost'); assert.equal(t.m.hand[BARRY], null);
    assert.ok(t.g.say(t.m).includes(LINES.barry.boost)); assert.equal(t.g.points(t.m), false);
  }
  const t = begin(); t.m.hand[BARRY] = 'bighead'; assert.equal(t.g.use(t.m, 'bus', () => null), 'bighead'); assert.ok(t.m.bobbles.some(b => b.team === BARRY && b.big));
});

test('a power-up Barry plays is seen working when nobody gets in the way', () => {
  for (let n = 0; n < 12; n++) {
    const t = begin(null, n + 1); t.m.hand[BARRY] = 'boost'; t.g.use(t.m, 'bus', botUse);
    const plan = t.g.settle(t.m, n % 2 ? think(t.m, BARRY, 'easy', 'bus') : still.map(() => [0, 0])), s = t.m.clone(); let zips = 0;
    s.say = k => { if (k === 'boost') zips++; }; s.launch([[], plan]); while (!s.step()); assert.ok(zips > 0, `try ${n}`);
  }
  const m = begin().m; m.hand[BARRY] = 'bighead'; m.use(BARRY, { i: 2 }); assert.ok(Math.hypot(...showOff(m, still.map(() => [0, 0]), 'bighead')[2]) > .9);
});

test('an ungrabbed crate stays, through a goal too', () => {
  const t = begin(); turn(t); assert.ok(t.g.say(t.m).includes(LINES.crate));
  turn(t, all, { goal: YOU }); assert.equal(t.m.boxes[0].kind, 'boost'); assert.ok(t.g.say(t.m).includes(LINES.crateLeft));
  turn(t); assert.equal(t.m.boxes.length, 1);
  turn(t); assert.equal(t.m.boxes.length, 2);
});

test('turn 4 hides the arrows, starts the clock and says so once', () => {
  const t = begin(); for (let n = 0; n < GUIDED; n++) { assert.ok(t.g.arrows); assert.equal(t.g.clock, false); assert.ok(!t.g.say(t.m).includes(LINES.live)); turn(t); }
  assert.equal(t.g.arrows, null); assert.equal(t.g.clock, true); assert.deepEqual(t.g.say(t.m), [LINES.live]);
  turn(t); assert.deepEqual(t.g.say(t.m), []);
});

test('the arrows move smoothly and end exactly on the plan', () => {
  const plan = [[.9, .1], undefined, [-.4, .6], [0, -1]], end = plan.map(p => p || [0, 0]);
  const run = (s, secs) => { let most = 0; for (let t = 0, was = s.arrows; t < secs; t += 1 / 60) { s.t += 1 / 60; const now = s.arrows; now.forEach((p, i) => { most = Math.max(most, Math.hypot(p[0] - was[i][0], p[1] - was[i][1])); assert.ok(Math.hypot(...p) <= 1.0001); }); was = now; } return most; };
  for (let n = 0; n < 40; n++) {
    const s = new Sketch(); s.draw(plan); assert.deepEqual(s.arrows, still.map(() => [0, 0])); assert.ok(run(s, 8) < .1); assert.ok(s.done); assert.deepEqual(s.arrows, end);
    const again = [[.1, .9], [.5, .5], undefined, [0, -1]]; s.draw(again); assert.deepEqual(s.arrows, end); assert.ok(run(s, 8) < .1); assert.deepEqual(s.arrows, again.map(p => p || [0, 0]));
    // Ready pressed part way through, or before he has drawn anything at all.
    const h = new Sketch(); if (n) h.draw(plan); run(h, n * .15); const was = h.arrows; h.hurry(plan); assert.deepEqual(h.arrows, was); assert.ok(run(h, PACE.hurry + .1) < .2); assert.deepEqual(h.arrows, end);
  }
});

test('the banner never says more than two things', () => {
  const t = begin(); for (let n = 0; n < 8; n++) { assert.ok(t.g.say(t.m).length <= 2); turn(t, n % 2 ? one : still, { grab: t.m.boxes.length ? n % 2 : null, goal: n === 1 ? YOU : null }); t.g.use(t.m, 'bus', botUse); }
});
