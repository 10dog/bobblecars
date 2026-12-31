// The computer player. Runs deterministic physics search with club playstyles, hill-climbing refinement, and adversarial reply checks.
import { TUNE, AX, AY, GOAL_W, POWERS, clamp } from './rules.js';

export const BOTS = {
  easy: { name: 'Easy', tries: 14, refine: 0, check: 1, oppTries: 0, miss: .24, mix: .3 },
  normal: { name: 'Normal', tries: 64, refine: 20, check: 3, oppTries: 12, miss: .08, mix: .14 },
  hard: { name: 'Hard', tries: 160, refine: 64, check: 5, oppTries: 26, miss: .015, mix: .05 },
  boss: { name: 'Boss', tries: 240, refine: 110, check: 7, oppTries: 42, miss: 0, mix: .02 },
};

// Consistent hidden club playstyles (never shown as stat bars in UI).
export const STYLES = {
  van: { atk: 1.0, def: 1.0, press: 1.0, crate: 1.15, bank: .12, wide: .1, keep: .6, forms: { Attack: ['forward', 'option', 'wings'], Defence: ['zone', 'box', 'wedge'] } },
  bus: { atk: .85, def: 1.45, press: .85, crate: .8, bank: .08, wide: .05, keep: 1.4, forms: { Attack: ['option', 'forward', 'twin'], Defence: ['wall', 'box', 'zone'] } },
  cab: { atk: 1.0, def: 1.2, press: 1.05, crate: .9, bank: .1, wide: .15, keep: 1.0, forms: { Attack: ['option', 'slant', 'forward'], Defence: ['zone', 'wedge', 'box'] } },
  fourby: { atk: 1.05, def: 1.1, press: 1.35, crate: .95, bank: .1, wide: .1, keep: .9, forms: { Attack: ['forward', 'twin', 'option'], Defence: ['box', 'wedge', 'wall'] } },
  mini: { atk: 1.15, def: .95, press: 1.0, crate: 1.1, bank: .18, wide: .7, keep: .6, forms: { Attack: ['wings', 'slant', 'spear'], Defence: ['counter', 'zone', 'rush'] } },
  tractor: { atk: 1.4, def: .72, press: 1.5, crate: .85, bank: .15, wide: .15, keep: .22, forms: { Attack: ['spear', 'twin', 'forward'], Defence: ['rush', 'counter', 'wedge'] } },
  rally: { atk: 1.15, def: .9, press: 1.05, crate: 1.6, bank: .32, wide: .3, keep: .5, forms: { Attack: ['wings', 'spear', 'slant'], Defence: ['counter', 'rush', 'zone'] } },
  muscle: { atk: 1.3, def: .9, press: 1.15, crate: .85, bank: .38, wide: .1, keep: .55, forms: { Attack: ['spear', 'forward', 'twin'], Defence: ['rush', 'wedge', 'box'] } },
  camper: { atk: .95, def: 1.15, press: .85, crate: 1.3, bank: .28, wide: .35, keep: .85, forms: { Attack: ['slant', 'wings', 'option'], Defence: ['zone', 'counter', 'wall'] } },
  pickup: { atk: 1.1, def: 1.05, press: 1.55, crate: .9, bank: .14, wide: .05, keep: .75, forms: { Attack: ['twin', 'forward', 'spear'], Defence: ['wedge', 'rush', 'box'] } },
  icecream: { atk: 1.05, def: 1.0, press: .9, crate: 1.45, bank: .26, wide: .35, keep: .75, forms: { Attack: ['slant', 'wings', 'option'], Defence: ['zone', 'counter', 'box'] } },
  tow: { atk: .92, def: 1.3, press: 1.45, crate: .85, bank: .1, wide: .08, keep: 1.15, forms: { Attack: ['forward', 'twin', 'option'], Defence: ['wall', 'box', 'wedge'] } },
  fiesta: { atk: 1.2, def: .92, press: 1.25, crate: 1.25, bank: .24, wide: .5, keep: .55, forms: { Attack: ['wings', 'spear', 'slant'], Defence: ['counter', 'rush', 'zone'] } },
  abarth: { atk: 1.24, def: .88, press: 1.32, crate: 1.2, bank: .3, wide: .45, keep: .5, forms: { Attack: ['spear', 'wings', 'slant'], Defence: ['rush', 'counter', 'zone'] } },
  tr6: { atk: 1.12, def: 1.05, press: .98, crate: 1.05, bank: .25, wide: .32, keep: .8, forms: { Attack: ['option', 'slant', 'wings'], Defence: ['zone', 'box', 'counter'] } },
  caterham: { atk: 1.36, def: .78, press: 1.22, crate: 1.1, bank: .32, wide: .4, keep: .38, forms: { Attack: ['spear', 'wings', 'twin'], Defence: ['rush', 'counter', 'wedge'] } },
  gt: { atk: 1.35, def: 1.15, press: 1.25, crate: 1.25, bank: .35, wide: .35, keep: .9, forms: { Attack: ['spear', 'wings', 'twin'], Defence: ['counter', 'rush', 'zone'] } },
  limo: { atk: 1.2, def: 1.35, press: 1.35, crate: 1.15, bank: .25, wide: .2, keep: 1.25, forms: { Attack: ['option', 'twin', 'forward'], Defence: ['wall', 'wedge', 'box'] } },
};

const styleOf = club => STYLES[club] || STYLES.van;

export function pickFormation(role, club, offered) {
  const prefs = styleOf(club).forms?.[role] || [];
  const hits = prefs.filter(k => offered.includes(k));
  if (hits.length) return hits[Math.floor(Math.random() * Math.min(2, hits.length))];
  return offered[Math.floor(Math.random() * offered.length)];
}

const R = (a = 1) => (Math.random() * 2 - 1) * a;
const unit = (x, y, p = 1) => { const l = Math.hypot(x, y) || 1; return [x / l * p, y / l * p]; };
const capVec = ([x, y]) => { const l = Math.hypot(x, y); return l > 1 ? [x / l, y / l] : [x, y]; };

function towards(b, x, y, boost = .12) { const d = Math.hypot(x - b.x, y - b.y); return unit(x - b.x, y - b.y, Math.min(1, d / 310 + boost)); }

function shot(m, b, aimY, power = .78 + Math.random() * .22) {
  const g = -m.home[b.team] * AX, k = m.ball, [ux, uy] = unit(g - k.x, aimY - k.y), rr = b.r + k.r - 2;
  return unit(k.x - ux * rr - b.x, k.y - uy * rr - b.y, power);
}

// Mirror the target goal across the top or bottom wall for a deliberate bank shot.
function bankShot(m, b, wallSign) {
  const g = -m.home[b.team] * AX, k = m.ball;
  const targetY = wallSign * (AY * 2 - 22) + R(34);
  const [ux, uy] = unit(g - k.x, targetY - k.y), rr = b.r + k.r - 2;
  return unit(k.x - ux * rr - b.x, k.y - uy * rr - b.y, .84 + Math.random() * .16);
}

// Intercept the opponent's closest striker to the ball.
function tackle(m, b, foes) {
  const k = m.ball;
  const target = foes.reduce((best, f) => Math.hypot(f.x - k.x, f.y - k.y) < Math.hypot(best.x - k.x, best.y - k.y) ? f : best);
  const tx = target.x * .68 + k.x * .32, ty = target.y * .68 + k.y * .32;
  return towards(b, tx, ty, .26);
}

function keeper(m, b, own) {
  const k = m.ball;
  const gx = own * (AX * .84), gy = clamp(k.y * .42 + R(16), -GOAL_W * .78, GOAL_W * .78);
  return towards(b, gx, gy, .08);
}

// Structured football-role candidate plan shaped by the club's hidden playstyle.
function idea(m, team, S) {
  const own = m.home[team], k = m.ball;
  const us = m.bobbles.filter(b => b.team === team);
  const foes = m.bobbles.filter(b => b.team !== team);
  const byBall = [...us].sort((a, b) => Math.hypot(a.x - k.x, a.y - k.y) - Math.hypot(b.x - k.x, b.y - k.y));
  const byGoal = [...us].sort((a, b) => Math.abs(a.x - own * AX) - Math.abs(b.x - own * AX));
  const keeperId = (S.keep > .75 || (k.x * own > 20 && S.keep > .4)) ? byGoal[0].i : -1;
  const strikerId = byBall[0].i;

  return us.map(b => {
    const q = Math.random();
    if (b.i === keeperId && b.i !== strikerId && q < Math.min(.78, .38 * S.keep)) return keeper(m, b, own);
    if (b.i === strikerId) {
      if (q < S.bank) return bankShot(m, b, k.y >= 0 ? 1 : -1);
      if (q < .74) return shot(m, b, R(m.goalW * .82));
      if (q < .84 && S.wide > .2) return shot(m, b, (k.y >= 0 ? -1 : 1) * (GOAL_W * .9 + 45), .62 + Math.random() * .25);
      return tackle(m, b, foes);
    }
    const crateChance = m.boxes.length ? Math.min(.42, .14 * S.crate) : 0;
    if (q < crateChance) {
      const box = m.boxes.reduce((a, c) => Math.hypot(c.x - b.x, c.y - b.y) < Math.hypot(a.x - b.x, a.y - b.y) ? c : a);
      return towards(b, box.x, box.y, .18);
    }
    if (q < crateChance + .24 * S.atk) return shot(m, b, R(m.goalW * .85));
    if (q < crateChance + .24 * S.atk + .18 * S.press) return tackle(m, b, foes);
    if (q < crateChance + .24 * S.atk + .18 * S.press + .18 * S.def) return keeper(m, b, own);
    if (q < .86 && S.wide > .25) {
      const flankY = (b.y >= 0 ? 1 : -1) * Math.min(AY - 45, Math.abs(b.y) + 55);
      return towards(b, clamp(k.x - own * 95, -AX + 55, AX - 55), flankY, .14);
    }
    if (q < .94) return towards(b, (own * AX + k.x) * .5, k.y * .5 + R(40));
    return unit(R(), R(), Math.random());
  });
}

function guess(m, team, n) {
  const own = m.home[team], foes = m.bobbles.filter(b => b.team !== team);
  return m.bobbles.filter(b => b.team === team).map(b => {
    if (n === 0) return [0, 0];
    if (n === 1) return Math.hypot(b.x - m.ball.x, b.y - m.ball.y) > 230 ? [0, 0] : shot(m, b, R(m.goalW * .55));
    if (n === 2) return shot(m, b, R(m.goalW * .65));
    if (n === 3) return Math.hypot(b.x - own * AX, b.y) < 190 ? keeper(m, b, own) : tackle(m, b, foes);
    return shot(m, b, R(m.goalW * .75));
  });
}

function rate(m, team, mine, theirs, S) {
  const s = m.clone(), had = s.hand[team];
  s.launch(team ? [theirs, mine] : [mine, theirs]);
  while (!s.step());
  if (s.scored !== null) return s.scored === team ? 1200 - s.t * 10 : -1200 + s.t * 5;
  const own = s.home[team], k = s.ball;
  const us = s.bobbles.filter(b => b.team === team), them = s.bobbles.filter(b => b.team !== team);
  const near = l => Math.min(...l.map(b => Math.hypot(b.x - own * 12 - k.x, b.y - k.y)));
  const nearUs = near(us), nearThem = near(them);

  // Sweeper / keeper between the ball and our goal.
  const back = us.some(b => (b.x - k.x) * own > 0 && Math.abs(b.y) < GOAL_W * 1.05) ? 46 * S.def * S.keep : 0;
  const deepDanger = k.x * own > 75 && !back ? -55 * S.def : 0;

  // Next-turn setup awareness: open tap-in for us vs dangerous open shot left for them.
  const openUs = us.some(b => (b.x - k.x) * own > 0 && Math.hypot(b.x - k.x, b.y - k.y) < 175 && k.x * own < 40) ? 44 * S.atk : 0;
  const openThem = them.some(b => (k.x - b.x) * own > 0 && Math.hypot(b.x - k.x, b.y - k.y) < 165 && k.x * own > 15) ? -65 * S.def : 0;

  // Wide spacing bonus for nimble passing clubs (e.g. Minis).
  const spread = S.wide > .2 ? (Math.max(...us.map(b => b.y)) - Math.min(...us.map(b => b.y))) * .06 * S.wide : 0;

  const crateScore = (s.picked[team] ? (had ? 12 : 58) * S.crate : 0) - (s.picked[1 - team] ? 48 : 0);
  return -k.x * own * .6 * S.atk + back + deepDanger + openUs + openThem + spread - nearUs * .26 + nearThem * .17 * S.press + crateScore;
}

// Small hill-climbing mutation of 1 or 2 cars in a candidate plan.
function tweak(plan, step) {
  const out = plan.map(v => [...v]);
  const count = Math.random() < .65 ? 1 : 2;
  for (let c = 0; c < count; c++) {
    const i = Math.floor(Math.random() * out.length);
    out[i] = capVec([out[i][0] + R(step), out[i][1] + R(step)]);
  }
  return out;
}

// Estimate the opponent's strongest replies so the bot doesn't walk into obvious counters.
function oppReplies(m, team, L) {
  const opp = 1 - team, out = [guess(m, opp, 0), guess(m, opp, 1)];
  if (L.check <= 2) return out.slice(0, L.check);
  const neutral = styleOf('van');
  const myDefault = guess(m, team, 1);
  const found = [];
  for (let n = 0; n < L.oppTries; n++) {
    const p = n < 4 ? guess(m, opp, n + 1) : idea(m, opp, neutral);
    found.push([rate(m, opp, p, myDefault, neutral), p]);
  }
  found.sort((a, b) => b[0] - a[0]);
  for (const [, p] of found) {
    if (out.length >= L.check) break;
    out.push(p);
  }
  return out;
}

export function think(m, team, level = 'normal', club = 'van') {
  const L = BOTS[level] || BOTS.normal, S = styleOf(club);
  const idleOpp = guess(m, 1 - team, 0), seen = [];
  for (let n = 0; n < L.tries; n++) {
    const p = n === 0 ? guess(m, team, 2) : n === 1 ? guess(m, team, 3) : idea(m, team, S);
    seen.push([rate(m, team, p, idleOpp, S), p]);
  }
  seen.sort((a, b) => b[0] - a[0]);

  // Hill-climbing refinement around the top candidates.
  const elite = seen.slice(0, Math.min(10, seen.length));
  for (let r = 0; r < L.refine; r++) {
    const idx = Math.floor(Math.random() * Math.min(5, elite.length));
    const step = .24 * (1 - r / (L.refine + 4)) + .035;
    const cand = tweak(elite[idx][1], step);
    const score = rate(m, team, cand, idleOpp, S);
    if (score > elite[idx][0]) {
      elite[idx] = [score, cand];
      elite.sort((a, b) => b[0] - a[0]);
    }
  }

  let ranked = elite;
  if (L.check > 1) {
    const replies = oppReplies(m, team, L);
    ranked = elite.map(([, p]) => {
      let sum = 0, worst = 1e9;
      for (const rep of replies) {
        const sc = rate(m, team, p, rep, S);
        sum += sc;
        if (sc < worst) worst = sc;
      }
      // Blend average outcome with worst-case protection so the AI avoids cheap goals conceded.
      return [(sum / replies.length) * .72 + worst * .28, p];
    }).sort((a, b) => b[0] - a[0]);
  }

  // Slight mix between top two close options so a human cannot farm one fixed pattern.
  let chosen = ranked[0][1];
  if (ranked.length > 1 && Math.random() < L.mix && ranked[0][0] - ranked[1][0] < 35) chosen = ranked[1][1];
  return chosen.map(([x, y]) => capVec([x + R(L.miss), y + R(L.miss)]));
}

// think() without freezing the page. Falls back to thinking right here if there are no workers, or ours breaks.
let worker = null, asked = 0;
const waiting = new Map();
function broken() { worker?.terminate(); worker = false; for (const w of waiting.values()) w.here(); waiting.clear(); }
function hire() {
  if (worker !== null) return worker;
  if (typeof Worker === 'undefined') return worker = false;
  try {
    worker = new Worker(new URL('./bot-worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data: { id, plan } }) => { waiting.get(id)?.done(plan); waiting.delete(id); };
    worker.onerror = worker.onmessageerror = broken;
  } catch { worker = false; }
  return worker;
}
export function thinkAsync(m, team, level, club = 'van') {
  const match = m.clone();
  return new Promise((done, fail) => {
    const here = () => { try { done(think(match, team, level, club)); } catch (e) { fail(e); } }, w = hire(); if (!w) return here();
    const id = ++asked; waiting.set(id, { done, here });
    try { w.postMessage({ id, match, team, level, club, tune: TUNE }); } catch { broken(); }
  });
}

// Move Player: if one of theirs is on the ball near our goal, send them away. Otherwise bring our furthest player back into it.
function whoToMove(m, team, us) {
  const own = m.home[team], b = m.ball, far = q => Math.hypot(q.x - b.x, q.y - b.y);
  const threat = m.bobbles.filter(q => q.team !== team && q.x * own > 60).sort((p, q) => far(p) - far(q))[0];
  return b.x * own > 60 && threat && far(threat) < 170 ? threat : us[us.length - 1];
}

export function botUse(m, team, club = 'van') {
  const k = m.hand[team]; if (!k) return null;
  const S = styleOf(club), own = m.home[team], b = m.ball;
  const us = m.bobbles.filter(q => q.team === team).sort((p, q) => Math.hypot(p.x - b.x, p.y - b.y) - Math.hypot(q.x - b.x, q.y - b.y));
  const danger = b.x * own;
  if ((k === 'moveball' || k === 'swap') && danger < 55) return null;
  if (k === 'moveplayer') { const q = whoToMove(m, team, us); return m.use(team, { i: q.i, team: q.team }) ? k : null; }
  // Plays the same few turns with and without a power-up in play, and says how much better it makes things on average.
  const lines = [guess(m, team, 2), guess(m, team, 4)], replies = [guess(m, 1 - team, 1), guess(m, 1 - team, 2)];
  const worth = q => { let sum = 0; for (const a of lines) for (const r of replies) sum += rate(q, team, a, r, S); return sum / 4; };
  if (POWERS[k].use === 'bobble') {
    // Give it to whichever car gains the most from it, leaning towards the one nearest the ball.
    const pool = POWERS[k].any ? [...m.bobbles].sort((p, q) => Math.hypot(p.x - b.x, p.y - b.y) - Math.hypot(q.x - b.x, q.y - b.y)) : us;
    let pick = pool[0], most = -1e9;
    pool.forEach((q, n) => { const probe = m.clone(); if (!probe.use(team, { i: q.i, team: q.team })) return; const sc = worth(probe) - n * 8; if (sc > most) { most = sc; pick = q; } });
    return m.use(team, { i: pick.i, team: pick.team }) ? k : null;
  }
  // Small Goals protects a lead in trouble; Through Ball is only worth it for whoever reaches the ball first.
  if (k === 'small' || k === 'through') { const probe = m.clone(); probe.use(team); if (worth(probe) < worth(m) && !(k === 'small' && danger > 90)) return null; }
  if (POWERS[k].use === 'now') return m.use(team) ? k : null;

  // Simulate candidate placements for field pieces and keep the best tactical spot.
  const guard = ['goo', 'block', 'cones', 'bump', 'camera', 'roundabout'].includes(k), gx = (guard ? own : -own) * AX;
  const oppGuess = guess(m, 1 - team, 1), myShot = guess(m, team, 2);
  let best = null, bestScore = -1e9;
  for (let n = 0; n < 16; n++) {
    const f = .2 + Math.random() * .48, x = b.x + (gx - b.x) * f, y = b.y * (1 - f) + R(n * 4);
    const a = Math.atan2(-y, gx - x);
    if (!m.canPlace(k, x, y, a)) continue;
    const probe = m.clone();
    if (!probe.use(team, { x, y, a })) continue;
    const sc = rate(probe, team, myShot, oppGuess, S);
    if (sc > bestScore) { bestScore = sc; best = { x, y, a }; }
  }
  return best && m.use(team, best) ? k : null;
}
