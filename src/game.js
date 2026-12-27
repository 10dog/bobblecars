// Screens, lobby, online sync, aiming, power-up controls, replays, and the main simulation/render loop.
import { TUNE, AX, AY, GOAL_W, BOX_Y, STEP, MODES, FORMATIONS, POWERS, clamp, Match } from './rules.js';
import { BOTS, thinkAsync, botUse } from './bot.js';
import { TAU, rnd, Noise } from './bots.js';
import { Stage, BALLS, LIGHTS } from './stage.js';
import { CLUBS, carThumb, makeIdlePreview, damageCar } from './cars.js';
import { CREST, clubBadge } from './badges.js';
import { Net } from './net.js';
import { DBG, debugReset, debugHit, debugTrail, debugDraw, tunePanel, tuned, $tip } from './debug.js';

const $ = q => document.querySelector(q), canvas = $('#view'), calm = matchMedia('(prefers-reduced-motion:reduce)').matches, stage = new Stage(canvas), snd = new Noise();
const SIDES = CLUBS, CLUB_KEYS = Object.keys(SIDES), REVEAL = .8;
const set = {
  mode: 'qualifier', foe: 'normal', side: 'beetle', oppSide: 'hatch', seat: 0, name: 'Player',
  turned: null, aim: 'drag', ball: 'classic', light: 'day', soloClock: 'off', carBtn: null,
  muted: false, vol: .75,
  lastForms: [{ Attack: 'forward', Defence: 'zone' }, { Attack: 'forward', Defence: 'zone' }],
};
try { Object.assign(set, JSON.parse(localStorage.headknock || '{}')); } catch {}
if (!MODES[set.mode]) set.mode = 'qualifier';
if (!BOTS[set.foe] && set.foe !== 'friend') set.foe = 'normal';
if (!SIDES[set.side]) set.side = 'beetle';
if (!SIDES[set.oppSide] || set.oppSide === set.side) set.oppSide = CLUB_KEYS.find(k => k !== set.side);
if (set.seat !== 0 && set.seat !== 1) set.seat = 0;
if (set.aim !== 'click') set.aim = 'drag';
if (!BALLS[set.ball]) set.ball = 'classic';
if (!LIGHTS[set.light]) set.light = 'day';
if (set.soloClock !== 'on') set.soloClock = 'off';
if (set.carBtn !== null && !['left', 'right', 'off'].includes(set.carBtn)) set.carBtn = null;
if (typeof set.vol !== 'number' || !Number.isFinite(set.vol)) set.vol = .75;
if (!Array.isArray(set.lastForms) || set.lastForms.length !== 2) set.lastForms = [{ Attack: 'forward', Defence: 'zone' }, { Attack: 'forward', Defence: 'zone' }];
stage.setBall(set.ball);
stage.setLight(set.light);
snd.volume = set.vol;
snd.setMute(!!set.muted);
const save = () => { try { localStorage.headknock = JSON.stringify(set); } catch {} }, choose = l => l[Math.floor(Math.random() * l.length)];

let atk = 0, picking = 0, formSecond = null, turnFirst = 0, names = ['You', 'Normal CPU'];
const formsFor = t => Object.entries(FORMATIONS).filter(([, f]) => f.side === (t === atk ? 'Attack' : 'Defence'));
let m = null, kinds = [set.side, set.oppSide], phase = 'menu', who = 0, plans = [[], []], pre = [], left = 0, drag = null, sel = null, undo = null, placing = false, spot = null, wait = 0, then = null, acc = 0, looks = [], bits = [], waves = [], shake = 0, flash = 0, forms = [], wear = [], frameDt = 0, boxAges = {}, clock = 0, pops = {}, asked = 0, pace = 1, tape = [], sfxLog = [], film = null, reel = 0;
let netNotice = '', oppReady = false, oppFormReady = false, myLocked = false, paused = false, modalBack = null, hintFlash = '', hintFlashT = 0;
let netSeats = [[], []], netBot = 'normal', myCars = [0, 1, 2, 3], offSeat = set.seat, idleCars = [];
let ballPre = null, pendingSave = null, lastStrikeT = 0, saveCooldown = 0, gaspCooldown = 0;

const net = new Net(onNet);
const online = () => net.online;
const mySide = () => online() ? net.side : (friend() ? who : offSeat);
const botSide = () => {
  if (online()) return netSeats[0].length === 0 ? 0 : netSeats[1].length === 0 ? 1 : -1;
  return friend() ? -1 : 1 - offSeat;
};
const isCoop = () => online() && (netSeats[mySide()]?.length || 0) > 1;
const isMine = b => online() && b.team === mySide() && myCars.includes(b.i);
const canControl = b => b && b.team === who && (online() ? myCars.includes(b.i) : true);
const friend = () => !online() && set.foe === 'friend';
const clockActive = () => online() || friend() || set.soloClock === 'on';
const T = t => SIDES[kinds[t]], later = (s, f) => { wait = s; then = f; };
const isTouch = () => matchMedia('(pointer: coarse)').matches;
const carBtnMode = () => set.carBtn ?? (isTouch() ? 'left' : 'off');
const isPhoneSize = () => Math.min(document.documentElement.clientWidth, document.documentElement.clientHeight) <= 560;
const portraitLock = () => (isTouch() || isPhoneSize()) && document.documentElement.clientHeight > document.documentElement.clientWidth * 1.05;
const turned = () => (isTouch() || isPhoneSize()) ? false : (set.turned ?? document.documentElement.clientHeight > document.documentElement.clientWidth * 1.1);
async function lockLandscape() {
  if (!isTouch()) return;
  try {
    const el = document.documentElement;
    if (!document.fullscreenElement && el.requestFullscreen) {
      await el.requestFullscreen({ navigationUI: 'hide' }).catch(() => el.requestFullscreen());
    }
    await screen.orientation?.lock?.('landscape');
  } catch {}
  bars = null;
}
const aimedCount = () => { const list = phase === 'plan' ? plans[who] : pre, cars = online() ? myCars : [0, 1, 2, 3]; let n = 0; for (const i of cars) if (list[i] && Math.hypot(...list[i]) > .04) n++; return n; };

const ICON = {
  sound: '....#..../...##..#./####.#..#/####..#.#/####..#.#/####..#.#/####.#..#/...##..#./....#....',
  mute: '....#..../...##..../####.#.#./####..#../####.#.#./####...../####...../...##..../....#....',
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
  moveplayer: '...###.../...###.../....#..../..#####../.#.###.#./....#..../...#.#.../..#...#../.##...##.',
};
const icon = k => `<svg viewBox="0 0 9 9" shape-rendering="crispEdges" aria-hidden="true"><path fill="currentColor" d="${(ICON[k] || ICON.mystery).split('/').map((r, y) => [...r.slice(0, 9)].map((c, x) => c === '#' ? `M${x} ${y}h1v1h-1z` : '').join('')).join('')}"/></svg>`;
function face(c, k) { if (!c || !SIDES[k]) return; const t = carThumb(k, SIDES[k].c, SIDES[k].d); c.width = t.width; c.height = t.height; c.getContext('2d').drawImage(t, 0, 0); }

// Cosmetic wear: heavy knocks add up over a match and only change how a car looks.
function scuff(b, hit) { const i = m.bobbles.indexOf(b); if (i < 0 || hit < 240) return; wear[i] = Math.min(1, (wear[i] || 0) + (hit - 160) / 2600); damageCar(stage.cars[i], wear[i]); }
function crunch(b, x, y, hit) { const i = m.bobbles.indexOf(b); if (i < 0) return; stage.dent(i, b, looks[i].yaw, x, y, hit); if (hit > 300) puff(x, y, 9, [T(b.team).c, T(b.team).d, '#b4cbd6'], Math.min(7, hit / 110), 150, 2); scuff(b, hit); }
const hang = to => { if (!calm) pace = Math.min(pace, to); };

function puff(x, y, z, c, n, up = 120, s = 3) { if (calm) n /= 3; for (let i = 0; i < n; i++) bits.push({ x, y, z, vx: rnd(-130, 130), vy: rnd(-130, 130), vz: rnd(30, up), c: Array.isArray(c) ? choose(c) : c, t: rnd(.3, .8), s: rnd(s * .7, s * 1.3) }); }
function wave(x, y, w) { waves.unshift([x, y, 0, w]); waves.length = Math.min(6, waves.length); }
const look = b => looks[m.all.indexOf(b)], twirl = (b, v, p = .3) => { const l = look(b); if (l && !b.ball) { l.w += clamp(v, -16, 16); l.lean = Math.min(.45, l.lean + .06 + p * .28); } }, SPARK = ['#ebede9', '#e8c170', '#de9e41'];

function logSfx(fn, ...args) { if (phase === 'play' || (phase === 'rest' && m?.scored !== null)) sfxLog.push({ t: reel, fn, args }); }

// Hidden deterministic check: would the ball have crossed the defender's goal line without this defender's touch?
function checkGoalLineSave(defender) {
  if (!ballPre || !m || m.scored !== null || saveCooldown > 0) return;
  const own = m.home[defender.team];
  if (ballPre.vx * own < 85 || ballPre.x * own < 30) return;
  const sim = m.clone();
  Object.assign(sim.ball, ballPre);
  const ghostDef = sim.bobbles.find(q => q.team === defender.team && q.i === defender.i);
  if (ghostDef) { ghostDef.x = 0; ghostDef.y = AY + 200; ghostDef.vx = ghostDef.vy = 0; }
  for (let i = 0; i < 160; i++) {
    if (sim.step()) break;
  }
  if (sim.scored === 1 - defender.team) {
    pendingSave = { t: .34, close: Math.abs(ballPre.x) > AX - 55 };
    saveCooldown = 1.6;
  }
}

const HEAR = {
  knock: d => {
    if (d.hit < 25) return;
    const p = Math.min(1, d.hit / 420);
    if (d.hit > 220) cheer = Math.max(cheer, Math.min(.65, d.hit / 580));
    if (d.ball) {
      lastStrikeT = reel;
      snd.kick(.28 + p * .72); logSfx('kick', .28 + p * .72);
      stage.squeeze(Math.atan2(d.ny, d.nx), d.hit);
      if (d.hit > 420) { wave(d.x, d.y, p * .35); hang(.32); }
      stage.dent(m.bobbles.indexOf(d.a), d.a, look(d.a).yaw, d.x, d.y, d.hit * .35);
      if (d.hit > 90) { look(d.a).arm = 1; look(d.a).lean = Math.min(.45, look(d.a).lean + p * .12); }
      checkGoalLineSave(d.a);
    } else {
      snd.clang(.18 + p * .75); logSfx('clang', .18 + p * .75);
      puff(d.x, d.y, 12, SPARK, 3 + p * 12);
      twirl(d.a, rnd(-9, 9) * p, p); twirl(d.b, rnd(-14, 14) * p, p);
      if (d.hit > 260) wave(d.x, d.y, p * .7);
      if (d.hit > 340) { snd.crowd(.42); logSfx('crowd', .35); }
      if (d.hit > 480) hang(.14);
      crunch(d.a, d.x, d.y, d.hit); crunch(d.b, d.x, d.y, d.hit);
    }
    shake = Math.max(shake, p * 4.5);
  },
  post: d => {
    if (d.hit < 40) return;
    const p = Math.min(1, d.hit / 320);
    snd.post(.35 + p * .65); logSfx('post', .35 + p * .65);
    puff(d.x, d.y, d.b.z + 8, SPARK, 10 + p * 10);
    wave(d.x, d.y, .55);
    shake = Math.max(shake, 3 + p * 4);
    if (d.b.ball) {
      stage.squeeze(Math.atan2(d.y - d.b.y, d.x - d.b.x), d.hit);
      cheer = Math.max(cheer, .88);
      if (gaspCooldown <= 0) { snd.gasp(.82); logSfx('gasp', .8); gaspCooldown = 1.2; }
    } else crunch(d.b, d.x, d.y, d.hit * .8);
  },
  wall: d => {
    if (d.hit > 60) {
      snd.thud(Math.min(.5, d.hit / 700)); logSfx('thud', Math.min(.45, d.hit / 700));
      twirl(d.b, rnd(-5, 5), Math.min(1, d.hit / 600));
      crunch(d.b, d.x, d.y, d.hit * .7);
      if (d.b.ball) {
        stage.squeeze(Math.atan2(d.y - d.b.y, d.x - d.b.x), d.hit * .8);
        // Near-miss off the back wall just outside the post -> subtle crowd gasp
        if (Math.abs(d.x) > AX - 10 && Math.abs(d.y) > GOAL_W && Math.abs(d.y) < GOAL_W + 48 && d.hit > 140 && gaspCooldown <= 0) {
          snd.gasp(.55); cheer = Math.max(cheer, .62); gaspCooldown = 1.3;
        }
      }
    }
  },
  bumper: d => {
    pops[d.corner] = clock;
    snd.bumper(.85); logSfx('bumper', .8);
    puff(d.x, d.y, 10, SPARK, 10); wave(d.x, d.y, .6);
    if (d.b.ball) stage.squeeze(Math.atan2(d.y - d.b.y, d.x - d.b.x), d.hit);
    else stage.dent(m.bobbles.indexOf(d.b), d.b, look(d.b).yaw, d.x, d.y, d.hit * .5);
    twirl(d.b, rnd(-14, 14), .8);
  },
  boost: b => { snd.boost(); logSfx('boost'); puff(b.x, b.y, 4, '#e8c170', 12); },
  goo: b => { snd.goo(); logSfx('goo'); puff(b.x, b.y, 4, ['#a8ca58', '#468232'], 10); },
  ramp: () => { snd.ramp(); logSfx('ramp'); },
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
  o.replaceChildren(s);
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
  return t === offSeat ? 'You' : `${BOTS[set.foe].name} CPU`;
}

function setupBoard() {
  $('#board').style.cssText = `--a:${T(0).c};--b:${T(1).c}`;
  [0, 1].forEach(t => {
    $('#b' + t).innerHTML = clubBadge(kinds[t], T(t).c, T(t).d, true);
    $('#c' + t).textContent = T(t).code;
  });
  $('#shout').replaceChildren();
}

function start() {
  save();
  set.seat = offSeat;
  myCars = [0, 1, 2, 3];
  kinds = offSeat === 0 ? [set.side, set.oppSide] : [set.oppSide, set.side];
  names = [label(0), label(1)];
  atk = Math.random() < .5 ? 0 : 1;
  m = new Match(set.mode, Math.random() * 2 ** 32);
  paused = false; boxAges = {};
  listen(); repair(); m.kickoff('zone', 'zone'); fresh(); setupBoard();
  snd.setAmbient(true);
  if (friend()) { formSecond = 1 - atk; pickForms(atk); }
  else { formSecond = null; pickForms(offSeat); }
}

function startOnline(msg) {
  kinds = [...msg.clubs];
  netSeats = msg.seats || [[], []];
  netBot = msg.bot || 'normal';
  names = [0, 1].map(s => netSeats[s].length ? netSeats[s].map(p => p.name).join(' & ') : `${BOTS[netBot].name} CPU`);
  const meEntry = netSeats.flat().find(p => p.id === net.id);
  myCars = meEntry ? meEntry.cars : [0, 1, 2, 3];
  atk = msg.atk;
  m = new Match(msg.mode, msg.seed);
  paused = false; boxAges = {};
  listen(); repair(); m.kickoff('zone', 'zone'); fresh(); setupBoard();
  snd.setAmbient(true);
  oppFormReady = false; oppReady = false; myLocked = false; matePlans = {}; sentAim = '';
  const bs = botSide();
  if (bs >= 0 && net.isHost) net.send({ type: 'form', side: bs, form: choose(formsFor(bs))[0] });
  const ms = mySide();
  if (ms >= 0 && netSeats[ms][0]?.id === net.id) pickForms(ms);
  else { phase = 'wait_form'; close(); hud(); }
}

function repair() { wear = []; stage.cast(kinds, SIDES); stage.wipe(); }
function listen() { m.say = (k, d) => { if (k === 'knock') debugHit(d, m); HEAR[k]?.(d); }; }
function fresh() {
  bits = []; tape = []; sfxLog = []; film = null; reel = 0; pace = 1; pre = []; pops = {}; pendingSave = null; lastStrikeT = 0;
  stage.setZoom(1); $('#letterbox').hidden = true;
  looks = m.all.map(b => ({ yaw: b.team ? Math.PI : 0, w: 0, arm: 0, spin: 0, lean: 0, prec: 0, tilt: 0, way: 0, tum: 0, speed: 0, steer: 0, roll: 0, fwd: 1 }));
}

function pickForms(t) {
  phase = 'form'; picking = t; oppFormReady = false; myLocked = false;
  const v = turned(), list = formsFor(t), w = t ? 1 : -1, role = t === atk ? 'Attack' : 'Defence';
  const saved = set.lastForms[t]?.[role];
  forms[t] = list.some(([k]) => k === saved) ? saved : list[0][0];
  if (!online() && !friend()) forms[1 - t] = choose(formsFor(1 - t))[0];
  else if (!online() && friend() && formSecond !== null) {
    const otherRole = (1 - t) === atk ? 'Attack' : 'Defence';
    const otherSaved = set.lastForms[1 - t]?.[otherRole];
    const otherList = formsFor(1 - t);
    forms[1 - t] = otherList.some(([k]) => k === otherSaved) ? otherSaved : otherList[0][0];
  } else if (online()) forms[1 - t] = formsFor(1 - t)[0][0];
  hud();
  const show = k => {
    forms[t] = k; set.lastForms[t][role] = k; save();
    m.kickoff(...forms); fresh();
    $('#menu').querySelectorAll('[data-k]').forEach(b => b.setAttribute('aria-pressed', b.dataset.k === k));
  };
  const view = v ? t ? '-232 -345 464 435' : '-232 -90 464 435' : t ? '-90 -232 435 464' : '-345 -232 435 464', ball = 26 * (atk ? 1 : -1);
  const sideCls = v ? (t ? 'opp-bottom' : 'opp-top') : (t ? 'opp-left' : 'opp-right');
  const whoTag = online() || friend() ? `${label(t)} · ` : '';
  const roleTag = t === atk ? 'Kickoff · Attack' : 'Defending kickoff';
  menu(`<h2><small>${whoTag}${roleTag}</small>${t === atk ? 'Pick attack' : 'Pick defence'}</h2><div class="forms">${list.map(([k, f]) => `<button data-k="${k}"><svg viewBox="${view}" shape-rendering="crispEdges" aria-hidden="true"><g transform="${v ? 'rotate(-90)' : ''}"><path d="M0-203V203M-330-203H330V203H-330ZM${330 * w}-136H${235 * w}V136H${330 * w}" stroke="#efe8d5" stroke-opacity=".6" stroke-width="6" fill="none"/><circle r="71" stroke="#efe8d5" stroke-opacity=".6" stroke-width="6" fill="none"/><path d="M${330 * w}-105V105" stroke="${T(t).c}" stroke-width="16"/><circle cx="${ball}" r="17" fill="#ebede9" stroke="#090a14" stroke-width="7"/>${f.at.map(([x, y]) => `<rect x="${(t ? -x : x) - 23}" y="${y - 23}" width="46" height="46" fill="${T(t).c}" stroke="#090a14" stroke-width="9"/>`).join('')}</g></svg><span><b>${f.name}</b><small>${f.note.join('<br>')}</small></span></button>`).join('')}</div><button class="main" id="play">Line up</button>`, `strip ${sideCls}`);
  $('#menu').querySelectorAll('[data-k]').forEach(b => b.onclick = () => { snd.ui('click'); show(b.dataset.k); });
  show(forms[t]);
  $('#play').onclick = () => {
    snd.ui('lock');
    if (online()) {
      net.send({ type: 'form', form: forms[t] });
      phase = 'wait_form';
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

function kickoffPlay() {
  m.kickoff(...forms); fresh(); close();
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

function newTurn() {
  debugReset(); m.startTurn(); stage.heal(.08);
  const mine = mySide();
  plans = [[], []];
  if (!friend()) plans[mine] = pre;
  pre = []; if (online()) showMates();
  oppReady = false; myLocked = false;
  if (m.fresh?.length) { for (const id of m.fresh) boxAges[id] = 0; snd.ui('drop'); }
  const bs = botSide();
  if (bs >= 0) { const k = botUse(m, bs); if (k) { shout(POWERS[k].name, bs, true); snd.ui('power'); } }
  snap = m.clone(); foePlan = null;
  turnFirst = friend() ? (atk + m.turn - 1) & 1 : mine;
  aim(turnFirst, !!(drag && !drag.shift) || !!sel);
}

let snap = null, foePlan = null;
function again() { if (online() || !snap || !m || !/plan|show|play|rest/.test(phase) || m.winner !== null) return; const mine = plans, s = offSeat; then = null; wait = 0; if (phase !== 'plan') foePlan = plans[1 - s]; debugReset(); m = snap.clone(); listen(); m.resize(); fresh(); plans = [[], []]; plans[s] = mine[s]; aim(s); }
const canPre = () => !friend() && !paused && (phase === 'play' || (phase === 'rest' && m?.scored === null));
const readyCar = b => b && b.team === mySide() && (!online() || myCars.includes(b.i)) && Math.hypot(b.vx, b.vy) < 40 && b.z <= 1;
const activePlans = () => phase === 'plan' ? plans[who] : pre;
function aim(t, keep = false) { who = t; phase = 'plan'; left = TUNE.planTime; placing = false; spot = null; if (!keep) drag = sel = undo = null; hud(); }
function drop() { if (undo) activePlans()[undo.b.i] = undo.p; undo = drag = sel = null; hud(); }
const hold = b => { sel = b; undo = { b, p: activePlans()[b.i] }; };

function lock() {
  if (phase !== 'plan' || paused) return;
  placing = false; drag = sel = spot = undo = null; snd.ui('lock');
  if (online()) {
    myLocked = true; phase = 'wait_net';
    net.send({ type: 'plan', turn: m.turn, plan: plans[mySide()].map(p => p || null) });
    hud();
    return;
  }
  if (friend() && who === turnFirst) {
    const nextWho = 1 - turnFirst;
    phase = 'pass'; hud();
    menu(`<h2>${label(nextWho)} to aim</h2><p>${label(turnFirst)}’s arrows are hidden. Hand over, then start.</p><div class="acts"><button class="main" id="ready" style="width:100%">Start</button></div>`);
    $('#ready').onclick = () => { snd.ui('click'); close(); aim(nextWho); };
    return;
  }
  phase = 'think'; hud(); const mine = ++asked, bs = botSide();
  setTimeout(async () => {
    const plan = bs < 0 ? null : foePlan || await thinkAsync(m, bs, set.foe);
    if (phase !== 'think' || mine !== asked) return;
    if (plan) plans[bs] = plan;
    revealAndLaunch();
  }, 30);
}

function revealAndLaunch() {
  phase = 'show'; hud();
  later(REVEAL, () => {
    m.launch(plans); phase = 'play'; acc = 0; tape = []; sfxLog = []; reel = 0; lastStrikeT = 0; pendingSave = null;
    tape.push({ t: 0, at: m.all.map(({ x, y, z, vx, vy, r }) => ({ x, y, z, vx, vy, r })), looks: looks.map(l => ({ ...l, phase: 'play' })) });
    snd.rev(); kickOff(); hud();
  });
}

const MUD = ['#5f4d32', '#7c6a41', '#36612e'];
function kickOff() { for (const b of m.bobbles) { const v = Math.hypot(b.vx, b.vy); if (v < 220) continue; const n = calm ? 1 : Math.round(v / 130); for (let i = 0; i < n; i++) bits.push({ x: b.x - b.vx / v * 14 + rnd(-7, 7), y: b.y - b.vy / v * 14 + rnd(-7, 7), z: 2, vx: -b.vx * rnd(.1, .3) + rnd(-30, 30), vy: -b.vy * rnd(.1, .3) + rnd(-30, 30), vz: rnd(50, 130), c: choose(MUD), t: rnd(.35, .7), s: rnd(2, 4.5) }); } }

function over() {
  const goal = m.scored, r = m.settle(); phase = 'rest'; pendingSave = null;
  if (goal !== null || r === 'end') { pre = []; drag = sel = undo = null; }
  hud();
  if (goal !== null) {
    atk = 1 - goal;
    film = { goal: reel, strike: lastStrikeT, scorer: goal };
    goalBoard(goal);
    snd.horn(); snd.crowd(1); snd.thud(.9);
    shake = calm ? 0 : 9; flash = calm ? 0 : .32;
    wave(m.ball.x, m.ball.y, 1);
    puff(m.ball.x, m.ball.y, 20, [T(goal).c, '#ebede9', '#e8c170'], 60, 260);
  } else if (r === 'golden') shout('Next goal wins', undefined, true);
  const next = () => {
    if (r === 'end') return ended();
    if (goal !== null) {
      repair();
      if (online()) {
        const bs = botSide();
        if (bs >= 0 && net.isHost) net.send({ type: 'form', side: bs, form: choose(formsFor(bs))[0] });
        const ms = mySide();
        if (ms >= 0 && netSeats[ms][0]?.id === net.id) pickForms(ms);
        else { phase = 'wait_form'; close(); hud(); }
      } else if (friend()) { formSecond = 1 - atk; pickForms(atk); }
      else { formSecond = null; pickForms(offSeat); }
      return;
    }
    newTurn();
  };
  later(goal !== null ? 2.15 : r === 'golden' ? 1.4 : .25, goal !== null && !calm && tape.length > 8 ? () => replay(next) : next);
}

// Broadcast goal replay: letterbox overlay, smooth ball zoom, strike & line slow-mo, recorded match audio, clean Skip.
function replay(next) {
  phase = 'replay'; const end = tape.at(-1).t, startT = Math.max(tape[0].t, film.goal - 3.4);
  const audio = sfxLog.filter(e => e.t >= startT).map(e => ({ ...e, done: false }));
  film = { t: startT, start: startT, end: Math.min(end, film.goal + .9), goal: film.goal, strike: film.strike, scorer: film.scorer, m: m.clone(), looks: looks.map(l => ({ ...l })), audio, next, i: 0 };
  film.m.say = null;
  flash = .25; snd.whoosh();
  $('#letterbox').hidden = false;
  roll(0);
  const o = $('#shout');
  o.className = 'replay';
  o.style.setProperty('--c', T(film.scorer).c);
  o.innerHTML = `<div class="rbar"><span class="rtag">Goal Replay</span><span class="rsub">${T(film.scorer).club} · Tap or Space to skip</span></div>`;
  hud();
}
function cutFilm() {
  if (!film) return;
  const f = film.next;
  $('#shout').replaceChildren(); $('#letterbox').hidden = true;
  stage.setZoom(1);
  film = null; f();
}
function roll(dt) {
  const f = film, was = f.m.ball;
  if (dt > 0) {
    const atStrike = f.strike > f.start + .15 && Math.abs(f.t - f.strike) < .22;
    const atLine = f.t > f.goal - .36 && f.t < f.goal + .18;
    f.t += dt * (atLine ? .42 : atStrike ? .58 : 1);
    if (f.t >= f.end) return cutFilm();
    for (const ev of f.audio) {
      if (!ev.done && ev.t <= f.t) { ev.done = true; snd[ev.fn]?.(...ev.args); }
    }
  }
  while (f.i < tape.length - 2 && tape[f.i + 1].t <= f.t) f.i++;
  const a = tape[f.i], b = tape[Math.min(tape.length - 1, f.i + 1)], k = clamp((f.t - a.t) / Math.max(.001, b.t - a.t), 0, 1), x = was.x, y = was.y, on = f.on; f.on = true;
  f.m.all.forEach((q, i) => {
    for (const p of ['x', 'y', 'z', 'vx', 'vy', 'r']) q[p] = a.at[i][p] + (b.at[i][p] - a.at[i][p]) * k;
    const l = f.looks[i], A = a.looks[i], B = b.looks[i];
    Object.assign(l, A);
    l.yaw = A.yaw + Math.atan2(Math.sin(B.yaw - A.yaw), Math.cos(B.yaw - A.yaw)) * k;
  });
  if (dt > 0 && on) stage.roll(f.m.ball.x - x, f.m.ball.y - y);
  if (!calm) {
    const prog = clamp((f.t - f.start) / Math.max(.2, f.goal - f.start), 0, 1);
    const z = 1.08 + .48 * (prog * prog * (3 - 2 * prog));
    stage.setZoom(z, f.m.ball.x, f.m.ball.y);
  }
}

function ended() {
  phase = 'menu'; paused = false; stage.setZoom(1); $('#letterbox').hidden = true;
  snd.whistle('fulltime'); snd.crowd(.85); snd.setAmbient(false);
  const w = m.winner;
  const side = t => `<div class="${t === w ? 'won' : ''}" style="--c:${T(t).c}">${clubBadge(kinds[t], T(t).c, T(t).d, true)}<canvas class="face"></canvas><span>${T(t).club}<small>${label(t)}</small></span><b>${m.score[t]}</b></div>`;
  const heading = online() ? (w === mySide() ? 'You win' : 'You lose') : friend() ? label(w) + ' wins' : w === offSeat ? 'You win' : 'You lose';
  const acts = online()
    ? `<button id="home">Leave room</button><button class="main" id="again">Back to lobby</button>`
    : `<button id="home">Match lobby</button><button class="main" id="again">Play again</button>`;
  menu(`<h1>${heading}</h1><div class="final">${side(0)}${side(1)}</div><p>Full time after ${m.turn} turn${m.turn > 1 ? 's' : ''}</p><div class="acts">${acts}</div>`, 'end');
  $('#menu').querySelectorAll('.face').forEach((c, t) => face(c, kinds[t]));
  $('#again').onclick = () => { snd.ui('click'); if (online()) net.send({ type: 'lobby' }); else start(); };
  $('#home').onclick = () => { snd.ui('click'); if (online()) { net.leave(); title(); } else lobby(); };
}

// --- Network event handler ---
function onNet(msg) {
  if (msg.type === 'err') { netNotice = msg.text; if (phase === 'menu') { if (online()) lobby(); else onlineMenu(); } else shout(msg.text, undefined, true); return; }
  if (msg.type === 'disconnected') { netNotice = 'Disconnected from room'; m = null; snd.setAmbient(false); stage.setZoom(1); $('#letterbox').hidden = true; title(); return; }
  if (msg.type === 'opp_left') { netNotice = 'Opponent left the room'; phase = 'menu'; then = null; snd.setAmbient(false); stage.setZoom(1); $('#letterbox').hidden = true; lobby(); return; }
  if (msg.type === 'room') { netNotice = ''; if (phase === 'menu' || phase === 'end') lobby(); return; }
  if (msg.type === 'match_start') { startOnline(msg); return; }
  if (msg.type === 'opp_form') { oppFormReady = true; hud(); return; }
  if (msg.type === 'kickoff') { forms = msg.forms; kickoffPlay(); return; }
  if (msg.type === 'power') {
    if (m && m.use(msg.side, msg.at)) {
      if (msg.kind === 'swap') shake = 6;
      if (msg.side !== mySide()) {
        shout(POWERS[msg.kind].name, msg.side, true);
        if (msg.unlocked && phase === 'wait_net') {
          myLocked = false; phase = 'plan'; left = Math.max(left, 5);
          flashHint(`Opponent used ${POWERS[msg.kind].name} — adjust your moves`);
        }
      }
      spent(msg.kind);
    }
    return;
  }
  if (msg.type === 'mate_plan') { matePlans[msg.id] = msg; if (m && (phase === 'plan' || phase === 'wait_net')) showMates(); return; }
  if (msg.type === 'player_ready') { if (msg.side !== mySide()) oppReady = true; hud(); return; }
  if (msg.type === 'need_bot') {
    thinkAsync(m, msg.side, netBot).then(plan => net.send({ type: 'bot_plan', turn: msg.turn, plan: plan.map(p => p || null) }));
    return;
  }
  if (msg.type === 'launch') {
    plans = msg.plans.map(p => (p || []).map(v => v || undefined));
    revealAndLaunch();
  }
}

function menu(html, how = '') {
  const el = $('#menu'), had = el.contains(document.activeElement), off = !m || phase === 'menu';
  el.className = how; el.innerHTML = `<div>${html}</div>`; el.hidden = false; el.scrollTop = 0;
  $('#board').hidden = $('#corner').hidden = off;
  $('#dock').hidden = off || phase === 'form' || phase === 'wait_form' || paused;
  $('#hint').hidden = true;
  el.onpointerdown = () => snd.wake();
  if (had) el.querySelector('.main')?.focus();
}
function close() { $('#menu').hidden = true; $('#board').hidden = $('#corner').hidden = $('#dock').hidden = false; }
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

function title() {
  if (online()) net.leave();
  phase = 'menu'; paused = false; then = null; m = null;
  stage.setZoom(1); $('#letterbox').hidden = true; $('#shout').replaceChildren();
  snd.setAmbient(false);
  const note = netNotice ? `<p class="notice">${netNotice}</p>` : '';
  menu(`<div class="hero">${CREST}<div class="brand"><small class="sub">Car Football League</small><h1>Bobble Cars</h1></div></div>
    ${note}
    <div class="cta"><button class="main" id="play">Play Match</button><button id="online">Online Room</button><button id="rules">How to Play</button></div>
    <div class="subcta"><button id="settings">Settings</button><button id="soundbtn">${snd.on ? 'Sound: On' : 'Sound: Muted'}</button></div>`, 'title');
  netNotice = '';
  $('#play').onclick = () => { snd.ui('click'); lockLandscape(); offSeat = set.seat; lobby(); };
  $('#online').onclick = () => { snd.ui('click'); lockLandscape(); onlineMenu(); };
  $('#settings').onclick = () => { snd.ui('click'); settingsModal(title); };
  $('#rules').onclick = () => { snd.ui('click'); rulesModal(title); };
  $('#soundbtn').onclick = () => {
    snd.wake(); set.muted = !set.muted; snd.setMute(set.muted); save(); tools();
    $('#soundbtn').textContent = snd.on ? 'Sound: On' : 'Sound: Muted';
    if (snd.on) snd.ui('click');
  };
}

function settingsModal(back) {
  modalBack = back;
  const curCarBtn = carBtnMode();
  const rotRow = isTouch() || isPhoneSize() ? '' : `<fieldset class="gap"><legend>Pitch angle</legend><div class="row"><button data-rot="0" aria-pressed="${!turned()}">Landscape</button><button data-rot="1" aria-pressed="${turned()}">Rotated</button></div></fieldset>`;
  menu(`<h2>Settings</h2>
    <fieldset class="gap"><legend>Aiming</legend>${opts('aim', [['drag', 'Drag', 'Pull arrow from car'], ['click', 'Click to aim', 'Pick car, then spot']])}</fieldset>
    <fieldset class="gap"><legend>Stadium lighting</legend>${opts('light', Object.entries(LIGHTS).map(([k, l]) => [k, l.name]))}</fieldset>
    <fieldset class="gap"><legend>Ball style</legend>${opts('ball', Object.entries(BALLS).map(([k, b]) => [k, b.name]))}</fieldset>
    <fieldset class="gap"><legend>Solo turn clock (vs CPU)</legend>${opts('soloClock', [['off', 'Off', 'Take your time'], ['on', '15 seconds', 'Match clock']])}</fieldset>
    <fieldset class="gap"><legend>Next car button</legend>${opts('carBtn', [['off', 'Off'], ['left', 'Left thumb'], ['right', 'Right thumb']], curCarBtn)}</fieldset>
    ${rotRow}
    <fieldset class="gap"><legend>Audio</legend><div class="volrow"><button id="smute">${snd.on ? 'Mute' : 'Unmute'}</button><input id="svol" type="range" min="0" max="100" value="${Math.round(set.vol * 100)}" aria-label="Volume"><output id="svolout">${Math.round(set.vol * 100)}%</output></div></fieldset>
    <div class="acts"><button class="main" id="done" style="width:100%">Done</button></div>`, 'settings');
  choices((s, k) => {
    if (s === 'ball') stage.setBall(k);
    if (s === 'light') stage.setLight(k);
    if (s === 'carBtn' || s === 'soloClock') { bars = null; hud(); }
  });
  $('#menu').querySelectorAll('[data-rot]').forEach(b => b.onclick = () => {
    snd.ui('click'); set.turned = b.dataset.rot === '1'; drop(); save();
    $('#menu').querySelectorAll('[data-rot]').forEach(o => o.setAttribute('aria-pressed', o === b));
  });
  $('#svol').oninput = e => {
    const v = Number(e.target.value) / 100;
    set.vol = v; snd.volume = v;
    if (v > 0 && set.muted) { set.muted = false; snd.setMute(false); $('#smute').textContent = 'Mute'; }
    $('#svolout').textContent = `${e.target.value}%`;
    save(); tools();
  };
  $('#smute').onclick = () => {
    snd.wake(); set.muted = !set.muted; snd.setMute(set.muted); save(); tools();
    $('#smute').textContent = snd.on ? 'Mute' : 'Unmute';
    if (snd.on) snd.ui('click');
  };
  $('#done').onclick = () => { snd.ui('click'); back(); };
}

function rulesModal(back) {
  modalBack = back;
  menu(`<h2>How to Play</h2>
    <p>Aim your cars, then both teams launch at once. Two grass stripes of pull is full power; bring an arrow back to the car to cancel. You can also pre-aim cars that stop moving during a turn.</p>
    <p>Drive into a supply crate on the halfway line to win a power-up (up to two crates can sit on the pitch at once).</p>
    <dl>${Object.entries(POWERS).map(([k, p]) => `<div>${icon(k)}<dt>${p.name}</dt><dd>${p.text}</dd></div>`).join('')}</dl>
    <div class="acts"><button class="main" id="done" style="width:100%">Back</button></div>`, 'rules');
  $('#done').onclick = () => { snd.ui('click'); back(); };
}

function pauseMenu() {
  if (!m || phase === 'menu') return;
  paused = true; modalBack = resumeMatch;
  const restartBtn = !online() ? `<button id="prestart">Restart match</button>` : '';
  menu(`<h2>Match Paused</h2>
    <div class="stack">
      <button class="main" id="presume">Resume</button>
      <button id="psettings">Settings</button>
      <button id="prules">How to Play</button>
      ${restartBtn}
      <button class="danger" id="pleave">${online() ? 'Leave room' : 'Leave match'}</button>
    </div>`, 'pause');
  $('#presume').onclick = () => { snd.ui('click'); resumeMatch(); };
  $('#psettings').onclick = () => { snd.ui('click'); settingsModal(pauseMenu); };
  $('#prules').onclick = () => { snd.ui('click'); rulesModal(pauseMenu); };
  if ($('#prestart')) $('#prestart').onclick = () => { snd.ui('click'); paused = false; start(); };
  $('#pleave').onclick = () => { snd.ui('click'); paused = false; if (online()) net.leave(); title(); };
}

function resumeMatch() {
  paused = false; modalBack = null;
  if (phase === 'form') { pickForms(picking); return; }
  close(); hud();
}

function onlineMenu(prefill = '') {
  phase = 'menu'; then = null;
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
    try { await net.create(getName(), set.side, set.mode); } catch (e) { netNotice = e.message; onlineMenu($('#rcode').value); }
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

function stepClub(cur, other, dir) {
  let idx = CLUB_KEYS.indexOf(cur);
  for (let n = 0; n < CLUB_KEYS.length; n++) {
    idx = (idx + dir + CLUB_KEYS.length) % CLUB_KEYS.length;
    if (CLUB_KEYS[idx] !== other) return CLUB_KEYS[idx];
  }
  return cur;
}

function lobby() {
  phase = 'menu'; paused = false; then = null;
  const isNet = online(), r = net.room;
  if (!isNet && set.side === set.oppSide) set.oppSide = CLUB_KEYS.find(k => k !== set.side);
  const clubs = isNet ? r.clubs : (offSeat === 1 ? [set.oppSide, set.side] : [set.side, set.oppSide]);
  const curMode = isNet ? r.mode : set.mode;
  const curBot = isNet ? r.bot : set.foe;
  const mySeat = isNet ? net.side : offSeat;
  const pLeft = isNet ? r.players.filter(p => p.seat === 0) : (offSeat === 0 ? [{ name: 'You', me: true }] : friend() ? [{ name: 'Player 1', me: true }] : []);
  const pRight = isNet ? r.players.filter(p => p.seat === 1) : (offSeat === 1 ? [{ name: 'You', me: true }] : friend() ? [{ name: 'Player 2', me: true }] : []);
  const bench = isNet ? r.players.filter(p => p.seat === -1) : [];
  const hasCpu = isNet ? (pLeft.length === 0 || pRight.length === 0) : !friend();

  const sidePanel = (s, club, list) => {
    const C = SIDES[club];
    const tag = s === 0 ? 'Home · Left' : 'Away · Right';
    const isMine = isNet ? mySeat === s : (friend() || offSeat === s);
    const canCycle = isNet ? (mySeat === s || net.isHost) : true;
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
    return `<section class="side${isMine ? ' mine' : ''}" style="--c:${C.c}">
      <header><span>${tag}</span><div class="slots">${seatsHtml}</div></header>
      <div class="carousel">
        <button class="arr" data-step="${s}" data-dir="-1"${canCycle ? '' : ' disabled'} aria-label="Previous club">◀</button>
        <div class="show" style="--c:${C.c}">
          ${clubBadge(club, C.c, C.d)}
          <canvas class="face" data-club="${club}"></canvas>
          <div><b>${C.club}</b><i>${C.name} · ${C.code}</i></div>
        </div>
        <button class="arr" data-step="${s}" data-dir="1"${canCycle ? '' : ' disabled'} aria-label="Next club">▶</button>
      </div>
      ${joinBtn}
    </section>`;
  };

  const head = isNet
    ? `<div class="lhead"><h2>Match Lobby</h2><div class="roombar"><span class="code">Room <b>${r.code}</b></span><button id="copy">Copy link</button></div></div>`
    : `<div class="lhead"><h2>Match Lobby</h2><div class="modebar"><button data-offmode="bot" aria-pressed="${!friend()}">vs CPU</button><button data-offmode="friend" aria-pressed="${friend()}">Local 2P</button></div></div>`;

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
    ? `<p class="linfo">First to ${MODES[curMode].goals}${hasCpu ? ` · ${BOTS[curBot].name} CPU` : ''} · Waiting for host</p>`
    : `<div class="lopts"><fieldset><legend>Match length</legend><div class="row">${Object.entries(MODES).map(([k, q]) => `<button data-lmode="${k}" aria-pressed="${curMode === k}">First to ${q.goals}</button>`).join('')}</div></fieldset>${
        hasCpu ? `<fieldset><legend>CPU skill</legend><div class="row">${Object.entries(BOTS).map(([k, b]) => `<button data-lbot="${k}" aria-pressed="${(curBot === 'friend' ? 'normal' : curBot) === k}">${b.name}</button>`).join('')}</div></fieldset>` : ''
      }</div>`;

  const readyToStart = isNet ? (net.isHost && (pLeft.length > 0 || pRight.length > 0)) : true;
  const me = isNet ? net.me : null;
  const mainBtn = isNet
    ? (net.isHost
        ? `<button class="main" id="play"${readyToStart ? '' : ' disabled'}>${readyToStart ? 'Kick off' : 'Join a side first'}</button>`
        : `<button class="main" id="ready"${mySeat >= 0 ? '' : ' disabled'}>${me?.ready ? 'Not ready' : 'Ready up'}</button>`)
    : `<button class="main" id="play">Kick off</button>`;

  menu(`${head}${note}<div class="split2">${sidePanel(0, clubs[0], pLeft)}${sidePanel(1, clubs[1], pRight)}</div>${playersBar}${modeRow}<div class="acts"><button id="back">${isNet ? 'Leave room' : 'Back'}</button>${mainBtn}</div>`, 'lobby');

  idleCars = [...$('#menu').querySelectorAll('canvas[data-club]')].map(c => {
    const k = c.dataset.club, p = makeIdlePreview(k, SIDES[k].c, SIDES[k].d);
    p.tick(c, .016, calm);
    return { c, p };
  });

  $('#menu').querySelectorAll('[data-step]').forEach(b => b.onclick = () => {
    snd.ui('click');
    const s = Number(b.dataset.step), dir = Number(b.dataset.dir);
    const next = stepClub(clubs[s], clubs[1 - s], dir);
    if (isNet) { net.send({ type: 'club', side: s, club: next }); if (s === mySeat) { set.side = next; save(); } return; }
    if ((offSeat === 1 && s === 1) || (offSeat !== 1 && s === 0)) set.side = next; else set.oppSide = next;
    save(); lobby();
  });

  $('#menu').querySelectorAll('[data-seat]').forEach(b => b.onclick = () => {
    snd.ui('click');
    const s = Number(b.dataset.seat);
    if (isNet) { net.send({ type: 'seat', side: s }); return; }
    offSeat = s; set.seat = s; save(); lobby();
  });

  $('#menu').querySelectorAll('[data-lmode]').forEach(b => b.onclick = () => {
    snd.ui('click');
    if (isNet) net.send({ type: 'mode', mode: b.dataset.lmode });
    else { set.mode = b.dataset.lmode; save(); lobby(); }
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
    if ($('#play')) $('#play').onclick = () => { snd.ui('lock'); lockLandscape(); net.send({ type: 'start' }); };
    if ($('#ready')) $('#ready').onclick = () => { snd.ui('click'); net.send({ type: 'ready', ready: !me?.ready }); };
    $('#back').onclick = () => { snd.ui('click'); net.leave(); title(); };
  } else {
    $('#back').onclick = () => { snd.ui('click'); title(); };
    $('#play').onclick = () => { snd.ui('lock'); lockLandscape(); start(); };
  }
}

function hud() {
  if (!m) return;
  const on = phase === 'plan', waiting = phase === 'wait_net', aimed = on ? aimedCount() : 0;
  const maxTurns = MODES[m.mode].turns, remTurns = Math.max(0, maxTurns - m.turn);
  [0, 1].forEach(t => $('#s' + t).textContent = m.score[t]);
  $('#turn').textContent = m.golden ? 'Golden Goal' : remTurns <= 10 && m.turn > 0 ? `${remTurns} turns left` : `First to ${MODES[m.mode].goals}`;
  const boxes = m.boxes?.length || 0;
  $('#box').textContent = !m.turn ? '' : boxes >= 2 ? '2 crates out' : boxes === 1 ? `1 crate · next in ${m.untilBox}` : m.untilBox <= 1 ? 'Crate next turn' : `Crate in ${m.untilBox}`;

  // Ready + Clock only visible during planning / waiting
  const startEl = $('#start'), go = $('#go'), total = online() ? myCars.length : 4;
  startEl.hidden = !(on || waiting) || paused;
  $('#clock').hidden = !clockActive() || !on;
  go.disabled = !on;
  go.classList.toggle('all', on && aimed === total);
  go.textContent = waiting ? 'Locked' : aimed === total ? `Go! ${total}/${total}` : aimed > 0 ? `Ready ${aimed}/${total}` : 'Ready';
  ticks();

  const bs = botSide();
  [0, 1].forEach(t => {
    const b = $('#p' + t), k = m.hand[t], p = POWERS[k];
    const mine = t === who && t !== bs && (!online() || t === mySide());
    const now = mine && on && p;
    b.disabled = !now;
    b.className = 'power' + (p ? ' has' : '') + (mine ? ' mine' : ' alt');
    b.setAttribute('aria-pressed', !!(now && placing));
    if (!p) { b.innerHTML = ''; return; }
    if (!mine) { b.innerHTML = `${icon('mystery')}<span><b>Power-up</b><small>Hidden</small></span>`; return; }
    b.innerHTML = `${icon(k)}<span><b>${now && placing ? (p.use === 'bobble' ? (k === 'moveplayer' ? 'Pick any car' : 'Pick your car') : p.aim ? 'Place & aim' : 'Tap pitch') : p.name}</b><small>${p.text}</small></span>${now ? (placing ? '<em>Cancel</em>' : '<em>Use<i> (P)</i></em>') : ''}`;
  });

  const cb = carBtnMode();
  const hasPreCar = canPre() && m.bobbles.some(readyCar);
  const nc = $('#nextcar'), showNc = cb !== 'off' && (on || hasPreCar) && !placing && !paused;
  nc.hidden = !showNc;
  if (showNc) nc.innerHTML = `${icon('next')}<span>Next car</span>`;
  $('#ui').classList.toggle('cb-left', cb === 'left');
  $('#ui').classList.toggle('cb-right', cb === 'right');

  const h = $('#hint'); let msg = '';
  if (paused) msg = '';
  else if (hintFlashT > 0 && hintFlash) msg = hintFlash;
  else if (phase === 'wait_form') msg = 'Formation locked — waiting for opponent';
  else if (phase === 'wait_net') msg = 'Moves locked — waiting for opponent';
  else if (online() && phase === 'form' && oppFormReady) msg = 'Opponent lined up — pick your formation';
  else if (online() && on && oppReady) msg = 'Opponent is ready';
  else if (on && placing && m.hand[who]) {
    const k = m.hand[who], p = POWERS[k];
    msg = p.use === 'bobble'
      ? (k === 'moveplayer' ? `Click any car for ${p.name}` : `Click one of your cars for ${p.name}`)
      : p.aim ? `Drag on the pitch to place and turn ${p.name}` : `Click the pitch to place ${p.name}`;
  } else if (on && m.turn <= 1 && aimed === 0) {
    msg = set.aim === 'click'
      ? `Click a car, then click where to aim it`
      : `Drag from your cars to aim, then hit Ready`;
  }
  h.textContent = msg; h.hidden = !msg;
}

function ticks() {
  const on = phase === 'plan' && clockActive(), n = on ? Math.max(0, Math.ceil(left)) : 0, c = $('#clock');
  c.textContent = on ? n : '';
  c.className = on && n <= 5 ? 'low' : '';
}
function tools() {
  for (const [id, i, t, tip] of [
    ['mute', snd.on ? 'sound' : 'mute', snd.on ? 'Sound' : 'Muted', 'Mute or unmute sound'],
    ['quit', 'menu', 'Menu', 'Pause, settings, or leave match'],
  ]) {
    const b = $('#' + id);
    b.innerHTML = `${icon(i)}<span>${t}</span>`;
    b.title = tip; b.setAttribute('aria-label', t);
  }
}
function spent(k) {
  placing = false; spot = null; snd.ui('power');
  const p = POWERS[k]; if (p.resets) left = TUNE.planTime;
  hud();
}
const usePower = () => {
  snd.wake(); const k = m?.hand[who]; if (phase !== 'plan' || paused || !k) return;
  if (undo) drop();
  if (POWERS[k].use === 'now') {
    if (online()) { net.send({ type: 'power', kind: k, at: {} }); return; }
    if (m.use(who)) { if (k === 'swap') shake = 6; spent(k); }
  } else { placing = !placing; sel = spot = null; snd.ui(placing ? 'click' : 'cancel'); hud(); }
};
function cycleCar() {
  const preAim = canPre();
  if (!m || paused || (phase !== 'plan' && !preAim) || placing) return;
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
$('#goland').onclick = () => { snd.wake(); snd.ui('click'); lockLandscape(); };
document.addEventListener('fullscreenchange', () => {
  if (!document.fullscreenElement) { try { screen.orientation?.unlock?.(); } catch {} }
  bars = null;
});
$('#p0').onclick = () => who === 0 && usePower();
$('#p1').onclick = () => who === 1 && usePower();
$('#go').onclick = () => { snd.wake(); if (phase === 'plan') drop(); lock(); };
$('#mute').onclick = () => { snd.wake(); set.muted = !set.muted; snd.setMute(set.muted); save(); tools(); if (snd.on) snd.ui('click'); };
$('#quit').onclick = () => { snd.wake(); snd.ui('click'); if (paused) resumeMatch(); else pauseMenu(); };

let wasTurned = turned();
addEventListener('resize', () => {
  if (phase === 'replay') stage.setZoom(1);
  if (turned() !== wasTurned) { wasTurned = turned(); if (phase === 'form' && !paused) pickForms(picking); }
});
$('#ui').addEventListener('click', e => { if (e.detail) document.activeElement?.blur?.(); });
addEventListener('keydown', e => {
  const on = e.target.tagName, go = e.key === 'Enter' || e.key === ' ';
  if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || on === 'SELECT' || go && /BUTTON|SUMMARY|INPUT|TEXTAREA/.test(on)) return;
  if (go) { e.preventDefault(); snd.wake(); if (phase === 'replay') cutFilm(); else if ($('#menu').hidden) lock(); else $('#menu .main')?.click(); }
  if (e.key === 'p' || e.key === 'P') usePower();
  if (e.key === 'd' || e.key === 'D') debugFlip();
  if (DBG.on && (e.key === 'r' || e.key === 'R')) again();
  if (e.key === 'Escape') {
    if (paused) { resumeMatch(); return; }
    if (placing || drag || undo || sel) { placing = false; spot = null; drop(); snd.ui('cancel'); hud(); return; }
    if (m && phase !== 'menu') pauseMenu();
  }
});

const near = (e, any, onlyReady = false) => {
  const [gx, gy] = stage.world(e), [bx, by] = stage.world(e, 14);
  let best = null, d = Math.max(e.pointerType === 'mouse' ? 38 : 44, (e.pointerType === 'mouse' ? 30 : 50) / stage.scale);
  for (const b of m.bobbles) { const q = Math.min(Math.hypot(b.x - gx, b.y - gy), Math.hypot(b.x - bx, b.y - by)); if ((any || canControl(b)) && (!onlyReady || readyCar(b)) && q < d) { d = q; best = b; } }
  return best;
};
const DEAD = 10, HALFWAY = 55, FULL = 110, LEAST = 36, top = b => TUNE.launch * (b.big ? TUNE.bighead.launch : 1);
function rollOf(v) { const { drag: d, rub: r } = TUNE.bobble; return d < .001 ? r ? v * v / 2 / r : v : r ? v / d - r / d / d * Math.log1p(v * d / r) : v / d; }
const floorOf = b => Math.min(.4, LEAST / rollOf(top(b)));
function powerOf(b, d) {
  if (d < DEAD) return 0; if (d >= FULL) return 1; const least = floorOf(b), part = d < HALFWAY ? least + (.5 - least) * (d - DEAD) / (HALFWAY - DEAD) : d / FULL, v = top(b), far = part * rollOf(v);
  let lo = 0, hi = 1; for (let i = 0; i < 24; i++) { const q = (lo + hi) / 2; if (rollOf(v * q) < far) lo = q; else hi = q; } return hi;
}
function dragOf(b, l) { const v = top(b), part = Math.min(1, rollOf(v * l) / rollOf(v)), least = floorOf(b); return part >= .5 ? part * FULL : part > least ? DEAD + (part - least) / (.5 - least) * (HALFWAY - DEAD) : DEAD * part / least; }
const setAim = (b, e, direct, ox, oy) => {
  const [x, y] = stage.world(e);
  let dx = x - ox, dy = y - oy;
  if (direct) {
    const k = m.ball, lift = k.r, [ux, uy] = stage.world(e, lift), over = clamp(2.5 - Math.hypot(ux - k.x, uy - k.y) / k.r * 1.5, 0, 1), [ax, ay] = stage.world(e, lift * over);
    dx = ax - b.x; dy = ay - b.y;
  }
  const far = Math.hypot(dx, dy), l = powerOf(b, far), list = activePlans(), had = !!list[b.i];
  list[b.i] = l ? [dx / far * l, dy / far * l] : undefined;
  if (had !== !!list[b.i]) hud();
};
canvas.onpointerdown = e => {
  if (phase === 'replay') return cutFilm();
  snd.wake();
  if (paused) return;
  const preAim = canPre();
  if ((phase !== 'plan' && !preAim) || drag || e.button > 0) return;
  const [x, y] = stage.world(e), k = m.hand[who];
  canvas.setPointerCapture(e.pointerId);
  if (!preAim && DBG.move && !online()) { const [px, py] = stage.world(e, 5), b = m.all.reduce((a, b) => Math.hypot(b.x - px, b.y - py) < Math.hypot(a.x - px, a.y - py) ? b : a); if (Math.hypot(b.x - px, b.y - py) < 40) drag = { b, id: e.pointerId, shift: true }; return; }
  if (!preAim && placing) {
    if (POWERS[k].use === 'bobble') {
      const b = near(e, k === 'moveplayer');
      if (b) {
        if (online()) net.send({ type: 'power', kind: k, at: { i: b.i, team: b.team } });
        else if (m.use(who, { i: b.i, team: b.team })) spent(k);
      }
    } else spot = { x, y, a: who ? Math.PI : 0, down: true };
    return;
  }
  const on = set.aim === 'click' && sel ? null : near(e, false, preAim), b = on || (preAim ? (readyCar(sel) ? sel : null) : sel);
  if (!b) return;
  if (b !== sel) snd.ui('select');
  if (set.aim === 'click') { if (on) hold(b); else setAim(b, e, true); drag = { b, x, y, id: e.pointerId, moved: !on, direct: true, on: !!on, click: true }; return; }
  hold(b);
  const tapAim = !on && e.pointerType === 'mouse';
  drag = { b, x, y, id: e.pointerId, moved: tapAim, direct: !!on || e.pointerType === 'mouse', on: !!on };
  if (tapAim) setAim(b, e, true, x, y);
};
canvas.onpointermove = e => {
  if (paused) return;
  const preAim = canPre();
  if (phase !== 'plan' && !preAim) return;
  const [x, y] = stage.world(e);
  if (!preAim && placing) {
    if (POWERS[m.hand[who]].use !== 'field') return;
    if (spot?.down) { if (Math.hypot(x - spot.x, y - spot.y) > 14) spot.a = Math.atan2(y - spot.y, x - spot.x); }
    else if (e.pointerType === 'mouse') spot = { x, y, a: who ? Math.PI : 0 };
    return;
  }
  if (!drag && sel && set.aim === 'click' && e.pointerType === 'mouse') setAim(sel, e, true);
  if (!drag || e.pointerId !== drag.id) return;
  if (drag.shift) { drag.b.x = clamp(x, -AX + 30, AX - 30); drag.b.y = clamp(y, -AY + 30, AY - 30); return; }
  if (Math.hypot(x - drag.x, y - drag.y) > (drag.click ? 14 : 4)) drag.moved = true;
  if (!drag.moved) return;
  setAim(drag.b, e, drag.direct, drag.x, drag.y);
};
canvas.onpointerup = e => {
  if (drag && e.pointerId !== drag.id) return;
  if (drag?.shift) snap = m.clone();
  if (drag && !drag.shift && !drag.on && !drag.moved && (phase === 'plan' || canPre())) setAim(drag.b, e, true, drag.x, drag.y);
  if (drag && (!drag.click || drag.moved)) { undo = null; if (drag.click) sel = null; }
  drag = null;
  if (phase === 'plan' && placing && spot?.down) {
    const k = m.hand[who];
    if (m.canPlace(k, spot.x, spot.y, spot.a)) {
      if (online()) { net.send({ type: 'power', kind: k, at: { x: spot.x, y: spot.y, a: spot.a } }); placing = false; spot = null; hud(); }
      else if (m.use(who, spot)) spent(k);
    } else { spot = null; snd.ui('cancel'); }
  }
};
canvas.onpointercancel = e => { spot = null; if (drag && e.pointerId === drag.id) { if (drag.shift) drag = null; else drop(); } };

function debugFlip() { DBG.on = !DBG.on; $tip(); if (!DBG.on) { DBG.freeze = DBG.move = false; DBG.speed = 1; $('#tune').innerHTML = ''; } else tunePanel($('#tune'), { again, shut: debugFlip, changed: () => m?.resize(), give: k => { if (!m || phase !== 'plan' || online()) return; m.hand[who] = k; if (snap) snap.hand[who] = k; placing = false; spot = null; hud(); } }); $('#tune').hidden = !DBG.on; document.body.classList.toggle('tuning', DBG.on); }
$('#fps').onclick = debugFlip;

let bars = null; document.fonts?.ready.then(() => { bars = null; });
function room() {
  const cw = canvas.clientWidth, ch = canvas.clientHeight, form = phase === 'form', lock = portraitLock();
  $('#rotate').hidden = !lock;
  const mob = cw > ch && (isTouch() || ch <= 500), k = [cw, ch, turned(), form && picking + 1, mob, lock].join(); if (bars?.k === k) return bars;
  const wide = cw > ch, fit = wide ? Math.min(cw / 1280, ch / 800) : Math.min(cw / 600, ch / 900);
  const z = mob ? Math.min(1, ch / 350) : isTouch() ? Math.max(1, fit) : Math.max(.45, fit), w = cw / z, h = ch / z, ui = $('#ui');
  ui.style.cssText = `width:${w}px;height:${h}px;transform:scale(${z});--vw:${w / 100}px;--vh:${h / 100}px`;
  for (const [c, on] of [['w860', w <= 860], ['mob', mob]]) ui.classList.toggle(c, on);
  const board = $('#board'), hid = board.hidden; board.hidden = false;
  // Never reserve a bottom strip (Ready floats bottom-right over lower stands); on phones, split top bar frees top height too.
  const top = mob ? 6 * z : (board.offsetTop + board.offsetHeight + 6) * z;
  const bottom = (mob ? 6 : 8) * z;
  board.hidden = hid;
  return bars = { k, top, bottom, mob };
}

function draw() {
  const { top, bottom, mob } = room(); stage.fit(turned(), top, bottom, mob); stage.begin();
  const film0 = phase === 'replay' && film?.m ? film : null, m0 = m, looks0 = looks;
  if (film0) { m = film0.m; looks = film0.looks; }
  try {
    const men = m ? m.bobbles : [];
    stage.sync(m, looks, men.length, T, { dt: frameDt, clock, calm, pops, boxAges });
    if (m && phase !== 'replay') {
      const beat = calm ? 0 : Math.sin(clock * 7) * 1.4, coop = isCoop();
      for (const y of [-BOX_Y, BOX_Y]) stage.ring(0, y, 19, '#ebede9', 2, 12, .65);
      for (const b of men) {
        const mine = canControl(b);
        const aimed = !!(plans[who]?.[b.i] && Math.hypot(...plans[who][b.i]) > .04);
        const unAimed = phase === 'plan' && mine && !aimed;
        if (unAimed) {
          // Clear bright pulse on cars still needing an aim
          stage.ring(b.x, b.y, b.r + 7 + beat * .6, '#f6e8a8', 3.2, 0, .92);
          stage.ring(b.x, b.y, b.r + 3.5, '#14181c', 1.6, 0, .65);
        } else if (mine) {
          stage.ring(b.x, b.y, b.r + 5, T(b.team).c, 2.0, 0, .52);
        } else {
          stage.ring(b.x, b.y, b.r + 4.5, T(b.team).c, 1.5, 0, .28);
        }
        if (coop && phase === 'plan' && isMine(b)) stage.ring(b.x, b.y, b.r + 10.5, '#efe8d5', 1.6, 10, .65);
      }
      if (phase === 'plan') stage.ring(m.ball.x, m.ball.y, m.ball.r + 4, '#ebede9', 1.5, 0, .75);
      if (phase === 'plan') for (const b of m.bobbles) { const k = placing && m.hand[who], hot = k && (b.team === who && POWERS[k].use === 'bobble' || k === 'moveplayer'); if (hot) stage.ring(b.x, b.y, b.r + 11 + beat, '#efe8d5', 3); }
      if ((phase === 'plan' || canPre()) && sel && !placing) stage.ring(sel.x, sel.y, sel.r + 10 + beat * .45, '#f2da78', 2.8, 0, .95);
      const aiming = (drag && !drag.shift ? drag.b : null) || ((phase === 'plan' || canPre()) ? sel : null);
      if (aiming && !placing) { stage.ring(aiming.x, aiming.y, HALFWAY, '#efe8d5', 1.5, 16, .35); stage.ring(aiming.x, aiming.y, FULL, '#efe8d5', 1.5, 0, .24); }
      if (phase === 'plan' || phase === 'wait_net' || phase === 'show') for (const b of m.bobbles) { const p = plans[b.team][b.i], l = p && Math.hypot(...p); if (l > .04 && (phase === 'show' || b.team === who)) { const mate = coop && phase !== 'show' && b.team === who && !myCars.includes(b.i); stage.arrow(b.x, b.y, Math.atan2(p[1], p[0]), b.r + 4, b.r + 12 + dragOf(b, l), T(b.team).c, clock, mate ? .52 : 1); } }
      if (canPre()) for (const b of m.bobbles) { if (b.team !== mySide()) continue; const p = pre[b.i], l = p && Math.hypot(...p); if (l > .04) stage.arrow(b.x, b.y, Math.atan2(p[1], p[0]), b.r + 4, b.r + 12 + dragOf(b, l), T(mySide()).c, clock); }
      if (!calm) for (const [x, y, t, w] of waves) stage.ring(x, y, 12 + 190 * t, '#efe8d5', 5 * w + 1, 0, Math.exp(-t * 4) * w * .8);
    }
    const k = m && placing && spot && m.hand[who];
    stage.preview(k, spot?.x, spot?.y, spot?.a, k && m.canPlace(k, spot.x, spot.y, spot.a));
    stage.bits(bits);
    if (DBG.on && $('#dbg') && m && /plan|show|play|rest/.test(phase)) { debugDraw(stage.g, m, plans, phase, who, sel, t => T(t).c); if ($('#dbg').textContent !== DBG.text) $('#dbg').textContent = DBG.text; }
    stage.draw({ shake: calm ? 0 : shake, flash, spots, clock: calm ? 0 : clock % 1000, hype: calm ? 0 : cheer, dt: frameDt });
  } finally { m = m0; looks = looks0; }
}

const SPOTS = [[-170, -95], [170, -95], [-170, 95], [170, 95]], spots = SPOTS.map(s => [...s]); let cheer = 0;
function lights(dt) {
  cheer = Math.max(0, cheer - dt * .3);
  const goal = phase === 'rest' && m?.scored !== null && m?.scored !== undefined;
  if (goal) cheer = 1;
  else if (phase === 'play') cheer = Math.max(cheer, Math.min(.5, Math.max(0, Math.abs(m.ball.x) - 190) / 200));
  spots.forEach((s, i) => {
    const [a, b] = SPOTS[i], t = clock * .5 + i * 1.9;
    const to = calm ? [a, b] : goal ? [m.ball.x + Math.cos(clock * 2.4 + i * TAU / 4) * 55, m.ball.y + Math.sin(clock * 2.4 + i * TAU / 4) * 45] : phase === 'play' && i < 2 ? [m.ball.x, m.ball.y] : [a + Math.sin(t) * 70, b + Math.cos(t * 1.3) * 40];
    for (const j of [0, 1]) s[j] += (to[j] - s[j]) * Math.min(1, dt * 3);
  });
}

let was = performance.now(), fpsT = was, fpsN = 0;
function frame(now) {
  requestAnimationFrame(frame); const gap = drag || placing || undo ? 0 : 16; if (now - was < gap - 3) return;
  const dt = Math.min(.12, (now - was) / 1000); was = now; tick(dt); draw(); fpsN++;
  if (now - fpsT >= 500) { $('#fps').textContent = Math.round(fpsN * 1000 / (now - fpsT)) + ' fps' + (Object.keys(tuned()).length ? ' (tuned)' : ''); fpsT = now; fpsN = 0; }
}

function tick(dt) {
  frameDt = dt; clock += dt;
  saveCooldown = Math.max(0, saveCooldown - dt);
  gaspCooldown = Math.max(0, gaspCooldown - dt);
  if (hintFlashT > 0) { hintFlashT -= dt; if (hintFlashT <= 0) { hintFlash = ''; hud(); } }
  for (const id of Object.keys(boxAges)) boxAges[id] += dt;
  lights(dt); shake = Math.max(0, shake - dt * 22); flash = Math.max(0, flash - dt * 1.4); pace += (1 - pace) * Math.min(1, dt * 7);
  if (phase === 'replay' && film && !paused) roll(dt);
  waves = waves.map(([x, y, t, w]) => [x, y, t + dt, w]).filter(w => w[2] < 1.2);
  if (phase === 'menu' && idleCars.length && !$('#menu').hidden && $('#menu').className === 'lobby') {
    for (const item of idleCars) if (item.c.isConnected) item.p.tick(item.c, dt, calm);
  }
  if (paused && !online()) return;
  sendAim();
  if (phase === 'plan' && clockActive()) {
    const a = Math.ceil(left);
    if (!DBG.freeze && !portraitLock()) left -= dt;
    if (Math.ceil(left) !== a) { ticks(); if (left < 5 && left > 0) snd.ui('tick'); }
    if (left <= 0) lock();
  }
  if (pendingSave && phase === 'play') {
    pendingSave.t -= dt;
    if (pendingSave.t <= 0) {
      if (m && m.scored === null) {
        snd.crowd(pendingSave.close ? .85 : .68);
        logSfx('crowd', pendingSave.close ? .8 : .62);
        cheer = Math.max(cheer, .95);
        if (pendingSave.close) hang(.4);
      }
      pendingSave = null;
    }
  }
  const live = () => phase === 'play' || (phase === 'rest' && m.scored !== null);
  if (live()) {
    const go = dt * DBG.speed * pace; acc += go; reel += go; const hadBoxes = m.boxes.length, hadPre = canPre() && m.bobbles.some(readyCar);
    while (acc >= STEP && live()) {
      acc -= STEP; debugTrail(m);
      const x = m.ball.x, y = m.ball.y;
      ballPre = { x: m.ball.x, y: m.ball.y, z: m.ball.z, vx: m.ball.vx, vy: m.ball.vy, vz: m.ball.vz, spin: m.ball.spin };
      const end = m.step();
      stage.roll(m.ball.x - x, m.ball.y - y, m.ball.spin * STEP);
      if (end && phase === 'play') over();
    }
    if (hadBoxes !== m.boxes.length || (canPre() && m.bobbles.some(readyCar) !== hadPre)) hud();
    if (phase === 'play' || (film && reel < film.goal + .95)) tape.push({ t: reel, at: m.all.map(({ x, y, z, vx, vy, r }) => ({ x, y, z, vx, vy, r })), looks: looks.map(l => ({ ...l, phase: 'play' })) });
    while (tape.length && tape[0].t < reel - 10) tape.shift();
  }
  if (then && (wait -= dt) <= 0) { const f = then; then = null; f(); }
  if (m) m.bobbles.forEach((b, i) => {
    const l = looks[i], v = Math.hypot(b.vx, b.vy), qp = canPre() && b.team === mySide() ? pre[b.i] : null, p = plans[b.team][b.i], shown = p && (phase === 'show' || (phase === 'plan' || phase === 'wait_net') && b.team === who), to = shown ? Math.atan2(p[1], p[0]) : qp && v < 25 ? Math.atan2(qp[1], qp[0]) : null;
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
    l.prec += dt * 14; l.tum = b.z > 0 ? l.tum + dt * 7 : 0; Object.assign(l, { speed: v, air: b.z > 0, big: !!b.big, ghost: !!b.ghost, still: v < 15 && b.z <= 0 && phase !== 'play', phase, power: shown ? Math.hypot(...p) : 0, calm });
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
      if (!calm && skid > 150 && Math.random() < dt * 12) bits.push({ x: b.x, y: b.y, z: 2, vx: b.vx * .18 + rnd(-35, 35), vy: b.vy * .18 + rnd(-35, 35), vz: rnd(34, 76), c: choose(MUD), t: rnd(.28, .5), s: rnd(1.8, 3.1) });
    }
  });
  bits = bits.filter(b => { b.t -= dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.vz -= 420 * dt; return b.t > 0; });
}

window.headknock = { get m() { return m; }, get phase() { return phase; }, get plans() { return plans; }, get sel() { return sel; }, stage, hud, set left(v) { left = v; } };
addEventListener('pointerdown', () => snd.wake(), { once: true, capture: true });
tools();
const joinCode = new URLSearchParams(location.search).get('room');
if (joinCode) onlineMenu(joinCode); else title();
requestAnimationFrame(frame);
