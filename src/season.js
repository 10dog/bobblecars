// Single-player Sunday League (9-match round robin) + The Car Cup (3-match knockout vs 3rd, 2nd, and a Cup Boss) + Crown unlocks & per-car stats.
// Pure module — zero DOM or Three.js dependencies so it runs cleanly in both browser and Node tests.

export const LEAGUE_CLUBS = ['van', 'bus', 'cab', 'fourby', 'mini', 'tractor', 'rally', 'muscle', 'camper', 'pickup'];
export const BOSS_CLUBS = ['gt', 'limo'];
const ALL_CLUBS = new Set([...LEAGUE_CLUBS, ...BOSS_CLUBS]);

const CAREER_KEY = 'pcf_career_v1';
const SEASON_KEY = 'pcf_season_v1';

export function defaultCareer() {
  return {
    crown: false,
    hat: null,
    crownStats: { goals: 0, wins: 0, saves: 0 },
    bosses: [],
    leagueWins: {},
    cupWins: {},
    totals: { played: 0, won: 0, lost: 0, gf: 0, ga: 0, saves: 0 },
  };
}

export function loadCareer() {
  const base = defaultCareer();
  try {
    const raw = JSON.parse(localStorage.getItem(CAREER_KEY) || '{}');
    if (raw && typeof raw === 'object') {
      base.crown = !!raw.crown;
      base.hat = base.crown && raw.hat === 'crown' ? 'crown' : null;
      if (raw.crownStats) Object.assign(base.crownStats, raw.crownStats);
      if (Array.isArray(raw.bosses)) base.bosses = raw.bosses.filter(k => BOSS_CLUBS.includes(k));
      if (raw.leagueWins && typeof raw.leagueWins === 'object') base.leagueWins = { ...raw.leagueWins };
      if (raw.cupWins && typeof raw.cupWins === 'object') base.cupWins = { ...raw.cupWins };
      if (raw.totals && typeof raw.totals === 'object') Object.assign(base.totals, raw.totals);
    }
  } catch {}
  return base;
}

export function saveCareer(c) {
  try { localStorage.setItem(CAREER_KEY, JSON.stringify(c)); } catch {}
}

export function loadSeason() {
  try {
    const raw = JSON.parse(localStorage.getItem(SEASON_KEY) || 'null');
    if (raw && ALL_CLUBS.has(raw.club) && Array.isArray(raw.rounds) && raw.table) return raw;
  } catch {}
  return null;
}

export function saveSeason(s) {
  try {
    if (!s) localStorage.removeItem(SEASON_KEY);
    else localStorage.setItem(SEASON_KEY, JSON.stringify(s));
  } catch {}
}

// Standard circle-method round-robin for an even number of clubs (10 clubs -> 9 rounds, 5 fixtures per round).
export function makeSchedule(clubs, rng = Math.random) {
  const list = [...clubs];
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  const n = list.length, half = n / 2, rounds = [];
  const rot = list.slice(1);
  for (let r = 0; r < n - 1; r++) {
    const pair = [list[0], ...rot];
    const fixtures = [];
    for (let i = 0; i < half; i++) {
      const a = pair[i], b = pair[n - 1 - i];
      fixtures.push((r + i) % 2 === 0 ? [a, b] : [b, a]);
    }
    rounds.push(fixtures);
    rot.unshift(rot.pop());
  }
  return rounds;
}

export function newSeason(club, foe = 'normal', rng = Math.random) {
  const teams = LEAGUE_CLUBS.includes(club)
    ? [...LEAGUE_CLUBS]
    : [club, ...LEAGUE_CLUBS.slice(0, 9)];
  const table = Object.fromEntries(teams.map(k => [k, { p: 0, w: 0, l: 0, gf: 0, ga: 0, pts: 0 }]));
  return {
    club,
    foe,
    teams,
    rounds: makeSchedule(teams, rng),
    round: 0,
    stage: 'league', // 'league' | 'cup' | 'done'
    table,
    squad: Array.from({ length: 4 }, () => ({ goals: 0, saves: 0 })),
    history: [],
    lastRound: null,
    cup: null,
    lastResult: null,
  };
}

export function sortedTable(season) {
  return season.teams.map(k => ({ club: k, ...season.table[k], gd: season.table[k].gf - season.table[k].ga }))
    .sort((a, b) => b.pts - a.pts || b.gd - a.gd || b.gf - a.gf || a.club.localeCompare(b.club));
}

export function playerRank(season) {
  return sortedTable(season).findIndex(r => r.club === season.club) + 1;
}

const CUP_NAMES = ['Car Cup — Round 1', 'Car Cup — Semi-Final', 'The Car Cup Final'];
const CUP_SUBS = ['vs 3rd in the League', 'vs 2nd in the League', 'Championship Boss'];

export function nextFixture(season) {
  if (!season || season.stage === 'done') return null;
  if (season.stage === 'league') {
    const fx = season.rounds[season.round]?.find(([h, a]) => h === season.club || a === season.club);
    if (!fx) return null;
    const isHome = fx[0] === season.club;
    const opp = isHome ? fx[1] : fx[0];
    return {
      stage: 'league',
      title: `Sunday League · Round ${season.round + 1} of ${season.rounds.length}`,
      subtitle: isHome ? 'Home fixture' : 'Away fixture',
      home: fx[0],
      away: fx[1],
      opp,
      playerSide: isHome ? 0 : 1,
      difficulty: season.foe,
      isBoss: false,
      isCup: false,
    };
  }
  if (season.stage === 'cup' && season.cup) {
    const r = season.cup.round, opp = season.cup.opps[r];
    if (!opp) return null;
    const diff = r === 2 ? 'boss' : r === 1 ? (season.foe === 'easy' ? 'normal' : season.foe === 'boss' ? 'boss' : 'hard') : season.foe;
    return {
      stage: 'cup',
      title: CUP_NAMES[r],
      subtitle: season.cup.subs?.[r] || CUP_SUBS[r],
      home: season.club,
      away: opp,
      opp,
      playerSide: 0,
      difficulty: diff,
      isBoss: r === 2,
      isCup: true,
    };
  }
  return null;
}

// How each club plays when the computer plays itself. What a club gains up front it gives away at the back,
// so attack x defence stays close to 1 and no style wins the league more often. It only shapes the scorelines.
export const TENDENCY = {
  van: { atk: 1, def: 1 }, bus: { atk: .62, def: 1.62 }, cab: { atk: .85, def: 1.18 }, fourby: { atk: .95, def: 1.06 }, mini: { atk: 1.12, def: .9 },
  tractor: { atk: 1.6, def: .62 }, rally: { atk: 1.18, def: .85 }, muscle: { atk: 1.32, def: .76 }, camper: { atk: .84, def: 1.18 }, pickup: { atk: 1.05, def: .96 },
  gt: { atk: 1.35, def: .78 }, limo: { atk: .82, def: 1.26 },
};
const CHANCES = 22, CHANCE = .11; // chances per side in a match, and how often a neutral one goes in

// Quick computer-against-computer result: first to 3, or the leader when chances run out, or Sudden Death when level.
export function simAiMatch(home, away, rng) {
  const h = TENDENCY[home] || TENDENCY.van, a = TENDENCY[away] || TENDENCY.van, score = [0, 0], odds = [CHANCE * h.atk / a.def, CHANCE * a.atk / h.def];
  for (let n = 0; Math.max(...score) < 3 && (n < CHANCES || score[0] === score[1]); n++) {
    const first = rng() < .5 ? 0 : 1; // whoever attacks first in each spell is a coin toss, so home sides get no edge
    for (const t of [first, 1 - first]) if (rng() < odds[t]) { score[t]++; if (score[t] === 3 || n >= CHANCES) break; }
  }
  return score;
}

function addResult(table, home, away, hg, ag) {
  const h = table[home], a = table[away];
  if (!h || !a) return;
  h.p++; a.p++; h.gf += hg; h.ga += ag; a.gf += ag; a.ga += hg;
  if (hg > ag) { h.w++; h.pts += 3; a.l++; }
  else { a.w++; a.pts += 3; h.l++; }
}

function pickBoss(career, playerClub, rng) {
  const pool = BOSS_CLUBS.filter(k => k !== playerClub);
  const unbeaten = pool.filter(k => !career.bosses.includes(k));
  const from = unbeaten.length ? unbeaten : pool;
  return from[Math.floor(rng() * from.length)];
}

export function recordSeasonMatch(season, career, gf, ga, carStats = [], rng = Math.random) {
  const fx = nextFixture(season);
  if (!fx) return { unlockedCrown: false, unlockedBoss: null };
  const won = gf > ga;
  let unlockedCrown = false, unlockedBoss = null;

  // Per-car stats for this run + career totals + Crown tracker.
  let matchSaves = 0;
  for (let i = 0; i < 4; i++) {
    const g = carStats[i]?.goals || 0, s = carStats[i]?.saves || 0;
    season.squad[i].goals += g;
    season.squad[i].saves += s;
    matchSaves += s;
  }
  career.totals.played++;
  if (won) career.totals.won++; else career.totals.lost++;
  career.totals.gf += gf;
  career.totals.ga += ga;
  career.totals.saves += matchSaves;
  if (career.hat === 'crown') {
    career.crownStats.goals += gf;
    career.crownStats.saves += matchSaves;
    if (won) career.crownStats.wins++;
  }

  season.history.push({ stage: fx.stage, title: fx.title, opp: fx.opp, gf, ga, won });

  if (fx.stage === 'league') {
    const fixtures = season.rounds[season.round];
    const results = [];
    for (const [h, a] of fixtures) {
      if (h === season.club || a === season.club) {
        const hg = h === season.club ? gf : ga, ag = a === season.club ? gf : ga;
        addResult(season.table, h, a, hg, ag);
        results.push({ home: h, away: a, hg, ag });
      } else {
        const [hg, ag] = simAiMatch(h, a, rng);
        addResult(season.table, h, a, hg, ag);
        results.push({ home: h, away: a, hg, ag });
      }
    }
    season.lastRound = { round: season.round + 1, results };
    season.round++;
    if (season.round >= season.rounds.length) {
      const stand = sortedTable(season);
      const rank = stand.findIndex(r => r.club === season.club) + 1;
      if (rank === 1) {
        career.leagueWins[season.club] = (career.leagueWins[season.club] || 0) + 1;
        if (!career.crown) {
          career.crown = true;
          career.hat = 'crown';
          unlockedCrown = true;
        }
      }
      if (rank <= 3) {
        const boss = pickBoss(career, season.club, rng);
        const others = [2, 1, 0].filter(i => stand[i].club !== season.club);
        const ordRank = i => (i === 0 ? '1st' : i === 1 ? '2nd' : '3rd');
        season.stage = 'cup';
        season.cup = {
          opps: [stand[others[0]].club, stand[others[1]].club, boss],
          subs: [`vs ${ordRank(others[0])} in the League`, `vs ${ordRank(others[1])} in the League`, 'Championship Boss'],
          labels: [`Round 1 · vs ${ordRank(others[0])}`, `Semi-Final · vs ${ordRank(others[1])}`, 'Final · Cup Boss'],
          round: 0,
          won: false,
          out: false,
        };
      } else {
        season.stage = 'done';
      }
    }
  } else if (fx.stage === 'cup' && season.cup) {
    if (!won) {
      season.cup.out = true;
      season.stage = 'done';
    } else if (season.cup.round >= 2) {
      season.cup.won = true;
      season.stage = 'done';
      career.cupWins[season.club] = (career.cupWins[season.club] || 0) + 1;
      const boss = season.cup.opps[2];
      if (boss && !career.bosses.includes(boss)) {
        career.bosses.push(boss);
        unlockedBoss = boss;
      }
    } else {
      season.cup.round++;
    }
  }

  season.lastResult = { title: fx.title, opp: fx.opp, gf, ga, won, unlockedCrown, unlockedBoss };
  return { unlockedCrown, unlockedBoss };
}
