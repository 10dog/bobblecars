// Match logs: playing them back through the rules, and the short history of matches kept in this browser. Pure, no DOM.
import { MODES, FORMATIONS, Match } from './rules.js';
import { SaveWatch } from './saves.js';

const tidy = n => Math.round(n * 1000) / 1000 + 0; // + 0 turns -0 into 0, which JSON cannot carry
// Arrows as the log stores them. Launch with these, or a replay slowly drifts away from the match.
export const tidyPlan = side => [0, 1, 2, 3].map(i => side?.[i] ? [tidy(side[i][0]), tidy(side[i][1])] : undefined);
export const turnPlans = turn => [0, 1].map(s => [0, 1, 2, 3].map(i => turn.p?.[s]?.[i] || undefined));

export const matchOf = log => new Match(Object.hasOwn(MODES, log.mode) ? log.mode : 'qualifier', log.seed >>> 0, Array.isArray(log.pool) ? log.pool : null);
// Starts a logged turn and plays its power-ups, up to the launch. o is a crate pool that was only in force for this turn.
export function openTurn(m, turn) {
  const pool = m.pool; if (turn.o) m.pool = [...turn.o];
  m.startTurn(); m.pool = pool;
  for (const u of turn.u || []) { m.hand[u.t] = u.k; m.use(u.t, u.at || {}); }
}

// Plays a whole log without drawing it. Each turn comes back with the match as it stood just before it, ready to be filmed.
export function readLog(log) {
  const m = matchOf(log), turns = [], watch = new SaveWatch(); let result = null;
  read: for (const kick of log.kicks) {
    if (!kick?.forms?.every(f => Object.hasOwn(FORMATIONS, f)) || kick.forms.length !== 2) break;
    m.say = null; m.kickoff(...kick.forms);
    for (const turn of kick.turns || []) {
      const before = m.clone(); openTurn(m, turn); watch.reset(turn.u);
      m.say = (k, d) => watch.say(k, d); m.launch(turnPlans(turn));
      for (let end = false; !end;) { watch.before(m); end = m.step(); watch.after(m); }
      const goal = m.scored; result = m.settle(); m.say = null;
      turns.push({ before, turn, n: m.turn, goal, save: goal === null ? watch.best : null, score: [...m.score], golden: m.golden, length: m.t });
      if (result === 'end') break read;
      if (goal !== null) break;
    }
  }
  return { turns, score: [...m.score], winner: m.winner };
}

// --- History: one localStorage entry per match, so saving the current one never rewrites the rest.
const KEY = 'headknockMatch:', KEEP = 20, ROOM = 400000; // matches, and characters in all
const keysOf = store => Array.from({ length: store.length }, (_, i) => store.key(i)).filter(k => k?.startsWith(KEY));
export function listMatches(store) {
  const out = [];
  try {
    for (const k of keysOf(store)) try {
      const e = JSON.parse(store.getItem(k));
      if (e?.id && e.log?.v === 1 && Array.isArray(e.log.kicks) && Array.isArray(e.log.clubs)) out.push(e);
    } catch {}
  } catch {}
  return out.sort((a, b) => b.at - a.at);
}
// Saves or updates a match by its id. The oldest others go first when there are too many or the browser runs out of room.
export function keepMatch(store, entry) {
  try {
    const text = JSON.stringify(entry), mine = KEY + entry.id; if (text.length > ROOM) return false;
    const old = keysOf(store).filter(k => k !== mine).map(k => { const s = store.getItem(k) || ''; let at = 0; try { at = JSON.parse(s).at || 0; } catch {} return { k, at, size: s.length }; }).sort((a, b) => a.at - b.at);
    let size = old.reduce((n, e) => n + e.size, text.length);
    const drop = () => { const e = old.shift(); size -= e.size; store.removeItem(e.k); };
    while (old.length && (old.length >= KEEP || size > ROOM)) drop();
    for (;;) try { store.setItem(mine, text); return true; } catch { if (!old.length) return false; drop(); }
  } catch { return false; }
}
