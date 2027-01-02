import test from 'node:test';
import assert from 'node:assert/strict';
import { teardownFor, decideNetEvent, dealFormations } from '../src/phase.js';

test('teardownFor preserves pre-aiming across play -> rest -> plan only when no goal was scored', () => {
  const playToRest = teardownFor('play', 'rest', { scored: false });
  assert.deepEqual([playToRest.clearAim, playToRest.clearPre, playToRest.timers], [false, false, true]);

  const restToPlan = teardownFor('rest', 'plan', { scored: false });
  assert.deepEqual([restToPlan.clearAim, restToPlan.clearPre, restToPlan.timers], [false, false, true]);

  const goalRest = teardownFor('play', 'rest', { scored: true });
  assert.deepEqual([goalRest.clearAim, goalRest.clearPre, goalRest.settling, goalRest.goalMark], [true, true, true, true]);

  const clipToClip = teardownFor('replay', 'replay', { scored: false });
  assert.deepEqual([clipToClip.film, clipToClip.restoreBallTurn, clipToClip.timers], [true, true, true]);
});

test('decideNetEvent: kickoff with overlay open applies while keeping overlay', () => {
  const d1 = decideNetEvent({ phase: 'form', kicks: 0, overlayOpen: true }, { type: 'kickoff', forms: ['forward', 'zone'], kick: 0 });
  assert.deepEqual(d1, { action: 'apply', keepOverlay: true });

  const d2 = decideNetEvent({ phase: 'wait_form', kicks: 1, overlayOpen: true }, { type: 'kickoff', forms: ['forward', 'zone'], kick: 1 });
  assert.deepEqual(d2, { action: 'apply', keepOverlay: true });
});

test('decideNetEvent: kickoff and launch while a turn is still playing or turn mismatches trigger resync', () => {
  for (const phase of ['show', 'play']) {
    assert.equal(decideNetEvent({ phase, turn: 2, kicks: 1 }, { type: 'kickoff', forms: ['forward', 'zone'], kick: 1 }).action, 'resync');
    assert.equal(decideNetEvent({ phase, turn: 2, kicks: 1 }, { type: 'launch', turn: 2, plans: [] }).action, 'resync');
  }
  assert.equal(decideNetEvent({ phase: 'plan', turn: 2, kicks: 1 }, { type: 'launch', turn: 3, plans: [] }).action, 'resync');
  assert.deepEqual(
    decideNetEvent({ phase: 'replay', turn: 2, kicks: 1, hasFilm: true, isSaveReplay: true }, { type: 'launch', turn: 3, plans: [] }),
    { action: 'resync', interruptSave: true },
  );
  assert.deepEqual(
    decideNetEvent({ phase: 'plan', turn: 2, kicks: 1 }, { type: 'launch', turn: 2, plans: [] }),
    { action: 'apply' },
  );
});

test('decideNetEvent: replay_done during settling, during replay, after formation sent, and on winning goal', () => {
  // During post-goal settling (including a winning goal): apply and capture clip first
  assert.deepEqual(
    decideNetEvent({ phase: 'rest', hasSettling: true, hasGoalMark: true }, { type: 'replay_done' }),
    { action: 'apply', captureFirst: true },
  );
  // During reduced-motion post-goal hold (no settling, has goalMark)
  assert.deepEqual(
    decideNetEvent({ phase: 'rest', hasSettling: false, hasGoalMark: true }, { type: 'replay_done' }),
    { action: 'apply', captureFirst: false },
  );
  // During active goal replay (including winning goal replay)
  assert.deepEqual(
    decideNetEvent({ phase: 'replay', hasFilm: true, isSaveReplay: false }, { type: 'replay_done' }),
    { action: 'apply', captureFirst: false },
  );
  // Ignored if already on formation picking, formation sent, planning, or watching a save replay
  for (const st of [
    { phase: 'form' },
    { phase: 'wait_form' },
    { phase: 'plan' },
    { phase: 'rest', hasSettling: false, hasGoalMark: false },
    { phase: 'replay', hasFilm: true, isSaveReplay: true },
  ]) {
    assert.deepEqual(decideNetEvent(st, { type: 'replay_done' }), { action: 'ignore' });
  }
});

test('dealFormations is deterministic per seed, kickoff index, and side without mutating input', () => {
  const pool = ['a', 'b', 'c', 'd', 'e', 'f'];
  const first = dealFormations(pool, 123456789, 0, 0, 3);
  const repeat = dealFormations(pool, 123456789, 0, 0, 3);
  assert.deepEqual(first, repeat);
  assert.equal(first.length, 3);
  assert.equal(new Set(first).size, 3);
  assert.deepEqual(pool, ['a', 'b', 'c', 'd', 'e', 'f']);

  // Across several kickoffs and sides, the deterministic deal varies instead of repeating one fixed slice
  const seen = new Set();
  for (let k = 0; k < 6; k++) for (const side of [0, 1]) {
    seen.add(dealFormations(pool, 123456789, k, side, 3).join(','));
  }
  assert.ok(seen.size > 3);
});
