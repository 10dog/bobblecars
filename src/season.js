// Single-player 2-division Career (Premier Division & Sunday League, 8 clubs each, 7-round round robin,
// 2 up / 2 down promotion & relegation, dynamic club Elo) + The Car Cup (3-match knockout) + per-club Crown unlocks.
// Pure module — zero DOM or Three.js dependencies so it runs cleanly in both browser and Node tests.

export const LEAGUE_CLUBS = [
  'van', 'bus', 'cab', 'fourby', 'mini', 'tractor', 'rally', 'muscle', 'camper', 'pickup',
  'icecream', 'tow', 'fiesta', 'abarth', 'tr6', 'caterham',
];
export const BOSS_CLUBS = ['gt', 'limo'];
const ALL_CLUBS = new Set([...LEAGUE_CLUBS, ...BOSS_CLUBS]);

export const DIVISIONS = {
  premier: { id: 'premier', name: 'Premier Division', short: 'Premier', venue: 'stadium', promote: 0, relegate: 2 },
  sunday: { id: 'sunday', name: 'Sunday League', short: 'Sunday League', venue: 'park', promote: 2, relegate: 0 },
};

// Every player starts their very first Career season with this exact 2-division hierarchy.
export const INITIAL_PYRAMID = {
  premier: ['muscle', 'rally', 'tr6', 'caterham', 'fiesta', 'fourby', 'bus', 'cab'],
  sunday: ['van', 'mini', 'abarth', 'pickup', 'tow', 'tractor', 'camper', 'icecream'],
};

const CAREER_KEY = 'pcf_career_v1';
const SEASON_KEY = 'pcf_season_v1';

export function defaultPyramid() {
  return { premier: [...INITIAL_PYRAMID.premier], sunday: [...INITIAL_PYRAMID.sunday] };
}

export const ELO_MEAN = 1500;
const ELO_K_AI = 24;
const ELO_K_PLAYER = 12; // half weight so one player-piloted season moves a club without breaking the league
const ELO_REVERT = 0.15; // pull 15% back toward the mean each offseason so no club stays stuck at extremes

export function defaultElo() {
  const e = {};
  INITIAL_PYRAMID.premier.forEach((k, i) => { e[k] = 1575 - i * 10; });
  INITIAL_PYRAMID.sunday.forEach((k, i) => { e[k] = 1495 - i * 10; });
  e.gt = 1620;
  e.limo = 1600;
  return e;
}

export function eloExpected(ra, rb) {
  return 1 / (1 + 10 ** ((rb - ra) / 400));
}

export function updateElo(eloMap, home, away, hg, ag, isPlayer = false) {
  const ra = eloMap[home] ?? ELO_MEAN, rb = eloMap[away] ?? ELO_MEAN;
  const ea = eloExpected(ra, rb);
  const sa = hg > ag ? 1 : hg < ag ? 0 : 0.5;
  const mov = 1 + 0.15 * Math.max(0, Math.abs(hg - ag) - 1);
  const k = (isPlayer ? ELO_K_PLAYER : ELO_K_AI) * mov;
  const delta = Math.round(k * (sa - ea));
  eloMap[home] = ra + delta;
  eloMap[away] = rb - delta;
}

export function repairPyramid(raw) {
  if (!raw || !Array.isArray(raw.premier) || !Array.isArray(raw.sunday)) return defaultPyramid();
  const seen = new Set();
  const clean = arr => arr.filter(k => LEAGUE_CLUBS.includes(k) && !seen.has(k) && (seen.add(k), true));
  const premier = clean(raw.premier);
  const sunday = clean(raw.sunday);
  // If an older save is missing the new clubs (e.g. upgrading from 10 to 16), start fresh on the fixed 16-club pyramid.
  if (premier.length !== 8 || sunday.length !== 8 || seen.size !== LEAGUE_CLUBS.length) return defaultPyramid();
  return { premier, sunday };
}

export function defaultCareer() {
  return {
    crown: false,
    hat: null,
    crownStats: { goals: 0, wins: 0, saves: 0 },
    bosses: [],
    leagueWins: {},
    premierWins: {},
    cupWins: {},
    pyramid: defaultPyramid(),
    elo: defaultElo(),
    seasons: 0,
    totals: { played: 0, won: 0, lost: 0, gf: 0, ga: 0, saves: 0 },
  };
}

export function clubHasCrown(career, club) {
  return !!(career?.leagueWins?.[club] > 0);
}

export function hatForClub(career, club) {
  return career?.hat === 'crown' && clubHasCrown(career, club) ? 'crown' : null;
}

export function clubDivision(career, club) {
  const pyr = repairPyramid(career?.pyramid);
  if (BOSS_CLUBS.includes(club) || pyr.premier.includes(club)) return 'premier';
  return 'sunday';
}

export function loadCareer() {
  const base = defaultCareer();
  try {
    const raw = JSON.parse(localStorage.getItem(CAREER_KEY) || '{}');
    if (raw && typeof raw === 'object') {
      if (raw.leagueWins && typeof raw.leagueWins === 'object') base.leagueWins = { ...raw.leagueWins };
      if (raw.premierWins && typeof raw.premierWins === 'object') base.premierWins = { ...raw.premierWins };
      if (raw.cupWins && typeof raw.cupWins === 'object') base.cupWins = { ...raw.cupWins };
      base.crown = !!raw.crown || Object.values(base.leagueWins).some(n => n > 0);
      base.hat = base.crown && raw.hat === 'crown' ? 'crown' : null;
      if (raw.crownStats) Object.assign(base.crownStats, raw.crownStats);
      if (Array.isArray(raw.bosses)) base.bosses = raw.bosses.filter(k => BOSS_CLUBS.includes(k));
      if (raw.totals && typeof raw.totals === 'object') Object.assign(base.totals, raw.totals);
      base.pyramid = repairPyramid(raw.pyramid);
      if (raw.elo && typeof raw.elo === 'object') {
        for (const k of ALL_CLUBS) {
          const v = Number(raw.elo[k]);
          if (Number.isFinite(v) && v >= 800 && v <= 2400) base.elo[k] = Math.round(v);
        }
      }
      if (Number.isFinite(raw.seasons) && raw.seasons > 0) base.seasons = Math.floor(raw.seasons);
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
    if (raw && ALL_CLUBS.has(raw.club) && Array.isArray(raw.rounds) && raw.table) {
      if (!raw.division || !DIVISIONS[raw.division]) raw.division = 'sunday';
      if (!raw.otherDivision || !DIVISIONS[raw.otherDivision]) raw.otherDivision = raw.division === 'premier' ? 'sunday' : 'premier';
      return raw;
    }
  } catch {}
  return null;
}

export function saveSeason(s) {
  try {
    if (!s) localStorage.removeItem(SEASON_KEY);
    else localStorage.setItem(SEASON_KEY, JSON.stringify(s));
  } catch {}
}

// Standard circle-method round-robin for an even number of clubs (8 clubs -> 7 rounds, 4 fixtures per round).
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
      const flip = i === 0 ? r % 2 === 1 : i % 2 === 1;
      fixtures.push(flip ? [b, a] : [a, b]);
    }
    rounds.push(fixtures);
    rot.unshift(rot.pop());
  }
  return rounds;
}

const emptyTable = teams => Object.fromEntries(teams.map(k => [k, { p: 0, w: 0, l: 0, gf: 0, ga: 0, xg: 0, xga: 0, pts: 0 }]));

export function newSeason(club, foe = 'normal', rng = Math.random, career = null) {
  const pyr = repairPyramid(career?.pyramid);
  const division = clubDivision(career, club);
  const otherDivision = division === 'premier' ? 'sunday' : 'premier';
  const teams = LEAGUE_CLUBS.includes(club)
    ? [...pyr[division]]
    : [club, ...pyr.premier.slice(0, 7)];
  const otherTeams = [...pyr[otherDivision]];
  return {
    club,
    foe,
    division,
    otherDivision,
    teams,
    otherTeams,
    rounds: makeSchedule(teams, rng),
    otherRounds: makeSchedule(otherTeams, rng),
    round: 0,
    stage: 'league', // 'league' | 'cup' | 'done'
    table: emptyTable(teams),
    otherTable: emptyTable(otherTeams),
    squad: Array.from({ length: 4 }, () => ({ goals: 0, saves: 0 })),
    history: [],
    lastRound: null,
    cup: null,
    movement: null,
    lastResult: null,
  };
}

export function sortTable(teams, table) {
  return teams.map(k => ({ club: k, ...table[k], gd: table[k].gf - table[k].ga }))
    .sort((a, b) => b.pts - a.pts || b.gd - a.gd || b.gf - a.gf || a.club.localeCompare(b.club));
}

export function sortedTable(season) {
  return sortTable(season.teams, season.table);
}

export function sortedOtherTable(season) {
  if (!season?.otherTeams || !season?.otherTable) return [];
  return sortTable(season.otherTeams, season.otherTable);
}

export function playerRank(season) {
  return sortedTable(season).findIndex(r => r.club === season.club) + 1;
}

const CUP_NAMES = ['Car Cup — Round 1', 'Car Cup — Semi-Final', 'The Car Cup Final'];
const CUP_SUBS = ['vs 3rd in the League', 'vs 2nd in the League', 'Championship Boss'];

export function nextFixture(season) {
  if (!season || season.stage === 'done') return null;
  const div = DIVISIONS[season.division] || DIVISIONS.sunday;
  if (season.stage === 'league') {
    const fx = season.rounds[season.round]?.find(([h, a]) => h === season.club || a === season.club);
    if (!fx) return null;
    const isHome = fx[0] === season.club;
    const opp = isHome ? fx[1] : fx[0];
    return {
      stage: 'league',
      division: div.id,
      venue: div.venue,
      title: `${div.name} · Round ${season.round + 1} of ${season.rounds.length}`,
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
      division: div.id,
      venue: 'stadium',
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
  icecream: { atk: 1.04, def: .96 }, tow: { atk: .78, def: 1.28 }, fiesta: { atk: 1.16, def: .86 }, abarth: { atk: 1.24, def: .81 },
  tr6: { atk: 1.08, def: .93 }, caterham: { atk: 1.42, def: .7 },
  gt: { atk: 1.35, def: .78 }, limo: { atk: .82, def: 1.26 },
};
const CHANCES = 22, CHANCE = .11; // chances per side in a match, and how often a neutral one goes in

// Quick computer-against-computer result: first to 3, or the leader when chances run out, or Sudden Death when level.
// Optional `elo` map nudges a club's overall form in Career mode without changing its style ratio, matching Elo win odds.
export function simAiMatchStats(home, away, rng, elo = null) {
  const h = TENDENCY[home] || TENDENCY.van, a = TENDENCY[away] || TENDENCY.van;
  const dh = elo ? (elo[home] ?? ELO_MEAN) - (elo[away] ?? ELO_MEAN) : 0;
  const hs = dh ? 10 ** (dh / 3200) : 1, as = 1 / hs;
  const score = [0, 0], xg = [0, 0];
  const odds = [CHANCE * (h.atk * hs) / (a.def * as), CHANCE * (a.atk * as) / (h.def * hs)];
  for (let n = 0; Math.max(...score) < 3 && (n < CHANCES || score[0] === score[1]); n++) {
    const first = rng() < .5 ? 0 : 1; // whoever attacks first in each spell is a coin toss, so home sides get no edge
    for (const t of [first, 1 - first]) {
      xg[t] += odds[t];
      if (rng() < odds[t]) { score[t]++; if (score[t] === 3 || n >= CHANCES) break; }
    }
  }
  return { score, xg: [Number(xg[0].toFixed(2)), Number(xg[1].toFixed(2))] };
}

export function simAiMatch(home, away, rng, elo = null) {
  return simAiMatchStats(home, away, rng, elo).score;
}

function addResult(table, home, away, hg, ag, hxg = hg, axg = ag) {
  const h = table[home], a = table[away];
  if (!h || !a) return;
  h.p++; a.p++; h.gf += hg; h.ga += ag; a.gf += ag; a.ga += hg;
  h.xg = Number(((h.xg || 0) + hxg).toFixed(2));
  h.xga = Number(((h.xga || 0) + axg).toFixed(2));
  a.xg = Number(((a.xg || 0) + axg).toFixed(2));
  a.xga = Number(((a.xga || 0) + hxg).toFixed(2));
  if (hg > ag) { h.w++; h.pts += 3; a.l++; }
  else { a.w++; a.pts += 3; h.l++; }
}

function pickBoss(career, playerClub, rng) {
  const pool = BOSS_CLUBS.filter(k => k !== playerClub);
  const unbeaten = pool.filter(k => !career.bosses.includes(k));
  const from = unbeaten.length ? unbeaten : pool;
  return from[Math.floor(rng() * from.length)];
}

function applySeasonEnd(season, career, stand, otherStand) {
  career.pyramid = repairPyramid(career.pyramid);
  career.elo = { ...defaultElo(), ...(career.elo || {}) };
  career.seasons = (career.seasons || 0) + 1;

  // Pull every league club's Elo slightly back toward 1500 between seasons so eras cycle naturally.
  for (const k of LEAGUE_CLUBS) {
    const cur = career.elo[k] ?? ELO_MEAN;
    career.elo[k] = Math.round(cur + ELO_REVERT * (ELO_MEAN - cur));
  }

  // Only update pyramid when both 8-team divisions exist (skip legacy 10-team saves mid-flight).
  if (!otherStand.length) return null;
  const premStand = season.division === 'premier' ? stand : otherStand;
  const sunStand = season.division === 'sunday' ? stand : otherStand;

  // Filter to league clubs (in case the player ran a Boss club in Premier).
  const premLeague = premStand.map(r => r.club).filter(k => LEAGUE_CLUBS.includes(k));
  const sunLeague = sunStand.map(r => r.club).filter(k => LEAGUE_CLUBS.includes(k));
  const missing = LEAGUE_CLUBS.filter(k => !premLeague.includes(k) && !sunLeague.includes(k));
  const fullPrem = [...premLeague, ...missing];

  const relegated = fullPrem.slice(-2);
  const promoted = sunLeague.slice(0, 2);

  const nextPrem = [...fullPrem.slice(0, fullPrem.length - 2), ...promoted];
  const nextSun = [...relegated, ...sunLeague.slice(2)];
  career.pyramid = repairPyramid({ premier: nextPrem, sunday: nextSun });

  return {
    promoted,
    relegated,
    playerPromoted: promoted.includes(season.club),
    playerRelegated: relegated.includes(season.club),
  };
}

export function recordSeasonMatch(season, career, gf, ga, carStats = [], rng = Math.random, matchXg = null) {
  const fx = nextFixture(season);
  if (!fx) return { unlockedCrown: false, unlockedBoss: null };
  career.elo = { ...defaultElo(), ...(career.elo || {}) };
  const won = gf > ga;
  let unlockedCrown = false, unlockedBoss = null;

  // Per-car stats for this run + career totals + Crown tracker (only counts when this club actually wears the Crown).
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
  if (hatForClub(career, season.club) === 'crown') {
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
        const myXg = matchXg ? matchXg[0] : gf, oppXg = matchXg ? matchXg[1] : ga;
        const hxg = h === season.club ? myXg : oppXg, axg = a === season.club ? myXg : oppXg;
        addResult(season.table, h, a, hg, ag, hxg, axg);
        updateElo(career.elo, h, a, hg, ag, true);
        results.push({ home: h, away: a, hg, ag });
      } else {
        const sim = simAiMatchStats(h, a, rng, career.elo);
        const [hg, ag] = sim.score;
        addResult(season.table, h, a, hg, ag, sim.xg[0], sim.xg[1]);
        updateElo(career.elo, h, a, hg, ag, false);
        results.push({ home: h, away: a, hg, ag });
      }
    }
    // Simulate the other division in parallel.
    const otherFx = season.otherRounds?.[season.round];
    if (otherFx && season.otherTable) {
      for (const [h, a] of otherFx) {
        const sim = simAiMatchStats(h, a, rng, career.elo);
        const [hg, ag] = sim.score;
        addResult(season.otherTable, h, a, hg, ag, sim.xg[0], sim.xg[1]);
        updateElo(career.elo, h, a, hg, ag, false);
      }
    }

    season.lastRound = { round: season.round + 1, results };
    season.round++;
    if (season.round >= season.rounds.length) {
      const stand = sortedTable(season);
      const otherStand = sortedOtherTable(season);
      const rank = stand.findIndex(r => r.club === season.club) + 1;
      season.movement = applySeasonEnd(season, career, stand, otherStand);

      if (rank === 1) {
        const firstForClub = !(career.leagueWins[season.club] > 0);
        career.leagueWins[season.club] = (career.leagueWins[season.club] || 0) + 1;
        if (season.division === 'premier') {
          career.premierWins = career.premierWins || {};
          career.premierWins[season.club] = (career.premierWins[season.club] || 0) + 1;
        }
        career.crown = true;
        if (firstForClub) {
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
