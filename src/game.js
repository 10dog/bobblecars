// Screens, lobby, online sync, aiming, power-up controls, replays, and the main simulation/render loop.
import { TUNE, AX, AY, GOAL_W, GOAL_H, BOX_Y, STEP, MODES, FORMATIONS, POWERS, PIECE, launchOf, clamp, Match } from './rules.js';
import { BOTS, thinkAsync, botUse, pickFormation } from './bot.js';
import { TAU, rnd, Noise, CHANNELS } from './bots.js';
import { Stage, BALLS, LIGHTS, VENUES } from './stage.js';
import { CLUBS, LEAGUE_CLUBS, resolveKits, kitsClash, carThumb, makeIdlePreview, damageCar } from './cars.js';
import { CREST, clubBadge } from './badges.js';
import { Net } from './net.js';
import { teardownFor, decideNetEvent, dealFormations } from './phase.js';
import { encodeGif } from './gif.js';
import { BUILD } from './version.js';
import { DIVISIONS, ELO_MEAN, defaultCareer, defaultElo, loadCareer, saveCareer, loadSeason, saveSeason, newSeason, sortedTable, sortedOtherTable, playerRank, nextFixture, recordSeasonMatch, clubDivision, clubHasCrown, hatForClub, repairPyramid } from './season.js';
import { CHALLENGES, buildChallenge, nextChallengeTurn, rivalPlan, track, judge, loadChallenges, markChallenge } from './challenges.js';
import { Tutorial, lineUp, LEVEL as BARRY_LEVEL } from './tutorial.js';
import { SaveWatch } from './saves.js';
import { tidyPlan, turnPlans, openTurn, readLog, listMatches, keepMatch } from './replays.js';
import { initProfile, recordEvent, recordMatch, syncProgress, profileModal, takeSigninResult, titleAccountHtml, startGoogleSignIn, isAdminAccount } from './profile.js';
import { DBG, debugReset, debugHit, debugTrail, debugDraw, drawHitboxes, forecastDraw, tunePanel, tuned, viewerTick, viewerKey, viewerShut, $tip } from './debug.js';

const $ = q => document.querySelector(q), canvas = $('#view'), calm = matchMedia('(prefers-reduced-motion:reduce)').matches, stage = new Stage(canvas), snd = new Noise();
const SIDES = CLUBS, CLUB_KEYS = Object.keys(SIDES), REVEAL = .8, PUBLIC_BOTS = ['easy', 'normal', 'hard', 'boss'];
const SKULL_SVG = '<svg class="skull" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2C7.03 2 3 5.8 3 10.5c0 2.75 1.4 5.18 3.55 6.72V20a1 1 0 0 0 1 1h1.45v-2.2h1.6V21h2.8v-2.2H15V21h1.45a1 1 0 0 0 1-1v-2.78C19.6 15.68 21 13.25 21 10.5 21 5.8 16.97 2 12 2zm-3.4 10.6a2.1 2.1 0 1 1 0-4.2 2.1 2.1 0 0 1 0 4.2zm3.4 3.2-1.3-2.1h2.6L12 15.8zm3.4-3.2a2.1 2.1 0 1 1 0-4.2 2.1 2.1 0 0 1 0 4.2z"/></svg>';
const botBtn = (attr, k, active) => k === 'boss'
  ? `<button class="skullbtn" data-${attr}="boss" aria-pressed="${active}" aria-label="Boss CPU" data-tip="Boss CPU|Deepest search, zero aim error, checks your best replies.">${SKULL_SVG}</button>`
  : `<button data-${attr}="${k}" aria-pressed="${active}">${BOTS[k].name}</button>`;
const set = {
  mode: 'qualifier', foe: 'normal', side: 'van', oppSide: 'bus', seat: 0, name: 'Player',
  turned: null, aim: 'drag', arrow: 'arrow', ball: 'classic', light: 'night', venue: 'stadium', soloClock: 'off', carBtn: null, btnPos: null,
  slowmo: 'on', muted: false, vol: .75, ch: { sfx: 1, engine: 1, crowd: 1, ui: 1 }, offItems: [],
  lastForms: [{ Attack: 'forward', Defence: 'zone' }, { Attack: 'forward', Defence: 'zone' }],
};
try { Object.assign(set, JSON.parse(localStorage.headknock || '{}')); } catch {}
if (!MODES[set.mode] || MODES[set.mode].hidden) set.mode = 'qualifier';
if (!BOTS[set.foe] && set.foe !== 'friend') set.foe = 'normal';
if (!SIDES[set.side]) set.side = 'van';
if (!SIDES[set.oppSide] || set.oppSide === set.side) set.oppSide = CLUB_KEYS.find(k => k !== set.side);
if (set.seat !== 0 && set.seat !== 1) set.seat = 0;
if (set.aim !== 'click') set.aim = 'drag';
set.ball = 'classic';
if (!LIGHTS[set.light]) set.light = 'night';
if (!['low', 'med', 'high'].includes(set.gfx)) set.gfx = 'high';
if (!VENUES[set.venue]) set.venue = 'stadium';
if (set.soloClock !== 'on') set.soloClock = 'off';
if (set.slowmo !== 'off') set.slowmo = 'on';
if (set.carBtn !== null && !['left', 'right', 'off'].includes(set.carBtn)) set.carBtn = null;
if (set.btnPos !== null && !['side', 'bottom'].includes(set.btnPos)) set.btnPos = null;
if (typeof set.vol !== 'number' || !Number.isFinite(set.vol)) set.vol = .75;
if (!set.ch || typeof set.ch !== 'object') set.ch = {};
for (const k of CHANNELS) if (typeof set.ch[k] !== 'number' || !Number.isFinite(set.ch[k])) set.ch[k] = 1;
if (!Array.isArray(set.offItems)) set.offItems = [];
else set.offItems = set.offItems.filter(k => POWERS[k]);
if (!Array.isArray(set.lastForms) || set.lastForms.length !== 2) set.lastForms = [{ Attack: 'forward', Defence: 'zone' }, { Attack: 'forward', Defence: 'zone' }];
stage.setBall(set.ball);
stage.setLight(set.light);
stage.setQuality(set.gfx);
function setVenue(k) { stage.setVenue(k); snd.setVenue(stage.venue); }
setVenue(set.venue);
snd.volume = set.vol;
snd.setMute(!!set.muted);
snd.setChannels(set.ch);
const save = () => { try { localStorage.headknock = JSON.stringify(set); } catch {} }, choose = l => l[Math.floor(Math.random() * l.length)];
const ALL_POWER_KEYS = Object.keys(POWERS);
const activePool = () => set.offItems.length ? ALL_POWER_KEYS.filter(k => !set.offItems.includes(k)) : null;
const itemsLabel = (pool = activePool()) => {
  const n = pool ? pool.length : ALL_POWER_KEYS.length;
  return n === ALL_POWER_KEYS.length ? `All (${n})` : n === 0 ? 'None (0)' : `${n} / ${ALL_POWER_KEYS.length}`;
};

let atk = 0, picking = 0, formSecond = null, turnFirst = 0, names = ['You', 'Normal CPU'];
const formsFor = t => Object.entries(FORMATIONS).filter(([, f]) => f.side === (t === atk ? 'Attack' : 'Defence'));
let m = null, kinds = [set.side, set.oppSide], kitPrefs = [0, 0], kits = resolveKits(kinds[0], kinds[1], kitPrefs), phase = 'menu', who = 0, plans = [[], []], pre = [], left = 0, drag = null, sel = null, undo = null, placing = false, spot = null, wait = 0, then = null, acc = 0, looks = [], bits = [], waves = [], shake = 0, flash = 0, forms = [], wear = [], frameDt = 0, boxAges = {}, clock = 0, pops = {}, asked = 0, pace = 1, tape = [], sfxLog = [], moments = [], goalMark = null, film = null, reel = 0;
let career = loadCareer(), season = loadSeason(), inSeason = false, activeFx = null, matchCarStats = [], foePromise = null;
const playableClubs = () => [...LEAGUE_CLUBS, ...career.bosses];
const foeLevel = () => tutorial ? BARRY_LEVEL : inSeason && activeFx ? activeFx.difficulty : online() ? netBot : (BOTS[set.foe] ? set.foe : 'normal');
const sideHats = () => {
  const h = [null, null];
  if (!career.hat) return h;
  if (online()) { const ms = mySide(); if (ms >= 0) h[ms] = hatForClub(career, kinds[ms]); }
  else if (!friend()) h[offSeat] = hatForClub(career, kinds[offSeat]);
  else h[0] = hatForClub(career, kinds[0]);
  return h;
};
let netNotice = '', oppReady = false, oppFormReady = false, myFormSent = false, myLocked = false, paused = false, overlayOpen = false, modalBack = null, hintFlash = '', hintFlashT = 0, formChoices = null, resyncing = false;
let netSeats = [[], []], netBot = 'normal', myCars = [0, 1, 2, 3], offSeat = set.seat, idleCars = [];
const watch = new SaveWatch(); // spots goal-line saves as the turn plays
let pendingSave = null, lastStrikeT = 0, saveCooldown = 0, gaspCooldown = 0;
let drama = { onTarget: false, eta: 9, side: 0, postSoon: false }, tension = 0;
let matchGoals = [], matchLog = null, turnUses = [], skipVote = { count: 0, total: 0, voted: false };
let seasonPhoto = null, seasonGoalClip = null, paperPage = 0;
// Training: { tool: 'aim' | 'move', line: forecast on, bench: opponents off the pitch or null, base: the setup to go back to }.
let training = null;
// Set Pieces: { ch, turn, tracker, first: the arrows used on turn 1, fails }.
let challenge = null, setPieces = loadChallenges();
// The guided match against Barry (src/tutorial.js), or null.
let tutorial = null;
// For the player's record: this match's id, the power-ups our side has used, whether it has been written down yet, and what that unlocked.
let matchId = '', itemUses = {}, banked = false, unlocks = [];
const blankSideStats = () => ({ shots: 0, onTarget: 0, xg: 0, xgot: 0, assists: 0, longAssists: 0, crossAssists: 0, blocks: 0, clearances: 0, saves: 0, posts: 0, bars: 0, bumpers: 0, items: {} });
const blankStats = () => [blankSideStats(), blankSideStats()];
const cloneStats = s => [0, 1].map(t => ({ ...blankSideStats(), ...(Array.isArray(s) ? s[t] : null), items: { ...(Array.isArray(s) ? s[t]?.items : null) } }));
let matchStats = blankStats(), touchChain = [], turnXg = [0, 0], turnXgot = [0, 0], turnCleared = [false, false], turnBlocked = new Set();
// Online: players whose seat is being held, when we locked in, whether we have asked to unready, and a computer plan wanted for a turn we have not reached.
let away = new Map(), awayLeft = 0, lockedAt = 0, unlocking = false, botAsk = null, keepNotice = false;
// beat: the instant power-up show that is running. fires, blasts, trails: NOS flames, Honk rings, where each car last left a mark. settling: a goal playing out before its replay.
let beat = null, zapAt = -9, fires = [], blasts = [], trails = [], settling = null, latePowers = [];
let lastTap = { t: 0, x: 0, y: 0 }, gifBusy = false;

const net = new Net(onNet);
const online = () => net.online;
const mySide = () => online() ? net.side : (friend() ? who : offSeat);
const botSide = () => {
  if (online()) return netSeats[0].length === 0 ? 0 : netSeats[1].length === 0 ? 1 : -1;
  return friend() || training || challenge ? -1 : 1 - offSeat;
};
const isCoop = () => online() && (netSeats[mySide()]?.length || 0) > 1;
const isMine = b => online() && b.team === mySide() && myCars.includes(b.i);
const canControl = b => b && b.team === who && (online() ? myCars.includes(b.i) : true);
const friend = () => !online() && !training && !challenge && !tutorial && set.foe === 'friend';
const clockActive = () => tutorial ? tutorial.clock : !training && !challenge && (online() || friend() || set.soloClock === 'on');
const T = t => ({ ...SIDES[kinds[t]], ...kits[t] }), later = (s, f) => { wait = s; then = f; };
function setPhase(next, opts = {}) {
  const prev = phase;
  const td = teardownFor(prev, next, { scored: opts.scored ?? (m?.scored !== null && m?.scored !== undefined) });
  if (td.timers) { then = null; wait = 0; }
  if (td.settling) settling = null;
  if (td.goalMark) goalMark = null;
  if (td.restoreBallTurn && film?.clip?.save && film.ballTurn) stage.turn.copy(film.ballTurn);
  if (td.film) {
    if (film && $('#shout').className === 'replay') $('#shout').replaceChildren();
    film = null;
    $('#letterbox').hidden = true;
    stage.setZoom(1);
  }
  placing = false;
  spot = null;
  if (td.clearAim) { drag = undo = null; sel = null; }
  if (td.clearPre) pre = [];
  phase = next;
}
function syncNetBanner() {
  const el = $('#net-status');
  if (!el) return;
  let text = '';
  if (online() && net.reconnecting) text = 'Connection lost — getting you back in…';
  else if (online() && away.size) text = `${[...away.values()].map(p => p.name).join(' & ')} lost connection — holding their place for ${awayLeft = holdLeft()}s`;
  el.textContent = text;
  el.hidden = !text;
}
const isTouch = () => matchMedia('(pointer: coarse)').matches;
const carBtnMode = () => set.carBtn ?? (isTouch() ? 'left' : 'off');
const btnPosMode = () => set.btnPos ?? (isPhoneSize() ? 'side' : 'bottom');
const isPhoneSize = () => Math.min(document.documentElement.clientWidth, document.documentElement.clientHeight) <= 560;
const portraitLock = () => isTouch() && document.documentElement.clientHeight > document.documentElement.clientWidth * 1.05;
const turned = () => false;
function tryLockLandscape() {
  if (!isTouch()) return;
  try { screen.orientation?.lock?.('landscape')?.catch?.(() => {}); } catch {}
}
async function lockLandscape() {
  if (!isTouch()) return;
  try {
    await screen.orientation?.lock?.('landscape');
    return;
  } catch {}
  try {
    const el = document.documentElement;
    if (!document.fullscreenElement && el.requestFullscreen) {
      await el.requestFullscreen({ navigationUI: 'hide' }).catch(() => el.requestFullscreen());
    }
    await screen.orientation?.lock?.('landscape');
  } catch {}
}
tryLockLandscape();
const aimedCount = () => { const list = phase === 'plan' ? plans[who] : pre, cars = online() ? myCars : [0, 1, 2, 3]; let n = 0; for (const i of cars) if (list[i] && Math.hypot(...list[i]) > .04) n++; return n; };

const ICON = {
  sound: '....#..../...##..#./####.#..#/####..#.#/####..#.#/####..#.#/####.#..#/...##..#./....#....',
  mute: '....#..../...##..../####.#.#./####..#../####.#.#./####...../####...../...##..../....#....',
  gear: '...###.../.#.###.#./.#######./###...###/###...###/###...###/.#######./.#.###.#./...###...',
  menu: '#########/#########/........./#########/#########/........./#########/#########/.........',
  next: '..##...../..###..../..####.../.######../#########/..####.../..###..../..##...../.........',
  mystery: '..#####../.##...##./......##./....###../....##.../........./....##.../....##.../.........',
  beach: '..#####../.#.#.#.#./#..#.#..#/#..#.#..#/#########/#..#.#..#/#..#.#..#/.#.#.#.#./..#####..',
  moveball: '....#..../...###.../....#..../.#..#..#./#########/.#..#..#./....#..../...###.../....#....',
  swap: '..#....../.#######./#########/.#######./..#...#../.#######./#########/.#######./......#..',
  bumpers: '##.....##/###...###/.#.....#./...###.../...###.../...###.../.#.....#./###...###/##.....##',
  boost: '#...#..../.#...#.../..#...#../...#...#./....#...#/...#...#./..#...#../.#...#.../#...#....',
  goo: '....#..../...###.../...###.../..#####../.#######./.#.#####./.#..####./..#####../...###...',
  ramp: '........#/.......##/......###/.....####/....#####/...######/..#######/.########/#########',
  block: '#########/#..#....#/#########/#....#..#/#########/#....#..#/#########/#..#....#/#########',
  bighead: '.#######./#########/##..#..##/##..#..##/#########/#########/.#######./...###.../..#####..',
  ghost: '..#####../.#######./##..#..##/##..#..##/#########/#########/#########/#########/#.##.##.#',
  oil: '....#..../...###.../..#####../.#######./.##.####./.#.#####./..#####../........./.#######.',
  late: '..#####../..#...#../..#.#.#../..#...#../..#.#.#../..#...#../..#####../....#..../....#....',
  nos: '.....##../....##.../...##..../..######./.....##../....##.../...##..../..##...../..#......',
  camera: '.#######./.#..#..#./.#..#..#./.#######./...###.../....#..../....#..../....#..../..#####..',
  handbrake: '......##./.....###./....###../...###.../..###..../.###...../###....../#########/#########',
  small: '#.......#/#.......#/#.#####.#/#.#...#.#/#.#...#.#/#.#...#.#/#.#...#.#/#.#...#.#/#.#...#.#',
  honk: '...#...#./..##.#..#/####..#.#/####..#.#/####..#.#/####..#.#/..##.#..#/...#...#./.........',
  through: '.#.#.#.#./#.#.#.#.#/.#.###.#./#.#####.#/.#######./#.#####.#/.#.###.#./#.#.#.#.#/.#.#.#.#.',
  cones: '....#..../....#..../...###.../...###.../........./..#####../..#####../........./#########',
  magnet: '.###.###./.###.###./........./.###.###./.###.###./.###.###./.#######./..#####../...###...',
  bump: '........./........./........./...###.../..#####../.#.#.#.#./##.#.#.##/#########/.........',
  roundabout: '..####.#./.#...###./#....###./#......../#...#...#/........#/.###....#/.###...#./.#.####..',
  moveplayer: '...###.../...###.../....#..../..#####../.#.###.#./....#..../...#.#.../..#...#../.##...##.',
};
const icon = k => `<svg viewBox="0 0 9 9" shape-rendering="crispEdges" aria-hidden="true"><path fill="currentColor" d="${(ICON[k] || ICON.mystery).split('/').map((r, y) => [...r.slice(0, 9)].map((c, x) => c === '#' ? `M${x} ${y}h1v1h-1z` : '').join('')).join('')}"/></svg>`;
function face(c, k, col = SIDES[k]?.c, dark = SIDES[k]?.d) { if (!c || !SIDES[k]) return; const t = carThumb(k, col, dark); c.width = t.width; c.height = t.height; c.getContext('2d').drawImage(t, 0, 0); }

// Cosmetic wear: heavy knocks add up over a match and only change how a car looks.
const carNo = b => b.team * 4 + b.i;
function scuff(b, hit) { if (b.ball || hit < 240) return; const i = carNo(b); wear[i] = Math.min(1, (wear[i] || 0) + (hit - 160) / 2600); damageCar(stage.cars[i], wear[i]); }
function crunch(b, x, y, hit) { const i = m.bobbles.indexOf(b); if (i < 0) return; stage.dent(carNo(b), b, looks[i].yaw, x, y, hit); if (hit > 300) puff(x, y, 9, [T(b.team).c, T(b.team).d, '#b4cbd6'], Math.min(7, hit / 110), 150, 2); scuff(b, hit); }
const hang = to => { if (!calm) pace = Math.min(pace, to); };

function puff(x, y, z, c, n, up = 120, s = 3) { if (calm) n /= 3; for (let i = 0; i < n; i++) bits.push({ x, y, z, vx: rnd(-130, 130), vy: rnd(-130, 130), vz: rnd(30, up), c: Array.isArray(c) ? choose(c) : c, t: rnd(.3, .8), s: rnd(s * .7, s * 1.3) }); }
function wave(x, y, w) { waves.unshift([x, y, 0, w]); waves.length = Math.min(6, waves.length); }
const look = b => looks[m.all.indexOf(b)], twirl = (b, v, p = .3) => { const l = look(b); if (l && !b.ball) { l.w += clamp(v, -16, 16); l.lean = Math.min(.45, l.lean + .06 + p * .28); } }, SPARK = ['#ebede9', '#e8c170', '#de9e41'];

function logSfx(fn, ...args) { if (phase === 'play' || (phase === 'rest' && m?.scored !== null)) sfxLog.push({ t: reel, fn, args }); }
function tagMoment(kind, weight = 1) {
  if (phase === 'play' || (phase === 'rest' && m?.scored !== null)) {
    moments.push({ t: reel, kind, weight });
    while (moments.length && moments[0].t < reel - 15) moments.shift();
  }
}

// Deterministic short lookahead: shared tension driver for live dramatic slow-mo, crowd hype, and replay moments.
function predictDrama() {
  drama = { onTarget: false, eta: 9, side: 0, postSoon: false };
  if (!m || m.scored !== null) return;
  const spd = Math.hypot(m.ball.vx, m.ball.vy);
  if (spd < 90 && Math.abs(m.ball.x) < AX - 140) return;
  const sim = m.clone();
  let hitPost = false;
  sim.say = (k, d) => { if (k === 'post' && d.b?.ball) hitPost = true; };
  for (let i = 1; i <= 78; i++) {
    const done = sim.step();
    if (sim.scored !== null) {
      drama = { onTarget: true, eta: i * STEP, side: sim.scored, postSoon: hitPost };
      return;
    }
    if (done) break;
  }
  if (hitPost) drama = { onTarget: false, eta: .45, side: 0, postSoon: true };
}

// A shot that was going in has just been kept out. The crowd (and the stats, if a car did it) hear about it in a moment if it holds.
function noteSave(s) {
  s.at = reel; if (saveCooldown > 0) return;
  pendingSave = { t: .34, close: s.close, team: s.team, i: s.i }; saveCooldown = 1.6;
}

const CAR_TONE = { bus: .78, tractor: .8, van: .86, tow: .86, fourby: .88, icecream: .88, limo: .92, pickup: .94, camper: .96, cab: 1.0, muscle: 1.02, tr6: 1.04, fiesta: 1.08, rally: 1.12, gt: 1.14, caterham: 1.16, mini: 1.18, abarth: 1.2 };
const hitTone = (a, b) => ((CAR_TONE[kinds[a.team]] || 1) + (CAR_TONE[kinds[b.team]] || 1)) * .5;

// Lightweight deterministic shot quality for a strike by `team`:
// - xg: positional chance quality for any strike broadly aimed toward the opponent goal (wider cone, no speed penalty).
// - xgot: post-shot / on-target expected goals (inside the posts, weighted by shot pace and alignment).
function shotMetrics(team) {
  if (!m) return null;
  const b = m.ball, opp = -m.home[team];
  if (b.vx * opp <= 60) return null;
  const gx = opp * AX, dx = gx - b.x, dy = -b.y, dist = Math.hypot(dx, dy);
  if (dist < 1 || dist > AX * 1.95) return null;
  const W = m.goalW, aTop = Math.atan2(W - b.y, gx - b.x), aBot = Math.atan2(-W - b.y, gx - b.x);
  const spread = Math.abs(Math.atan2(Math.sin(aTop - aBot), Math.cos(aTop - aBot)));
  const aim = Math.atan2(b.vy, b.vx), toGoal = Math.atan2(dy, dx), off = Math.abs(Math.atan2(Math.sin(aim - toGoal), Math.cos(aim - toGoal)));
  const shotCone = spread * 1.35 + .32;
  if (off > shotCone) return null;
  const angleK = clamp(spread / 1.15, .08, 1), distK = clamp(1 - dist / (AX * 1.8), .1, 1);
  let defs = 0;
  for (const d of m.bobbles) {
    if (d.team === team) continue;
    const t = ((d.x - b.x) * dx + (d.y - b.y) * dy) / (dist * dist);
    if (t > .05 && t < 1) {
      const px = b.x + dx * t, py = b.y + dy * t;
      if (Math.hypot(d.x - px, d.y - py) < d.r + W * .32 * t + 14) defs++;
    }
  }
  const defK = .66 ** defs;
  const xg = clamp((.05 + .82 * angleK * distK) * defK, .02, .9);
  const onTarget = b.vx * opp > 90 && off <= spread * .55 + .04;
  let xgot = 0;
  if (onTarget) {
    const spd = Math.hypot(b.vx, b.vy), speedK = clamp((spd - 80) / 460, .2, 1);
    const alignK = clamp(1 - off / Math.max(.18, spread * .55 + .04), .28, 1);
    xgot = clamp((.06 + .88 * angleK * distK * speedK * alignK) * defK, .03, .95);
  }
  return { xg, onTarget, xgot };
}

const HEAR = {
  knock: d => {
    if (d.hit < 25) return;
    const p = Math.min(1, d.hit / 420);
    if (d.hit > 220) cheer = Math.max(cheer, Math.min(.65, d.hit / 580));
    if (d.ball) {
      lastStrikeT = reel;
      const t = d.a.team;
      if (m && !training && !challenge && !tutorial) {
        if (touchChain.length && touchChain.at(-1).team !== t) touchChain = [];
        if (touchChain.length && touchChain.at(-1).i === d.a.i) {
          touchChain.at(-1).x = m.ball.x; touchChain.at(-1).y = m.ball.y;
        } else {
          touchChain.push({ team: t, i: d.a.i, x: m.ball.x, y: m.ball.y });
          if (touchChain.length > 2) touchChain.shift();
        }
        const sm = shotMetrics(t);
        if (sm) {
          matchStats[t].shots++;
          turnXg[t] = Math.min(1, turnXg[t] + sm.xg);
          if (sm.onTarget) {
            matchStats[t].onTarget++;
            turnXgot[t] = Math.min(1, turnXgot[t] + sm.xgot);
          }
        }
        const own = m.home[t];
        if (!turnCleared[t] && d.b.x * own > AX / 3 && d.b.vx * (-own) > 140) { turnCleared[t] = true; matchStats[t].clearances++; }
      }
      if (d.hit > 160) tagMoment('strike', p);
      snd.kick(.28 + p * .72); logSfx('kick', .28 + p * .72);
      stage.squeeze(Math.atan2(d.ny, d.nx), d.hit);
      if (d.hit > 420) { wave(d.x, d.y, p * .35); if (set.slowmo === 'on') hang(.32); }
      stage.dent(carNo(d.a), d.a, look(d.a).yaw, d.x, d.y, d.hit * .35);
      if (d.hit > 90) { look(d.a).arm = 1; look(d.a).lean = Math.min(.45, look(d.a).lean + p * .12); }
      predictDrama();
    } else {
      if (m && d.hit >= 140 && d.a.team !== d.b.team && !training && !challenge && !tutorial) {
        const na = carNo(d.a), nb = carNo(d.b), pair = Math.min(na, nb) * 10 + Math.max(na, nb);
        if (!turnBlocked.has(pair)) {
          const sa = Math.hypot(d.a.vx, d.a.vy), sb = Math.hypot(d.b.vx, d.b.vy);
          if (sa > sb * 1.15 && sb > 30) { turnBlocked.add(pair); matchStats[d.a.team].blocks++; }
          else if (sb > sa * 1.15 && sa > 30) { turnBlocked.add(pair); matchStats[d.b.team].blocks++; }
          else if (sa > 50 && sb > 50) { turnBlocked.add(pair); matchStats[d.a.team].blocks++; matchStats[d.b.team].blocks++; }
        }
      }
      const tone = hitTone(d.a, d.b);
      snd.clang(.18 + p * .75, tone); logSfx('clang', .18 + p * .75, tone);
      puff(d.x, d.y, 12, SPARK, 3 + p * 12);
      twirl(d.a, rnd(-9, 9) * p, p); twirl(d.b, rnd(-14, 14) * p, p);
      if (d.hit > 260) wave(d.x, d.y, p * .7);
      if (d.hit > 340) { snd.crowd(.42); logSfx('crowd', .35); }
      if (d.hit > 480 && set.slowmo === 'on') hang(.14);
      crunch(d.a, d.x, d.y, d.hit); crunch(d.b, d.x, d.y, d.hit);
    }
    shake = Math.max(shake, p * 4.5);
  },
  post: d => {
    if (d.hit < 40) return;
    const p = Math.min(1, d.hit / 320);
    const crossbar = d.b.ball && Math.abs(d.y) < m.goalW - 8 && (d.b.z + d.b.r * 1.6) >= GOAL_H - 2;
    const kind = d.b.ball ? (crossbar ? 'crossbar' : 'post') : 'car';
    const lt = m?.lastTouch?.team;
    if (d.b.ball && m && (lt === 0 || lt === 1) && Math.sign(d.x) === -m.home[lt] && !training && !challenge && !tutorial) {
      matchStats[lt][crossbar ? 'bars' : 'posts']++;
    }
    snd.post(.32 + p * .65, kind); logSfx('post', .32 + p * .65, kind);
    puff(d.x, d.y, d.b.z + 8, SPARK, d.b.ball ? 10 + p * 10 : 5 + p * 5);
    if (d.b.ball) wave(d.x, d.y, .55);
    shake = Math.max(shake, d.b.ball ? 3 + p * 4 : 1.5 + p * 2);
    if (d.b.ball) {
      stage.squeeze(Math.atan2(d.y - d.b.y, d.x - d.b.x), d.hit);
      tagMoment('post', 1);
      if (set.slowmo === 'on') hang(.42);
      cheer = Math.max(cheer, .88);
      if (gaspCooldown <= 0) { snd.gasp(.82); logSfx('gasp', .8); gaspCooldown = 1.2; }
      predictDrama();
    } else crunch(d.b, d.x, d.y, d.hit * .8);
  },
  wall: d => {
    if (d.hit > 60) {
      const hum = d.b.ball ? 'bounce' : 'thud'; snd[hum](Math.min(.5, d.hit / 700)); logSfx(hum, Math.min(.45, d.hit / 700));
      twirl(d.b, rnd(-5, 5), Math.min(1, d.hit / 600));
      crunch(d.b, d.x, d.y, d.hit * .7);
      if (d.b.ball) {
        stage.squeeze(Math.atan2(d.y - d.b.y, d.x - d.b.x), d.hit * .8);
        if (Math.abs(d.x) > AX - 10 && Math.abs(d.y) > m.goalW && Math.abs(d.y) < m.goalW + 48 && d.hit > 140 && gaspCooldown <= 0) {
          snd.gasp(.55); cheer = Math.max(cheer, .62); gaspCooldown = 1.3;
        }
      }
    }
  },
  bumper: d => {
    pops[d.corner] = clock;
    snd.bumper(.85); logSfx('bumper', .8);
    puff(d.x, d.y, 10, SPARK, 10); wave(d.x, d.y, .6);
    if (m && !training && !challenge && !tutorial) {
      const bt = d.b.ball ? m.lastTouch?.team : d.b.team;
      if (bt === 0 || bt === 1) matchStats[bt].bumpers++;
    }
    if (d.b.ball) { stage.squeeze(Math.atan2(d.y - d.b.y, d.x - d.b.x), d.hit); predictDrama(); }
    else stage.dent(carNo(d.b), d.b, look(d.b).yaw, d.x, d.y, d.hit * .5);
    twirl(d.b, rnd(-14, 14), .8);
  },
  boost: b => { snd.boost(); logSfx('boost'); puff(b.x, b.y, 4, '#e8c170', 12); },
  goo: b => { snd.goo(); logSfx('goo'); puff(b.x, b.y, 4, ['#a8ca58', '#468232'], 10); },
  ramp: () => { snd.ramp(); logSfx('ramp'); },
  oil: b => { snd.splat(); logSfx('splat'); puff(b.x, b.y, 3, ['#0b0c12', '#2a2440', '#1c3a40'], 12, 90, 2.4); if (!b.ball) twirl(b, rnd(-5, 5), .4); },
  late: b => { snd.rev(.9, kinds[b.team], b.team ? .3 : -.3); logSfx('rev', .8, kinds[b.team], b.team ? .3 : -.3); kickDust(b); if (b.nos) { snd.nos(); logSfx('nos'); } },
  camera: ({ b }) => { snd.shutter(); logSfx('shutter'); snd.skid(.8); logSfx('skid', .8); if (!calm) flash = Math.max(flash, .16); puff(b.x, b.y, 2, ['#d8d6cc', '#8c8a80'], 10, 70, 3); },
  handbrake: b => { snd.skid(.7); logSfx('skid', .7); puff(b.x, b.y, 2, ['#d8d6cc', '#8c8a80'], 12, 70, 3); },
  honk: b => { snd.horn(kinds[b.team]); logSfx('horn', kinds[b.team]); blasts = [...blasts, [b.x, b.y, 0]]; shake = Math.max(shake, 4); },
  cone: d => { snd.cone(!!d.off); logSfx('cone', !!d.off); if (d.b.ball) stage.squeeze(Math.atan2(d.y - d.b.y, d.x - d.b.x), d.hit); if (d.hit > 60 && d.b.ball) predictDrama(); },
  bump: b => { snd.jolt(); logSfx('jolt'); const l = look(b); if (l) l.bounce = 1; },
  roundabout: () => { snd.skid(.35); logSfx('skid', .35); },
  barrier: d => { zapAt = clock; snd.fizz(); logSfx('fizz'); puff(d.x, d.y, d.b.z + 10, ['#ff2a2a', '#ff8a6a', '#ffffff'], 16); stage.squeeze(Math.atan2(d.y - d.b.y, d.x - d.b.x), d.hit); shake = Math.max(shake, 3); predictDrama(); },
  land: b => { snd.thud(.4); logSfx('thud', .35); puff(b.x, b.y, 0, '#7a6a3c', 7, 60); },
  box: d => {
    snd.ui('box');
    puff(d.x, d.y, 14, ['#e8c170', '#de9e41', '#ebede9'], 22); wave(d.x, d.y, .7);
    const showName = !friend() && d.b.team === mySide();
    shout(showName ? POWERS[d.kind].name : 'Power-up', d.b.team, true);
  },
};

function shout(t, team, small) {
  const s = document.createElement('span'), o = $('#shout');
  s.textContent = t; o.className = small ? 'small' : '';
  o.style.setProperty('--c', team === undefined ? '#b53630' : T(team).c);
  s.onanimationend = () => { if (s.parentNode === o) o.replaceChildren(); };
  o.replaceChildren(s);
}
// Big banner naming the power-up that has just gone off, and what it does.
function callout(k, team) {
  const s = document.createElement('span'), o = $('#shout'), p = POWERS[k];
  s.innerHTML = `${icon(k)}<b>${p.name}</b><small>${p.text}</small>`; o.className = 'small call'; o.style.setProperty('--c', T(team).c);
  s.onanimationend = () => { if (s.parentNode === o) o.replaceChildren(); };
  o.replaceChildren(s);
}
// Every power-up played by anyone comes through here: instant ones get their show, sound and banner.
function announce(k, team) {
  const now = POWERS[k].use === 'now';
  if (now) { beat = { k, at: clock }; snd.trigger(k); if (!calm && k !== 'beach' && k !== 'through') shake = Math.max(shake, k === 'swap' ? 6 : 4); } else snd.ui('power');
  if (now || team !== mySide()) callout(k, team);
}
function flashHint(text, sec = 3.2) { hintFlash = text; hintFlashT = sec; hud(); }

function goalBoard(t) {
  const o = $('#shout'), n = i => i === t ? `<b class="flip"><s aria-hidden="true">${m.score[i] - 1}</s><u>${m.score[i]}</u></b>` : `<b>${m.score[i]}</b>`;
  o.className = 'goal'; o.style.setProperty('--c', T(t).c);
  o.innerHTML = `<div><strong>GOAL</strong><em>${T(t).club}</em><p>${n(0)}<i>to</i>${n(1)}</p></div>`;
}

function label(t) {
  if (online()) return names[t] || `Player ${t + 1}`;
  if (friend()) return `Player ${t + 1}`;
  if (tutorial) return names[t];
  return t === offSeat ? 'You' : `${BOTS[set.foe].name} CPU`;
}

function setupBoard() {
  $('#board').style.cssText = `--a:${T(0).c};--b:${T(1).c}`;
  [0, 1].forEach(t => {
    const club = SIDES[kinds[t]] || SIDES.van;
    $('#b' + t).innerHTML = clubBadge(kinds[t], club.c, club.d, true);
    $('#c' + t).textContent = T(t).code;
  });
  $('#shout').replaceChildren();
}

function initLog() {
  matchGoals = [];
  turnUses = [];
  matchLog = { v: 1, mode: m.mode, seed: m.seed, clubs: [...kinds], ...(stage.venue !== 'stadium' ? { venue: stage.venue } : {}), ...(m.pool ? { pool: [...m.pool] } : {}), kicks: [] };
  matchId = online() ? `${net.room.code}-${m.seed}-${net.id}` : newId(); itemUses = {}; matchStats = blankStats(); touchChain = []; banked = false; unlocks = [];
}
const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
// Every power-up played by either side is noted here.
function noteUse(t, k, at) {
  turnUses.push({ t, k, at });
  if (t === 0 || t === 1) matchStats[t].items[k] = (matchStats[t].items[k] || 0) + 1;
  if (t === mySide()) itemUses[k] = (itemUses[k] || 0) + 1;
}
function logTurn(sides) {
  if (!matchLog?.kicks.length) return;
  const round = n => Math.round(n * 1000) / 1000;
  const cleanPlans = sides.map(side => [0, 1, 2, 3].map(i => side[i] ? [round(side[i][0]), round(side[i][1])] : null));
  matchLog.kicks.at(-1).turns.push({ u: turnUses.length ? turnUses : undefined, o: tutorial?.forced || undefined, p: cleanPlans });
}
function creditGoal(goal) {
  const myS = online() ? mySide() : offSeat;
  if (goal === myS && m.lastTouch?.team === goal && matchCarStats[m.lastTouch.i]) {
    matchCarStats[m.lastTouch.i].goals++;
  }
  if (!training && !challenge && !tutorial && m.lastTouch?.team === goal && touchChain.length >= 2) {
    const prev = touchChain.at(-2), last = touchChain.at(-1);
    if (prev.team === goal && last.team === goal && prev.i !== last.i) {
      matchStats[goal].assists++;
      if (Math.hypot(last.x - prev.x, last.y - prev.y) >= AX) matchStats[goal].longAssists++;
      const opp = -m.home[goal];
      if (prev.x * opp > 0 && Math.abs(prev.y) > AY * .52 && Math.abs(last.y) < m.goalW * 1.35) matchStats[goal].crossAssists++;
    }
  }
  touchChain = [];
}

function start() {
  save();
  inSeason = false; activeFx = null; training = challenge = tutorial = null;
  setVenue(set.venue);
  set.seat = offSeat;
  myCars = [0, 1, 2, 3];
  kinds = offSeat === 0 ? [set.side, set.oppSide] : [set.oppSide, set.side];
  names = [label(0), label(1)];
  atk = Math.random() < .5 ? 0 : 1;
  m = new Match(set.mode, Math.random() * 2 ** 32, activePool());
  matchCarStats = Array.from({ length: 4 }, () => ({ goals: 0, saves: 0 }));
  setPhase('menu', { scored: true }); paused = false; overlayOpen = false; formChoices = null; boxAges = {};
  initLog();
  listen(); repair(); m.kickoff('zone', 'zone'); fresh(); setupBoard();
  snd.setAmbient(true);
  if (friend()) { formSecond = 1 - atk; pickForms(atk); }
  else { formSecond = null; pickForms(offSeat); }
}

function pushProgress() {
  syncProgress({ career, season, cosmetics: { crown: !!career?.crown, hat: career?.hat || null } });
}
function saveLiveSeason() {
  if (!inSeason || !season || !activeFx || !m || m.winner !== null) return;
  season.live = {
    id: matchId, atk, log: matchLog,
    stats: cloneStats(matchStats),
    carStats: matchCarStats.map(c => ({ ...c })),
    itemUses: { ...itemUses },
  };
  saveSeason(season);
  pushProgress();
}
function clearLiveSeason() {
  if (season?.live) { delete season.live; saveSeason(season); pushProgress(); }
}

function startSeasonMatch() {
  if (!season) return seasonSetup();
  if (season.live) return resumeSeasonMatch();
  const fx = nextFixture(season);
  if (!fx) return seasonHub();
  inSeason = true; activeFx = fx; training = challenge = null;
  seasonPhoto = null; seasonGoalClip = null; paperPage = 0;
  setVenue(fx.venue || (fx.isCup ? 'stadium' : 'park'));
  offSeat = fx.playerSide;
  kitPrefs = [0, 0];
  myCars = [0, 1, 2, 3];
  kinds = [fx.home, fx.away];
  names = [fx.playerSide === 0 ? 'You' : `${BOTS[fx.difficulty].name} CPU`, fx.playerSide === 1 ? 'You' : `${BOTS[fx.difficulty].name} CPU`];
  atk = Math.random() < .5 ? 0 : 1;
  m = new Match('qualifier', Math.random() * 2 ** 32, activePool());
  matchCarStats = Array.from({ length: 4 }, () => ({ goals: 0, saves: 0 }));
  setPhase('menu', { scored: true }); paused = false; overlayOpen = false; formChoices = null; boxAges = {};
  initLog();
  saveLiveSeason();
  listen(); repair(); m.kickoff('zone', 'zone'); fresh(); setupBoard();
  snd.setAmbient(true);
  formSecond = null;
  pickForms(offSeat);
}

function resumeSeasonMatch() {
  const live = season?.live, fx = season && nextFixture(season);
  if (!live?.log || !fx) { clearLiveSeason(); return seasonHub(); }
  inSeason = true; activeFx = fx; training = challenge = tutorial = null;
  seasonPhoto = null; seasonGoalClip = null; paperPage = 0;
  setVenue(fx.venue || (fx.isCup ? 'stadium' : 'park'));
  offSeat = fx.playerSide;
  kitPrefs = [0, 0];
  myCars = [0, 1, 2, 3];
  kinds = [fx.home, fx.away];
  names = [fx.playerSide === 0 ? 'You' : `${BOTS[fx.difficulty].name} CPU`, fx.playerSide === 1 ? 'You' : `${BOTS[fx.difficulty].name} CPU`];
  atk = live.atk ?? 0;
  m = new Match(live.log.mode || 'qualifier', live.log.seed, live.log.pool || null);
  setPhase('menu', { scored: true }); paused = false; overlayOpen = false; formChoices = null; boxAges = {};
  initLog();
  matchId = live.id || matchId;
  matchStats = cloneStats(live.stats);
  matchCarStats = Array.isArray(live.carStats) && live.carStats.length === 4 ? live.carStats.map(c => ({ goals: c.goals || 0, saves: c.saves || 0 })) : Array.from({ length: 4 }, () => ({ goals: 0, saves: 0 }));
  itemUses = { ...(live.itemUses || {}) };
  let end = 'goal';
  try {
    for (const k of live.log.kicks || []) {
      if (!Array.isArray(k?.forms) || k.forms.length !== 2 || !k.forms.every(f => FORMATIONS[f])) throw new Error('bad kick');
      end = 'turn'; m.kickoff(...k.forms); forms = [...k.forms]; matchLog.kicks.push({ forms: [...k.forms], turns: [] });
      for (const t of k.turns || []) {
        const pool = m.pool; if (t.o) m.pool = [...t.o];
        m.startTurn(); m.pool = pool; turnUses = [];
        for (const u of t.u || []) {
          const at = u.at ?? u.a ?? {};
          if (m.use(u.t, at)) turnUses.push({ t: u.t, k: u.k, at });
        }
        const p = turnPlans(t);
        logTurn(p); m.launch(p); while (!m.step());
        if (m.scored !== null) atk = 1 - m.scored;
        end = m.settle();
      }
    }
    const setUp = end === 'goal' || end === 'end' || !(live.log.kicks || []).length;
    if (setUp) m.kickoff('zone', 'zone');
    if (m.bobbles.length !== 8 || !m.all.every(b => Number.isFinite(b.x) && Number.isFinite(b.y))) throw new Error('bad state');
    listen(); repair(); fresh(); setupBoard(); close(); snd.setAmbient(true);
    if (end === 'end') return ended();
    formSecond = null;
    if (setUp) pickForms(offSeat); else newTurn();
  } catch {
    clearLiveSeason();
    inSeason = false; activeFx = null; m = null;
    netNotice = 'Could not restore that saved match — kick off again from Career League.';
    return title();
  }
}

// Everything about an online match that comes from the room's match_start, whether it is just starting or being picked up again.
function dressOnline(msg) {
  inSeason = false; activeFx = null; training = challenge = null; latePowers = []; asked++;
  setPhase('menu', { scored: true });
  away.clear(); botAsk = null; unlocking = false; resyncing = false; setVenue(msg.venue);
  kinds = [...msg.clubs];
  kitPrefs = Array.isArray(msg.kits) ? [msg.kits[0] ? 1 : 0, msg.kits[1] ? 1 : 0] : [0, 0];
  netSeats = msg.seats || [[], []];
  netBot = msg.bot || 'normal';
  names = [0, 1].map(s => netSeats[s].length ? netSeats[s].map(p => p.name).join(' & ') : `${BOTS[netBot].name} CPU`);
  const meEntry = netSeats.flat().find(p => p.id === net.id);
  myCars = meEntry ? meEntry.cars : [0, 1, 2, 3];
  atk = msg.atk;
  m = new Match(msg.mode, msg.seed, Array.isArray(msg.pool) ? msg.pool : null); m.seed0 = msg.seed; // the seed moves on as crates drop
  matchCarStats = Array.from({ length: 4 }, () => ({ goals: 0, saves: 0 }));
  paused = false; overlayOpen = false; boxAges = {};
  initLog();
  oppFormReady = false; myFormSent = false; oppReady = false; myLocked = false; matePlans = {}; sentAim = ''; formChoices = null;
}
function sendBotForm() {
  const bs = botSide(); if (bs < 0 || !net.isHost) return;
  net.send({ type: 'form', side: bs, form: pickFormation(bs === atk ? 'Attack' : 'Defence', kinds[bs], formsFor(bs).map(([k]) => k)), kick: matchLog ? matchLog.kicks.length : 0 });
}
function onlineForms(sent = false) {
  const ms = mySide();
  myFormSent = !!sent;
  if (!sent && ms >= 0 && netSeats[ms][0]?.id === net.id) pickForms(ms);
  else { setPhase('wait_form', { scored: true }); if (!overlayOpen) close(); hud(); }
}
function startOnline(msg) {
  dressOnline(msg);
  listen(); repair(); m.kickoff('zone', 'zone'); fresh(); setupBoard();
  snd.setAmbient(true);
  sendBotForm(); onlineForms();
}
// Back after a refresh or a lost connection: plays the room's log through the rules in one go to get to where the match is now.
function resumeOnline(msg) {
  const sameMatch = m?.seed0 === msg.start.seed;
  const old = sameMatch && m.turn === msg.turn ? plans[mySide()] : null;
  const prevGoals = sameMatch ? matchGoals : [];
  dressOnline(msg.start);
  matchGoals = prevGoals;
  let end = 'goal', begun = false;
  for (const k of msg.kicks) {
    end = 'turn'; m.kickoff(...k.forms); forms = [...k.forms]; matchLog.kicks.push({ forms: [...k.forms], turns: [] });
    for (const t of k.turns) {
      m.startTurn(); turnUses = [];
      for (const p of t.powers) if (m.use(p.side, p.at)) noteUse(p.side, p.kind, p.at);
      if (!t.plans) { begun = true; continue; }
      logTurn(t.plans); m.launch(t.plans); while (!m.step());
      if (m.scored !== null) { creditGoal(m.scored); atk = 1 - m.scored; }
      end = m.settle();
    }
  }
  keepLog();
  const setUp = end === 'goal' || end === 'end'; if (setUp) m.kickoff('zone', 'zone');
  listen(); repair(); fresh(); setupBoard(); close(); snd.setAmbient(true);
  for (const p of net.room.players) if (p.away) away.set(p.id, { name: p.name, until: performance.now() + p.until });
  skipVote = { count: 0, total: netSeats[0].length + netSeats[1].length, voted: true };
  if (end === 'end') return ended();
  if (setUp) { oppFormReady = !!msg.forms[1 - mySide()]; onlineForms(msg.forms[mySide()]); return; }
  for (const p of msg.mates) matePlans[p.id] = p;
  pre = msg.plan?.map(p => p || undefined) || old || [];
  newTurn(begun);
  oppReady = msg.locked.some(id => netSeats[1 - mySide()]?.some(p => p.id === id));
  if (msg.plan) { myLocked = true; setPhase('wait_net'); lockedAt = clock; }
  hud();
}

function repair() { kits = resolveKits(kinds[0], kinds[1], kitPrefs, true); wear = []; stage.cast(kinds, kits, sideHats()); stage.wipe(); snd.setClubs(kinds); }
function listen() { m.say = (k, d) => { if (k === 'knock') debugHit(d, m); HEAR[k]?.(d); watch.say(k, d); challenge?.tracker.say(k, d); }; }
const newLook = b => ({ yaw: b.team ? Math.PI : 0, w: 0, arm: 0, spin: 0, lean: 0, prec: 0, tilt: 0, way: 0, tum: 0, speed: 0, steer: 0, roll: 0, fwd: 1 });
function fresh() {
  bits = []; tape = []; sfxLog = []; moments = []; goalMark = null; film = null; reel = 0; pace = 1; pre = []; pops = {}; pendingSave = null; lastStrikeT = 0; touchChain = [];
  drama = { onTarget: false, eta: 9, side: 0, postSoon: false }; tension = 0;
  beat = null; zapAt = -9; fires = []; blasts = []; trails = []; settling = null;
  stage.setZoom(1); $('#letterbox').hidden = true;
  looks = m.all.map(b => ({ yaw: b.team ? Math.PI : 0, w: 0, arm: 0, spin: 0, lean: 0, prec: 0, tilt: 0, way: 0, tum: 0, speed: 0, steer: 0, roll: 0, fwd: 1 }));
}

function renderFormPicker(t, list) {
  const v = turned(), w = t ? 1 : -1, role = t === atk ? 'Attack' : 'Defence';
  const show = k => {
    forms[t] = k; set.lastForms[t][role] = k; save();
    m.kickoff(...forms); fresh();
    $('#menu').querySelectorAll('[data-k]').forEach(b => b.setAttribute('aria-pressed', b.dataset.k === k));
  };
  const view = v ? t ? '-232 -345 464 435' : '-232 -90 464 435' : t ? '-90 -232 435 464' : '-345 -232 435 464', ball = 26 * (atk ? 1 : -1);
  const sideCls = v ? (t ? 'opp-bottom' : 'opp-top') : (t ? 'opp-left' : 'opp-right');
  const whoTag = online() || friend() ? `${label(t)} · ` : '';
  const roleTag = t === atk ? 'Kickoff · Attack' : 'Defending kickoff';
  menu(`<h2><small>${whoTag}${roleTag}</small>Pick formation</h2><div class="forms">${list.map(([k, f]) => `<button data-k="${k}"><svg viewBox="${view}" shape-rendering="crispEdges" aria-hidden="true"><g transform="${v ? 'rotate(-90)' : ''}"><path d="M0-203V203M-330-203H330V203H-330ZM${330 * w}-136H${235 * w}V136H${330 * w}" stroke="#efe8d5" stroke-opacity=".6" stroke-width="6" fill="none"/><circle r="71" stroke="#efe8d5" stroke-opacity=".6" stroke-width="6" fill="none"/><path d="M${330 * w}-105V105" stroke="${T(t).c}" stroke-width="16"/><circle cx="${ball}" r="17" fill="#ebede9" stroke="#090a14" stroke-width="7"/>${f.at.map(([x, y]) => `<rect x="${(t ? -x : x) - 23}" y="${y - 23}" width="46" height="46" fill="${T(t).c}" stroke="#090a14" stroke-width="9"/>`).join('')}</g></svg><span><b>${f.name}</b><small>${f.note.join('<br>')}</small></span></button>`).join('')}</div><button class="main" id="play">Line up</button>`, `strip ${sideCls}`);
  $('#menu').querySelectorAll('[data-k]').forEach(b => b.onclick = () => { snd.ui('click'); show(b.dataset.k); });
  show(forms[t]);
  $('#play').onclick = () => {
    snd.ui('lock');
    if (online()) {
      myFormSent = true;
      net.send({ type: 'form', form: forms[t], kick: matchLog ? matchLog.kicks.length : 0 });
      setPhase('wait_form', { scored: true });
      close();
      hud();
      return;
    }
    if (friend() && formSecond !== null) {
      const nextSide = formSecond; formSecond = null;
      return pickForms(nextSide);
    }
    kickoffPlay();
  };
}

function pickForms(t) {
  setPhase('form', { scored: true }); picking = t; myLocked = false;
  const role = t === atk ? 'Attack' : 'Defence';
  const seed = matchLog?.seed ?? m?.seed0 ?? m?.seed ?? 1;
  const kick = matchLog ? matchLog.kicks.length : 0;
  const list = dealFormations(formsFor(t), seed, kick, t, 3);
  formChoices = { t, list };
  const saved = set.lastForms[t]?.[role];
  forms[t] = list.some(([k]) => k === saved) ? saved : list[0][0];
  if (!online() && !friend()) forms[1 - t] = pickFormation((1 - t) === atk ? 'Attack' : 'Defence', kinds[1 - t], formsFor(1 - t).map(([k]) => k));
  else if (!online() && friend() && formSecond !== null) {
    const otherRole = (1 - t) === atk ? 'Attack' : 'Defence';
    const otherSaved = set.lastForms[1 - t]?.[otherRole];
    const otherList = formsFor(1 - t);
    forms[1 - t] = otherList.some(([k]) => k === otherSaved) ? otherSaved : otherList[0][0];
  } else if (online()) forms[1 - t] = formsFor(1 - t)[0][0];
  hud();
  if (!overlayOpen) renderFormPicker(t, list);
  else { m.kickoff(...forms); fresh(); }
}

function kickoffPlay(keepOverlay = overlayOpen) {
  oppFormReady = false; myFormSent = false; formChoices = null;
  m.kickoff(...forms); fresh(); if (!keepOverlay) close();
  if (matchLog) matchLog.kicks.push({ forms: [...forms], turns: [] });
  saveLiveSeason();
  snd.whistle('kickoff');
  shout(`${T(atk).club} kick off`, atk, true);
  newTurn();
}

let matePlans = {}, sentAim = '';
function showMates() {
  for (const p of netSeats[mySide()] || []) {
    const got = matePlans[p.id]; if (p.id === net.id || got?.turn !== m.turn) continue;
    for (const i of p.cars) { const v = got.plan?.[i]; plans[mySide()][i] = Array.isArray(v) && v.length === 2 && v.every(Number.isFinite) ? v : undefined; }
  }
}
function sendAim() {
  if (!online() || phase !== 'plan' || drag || undo || (netSeats[mySide()]?.length || 0) < 2) return;
  const plan = [0, 1, 2, 3].map(i => myCars.includes(i) && plans[mySide()][i] || null), now = m.turn + JSON.stringify(plan);
  if (now !== sentAim) { sentAim = now; net.send({ type: 'aim', turn: m.turn, plan }); }
}

function newTurn(begun = false) {
  debugReset(); stage.heal(.08);
  if (!begun) { if (tutorial) tutorial.startTurn(m); else m.startTurn(); turnUses = []; }
  const mine = mySide();
  plans = [[], []];
  if (!friend()) plans[mine] = pre;
  pre = []; if (online()) showMates();
  oppReady = false; myLocked = false;
  if (m.fresh?.length) { for (const id of m.fresh) boxAges[id] = 0; snd.ui('drop'); }
  const bs = botSide();
  // Online only the host picks for the computer, and everyone plays what the room is told, so no two screens can differ.
  if (bs >= 0 && !begun && (!online() || net.isHost)) {
    const was = m.clone(), to = online() ? m.clone() : m, k = tutorial ? tutorial.use(to, kinds[bs], botUse) : botUse(to, bs, kinds[bs]);
    if (k) {
      const at = {}, use = POWERS[k].use;
      if (use === 'field') { const f = to.fields.at(-1); Object.assign(at, { x: f.x, y: f.y, a: f.a }); }
      else if (use === 'bobble') { const b = to.bobbles.find((q, i) => k === 'moveplayer' ? q.x !== was.bobbles[i].x || q.y !== was.bobbles[i].y : (POWERS[k].any || q.team === bs) && q[k === 'bighead' ? 'big' : k]); if (b) Object.assign(at, { i: b.i, team: b.team }); }
      if (online()) net.send({ type: 'power', side: bs, kind: k, at, turn: m.turn });
      else { noteUse(bs, k, at); announce(k, bs); }
    }
  }
  snap = m.clone(); foePlan = null; foePromise = null;
  if (!online() && !friend() && bs >= 0) askFoe(bs);
  turnFirst = friend() ? (atk + m.turn - 1) & 1 : mine;
  aim(turnFirst, !!(drag && !drag.shift) || !!sel);
  const ripe = latePowers; latePowers = []; for (const msg of ripe) if (msg.turn >= m.turn) netPower(msg);
  answerBot();
}
// Starts the computer thinking about this turn. Only the latest question counts.
function askFoe(bs) {
  const mine = ++foeAsk, turnId = m.turn, was = m.clone(), guide = tutorial; foePlan = null;
  foePromise = thinkAsync(m, bs, foeLevel(), kinds[bs]).then(p => {
    if (guide) p = guide.settle(was, p);
    if (mine === foeAsk && m && m.turn === turnId && !foePlan) { foePlan = p; guide?.draw(p); }
    return p;
  });
}
// The room wants the computer's plan. If this screen has not got to that turn yet, it is answered on arrival.
function answerBot() {
  if (!botAsk || !m || botAsk.turn !== m.turn || !/plan|wait_net/.test(phase)) return;
  const { side, turn, ask } = botAsk; botAsk = null;
  thinkAsync(m, side, netBot).then(plan => net.send({ type: 'bot_plan', turn, ask, plan: tidyPlan(plan).map(p => p || null) }));
}

let snap = null, foePlan = null, foeAsk = 0;
function again() { if (training) return resetSetup(); if (online() || !snap || !m || !/plan|show|play|rest/.test(phase) || m.winner !== null) return; const mine = plans, s = offSeat; then = null; wait = 0; if (phase !== 'plan') foePlan = plans[1 - s];
  // The log forgets this go too: the launch, and whatever we have played since the turn began.
  if (/play|rest/.test(phase)) matchLog?.kicks.at(-1)?.turns.pop(); turnUses = turnUses.filter(u => u.t === botSide());
  debugReset(); m = snap.clone(); listen(); m.resize(); fresh(); plans = [[], []]; plans[s] = mine[s]; aim(s); }
const canPre = () => !friend() && !training && !challenge && !paused && !overlayOpen && (phase === 'play' || (phase === 'rest' && m?.scored === null));
const readyCar = b => b && b.team === mySide() && (!online() || myCars.includes(b.i)) && Math.hypot(b.vx, b.vy) < 40 && b.z <= 1;
const activePlans = () => phase === 'plan' ? plans[who] : pre;
function closestCar() {
  if (!m?.ball) return null;
  const list = m.bobbles.filter(b => canControl(b));
  if (!list.length) return null;
  const plan = activePlans();
  const unaimed = list.filter(b => !plan[b.i] || Math.hypot(...plan[b.i]) <= .04);
  const pool = unaimed.length ? unaimed : list;
  return pool.reduce((best, b) =>
    Math.hypot(b.x - m.ball.x, b.y - m.ball.y) < Math.hypot(best.x - m.ball.x, best.y - m.ball.y) ? b : best
  );
}
function aim(t, keep = false) { who = t; setPhase('plan', { scored: false }); left = TUNE.planTime; if (!keep) { drag = undo = null; sel = closestCar(); } hud(); }
function drop() { if (undo) activePlans()[undo.b.i] = undo.p; undo = drag = sel = null; hud(); }
const hold = b => { sel = b; undo = { b, p: activePlans()[b.i] }; };

// Ready pressed a second time: back to aiming, as long as the other side has not locked in and there is clock left.
const canUnready = () => !paused && !overlayOpen && !unlocking && (phase === 'wait_net' && myLocked || phase === 'think') && (!clockActive() || left > .3);
function unready() {
  if (!canUnready() || clock - lockedAt < .35) return; // so a double click on Ready does not undo itself
  snd.ui('cancel');
  if (online()) { unlocking = true; net.send({ type: 'unready', turn: m.turn }); hud(); return; }
  asked++; backToPlan();
}
const holdLeft = () => Math.max(0, Math.ceil((Math.min(...[...away.values()].map(p => p.until)) - performance.now()) / 1000));
function backToPlan() { unlocking = myLocked = false; setPhase('plan', { scored: false }); sel = closestCar(); hud(); }
function showPassScreen() {
  const nextWho = 1 - turnFirst;
  menu(`<h2>${label(nextWho)} to aim</h2><p>${label(turnFirst)}’s arrows are hidden. Hand over, then start.</p><div class="acts"><button id="unready">Unready</button><button class="main" id="ready">Start</button></div>`);
  $('#unready').onclick = () => { snd.ui('cancel'); close(); backToPlan(); };
  $('#ready').onclick = () => { snd.ui('click'); close(); aim(nextWho); };
}
function lock() {
  if (phase !== 'plan' || paused || online() && net.reconnecting) return;
  snd.ui('lock'); lockedAt = clock; unlocking = false;
  if (online()) {
    myLocked = true; setPhase('wait_net');
    net.send({ type: 'plan', turn: m.turn, plan: tidyPlan(plans[mySide()]).map(p => p || null) });
    hud();
    return;
  }
  if (friend() && who === turnFirst) {
    setPhase('pass'); hud();
    showPassScreen();
    return;
  }
  setPhase('think'); hud(); const mine = ++asked, bs = botSide();
  setTimeout(() => { if (phase === 'think' && mine === asked) hud(); }, 220); // Unready only shows if the computer is still thinking
  setTimeout(async () => {
    const plan = bs < 0 ? null : foePlan || await (foePromise || thinkAsync(m, bs, foeLevel(), kinds[bs]));
    if (phase !== 'think' || mine !== asked) return;
    if (plan) plans[bs] = plan;
    revealAndLaunch();
  }, 30);
}

let stepTick = 0;
const snapFrame = (q = m, list = looks, t = reel, rings = blasts) => ({
  t, mt: q.t, blasts: rings,
  at: q.all.map(({ x, y, z, vx, vy, r }) => ({ x, y, z, vx, vy, r })),
  ballQ: [stage.turn.x, stage.turn.y, stage.turn.z, stage.turn.w],
  looks: list.map(l => ({ ...l, phase: 'play' })),
  boxes: q.boxes.map(b => ({ ...b })),
  fields: q.fields.map(f => ({ ...f })),
  fx: { ...q.fx },
  home: [...q.home],
});
// Films one turn from readLog(), launch and all, the way snapFrame() films a live one. The match on screen is left alone.
function filmTurn({ before, turn }) {
  const sim = before.clone(), plans = turnPlans(turn), list = sim.all.map(b => ({ ...newLook(b), yaw: b.face ?? (b.team ? Math.PI : 0), calm })), tape = [], ball0 = stage.turn.clone();
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)); let t = 0, goal = null, rings = [];
  const dress = playing => sim.all.forEach((b, i) => { const l = list[i], v = Math.hypot(b.vx, b.vy); signs(l, b, v, playing, sim); Object.assign(l, { speed: v, air: b.z > 0, still: v < 15 && b.z <= 0, flame: l.jet, power: 0 }); });
  const shoot = () => tape.push(snapFrame(sim, list, t, rings));
  try {
    stage.turn.identity(); openTurn(sim, turn); dress(false); shoot();
    sim.say = (k, b) => { if (k === 'honk') rings = [...rings, [b.x, b.y, 0]]; };
    plans.forEach((side, s) => side.forEach((p, i) => { const n = sim.bobbles.findIndex(b => b.team === s && b.i === i); if (p && n >= 0) list[n].yaw = Math.atan2(p[1], p[0]); }));
    t = .45; sim.launch(plans); dress(true); shoot();
    for (let i = 1, left = Infinity; left > 0; i++, left--) {
      const { x, y } = sim.ball, end = sim.step(); t += STEP; stage.roll(sim.ball.x - x, sim.ball.y - y, sim.ball.spin * STEP);
      rings = rings.map(([x, y, a]) => [x, y, a + STEP]).filter(r => r[2] < .4);
      sim.bobbles.forEach((b, n) => {
        const l = list[n], v = Math.hypot(b.vx, b.vy); l.spin = (l.spin + STEP * (10 + v * .06)) % TAU; l.steer = 0; l.tum = b.z > 0 ? l.tum + STEP * 7 : 0;
        if (v <= 25 || b.z > 1) return;
        const to = wrap((l.way = Math.atan2(b.vy, b.vx)) - l.yaw), back = Math.abs(to) > 2.15, off = back ? wrap(to + Math.PI) : to;
        l.yaw += clamp(off * 4.5, -5.5, 5.5) * STEP; l.fwd = back ? -1 : 1; l.steer = clamp((back ? -off : off) * .85, -.5, .5);
      });
      if (end && goal === null) { if (sim.scored === null) left = 0; else { goal = t; left = 200; } } // let a goal run on into the net
      if (i % 2 === 0 || left <= 1) { dress(true); shoot(); }
    }
  } finally { stage.turn.copy(ball0); }
  return { tape, goal, end: t };
}

function revealAndLaunch() {
  // Launch exactly what the log keeps. Online the room's copy of the arrows is the one everybody plays.
  if (!online() && !training && !challenge) plans = plans.map(tidyPlan);
  setPhase('show'); hud(); tutorial?.reveal(plans);
  if (training) training.base = { m: m.clone(), plans: plans.map(side => side.map(p => p && [...p])), bench: training.bench?.map(b => ({ ...b })) || null };
  later(training ? .4 : REVEAL, () => {
    logTurn(plans);
    // Record only the scoring turn, starting with a short pre-launch anticipation beat (never stitching the previous turn).
    tape = []; sfxLog = []; moments = []; reel = 0; stepTick = 0; lastStrikeT = 0;
    tape.push(snapFrame());
    reel = .45;
    setPhase('play'); watch.reset(turnUses); turnXg = [0, 0]; turnXgot = [0, 0]; turnCleared = [false, false]; turnBlocked = new Set(); m.launch(plans); tutorial?.launched(); acc = 0; pendingSave = null;
    tape.push(snapFrame());
    predictDrama();
    plans.forEach((side, t) => {
      if (side.some(p => p && Math.hypot(...p) > .05)) { snd.rev(.9, kinds[t], t ? .3 : -.3); logSfx('rev', .8, kinds[t], t ? .3 : -.3); }
    });
    if (m.bobbles.some(b => b.nos && !b.wait && Math.hypot(b.vx, b.vy) > 60)) { snd.nos(); logSfx('nos'); }
    kickOff(); hud();
  });
}

const MUD = ['#5f4d32', '#7c6a41', '#36612e'];
function kickOff() { for (const b of m.bobbles) kickDust(b); }
function kickDust(b) { { const v = Math.hypot(b.vx, b.vy); if (v < 220) return; const n = calm ? 1 : Math.round(v / 130); for (let i = 0; i < n; i++) bits.push({ x: b.x - b.vx / v * 14 + rnd(-7, 7), y: b.y - b.vy / v * 14 + rnd(-7, 7), z: 2, vx: -b.vx * rnd(.1, .3) + rnd(-30, 30), vy: -b.vy * rnd(.1, .3) + rnd(-30, 30), vz: rnd(50, 130), c: choose(MUD), t: rnd(.35, .7), s: rnd(2, 4.5) }); } }

// Keeps the match so far in this browser's short history (D panel, Replays). Training and Set Pieces never get here.
function keepLog() {
  if (!matchLog?.kicks.length) return;
  try {
    keepMatch(localStorage, {
      id: matchId, at: Date.now(), kind: tutorial ? 'tutorial' : online() ? 'online' : inSeason ? 'season' : friend() ? 'friend' : 'quick',
      score: [...m.score], turns: m.turn, done: m.winner !== null, edited: !!matchLog.edited || Object.keys(tuned()).length > 0, log: matchLog,
    });
  } catch {}
  saveLiveSeason();
}
// The few seconds round this turn's save, or null. Never part of the goals, stats or season photo.
// Online everyone works out the same save and watches on their own: nothing is sent, the clock starts when they get back to
// aiming, and the room waits for their arrows as usual. Spectators skip it, as a launch does not wait for them.
function clipTag() {
  if (inSeason) {
    const isCup = activeFx?.isCup || season?.stage === 'cup';
    const num = isCup ? Math.max(1, career?.seasons || 1) : (career?.seasons || 0) + 1;
    return isCup ? `S${num}-CUP` : `S${num}`;
  }
  if (online()) return 'ON';
  if (tutorial) return 'TUT';
  if (friend()) return '2P';
  return 'QP';
}

function saveClip() {
  const save = watch.best; if (!save?.at || !(save.close || save.kind) || calm || drag || tape.length < 8 || online() && mySide() < 0) return null;
  const start = Math.max(tape[0].t, save.at - 1.2), end = Math.min(tape.at(-1).t, save.at + 1);
  return {
    start, end, goal: save.at, strike: save.at, scorer: save.team, score: [...m.score], turn: m.turn, save,
    tape: tape.filter(f => f.t >= start - .2 && f.t <= end + .1), sfx: sfxLog.filter(e => e.t >= start && e.t <= end), moments: [], clubs: [...kinds], tag: clipTag(),
  };
}

function over() {
  if (training) return trainOver();
  if (challenge) return challengeOver();
  const goal = m.scored, r = m.settle();
  setPhase('rest', { scored: goal !== null || r === 'end' });
  pendingSave = null;
  if (!tutorial) {
    matchStats[0].xg += turnXg[0]; matchStats[1].xg += turnXg[1];
    matchStats[0].xgot += turnXgot[0]; matchStats[1].xgot += turnXgot[1];
  }
  const saved = goal === null && r !== 'end' ? saveClip() : null; keepLog();
  drama = { onTarget: false, eta: 9, side: 0, postSoon: false }; tension = 0;
  hud();
  const next = () => {
    if (r === 'end') return ended();
    if (goal !== null) {
      repair();
      if (tutorial) { forms = lineUp(atk); kickoffPlay(); }
      else if (online()) { sendBotForm(); onlineForms(); } else if (friend()) { formSecond = 1 - atk; pickForms(atk); }
      else { formSecond = null; pickForms(offSeat); }
      return;
    }
    newTurn();
  };
  if (goal !== null) {
    atk = 1 - goal;
    creditGoal(goal);
    tagMoment('goal', 1.4);
    if (inSeason) {
      const snap = stage.snapshot(360, 200);
      if (snap) seasonPhoto = { url: snap, scorer: T(goal).club, score: [...m.score] };
    }
    goalMark = { goal: reel, strike: lastStrikeT, scorer: goal, score: [...m.score], turn: m.turn, next };
    goalBoard(goal);
    skipVote = { count: 0, total: online() ? netSeats[0].length + netSeats[1].length : 1, voted: false };
    if (online() && calm && mySide() >= 0) net.send({ type: 'replay_skip' }); // reduced motion shows no replay, so never hold the others up
    snd.goal(kinds[goal]); logSfx('goal', kinds[goal]);
    shake = calm ? 0 : 9; flash = calm ? 0 : .32;
    wave(m.ball.x, m.ball.y, 1);
    puff(m.ball.x, m.ball.y, 20, [T(goal).c, '#ebede9', '#e8c170'], 60, 260);
  } else if (r === 'golden' && !saved) shout('Next goal wins', undefined, true);
  const captureClip = () => {
    if (!goalMark) return null;
    const startT = Math.max(tape[0].t, goalMark.goal - 5.5);
    const endT = Math.min(tape.at(-1).t, goalMark.goal + 1.7);
    const clip = {
      start: startT, end: endT, goal: goalMark.goal, strike: goalMark.strike,
      scorer: goalMark.scorer, score: goalMark.score, turn: goalMark.turn,
      tape: tape.filter(f => f.t >= startT - .2 && f.t <= endT + .1).map(f => ({ ...f })),
      sfx: sfxLog.filter(e => e.t >= startT && e.t <= endT).map(e => ({ ...e })),
      moments: moments.filter(e => e.t >= startT && e.t <= endT).map(e => ({ ...e })),
      clubs: [...kinds],
      tag: clipTag(),
    };
    matchGoals.push(clip);
    if (inSeason) seasonGoalClip = clip;
    return clip;
  };
  const captureAndReplay = () => {
    const clip = captureClip();
    if (clip) replay(next, clip); else next();
  };
  const afterSave = () => { if (r !== 'golden') return next(); setPhase('rest', { scored: false }); shout('Next goal wins', undefined, true); later(1.4, next); };
  if (goal !== null && !calm && tape.length > 8) settling = { t: 0, held: false, go: captureAndReplay, capture: captureClip, next };
  // Someone already dragging next turn's arrow is not interrupted.
  else if (saved) later(.35, () => drag ? afterSave() : replay(afterSave, saved, saved.save.close ? 'Off the line' : 'Save'));
  else later(goal !== null ? 2.15 : r === 'golden' ? 1.4 : .25, next);
}

function replayBarHtml(f) {
  const tag = f.label || (f.pass === 2 ? 'Close-up' : 'Goal Replay');
  const skipText = f.onlineMatch
    ? `Skip ${skipVote.count}/${skipVote.total}${skipVote.voted ? '' : isTouch() ? ' · Tap to skip' : ' · Click or press a key'}`
    : isTouch() ? 'Tap to skip' : 'Click or press a key to skip';
  return `<div class="rbar"><span class="rtag">${tag}</span><span class="rsub">${T(f.scorer).club} · ${POWERS[f.clip.save?.kind] ? POWERS[f.clip.save.kind].name + ' · ' : ''}${skipText}</span><button class="rbtn" id="savegif">${gifBusy ? 'Saving...' : 'Save GIF'}</button></div>`;
}
function bindReplayBar() {
  const btn = $('#savegif');
  if (!btn || !film) return;
  btn.onpointerdown = e => e.stopPropagation();
  btn.onclick = e => { e.stopPropagation(); if (film) exportGoalGif(film.clip, btn); };
}

// A goal in a match is shown twice: at full speed from the normal camera, then close up. Highlights only get the close-up. Skipping ends both.
// Broadcast goal replay: letterbox overlay, smooth ball zoom, moment-driven slow-mo, recorded audio, Rocket League-style skip, GIF export.
function replay(next, clip, labelText = null) {
  setPhase('replay');
  fires = []; blasts = []; trails = []; beat = null;
  const clipTape = clip.tape;
  const audio = clip.sfx.map(e => ({ ...e, done: false }));
  const baseM = m ? m.clone() : new Match('qualifier', 1);
  if (!baseM.bobbles.length) baseM.kickoff('zone', 'zone');
  baseM.say = null;
  const baseLooks = clipTape[0].looks.map(l => ({ ...l }));
  film = {
    t: clip.start, start: clip.start, end: clip.end, goal: clip.goal, strike: clip.strike,
    scorer: clip.scorer, m: baseM, looks: baseLooks, tape: clipTape, audio,
    moments: clip.moments || [], clip, label: labelText,
    onlineMatch: online() && !labelText, next, i: 0, pass: labelText ? 2 : 1, ballTurn: stage.turn.clone(),
  };
  flash = .25; snd.whoosh(); cheer = .15; cheerer = null;
  $('#letterbox').hidden = false;
  roll(0);
  const o = $('#shout');
  o.className = 'replay';
  o.style.setProperty('--c', T(film.scorer).c);
  o.innerHTML = replayBarHtml(film);
  bindReplayBar();
  hud();
}
function secondPass() {
  const f = film; Object.assign(f, { pass: 2, t: f.start, i: 0, on: false }); for (const ev of f.audio) ev.done = false;
  fires = []; trails = []; flash = .25; snd.whoosh(); cheer = .15; cheerer = null;
  $('#shout').innerHTML = replayBarHtml(f); bindReplayBar(); roll(0);
}
function requestSkip() {
  if (!film) return;
  if (film.onlineMatch) {
    if (!skipVote.voted && mySide() >= 0) {
      skipVote.voted = true;
      net.send({ type: 'replay_skip' });
      const o = $('#shout');
      if (o.className === 'replay') { o.innerHTML = replayBarHtml(film); bindReplayBar(); }
    }
    return;
  }
  cutFilm();
}
function cutFilm() {
  if (!film) return;
  const f = film.next, isSave = !!film.clip?.save;
  setPhase('rest', { scored: !isSave });
  f();
}
function applyTapeFrame(f, t) {
  const src = f.tape;
  while (f.i < src.length - 2 && src[f.i + 1].t <= t) f.i++;
  const a = src[f.i], b = src[Math.min(src.length - 1, f.i + 1)], k = clamp((t - a.t) / Math.max(.0001, b.t - a.t), 0, 1);
  f.m.boxes = a.boxes || [];
  f.m.fields = a.fields || [];
  if (a.fx) f.m.fx = a.fx;
  if (a.home) f.m.home = a.home;
  f.m.t = a.mt || 0; f.blasts = a.blasts || [];
  f.m.all.forEach((q, i) => {
    for (const p of ['x', 'y', 'z', 'vx', 'vy', 'r']) q[p] = a.at[i][p] + (b.at[i][p] - a.at[i][p]) * k;
    const l = f.looks[i], A = a.looks[i], B = b.looks[i];
    Object.assign(l, A);
    l.yaw = A.yaw + Math.atan2(Math.sin(B.yaw - A.yaw), Math.cos(B.yaw - A.yaw)) * k;
  });
  if (a.ballQ && b.ballQ) {
    const qa = a.ballQ, qb = b.ballQ;
    const dot = qa[0] * qb[0] + qa[1] * qb[1] + qa[2] * qb[2] + qa[3] * qb[3];
    const s = dot < 0 ? -1 : 1;
    stage.turn.set(
      qa[0] + (qb[0] * s - qa[0]) * k,
      qa[1] + (qb[1] * s - qa[1]) * k,
      qa[2] + (qb[2] * s - qa[2]) * k,
      qa[3] + (qb[3] * s - qa[3]) * k
    ).normalize();
  }
}
function roll(dt) {
  const f = film, was = f.m.ball;
  if (dt > 0) {
    let rate = 1;
    if (f.pass === 1) rate = 1;
    else if (f.t > f.goal - .38 && f.t < f.goal + .22) rate = .42;
    else {
      for (const ev of f.moments) {
        if (ev.kind === 'save' && Math.abs(f.t - ev.t) < .28) rate = Math.min(rate, .48);
        else if (ev.kind === 'post' && Math.abs(f.t - ev.t) < .24) rate = Math.min(rate, .52);
        else if (ev.kind === 'strike' && Math.abs(f.t - ev.t) < .2 && ev.weight > .45) rate = Math.min(rate, .62);
      }
    }
    f.t += dt * rate;
    if (f.t >= f.end) return f.pass === 1 ? secondPass() : cutFilm();
    for (const ev of f.audio) {
      if (!ev.done && ev.t <= f.t) { ev.done = true; snd[ev.fn]?.(...ev.args); }
    }
  }
  const x = was.x, y = was.y, on = f.on; f.on = true;
  applyTapeFrame(f, f.t);
  if (dt > 0 && on && !f.tape[f.i]?.ballQ) stage.roll(f.m.ball.x - x, f.m.ball.y - y);
  if (!calm && f.pass !== 1) {
    const prog = clamp((f.t - f.start) / Math.max(.2, f.goal - f.start), 0, 1);
    const z = 1.06 + .48 * (prog * prog * (3 - 2 * prog));
    stage.setZoom(z, f.m.ball.x, f.m.ball.y, prog);
  }
}

async function exportGoalGif(clip, btn) {
  if (gifBusy || !clip?.tape?.length) return;
  gifBusy = true;
  const oldText = btn?.textContent;
  if (btn) { btn.disabled = true; btn.textContent = 'Saving...'; }
  await new Promise(r => setTimeout(r, 20));
  const m0 = m, looks0 = looks, z0 = { ...stage.zoom }, q0 = stage.turn.clone();
  try {
    const W = 640, H = Math.max(260, Math.round(W * canvas.height / Math.max(1, canvas.width)));
    const off = document.createElement('canvas'); off.width = W; off.height = H;
    const ctx = off.getContext('2d', { willReadFrequently: true });
    const dur = Math.max(.8, clip.end - clip.start);
    const fps = 20, dt = 1 / fps, delayCs = Math.round(100 / fps);
    const simM = new Match('qualifier', 1); simM.kickoff('zone', 'zone'); simM.say = null;
    const simLooks = clip.tape[0].looks.map(l => ({ ...l }));
    const tmp = { m: simM, looks: simLooks, tape: clip.tape, i: 0 };
    const moments = clip.moments || [];
    const sunProg = m0 ? clamp(m0.turn / Math.max(12, MODES[m0.mode].goals * 6), 0, 1) : 0;
    const frames = [];
    const passes = clip.save ? [2] : [1, 2];
    const passRate = (pass, t) => {
      if (pass === 1) return 1;
      if (t > clip.goal - .38 && t < clip.goal + .22) return .42;
      let rate = 1;
      for (const ev of moments) {
        if (ev.kind === 'save' && Math.abs(t - ev.t) < .28) rate = Math.min(rate, .48);
        else if (ev.kind === 'post' && Math.abs(t - ev.t) < .24) rate = Math.min(rate, .52);
        else if (ev.kind === 'strike' && Math.abs(t - ev.t) < .2 && ev.weight > .45) rate = Math.min(rate, .62);
      }
      return rate;
    };
    for (const pass of passes) {
      tmp.i = 0;
      stage.turn.copy(q0);
      const times = [];
      if (pass === 1) {
        const count = Math.min(84, Math.max(20, Math.round(dur * fps)));
        for (let i = 0; i < count; i++) times.push(clip.start + (i / (count - 1)) * dur);
      } else {
        for (let t = clip.start; t < clip.end && times.length < 120; t += dt * passRate(2, t)) times.push(t);
        if (!times.length || times.at(-1) < clip.end) times.push(clip.end);
      }
      for (let i = 0; i < times.length; i++) {
        const t = times[i];
        const px = tmp.m.ball.x, py = tmp.m.ball.y;
        applyTapeFrame(tmp, t);
        if (i > 0 && !tmp.tape[tmp.i]?.ballQ) stage.roll(tmp.m.ball.x - px, tmp.m.ball.y - py);
        if (pass === 1) {
          stage.setZoom(1, 0, 0, 0);
        } else {
          const prog = clamp((t - clip.start) / Math.max(.2, clip.goal - clip.start), 0, 1);
          stage.setZoom(1.06 + .48 * (prog * prog * (3 - 2 * prog)), tmp.m.ball.x, tmp.m.ball.y, prog);
        }
        stage.begin();
        stage.sync(tmp.m, tmp.looks, tmp.m.bobbles.length, T, { dt, clock: t, calm: false, pops: {}, boxAges: {}, snap: true });
        stage.flames([]);
        const cutFlash = pass === 2 && !clip.save && i < 2 ? .22 : 0;
        stage.draw({ shake: 0, flash: cutFlash, spots, clock: t, hype: t >= clip.goal ? 1 : .4, fans: t >= clip.goal && !clip.save ? clip.scorer : null, dt, sunProg });
        ctx.drawImage(canvas, 0, 0, W, H);
        frames.push({ rgba: ctx.getImageData(0, 0, W, H).data, delayCs });
      }
    }
    const bytes = encodeGif(W, H, frames);
    const blob = new Blob([bytes], { type: 'image/gif' });
    const hCode = CLUBS[clip.clubs?.[0] || kinds[0]]?.code || 'HOM';
    const aCode = CLUBS[clip.clubs?.[1] || kinds[1]]?.code || 'AWY';
    const s0 = clip.score?.[0] ?? 0, s1 = clip.score?.[1] ?? 0;
    const prefix = clip.tag || 'HL';
    const suffix = clip.save ? `-save-t${clip.turn || 0}` : '';
    const fname = `${prefix}-${hCode}-${s0}-${s1}-${aCode}${suffix}.gif`;
    const url = URL.createObjectURL(blob);
    const a = Object.assign(document.createElement('a'), { href: url, download: fname });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  } finally {
    m = m0; looks = looks0;
    stage.turn.copy(q0);
    stage.setZoom(z0.on ? z0.k : 1, z0.x, z0.z);
    gifBusy = false;
    if (btn && btn.isConnected) { btn.disabled = false; btn.textContent = oldText || 'Save GIF'; }
  }
}

function encodeReplayLink(log) {
  try {
    const json = JSON.stringify(log);
    const b64 = btoa(unescape(encodeURIComponent(json))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    if (b64.length > 6000) return null;
    return `${location.origin}${location.pathname}?replay=${b64}`;
  } catch { return null; }
}
function decodeReplayLink(str) {
  try {
    const b64 = str.replace(/-/g, '+').replace(/_/g, '/');
    const pad = b64 + '==='.slice((b64.length + 3) % 4);
    const data = JSON.parse(decodeURIComponent(escape(atob(pad))));
    if (!data || data.v !== 1 || !Array.isArray(data.kicks) || !Array.isArray(data.clubs)) return null;
    return data;
  } catch { return null; }
}

function playHighlightReel(clips, done) {
  let idx = 0;
  const runNext = () => {
    if (idx >= clips.length) return done();
    const clip = clips[idx++];
    replay(runNext, clip, `Highlight ${idx}/${clips.length}`);
  };
  close();
  runNext();
}

function loadSharedReplay(log) {
  let read = null; try { read = readLog(log); } catch {} // links come from anywhere
  const goals = read?.turns.filter(t => t.goal !== null) || [];
  if (!goals.length) { title(); return; }
  kinds = log.clubs.map(k => SIDES[k] ? k : CLUB_KEYS[0]); setVenue(log.venue || 'stadium');
  names = [T(0).club, T(1).club];
  m = goals.at(-1).before.clone(); m.clearTurn(); m.score = [...read.score]; looks = m.all.map(newLook);
  repair(); setupBoard();
  const clips = goals.map(g => {
    const { tape, goal, end } = filmTurn(g), startT = Math.max(0, goal - 5.5), endT = Math.min(end, goal + 1.7);
    return {
      start: startT, end: endT, goal, strike: goal - .5, scorer: g.goal, score: g.score, turn: g.n,
      tape: tape.filter(f => f.t >= startT - .2 && f.t <= endT + .1), sfx: [], moments: [{ t: goal, kind: 'goal', weight: 1.4 }], clubs: [...kinds],
    };
  });
  matchGoals = clips;
  matchLog = log;
  const finishShared = () => {
    setPhase('menu', { scored: true });
    menu(`<h2>Shared Highlights</h2><p class="lead">${T(0).club} ${m.score[0]} – ${m.score[1]} ${T(1).club}</p><div class="hlbar"><button id="hlwatch">Replay highlights (${clips.length})</button><button id="hlgif">Save GIF</button></div><div class="acts"><button class="main" id="playnow" style="width:100%">Play Proper Car Football</button></div>`, 'end');
    $('#hlwatch').onclick = () => { snd.ui('click'); playHighlightReel(clips, finishShared); };
    $('#hlgif').onclick = e => { snd.ui('click'); exportGoalGif(clips.at(-1), e.currentTarget); };
    $('#playnow').onclick = () => { snd.ui('click'); history.replaceState(null, '', location.pathname); title(); };
  };
  playHighlightReel(clips, finishShared);
}

// --- Replay viewer, driven by the D panel. It borrows the stage: whatever was on screen is put aside and comes back exactly as it was.
// Only opens from a menu or while aiming, never online, so nothing is running that could miss it.
let kept = null;
const theatre = {
  stage, calm,
  list: () => { try { return listMatches(localStorage); } catch { return []; } },
  get blocked() { return online() ? 'Not while you are in an online room.' : kept || /^(menu|plan)$/.test(phase) && !then ? '' : 'Finish this turn first, then open a replay while aiming.'; },
  // Puts a saved match on the stage. Gives back its turns, or null if the log cannot be read.
  open(log) {
    let read = null; if (this.blocked) return null;
    try { read = readLog(log); } catch {} if (!read?.turns.length) return null;
    if (!kept) {
      if (phase === 'plan') drop(); placing = false; spot = null;
      kept = { stage: stage.stash(), m, looks, kinds, names, kits, phase, film, paused, training, challenge, tutorial, trails, fires, blasts, bits, cheer, cheerer };
    }
    training = challenge = tutorial = null; paused = false; overlayOpen = false; setPhase('replay', { scored: false }); bits = [];
    kinds = log.clubs.map((k, i) => SIDES[k] ? k : CLUB_KEYS[i]); kits = resolveKits(kinds[0], kinds[1]); names = [T(0).club, T(1).club];
    setVenue(log.venue || 'stadium'); stage.cast(kinds, kits); document.body.classList.add('viewing');
    return read;
  },
  turn(t) {
    const { tape, goal, end } = filmTurn(t); stage.wipe(); trails = []; fires = []; cheer = .15; cheerer = null;
    film = { m: t.before.clone(), looks: tape[0].looks.map(l => ({ ...l })), tape, t: 0, i: 0, start: 0, end, goal: goal ?? Infinity, scorer: t.goal, moments: [], audio: [], clip: {} };
    this.seek(0); return film;
  },
  seek(t) { if (t < film.tape[film.i].t) film.i = 0; film.t = clamp(t, 0, film.end); applyTapeFrame(film, film.t); },
  close() {
    if (!kept) return; const k = kept; kept = null; stage.setFree(null); stage.setZoom(1); stage.unstash(k.stage); snd.setVenue(stage.venue);
    ({ m, looks, kinds, names, kits, phase, film, paused, training, challenge, tutorial, trails, fires, blasts, bits, cheer, cheerer } = k);
    document.body.classList.remove('viewing'); hud();
  },
};

// Writes a finished match down once: season, career, then the player's record.
function bank(w, forfeit = false) {
  const fx = inSeason ? activeFx : null, level = foeLevel(); let champion = null;
  if (inSeason && season && activeFx) {
    const gf = forfeit ? 0 : m.score[activeFx.playerSide], ga = forfeit ? 3 : m.score[1 - activeFx.playerSide];
    const myXg = forfeit ? 0 : matchStats[activeFx.playerSide].xg;
    const oppXg = forfeit ? 3 : matchStats[1 - activeFx.playerSide].xg;
    delete season.live;
    recordSeasonMatch(season, career, gf, ga, matchCarStats, Math.random, [myXg, oppXg]);
    saveSeason(season); saveCareer(career); pushProgress();
    if (fx.isCup ? season.cup?.won : (season.stage === 'cup' && playerRank(season) === 1)) champion = fx.stage;
    activeFx = null;
  } else if (!online() && !friend()) {
    const gf = m.score[offSeat], ga = m.score[1 - offSeat];
    const saves = matchCarStats.reduce((s, c) => s + (c?.saves || 0), 0);
    career.totals.played++;
    if (w === offSeat) career.totals.won++; else career.totals.lost++;
    career.totals.gf += gf; career.totals.ga += ga; career.totals.saves += saves;
    if (hatForClub(career, kinds[offSeat]) === 'crown') {
      career.crownStats.goals += gf; career.crownStats.saves += saves;
      if (w === offSeat) career.crownStats.wins++;
    }
    saveCareer(career); pushProgress();
  }
  const mine = online() ? mySide() : offSeat; if (mine < 0 || friend()) return;
  const gf = forfeit ? 0 : m.score[mine], ga = forfeit ? 3 : m.score[1 - mine];
  const myS = matchStats[mine], oppS = matchStats[1 - mine];
  const carSaves = matchCarStats.reduce((n, c) => n + (c?.saves || 0), 0);
  const saves = Math.max(myS.saves, carSaves);
  const roundSide = s => ({ ...s, xg: Number(s.xg.toFixed(3)), xgot: Number(s.xgot.toFixed(3)) });
  unlocks = recordEvent({
    id: matchId, type: 'match', mode: fx ? fx.stage : online() ? 'online' : 'quick', club: kinds[mine], opp: kinds[1 - mine], won: !forfeit && w === mine,
    gf, ga, saves, items: { ...itemUses },
    shots: myS.shots, onTarget: myS.onTarget,
    assists: myS.assists, longAssists: myS.longAssists, crossAssists: myS.crossAssists,
    blocks: myS.blocks, clearances: myS.clearances,
    posts: myS.posts, bars: myS.bars, bumpers: myS.bumpers,
    xg: Math.round(myS.xg * 100), xgot: Math.round(myS.xgot * 100),
    xga: Math.round(oppS.xg * 100), psxg: Math.round(oppS.xgot * 100),
    level: botSide() >= 0 ? level : null, champion, golden: !!m.golden, turns: m.turn,
  });
  recordMatch({
    id: matchId, at: Date.now(), version: '2', kind: fx ? fx.stage : online() ? 'online' : 'quick', mode: m.mode, venue: stage.venue,
    home_club: kinds[0], away_club: kinds[1], home_goals: forfeit ? (mine === 0 ? 0 : 3) : m.score[0], away_goals: forfeit ? (mine === 1 ? 0 : 3) : m.score[1],
    turns: m.turn, winner: forfeit ? 1 - mine : w, forfeit, side: mine,
    players: { home: names[0], away: names[1], bot: botSide() >= 0 ? { side: botSide(), level } : null },
    stats: { home: roundSide(matchStats[0]), away: roundSide(matchStats[1]) }, log: matchLog,
  });
}
const unlockHtml = () => unlocks.map(a => `<p class="notice good"><b>${a.name}</b> ${a.text}</p>`).join('');

function ended() {
  setPhase('menu', { scored: true }); paused = false; overlayOpen = false;
  snd.fulltime(); snd.setAmbient(false);
  const w = m.winner;
  if (!banked) { banked = true; if (!tutorial) bank(w); }
  const side = t => {
    const club = SIDES[kinds[t]] || SIDES.van;
    return `<div class="${t === w ? 'won' : ''}" style="--c:${T(t).c}">${clubBadge(kinds[t], club.c, club.d, true)}<canvas class="face"></canvas><span>${T(t).club}<small>${label(t)}</small></span><b>${m.score[t]}</b></div>`;
  };
  const heading = online() ? (w === mySide() ? 'You win' : 'You lose') : friend() ? label(w) + ' wins' : w === offSeat ? 'You win' : 'You lose';
  const unlockNote = inSeason && season?.lastResult?.unlockedCrown
    ? `<p class="notice">League Champions — Crown unlocked and equipped!</p>`
    : inSeason && season?.lastResult?.unlockedBoss
      ? `<p class="notice">Car Cup Champions — ${CLUBS[season.lastResult.unlockedBoss].club} unlocked!</p>`
      : '';
  const acts = inSeason
    ? `<button id="home">Main menu</button><button class="main" id="again">Continue season</button>`
    : online()
      ? (net.isHost
          ? `<button id="home">Leave room</button><button class="main" id="again">Back to lobby</button>`
          : `<button id="home">Leave room</button><button class="main" id="again" disabled>Waiting for host</button>`)
      : `<button id="home">${tutorial ? 'Main menu' : 'Match lobby'}</button><button class="main" id="again">Play again</button>`;
  const shareUrl = matchGoals.length && matchLog ? encodeReplayLink(matchLog) : null;
  const hlRow = matchGoals.length
    ? `<div class="hlbar"><button id="hlwatch">Highlights (${matchGoals.length})</button><button id="hlgif">Save GIF</button>${shareUrl ? `<button id="hlshare">Share link</button>` : ''}</div>`
    : '';
  menu(`<h1>${heading}</h1><div class="final">${side(0)}${side(1)}</div>${unlockNote}${unlockHtml()}<p>Full time after ${m.turn} turn${m.turn > 1 ? 's' : ''}</p>${hlRow}<div class="acts">${acts}</div>`, 'end');
  $('#menu').querySelectorAll('.face').forEach((c, t) => face(c, kinds[t], T(t).c, T(t).d));
  if ($('#hlwatch')) $('#hlwatch').onclick = () => { snd.ui('click'); playHighlightReel(matchGoals, ended); };
  if ($('#hlgif')) $('#hlgif').onclick = e => { snd.ui('click'); exportGoalGif(matchGoals.at(-1), e.currentTarget); };
  if ($('#hlshare')) $('#hlshare').onclick = () => {
    snd.ui('click');
    if (navigator.share) navigator.share({ title: 'Proper Car Football Highlights', url: shareUrl }).catch(() => {});
    else navigator.clipboard?.writeText(shareUrl).then(() => { $('#hlshare').textContent = 'Copied!'; setTimeout(() => { if ($('#hlshare')) $('#hlshare').textContent = 'Share link'; }, 1400); }).catch(() => prompt('Share this highlight link:', shareUrl));
  };
  $('#again').onclick = () => { snd.ui('click'); if (inSeason) seasonHub(); else if (online()) net.send({ type: 'lobby' }); else if (tutorial) startTutorial(); else start(); };
  $('#home').onclick = () => { snd.ui('click'); if (inSeason) { inSeason = false; title(); } else if (online()) { net.leave(); title(); } else if (tutorial) title(); else lobby(); };
}

// --- Network event handler ---
function netState() {
  return {
    phase,
    turn: m?.turn,
    kicks: matchLog ? matchLog.kicks.length : 0,
    hasGoalMark: !!goalMark,
    hasSettling: !!settling,
    hasFilm: !!film,
    isSaveReplay: !!film?.clip?.save,
    overlayOpen,
  };
}
function requestResync(interruptSave = false) {
  if (interruptSave) setPhase('rest', { scored: false });
  if (resyncing) return;
  resyncing = true;
  if (!net.resync()) resyncing = false;
}
function onNet(msg) {
  if (kept) debugFlip(); // the room needs the screen back
  if (msg.type === 'err') { netNotice = msg.text; if (phase === 'menu') { if (online()) lobby(); else onlineMenu(); } else shout(msg.text, undefined, true); return; }
  if (msg.type === 'reconnecting') { away.clear(); botAsk = null; resyncing = false; syncNetBanner(); hud(); return; }
  if (msg.type === 'resume') { resumeOnline(msg); syncNetBanner(); return; }
  if (msg.type === 'player_dropped') { away.set(msg.id, { name: msg.name, until: performance.now() + msg.until }); syncNetBanner(); hud(); return; }
  if (msg.type === 'player_back') { away.delete(msg.id); syncNetBanner(); flashHint(`${msg.name} is back`, 2); return; }
  if (msg.type === 'player_unready') {
    if (!m || msg.turn !== m.turn) return;
    if (msg.id === net.id) { if (phase === 'wait_net') backToPlan(); } else { if (msg.side !== mySide()) oppReady = false; hud(); }
    return;
  }
  if (msg.type === 'need_form') {
    if (m && decideNetEvent(netState(), msg).action === 'apply') sendBotForm();
    return;
  }
  if (msg.type === 'disconnected') { netNotice = msg.text || 'Disconnected from room'; resyncing = false; overlayOpen = false; paused = false; setPhase('menu', { scored: true }); m = null; snd.setAmbient(false); syncNetBanner(); title(); return; }
  if (msg.type === 'opp_left') { netNotice = `${msg.name || 'Opponent'} left the match`; keepNotice = true; resyncing = false; overlayOpen = false; paused = false; away.clear(); setPhase('menu', { scored: true }); snd.setAmbient(false); syncNetBanner(); lobby(); return; }
  if (msg.type === 'room') {
    syncNetBanner();
    if (msg.phase !== 'lobby') return; // someone dropping or coming back mid-match
    resyncing = false;
    if (!keepNotice) netNotice = ''; keepNotice = false;
    if (phase !== 'menu') {
      paused = false; overlayOpen = false; setPhase('menu', { scored: true }); snd.setAmbient(false);
      lobby();
    } else lobby();
    return;
  }
  if (msg.type === 'match_start') { startOnline(msg); syncNetBanner(); return; }
  if (msg.type === 'opp_form') {
    if (msg.side === mySide()) myFormSent = true;
    else oppFormReady = true;
    hud();
    return;
  }
  if (msg.type === 'kickoff') {
    const dec = decideNetEvent(netState(), msg);
    if (dec.action === 'ignore') return;
    if (dec.action === 'resync') { requestResync(dec.interruptSave); return; }
    if (dec.action === 'catchup') {
      if (dec.captureFirst && settling) settling.capture?.();
      repair();
    }
    forms = msg.forms; kickoffPlay(dec.keepOverlay);
    return;
  }
  if (msg.type === 'power') {
    // Played for a turn this screen has not reached yet: keep it until then.
    if (m && msg.turn && (msg.turn > m.turn || !/plan|wait_net/.test(phase))) latePowers.push(msg); else netPower(msg);
    return;
  }
  if (msg.type === 'replay_skip') {
    skipVote.count = msg.count || 0; skipVote.total = msg.total || skipVote.total;
    if (phase === 'replay' && film) { const o = $('#shout'); o.innerHTML = replayBarHtml(film); bindReplayBar(); }
    return;
  }
  if (msg.type === 'replay_done') {
    const dec = decideNetEvent(netState(), msg);
    if (dec.action !== 'apply') return;
    if (phase === 'replay' && film) { cutFilm(); return; }
    if (phase === 'rest') {
      if (dec.captureFirst && settling) settling.capture?.();
      const fn = settling?.next || goalMark?.next;
      setPhase('rest', { scored: true });
      fn?.();
    }
    return;
  }
  if (msg.type === 'mate_plan') { matePlans[msg.id] = msg; if (m && (phase === 'plan' || phase === 'wait_net')) showMates(); return; }
  if (msg.type === 'player_ready') { if (msg.side !== mySide()) oppReady = true; hud(); return; }
  if (msg.type === 'need_bot') {
    botAsk = msg; answerBot();
    return;
  }
  if (msg.type === 'launch') {
    const dec = decideNetEvent(netState(), msg);
    if (dec.action === 'ignore') return;
    if (dec.action === 'resync') { requestResync(dec.interruptSave); return; }
    plans = msg.plans.map(p => (p || []).map(v => v || undefined)); unlocking = myLocked = false;
    revealAndLaunch();
  }
}
function netPower(msg) {
  if (!m?.use(msg.side, msg.at)) return;
  noteUse(msg.side, msg.kind, msg.at || {});
  if (msg.side === mySide()) return spent(msg.kind, msg.side);
  if (msg.unlocked && phase === 'wait_net') {
    backToPlan(); left = Math.max(left, 5);
    flashHint(`Opponent used ${POWERS[msg.kind].name} — adjust your moves`);
  }
  spent(msg.kind, msg.side);
}

let bgDown = false, signedIn = takeSigninResult();
function menu(html, how = '', onBack = null) {
  const el = $('#menu'), had = el.contains(document.activeElement), off = !m || phase === 'menu';
  modalBack = onBack;
  el.className = how; el.innerHTML = `<div>${html}</div>`; el.hidden = false; el.scrollTop = 0;
  $('#board').hidden = $('#corner').hidden = off;
  $('#dock').hidden = off || phase === 'form' || phase === 'wait_form' || paused || overlayOpen;
  $('#hint').hidden = true;
  el.onpointerdown = e => { snd.wake(); bgDown = e.target === el; };
  el.onclick = e => {
    if (bgDown && e.target === el && modalBack) {
      snd.ui('click');
      const fn = modalBack; modalBack = null; fn();
    }
    bgDown = false;
  };
  if (had) el.querySelector('.main')?.focus();
}
function close() { modalBack = null; $('#menu').hidden = true; $('#board').hidden = $('#corner').hidden = $('#dock').hidden = false; }
const opts = (key, l, cur = set[key]) => `<div class="row">${l.map(([k, a, b]) => `<button data-s="${key}" data-k="${k}" aria-pressed="${cur === k}">${a}${b ? `<small>${b}</small>` : ''}</button>`).join('')}</div>`;
function choices(after) {
  const all = $('#menu').querySelectorAll('[data-s]');
  all.forEach(b => b.onclick = () => {
    snd.ui('click');
    const { s, k } = b.dataset; set[s] = k;
    all.forEach(o => { if (o.dataset.s === s) o.setAttribute('aria-pressed', o === b); });
    save(); tools(); after?.(s, k);
  });
}

function openProfile() {
  profileModal({
    menu, back: title, click: () => snd.ui('click'), icon,
    hasSeason: !!season && season.stage !== 'done',
    onClear: () => { Object.assign(career, defaultCareer()); season = null; saveCareer(career); saveSeason(null); },
  });
}

function wireTitleAccount() {
  const slot = $('#tacc');
  if (!slot) return;
  slot.innerHTML = titleAccountHtml();
  const gbtn = $('#tgoogle'), pbtn = $('#tprofile');
  if (gbtn) gbtn.onclick = () => {
    snd.ui('click');
    const go = () => { gbtn.disabled = true; gbtn.textContent = 'Off to Google…'; startGoogleSignIn(); };
    if (!season || season.stage === 'done') return go();
    menu(`<h2>Overwrite local season?</h2>
      <p>Signing in loads your account’s saved league and overwrites the active guest season on this device.</p>
      <div class="acts"><button id="scancel">Cancel</button><button id="sgo" class="main">Sign in</button></div>`, '', title);
    $('#scancel').onclick = () => { snd.ui('click'); title(); };
    $('#sgo').onclick = () => { snd.ui('click'); $('#sgo').disabled = true; $('#sgo').textContent = 'Off to Google…'; startGoogleSignIn(); };
    $('#sgo').focus();
  };
  if (pbtn) pbtn.onclick = () => { snd.ui('click'); openProfile(); };
}

function title() {
  if (online()) net.leave();
  inSeason = false; activeFx = null; training = challenge = tutorial = null; fires = []; blasts = []; stage.setTopDown(false); trainBar();
  setPhase('menu', { scored: true }); paused = false; overlayOpen = false; m = null;
  setVenue(set.venue);
  $('#shout').replaceChildren();
  syncNetBanner();
  snd.setAmbient(false);
  const note = (netNotice ? `<p class="notice">${netNotice}</p>` : '') + (signedIn ? `<p class="notice good">${signedIn}</p>` : ''); signedIn = null;
  const hasRun = season && season.stage !== 'done';
  const hasLive = hasRun && !!season.live;
  const seasonLabel = hasLive
    ? `Continue Match (${CLUBS[season.club]?.code || 'Live'})`
    : hasRun
      ? (season.stage === 'cup' ? `Continue Cup (${CLUBS[season.club].code})` : `Continue ${DIVISIONS[season.division]?.short || 'Season'} · Rd ${season.round + 1}`)
      : 'Career League';
  menu(`<div class="hero">${CREST}<div class="brand"><small class="sub">Sunday League</small><h1>Proper Car Football</h1></div></div>
    ${note}
    <div class="cta"><button class="main" id="season">${seasonLabel}</button><button id="play">Quick Match</button><button id="online">Online Room</button></div>
    <div class="tgroup"><span class="tlbl">Practice</span><div class="trio"><button id="tutorial">Tutorial</button><button id="training">Training</button><button id="setpieces">Set Pieces</button></div></div>
    <div class="subcta"><button id="record">Your Record</button><button id="rules">How to Play</button><button id="settings">Settings</button></div>
    <div class="tfoot"><div id="tacc"></div><div class="tmeta"><span class="ver">v${BUILD}</span><span aria-hidden="true">·</span><a class="plink" href="./privacy.html" target="_blank" rel="noopener">Privacy</a></div></div>`, 'title');
  netNotice = '';
  wireTitleAccount();
  $('#season').onclick = () => { snd.ui('click'); if (hasLive) resumeSeasonMatch(); else if (hasRun) seasonHub(); else seasonSetup(); };
  $('#play').onclick = () => { snd.ui('click'); offSeat = set.seat; kitPrefs = [0, 0]; lobby(); };
  $('#online').onclick = () => { snd.ui('click'); onlineMenu(); };
  $('#tutorial').onclick = () => { snd.ui('click'); startTutorial(); };
  $('#training').onclick = () => { snd.ui('click'); startTraining(); };
  $('#setpieces').onclick = () => { snd.ui('click'); challengesMenu(); };
  $('#record').onclick = () => { snd.ui('click'); openProfile(); };
  $('#settings').onclick = () => { snd.ui('click'); settingsModal(title); };
  $('#rules').onclick = () => { snd.ui('click'); rulesModal(title); };
}

function crownBtnHtml(club = null) {
  if (!career.crown) return '';
  const cs = career.crownStats;
  const on = career.hat === 'crown';
  const clubNote = club && !clubHasCrown(career, club) ? ` Win a league with ${CLUBS[club]?.club || 'this club'} to wear it on them.` : '';
  return `<button id="crownbtn" class="crownbtn" aria-pressed="${on}" data-tip="League Crown|${cs.goals} goals · ${cs.wins} wins · ${cs.saves} saves while wearing the Crown.${clubNote} Click to ${on ? 'take off' : 'equip'}.">Crown: ${on ? 'On' : 'Off'} <small>${cs.goals}G</small></button>`;
}

function clubGroupsHtml(renderBtn) {
  const pyr = repairPyramid(career.pyramid);
  const groups = [
    { label: DIVISIONS.premier.name, list: pyr.premier },
    { label: DIVISIONS.sunday.name, list: pyr.sunday },
  ];
  if (career.bosses.length) groups.push({ label: 'Cup Bosses', list: career.bosses });
  return groups.map(g => `<div class="divgroup"><span class="divlbl">${g.label}</span><div class="clubgrid">${g.list.map(renderBtn).join('')}</div></div>`).join('');
}

function seasonSetup(pickClub = set.side, pickFoe = (BOTS[set.foe] ? set.foe : 'normal')) {
  setPhase('menu', { scored: true }); paused = false; overlayOpen = false; inSeason = false;
  const clubs = playableClubs();
  if (!clubs.includes(pickClub)) pickClub = clubs[0];
  const C = CLUBS[pickClub];
  const curDiv = DIVISIONS[clubDivision(career, pickClub)];
  const grids = clubGroupsHtml(k => {
    const item = CLUBS[k];
    const lw = career.leagueWins[k] || 0, cw = career.cupWins[k] || 0;
    const pip = cw ? '★' : lw ? '♛' : '';
    const tip = `${item.club}|${item.style} · ${item.name}${lw ? ` · ${lw} League${lw > 1 ? 's' : ''}` : ''}${cw ? ` · ${cw} Cup${cw > 1 ? 's' : ''}` : ''}`;
    return `<button class="cpick" data-sclub="${k}" aria-pressed="${k === pickClub}" data-tip="${tip}">${clubBadge(k, item.c, item.d, true)}<span>${item.code}${pip ? ` ${pip}` : ''}</span></button>`;
  });
  const diffRow = PUBLIC_BOTS.map(k => botBtn('sfoe', k, pickFoe === k)).join('');
  const divHint = curDiv.id === 'premier'
    ? '7-match Premier Division · Finish top 3 for the Car Cup · Bottom 2 relegated.'
    : '7-match Sunday League · Top 2 promoted to Premier · Top 3 qualify for the Car Cup.';
  menu(`<div class="lhead"><h2>Career League</h2>${crownBtnHtml(pickClub)}</div>
    <p class="lead">${divHint}</p>
    <div class="seasonpick">
      <div class="show" style="--c:${C.c}">
        ${clubBadge(pickClub, C.c, C.d)}
        <canvas class="face" data-club="${pickClub}" data-c="${C.c}" data-d="${C.d}"></canvas>
        <div><b>${C.club}</b><i>${C.name} · ${C.style} · ${curDiv.name}${C.boss ? ' · Cup Boss' : ''}${clubHasCrown(career, pickClub) ? ' · ♛' : ''}</i></div>
      </div>
      ${grids}
    </div>
    <div class="lopts"><fieldset><legend>CPU skill</legend><div class="row">${diffRow}</div></fieldset></div>
    <div class="acts"><button id="back">Back</button><button class="main" id="goSeason">Start season</button></div>`, 'lobby season-setup');

  idleCars = [...$('#menu').querySelectorAll('canvas[data-club]')].map(c => {
    const k = c.dataset.club, p = makeIdlePreview(k, c.dataset.c, c.dataset.d, hatForClub(career, k));
    p.tick(c, .016, calm);
    return { c, p };
  });
  $('#menu').querySelectorAll('[data-sclub]').forEach(b => b.onclick = () => { snd.ui('click'); seasonSetup(b.dataset.sclub, pickFoe); });
  $('#menu').querySelectorAll('[data-sfoe]').forEach(b => b.onclick = () => { snd.ui('click'); seasonSetup(pickClub, b.dataset.sfoe); });
  if ($('#crownbtn')) $('#crownbtn').onclick = () => {
    snd.ui('click');
    career.hat = career.hat === 'crown' ? null : 'crown';
    saveCareer(career); pushProgress();
    seasonSetup(pickClub, pickFoe);
  };
  $('#back').onclick = () => { snd.ui('click'); title(); };
  $('#goSeason').onclick = () => {
    snd.ui('lock');
    set.side = pickClub; set.foe = pickFoe; save();
    season = newSeason(pickClub, pickFoe, Math.random, career);
    saveSeason(season); pushProgress();
    seasonHub();
  };
}

function ord(n) { const s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); }

function paperHeadline(s, rank) {
  const me = CLUBS[s.club].club.toUpperCase();
  const div = DIVISIONS[s.division] || DIVISIONS.sunday;
  const row = s.table[s.club];
  const gd = row.gf - row.ga, gdStr = gd > 0 ? `+${gd}` : `${gd}`;
  const last = s.lastResult;
  if (!last) {
    return {
      hed: `NEW SEASON: ${me} READY FOR OPENING DAY`,
      deck: `${s.rounds.length}-match ${div.name} · Finish top 3 to qualify for the Car Cup.`,
    };
  }
  const opp = CLUBS[last.opp].club.toUpperCase();
  const score = `${last.gf}–${last.ga}`;
  if (s.cup?.won) {
    return {
      hed: `${me} LIFT THE CAR CUP`,
      deck: `Beat ${CLUBS[last.opp].club} ${score} in the Final${last.unlockedBoss ? ` · ${CLUBS[last.opp].club} unlocked.` : '.'}`,
    };
  }
  if (last.unlockedCrown || (s.stage === 'cup' && s.cup?.round === 0 && !s.cup.out)) {
    const moveNote = s.movement?.playerPromoted ? ' · Promoted to Premier Division!' : '';
    return rank === 1
      ? { hed: `${me} CLINCH ${div.name.toUpperCase()} TITLE`, deck: `Finished 1st (${row.w}W–${row.l}L, ${gdStr} GD)${moveNote} · Car Cup knockout begins next.` }
      : { hed: `${me} QUALIFY FOR THE CAR CUP`, deck: `Finished ${ord(rank)} (${row.w}W–${row.l}L, ${gdStr} GD)${moveNote} · Car Cup knockout begins next.` };
  }
  if (s.cup?.out) {
    return {
      hed: `CUP RUN OVER FOR ${me}`,
      deck: `Beaten ${score} by ${CLUBS[last.opp].club} in ${last.title}.`,
    };
  }
  if (s.stage === 'done') {
    const dropNote = s.movement?.playerRelegated ? ' · Relegated to Sunday League.' : '';
    return {
      hed: `${me} FINISH ${ord(rank).toUpperCase()} IN ${div.name.toUpperCase()}`,
      deck: `${row.w}W–${row.l}L (${row.pts} pts, ${gdStr} GD) across ${s.rounds.length} matches.${dropNote}`,
    };
  }
  let hed;
  if (last.won) {
    if (last.ga === 0) hed = `${me} KEEP IT SHUT IN ${score} WIN OVER ${opp}`;
    else if (last.gf - last.ga === 1) hed = `${me} EDGE ${opp} ${score}`;
    else if (rank === 1 && s.stage === 'league') hed = `${me} TOP OF THE LEAGUE AFTER ${score} WIN`;
    else hed = `${me} SEE OFF ${opp} ${score}`;
  } else {
    if (last.ga - last.gf === 1) hed = `${me} PIPPED ${score} BY ${opp}`;
    else if (last.gf === 0) hed = `FRUSTRATION FOR ${me} IN ${score} DEFEAT`;
    else hed = `${opp} TOO STRONG FOR ${me} (${score})`;
  }
  const deck = s.stage === 'cup'
    ? `${last.title} · Car Cup Round ${s.cup.round + 1} up next.`
    : `${ord(rank)} in ${div.name} · ${row.w}W–${row.l}L · ${row.pts} pts (${gdStr} GD).`;
  return { hed, deck };
}

function seasonHub(page = paperPage) {
  if (!season) return seasonSetup();
  paperPage = page === 2 ? 2 : page ? 1 : 0;
  setPhase('menu', { scored: true }); paused = false; overlayOpen = false; inSeason = false;
  const div = DIVISIONS[season.division] || DIVISIONS.sunday;
  const otherDiv = DIVISIONS[season.otherDivision] || (div.id === 'premier' ? DIVISIONS.sunday : DIVISIONS.premier);
  const stand = sortedTable(season);
  const otherStand = sortedOtherTable(season);
  const rank = playerRank(season);
  const fx = nextFixture(season);
  const myClub = CLUBS[season.club];
  const { hed, deck } = paperHeadline(season, rank);
  const last = season.lastResult;

  const hubTitle = season.stage === 'cup' ? 'The Car Cup' : div.name;
  const edition = season.stage === 'cup'
    ? `Round ${season.cup.round + 1} of 3`
    : season.stage === 'done'
      ? 'Season complete'
      : `Round ${season.round + 1} of ${season.rounds.length}`;

  const unlockNote = last?.unlockedCrown
    ? `<p class="notice good"><b>${div.name} Champions</b> Crown unlocked for ${myClub.club}.</p>`
    : last?.unlockedBoss
      ? `<p class="notice good"><b>Car Cup Champions</b> ${CLUBS[last.unlockedBoss].club} unlocked.</p>`
      : '';

  const moveNote = season.movement
    ? `<p class="notice${season.movement.playerPromoted ? ' good' : ''}"><b>Promotion &amp; Relegation</b> Up to Premier: ${season.movement.promoted.map(k => CLUBS[k].club).join(', ')} · Down to Sunday League: ${season.movement.relegated.map(k => CLUBS[k].club).join(', ')}.</p>`
    : '';

  const reportStrip = last
    ? `<div class="hub-strip"><span class="hub-hed">${hed}</span>${seasonGoalClip ? `<button id="watchgoal">Watch goal</button>` : ''}</div>`
    : '';

  const photoBody = seasonPhoto
    ? `<img src="${seasonPhoto.url}" alt="Matchday goal still">`
    : `<canvas class="face" data-club="${season.club}" data-c="${myClub.c}" data-d="${myClub.d}"></canvas>`;
  const photoCap = seasonPhoto
    ? `<span>${seasonPhoto.scorer} · ${seasonPhoto.score[0]}–${seasonPhoto.score[1]}</span>${seasonGoalClip ? `<button id="watchgoal2">Watch goal</button>` : ''}`
    : last
      ? `<span>${last.won ? 'Win' : 'Loss'} ${last.gf}–${last.ga} vs ${CLUBS[last.opp].club}</span>${seasonGoalClip ? `<button id="watchgoal2">Watch goal</button>` : ''}`
      : `<span>${myClub.club} · ${myClub.name}</span>`;

  let ticketHtml = '';
  if (fx) {
    const hc = CLUBS[fx.home], ac = CLUBS[fx.away];
    const pitchName = (fx.venue || (fx.isCup ? 'stadium' : 'park')) === 'stadium' ? 'Stadium' : 'Local Park';
    ticketHtml = `<div class="ticket${fx.isBoss ? ' boss' : ''}">
      <span class="ticket-kicker">${fx.title} · ${pitchName} · ${BOTS[fx.difficulty].name} CPU</span>
      <div class="ticket-match">
        <div class="ticket-side">${clubBadge(fx.home, hc.c, hc.d)}<b>${hc.club}</b><small class="style-tag">${hc.style}</small></div>
        <span class="ticket-vs">vs</span>
        <div class="ticket-side">${clubBadge(fx.away, ac.c, ac.d)}<b>${ac.club}</b><small class="style-tag">${ac.style}</small></div>
      </div>
      <button class="main" id="kickoff">${season.live ? 'Continue match' : 'Kick off'}</button>
    </div>`;
  } else {
    const titleTxt = season.cup?.won ? 'Car Cup Champions' : season.cup?.out ? `Out in Cup Round ${season.cup.round + 1}` : `Finished ${ord(rank)}`;
    ticketHtml = `<div class="ticket">
      <span class="ticket-kicker">Season Complete</span>
      <div class="ticket-match">
        <div class="ticket-side" style="grid-column:1/-1">${clubBadge(season.club, myClub.c, myClub.d)}<b>${titleTxt}</b></div>
      </div>
      <p class="ticket-sub">${myClub.club} · ${season.table[season.club].w}W–${season.table[season.club].l}L in ${div.name}</p>
      <button class="main" id="newseason">New season</button>
    </div>`;
  }

  const eloMap = { ...defaultElo(), ...(career.elo || {}) };
  const renderTable = (rows, divMeta, highlightMe) => `<div class="ltable"><div class="lrow head"><span>#</span><span>${divMeta.name}</span><span>P</span><span>W</span><span>GD</span><span>xG</span><span>Elo</span><span>Pts</span></div>${
    rows.map((r, i) => {
      const c = CLUBS[r.club];
      const isPromo = divMeta.promote > 0 && i < divMeta.promote;
      const isReleg = divMeta.relegate > 0 && i >= rows.length - divMeta.relegate;
      const cls = [highlightMe && r.club === season.club ? 'me' : '', i === 0 ? 'top1' : isPromo ? 'promo' : i < 3 ? 'top3' : '', isReleg ? 'releg' : ''].filter(Boolean).join(' ');
      const xg = Number.isFinite(r.xg) ? r.xg : 0;
      const xga = Number.isFinite(r.xga) ? r.xga : 0;
      const elo = eloMap[r.club] ?? ELO_MEAN;
      const tip = `${c.club}|${c.style} · ${c.name} · ${r.gf}–${r.ga} G · ${xg.toFixed(1)}–${xga.toFixed(1)} xG · Elo ${elo}`;
      return `<div class="lrow ${cls}"><span>${i + 1}</span><span class="cname" data-tip="${tip}">${clubBadge(r.club, c.c, c.d, true)}<b>${c.club}</b></span><span>${r.p}</span><span>${r.w}</span><span>${r.gd > 0 ? '+' + r.gd : r.gd}</span><span>${r.p ? xg.toFixed(1) : '–'}</span><span class="lelo">${elo}</span><b>${r.pts}</b></div>`;
    }).join('')
  }</div>`;

  const tableHtml = renderTable(stand, div, true);
  const otherTableHtml = otherStand.length ? renderTable(otherStand, otherDiv, false) : '<p class="muted">No second division in this save.</p>';

  const cupHtml = season.cup ? `<div class="cupladder"><h3>The Car Cup</h3>${
    season.cup.opps.map((oppId, idx) => {
      const oc = CLUBS[oppId];
      const labels = season.cup.labels || ['Round 1 · vs 3rd', 'Semi-Final · vs 2nd', 'Final · Cup Boss'];
      const done = season.cup.won || idx < season.cup.round;
      const lostHere = season.cup.out && idx === season.cup.round;
      const cur = season.stage === 'cup' && idx === season.cup.round;
      const state = done ? '✓' : lostHere ? '✕' : cur ? 'Next' : '';
      return `<div class="cupstep${cur ? ' cur' : ''}${done ? ' won' : ''}${lostHere ? ' lost' : ''}">
        <span class="cstep-lbl">${labels[idx]}</span>
        <span class="cname" data-tip="${oc.club}|${oc.style} · ${oc.name}">${clubBadge(oppId, oc.c, oc.d, true)}<b>${oc.club}</b></span>
        <span class="cstep-st">${state}</span>
      </div>`;
    }).join('')
  }</div>` : '';

  const curFixtures = season.stage === 'league' && season.rounds[season.round] ? season.rounds[season.round] : null;
  const fixRow = (h, a, mid) => {
    const hc = CLUBS[h], ac = CLUBS[a], mine = h === season.club || a === season.club;
    return `<div class="rfix-row${mine ? ' me' : ''}">
      <span class="rfix-side">${clubBadge(h, hc.c, hc.d, true)}<span>${hc.code}</span></span>
      <span class="rfix-mid">${mid}</span>
      <span class="rfix-side r"><span>${ac.code}</span>${clubBadge(a, ac.c, ac.d, true)}</span>
    </div>`;
  };
  const fixturesHtml = curFixtures
    ? `<div><h3 class="psec-title">Round ${season.round + 1} Fixtures</h3><div class="rfix">${curFixtures.map(([h, a]) => fixRow(h, a, 'vs')).join('')}</div></div>`
    : season.lastRound?.results?.length
      ? `<div><h3 class="psec-title">Round ${season.lastRound.round} Results</h3><div class="rfix">${season.lastRound.results.map(r => fixRow(r.home, r.away, `${r.hg}–${r.ag}`)).join('')}</div></div>`
      : '';

  const lastResultsHtml = curFixtures && season.lastRound?.results?.length
    ? `<div><h3 class="psec-title">Round ${season.lastRound.round} Results</h3><div class="rfix">${season.lastRound.results.map(r => fixRow(r.home, r.away, `${r.hg}–${r.ag}`)).join('')}</div></div>`
    : '';

  const topG = Math.max(0, ...season.squad.map(c => c.goals));
  const squadHtml = `<div class="squadbox"><h3>Squad Sheet</h3><div class="sgrid">${
    season.squad.map((c, i) => `<div class="scar${topG > 0 && c.goals === topG ? ' mvp' : ''}"><b>#${i + 1}</b><span>${c.goals}G · ${c.saves}S</span></div>`).join('')
  }</div></div>`;

  const leftOverview = season.stage === 'cup' || season.cup ? `${cupHtml}${tableHtml}` : tableHtml;
  const premTableHtml = div.id === 'premier' ? tableHtml : otherTableHtml;
  const sunTableHtml = div.id === 'premier' ? otherTableHtml : tableHtml;
  const abandonBtn = season.stage !== 'done' ? `<button id="abandon">Abandon</button>` : '';

  const bodyHtml = paperPage === 0
    ? `${reportStrip}<div class="hub-grid"><div class="hub-col">${leftOverview}</div><div class="hub-col">${ticketHtml}${squadHtml}</div></div>`
    : paperPage === 1
      ? `<div class="hub-grid">
          <div class="hub-col">${fixturesHtml}${lastResultsHtml}</div>
          <div class="hub-col">
            <div class="phead"><h3>${hed}</h3><p>${deck}</p></div>
            <div class="pphoto-box">
              <div class="pphoto-frame">${photoBody}</div>
              <div class="pphoto-cap">${photoCap}</div>
            </div>
          </div>
        </div>`
      : `<div class="hub-grid"><div class="hub-col">${premTableHtml}</div><div class="hub-col">${sunTableHtml}</div></div>`;

  menu(`<div class="pmast">
      <div class="pmast-brand"><h2>${hubTitle}</h2><span class="pmast-meta">${edition} · ${myClub.club}</span></div>
      <div class="pmast-nav">
        ${crownBtnHtml(season.club)}
        <button id="pg0" aria-pressed="${paperPage === 0}">Table</button>
        <button id="pg1" aria-pressed="${paperPage === 1}">Fixtures</button>
        ${otherStand.length ? `<button id="pg2" aria-pressed="${paperPage === 2}">${otherDiv.short}</button>` : ''}
      </div>
    </div>
    ${unlockNote}${moveNote}
    ${bodyHtml}
    <div class="pfoot">
      <button id="back">Main menu</button>
      ${abandonBtn}
    </div>`, 'paper');

  idleCars = [...$('#menu').querySelectorAll('canvas[data-club]')].map(c => {
    const k = c.dataset.club, p = makeIdlePreview(k, c.dataset.c, c.dataset.d, hatForClub(career, k));
    p.tick(c, .016, calm);
    return { c, p };
  });

  $('#pg0').onclick = () => { if (paperPage !== 0) { snd.ui('click'); seasonHub(0); } };
  $('#pg1').onclick = () => { if (paperPage !== 1) { snd.ui('click'); seasonHub(1); } };
  if ($('#pg2')) $('#pg2').onclick = () => { if (paperPage !== 2) { snd.ui('click'); seasonHub(2); } };

  const watchGoal = () => {
    if (!seasonGoalClip) return;
    snd.ui('click');
    close();
    replay(() => seasonHub(paperPage), seasonGoalClip, 'Matchday Highlight');
  };
  if ($('#watchgoal')) $('#watchgoal').onclick = watchGoal;
  if ($('#watchgoal2')) $('#watchgoal2').onclick = watchGoal;
  if ($('#kickoff')) $('#kickoff').onclick = () => { snd.ui('lock'); startSeasonMatch(); };
  if ($('#newseason')) $('#newseason').onclick = () => { snd.ui('click'); const prev = season?.club || set.side; season = null; saveSeason(null); pushProgress(); seasonPhoto = null; seasonGoalClip = null; seasonSetup(prev); };
  if ($('#abandon')) $('#abandon').onclick = () => { snd.ui('click'); season = null; saveSeason(null); pushProgress(); seasonPhoto = null; seasonGoalClip = null; seasonSetup(); };
  if ($('#crownbtn')) $('#crownbtn').onclick = () => {
    snd.ui('click');
    career.hat = career.hat === 'crown' ? null : 'crown';
    saveCareer(career); pushProgress();
    seasonHub(paperPage);
  };
  $('#back').onclick = () => { snd.ui('click'); title(); };
}

function settingsModal(back) {
  const touch = isTouch() || isPhoneSize();
  const curCarBtn = carBtnMode(), curBtnPos = btnPosMode();
  const sRow = (labelTxt, tip, html) => `<div class="setrow" data-tip="${tip}"><span class="setlbl">${labelTxt}</span>${html}</div>`;
  const chRow = (k, labelTxt, tip) => `<div class="volrow" data-tip="${tip}"><button data-chbtn="${k}">${set.ch[k] > 0 ? labelTxt : `${labelTxt} off`}</button><input type="range" data-ch="${k}" min="0" max="100" value="${Math.round(set.ch[k] * 100)}" aria-label="${labelTxt} volume"><output data-chout="${k}">${Math.round(set.ch[k] * 100)}%</output></div>`;
  const platformRows = touch
    ? `${sRow('Buttons', 'Action buttons|Place Ready and power-up buttons on the sides or bottom corners.', opts('btnPos', [['side', 'Sides'], ['bottom', 'Bottom']], curBtnPos))}
       ${sRow('Next car', 'Next car button|Quick-cycle thumb button for unaimed cars.', opts('carBtn', [['off', 'Off'], ['left', 'Left'], ['right', 'Right']], curCarBtn))}`
    : '';

  menu(`<h2>Settings</h2>
    <div class="setgrid">
      <div class="setcol">
        <h3>Controls</h3>
        ${sRow('Aiming', 'Aiming style|Drag: pull arrow from car (double-tap to clear). Click: pick car, then click target.', opts('aim', [['drag', 'Drag'], ['click', 'Click']]))}
        ${sRow('Aim guide', 'Aim arrow style|Arrow: classic bold arrow. Slim: skinnier arrow. Line: plain pulsing line with no arrowhead.', opts('arrow', [['arrow', 'Arrow'], ['slim', 'Slim'], ['line', 'Line']]))}
        ${platformRows}
        <h3 class="setgap">Match &amp; Display</h3>
        ${sRow('Lighting', 'Stadium lighting|Switch between Afternoon sun and Floodlit night.', opts('light', Object.entries(LIGHTS).map(([k, l]) => [k, l.name])))}
        ${sRow('Pitch', 'Default pitch|Where Quick Match and Training are played. Every pitch plays the same.', opts('venue', Object.entries(VENUES).map(([k, v]) => [k, v.name])))}
        ${sRow('Graphics', 'Graphics quality|Lower resolution and shadows to reduce heat and save battery on mobile or tablets.', opts('gfx', [['low', 'Low'], ['med', 'Med'], ['high', 'High']]))}
        ${sRow('Slow-mo', 'Dramatic slow-mo|Brief slow motion on near-goals, posts, and big hits.', opts('slowmo', [['on', 'On'], ['off', 'Off']]))}
        ${sRow('CPU clock', 'Solo turn clock|Optional 15-second turn timer when playing against CPU.', opts('soloClock', [['off', 'Off'], ['on', '15s']]))}
        ${sRow('Items', 'Match items|Choose which power-ups can drop from supply crates.', `<button id="sitems" class="rowbtn">${itemsLabel()}</button>`)}
      </div>
      <div class="setcol">
        <h3>Audio</h3>
        <div class="volrow" data-tip="Master volume|Overall game volume. Click the button to mute all audio."><button id="smute">${snd.on ? 'Master' : 'Muted'}</button><input id="svol" type="range" min="0" max="100" value="${Math.round(set.vol * 100)}" aria-label="Master volume"><output id="svolout">${Math.round(set.vol * 100)}%</output></div>
        ${chRow('sfx', 'Effects', 'Sound effects|Kicks, car crashes, posts, whistle, and power-ups.')}
        ${chRow('engine', 'Engines', 'Engine sounds|Launches and driving for both clubs.')}
        ${chRow('crowd', 'Crowd', 'Crowd|Stadium noise, drums and chants, cheers, and gasps on near misses.')}
        ${chRow('ui', 'UI', 'Menu & UI sounds|Clicks, lock-in chimes, and countdown ticks.')}
      </div>
    </div>
    <div class="acts end"><button id="done">Done</button></div>`, 'settings', back);
  choices((s, k) => {
    if (s === 'light') stage.setLight(k);
    if (s === 'gfx') stage.setQuality(k);
    if (s === 'venue') setVenue(k);
    if (s === 'carBtn' || s === 'btnPos' || s === 'soloClock') { bars = null; hud(); }
  });
  $('#menu').querySelectorAll('[data-rot]').forEach(b => b.onclick = () => {
    snd.ui('click'); set.turned = b.dataset.rot === '1'; drop(); save();
    $('#menu').querySelectorAll('[data-rot]').forEach(o => o.setAttribute('aria-pressed', o === b));
  });
  $('#svol').oninput = e => {
    const v = Number(e.target.value) / 100;
    set.vol = v; snd.volume = v;
    if (v > 0 && set.muted) { set.muted = false; snd.setMute(false); $('#smute').textContent = 'Master'; }
    $('#svolout').textContent = `${e.target.value}%`;
    save(); tools();
  };
  $('#smute').onclick = () => {
    snd.wake(); set.muted = !set.muted; snd.setMute(set.muted); save(); tools();
    $('#smute').textContent = snd.on ? 'Master' : 'Muted';
    if (snd.on) snd.ui('click');
  };
  const chLabels = { sfx: 'Effects', engine: 'Engines', crowd: 'Crowd', ui: 'UI' };
  const syncCh = k => {
    const pct = Math.round(set.ch[k] * 100);
    const inp = $(`[data-ch="${k}"]`), out = $(`[data-chout="${k}"]`), btn = $(`[data-chbtn="${k}"]`);
    if (inp) inp.value = pct;
    if (out) out.textContent = `${pct}%`;
    if (btn) btn.textContent = pct > 0 ? chLabels[k] : `${chLabels[k]} off`;
  };
  $('#menu').querySelectorAll('[data-ch]').forEach(inp => inp.oninput = e => {
    const k = e.target.dataset.ch;
    set.ch[k] = Number(e.target.value) / 100;
    snd.setChannels(set.ch); save(); syncCh(k);
  });
  $('#menu').querySelectorAll('[data-chbtn]').forEach(btn => btn.onclick = () => {
    snd.wake(); const k = btn.dataset.chbtn;
    set.ch[k] = set.ch[k] > 0 ? 0 : 1;
    snd.setChannels(set.ch); save(); syncCh(k);
    if (set.ch[k] > 0) snd.ui('click');
  });
  $('#sitems').onclick = () => { snd.ui('click'); itemsModal(() => settingsModal(back)); };
  $('#done').onclick = () => { snd.ui('click'); back(); };
}

function itemsModal(back, netRoom = false) {
  const readOnly = netRoom && online() && !net.isHost;
  const groups = [
    ['field', 'Pitch items', ALL_POWER_KEYS.filter(k => POWERS[k].use === 'field')],
    ['bobble', 'Car items', ALL_POWER_KEYS.filter(k => POWERS[k].use === 'bobble')],
    ['now', 'Match items', ALL_POWER_KEYS.filter(k => POWERS[k].use === 'now')],
  ];
  const curOn = () => {
    if (netRoom && online()) return new Set(Array.isArray(net.room?.pool) ? net.room.pool : ALL_POWER_KEYS);
    return new Set(ALL_POWER_KEYS.filter(k => !set.offItems.includes(k)));
  };
  let enabled = curOn();
  const commit = () => {
    if (readOnly) return;
    const off = ALL_POWER_KEYS.filter(k => !enabled.has(k));
    const pool = off.length ? ALL_POWER_KEYS.filter(k => enabled.has(k)) : null;
    if (netRoom && online()) {
      if (net.isHost) net.send({ type: 'pool', pool });
    } else {
      set.offItems = off;
      save();
      if (m && !online() && !training) m.pool = activePool();
    }
    sync();
  };
  const sync = () => {
    const n = enabled.size;
    $('#icount').textContent = n === 0 ? 'No crates will drop' : `${n} / ${ALL_POWER_KEYS.length} enabled`;
    $('#menu').querySelectorAll('[data-ik]').forEach(b => b.setAttribute('aria-pressed', enabled.has(b.dataset.ik)));
    for (const [gid, , keys] of groups) {
      const btn = $(`[data-ig="${gid}"]`);
      if (btn) btn.textContent = keys.every(k => enabled.has(k)) ? 'None' : 'All';
    }
  };
  const body = groups.map(([gid, title, keys]) => `<section class="igroup">
    <div class="ighead"><h3>${title}</h3>${readOnly ? '' : `<button data-ig="${gid}">None</button>`}</div>
    <div class="igrid">${keys.map(k => `<button class="ibtn" data-ik="${k}" aria-pressed="${enabled.has(k)}"${readOnly ? ' aria-disabled="true"' : ''} data-tip="${POWERS[k].name}|${POWERS[k].text}">${icon(k)}<span>${POWERS[k].name}</span></button>`).join('')}</div>
  </section>`).join('');
  const tools = readOnly
    ? `<span class="icount" id="icount"></span><span class="muted">Host controls</span>`
    : `<span class="icount" id="icount"></span><button id="iall">All on</button><button id="inone">All off</button>`;
  menu(`<div class="ihead"><h2>Match Items</h2><div class="itools">${tools}</div></div>
    ${body}
    <div class="acts end"><button id="done">${readOnly ? 'Close' : 'Done'}</button></div>`, 'items', back);
  sync();
  if (!readOnly) {
    $('#menu').querySelectorAll('[data-ik]').forEach(b => b.onclick = () => {
      snd.ui('click');
      const k = b.dataset.ik;
      if (enabled.has(k)) enabled.delete(k); else enabled.add(k);
      commit();
    });
    $('#menu').querySelectorAll('[data-ig]').forEach(b => b.onclick = () => {
      snd.ui('click');
      const keys = groups.find(([gid]) => gid === b.dataset.ig)[2];
      const allOn = keys.every(k => enabled.has(k));
      for (const k of keys) { if (allOn) enabled.delete(k); else enabled.add(k); }
      commit();
    });
    $('#iall').onclick = () => { snd.ui('click'); enabled = new Set(ALL_POWER_KEYS); commit(); };
    $('#inone').onclick = () => { snd.ui('click'); enabled = new Set(); commit(); };
  }
  $('#done').onclick = () => { snd.ui('click'); back(); };
}

// --- Training: one screen to set things up, try a shot, and put it all back for another go. Offline, no score, no clock.
const TRAIN_PRESETS = {
  kickoff: { name: 'Kick-off', opp: true },
  straight: { name: 'Straight Shot', opp: false, ball: [40, 0], cars: [[-90, 0], [-255, -130], [-255, 0], [-255, 130]] },
  cut: { name: 'Cut / Slice Shot', opp: false, ball: [105, -20], cars: [[-15, 70], [-255, -130], [-255, 0], [-255, 130]] },
  long: { name: 'Long Shot', opp: false, ball: [0, 0], cars: [[-245, 30], [-280, -135], [-280, 0], [-280, 135]] },
  bank: { name: 'Wall / Corner Bank', opp: false, ball: [185, -135], cars: [[55, -75], [-255, -130], [-255, 0], [-255, 130]] },
  pack: { name: 'Tight Pack', opp: true, ball: [120, 0], cars: [[25, -45], [25, 45], [-220, -90], [-220, 90]], foes: [[210, -38], [210, 38], [285, -125], [285, 125]] },
};
function applyTrainPreset(id) {
  const p = TRAIN_PRESETS[id] || TRAIN_PRESETS.kickoff;
  if (!training) return;
  training.preset = id in TRAIN_PRESETS ? id : 'kickoff';
  then = null; wait = 0; asked++; placing = false; spot = null; m.hand[0] = null;
  if (training.bench) { m.bobbles.push(...training.bench); training.bench = null; }
  m.clearTurn();
  m.kickoff('forward', 'zone');
  if (p.ball) { [m.ball.x, m.ball.y] = p.ball; m.ball.vx = m.ball.vy = m.ball.vz = m.ball.z = m.ball.spin = 0; }
  if (p.cars) p.cars.forEach(([x, y], i) => { const b = m.bobbles[i]; if (b) { b.x = x; b.y = y; b.vx = b.vy = b.vz = b.z = 0; } });
  if (p.foes) p.foes.forEach(([x, y], i) => { const b = m.bobbles[4 + i]; if (b) { b.x = x; b.y = y; b.vx = b.vy = b.vz = b.z = 0; } });
  if (!p.opp) training.bench = m.bobbles.splice(4);
  m.resize(); m.separate(); fresh();
  training.base = { m: m.clone(), plans: [[], []], bench: training.bench?.map(b => ({ ...b })) || null };
  $('#shout').replaceChildren();
  trainPlan();
  if (p.cars) { sel = m.bobbles[0]; hud(); }
}
function startTraining() {
  setVenue(set.venue); challenge = null;
  offSeat = 0; training = { tool: 'aim', line: true, boxes: false, preset: 'kickoff', bench: null, base: null }; inSeason = false; activeFx = null;
  kitPrefs = [0, 0]; myCars = [0, 1, 2, 3]; kinds = [set.side, set.oppSide]; names = ['You', 'Opponents']; atk = 0;
  m = new Match('qualifier', 1); matchCarStats = Array.from({ length: 4 }, () => ({ goals: 0, saves: 0 })); setPhase('menu', { scored: true }); paused = false; overlayOpen = false; formChoices = null; boxAges = {}; snap = null; foePlan = foePromise = null;
  initLog(); listen(); repair(); m.kickoff('forward', 'zone'); fresh(); setupBoard(); snd.setAmbient(true); close();
  training.base = { m: m.clone(), plans: [[], []], bench: null };
  trainPlan();
}
function trainPlan() { m.scored = null; plans = [[], []]; pre = []; aim(0); }
function trainOver() {
  const goal = m.scored; setPhase('rest', { scored: goal !== null }); pendingSave = null; drama = { onTarget: false, eta: 9, side: 0, postSoon: false }; tension = 0; hud();
  if (goal === null) { m.settle(); m.ball.loose = false; m.separate(); later(.15, trainPlan); return; }
  shout('Goal!', goal, true); snd.goal(kinds[goal]); shake = calm ? 0 : 7; flash = calm ? 0 : .25; puff(m.ball.x, m.ball.y, 20, [T(goal).c, '#ebede9', '#e8c170'], 40, 240); later(1.8, resetSetup);
}
// Every car, the ball, every piece and the arrows, exactly as they were when Ready was last pressed.
function resetSetup() {
  if (!training?.base || paused) return; const { m: was, plans: p, bench } = training.base;
  then = null; wait = 0; asked++; m = was.clone(); training.bench = bench?.map(b => ({ ...b })) || null; listen(); repair(); fresh(); plans = p.map(side => side.map(v => v && [...v])); $('#shout').replaceChildren(); aim(0);
}
function trainOpponents() {
  if (training.bench) { m.bobbles.push(...training.bench); training.bench = null; m.resize(); } else training.bench = m.bobbles.splice(4);
  fresh(); aim(0);
}
function trainClear() { if (training.bench) m.bobbles.push(...training.bench); m.clearTurn(); if (training.bench) m.bobbles.splice(4); m.hand[0] = null; placing = false; spot = null; hud(); }
function trainPick(k) {
  if (phase !== 'plan' || paused) return; if (undo) drop();
  if (placing && m.hand[0] === k) { placing = false; spot = null; m.hand[0] = null; snd.ui('cancel'); hud(); return; }
  placing = false; spot = null; m.hand[0] = k; usePower(); hud();
}
function trainBar() {
  const el = $('#trainbar'); el.hidden = !training || paused; if (!training) return;
  if (!el.childElementCount) {
    const btn = (id, text, tip) => `<button data-t="${id}" data-tip="${text}|${tip}">${text}</button>`;
    const presets = Object.entries(TRAIN_PRESETS).map(([k, p]) => `<option value="${k}">${p.name}</option>`).join('');
    el.innerHTML = `<div class="ttools">${btn('aim', 'Aim', 'Drag from your cars to aim. Right-click + drag moves any car, ball, or piece.')}${btn('move', 'Move', 'Left-click drag any car, ball, or piece (or right-click drag anytime in Aim mode).')}<i></i>${btn('cam', 'Top-Down', 'Switch between normal angled camera and flat top-down 2D view (C).')}${btn('boxes', 'Hitboxes', 'Show true collision circles, walls, and posts (H).')}${btn('line', 'Forecast', 'Dotted lines showing where the ball and your cars will go (F).')}${btn('opp', 'Opponents', 'Opponent cars on or off the pitch.')}<i></i><select id="tpreset" aria-label="Setup template" data-tip="Setup template|Load a ready-made drill to test aiming, slices, banks, or tight packs.">${presets}</select>${btn('clear', 'Clear Items', 'Takes every power-up off the pitch and the cars.')}${btn('reset', 'Reset (R)', 'Puts everything back to how it was before your last launch (R).')}</div>
      <div class="tpowers">${Object.entries(POWERS).map(([k, p]) => `<button data-p="${k}" aria-label="${p.name}" data-tip="${p.name}|${p.text}">${icon(k)}</button>`).join('')}</div>`;
    el.onclick = e => {
      const b = e.target.closest('button'); if (!b || !training) return; snd.wake(); const { t, p } = b.dataset; if (p) return trainPick(p);
      if (t === 'reset') { snd.ui('click'); return resetSetup(); }
      if (t === 'line') { training.line = !training.line; snd.ui('click'); return hud(); }
      if (t === 'boxes') { training.boxes = !training.boxes; snd.ui('click'); return hud(); }
      if (t === 'cam') { stage.setTopDown(!stage.topDown); $('#tune [data-c=topdown]')?.setAttribute('aria-pressed', stage.topDown); snd.ui('click'); return hud(); }
      if (phase !== 'plan') return;
      snd.ui('click'); if (undo) drop();
      if (t === 'aim' || t === 'move') { training.tool = t; placing = false; spot = null; m.hand[0] = null; if (t === 'move') sel = null; }
      if (t === 'opp') trainOpponents();
      if (t === 'clear') trainClear();
      hud();
    };
    el.onchange = e => {
      if (e.target.id === 'tpreset' && training) {
        snd.wake(); snd.ui('click');
        applyTrainPreset(e.target.value);
        e.target.blur();
      }
    };
  }
  const on = phase === 'plan', lit = { aim: training.tool === 'aim', move: training.tool === 'move', cam: stage.topDown, boxes: training.boxes, line: training.line, opp: !training.bench };
  const ps = el.querySelector('#tpreset');
  if (ps) { ps.value = training.preset || 'kickoff'; ps.disabled = !on; }
  for (const b of el.querySelectorAll('button')) {
    const { t, p } = b.dataset;
    b.disabled = t === 'reset' ? !training.base : (t !== 'line' && t !== 'boxes' && t !== 'cam') && !on;
    if (p) b.setAttribute('aria-pressed', !!(placing && m.hand[0] === p));
    else if (t in lit) b.setAttribute('aria-pressed', lit[t]);
  }
}
// What a press in Training picks up: anything under Move or right-click drag, only the ball under left-click Aim. Returns a drag, or null to aim as usual.
function trainGrab(e, forceMove = false) {
  const move = forceMove || training.tool === 'move';
  const [x, y] = stage.world(e, 8), far = b => Math.hypot(b.x - x, b.y - y), b = m.all.reduce((p, q) => far(q) < far(p) ? q : p), reach = e.pointerType === 'mouse' ? 28 : 40;
  if (far(b) < reach && (move || b.ball)) return { b, id: e.pointerId, shift: true, ox: b.x - x, oy: b.y - y };
  if (!move) return null;
  const f = m.fields.find(f => far(f) < PIECE[f.kind].r); return f ? { b: f, id: e.pointerId, shift: true, piece: true, ox: f.x - x, oy: f.y - y, from: [f.x, f.y] } : null;
}
function trainDrop(d) {
  if (d.piece) { const rest = m.fields.filter(f => f !== d.b), all = m.fields; m.fields = rest; const ok = m.canPlace(d.b.kind, d.b.x, d.b.y, d.b.a); m.fields = all; if (!ok) { [d.b.x, d.b.y] = d.from; snd.ui('cancel'); } }
  else m.separate();
}

// --- Tutorial: a real first-to-2 match against Barry with a guide on top (src/tutorial.js). Never counts towards any record.
function startTutorial() {
  setVenue(set.venue); training = challenge = null; tutorial = new Tutorial(); inSeason = false; activeFx = null;
  setPhase('menu', { scored: true }); paused = false; overlayOpen = false; formChoices = null; asked++; foeAsk++; boxAges = {}; snap = null; foePlan = foePromise = null; latePowers = []; $('#shout').replaceChildren();
  offSeat = 0; kitPrefs = [0, 0]; myCars = [0, 1, 2, 3]; kinds = [set.side, set.oppSide]; names = ['You', 'Barry']; atk = 0; formSecond = null;
  m = new Match('tutorial', Math.random() * 2 ** 32, activePool()); matchCarStats = Array.from({ length: 4 }, () => ({ goals: 0, saves: 0 }));
  initLog(); listen(); repair(); forms = lineUp(atk); m.kickoff(...forms); fresh(); setupBoard(); snd.setAmbient(true); kickoffPlay();
}

// --- Set Pieces: hand-made puzzles from challenges.js. Same pitch, cars and items; no clock, no crates, and the other side only makes scripted moves.
function challengesMenu() {
  setPhase('menu', { scored: true }); paused = false; overlayOpen = false; m = null; challenge = null; snd.setAmbient(false); $('#shout').replaceChildren();
  const beaten = CHALLENGES.filter(c => setPieces.done[c.id]).length;
  menu(`<div class="lhead"><h2>Set Pieces</h2><span class="icount">${beaten} / ${CHALLENGES.length} done</span></div>
    <p class="lead">One or two turns to pull each one off. Try as often as you like.</p>
    <div class="cgrid">${CHALLENGES.map((c, i) => `<button data-ch="${c.id}" class="${setPieces.done[c.id] ? 'done' : ''}"><i>${setPieces.done[c.id] ? '✓' : i + 1}</i><span><b>${c.name}</b><small>${c.brief}</small></span></button>`).join('')}</div>
    <div class="acts end"><button id="back">Back</button></div>`, 'challenges', title);
  $('#menu').querySelectorAll('[data-ch]').forEach(b => b.onclick = () => { snd.ui('lock'); startChallenge(CHALLENGES.find(c => c.id === b.dataset.ch)); });
  $('#back').onclick = () => { snd.ui('click'); title(); };
}
// again: another go at the same one, so last time's first arrows are still there to tweak.
function startChallenge(ch, again = false) {
  const old = again && challenge?.ch === ch ? challenge : null;
  inSeason = false; activeFx = null; training = null; setPhase('menu', { scored: true }); paused = false; overlayOpen = false; formChoices = null; asked++; boxAges = {}; snap = null; foePlan = foePromise = null;
  challenge = { ch, turn: 1, tracker: track(ch), first: old?.first || [], fails: old?.fails || 0 };
  offSeat = 0; kitPrefs = [0, 0]; myCars = [0, 1, 2, 3]; kinds = [...ch.clubs]; names = ['You', 'Opponents']; atk = 0;
  matchCarStats = Array.from({ length: 4 }, () => ({ goals: 0, saves: 0 })); setVenue('stadium');
  m = buildChallenge(ch); initLog(); listen(); repair(); fresh(); setupBoard(); snd.setAmbient(true); close(); challengePlan(challenge.first);
}
function challengePlan(arrows = []) { plans = [arrows.map(p => p && [...p]), rivalPlan(challenge.ch, challenge.turn).map(p => p || undefined)]; pre = []; aim(0); }
function challengeOver() {
  const { ch, turn, tracker } = challenge, goal = m.scored, verdict = judge(ch, m, turn, tracker);
  setPhase('rest', { scored: goal !== null || verdict !== 'next' }); pendingSave = null; drama = { onTarget: false, eta: 9, side: 0, postSoon: false }; tension = 0; hud();
  if (verdict === 'next') { later(.5, () => { nextChallengeTurn(ch, m, ++challenge.turn); challengePlan(); }); return; }
  const won = verdict === 'won';
  if (goal !== null) { snd.goal(kinds[goal]); shake = calm ? 0 : 7; flash = calm ? 0 : .25; puff(m.ball.x, m.ball.y, 20, [T(goal).c, '#ebede9', '#e8c170'], 40, 240); }
  shout(won ? goal === null ? 'Saved!' : 'Nailed it!' : goal === 0 ? ch.missed || 'Not like that' : goal === 1 ? 'Wrong net' : 'Not this time', won ? 0 : undefined, true);
  if (won) later(1.7, () => challengeWon(ch, turn)); else { challenge.fails++; later(goal === null ? 1.1 : 1.8, () => { $('#shout').replaceChildren(); startChallenge(ch, true); }); }
}
function challengeWon(ch, turns) {
  const first = markChallenge(setPieces, ch.id, turns), next = CHALLENGES[CHALLENGES.indexOf(ch) + 1];
  unlocks = first ? recordEvent({ id: newId(), type: 'challenge', challenge: ch.id, turns }) : [];
  setPhase('menu', { scored: true }); $('#shout').replaceChildren();
  menu(`<h2><small>Set piece complete</small>${ch.name}</h2><p>${CHALLENGES.filter(c => setPieces.done[c.id]).length} of ${CHALLENGES.length} done.</p>${unlockHtml()}
    <div class="acts"><button id="all">All set pieces</button><button id="redo">Play again</button>${next ? '<button class="main" id="next">Next</button>' : ''}</div>`, 'end');
  $('#all').onclick = () => { snd.ui('click'); challengesMenu(); };
  $('#redo').onclick = () => { snd.ui('click'); startChallenge(ch); };
  if (next) $('#next').onclick = () => { snd.ui('lock'); startChallenge(next); };
}

function rulesModal(back) {
  menu(`<h2>How to Play</h2>
    <p>Aim your cars, then both teams launch at once. Changed your mind? Press Ready again before the other side locks in. On touch, drag again to continue from your current arrow; double-tap anywhere or pull back to the car to clear it. You can also pre-aim cars that stop moving during a turn.</p>
    <p>Drive into a supply crate on the halfway line to win a power-up (up to two crates can sit on the pitch at once).</p>
    <dl>${Object.entries(POWERS).map(([k, p]) => `<div>${icon(k)}<dt>${p.name}</dt><dd>${p.text}</dd></div>`).join('')}</dl>
    <div class="acts end"><button id="done">Back</button></div>`, 'rules', back);
  $('#done').onclick = () => { snd.ui('click'); back(); };
}

function pauseMenu() {
  if (!m || phase === 'menu') return;
  overlayOpen = true;
  if (!online()) paused = true;
  const restartBtn = challenge ? `<button id="pretry">Start again</button>` : !online() && !inSeason && !training ? `<button id="prestart">Restart match</button>` : '';
  const mainMenuBtn = inSeason ? `<button id="pmenu">Main menu (save match)</button>` : '';
  const leaveLabel = challenge ? 'All set pieces' : training ? 'Leave training' : tutorial ? 'Leave tutorial' : inSeason ? 'Abandon match (Forfeit)' : 'Back to lobby';
  const leaveCls = inSeason ? ' class="danger"' : '';
  const showLeave = !online() || net.isHost;
  const leaveBtn = showLeave ? `<button id="pleave"${leaveCls}>${leaveLabel}</button>` : '';
  const leaveRoomBtn = online() ? `<button class="danger" id="pleaveroom">Leave room</button>` : '';
  menu(`<h2>${challenge ? challenge.ch.name : training ? 'Training' : tutorial ? 'Tutorial' : online() ? 'Match Menu' : 'Match Paused'}</h2>${challenge ? `<p>${challenge.ch.brief}</p>` : ''}
    <div class="stack">
      <button class="main" id="presume">Resume</button>
      <button id="psettings">Settings</button>
      <button id="prules">How to Play</button>
      ${restartBtn}
      ${mainMenuBtn}
      ${leaveBtn}
      ${leaveRoomBtn}
    </div>`, 'pause', resumeMatch);
  $('#presume').onclick = () => { snd.ui('click'); resumeMatch(); };
  $('#psettings').onclick = () => { snd.ui('click'); settingsModal(pauseMenu); };
  $('#prules').onclick = () => { snd.ui('click'); rulesModal(pauseMenu); };
  if ($('#pretry')) $('#pretry').onclick = () => { snd.ui('click'); overlayOpen = false; paused = false; startChallenge(challenge.ch, true); };
  if ($('#prestart')) $('#prestart').onclick = () => { snd.ui('click'); overlayOpen = false; paused = false; if (tutorial) startTutorial(); else start(); };
  if ($('#pmenu')) $('#pmenu').onclick = () => {
    snd.ui('click');
    saveLiveSeason();
    paused = false; overlayOpen = false; snd.setAmbient(false);
    title();
  };
  if ($('#pleave')) $('#pleave').onclick = () => {
    snd.ui('click');
    if (inSeason) {
      menu(`<h2>Abandon Match?</h2><p>Leaving a League or Cup match counts as a 0–3 forfeit loss.</p>
        <div class="stack">
          <button class="main" id="pstay">Keep playing</button>
          <button class="danger" id="pforfeit">Forfeit match (0–3)</button>
        </div>`, 'pause', pauseMenu);
      $('#pstay').onclick = () => { snd.ui('click'); resumeMatch(); };
      $('#pforfeit').onclick = () => {
        snd.ui('click'); paused = false; overlayOpen = false; snd.setAmbient(false);
        if (!banked) { banked = true; bank(1 - offSeat, true); }
        inSeason = false; activeFx = null; seasonHub();
      };
      return;
    }
    paused = false; overlayOpen = false; snd.setAmbient(false);
    if (challenge) challengesMenu();
    else if (training || tutorial) title();
    else if (online()) net.send({ type: 'lobby' });
    else lobby();
  };
  if ($('#pleaveroom')) $('#pleaveroom').onclick = () => { snd.ui('click'); paused = false; overlayOpen = false; net.leave(); title(); };
}

function resumeMatch() {
  paused = false; overlayOpen = false; modalBack = null;
  if (phase === 'form') {
    if (formChoices) renderFormPicker(formChoices.t, formChoices.list);
    else pickForms(picking);
    return;
  }
  if (phase === 'pass') { showPassScreen(); return; }
  close(); hud();
}

function onlineMenu(prefill = '') {
  setPhase('menu', { scored: true }); paused = false; overlayOpen = false;
  const note = netNotice ? `<p class="notice">${netNotice}</p>` : '';
  menu(`<h2>Online Room</h2><p class="lead">Create a room and share the code, or join a friend's lobby.</p>${note}
    <div class="netform">
      <label>Your name<input id="pname" maxlength="16" value="${set.name.replace(/"/g, '')}" placeholder="Player"></label>
      <div class="netsplit">
        <div class="netbox">
          <h3>Host a match</h3>
          <p>Start a fresh room and pick your side.</p>
          <button class="main" id="create">Create room</button>
        </div>
        <div class="netbox">
          <h3>Join with code</h3>
          <input id="rcode" maxlength="4" value="${prefill.toUpperCase()}" placeholder="ABCD" autocomplete="off">
          <button class="main" id="join">Join room</button>
        </div>
      </div>
    </div>
    <div class="acts"><button id="back">Back</button></div>`, 'online');
  const getName = () => { const v = ($('#pname').value || '').trim() || 'Player'; set.name = v; save(); return v; };
  $('#create').onclick = async () => {
    snd.ui('click'); $('#create').disabled = true; netNotice = '';
    try { await net.create(getName(), set.side, set.mode, activePool(), set.venue); } catch (e) { netNotice = e.message; onlineMenu($('#rcode').value); }
  };
  $('#join').onclick = async () => {
    snd.ui('click');
    const code = ($('#rcode').value || '').trim().toUpperCase();
    if (code.length < 3) { netNotice = 'Enter a 4-letter room code'; onlineMenu(code); return; }
    $('#join').disabled = true; netNotice = '';
    try { await net.join(code, getName(), set.side); } catch (e) { netNotice = e.message; onlineMenu(code); }
  };
  $('#back').onclick = () => { snd.ui('click'); netNotice = ''; title(); };
}

function lobby() {
  setPhase('menu', { scored: true }); paused = false; overlayOpen = false; syncNetBanner();
  const isNet = online(), r = net.room, clubPool = playableClubs();
  if (!isNet && set.side === set.oppSide) set.oppSide = clubPool.find(k => k !== set.side);
  const clubs = isNet ? r.clubs : (offSeat === 1 ? [set.oppSide, set.side] : [set.side, set.oppSide]);
  const wantKits = isNet ? (r.kits || [0, 0]) : kitPrefs;
  const curMode = isNet ? r.mode : set.mode;
  const curBot = isNet ? r.bot : set.foe, curVenue = isNet ? r.venue : set.venue;
  const mySeat = isNet ? net.side : offSeat;
  const pLeft = isNet ? r.players.filter(p => p.seat === 0) : (offSeat === 0 ? [{ name: 'You', me: true }] : friend() ? [{ name: 'Player 1', me: true }] : []);
  const pRight = isNet ? r.players.filter(p => p.seat === 1) : (offSeat === 1 ? [{ name: 'You', me: true }] : friend() ? [{ name: 'Player 2', me: true }] : []);
  const bench = isNet ? r.players.filter(p => p.seat === -1) : [];
  const hasCpu = isNet ? (pLeft.length === 0 || pRight.length === 0) : !friend();

  const lobbyKits = resolveKits(clubs[0], clubs[1], wantKits, false);
  const clashPill = kitsClash(lobbyKits[0], lobbyKits[1]) ? `<span class="clash-pill">Kit clash · tap car for away kit</span>` : '';
  const sidePanel = (s, club, list) => {
    const C = SIDES[club] || SIDES.van, kit = lobbyKits[s];
    const tag = s === 0 ? 'Home · Left' : 'Away · Right';
    const isMine = isNet ? mySeat === s : (friend() || offSeat === s);
    const canPick = isNet ? (mySeat === s || net.isHost) : true;
    const cpuLabel = list.length === 0 && (isNet ? (pLeft.length + pRight.length > 0) : !friend())
      ? `${BOTS[curBot === 'friend' ? 'normal' : curBot].name} CPU`
      : '';
    const seatsHtml = list.length
      ? list.map((p, idx) => `<span class="pill${p.id === net.id || p.me ? ' me' : ''}">${p.name}${list.length === 2 ? ` · ${idx ? 'Cars 3-4' : 'Cars 1-2'}` : ''}${p.ready ? ' ✓' : ''}</span>`).join('')
      : (cpuLabel ? `<span class="pill empty">${cpuLabel}</span>` : '');
    const joinBtn = isNet
      ? (mySeat === s
          ? `<button class="seatbtn" data-seat="-1">Leave side</button>`
          : list.length < 2 ? `<button class="seatbtn" data-seat="${s}">${list.length === 1 ? 'Join co-op (2vCPU)' : `Join ${s ? 'Right' : 'Left'}`}</button>` : '')
      : (!friend() && offSeat !== s ? `<button class="seatbtn" data-seat="${s}">Switch to ${s ? 'Away' : 'Home'}</button>` : '');
    const gridHtml = clubGroupsHtml(k => {
      const item = SIDES[k], taken = k === clubs[1 - s];
      const pip = clubHasCrown(career, k) ? ' ♛' : '';
      return `<button class="cpick" data-pick="${s}" data-club="${k}" aria-pressed="${k === club}"${!canPick || taken ? ' disabled' : ''} data-tip="${item.club}|${item.style} · ${item.name} (${item.code})">${clubBadge(k, item.c, item.d, true)}<span>${item.code}${pip}</span></button>`;
    });
    return `<section class="side${isMine ? ' mine' : ''}" style="--c:${kit.c}">
      <header><span>${tag}</span><div class="slots">${seatsHtml}</div></header>
      <div class="show" style="--c:${kit.c}">
        ${clubBadge(club, C.c, C.d)}
        <canvas class="face${canPick ? ' pickable' : ''}" data-club="${club}" data-c="${kit.c}" data-d="${kit.d}"${canPick ? ` data-kit="${s}" data-tip="Switch kit|Tap to toggle between home and away colours."` : ''}></canvas>
        <div><b>${C.club}</b><i>${C.name} · ${C.style}${kit.isAway ? ' · Away kit' : ''}</i>${canPick ? `<small class="kithint">Tap car for ${kit.isAway ? 'home' : 'away'} kit</small>` : ''}</div>
      </div>
      ${gridHtml}
      ${joinBtn}
    </section>`;
  };

  const curPool = isNet ? (Array.isArray(r.pool) ? r.pool : null) : activePool();
  const itemsTip = isNet && !net.isHost
    ? 'Match items|View which power-ups are enabled for this room.'
    : 'Match items|Choose which power-ups can drop from supply crates.';
  const itemsBtn = `<button id="litems" data-tip="${itemsTip}">Items: ${itemsLabel(curPool)}</button>`;
  const head = isNet
    ? `<div class="lhead"><h2>Match Lobby</h2><div class="roombar">${crownBtnHtml()}${itemsBtn}<span class="code">Room <b>${r.code}</b></span><button id="copy">Copy link</button></div></div>`
    : `<div class="lhead"><h2>Match Lobby</h2><div class="modebar">${crownBtnHtml()}${itemsBtn}<button data-offmode="bot" aria-pressed="${!friend()}">vs CPU</button><button data-offmode="friend" aria-pressed="${friend()}">Local 2P</button></div></div>`;

  const note = netNotice ? `<p class="notice">${netNotice}</p>` : '';
  const matchTag = isNet
    ? (pLeft.length === 2 && pRight.length === 0 || pRight.length === 2 && pLeft.length === 0 ? '2vCPU Co-op' : pLeft.length > 0 && pRight.length > 0 ? `${pLeft.length}v${pRight.length} Online` : pLeft.length + pRight.length === 1 ? '1vCPU' : 'Pick a side to play')
    : '';

  const playersBar = isNet ? `<div class="bench"><b>Bench</b><div class="plist">${
    bench.length
      ? bench.map(p => `<span class="pill${p.id === net.id ? ' me' : ''}">${p.name}</span>`).join('')
      : `<span class="muted">Everyone seated</span>`
  }</div><span class="mtag">${matchTag}</span></div>` : '';

  const modeRow = isNet && !net.isHost
    ? `<p class="linfo">First to ${MODES[curMode].goals}${hasCpu ? ` · ${BOTS[curBot].name} CPU` : ''} · ${VENUES[curVenue]?.name || 'Stadium'} · Waiting for host</p>`
    : `<div class="lopts more"><fieldset><legend>Match length</legend><div class="row">${Object.entries(MODES).filter(([, q]) => !q.hidden).map(([k, q]) => `<button data-lmode="${k}" aria-pressed="${curMode === k}">First to ${q.goals}</button>`).join('')}</div></fieldset><fieldset><legend>Pitch</legend><div class="row">${Object.entries(VENUES).map(([k, v]) => `<button data-lvenue="${k}" aria-pressed="${curVenue === k}">${v.name}</button>`).join('')}</div></fieldset>${
        hasCpu ? `<fieldset><legend>CPU skill</legend><div class="row">${PUBLIC_BOTS.map(k => botBtn('lbot', k, (curBot === 'friend' ? 'normal' : curBot) === k)).join('')}</div></fieldset>` : ''
      }</div>`;

  const readyToStart = isNet ? (net.isHost && (pLeft.length > 0 || pRight.length > 0)) : true;
  const me = isNet ? net.me : null;
  const mainBtn = isNet
    ? (net.isHost
        ? `<button class="main" id="play"${readyToStart ? '' : ' disabled'}>${readyToStart ? 'Kick off' : 'Join a side first'}</button>`
        : `<button class="main" id="ready"${mySeat >= 0 ? '' : ' disabled'}>${me?.ready ? 'Not ready' : 'Ready up'}</button>`)
    : `<button class="main" id="play">Kick off</button>`;

  menu(`${head}${note}<div class="split2">${sidePanel(0, clubs[0], pLeft)}${sidePanel(1, clubs[1], pRight)}</div>${playersBar}${modeRow}<div class="acts"><button id="back">${isNet ? 'Leave room' : 'Back'}</button>${clashPill}${mainBtn}</div>`, 'lobby');

  idleCars = [...$('#menu').querySelectorAll('canvas[data-club]')].map((c, idx) => {
    const k = c.dataset.club;
    const isMyPreview = isNet ? mySeat === idx : (friend() ? idx === 0 : offSeat === idx);
    const hat = isMyPreview ? hatForClub(career, k) : null;
    const p = makeIdlePreview(k, c.dataset.c || SIDES[k].c, c.dataset.d || SIDES[k].d, hat);
    p.tick(c, .016, calm);
    return { c, p };
  });
  if ($('#crownbtn')) $('#crownbtn').onclick = () => {
    snd.ui('click');
    career.hat = career.hat === 'crown' ? null : 'crown';
    saveCareer(career);
    lobby();
  };
  if ($('#litems')) $('#litems').onclick = () => { snd.ui('click'); itemsModal(lobby, isNet); };

  $('#menu').querySelectorAll('[data-kit]').forEach(el => el.onclick = () => {
    snd.ui('click');
    const s = Number(el.dataset.kit), next = lobbyKits[s].isAway ? 0 : 1;
    if (isNet) { net.send({ type: 'kit', side: s, away: !!next }); return; }
    kitPrefs[s] = next;
    lobby();
  });

  $('#menu').querySelectorAll('[data-pick]').forEach(b => b.onclick = () => {
    snd.ui('click');
    const s = Number(b.dataset.pick), next = b.dataset.club;
    if (next === clubs[1 - s]) return;
    if (isNet) { net.send({ type: 'club', side: s, club: next }); if (s === mySeat) { set.side = next; save(); } return; }
    if ((offSeat === 1 && s === 1) || (offSeat !== 1 && s === 0)) set.side = next; else set.oppSide = next;
    kitPrefs[s] = 0;
    save(); lobby();
  });

  $('#menu').querySelectorAll('[data-seat]').forEach(b => b.onclick = () => {
    snd.ui('click');
    const s = Number(b.dataset.seat);
    if (isNet) { net.send({ type: 'seat', side: s }); return; }
    offSeat = s; set.seat = s; kitPrefs = [kitPrefs[1], kitPrefs[0]]; save(); lobby();
  });

  $('#menu').querySelectorAll('[data-lmode]').forEach(b => b.onclick = () => {
    snd.ui('click');
    if (isNet) net.send({ type: 'mode', mode: b.dataset.lmode });
    else { set.mode = b.dataset.lmode; save(); lobby(); }
  });
  $('#menu').querySelectorAll('[data-lvenue]').forEach(b => b.onclick = () => {
    snd.ui('click'); set.venue = b.dataset.lvenue; save();
    if (isNet) net.send({ type: 'venue', venue: set.venue }); else lobby();
  });
  $('#menu').querySelectorAll('[data-lbot]').forEach(b => b.onclick = () => {
    snd.ui('click');
    if (isNet) net.send({ type: 'bot', level: b.dataset.lbot });
    else { set.foe = b.dataset.lbot; save(); lobby(); }
  });
  $('#menu').querySelectorAll('[data-offmode]').forEach(b => b.onclick = () => {
    snd.ui('click');
    set.foe = b.dataset.offmode === 'friend' ? 'friend' : (BOTS[set.foe] ? set.foe : 'normal');
    save(); lobby();
  });

  if (isNet) {
    $('#copy').onclick = () => {
      snd.ui('click');
      const url = `${location.origin}${location.pathname}?room=${r.code}`;
      navigator.clipboard?.writeText(url).then(() => { $('#copy').textContent = 'Copied!'; setTimeout(() => { if ($('#copy')) $('#copy').textContent = 'Copy link'; }, 1400); }).catch(() => prompt('Share this link:', url));
    };
    if ($('#play')) $('#play').onclick = () => { snd.ui('lock'); net.send({ type: 'start' }); };
    if ($('#ready')) $('#ready').onclick = () => { snd.ui('click'); net.send({ type: 'ready', ready: !me?.ready }); };
    $('#back').onclick = () => { snd.ui('click'); net.leave(); title(); };
  } else {
    $('#back').onclick = () => { snd.ui('click'); title(); };
    $('#play').onclick = () => { snd.ui('lock'); start(); };
  }
}

function hud() {
  if (!m) return;
  const on = phase === 'plan', waiting = phase === 'wait_net' || phase === 'think' && clock - lockedAt > .2, aimed = on ? aimedCount() : 0;
  const maxTurns = MODES[m.mode].turns, remTurns = Math.max(0, maxTurns - m.turn);
  [0, 1].forEach(t => $('#s' + t).textContent = m.score[t]);
  trainBar();
  $('#turn').textContent = training ? 'Training' : challenge ? (challenge.ch.turns > 1 ? `Turn ${challenge.turn} of ${challenge.ch.turns}` : 'One turn') : m.golden ? 'Sudden Death' : remTurns <= 10 && m.turn > 0 ? `${remTurns} turns left` : `First to ${MODES[m.mode].goals}`;

  syncNetBanner();
  const masked = paused || overlayOpen;
  // Ready + Clock only visible during planning / waiting (hidden while touch placement bar is open)
  const touchPlace = on && placing && !!spot?.touch;
  const startEl = $('#start'), go = $('#go'), total = online() ? myCars.length : challenge ? m.bobbles.filter(b => b.team === 0).length : 4, undoable = waiting && canUnready();
  startEl.hidden = !(on || waiting) || masked || touchPlace;
  $('#clock').hidden = !clockActive() || !(on || undoable) || touchPlace;
  go.disabled = !on && !undoable;
  go.classList.toggle('all', on && aimed === total);
  go.classList.toggle('undo', undoable);
  go.textContent = undoable ? 'Unready' : waiting ? 'Locked' : aimed === total ? `Go! ${total}/${total}` : aimed > 0 ? `Ready ${aimed}/${total}` : 'Ready';
  go.dataset.tip = undoable ? 'Unready|Go back to aiming. Only works until the other side locks in.' : waiting ? 'Moves locked|Waiting for opponent to lock in.' : 'Lock in moves|Launch all aimed cars (Space or Enter).';
  $('#clock').dataset.tip = 'Turn clock|Seconds left before your moves lock automatically.';
  ticks();

  const bs = botSide();
  const mineTeam = online() ? mySide() : (friend() ? who : offSeat);
  const myK = m.hand[mineTeam], myP = POWERS[myK];
  const canUseMine = on && !masked && !training && mineTeam === who && mineTeam !== bs && !!myP;
  const mp = $('#my-pow');
  mp.hidden = !myP || !canUseMine || touchPlace;
  mp.disabled = !canUseMine;
  mp.style.setProperty('--c', T(mineTeam).c);
  mp.setAttribute('aria-pressed', !!(canUseMine && placing));
  mp.classList.toggle('point', !!tutorial?.points(m) && !placing);
  if (myP && canUseMine) {
    const sub = placing
      ? (myP.use === 'bobble' ? (myP.any ? 'Pick any car' : 'Pick your car') : myP.aim ? 'Place & aim' : 'Tap pitch')
      : 'Tap to use';
    mp.dataset.tip = `${myP.name}|${myP.text}`;
    mp.innerHTML = `${icon(myK)}<span><b>${myP.name}</b><small>${placing ? `${sub} · Cancel` : sub}</small></span>`;
  } else {
    delete mp.dataset.tip;
    mp.innerHTML = '';
  }

  const oppTeam = 1 - mineTeam, oppK = m.hand[oppTeam], oppP = POWERS[oppK];
  const op = $('#opp-pow');
  op.hidden = !oppP || masked || phase === 'replay';
  op.style.setProperty('--c', T(oppTeam).c);
  if (oppP) op.dataset.tip = 'Opponent power-up|Hidden until they play it.';
  else delete op.dataset.tip;
  op.innerHTML = oppP ? `${icon('mystery')}<span><b>Power-up</b></span>` : '';

  const cb = carBtnMode(), bp = btnPosMode();
  const hasPreCar = canPre() && m.bobbles.some(readyCar);
  const nc = $('#nextcar'), showNc = cb !== 'off' && (on || hasPreCar) && !placing && !masked;
  nc.hidden = !showNc;
  if (showNc) {
    nc.dataset.tip = 'Next car|Cycle to your next unaimed car.';
    nc.innerHTML = `${icon('next')}<span>Next car</span>`;
  }
  $('#ui').classList.toggle('cb-left', cb === 'left');
  $('#ui').classList.toggle('cb-right', cb === 'right');
  $('#ui').classList.toggle('btns-side', bp === 'side');
  syncPlaceBar();

  const h = $('#hint'), guide = on && !masked && !placing && !(hintFlashT > 0 && hintFlash) && tutorial?.say(m) || []; let msg = '';
  h.classList.toggle('guide', guide.length > 0);
  if (masked) msg = '';
  else if (hintFlashT > 0 && hintFlash) msg = hintFlash;
  else if (phase === 'wait_form') msg = online() && isCoop() && !myFormSent ? 'Waiting for teammate to pick formation' : 'Formation locked — waiting for opponent';
  else if (phase === 'wait_net') msg = undoable ? 'Moves locked — press Unready to change them' : 'Moves locked — waiting for opponent';
  else if (online() && phase === 'form' && oppFormReady) msg = 'Opponent lined up — pick your formation';
  else if (online() && on && oppReady) msg = 'Opponent is ready';
  else if (on && placing && m.hand[who]) {
    const k = m.hand[who], p = POWERS[k];
    msg = p.use === 'bobble'
      ? (p.any ? `Click any car for ${p.name}` : `Click one of your cars for ${p.name}`)
      : isTouch()
        ? (p.aim ? `Drag pitch to position, rotate below, then tap Place` : `Drag pitch to position, then tap Place`)
        : (p.aim ? `Drag on the pitch to place and turn ${p.name}` : `Click the pitch to place ${p.name}`);
  } else if (on && training?.tool === 'move') msg = 'Drag the ball, any car or any piece';
  else if (on && challenge) msg = challenge.fails > 1 ? `${challenge.ch.brief} Tip: ${challenge.ch.hint}` : challenge.ch.brief;
  else if (on && m.turn <= 1 && aimed === 0) {
    msg = set.aim === 'click'
      ? `Click a car, then click where to aim it`
      : `Drag from your cars to aim, then hit Ready`;
  }
  msg = [...guide, msg].filter(Boolean).join('\n');
  h.textContent = msg; h.hidden = !msg;
}

function ticks() {
  const on = (phase === 'plan' || canUnready()) && clockActive(), n = on ? Math.max(0, Math.ceil(left)) : 0, c = $('#clock');
  c.textContent = on ? n : '';
  c.className = on && n <= 5 ? 'low' : '';
}
function tools() {
  for (const [id, i, t, tip] of [
    ['mute', snd.on ? 'sound' : 'mute', snd.on ? 'Sound' : 'Muted', 'Sound|Mute or unmute all game audio.'],
    ['qset', 'gear', 'Settings', 'Settings|Quickly change controls, aim guide, display, and audio.'],
    ['quit', 'menu', 'Menu', 'Menu|Pause, rules, or leave match (Esc).'],
  ]) {
    const b = $('#' + id);
    b.innerHTML = `${icon(i)}<span>${t}</span>`;
    b.dataset.tip = tip; b.setAttribute('aria-label', t);
  }
}
function spent(k, team = who) {
  placing = false; spot = null; announce(k, team);
  const p = POWERS[k]; if (p.resets) left = TUNE.planTime;
  if (tutorial?.guided && team === who && phase === 'plan') askFoe(1 - who); // Barry looks again and redraws his arrows
  hud();
}
function defaultSpot(k) {
  const a = who ? Math.PI : 0, bx = m?.ball?.x || 0, by = m?.ball?.y || 0;
  for (const [ox, oy] of [[0, -52], [0, 52], [-56, 0], [56, 0], [0, 0]]) {
    const x = clamp(bx + ox, -AX + 45, AX - 45), y = clamp(by + oy, -AY + 45, AY - 45);
    if (m.canPlace(k, x, y, a)) return { x, y, a, touch: true };
  }
  return { x: clamp(bx, -AX + 45, AX - 45), y: clamp(by, -AY + 45, AY - 45), a, touch: true };
}
function syncPlaceBar() {
  const bar = $('#placebar'), k = m?.hand[who], p = POWERS[k];
  const show = phase === 'plan' && !paused && !overlayOpen && placing && p?.use === 'field' && spot?.touch;
  bar.hidden = !show;
  if (!show) return;
  $('#rotl').hidden = $('#rotr').hidden = !p.aim;
  $('#placeok').disabled = !m.canPlace(k, spot.x, spot.y, spot.a);
}
function commitSpot() {
  if (phase !== 'plan' || !placing || !spot) return;
  const k = m.hand[who];
  if (m.canPlace(k, spot.x, spot.y, spot.a)) {
    const at = { x: spot.x, y: spot.y, a: spot.a };
    if (online()) { net.send({ type: 'power', kind: k, at, turn: m.turn }); placing = false; spot = null; hud(); }
    else if (m.use(who, at)) { noteUse(who, k, at); spent(k); }
  } else snd.ui('cancel');
}
const usePower = () => {
  snd.wake(); const k = m?.hand[who]; if (phase !== 'plan' || paused || overlayOpen || !k) return;
  if (undo) drop();
  if (POWERS[k].use === 'now') {
    if (online()) { net.send({ type: 'power', kind: k, at: {}, turn: m.turn }); return; }
    if (m.use(who)) { noteUse(who, k, {}); spent(k); }
  } else {
    placing = !placing; sel = null;
    spot = placing && POWERS[k].use === 'field' && isTouch() ? defaultSpot(k) : null;
    snd.ui(placing ? 'click' : 'cancel'); hud();
  }
};
function cycleCar() {
  const preAim = canPre();
  if (!m || paused || overlayOpen || (phase !== 'plan' && !preAim) || placing) return;
  snd.wake();
  if (undo) drop();
  const list = m.bobbles.filter(b => canControl(b) && (!preAim || readyCar(b)));
  if (!list.length) return;
  const plan = activePlans(), idx = list.indexOf(sel);
  const ordered = idx >= 0 ? [...list.slice(idx + 1), ...list.slice(0, idx + 1)] : list;
  const next = ordered.find(b => !plan[b.i] || Math.hypot(...plan[b.i]) <= .04) || ordered[0];
  sel = next;
  snd.ui('select');
}

$('#nextcar').onclick = e => { e.stopPropagation(); cycleCar(); };
$('#my-pow').onclick = () => usePower();
$('#rotl').onclick = () => { if (!spot) return; snd.ui('click'); spot.a -= Math.PI / 8; syncPlaceBar(); };
$('#rotr').onclick = () => { if (!spot) return; snd.ui('click'); spot.a += Math.PI / 8; syncPlaceBar(); };
$('#placeok').onclick = () => commitSpot();
$('#placecancel').onclick = () => { placing = false; spot = null; if (training) m.hand[0] = null; snd.ui('cancel'); hud(); };
$('#go').onclick = () => { snd.wake(); if (phase === 'plan') { drop(); lock(); } else unready(); };
$('#mute').onclick = () => { snd.wake(); set.muted = !set.muted; snd.setMute(set.muted); save(); tools(); if (snd.on) snd.ui('click'); };
$('#qset').onclick = () => {
  snd.wake(); snd.ui('click');
  if (overlayOpen && $('#menu').classList.contains('settings')) { resumeMatch(); return; }
  if (!m || phase === 'menu') return;
  overlayOpen = true;
  if (!online()) paused = true;
  settingsModal(resumeMatch);
};
$('#quit').onclick = () => { snd.wake(); snd.ui('click'); if (overlayOpen) resumeMatch(); else pauseMenu(); };
$('#goland').onclick = () => { snd.wake(); snd.ui('click'); lockLandscape(); };

let wasTurned = turned(), resyncTimer = 0, resyncTimer2 = 0;
function resyncView(force = false) {
  if (force) { bars = null; stage.key = ''; window.scrollTo?.(0, 0); }
  if (phase === 'replay') stage.setZoom(1);
  if (turned() !== wasTurned) { wasTurned = turned(); if (phase === 'form' && !overlayOpen) { if (formChoices) renderFormPicker(formChoices.t, formChoices.list); else pickForms(picking); } }
  hud();
}
function wakeView() {
  resyncView(true);
  clearTimeout(resyncTimer); clearTimeout(resyncTimer2);
  resyncTimer = setTimeout(() => resyncView(true), 150);
  resyncTimer2 = setTimeout(() => resyncView(true), 450);
}
addEventListener('resize', () => resyncView(true));
addEventListener('orientationchange', wakeView);
document.addEventListener('fullscreenchange', wakeView);
window.visualViewport?.addEventListener('resize', () => resyncView(true));
addEventListener('pageshow', wakeView);
addEventListener('focus', wakeView);
document.addEventListener('visibilitychange', () => { if (!document.hidden) { tryLockLandscape(); wakeView(); } });
canvas.addEventListener('webglcontextrestored', wakeView);
$('#ui').addEventListener('click', e => { if (e.detail && !e.target.closest('input,textarea,select,label')) document.activeElement?.blur?.(); });
addEventListener('keydown', e => {
  const on = e.target.tagName, go = e.key === 'Enter' || e.key === ' ';
  if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || /INPUT|TEXTAREA|SELECT/.test(on) || go && /BUTTON|SUMMARY/.test(on)) return;
  if (kept) { if (/^d$/i.test(e.key)) debugFlip(); else if (viewerKey(e.key)) e.preventDefault(); return; }
  if (phase === 'replay' && !paused && !overlayOpen && !/^(Escape|Tab|Shift|CapsLock|d|D|F\d+)$/.test(e.key)) { e.preventDefault(); snd.wake(); requestSkip(); return; }
  if (training && !paused && !overlayOpen && (e.key === 'r' || e.key === 'R')) { resetSetup(); return; }
  if (challenge && !paused && !overlayOpen && /plan|play|rest/.test(phase) && (e.key === 'r' || e.key === 'R')) { startChallenge(challenge.ch, true); return; }
  if (training && !paused && !overlayOpen && (e.key === 'f' || e.key === 'F')) { training.line = !training.line; snd.ui('click'); hud(); return; }
  if (training && !paused && !overlayOpen && (e.key === 'h' || e.key === 'H')) { training.boxes = !training.boxes; snd.ui('click'); hud(); return; }
  if (training && !paused && !overlayOpen && (e.key === 'c' || e.key === 'C')) { stage.setTopDown(!stage.topDown); snd.ui('click'); hud(); return; }
  if (go) { e.preventDefault(); snd.wake(); if (phase === 'replay' && !overlayOpen) requestSkip(); else if ($('#menu').hidden) { if (phase === 'plan') lock(); else unready(); } else $('#menu .main')?.click(); }
  if (e.key === 'p' || e.key === 'P') usePower();
  if (e.key === 'd' || e.key === 'D') debugFlip();
  if (DBG.on && (e.key === 'r' || e.key === 'R')) again();
  if (e.key === 'Escape') {
    if (modalBack) { snd.ui('click'); const fn = modalBack; modalBack = null; fn(); return; }
    if (overlayOpen) { resumeMatch(); return; }
    if (!$('#menu').hidden) { const b = $('#menu #back, #menu #done'); if (b) { b.click(); return; } }
    if (placing || drag || undo || sel) { placing = false; spot = null; if (training) m.hand[0] = null; drop(); snd.ui('cancel'); hud(); return; }
    if (m && phase !== 'menu') pauseMenu();
  }
});

const near = (e, any, onlyReady = false) => {
  const [gx, gy] = stage.world(e), [bx, by] = stage.world(e, 14);
  let best = null, d = Math.max(e.pointerType === 'mouse' ? 38 : 44, (e.pointerType === 'mouse' ? 30 : 50) / stage.scale);
  for (const b of m.bobbles) { const q = Math.min(Math.hypot(b.x - gx, b.y - gy), Math.hypot(b.x - bx, b.y - by)); if ((any || canControl(b)) && (!onlyReady || readyCar(b)) && q < d) { d = q; best = b; } }
  return best;
};
const DEAD = 10, HALFWAY = 55, FULL = 110, LEAST = 36, top = launchOf;
function rollOf(v) { const { drag: d, rub: r } = TUNE.bobble; return d < .001 ? r ? v * v / 2 / r : v : r ? v / d - r / d / d * Math.log1p(v * d / r) : v / d; }
const floorOf = b => Math.min(.4, LEAST / rollOf(top(b)));
function powerOf(b, d) {
  if (d < DEAD) return 0; if (d >= FULL) return 1; const least = floorOf(b), part = d < HALFWAY ? least + (.5 - least) * (d - DEAD) / (HALFWAY - DEAD) : d / FULL, v = top(b), far = part * rollOf(v);
  let lo = 0, hi = 1; for (let i = 0; i < 24; i++) { const q = (lo + hi) / 2; if (rollOf(v * q) < far) lo = q; else hi = q; } return hi;
}
function dragOf(b, l) { const v = top(b), part = Math.min(1, rollOf(v * l) / rollOf(v)), least = floorOf(b); return part >= .5 ? part * FULL : part > least ? DEAD + (part - least) / (.5 - least) * (HALFWAY - DEAD) : DEAD * part / least; }
const setAimVec = (b, dx, dy) => {
  const far = Math.hypot(dx, dy), l = powerOf(b, far), list = activePlans(), had = !!list[b.i];
  list[b.i] = l ? [dx / far * l, dy / far * l] : undefined;
  if (had !== !!list[b.i]) hud();
};
const dragVec = b => {
  const p = activePlans()[b.i], l = p && Math.hypot(...p);
  if (!l || l <= .04) return [0, 0];
  const d = dragOf(b, l);
  return [p[0] / l * d, p[1] / l * d];
};
const setAim = (b, e, direct, ox, oy) => {
  const [x, y] = stage.world(e);
  setAimVec(b, direct ? x - b.x : x - ox, direct ? y - b.y : y - oy);
};
canvas.addEventListener('contextmenu', e => { if (training) e.preventDefault(); });
canvas.onpointerdown = e => {
  if (kept) return; // the replay viewer has its own camera drag
  if (phase === 'replay' && !overlayOpen) return requestSkip();
  snd.wake();
  if (paused || overlayOpen) return;
  const preAim = canPre();
  const rightMove = e.button === 2 && training && phase === 'plan' && !placing;
  if ((phase !== 'plan' && !preAim) || drag || (e.button > 0 && !rightMove)) return;
  const [x, y] = stage.world(e), k = m.hand[who];
  canvas.setPointerCapture(e.pointerId);
  if (!preAim && DBG.move && !online()) { const [px, py] = stage.world(e, 5), b = m.all.reduce((a, b) => Math.hypot(b.x - px, b.y - py) < Math.hypot(a.x - px, a.y - py) ? b : a); if (Math.hypot(b.x - px, b.y - py) < 40) drag = { b, id: e.pointerId, shift: true }; return; }
  if (training && !placing) { drag = trainGrab(e, rightMove); if (drag || rightMove || training.tool === 'move') return; }
  if (!preAim && placing) {
    if (POWERS[k].use === 'bobble') {
      const b = near(e, !!POWERS[k].any);
      if (b) {
        const at = { i: b.i, team: b.team };
        if (online()) net.send({ type: 'power', kind: k, at, turn: m.turn });
        else if (m.use(who, at)) { noteUse(who, k, at); spent(k); }
      }
    } else if (e.pointerType !== 'mouse') {
      // Lift touch placement above the thumb so your finger never hides the piece or ring.
      const [tx, ty] = stage.world({ clientX: e.clientX, clientY: e.clientY - 56 });
      spot = { x: clamp(tx, -AX + 20, AX - 20), y: clamp(ty, -AY + 20, AY - 20), a: spot?.a ?? (who ? Math.PI : 0), down: true, touch: true };
      syncPlaceBar();
    } else spot = { x, y, a: who ? Math.PI : 0, down: true };
    return;
  }
  const on = set.aim === 'click' && sel ? null : near(e, false, preAim), b = on || (preAim ? (readyCar(sel) ? sel : null) : sel);
  if (!b) return;
  const switched = b !== sel;
  if (switched) snd.ui('select');
  if (set.aim === 'click') { if (on) hold(b); else setAim(b, e, true); drag = { b, x, y, id: e.pointerId, moved: !on, direct: true, on: !!on, click: true }; return; }
  hold(b);
  // On touch, continue smoothly from the selected car's existing arrow distance & direction (thumb ratchet).
  const [bx, by] = dragVec(b), cont = e.pointerType === 'touch' && Math.hypot(bx, by) > 1;
  drag = { b, x, y, bx, by, cont, switched, id: e.pointerId, moved: false, direct: !cont && (!!on || e.pointerType === 'mouse'), on: !!on, type: e.pointerType };
};
canvas.onpointermove = e => {
  if (paused || overlayOpen) return;
  const preAim = canPre();
  if (phase !== 'plan' && !preAim) return;
  const [x, y] = stage.world(e);
  if (!preAim && placing) {
    if (POWERS[m.hand[who]].use !== 'field') return;
    if (spot?.down && spot.touch) {
      const [tx, ty] = stage.world({ clientX: e.clientX, clientY: e.clientY - 56 });
      spot.x = clamp(tx, -AX + 20, AX - 20); spot.y = clamp(ty, -AY + 20, AY - 20);
      syncPlaceBar();
    } else if (spot?.down) { if (Math.hypot(x - spot.x, y - spot.y) > 14) spot.a = Math.atan2(y - spot.y, x - spot.x); }
    else if (e.pointerType === 'mouse') spot = { x, y, a: who ? Math.PI : 0 };
    return;
  }
  if (!drag && sel && set.aim === 'click' && e.pointerType === 'mouse') setAim(sel, e, true);
  if (!drag || e.pointerId !== drag.id) return;
  if (drag.shift && training) { const [gx, gy] = stage.world(e, 8), edge = drag.piece ? 20 : drag.b.r + 1; drag.b.x = clamp(gx + drag.ox, -AX + edge, AX - edge); drag.b.y = clamp(gy + drag.oy, -AY + edge, AY - edge); return; }
  if (drag.shift) { drag.b.x = clamp(x, -AX + 30, AX - 30); drag.b.y = clamp(y, -AY + 30, AY - 30); return; }
  if (Math.hypot(x - drag.x, y - drag.y) > (drag.click ? 14 : 5)) drag.moved = true;
  if (!drag.moved) return;
  if (drag.cont) setAimVec(drag.b, drag.bx + (x - drag.x), drag.by + (y - drag.y));
  else setAim(drag.b, e, drag.direct, drag.x, drag.y);
};
canvas.onpointerup = e => {
  if (drag && e.pointerId !== drag.id) return;
  if (drag?.shift) { if (training) trainDrop(drag); else { snap = m.clone(); if (matchLog) matchLog.edited = 1; } }
  if (drag && !drag.shift && !drag.moved && (phase === 'plan' || canPre())) {
    const now = performance.now();
    // Double-tap anywhere on screen while a car is selected clears its arrow.
    if (!drag.switched && sel && now - lastTap.t < 340) {
      const list = activePlans();
      if (list[sel.i]) { list[sel.i] = undefined; snd.ui('cancel'); hud(); }
      lastTap.t = 0;
    } else {
      lastTap = { t: now, x: e.clientX, y: e.clientY };
      if (!drag.click && drag.type === 'mouse' && !drag.on && !drag.cont) setAim(drag.b, e, true, drag.x, drag.y);
    }
  } else if (drag?.moved) {
    lastTap.t = 0;
  }
  if (drag && (!drag.click || drag.moved)) { undo = null; if (drag.click) sel = null; }
  drag = null;
  if (phase === 'plan' && placing && spot?.down) {
    if (spot.touch) { spot.down = false; syncPlaceBar(); return; }
    const k = m.hand[who];
    if (m.canPlace(k, spot.x, spot.y, spot.a)) commitSpot();
    else { spot = null; snd.ui('cancel'); }
  }
};
canvas.onpointercancel = e => { spot = null; if (drag && e.pointerId === drag.id) { if (drag.shift) { if (training) trainDrop(drag); drag = null; } else drop(); } };

const isLocalHost = () => /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
const canDebug = () => isLocalHost() || isAdminAccount();
function debugFlip() { if (!DBG.on && !canDebug()) return; DBG.on = !DBG.on; $tip(); if (!DBG.on) { viewerShut(); DBG.freeze = DBG.move = false; DBG.speed = 1; $('#tune').innerHTML = ''; } else tunePanel($('#tune'), { theatre, again, shut: debugFlip, topDown: () => stage.topDown, setTopDown: v => { stage.setTopDown(v); hud(); }, changed: () => m?.resize(), give: k => { if (!m || phase !== 'plan' || online()) return; m.hand[who] = k; if (snap) snap.hand[who] = k; if (matchLog) matchLog.edited = 1; placing = false; spot = null; hud(); } }); $('#tune').hidden = !DBG.on; document.body.classList.toggle('tuning', DBG.on); }
$('#fps').onclick = debugFlip;

let bars = null; document.fonts?.ready.then(() => { bars = null; });
function room() {
  const cw = canvas.clientWidth, ch = canvas.clientHeight, form = phase === 'form', lock = portraitLock();
  $('#rotate').hidden = !lock;
  const mob = cw > ch && ch <= 560, tablet = isTouch() && !mob, k = [cw, ch, turned(), form && picking + 1, mob, tablet, lock, !!training && $('#trainbar').offsetHeight].join(); if (bars?.k === k) return bars;
  const wide = cw > ch, fit = wide ? Math.min(cw / 1280, ch / 800) : Math.min(cw / 600, ch / 900);
  const z = mob ? Math.min(1, ch / 350) : tablet ? Math.max(.9, Math.min(1.15, fit)) : Math.max(.45, fit), w = cw / z, h = ch / z, ui = $('#ui');
  ui.style.cssText = `width:${w}px;height:${h}px;transform:scale(${z});--vw:${w / 100}px;--vh:${h / 100}px`;
  for (const [c, on] of [['w860', w <= 860], ['mob', mob], ['tablet', tablet]]) ui.classList.toggle(c, on);
  const board = $('#board'), hid = board.hidden; board.hidden = false;
  // Never reserve a bottom strip (Ready floats bottom-right over lower stands); on phones, split top bar frees top height too.
  const top = mob ? 6 * z : (board.offsetTop + board.offsetHeight + 6) * z;
  const bar = training ? $('#trainbar').offsetHeight : 0; ui.classList.toggle('training', !!training); ui.style.setProperty('--bar', bar + 'px');
  const bottom = (mob ? 6 : 8) * z + (bar && (bar + 4) * z);
  board.hidden = hid;
  return bars = { k, top, bottom, mob };
}

function updateHudFade() {
  const hudEls = [$('#board'), $('#actions'), $('#opp-pow'), $('#nextcar'), $('#hint')];
  if (!m || paused || overlayOpen || phase === 'menu' || phase === 'form' || phase === 'replay') {
    for (const el of hudEls) el?.classList.remove('ghosted');
    return;
  }
  const dragging = !!(drag && drag.moved);
  const pts = [stage.project(m.ball.x, m.ball.y, m.ball.z + m.ball.r)];
  if (phase === 'plan') {
    for (const b of m.bobbles) pts.push(stage.project(b.x, b.y, b.z + 10));
  }
  const hitsRect = (el, pad) => {
    if (!el || el.hidden) return false;
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) return false;
    return pts.some(([px, py]) => px >= r.left - pad && px <= r.right + pad && py >= r.top - pad && py <= r.bottom + pad);
  };
  $('#board')?.classList.toggle('ghosted', dragging || hitsRect($('#board'), 24));
  $('#hint').classList.toggle('ghosted', !!tutorial && dragging);
  $('#opp-pow')?.classList.toggle('ghosted', dragging || hitsRect($('#opp-pow'), 22));
  $('#actions')?.classList.toggle('ghosted', dragging || (phase !== 'plan' && hitsRect($('#actions'), 24)));
  $('#nextcar')?.classList.toggle('ghosted', dragging || (phase !== 'plan' && hitsRect($('#nextcar'), 20)));
}

// The arrow to show for a car. In the tutorial Barry's are part-drawn until he has finished them.
const arrowOf = b => (b.team !== who && tutorial?.arrows || plans[b.team])[b.i];
function draw() {
  const { top, bottom, mob } = room(); stage.fit(turned(), top, bottom, mob); stage.begin();
  const film0 = phase === 'replay' && film?.m ? film : null, m0 = m, looks0 = looks;
  if (film0) { m = film0.m; looks = film0.looks; }
  try {
    const men = m ? m.bobbles : [];
    stage.sync(m, looks, men.length, T, { dt: frameDt, clock, calm, pops, boxAges, snap: !!film0, zap: clock - zapAt, beat: beat && !film0 && !calm && clock - beat.at < 1 ? { k: beat.k, t: clock - beat.at } : null });
    stage.flames(fires); if (m) drawSigns(m, looks, film0 ? film0.blasts || [] : blasts);
    if (m && phase !== 'replay') {
      const beat = calm ? 0 : Math.sin(clock * 7) * 1.4, coop = isCoop();
      if (!challenge) for (const y of [-BOX_Y, BOX_Y]) stage.ring(0, y, 19, '#ebede9', 2, 12, .65);
      for (const b of men) {
        const mine = canControl(b);
        const aimed = !!(plans[who]?.[b.i] && Math.hypot(...plans[who][b.i]) > .04);
        const unAimed = phase === 'plan' && mine && !aimed;
        if (unAimed) {
          stage.ring(b.x, b.y, b.r + 7 + beat * .6, '#f6e8a8', 3.2, 0, .92);
          stage.ring(b.x, b.y, b.r + 3.5, '#14181c', 1.6, 0, .65);
        } else if (mine) {
          stage.ring(b.x, b.y, b.r + 5, T(b.team).c, 2.0, 0, .52);
        } else {
          stage.ring(b.x, b.y, b.r + 4.5, T(b.team).c, 1.5, 0, .28);
        }
        if (coop && phase === 'plan' && isMine(b)) stage.ring(b.x, b.y, b.r + 10.5, '#efe8d5', 1.6, 10, .65);
      }
      const aiming = (drag && !drag.shift ? drag.b : null) || ((phase === 'plan' || canPre()) ? sel : null);
      if (phase === 'plan' || canPre()) {
        const hot = !!(aiming && !placing);
        stage.ring(m.ball.x, m.ball.y, m.ball.r + 2.4, '#14181c', hot ? 2.8 : 2.2, 0, hot ? .72 : .55);
        stage.ring(m.ball.x, m.ball.y, m.ball.r + 1, hot ? '#f6e8a8' : '#f4f1e6', hot ? 2.2 : 1.8, 0, hot ? .95 : .82);
      }
      // While aiming: how far a Honk will reach, and which car has the Handbrake on.
      if (/plan|show|wait_net/.test(phase)) for (const b of men) { if (b.honk) stage.ring(b.x, b.y, b.r + TUNE.honk.reach, '#e8c170', 2, 24, .5); if (b.handbrake) stage.ring(b.x, b.y, b.r + 9, '#ff3a2a', 2.4, 8, .85); }
      if (phase === 'plan') for (const b of m.bobbles) { const k = placing && m.hand[who], hot = k && (b.team === who && POWERS[k].use === 'bobble' || POWERS[k].any); if (hot) stage.ring(b.x, b.y, b.r + 11 + beat, '#efe8d5', 3); }
      if ((phase === 'plan' || canPre()) && sel && !placing) stage.ring(sel.x, sel.y, sel.r + 10 + beat * .45, '#f2da78', 2.8, 0, .95);
      if (aiming && !placing) {
        stage.ring(aiming.x, aiming.y, HALFWAY, '#efe8d5', 1.5, 16, .35);
        stage.ring(aiming.x, aiming.y, FULL, '#efe8d5', 1.5, 0, .24);
      }
      if (phase === 'plan' || phase === 'wait_net' || phase === 'show') for (const b of m.bobbles) { const p = arrowOf(b), l = p && Math.hypot(...p); if (l > .04 && (phase === 'show' || b.team === who || challenge || tutorial?.sketch)) { const mate = coop && phase !== 'show' && b.team === who && !myCars.includes(b.i); stage.arrow(b.x, b.y, Math.atan2(p[1], p[0]), b.r + 4, b.r + 12 + dragOf(b, l), T(b.team).c, clock, mate ? .52 : 1, set.arrow); } }
      if (canPre()) for (const b of m.bobbles) { if (b.team !== mySide()) continue; const p = pre[b.i], l = p && Math.hypot(...p); if (l > .04) stage.arrow(b.x, b.y, Math.atan2(p[1], p[0]), b.r + 4, b.r + 12 + dragOf(b, l), T(mySide()).c, clock, 1, set.arrow); }
      if (!calm) for (const [x, y, t, w] of waves) stage.ring(x, y, 12 + 190 * t, '#efe8d5', 5 * w + 1, 0, Math.exp(-t * 4) * w * .8);
    }
    const k = m && placing && spot && m.hand[who];
    stage.preview(k, spot?.x, spot?.y, spot?.a, k && m.canPlace(k, spot.x, spot.y, spot.a));
    stage.bits(bits);
    if (training?.boxes && !DBG.on && /plan|show|play|rest/.test(phase) && !paused) drawHitboxes(stage.g, m, t => T(t).c);
    if (training?.line && !DBG.on && /plan|show/.test(phase) && !paused) forecastDraw(stage.g, m, [plans[0], []], t => T(t).c);
    if (DBG.on && $('#dbg') && m && /plan|show|play|rest/.test(phase)) { debugDraw(stage.g, m, plans, phase, who, sel, t => T(t).c); if ($('#dbg').textContent !== DBG.text) $('#dbg').textContent = DBG.text; }
    const sunProg = m ? clamp((m.turn / Math.max(12, MODES[m.mode].goals * 6)) + (m.golden ? .35 : 0), 0, 1) : 0;
    stage.draw({ shake: calm ? 0 : shake, flash, spots, clock: calm ? 0 : clock % 1000, hype: calm ? 0 : cheer, fans: cheerer, dt: frameDt, sunProg });
    updateHudFade();
  } finally { m = m0; looks = looks0; }
}

const SPOTS = [[-170, -95], [170, -95], [-170, 95], [170, 95]], spots = SPOTS.map(s => [...s]); let cheer = 0, cheerer = null; // cheerer: the team whose fans are celebrating a goal
// Marks on a car's look for whatever power-up it carries, so live play, replays and shared links all draw the same signals.
function signs(l, b, v, playing, q = m) {
  const since = playing ? q.t - (b.late ? TUNE.late.hold : 0) : 0;
  l.big = !!b.big; l.ghost = !!b.ghost; l.magnet = !!b.magnet; l.oily = !!b.oily && v > 25 && b.z <= 0;
  l.lamp = !b.late ? 0 : !playing ? 1 : b.wait > 0 ? b.wait > TUNE.late.hold * .4 ? 1 : 2 : v > 60 && since < .55 ? 3 : 0;
  l.brake = b.wait > 0 || b.brake > 0 && (calm || Math.floor(b.brake * 14) % 2 === 0) || !playing && !!(b.late || b.handbrake);
  l.burn = !!b.nos && playing && !b.wait && since < 1 && v > 200 && b.z <= 0;
  l.jet = l.burn ? Math.max(.25, 1 - since * .8) : 0;
}
// Tracks left behind: NOS sets its tyre tracks alight and scorches the grass, oil smears until the end of the turn.
function layTracks(match, list) {
  match.all.forEach((b, i) => {
    const l = list[i]; if (!l?.burn && !l?.oily) { trails[i] = null; return; }
    const was = trails[i] || [b.x, b.y], dx = b.x - was[0], dy = b.y - was[1], d = Math.hypot(dx, dy); trails[i] ||= was; if (d < 4) return; trails[i] = [b.x, b.y]; if (d > 90) return;
    const c = dx / d, s = dy / d, n = Math.ceil(d / 5), back = b.ball ? 0 : 11;
    for (let k = 1; k <= n; k++) for (const o of b.ball ? [0] : [-6.5, 6.5]) {
      const x = was[0] + dx * k / n - c * back - s * o, y = was[1] + dy * k / n - s * back + c * o;
      if (l.burn) { stage.mark(x, y, 3, '#17110b', .42); if (!calm) fires.push({ x, y, t: 0, life: rnd(.55, 1), s: rnd(5, 8.5) }); }
      else stage.mark(x, y, b.ball ? 4 : 3, '#0f0e18', .42);
    }
  });
  if (fires.length > 260) fires.splice(0, fires.length - 260);
}
// Rings on the turf round marked cars, and Honk's shockwave.
function drawSigns(match, list, rings) {
  match.bobbles.forEach((b, i) => { if (!list[i]?.magnet) return; for (let n = 0; n < 3; n++) { const k = calm ? (n + .5) / 3 : (clock * .7 + n / 3) % 1; stage.ring(b.x, b.y, b.r + 4 + (TUNE.magnet.reach - b.r) * (1 - k), n % 2 ? '#dfe6ee' : '#ff5a4a', 2.4, 0, Math.sin(k * Math.PI) * .5); } });
  for (const [x, y, t] of rings) { const k = Math.min(1, t / .4), r = 18 + (TUNE.honk.reach + 20) * (1 - (1 - k) ** 2); stage.ring(x, y, r, '#fff3c4', 9 * (1 - k) + 2, 0, 1 - k); stage.ring(x, y, r * .72, '#e8c170', 5 * (1 - k) + 1, 0, (1 - k) * .7); }
}

function lights(dt) {
  cheer = Math.max(0, cheer - dt * .3);
  // In a replay the crowd goes up again each time the ball crosses the line. It stays one side's party until it has died down.
  const f = phase === 'replay' ? film : null, on = f?.m || m, goal = f ? f.t >= f.goal && !f.clip?.save : phase === 'rest' && m?.scored !== null && m?.scored !== undefined;
  if (f?.clip?.save && f.t >= f.goal) cheer = Math.max(cheer, .8);
  if (goal) { cheer = 1; cheerer = f ? f.scorer : m.scored; }
  else if (cheer <= .02 || phase === 'play') cheerer = null;
  if (phase === 'play') cheer = Math.max(cheer, Math.min(.5, Math.max(0, Math.abs(m.ball.x) - 190) / 200));
  spots.forEach((s, i) => {
    const [a, b] = SPOTS[i], t = clock * .5 + i * 1.9;
    const to = calm ? [a, b] : goal ? [on.ball.x + Math.cos(clock * 2.4 + i * TAU / 4) * 55, on.ball.y + Math.sin(clock * 2.4 + i * TAU / 4) * 45] : phase === 'play' && i < 2 ? [m.ball.x, m.ball.y] : [a + Math.sin(t) * 70, b + Math.cos(t * 1.3) * 40];
    for (const j of [0, 1]) s[j] += (to[j] - s[j]) * Math.min(1, dt * 3);
  });
}

let was = performance.now(), fpsT = was, fpsN = 0;
function frame(now) {
  requestAnimationFrame(frame); const gap = drag || placing || undo ? 0 : 16; if (now - was < gap - 3) return;
  const dt = Math.min(.12, (now - was) / 1000); was = now; tick(dt); draw(); fpsN++;
  if (now - fpsT >= 500) { $('#fps').textContent = Math.round(fpsN * 1000 / (now - fpsT)) + ' fps' + (Object.keys(tuned()).length ? ' (tuned)' : ''); fpsT = now; fpsN = 0; }
}

// Feeds the crowd and engine sound from what is happening on the pitch.
function hum(dt) {
  if (!m) return;
  const still = paused && !online(), driving = !still && phase === 'play';
  const top = [0, 0];
  if (driving) for (const b of m.bobbles) top[b.team] = Math.max(top[b.team], Math.hypot(b.vx, b.vy));
  snd.update(still ? 0 : dt, driving ? tension : 0, top.map(v => ({ speed: Math.min(1, v / TUNE.launch), on: driving })), pace);
}

function tick(dt) {
  frameDt = dt; clock += dt;
  saveCooldown = Math.max(0, saveCooldown - dt);
  gaspCooldown = Math.max(0, gaspCooldown - dt);
  if (hintFlashT > 0) { hintFlashT -= dt; if (hintFlashT <= 0) { hintFlash = ''; hud(); } }
  for (const id of Object.keys(boxAges)) boxAges[id] += dt;
  lights(dt); shake = Math.max(0, shake - dt * 22); flash = Math.max(0, flash - dt * 1.4); pace += (1 - pace) * Math.min(1, dt * 7);
  if (phase === 'replay' && film && !paused) { if (kept) viewerTick(dt); else roll(dt); if (film) layTracks(film.m, film.looks); }
  if (!paused || online()) {
    const go = phase === 'replay' ? dt : dt * pace;
    fires = fires.filter(f => (f.t += go) < f.life); if (blasts.length) blasts = blasts.map(([x, y, t]) => [x, y, t + go]).filter(b => b[2] < .4);
    // Let a goal play out on the normal view until things calm down, hold still for a beat, then cut to the replay.
    if (settling && !settling.held && m && phase === 'rest') { settling.t += dt; if (settling.t > 3 || settling.t > 1.7 && m.all.every(b => b.z <= 0 && Math.hypot(b.vx, b.vy) < 45)) { settling.held = true; later(.45, settling.go); } }
  }
  waves = waves.map(([x, y, t, w]) => [x, y, t + dt, w]).filter(w => w[2] < 1.2);
  if (phase === 'menu' && idleCars.length && !$('#menu').hidden && $('#menu').className.includes('lobby')) {
    for (const item of idleCars) if (item.c.isConnected) item.p.tick(item.c, dt, calm);
  }
  hum(dt);
  if (paused && !online()) return;
  sendAim(); if (/plan|show/.test(phase)) tutorial?.tick(dt);
  if (phase === 'plan' && clockActive()) {
    const a = Math.ceil(left);
    if (!DBG.freeze && !portraitLock()) left -= dt;
    if (Math.ceil(left) !== a) { ticks(); if (left < 5 && left > 0) snd.ui('tick'); }
    if (left <= 0) lock();
  } else if (phase === 'wait_net' && myLocked && left > 0) { // the clock runs on while locked, so unreadying never buys time
    const a = Math.ceil(left), could = canUnready(); left -= dt; if (Math.ceil(left) !== a) ticks(); if (could !== canUnready()) hud();
  }
  if (away.size && holdLeft() !== awayLeft) { syncNetBanner(); hud(); }
  if (pendingSave && phase === 'play') {
    pendingSave.t -= dt;
    if (pendingSave.t <= 0) {
      if (m && m.scored === null) {
        const myS = online() ? mySide() : offSeat;
        if (!training && !challenge && !tutorial && (pendingSave.team === 0 || pendingSave.team === 1)) matchStats[pendingSave.team].saves++;
        if (pendingSave.team === myS && matchCarStats[pendingSave.i]) matchCarStats[pendingSave.i].saves++;
        tagMoment('save', pendingSave.close ? 1.2 : .9);
        snd.crowd(pendingSave.close ? .85 : .68);
        logSfx('crowd', pendingSave.close ? .8 : .62);
        cheer = Math.max(cheer, .95);
        if (pendingSave.close && set.slowmo === 'on') hang(.38);
      }
      pendingSave = null;
    }
  }
  const live = () => phase === 'play' || (phase === 'rest' && m.scored !== null && !settling?.held);
  if (live()) {
    if (phase === 'play' && m.scored === null) {
      if (drama.onTarget) drama.eta = Math.max(0, drama.eta - dt * pace);
      const nearGoal = Math.max(0, (Math.abs(m.ball.x) - (AX - 155)) / 155);
      tension = drama.onTarget && drama.eta < .52
        ? clamp(1 - drama.eta / .52, nearGoal * .5, 1)
        : Math.max(pendingSave ? .85 : 0, nearGoal * .55);
      cheer = Math.max(cheer, tension * .9);
      if (set.slowmo === 'on' && !calm && drama.onTarget && drama.eta < .38 && Math.abs(m.ball.x) > AX - 155) {
        pace = Math.min(pace, .52);
      }
    }
    const go = dt * DBG.speed * pace; acc += go; const hadBoxes = m.boxes.length, hadPre = canPre() && m.bobbles.some(readyCar);
    while (acc >= STEP && live()) {
      acc -= STEP; reel += STEP; stepTick++; debugTrail(m);
      const x = m.ball.x, y = m.ball.y;
      if (phase === 'play') watch.before(m);
      const end = m.step(), saved = phase === 'play' && watch.after(m); if (saved) noteSave(saved);
      stage.roll(m.ball.x - x, m.ball.y - y, m.ball.spin * STEP);
      if (stepTick % 2 === 0 && (phase === 'play' || (goalMark && reel < goalMark.goal + 1.78))) tape.push(snapFrame());
      if (end && phase === 'play') { tape.push(snapFrame()); over(); }
    }
    if (hadBoxes !== m.boxes.length || (canPre() && m.bobbles.some(readyCar) !== hadPre)) hud();
    while (tape.length && tape[0].t < reel - 15) tape.shift();
  }
  if (then && (wait -= dt) <= 0) { const f = then; then = null; f(); }
  if (m) m.bobbles.forEach((b, i) => {
    const l = looks[i], v = Math.hypot(b.vx, b.vy), qp = canPre() && b.team === mySide() ? pre[b.i] : null, p = arrowOf(b), shown = p && (!tutorial || Math.hypot(...p) > .04) && (phase === 'show' || (phase === 'plan' || phase === 'wait_net') && (b.team === who || challenge || tutorial?.sketch)), to = shown ? Math.atan2(p[1], p[0]) : qp && v < 25 ? Math.atan2(qp[1], qp[0]) : null;
    l.steer = 0; l.roll = 0; l.fwd = 1;
    if (to !== null && (phase === 'plan' || phase === 'wait_net' || phase === 'show' || qp && v < 25)) {
      const d = Math.atan2(Math.sin(to - l.yaw), Math.cos(to - l.yaw)), step = clamp(d * 7, -6.5, 6.5) * dt;
      l.yaw += step; l.w = 0;
      if (Math.abs(d) > .04) { l.steer = clamp(d * .9, -.52, .52); l.roll = clamp(-step / Math.max(dt, .001) * .04, -.2, .2); }
    } else if (phase === 'play' && v > 25 && b.z <= 1) {
      const move = Math.atan2(b.vy, b.vx), diff = Math.atan2(Math.sin(move - l.yaw), Math.cos(move - l.yaw));
      if (Math.abs(diff) > 2.15) {
        const rev = Math.atan2(Math.sin(move + Math.PI - l.yaw), Math.cos(move + Math.PI - l.yaw));
        l.yaw += clamp(rev * 3.5, -4, 4) * dt; l.fwd = -1; l.steer = clamp(-rev * .8, -.45, .45); l.roll = clamp(rev * .3, -.25, .25);
      } else {
        const grip = Math.max(.15, 1 - Math.abs(l.w) / 10);
        l.yaw += clamp(diff * 4.5 * grip, -5.5, 5.5) * dt; l.steer = clamp(diff * .85, -.52, .52); l.roll = clamp(-diff * Math.min(1, v / 220) * .45, -.3, .3);
      }
    }
    l.yaw += l.w * dt; l.w *= Math.exp(-2.2 * dt); l.arm = Math.max(0, l.arm - dt * 3); l.spin = (l.spin + dt * (phase === 'play' ? 10 + v * .06 : 4)) % TAU; l.lean = l.lean < .02 ? 0 : l.lean * Math.exp(-2.5 * dt);
    if (phase === 'show' && shown) l.way = to; else if (v > 20) l.way = Math.atan2(b.vy, b.vx);
    const tilt = calm || b.z > 0 ? 0 : phase === 'show' && shown ? -.1 * Math.hypot(...p) : phase === 'play' ? .16 * Math.min(1, v / TUNE.launch) : 0; l.tilt += (tilt - l.tilt) * Math.min(1, dt * 12);
    l.prec += dt * 14; l.tum = b.z > 0 ? l.tum + dt * 7 : 0; l.bounce = l.bounce > .02 ? l.bounce * Math.exp(-4.5 * dt) : 0; signs(l, b, v, phase === 'play' || phase === 'rest');
    // NOS coughs flames out of its exhausts while it waits.
    l.flame = Math.max(l.jet, (l.flame || 0) - dt * 7); if (b.nos && !calm && (b.wait > 0 || /plan|show|wait_net/.test(phase)) && Math.random() < dt * (phase === 'show' ? 5 : 1.1)) { l.flame = .7; snd.backfire(phase === 'show' ? .8 : .4); puff(b.x - Math.cos(l.yaw) * 22, b.y - Math.sin(l.yaw) * 22, 4, ['#ffd98a', '#ff9a3a', '#6b6660'], 3, 40, 1.8); }
    const brake = ((l.speed || 0) - v) / Math.max(dt, .001);
    Object.assign(l, { speed: v, air: b.z > 0, still: v < 15 && b.z <= 0 && phase !== 'play', phase, power: shown ? Math.hypot(...p) : 0, calm });
    if (phase === 'show' && shown && !calm && Math.hypot(...p) > .15 && Math.random() < dt * 5) {
      const c = Math.cos(l.yaw), s = Math.sin(l.yaw), side = Math.random() < .5 ? -6 : 6;
      bits.push({ x: b.x - c * 11 - s * side, y: b.y - s * 11 + c * side, z: 1.5, vx: -c * rnd(25, 55) + rnd(-15, 15), vy: -s * rnd(25, 55) + rnd(-15, 15), vz: rnd(20, 46), c: choose(MUD), t: rnd(.22, .42), s: rnd(1.3, 2.2) });
    }
    if (phase === 'play' && v > 70 && b.z <= 0) {
      const c = Math.cos(l.yaw), s = Math.sin(l.yaw), skid = Math.abs(b.vx * s - b.vy * c); for (const o of [-7, 7]) stage.mark(b.x - c * 9 - s * o, b.y - s * 9 + c * o, v > 260 || skid > 130 ? 3 : 2, '#3a3322', Math.min(.34, .1 + v / 1800 + skid / 1200));
      if (!calm && v > 110 && Math.random() < dt * (2.2 + v / 95)) {
        const side = Math.random() < .5 ? -6.5 : 6.5;
        bits.push({ x: b.x - c * 10 - s * side, y: b.y - s * 10 + c * side, z: 1.5, vx: -b.vx * .16 + rnd(-22, 22), vy: -b.vy * .16 + rnd(-22, 22), vz: rnd(18, 46), c: choose(MUD), t: rnd(.22, .42), s: rnd(1.3, 2.3) });
      }
      if (skid > 150 || brake > 1500) { const p = Math.round(Math.min(1, Math.max(skid / 400, brake / 5000)) * 10) / 10; if (snd.squeak(p)) logSfx('squeak', p); }
      if (!calm && skid > 150 && Math.random() < dt * 12) bits.push({ x: b.x, y: b.y, z: 2, vx: b.vx * .18 + rnd(-35, 35), vy: b.vy * .18 + rnd(-35, 35), vz: rnd(34, 76), c: choose(MUD), t: rnd(.28, .5), s: rnd(1.8, 3.1) });
    }
  });
  if (m && (phase === 'play' || phase === 'rest')) { const l = looks[m.bobbles.length]; if (l) signs(l, m.ball, Math.hypot(m.ball.vx, m.ball.vy), true); layTracks(m, looks); }
  bits = bits.filter(b => { b.t -= dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.vz -= 420 * dt; return b.t > 0; });
}

// Instant hover tooltip for [data-tip] elements and pitch items (crates & placed power-ups).
const htip = Object.assign(document.createElement('div'), { id: 'htip', hidden: true });
document.body.appendChild(htip);
let tipText = '';
function showTip(text, cx, cy) {
  if (!text) { htip.hidden = true; tipText = ''; return; }
  if (text !== tipText) {
    tipText = text;
    const [head, body] = text.split('|');
    htip.innerHTML = body ? `<b>${head}</b><span>${body}</span>` : `<span>${head}</span>`;
  }
  htip.hidden = false;
  const pad = 12, w = htip.offsetWidth || 220, h = htip.offsetHeight || 56;
  const x = cx + 16 + w > innerWidth - pad ? Math.max(pad, cx - w - 14) : cx + 16;
  const y = cy + 16 + h > innerHeight - pad ? Math.max(pad, cy - h - 14) : cy + 16;
  htip.style.left = x + 'px';
  htip.style.top = y + 'px';
}
addEventListener('pointermove', e => {
  if (e.pointerType !== 'mouse' || drag) { if (!htip.hidden) showTip('', 0, 0); return; }
  const el = e.target?.closest?.('[data-tip]');
  if (el && el.dataset.tip) { showTip(el.dataset.tip, e.clientX, e.clientY); return; }
  if (e.target === canvas && m && !paused && !overlayOpen && (phase === 'plan' || phase === 'wait_net') && !placing) {
    const [wx, wy] = stage.world(e);
    for (const f of m.fields) {
      if (Math.hypot(f.x - wx, f.y - wy) < 28) {
        const p = POWERS[f.kind];
        if (p) { showTip(`${p.name}|${p.text}`, e.clientX, e.clientY); return; }
      }
    }
    for (const bx of m.boxes) {
      if (Math.hypot(bx.x - wx, bx.y - wy) < 24) {
        showTip('Supply Crate|Drive a car into this crate to collect a random power-up.', e.clientX, e.clientY);
        return;
      }
    }
  }
  if (!htip.hidden) showTip('', 0, 0);
});
addEventListener('pointerdown', e => {
  if (!htip.hidden) showTip('', 0, 0);
  if (phase === 'form' && !paused && !overlayOpen && !e.target?.closest?.('#menu > div, #corner, #update-bar')) $('#menu')?.classList.add('peeking');
}, true);
const stopPeek = () => $('#menu')?.classList.remove('peeking');
addEventListener('pointerup', stopPeek, true);
addEventListener('pointercancel', stopPeek, true);
addEventListener('blur', () => { if (!htip.hidden) showTip('', 0, 0); stopPeek(); });

window.headknock = { get m() { return m; }, get phase() { return phase; }, get plans() { return plans; }, get sel() { return sel; }, get tutorial() { return tutorial; }, stage, hud, set left(v) { left = v; } };
Object.defineProperties(window.headknock, { film: { get: () => film }, log: { get: () => matchLog }, pre: { get: () => pre }, theatre: { value: theatre } });
addEventListener('pointerdown', () => snd.wake(), { once: true, capture: true });
tools();
const params = new URLSearchParams(location.search);
const sharedReplay = params.get('replay') ? decodeReplayLink(params.get('replay')) : null;
const joinCode = params.get('room');
const savedRoom = net.saved(), landing = () => joinCode ? onlineMenu(joinCode) : title();
initProfile().then(srv => {
  if (!srv) return;
  const hasSrvCareer = srv.career && Object.keys(srv.career).length > 0;
  const hasLocalCareer = career.crown || career.bosses.length || career.totals.played > 0 || Object.keys(career.leagueWins).length > 0;
  if (srv.signedIn && !srv.hadPending) {
    // Signed-in account is the source of truth across devices (overwrites stale local state).
    const fresh = defaultCareer();
    if (hasSrvCareer) Object.assign(fresh, srv.career);
    fresh.pyramid = repairPyramid(fresh.pyramid);
    fresh.elo = { ...defaultElo(), ...(fresh.elo || {}) };
    Object.assign(career, fresh);
    saveCareer(career);
    season = srv.season || null;
    saveSeason(season);
    if (phase === 'menu' && $('#menu')?.classList.contains('title')) title();
  } else {
    if (hasSrvCareer && !hasLocalCareer) { Object.assign(career, srv.career); career.pyramid = repairPyramid(career.pyramid); career.elo = { ...defaultElo(), ...(career.elo || {}) }; saveCareer(career); }
    if (srv.season && !season) { season = srv.season; saveSeason(season); }
    if ((hasLocalCareer && !hasSrvCareer) || (season && !srv.season)) pushProgress();
    if (phase === 'menu' && $('#menu')?.classList.contains('title')) wireTitleAccount();
  }
});
if (sharedReplay) loadSharedReplay(sharedReplay);
else if (savedRoom && (!joinCode || joinCode.toUpperCase() === savedRoom.code)) rejoinRoom(savedRoom.code);
else landing();
// This browser was in a room a moment ago: straight back in, no code needed.
async function rejoinRoom(code) {
  let quit = false;
  menu(`<h2>Getting you back in</h2><p>Rejoining room ${code}…</p><div class="acts"><button id="stop" style="width:100%">Cancel</button></div>`, '');
  $('#stop').onclick = () => { quit = true; net.leave(); landing(); };
  if (!await net.resume() && !quit) landing();
}
const showUpdate = () => { const b = $('#update-bar'); if (b) b.hidden = false; };
const askSwBuild = sw => new Promise(res => {
  if (!sw) return res(null);
  const ch = new MessageChannel(), t = setTimeout(() => res(null), 1500);
  ch.port1.onmessage = e => { clearTimeout(t); res(typeof e.data === 'string' ? e.data : null); };
  try { sw.postMessage('build', [ch.port2]); } catch { clearTimeout(t); res(null); }
});
const maybeShowUpdate = async sw => {
  const b = await askSwBuild(sw);
  if (b && b !== '__BUILD__' && b !== BUILD) showUpdate();
};
$('#update-bar')?.addEventListener('click', () => location.reload());
if ('serviceWorker' in navigator) {
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('./sw.js').then(reg => {
    if (reg.waiting && hadController) maybeShowUpdate(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      w?.addEventListener('statechange', () => { if (w.state === 'installed' && hadController) maybeShowUpdate(w); });
    });
  }).catch(() => {});
  let swReloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || swReloaded) return;
    swReloaded = true;
    maybeShowUpdate(navigator.serviceWorker.controller);
  });
}
requestAnimationFrame(frame);
