import test from 'node:test';
import assert from 'node:assert/strict';
import { Match, AX, AY, POWERS, launchOf } from '../src/rules.js';
import { LEAGUE_CLUBS, BOSS_CLUBS } from '../src/season.js';
import { CHALLENGES, buildChallenge, nextChallengeTurn, rivalPlan, track, judge, loadChallenges, markChallenge, resetChallenges } from '../src/challenges.js';
import { CHALLENGE_TOTAL } from '../src/stats.js';

const IDLE = () => ({ plan: [] });
// Plays a challenge through, asking answer(m, turnNo) for { use, plan } each turn.
function play(ch, answer) {
  const m = buildChallenge(ch), tr = track(ch); m.say = tr.say;
  for (let turn = 1; ; turn++) {
    const { use, plan } = answer(m, turn);
    if (use) assert.ok(m.use(0, use), `${ch.id}: item placed`);
    m.launch([plan, rivalPlan(ch, turn)]); while (!m.step());
    const result = judge(ch, m, turn, tr); if (result !== 'next') return { result, turn, m, flags: tr.flags };
    assert.equal(nextChallengeTurn(ch, m, turn + 1), m);
  }
}
const solve = ch => play(ch, (m, n) => ch.solution[n - 1] || IDLE());
// The nearest car, straight at the ball, flat out.
const lazy = m => {
  const k = m.ball, far = b => Math.hypot(b.x - k.x, b.y - k.y), b = m.bobbles.filter(q => !q.team).sort((p, q) => far(p) - far(q))[0], plan = [];
  plan[b.i] = [(k.x - b.x) / far(b), (k.y - b.y) / far(b)]; return { plan };
};
const nudge = ([x, y], deg, k) => { const a = deg * Math.PI / 180, l = Math.max(1, Math.hypot(x, y) * k) / k; return [(x * Math.cos(a) - y * Math.sin(a)) / l, (x * Math.sin(a) + y * Math.cos(a)) / l]; };

test('the list is well formed', () => {
  assert.ok(CHALLENGES.length >= 10 && CHALLENGES.length <= 12);
  assert.equal(new Set(CHALLENGES.map(c => c.id)).size, CHALLENGES.length); assert.equal(new Set(CHALLENGES.map(c => c.name)).size, CHALLENGES.length);
  for (const c of CHALLENGES) {
    assert.match(c.id, /^[a-z]+(-[a-z]+)*$/); for (const k of ['name', 'brief', 'hint']) assert.ok(c[k]?.length > 5, `${c.id} ${k}`);
    assert.ok(c.turns === 1 || c.turns === 2); assert.equal(c.clubs.length, 2); assert.notEqual(...c.clubs);
    for (const k of c.clubs) assert.ok([...LEAGUE_CLUBS, ...BOSS_CLUBS].includes(k), `${c.id} ${k}`);
    for (const k of c.items || []) assert.ok(k === null || POWERS[k], `${c.id} ${k}`);
    assert.equal(!!c.need, !!c.missed); assert.ok(c.solution.length <= c.turns);
    for (const v of c.solution.flatMap(s => s.plan)) assert.ok(v === null || Math.hypot(...v) <= 1.0005, c.id);
  }
});

test('every challenge builds legally: nothing overlaps or gets shoved, and pieces are in placeable spots', () => {
  for (const c of CHALLENGES) {
    const m = buildChallenge(c), spots = [...c.me, ...c.foes, c.ball], all = m.all;
    assert.ok(m instanceof Match); assert.deepEqual(all.map(b => [b.x, b.y]), spots, `${c.id} moved`);
    assert.deepEqual(m.bobbles.map(b => [b.team, b.i]), [...c.me.map((_, i) => [0, i]), ...c.foes.map((_, i) => [1, i])]);
    for (const l of [c.me, c.foes]) assert.ok(l.length >= 1 && l.length <= 4);
    all.forEach((b, i) => {
      assert.ok(Math.abs(b.x) < AX - b.r && Math.abs(b.y) < AY - b.r && !b.vx && !b.vy);
      for (const o of all.slice(i + 1)) assert.ok(Math.hypot(b.x - o.x, b.y - o.y) > b.r + o.r, `${c.id} overlap`);
    });
    assert.equal(m.hand[0], c.items?.[0] || null); assert.equal(m.hand[1], null); assert.deepEqual(m.boxes, []); assert.equal(m.turn, 1);
    const fields = m.fields; assert.equal(fields.length, (c.pieces || []).length);
    fields.forEach((f, i) => { m.fields = fields.filter((_, j) => j !== i); assert.ok(m.canPlace(f.kind, f.x, f.y, f.a), `${c.id} ${f.kind} ${i}`); });
    for (let n = 1; n <= c.turns; n++) { assert.equal(rivalPlan(c, n).length, 4); assert.deepEqual(rivalPlan(c, n), rivalPlan(c, n)); }
  }
});

test('doing nothing never wins, and neither does the lazy shot after the first two', () => {
  CHALLENGES.forEach((c, i) => {
    assert.equal(play(c, IDLE).result, 'lost', `${c.id} idle`);
    if (i > 1) assert.equal(play(c, lazy).result, 'lost', `${c.id} lazy`);
    // Nor just using the item in the right place and booting it.
    if (i > 1 && c.items) assert.equal(play(c, (m, n) => ({ ...lazy(m), use: m.hand[0] && c.solution[n - 1]?.use })).result, 'lost', `${c.id} lazy with the item`);
  });
});

test('every solution wins, plays out the same each time, and forgives small mistakes', () => {
  for (const c of CHALLENGES) {
    const a = solve(c), b = solve(c), end = r => JSON.stringify([r.result, r.turn, r.flags, r.m.all, r.m.t]);
    assert.equal(a.result, 'won', c.id); assert.ok(a.turn <= c.turns); assert.equal(end(a), end(b), c.id);
    let won = 0, tries = 0;
    for (const deg of [-1.2, 0, 1.2]) for (const k of [.97, 1, 1.03]) { tries++; if (play(c, (m, n) => { const s = c.solution[n - 1]; return { ...s, plan: s.plan.map(v => v && nudge(v, n === c.turns ? deg : deg / 2, k)) }; }).result === 'won') won++; }
    assert.ok(won / tries > .7, `${c.id}: ${won}/${tries}`);
  }
});

test('an item challenge needs its item', () => {
  for (const c of CHALLENGES.filter(q => q.items)) assert.equal(play(c, (m, n) => ({ plan: c.solution[n - 1].plan })).result, 'lost', c.id);
});

test('judge: own goals lose, extra conditions have to be met, saves win by surviving', () => {
  const of = f => CHALLENGES.find(f), plain = of(c => !c.need && c.turns === 1 && !c.win), need = of(c => c.need), save = of(c => c.win === 'save'), two = of(c => c.turns === 2);
  assert.equal(judge(plain, { scored: 0 }, 1), 'won'); assert.equal(judge(plain, { scored: 1 }, 1), 'lost'); assert.equal(judge(plain, { scored: null }, 1), 'lost');
  assert.equal(judge(need, { scored: 0 }, 1, track(need)), 'lost'); assert.equal(judge(need, { scored: 0 }, 1), 'lost');
  assert.equal(judge(save, { scored: null }, 1), 'won'); assert.equal(judge(save, { scored: 1 }, 1), 'lost'); assert.equal(judge(save, { scored: 0 }, 1), 'won');
  assert.equal(judge(two, { scored: null }, 1), 'next'); assert.equal(judge(two, { scored: null }, 2), 'lost');
});

test('the second turn keeps the match, puts the pieces back and keeps an unused item', () => {
  const c = CHALLENGES.find(q => q.turns === 2), m = buildChallenge(c), pieces = JSON.stringify(m.fields);
  m.launch([[[.3, 0]], rivalPlan(c, 1)]); while (!m.step());
  const x = m.bobbles[0].x; nextChallengeTurn(c, m, 2);
  assert.equal(JSON.stringify(m.fields), pieces); assert.equal(m.turn, 2); assert.equal(m.bobbles[0].x, x); assert.equal(m.hand[0], c.items[0]);
  assert.ok(m.all.every(b => !b.vx && !b.vy)); assert.equal(launchOf(m.bobbles[0]), 600);
});

test('progress saves, keeps the best, and shrugs off corrupt data', () => {
  const store = new Map(), KEY = 'pcf_challenges_v1', [a, b] = [CHALLENGES[0].id, CHALLENGES.find(c => c.turns === 2).id], had = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const fake = v => Object.defineProperty(globalThis, 'localStorage', { value: v, configurable: true, writable: true });
  try {
    fake(undefined); assert.deepEqual(loadChallenges(), { done: {} }); assert.equal(markChallenge({ done: {} }, a, 1), true);
    fake({ getItem: k => store.has(k) ? store.get(k) : null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) });
    const s = loadChallenges(); assert.deepEqual(s, { done: {} });
    assert.equal(markChallenge(s, b, 2), true); assert.equal(markChallenge(s, b, 1), false); assert.equal(markChallenge(s, b, 2), false); assert.equal(markChallenge(s, a, 1), true); assert.equal(markChallenge(s, 'no-such-thing', 1), false);
    assert.deepEqual(loadChallenges(), { done: { [b]: { best: 1 }, [a]: { best: 1 } } });
    for (const bad of ['{oops', 'null', '7', '[]', '{"done":null}', '{"done":[1]}', `{"done":{"${a}":null,"${b}":{"best":"x"},"gone":{"best":1}}}`, `{"done":{"${a}":{"best":-1}}}`]) { store.set(KEY, bad); assert.deepEqual(loadChallenges(), { done: {} }, bad); }
    markChallenge(s, a, 1); assert.deepEqual(resetChallenges(), { done: {} }); assert.deepEqual(loadChallenges(), { done: {} });
  } finally { if (had) Object.defineProperty(globalThis, 'localStorage', had); else delete globalThis.localStorage; }
});

test('the Coaching Badge asks for exactly the challenges there are', () => assert.equal(CHALLENGE_TOTAL, CHALLENGES.length));
