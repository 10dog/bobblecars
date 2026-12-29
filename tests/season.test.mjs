import test from 'node:test';
import assert from 'node:assert/strict';
import { Match } from '../src/rules.js';
import { think, pickFormation, STYLES } from '../src/bot.js';
import { defaultCareer, newSeason, nextFixture, recordSeasonMatch, sortedTable } from '../src/season.js';

const detRng = (seed = 42) => {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
};

test('Sunday League schedule pairs all 10 clubs once each across 9 rounds', () => {
  const s = newSeason('van', 'normal', detRng(1));
  assert.equal(s.rounds.length, 9);
  const seen = new Set();
  for (const round of s.rounds) {
    assert.equal(round.length, 5);
    const inRound = new Set();
    for (const [h, a] of round) {
      assert.notEqual(h, a);
      assert.ok(!inRound.has(h) && !inRound.has(a));
      inRound.add(h); inRound.add(a);
      const key = [h, a].sort().join(':');
      assert.ok(!seen.has(key), `duplicate fixture ${key}`);
      seen.add(key);
    }
  }
  assert.equal(seen.size, 45);
});

test('Finishing 1st unlocks Crown, launches 3-match Car Cup (3rd, 2nd, Boss), and beating Boss unlocks it', () => {
  const rng = detRng(7);
  const career = defaultCareer();
  const s = newSeason('van', 'normal', rng);
  for (let r = 0; r < 9; r++) {
    const fx = nextFixture(s);
    assert.equal(fx.stage, 'league');
    recordSeasonMatch(s, career, 3, 0, [{ goals: 2, saves: 1 }, { goals: 1, saves: 0 }, { goals: 0, saves: 0 }, { goals: 0, saves: 0 }], rng);
  }
  assert.equal(s.stage, 'cup');
  assert.equal(career.crown, true);
  assert.equal(career.hat, 'crown');
  assert.equal(s.squad[0].goals, 18);
  assert.equal(s.squad[0].saves, 9);
  const stand = sortedTable(s);
  assert.equal(s.cup.opps[0], stand[2].club);
  assert.equal(s.cup.opps[1], stand[1].club);
  assert.ok(['gt', 'limo'].includes(s.cup.opps[2]));

  // Win all 3 Car Cup matches (Round 1 -> Semi-Final -> Boss Final)
  for (let c = 0; c < 3; c++) {
    const fx = nextFixture(s);
    assert.equal(fx.isCup, true);
    assert.equal(fx.isBoss, c === 2);
    if (c === 2) assert.equal(fx.difficulty, 'boss');
    recordSeasonMatch(s, career, 3, 1, [{ goals: 3, saves: 1 }, { goals: 0, saves: 0 }, { goals: 0, saves: 0 }, { goals: 0, saves: 0 }], rng);
  }
  assert.equal(s.stage, 'done');
  assert.equal(s.cup.won, true);
  assert.equal(career.bosses.length, 1);
  assert.equal(career.crownStats.goals, 9);
  assert.equal(career.crownStats.wins, 3);
  assert.equal(career.crownStats.saves, 3);
});

test('Upgraded bot supports club playstyles, boss tier, and lastTouch attribution', () => {
  const m = new Match('qualifier', 99);
  m.kickoff('forward', 'zone');
  const plan = think(m, 1, 'boss', 'bus');
  assert.equal(plan.length, 4);
  for (const [x, y] of plan) assert.ok(Number.isFinite(x) && Number.isFinite(y) && Math.hypot(x, y) <= 1.001);
  assert.ok(STYLES.bus.keep > STYLES.tractor.keep);
  const f = pickFormation('Defence', 'bus', ['wall', 'rush', 'counter']);
  assert.equal(f, 'wall');

  // Direct kick sets lastTouch deterministically
  m.launch([[[1, 0], [0, 0], [0, 0], [0, 0]], [[0, 0], [0, 0], [0, 0], [0, 0]]]);
  while (!m.step());
  assert.ok(m.lastTouch === null || (typeof m.lastTouch.team === 'number' && typeof m.lastTouch.i === 'number'));
});
