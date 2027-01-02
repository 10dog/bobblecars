import test from 'node:test';
import assert from 'node:assert/strict';
import { Match, AX, FORMATIONS, POWERS } from '../src/rules.js';
import { SaveWatch } from '../src/saves.js';
import { tidyPlan, readLog, listMatches, keepMatch } from '../src/replays.js';

// A nearly empty pitch: car 0 of the defenders (team 1, right-hand goal) at `car`, everyone else parked out of the way along the left.
function scene({ last = null, ball, v, car = null, run = [0, 0], setup = null, uses = [] }) {
  const m = new Match('qualifier', 1, []); m.kickoff('forward', 'zone'); m.startTurn();
  m.bobbles.forEach((b, i) => { b.x = -300; b.y = -180 + i * 50; });
  if (car) [m.bobbles[4].x, m.bobbles[4].y] = car;
  m.lastTouch = last; [m.ball.x, m.ball.y] = ball; setup?.(m);
  const watch = new SaveWatch(); watch.reset(uses); m.say = (k, d) => watch.say(k, d);
  m.launch([[], []]); [m.ball.vx, m.ball.vy] = v; [m.bobbles[4].vx, m.bobbles[4].vy] = run;
  for (let end = false; !end;) { watch.before(m); end = m.step(); watch.after(m); }
  return { m, save: watch.best };
}

test('a car in the way of a shot that was going in is a save', () => {
  assert.equal(scene({ ball: [150, 0], v: [420, 0] }).m.scored, 0, 'without the car it is a goal');
  const { m, save } = scene({ ball: [150, 0], v: [420, 0], car: [312, 6] });
  assert.equal(m.scored, null); assert.equal(save.team, 1); assert.equal(save.i, 0); assert.equal(save.kind, null); assert.ok(save.close);
  assert.ok(scene({ ball: [150, 0], v: [420, 0], car: [312, 6], last: { team: 1, i: 0 } }).save, 'the same keeper saving again next turn');
});

test('placed pieces and Small Goals count as saves for the side that played them, and only theirs', () => {
  const block = team => ({ ball: [150, 0], v: [420, 0], setup: m => m.fields.push({ kind: 'block', x: 270, y: 4, a: 0, team }) });
  const own = scene(block(1)); assert.equal(own.m.scored, null); assert.equal(own.save.kind, 'block'); assert.equal(own.save.team, 1); assert.equal(own.save.i, undefined);
  assert.equal(scene(block(0)).save, null, 'attackers blocking their own shot');
  for (const [kind, a] of [['goo', 0], ['boost', Math.PI], ['cones', 0], ['ramp', 0]]) {
    const { m, save } = scene({ ball: [150, 0], v: [420, 0], setup: m => m.fields.push({ kind, x: 265, y: 0, a, team: 1, ...(kind === 'cones' ? { down: 0 } : {}) }) });
    assert.equal(m.scored, null, kind); assert.equal(save?.kind, kind);
  }
  const small = scene({ ball: [150, 82], v: [420, 0], setup: m => { m.fx.small = true; }, uses: [{ t: 1, k: 'small', at: {} }] });
  assert.equal(small.m.scored, null); assert.equal(small.save?.kind, 'small');
});

test('a car swept into the ball by a Mini-Roundabout names it', () => {
  const m = new Match('qualifier', 1, []), watch = new SaveWatch(); m.kickoff('forward', 'zone');
  watch.say('roundabout', m.bobbles[4]);
  m.ball.x = 280; m.ball.y = 0; m.ball.vx = 400; m.bobbles.forEach((b, i) => { b.x = -300; b.y = -180 + i * 50; }); m.scored = null; m.t = 0;
  m.bobbles[4].x = 313; m.bobbles[4].y = 0; m.say = (k, d) => watch.say(k, d); let save = null;
  for (let i = 0; i < 20 && !save; i++) { watch.before(m); m.step(); save = watch.after(m); }
  assert.equal(save?.kind, 'roundabout'); assert.equal(save.i, 0);
});

test('a slow ball dying on the line, an ordinary touch and an own-goal knock are not saves', () => {
  const slow = scene({ ball: [282, 0], v: [58, 0], car: [270, 90] });
  assert.equal(slow.m.scored, null); assert.ok(slow.m.ball.x > AX - 40); assert.equal(slow.save, null);
  assert.equal(scene({ ball: [0, 0], v: [200, 0], car: [60, 5] }).save, null, 'midfield touch on a ball that was not getting there');
  assert.equal(scene({ ball: [150, 160], v: [420, 0], car: [280, 160] }).save, null, 'going wide anyway');
  assert.equal(scene({ ball: [150, 0], v: [-300, 0], car: [80, 5] }).save, null, 'heading away from the goal');
  const own = scene({ ball: [140, 0], v: [0, 0], car: [100, 0], run: [330, 0] });
  assert.ok(own.m.ball.x > 200); assert.equal(own.save, null, 'a defender knocking it towards its own goal');
});

test('a touch that only delays the goal is not a save', () => {
  // A glancing touch: the ball carries on in.
  const { m, save } = scene({ ball: [150, 0], v: [520, 0], car: [250, 30] });
  assert.equal(m.scored, 0); assert.equal(save, null);
});

// Plays a match the way game.js does: crates, both sides using what they hold, tidied arrows, and one turn with its own crate pool.
function playMatch(seed, special) {
  const dice = new Match('qualifier', seed + 1), rnd = (a, b) => a + (b - a) * dice.rnd();
  const m = new Match('qualifier', seed), log = { v: 1, mode: 'qualifier', seed, clubs: ['van', 'bus'], kicks: [] }; let r = 'goal', uses;
  while (r !== 'end') {
    if (r === 'goal') { const forms = Object.keys(FORMATIONS).slice(seed % 5, seed % 5 + 2); m.kickoff(...forms); log.kicks.push({ forms, turns: [] }); }
    const o = m.turn + 1 === special ? ['goo'] : null, pool = m.pool; if (o) m.pool = o; m.startTurn(); m.pool = pool;
    if (o) assert.deepEqual(m.boxes.map(b => b.kind), ['goo']);
    uses = [];
    for (const t of [0, 1]) for (let n = 0; n < 6 && m.hand[t]; n++) {
      const k = m.hand[t], at = POWERS[k].use === 'field' ? { x: rnd(-250, 250), y: rnd(-150, 150), a: rnd(-3, 3) } : POWERS[k].use === 'bobble' ? { i: Math.floor(rnd(0, 4)), team: t } : {};
      if (m.use(t, at)) uses.push({ t, k, at });
    }
    // Everyone goes for the ball, some better than others.
    const p = [0, 1].map(t => tidyPlan(m.bobbles.filter(b => b.team === t).map(b => { const a = Math.atan2(m.ball.y - b.y, m.ball.x - b.x) + rnd(-.3, .3), l = rnd(.3, 1); return [Math.cos(a) * l, Math.sin(a) * l]; })));
    log.kicks.at(-1).turns.push({ u: uses.length ? uses : undefined, p, ...(o ? { o } : {}) });
    m.launch(p); while (!m.step()); r = m.settle();
  }
  return { m, log: JSON.parse(JSON.stringify(log)) };
}

test('a log replays to the same score, winner and length, including a turn with its own crate pool', () => {
  let used = 0;
  for (const seed of [3, 11, 42, 77, 1234, 98765]) {
    const { m, log } = playMatch(seed, 2), back = readLog(log);
    used += log.kicks.flatMap(k => k.turns).filter(t => t.u).length;
    assert.deepEqual(back.score, m.score); assert.equal(back.winner, m.winner); assert.equal(back.turns.length, m.turn);
  }
  assert.ok(used > 10, 'plenty of power-ups were played');
});

test('a turn with its own crate pool only draws from it for that turn', () => {
  const idle = { p: [[], []] }, kinds = turns => readLog({ v: 1, mode: 'qualifier', seed: 9, clubs: ['van', 'bus'], pool: ['oil'], kicks: [{ forms: ['forward', 'zone'], turns }] }).turns.at(-1).before.boxes.map(b => b.kind);
  assert.deepEqual(kinds([idle, { ...idle, o: ['goo'] }, idle, idle, idle, idle]), ['goo', 'oil']);
  assert.deepEqual(kinds([idle, idle, idle, idle, idle, idle]), ['oil', 'oil']);
});

test('tidied arrows survive JSON exactly, so launching them matches the log', () => {
  const p = tidyPlan([[.123456, -.0001], undefined, [-.70710678, .70710678]]);
  assert.deepEqual(JSON.parse(JSON.stringify(p)), [[.123, 0], null, [-.707, .707], null]);
  assert.ok(Object.is(p[0][1], 0)); assert.deepEqual(tidyPlan(p), p);
});

test('an old shared link and a broken log are both read safely', () => {
  const old = { v: 1, mode: 'nope', seed: 5, clubs: ['van', 'bus'], kicks: [{ forms: ['forward', 'zone'], turns: [{ p: [[[1, 0], null, null, null], [null, null, null, null]] }] }] };
  assert.equal(readLog(old).turns.length, 1);
  assert.equal(readLog({ ...old, kicks: [{ forms: ['x', 'y'], turns: [{}] }] }).turns.length, 0);
});

function fakeStore(room = Infinity) {
  const d = new Map();
  return { get length() { return d.size; }, key: i => [...d.keys()][i], getItem: k => d.get(k) ?? null, removeItem: k => d.delete(k), setItem(k, v) { let n = v.length; for (const [q, s] of d) if (q !== k) n += s.length; if (n > room) throw Error('QuotaExceededError'); d.set(k, v); } };
}
const entry = (id, at, pad = 0) => ({ id, at, score: [0, 0], log: { v: 1, clubs: ['van', 'bus'], kicks: [], pad: 'x'.repeat(pad) } });

test('match history updates in place, drops the oldest, and never throws', () => {
  const s = fakeStore(); s.setItem('headknock', '{}');
  for (let i = 0; i < 30; i++) keepMatch(s, entry('m' + i, i));
  keepMatch(s, { ...entry('m29', 99), score: [2, 1] });
  const l = listMatches(s); assert.equal(l.length, 20); assert.equal(l[0].id, 'm29'); assert.deepEqual(l[0].score, [2, 1]); assert.equal(l.at(-1).id, 'm10'); assert.equal(s.getItem('headknock'), '{}');
  const tight = fakeStore(1000); for (let i = 0; i < 5; i++) assert.ok(keepMatch(tight, entry('t' + i, i, 300))); assert.equal(listMatches(tight)[0].id, 't4');
  assert.equal(keepMatch(tight, entry('big', 9, 5000)), false);
  assert.equal(keepMatch(null, entry('a', 1)), false); assert.deepEqual(listMatches(null), []);
  s.setItem('headknockMatch:bad', '{nope'); assert.equal(listMatches(s).length, 20);
});
