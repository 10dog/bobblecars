// Lifetime stats and achievements. Pure: the browser and the server (accounts.mjs) run the same code on the same events.
import { POWERS } from './rules.js';
import { LEAGUE_CLUBS, BOSS_CLUBS } from './season.js';

// How many challenges there are in src/challenges.js. "Coaching Badge" needs all of them.
export const CHALLENGE_TOTAL = 12;

const CLUBS = [...LEAGUE_CLUBS, ...BOSS_CLUBS], ITEMS = Object.keys(POWERS);
const PLAY_MODES = ['quick', 'league', 'cup', 'online'], LEVELS = ['easy', 'normal', 'hard', 'boss'];
const RECENT = 80;          // event ids remembered, so a retry never counts twice
const MAX_CHALLENGES = 64;  // different challenge ids one player can hold
const SUMS = ['played', 'wins', 'losses', 'gf', 'ga', 'saves', 'shots', 'onTarget', 'assists', 'longAssists', 'crossAssists', 'blocks', 'clearances', 'posts', 'bars', 'bumpers', 'xg', 'xgot', 'xga', 'psxg', 'cleanSheets', 'goldenWins', 'leagueTitles', 'cupTitles'];
const BEST = ['streak', 'gf', 'margin', 'saves'];
const EVENT_ID = /^[\w-]{6,40}$/, SLUG = /^[a-z0-9][\w-]{0,31}$/i;

const has = (o, k) => !!o && typeof o === 'object' && Object.hasOwn(o, k);
const num = (v, top = 1e9) => Number.isFinite(v) && v > 0 ? Math.min(top, Math.floor(v)) : 0;
const least = (a, b) => a && b ? Math.min(a, b) : a || b; // 0 means never done

export function emptyStats() {
  return {
    ...Object.fromEntries(SUMS.map(k => [k, 0])),
    streak: 0,
    best: { streak: 0, gf: 0, margin: 0, saves: 0, fast: 0 }, // fast: fewest turns to win with three or more goals
    items: {},       // power-up -> times used
    clubs: {},       // club -> { p, w, gf, ga }
    modes: {},       // quick, league, cup, online -> { p, w }
    levels: {},      // CPU level -> { p, w }
    beaten: {},      // opposing club -> wins against it
    challenges: {},  // challenge -> { n, best } where best is the fewest turns
    unlocked: {},    // achievement -> when, in ms
    recent: [],
  };
}

// --- Events ---
// Returns a tidy copy with every number inside its ceiling, or null when it is not a real event.
export function cleanEvent(e) {
  if (!e || typeof e !== 'object' || typeof e.id !== 'string' || !EVENT_ID.test(e.id)) return null;
  const { id, type } = e, turns = num(e.turns, 500);
  if (type === 'challenge') return typeof e.challenge === 'string' && SLUG.test(e.challenge) ? { id, type, challenge: e.challenge, turns } : null;
  if (type !== 'match' || !PLAY_MODES.includes(e.mode) || !CLUBS.includes(e.club) || !CLUBS.includes(e.opp)) return null;
  if (typeof e.won !== 'boolean' || ![e.gf, e.ga, e.saves].every(Number.isFinite)) return null;
  const gf = num(e.gf, 10), ga = num(e.ga, 10), won = gf === ga ? e.won : gf > ga, items = {};
  for (const k of ITEMS) if (has(e.items, k) && num(e.items[k])) items[k] = num(e.items[k], 30);
  return {
    id, type, mode: e.mode, club: e.club, opp: e.opp, won, gf, ga, saves: num(e.saves, 60), items, turns,
    shots: num(e.shots, 120), onTarget: num(e.onTarget, 120),
    assists: num(e.assists, 10), longAssists: num(e.longAssists, 10), crossAssists: num(e.crossAssists, 10),
    blocks: num(e.blocks, 80), clearances: num(e.clearances, 80),
    posts: num(e.posts, 60), bars: num(e.bars, 60), bumpers: num(e.bumpers, 120),
    xg: num(e.xg, 1500), xgot: num(e.xgot, 1500), xga: num(e.xga, 1500), psxg: num(e.psxg, 1500),
    level: LEVELS.includes(e.level) ? e.level : null,
    champion: e.champion === e.mode && (e.mode === 'league' || (e.mode === 'cup' && won)) ? e.mode : null,
    golden: e.golden === true,
  };
}

const tally = (map, key, won, more) => {
  const r = map[key] = { p: 0, w: 0, ...map[key] };
  r.p++; if (won) r.w++;
  if (more) { r.gf = (r.gf || 0) + more.gf; r.ga = (r.ga || 0) + more.ga; }
};

function addMatch(s, e) {
  s.played++; s[e.won ? 'wins' : 'losses']++;
  s.gf += e.gf; s.ga += e.ga; s.saves += e.saves;
  for (const k of ['shots', 'onTarget', 'assists', 'longAssists', 'crossAssists', 'blocks', 'clearances', 'posts', 'bars', 'bumpers', 'xg', 'xgot', 'xga', 'psxg']) s[k] += e[k];
  s.streak = e.won ? s.streak + 1 : 0;
  if (e.won && !e.ga) s.cleanSheets++;
  if (e.won && e.golden) s.goldenWins++;
  if (e.champion) s[`${e.champion}Titles`]++;
  for (const [k, v] of [['streak', s.streak], ['gf', e.gf], ['saves', e.saves], ['margin', e.gf - e.ga]]) s.best[k] = Math.max(s.best[k], v);
  if (e.won && e.gf >= 3) s.best.fast = least(s.best.fast, e.turns);
  for (const [k, n] of Object.entries(e.items)) s.items[k] = (s.items[k] || 0) + n;
  tally(s.clubs, e.club, e.won, e);
  tally(s.modes, e.mode, e.won);
  if (e.level) tally(s.levels, e.level, e.won);
  if (e.won) s.beaten[e.opp] = (s.beaten[e.opp] || 0) + 1;
}

function addChallenge(s, e) {
  const old = has(s.challenges, e.challenge) ? s.challenges[e.challenge] : null;
  if (!old && Object.keys(s.challenges).length >= MAX_CHALLENGES) return;
  s.challenges[e.challenge] = { n: (old?.n || 0) + 1, best: least(old?.best || 0, e.turns) };
}

// applied is false when the event was junk or already counted; the stats then come back as they were.
export function applyEvent(stats, event, now = Date.now()) {
  const s = tidyStats(stats), e = cleanEvent(event);
  if (!e || s.recent.includes(e.id)) return { stats: s, unlocked: [], applied: false };
  (e.type === 'match' ? addMatch : addChallenge)(s, e);
  s.recent = [...s.recent, e.id].slice(-RECENT);
  return { stats: s, unlocked: award(s, now), applied: true };
}

// --- Merging ---
const sumRecords = (keys, fields, a, b) => {
  const out = {};
  for (const k of keys) {
    const x = has(a, k) ? a[k] : null, y = has(b, k) ? b[k] : null;
    if (!x && !y) continue;
    out[k] = fields ? Object.fromEntries(fields.map(f => [f, num(x?.[f]) + num(y?.[f])])) : num(x) + num(y);
  }
  return out;
};

// Also copes with half-missing or damaged input, so it doubles as the way in from storage.
function combine(a, b) {
  const out = emptyStats(), both = key => [a?.[key], b?.[key]];
  for (const k of SUMS) out[k] = num(a?.[k]) + num(b?.[k]);
  out.streak = Math.max(num(a?.streak), num(b?.streak));
  for (const k of BEST) out.best[k] = Math.max(num(a?.best?.[k]), num(b?.best?.[k]));
  out.best.fast = least(num(a?.best?.fast), num(b?.best?.fast));
  out.items = sumRecords(ITEMS, null, ...both('items'));
  out.clubs = sumRecords(CLUBS, ['p', 'w', 'gf', 'ga'], ...both('clubs'));
  out.modes = sumRecords(PLAY_MODES, ['p', 'w'], ...both('modes'));
  out.levels = sumRecords(LEVELS, ['p', 'w'], ...both('levels'));
  out.beaten = sumRecords(CLUBS, null, ...both('beaten'));
  for (const src of both('challenges')) for (const [k, v] of Object.entries(src || {})) {
    if (!SLUG.test(k) || !num(v?.n)) continue;
    const old = has(out.challenges, k) ? out.challenges[k] : null;
    if (old || Object.keys(out.challenges).length < MAX_CHALLENGES) out.challenges[k] = { n: (old?.n || 0) + num(v.n), best: least(old?.best || 0, num(v.best)) };
  }
  for (const { id } of ACHIEVEMENTS) {
    const at = least(...both('unlocked').map(u => has(u, id) ? num(u[id], 1e14) : 0));
    if (at) out.unlocked[id] = at;
  }
  const lists = both('recent').map(l => Array.isArray(l) ? l.filter(id => typeof id === 'string' && EVENT_ID.test(id)) : []);
  out.recent = [...new Set(lists.flat())];
  if (out.recent.length > RECENT) out.recent = lists[1].length ? [...new Set(lists.flatMap(l => l.slice(-RECENT / 2)))] : out.recent.slice(-RECENT);
  return out;
}

export const tidyStats = raw => combine(raw, null);
// Two players' worth of stats as one. Achievements only the total earns are added too.
export function mergeStats(a, b, now = Date.now()) { const s = combine(a, b); award(s, now); return s; }

// --- Achievements ---
const most = l => Math.max(0, ...l);
const total = map => Object.values(map).reduce((n, v) => n + v, 0);

// of(stats) is how far along the player is; it unlocks at goal.
export const ACHIEVEMENTS = [
  { id: 'first-win', name: 'Three Points', text: 'Win a match.', goal: 1, of: s => s.wins },
  { id: 'wins-10', name: 'Sunday Regular', text: 'Win 10 matches.', goal: 10, of: s => s.wins },
  { id: 'wins-50', name: 'Ringer', text: 'Win 50 matches. Someone check the registration forms.', goal: 50, of: s => s.wins },
  { id: 'streak-5', name: 'Unbeaten Since Breakfast', text: 'Win 5 in a row.', goal: 5, of: s => s.best.streak },
  { id: 'goals-25', name: 'Toe Punt', text: 'Score 25 goals.', goal: 25, of: s => s.gf },
  { id: 'goals-150', name: 'Goal Machine, Some Rust', text: 'Score 150 goals.', goal: 150, of: s => s.gf },
  { id: 'margin-3', name: 'Mercy Rule', text: 'Win by three goals or more.', goal: 3, of: s => s.best.margin },
  { id: 'fast-6', name: 'Beat the Traffic', text: 'Score three and win inside 6 turns.', goal: 1, of: s => s.best.fast && s.best.fast <= 6 ? 1 : 0 },
  { id: 'golden', name: 'Next Goal Wins', text: 'Win a match in Sudden Death.', goal: 1, of: s => s.goldenWins },
  { id: 'saves-10', name: 'Safe Pair of Bumpers', text: 'Make 10 saves.', goal: 10, of: s => s.saves },
  { id: 'saves-100', name: 'Wrote Off the Goalkeeper', text: 'Make 100 saves.', goal: 100, of: s => s.saves },
  { id: 'clean-1', name: 'Nil, Thank You', text: 'Win without letting one in.', goal: 1, of: s => s.cleanSheets },
  { id: 'clean-20', name: 'Parked the Bus', text: 'Keep 20 clean sheets. Any vehicle will do.', goal: 20, of: s => s.cleanSheets },
  { id: 'items-all', name: 'Full Boot', text: 'Use every power-up at least once.', goal: ITEMS.length, of: s => Object.keys(s.items).length },
  { id: 'items-100', name: 'Car Boot Sale', text: 'Use 100 power-ups.', goal: 100, of: s => total(s.items) },
  { id: 'item-20', name: 'One Trick Pony', text: 'Use the same power-up 20 times.', goal: 20, of: s => most(Object.values(s.items)) },
  { id: 'clubs-all', name: 'Transfer Window', text: 'Win with every league club.', goal: LEAGUE_CLUBS.length, of: s => LEAGUE_CLUBS.filter(k => s.clubs[k]?.w).length },
  { id: 'club-25', name: 'One-Club Motor', text: 'Play 25 matches for the same club.', goal: 25, of: s => most(Object.values(s.clubs).map(c => c.p)) },
  { id: 'beat-all', name: 'Done the Rounds', text: 'Beat every league club.', goal: LEAGUE_CLUBS.length, of: s => LEAGUE_CLUBS.filter(k => s.beaten[k]).length },
  { id: 'boss-1', name: 'Words With the Gaffer', text: 'Beat the Boss CPU.', goal: 1, of: s => s.levels.boss?.w || 0 },
  { id: 'league', name: 'Top of the Car Park', text: 'Win the Sunday League.', goal: 1, of: s => s.leagueTitles },
  { id: 'cup', name: 'Something for the Dashboard', text: 'Win the Car Cup.', goal: 1, of: s => s.cupTitles },
  { id: 'online-1', name: 'Away Day', text: 'Win an online match.', goal: 1, of: s => s.modes.online?.w || 0 },
  { id: 'challenge-1', name: 'Cones Out', text: 'Finish a challenge.', goal: 1, of: s => Object.keys(s.challenges).length },
  { id: 'challenge-all', name: 'Coaching Badge', text: 'Finish every challenge.', goal: CHALLENGE_TOTAL, of: s => Object.keys(s.challenges).length },
];

export const progressOf = (a, stats) => Math.min(a.goal, a.of(stats));

function award(s, now) {
  const got = ACHIEVEMENTS.filter(a => !s.unlocked[a.id] && a.of(s) >= a.goal).map(a => a.id);
  for (const id of got) s.unlocked[id] = now;
  return got;
}
