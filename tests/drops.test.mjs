import test from 'node:test';
import assert from 'node:assert/strict';
import { Match, POWERS, pickPower } from '../src/rules.js';

const ALL = Object.keys(POWERS), MEMORY = 4;
const match = (seed, pool = null) => { const m = new Match('champion', seed, pool); m.kickoff('forward', 'zone'); return m; };
// Plays turns with crates picked up by either side in a fixed pattern, and lists every drop with what it had to avoid.
function drops(m, turns, take = n => n % 3) {
  const out = [];
  for (let n = 0; n < turns; n++) {
    const others = m.boxes.map(b => b.kind), hand = [...m.hand], recent = out.slice(-MEMORY).map(d => d.kind).reverse();
    m.startTurn();
    for (const id of m.fresh) out.push({ kind: m.boxes.find(b => b.id === id).kind, others, hand, recent });
    const by = take(n); if (by < 2 && m.boxes.length) m.hand[by] = m.boxes.shift().kind;
  }
  return out;
}

test('with every item on, a crate never repeats the pitch, a hand or the last few crates', () => {
  let seen = 0;
  for (let seed = 1; seed <= 200; seed++) for (const d of drops(match(seed), 60)) {
    seen++;
    for (const [where, list] of [['other crate', d.others], ['hand', d.hand], ['recent', d.recent]]) assert.ok(!list.includes(d.kind), `seed ${seed}: ${d.kind} was in ${where}`);
  }
  assert.ok(seen > 3000);
});

test('every item still turns up, and common ones more often than rare ones', () => {
  const counts = Object.fromEntries(ALL.map(k => [k, 0]));
  let total = 0; for (let seed = 1; seed <= 200; seed++) for (const { kind } of drops(match(seed), 60)) { counts[kind]++; total++; }
  const weights = ALL.reduce((s, k) => s + POWERS[k].weight, 0);
  for (const k of ALL) { const share = counts[k] / total * weights / POWERS[k].weight; assert.ok(share > .6 && share < 1.6, `${k} at ${share.toFixed(2)} of its weight`); }
  assert.ok(counts.boost > counts.swap * 1.7);
});

test('pickPower lets avoided items back in from the end of the list, one group at a time', () => {
  const pool = ['boost', 'goo', 'oil', 'block', 'nos'], got = (p, avoid) => new Set(Array.from({ length: 200 }, (_, i) => pickPower((i + .5) / 200, p, avoid)));
  const avoid = [['boost'], ['goo', null], 'oil', 'block', 'nos']; // other crate, hands, newest to oldest history
  assert.deepEqual(got(pool, avoid), new Set(['nos']));
  assert.deepEqual(got(pool.slice(0, 4), avoid), new Set(['block']));
  assert.deepEqual(got(pool.slice(0, 3), avoid), new Set(['oil']));
  assert.deepEqual(got(pool.slice(0, 2), avoid), new Set(['goo']));
  assert.deepEqual(got(pool.slice(0, 1), avoid), new Set(['boost']));
  assert.deepEqual(got(['boost', 'goo', 'oil'], [['boost'], ['goo', 'oil'], 'goo']), new Set(['goo', 'oil'])); // both hands are let go together
  assert.equal(pickPower(.5, [], avoid), null);
  for (const roll of [0, .2, .5, .9, 1 - 1e-12]) { assert.ok(!avoid.flat().includes(pickPower(roll, null, avoid))); assert.equal(pickPower(roll, pool), pickPower(roll, pool, [])); }
});

test('small pools keep dropping, relaxing only as far as they must', () => {
  for (let seed = 1; seed <= 40; seed++) {
    assert.ok(drops(match(seed, ['nos']), 40).every(d => d.kind === 'nos'));
    // Nothing held and one crate out at most: two items simply take turns, three go round in order.
    const loose = pool => { const m = match(seed, pool), out = []; for (let n = 0; n < 40; n++) { m.startTurn(); if (m.boxes.length) out.push(m.boxes.pop().kind); } return out; };
    for (const pool of [['nos', 'goo'], ['nos', 'goo', 'swap']]) loose(pool).forEach((k, i, l) => assert.ok(!l.slice(Math.max(0, i - pool.length + 1), i).includes(k), `${pool.length} items: ${l}`));
    for (const pool of [['nos', 'goo'], ['nos', 'goo', 'swap'], ['nos', 'goo', 'swap', 'oil', 'late']]) for (const d of drops(match(seed, pool), 60)) {
      const bar = d.others, held = d.hand.filter(Boolean), left = pool.filter(k => !bar.includes(k)), free = left.filter(k => !held.includes(k));
      assert.ok(pool.includes(d.kind)); assert.ok(!bar.includes(d.kind), 'never the item in the other crate');
      if (free.length) { assert.ok(!held.includes(d.kind), 'not one in hand while there is another'); if (free.some(k => k !== d.recent[0])) assert.notEqual(d.kind, d.recent[0]); }
    }
  }
  const none = match(3, []); assert.equal(drops(none, 20).length, 0); assert.deepEqual(none.recent, []);
});

test('drops are deterministic, and a clone or posted copy carries on the same', () => {
  for (let seed = 1; seed <= 30; seed++) {
    const kinds = l => l.map(d => d.kind), a = match(seed), b = match(seed);
    assert.deepEqual(kinds(drops(a, 21)), kinds(drops(b, 21)));
    const c = a.clone(), d = Match.from(structuredClone(a.clone()));
    assert.deepEqual(c.recent, a.recent); assert.equal(a.recent.length, MEMORY); assert.notEqual(c.recent, a.recent);
    const next = kinds(drops(a, 30)); assert.deepEqual(kinds(drops(c, 30)), next); assert.deepEqual(kinds(drops(d, 30)), next); assert.equal(c.seed, a.seed);
  }
});

test('choosing a kind takes one random number, whatever has to be avoided', () => {
  const used = pool => { const m = match(9, pool); let n = 0; const rnd = m.rnd; m.rnd = () => { n++; return rnd.call(m); }; m.hand = ['nos', 'goo']; for (let i = 0; i < 6; i++) m.startTurn(); return [n, m.boxes.map(b => b.y)]; };
  assert.deepEqual(used(null), used(['nos', 'goo'])); assert.equal(used(null)[0], 3); // side + kind, then kind only
});
