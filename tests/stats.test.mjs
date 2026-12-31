import test from 'node:test';
import assert from 'node:assert/strict';
import { ACHIEVEMENTS, CHALLENGE_TOTAL, applyEvent, cleanEvent, emptyStats, mergeStats, progressOf, tidyStats } from '../src/stats.js';
import { POWERS } from '../src/rules.js';
import { LEAGUE_CLUBS } from '../src/season.js';

let n = 0;
const match = (more = {}) => ({ id: `event-${++n}`, type: 'match', mode: 'quick', club: 'van', opp: 'bus', won: true, gf: 3, ga: 1, saves: 2, items: {}, level: 'normal', champion: null, golden: false, turns: 12, ...more });
const challenge = (id, turns = 2) => ({ id: `event-${++n}`, type: 'challenge', challenge: id, turns });
const play = (events, s = emptyStats()) => { const got = []; for (const e of events) { const r = applyEvent(s, e, 1000); s = r.stats; got.push(...r.unlocked); } return { s, got }; };

test('A win and a loss land in every total', () => {
  const { s } = play([
    match({ items: { nos: 2, goo: 1 }, ga: 0, golden: true, shots: 6, onTarget: 4, assists: 2, longAssists: 1, crossAssists: 1, blocks: 3, clearances: 1, posts: 1, bars: 2, bumpers: 4, xg: 185, xgot: 140, xga: 75, psxg: 60 }),
    match({ won: false, gf: 1, ga: 3, mode: 'league', level: 'hard', shots: 3, onTarget: 2, assists: 1, longAssists: 0, crossAssists: 1, blocks: 2, clearances: 2, posts: 1, bars: 0, bumpers: 3, xg: 92, xgot: 65, xga: 210, psxg: 190 }),
  ]);
  assert.deepEqual([s.played, s.wins, s.losses, s.gf, s.ga, s.saves, s.cleanSheets, s.goldenWins], [2, 1, 1, 4, 3, 4, 1, 1]);
  assert.deepEqual([s.shots, s.onTarget, s.assists, s.longAssists, s.crossAssists, s.blocks, s.clearances, s.posts, s.bars, s.bumpers, s.xg, s.xgot, s.xga, s.psxg], [9, 6, 3, 1, 2, 5, 3, 2, 2, 7, 277, 205, 285, 250]);
  assert.deepEqual(s.items, { nos: 2, goo: 1 });
  assert.deepEqual(s.clubs, { van: { p: 2, w: 1, gf: 4, ga: 3 } });
  assert.deepEqual(s.modes, { quick: { p: 1, w: 1 }, league: { p: 1, w: 0 } });
  assert.deepEqual(s.levels, { normal: { p: 1, w: 1 }, hard: { p: 1, w: 0 } });
  assert.deepEqual(s.beaten, { bus: 1 });
  assert.deepEqual([s.streak, s.best.streak, s.best.margin, s.best.fast], [0, 1, 3, 12]);
});

test('The reducer leaves its input alone and counts an event id once', () => {
  const before = emptyStats(), e = match(), one = applyEvent(before, e), two = applyEvent(one.stats, e);
  assert.deepEqual(before, emptyStats());
  assert.equal(one.applied, true); assert.equal(two.applied, false);
  assert.deepEqual(two.stats, one.stats); assert.deepEqual(two.unlocked, []);
});

test('Numbers are held to their ceilings and unknown keys are dropped', () => {
  const e = cleanEvent(match({ gf: 9999, ga: -4, saves: 1e9, turns: 1e9, items: { nos: 9999, laser: 3, goo: 'lots' }, level: 'god', champion: 'cup', extra: 'x' }));
  assert.deepEqual([e.gf, e.ga, e.saves, e.turns, e.level, e.champion], [10, 0, 60, 500, null, null]);
  assert.deepEqual(e.items, { nos: 30 });
  assert.ok(!('extra' in e));
});

test('Junk events are refused', () => {
  for (const bad of [null, 5, 'x', [], {}, match({ id: 'a b c d e' }), match({ id: 'x'.repeat(41) }), match({ mode: 'training' }), match({ club: 'spaceship' }), match({ club: 'constructor' }), match({ opp: null }), match({ won: 1 }), match({ gf: NaN }), match({ saves: '3' }), challenge('__proto__'), challenge('no spaces'), challenge('x'.repeat(33)), { ...match(), type: 'gift' }]) assert.equal(cleanEvent(bad), null, JSON.stringify(bad));
});

test('The score decides who won', () => {
  assert.equal(cleanEvent(match({ won: true, gf: 0, ga: 3 })).won, false);
  assert.equal(cleanEvent(match({ won: true, gf: 0, ga: 0 })).won, true); // the other side gave up
});

test('Titles need the right competition', () => {
  const { s, got } = play([match({ mode: 'league', champion: 'league', won: false, gf: 0, ga: 1 }), match({ mode: 'cup', champion: 'cup' }), match({ mode: 'cup', champion: 'cup', won: false, gf: 0, ga: 1 }), match({ mode: 'quick', champion: 'league' })]);
  assert.deepEqual([s.leagueTitles, s.cupTitles], [1, 1]);
  assert.ok(got.includes('league') && got.includes('cup'));
});

test('Challenges keep a count and the fewest turns, odd names included', () => {
  const { s, got } = play([challenge('constructor', 4), challenge('constructor', 2), challenge('constructor', 3)]);
  assert.deepEqual(s.challenges.constructor, { n: 3, best: 2 });
  assert.deepEqual(got, ['challenge-1']);
  assert.ok(play(Array.from({ length: CHALLENGE_TOTAL }, (_, i) => challenge(`c${i}`))).got.includes('challenge-all'));
  assert.equal(Object.keys(play(Array.from({ length: 100 }, (_, i) => challenge(`c${i}`))).s.challenges).length, 64);
});

test('There are 25 achievements, unique, dry and reachable', () => {
  assert.equal(ACHIEVEMENTS.length, 25);
  assert.equal(new Set(ACHIEVEMENTS.map(a => a.id)).size, 25);
  const everything = Object.fromEntries(Object.keys(POWERS).map(k => [k, 5]));
  const events = Array.from({ length: 64 }, (_, i) => match({ club: LEAGUE_CLUBS[i % LEAGUE_CLUBS.length], opp: LEAGUE_CLUBS[(i + 1) % LEAGUE_CLUBS.length], ga: 0, turns: 5, items: everything, golden: true, level: 'boss', mode: ['online', 'league', 'cup'][i % 3], champion: [null, 'league', 'cup'][i % 3] }));
  const { s, got } = play([...events, ...Array.from({ length: 25 }, () => match()), ...Array.from({ length: CHALLENGE_TOTAL }, (_, i) => challenge(`c${i}`))]);
  assert.deepEqual([...got].sort(), ACHIEVEMENTS.map(a => a.id).sort());
  for (const a of ACHIEVEMENTS) { assert.equal(progressOf(a, s), a.goal, a.id); assert.equal(progressOf(a, emptyStats()), 0, a.id); assert.equal(s.unlocked[a.id], 1000); }
});

test('An achievement unlocks once, on the match that earns it', () => {
  const nine = play(Array.from({ length: 9 }, () => match())); assert.ok(!nine.got.includes('wins-10'));
  assert.deepEqual(applyEvent(nine.s, match(), 5).unlocked, ['wins-10', 'streak-5'].filter(id => !nine.got.includes(id)));
});

test('Merging adds totals, keeps the best of each, and unlocks what the sum earns', () => {
  const a = play([...Array.from({ length: 6 }, () => match({ items: { nos: 1 } })), challenge('one', 5)]).s, b = play([...Array.from({ length: 4 }, () => match({ club: 'cab', turns: 4, items: { nos: 2 } })), challenge('one', 3), challenge('two')]).s;
  const m = mergeStats(a, b, 2000);
  assert.deepEqual([m.played, m.wins, m.gf, m.items.nos, m.clubs.van.p, m.clubs.cab.p, m.best.streak, m.best.fast], [10, 10, 30, 14, 6, 4, 6, 4]);
  assert.deepEqual(m.challenges, { one: { n: 2, best: 3 }, two: { n: 1, best: 2 } });
  assert.equal(m.unlocked['first-win'], 1000); assert.equal(m.unlocked['wins-10'], 2000);
  assert.equal(m.recent.length, 13);
  assert.equal(applyEvent(m, { ...match(), id: a.recent[0] }).applied, false); // a late retry after signing in
  assert.equal(applyEvent(m, { ...match(), id: b.recent[0] }).applied, false);
});

test('Remembered ids stay short and both sides survive a merge', () => {
  const a = play(Array.from({ length: 120 }, () => match())).s, b = play(Array.from({ length: 120 }, () => match())).s, m = mergeStats(a, b);
  assert.equal(a.recent.length, 80); assert.equal(m.recent.length, 80);
  assert.ok(m.recent.includes(a.recent.at(-1)) && m.recent.includes(b.recent.at(-1)));
  assert.ok(JSON.stringify(m).length < 8000);
});

test('Damaged or missing stored stats come back usable', () => {
  for (const raw of [null, 7, 'x', [], { wins: 'many', items: [], clubs: { van: 3, ghost: { p: 1 } }, recent: 'no', best: null, unlocked: { fake: 1 } }]) assert.deepEqual(Object.keys(tidyStats(raw)), Object.keys(emptyStats()));
  const s = play([match(), challenge('one')]).s; assert.deepEqual(tidyStats(JSON.parse(JSON.stringify(s))), s);
});
