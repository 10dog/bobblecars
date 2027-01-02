// Pure phase transition and online event decision helpers. No DOM, no rendering.

export const PHASES = new Set([
  'menu', 'form', 'wait_form', 'plan', 'wait_net', 'pass', 'think', 'show', 'play', 'rest', 'replay',
]);

// Deterministically deals `count` formations from `all` for a given match seed, kickoff index, and team side.
// Same inputs always produce the exact same offered choices (even after refresh, reconnect, or save/resume).
export function dealFormations(all, seed, kick = 0, side = 0, count = 3) {
  const list = all.slice();
  let s = ((Number(seed) >>> 0) ^ Math.imul((Number(kick) + 1) >>> 0, 0x9e3779b1) ^ Math.imul((Number(side) + 1) >>> 0, 0x85ebca6b)) >>> 0;
  if (!s) s = 0x6d2b79f5;
  const nextRand = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(nextRand() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list.slice(0, count);
}

// What teardown should run when leaving `prev` for `next`.
// Pre-aiming (`pre`, `sel`, live `drag`/`undo`) is preserved across `play -> rest -> plan` when no goal was scored.
export function teardownFor(prev, next, { scored = false } = {}) {
  const keepPreAim = !scored && ((prev === 'play' && next === 'rest') || (prev === 'rest' && next === 'plan'));
  return {
    timers: true,
    settling: true,
    goalMark: true,
    film: true,
    restoreBallTurn: prev === 'replay',
    clearAim: !keepPreAim,
    clearPre: !!scored || next === 'menu' || next === 'form' || next === 'wait_form',
  };
}

// Decides how the client should react to an incoming authoritative room event:
// - 'apply': run the event immediately
// - 'catchup': finish local post-goal rest/replay first, then run the event
// - 'resync': client is behind or out of phase; request a live rejoin resync
// - 'ignore': stale or irrelevant for the current phase
export function decideNetEvent(state, msg) {
  const { phase, turn, kicks, hasGoalMark, hasSettling, hasFilm, isSaveReplay, overlayOpen } = state;
  const type = msg?.type;

  if (type === 'replay_done') {
    if (phase === 'rest' && (hasSettling || hasGoalMark)) {
      return { action: 'apply', captureFirst: !!hasSettling };
    }
    if (phase === 'replay' && hasFilm && !isSaveReplay) {
      return { action: 'apply', captureFirst: false };
    }
    return { action: 'ignore' };
  }

  if (type === 'kickoff') {
    if (phase === 'menu') return { action: 'ignore' };
    if (msg.kick !== undefined && kicks !== undefined && msg.kick !== kicks) {
      return { action: 'resync', interruptSave: phase === 'replay' && !!isSaveReplay };
    }
    if (phase === 'form' || phase === 'wait_form') {
      return { action: 'apply', keepOverlay: !!overlayOpen };
    }
    if (phase === 'rest' && (hasSettling || hasGoalMark)) {
      return { action: 'catchup', captureFirst: !!hasSettling, keepOverlay: !!overlayOpen };
    }
    if (phase === 'replay' && hasFilm && !isSaveReplay) {
      return { action: 'catchup', captureFirst: false, keepOverlay: !!overlayOpen };
    }
    return { action: 'resync', interruptSave: phase === 'replay' && !!isSaveReplay };
  }

  if (type === 'launch') {
    if (phase === 'menu') return { action: 'ignore' };
    const turnMismatch = msg.turn !== undefined && turn !== undefined && msg.turn !== turn;
    if (phase === 'replay' && isSaveReplay) {
      return { action: 'resync', interruptSave: true };
    }
    if (turnMismatch || (phase !== 'plan' && phase !== 'wait_net')) {
      return { action: 'resync', interruptSave: false };
    }
    return { action: 'apply' };
  }

  if (type === 'need_form') {
    if (phase === 'form' || phase === 'wait_form') return { action: 'apply' };
    return { action: 'ignore' };
  }

  return { action: 'apply' };
}
