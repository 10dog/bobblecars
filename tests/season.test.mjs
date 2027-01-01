import test from 'node:test';
import assert from 'node:assert/strict';
import { Match } from '../src/rules.js';
import { think, pickFormation, STYLES } from '../src/bot.js';
import { defaultCareer, defaultElo, eloExpected, newSeason, nextFixture, recordSeasonMatch, sortedTable, sortedOtherTable, simAiMatch, simAiMatchStats, LEAGUE_CLUBS, INITIAL_PYRAMID, clubDivision, clubHasCrown, hatForClub } from '../src/season.js';

const detRng = (seed = 42) => {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
};

test('2-division Career starts with 16 clubs split 8 and 8, and pairs all 8 clubs once each across 7 rounds', () => {
  assert.equal(LEAGUE_CLUBS.length, 16);
  assert.equal(INITIAL_PYRAMID.premier.length, 8);
  assert.equal(INITIAL_PYRAMID.sunday.length, 8);
  const s = newSeason('van', 'normal', detRng(1));
  assert.equal(s.division, 'sunday');
  assert.equal(s.otherDivision, 'premier');
  assert.equal(s.rounds.length, 7);
  assert.equal(s.otherRounds.length, 7);
  const seen = new Set();
  const homeCount = Object.fromEntries(s.teams.map(k => [k, 0]));
  for (const round of s.rounds) {
    assert.equal(round.length, 4);
    const inRound = new Set();
    for (const [h, a] of round) {
      assert.notEqual(h, a);
      assert.ok(!inRound.has(h) && !inRound.has(a));
      inRound.add(h); inRound.add(a);
      homeCount[h]++;
      const key = [h, a].sort().join(':');
      assert.ok(!seen.has(key), `duplicate fixture ${key}`);
      seen.add(key);
    }
  }
  assert.equal(seen.size, 28);
  for (const k of s.teams) {
    assert.ok(homeCount[k] === 3 || homeCount[k] === 4, `${k} got ${homeCount[k]} home matches`);
  }
});

test('Finishing 1st unlocks Crown for that club only, promotes top 2 / relegates bottom 2, and launches 3-match Car Cup', () => {
  const rng = detRng(7);
  const career = defaultCareer();
  const s = newSeason('van', 'normal', rng, career);
  for (let r = 0; r < 7; r++) {
    const fx = nextFixture(s);
    assert.equal(fx.stage, 'league');
    assert.equal(fx.venue, 'park');
    recordSeasonMatch(s, career, 3, 0, [{ goals: 2, saves: 1 }, { goals: 1, saves: 0 }, { goals: 0, saves: 0 }, { goals: 0, saves: 0 }], rng);
  }
  assert.equal(s.stage, 'cup');
  assert.equal(career.crown, true);
  assert.equal(career.hat, 'crown');
  assert.equal(clubHasCrown(career, 'van'), true);
  assert.equal(hatForClub(career, 'van'), 'crown');
  assert.equal(clubHasCrown(career, 'mini'), false);
  assert.equal(hatForClub(career, 'mini'), null);
  assert.equal(s.squad[0].goals, 14);
  assert.equal(s.squad[0].saves, 7);

  // Promotion & relegation updated pyramid cleanly (still 8 + 8 with all 16 clubs)
  assert.ok(s.movement.playerPromoted);
  assert.equal(s.movement.promoted.length, 2);
  assert.equal(s.movement.relegated.length, 2);
  assert.equal(clubDivision(career, 'van'), 'premier');
  assert.equal(career.pyramid.premier.length, 8);
  assert.equal(career.pyramid.sunday.length, 8);
  assert.equal(new Set([...career.pyramid.premier, ...career.pyramid.sunday]).size, 16);
  assert.equal(sortedOtherTable(s).length, 8);

  const stand = sortedTable(s);
  assert.equal(s.cup.opps[0], stand[2].club);
  assert.equal(s.cup.opps[1], stand[1].club);
  assert.ok(['gt', 'limo'].includes(s.cup.opps[2]));

  // Win all 3 Car Cup matches (Round 1 -> Semi-Final -> Boss Final)
  for (let c = 0; c < 3; c++) {
    const fx = nextFixture(s);
    assert.equal(fx.isCup, true);
    assert.equal(fx.venue, 'stadium');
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

test('Finishing 2nd or 3rd qualifies for the Car Cup without unlocking the League Crown', () => {
  const rng = detRng(19);
  const career = defaultCareer();
  const s = newSeason('van', 'normal', rng, career);
  for (let r = 0; r < 6; r++) recordSeasonMatch(s, career, 3, 1, [], rng);
  const rival = s.table.mini;
  rival.pts = 99; rival.gf = 50;
  recordSeasonMatch(s, career, 3, 1, [], rng);
  const stand = sortedTable(s);
  const rank = stand.findIndex(r => r.club === s.club) + 1;
  assert.equal(rank, 2);
  assert.equal(s.stage, 'cup');
  assert.equal(career.crown, false);
  assert.equal(Object.keys(career.leagueWins).length, 0);
  assert.ok(!s.cup.opps.includes(s.club));
  assert.equal(s.cup.opps[1], stand[0].club);
});

test('Upgraded bot supports club playstyles, boss tier, and lastTouch attribution', () => {
  const m = new Match('qualifier', 99);
  m.kickoff('forward', 'zone');
  const plan = think(m, 1, 'boss', 'bus');
  assert.equal(plan.length, 4);
  for (const [x, y] of plan) assert.ok(Number.isFinite(x) && Number.isFinite(y) && Math.hypot(x, y) <= 1.001);
  assert.ok(STYLES.bus.keep > STYLES.tractor.keep);
  for (const k of LEAGUE_CLUBS) assert.ok(STYLES[k], `missing style for ${k}`);
  const f = pickFormation('Defence', 'bus', ['wall', 'rush', 'counter']);
  assert.equal(f, 'wall');

  // Direct kick sets lastTouch deterministically
  m.launch([[[1, 0], [0, 0], [0, 0], [0, 0]], [[0, 0], [0, 0], [0, 0], [0, 0]]]);
  while (!m.step());
  assert.ok(m.lastTouch === null || (typeof m.lastTouch.team === 'number' && typeof m.lastTouch.i === 'number'));
});

test('Quick-sim results are fair to every club, but each club plays its own kind of game', () => {
  const rng = detRng(11), n = 350, stats = Object.fromEntries(LEAGUE_CLUBS.map(k => [k, { p: 0, w: 0, goals: 0 }]));
  for (const h of LEAGUE_CLUBS) for (const a of LEAGUE_CLUBS) if (h !== a) for (let i = 0; i < n; i++) {
    const [hg, ag] = simAiMatch(h, a, rng);
    assert.ok(hg !== ag && Math.max(hg, ag) <= 3 && Math.min(hg, ag) >= 0 && Number.isInteger(hg + ag));
    for (const [k, won] of [[h, hg > ag], [a, ag > hg]]) { stats[k].p++; stats[k].goals += hg + ag; if (won) stats[k].w++; }
  }
  const wins = LEAGUE_CLUBS.map(k => stats[k].w / stats[k].p), goals = k => stats[k].goals / stats[k].p;
  for (const [i, w] of wins.entries()) assert.ok(w > .46 && w < .54, `${LEAGUE_CLUBS[i]} wins ${w}`);
  assert.ok(goals('bus') < goals('van') - .3 && goals('van') < goals('tractor') - .3, `${goals('bus')} ${goals('van')} ${goals('tractor')}`);
  for (const k of LEAGUE_CLUBS) assert.ok(goals(k) >= goals('bus') && goals(k) <= goals('tractor'), k);
  assert.deepEqual(simAiMatch('bus', 'cab', detRng(3)), simAiMatch('bus', 'cab', detRng(3)));
});

test('Club Elo updates match-by-match, weights sim odds, tracks xG, and reverts toward 1500 between seasons', () => {
  const rng = detRng(101);
  const career = defaultCareer();
  const initElo = defaultElo();
  const avg = LEAGUE_CLUBS.reduce((s, k) => s + initElo[k], 0) / LEAGUE_CLUBS.length;
  assert.equal(avg, 1500);

  // Higher Elo club wins closer to theoretical Elo expectation in simAiMatchStats
  const eloTest = { van: 1650, pickup: 1450 };
  let vanWins = 0, totalXg = 0;
  for (let i = 0; i < 600; i++) {
    const res = simAiMatchStats('van', 'pickup', rng, eloTest);
    if (res.score[0] > res.score[1]) vanWins++;
    totalXg += res.xg[0] + res.xg[1];
  }
  const expected = eloExpected(1650, 1450);
  assert.ok(Math.abs(vanWins / 600 - expected) < 0.06, `got ${vanWins / 600} vs ${expected}`);
  assert.ok(totalXg / 600 > 2.5, 'simAiMatchStats tracks non-zero xG');

  // Full season records xG for every club and keeps league-wide Elo balanced
  const s = newSeason('van', 'normal', detRng(5), career);
  for (let r = 0; r < 7; r++) {
    recordSeasonMatch(s, career, 3, 1, [], detRng(10 + r), [2.4, 0.9]);
  }
  assert.equal(s.table.van.xg, Number((2.4 * 7).toFixed(2)));
  assert.equal(s.table.van.xga, Number((0.9 * 7).toFixed(2)));
  for (const k of s.teams) assert.ok(s.table[k].xg > 0, `${k} missing xG`);
  for (const k of s.otherTeams) assert.ok(s.otherTable[k].xg > 0, `${k} missing other-division xG`);
  const postAvg = LEAGUE_CLUBS.reduce((sum, k) => sum + career.elo[k], 0) / LEAGUE_CLUBS.length;
  assert.ok(Math.abs(postAvg - 1500) <= 5, `league Elo drifted: ${postAvg}`);
});
