// Set-Piece Challenges: hand-made puzzles on the real rules. Pure module: no DOM or Three.js, so it runs in the browser and in Node.
// One attempt: buildChallenge, track (one tracker for all its turns), then per turn: m.launch([mine, rivalPlan]), step until it returns true, judge.
// 'next' means call nextChallengeTurn and play on.
import { Match, AY } from './rules.js';

const KEY = 'pcf_challenges_v1';

// me / foes: car spots [x, y]. pieces: field pieces that stay out all challenge. items: what lands in your hand each turn (an unused one is kept).
// moves: team 1's scripted plan each turn, left out when they are parked. win: 'goal' (default) or 'save'.
// need: extra condition on the tracker's flags for a goal to count, with `missed` saying why it did not.
// solution: one known answer per turn; use.i / use.x,y,a is what Match.use takes.
export const CHALLENGES = [
  {
    id: 'sunday-tap-in', name: 'Sunday Tap-In', brief: 'Put the ball in the net.', hint: 'Aim your car through the middle of the ball and let go.',
    turns: 1, clubs: ['van', 'cab'], me: [[60, 20]], foes: [[250, 80], [250, -90]], ball: [160, 10],
    solution: [{ plan: [[.904, -.123], null, null, null] }],
  },
  {
    id: 'off-the-boards', name: 'Off the Boards', brief: 'Score with a shot that comes off a side wall.', hint: 'Hit the ball off-centre so it heads for the wall beyond their line of cars.',
    turns: 1, clubs: ['mini', 'bus'], me: [[-30, 18], [-150, -80]], foes: [[124, -36], [124, 5], [124, 46], [124, 87]], ball: [34, 45],
    need: f => f.wall, missed: 'It has to come off a side wall first.',
    solution: [{ plan: [[.933, .103], null, null, null] }],
  },
  {
    id: 'last-ditch-lunge', name: 'Last-Ditch Lunge', brief: 'Their striker is about to shoot: keep the ball out of your goal.', hint: 'Forget the ball and send your deepest car into the path of the shot.',
    turns: 1, win: 'save', clubs: ['cab', 'muscle'], me: [[40, -55], [-190, -140]], foes: [[62, 0], [120, 70]], ball: [0, 2], moves: [[[-1, .02], null, null, null]],
    solution: [{ plan: [null, [.172, .957], null, null] }],
  },
  {
    id: 'round-the-wall', name: 'Round the Wall', brief: 'Score with the help of the Boost.', hint: 'Lay the Boost beside their wall pointing at goal, then play the ball across it.',
    turns: 1, clubs: ['rally', 'fourby'], me: [[-120, 0], [-150, 80]], foes: [[90, -44], [90, -2], [90, 40], [90, 82]], ball: [-50, 0], items: ['boost'],
    need: f => f.boost, missed: 'The ball has to cross the Boost.',
    solution: [{ use: { x: 86.185, y: -107.506, a: .521 }, plan: [[.595, .203], null, null, null] }],
  },
  {
    id: 'wrong-way-round', name: 'Wrong Way Round', brief: 'You are pointing at your own goal: score anyway.', hint: 'Swap Goals makes that net theirs, but your own parked cars are still in the way.',
    turns: 1, clubs: ['camper', 'pickup'], me: [[-67, 36], [-270, -34], [-240, 42]], foes: [[-95, -46], [-60, -5]], ball: [-154, 10], items: ['swap'],
    solution: [{ use: {}, plan: [[-.895, -.379], null, null, null] }],
  },
  {
    id: 'the-old-one-two', name: 'The Old One-Two', brief: 'Score with two of your cars both touching the ball.', hint: 'Knock it across goal with one car while the other sets off to meet it.',
    turns: 1, clubs: ['fourby', 'camper'], me: [[118, -171], [80, 30]], foes: [[260, -95], [250, -52]], ball: [149, -113],
    need: f => f.cars.length > 1, missed: 'Two different cars have to touch the ball.',
    solution: [{ plan: [[.336, .663], [.705, .013], null, null] }],
  },
  {
    id: 'over-the-top', name: 'Over the Top', brief: 'Score by sending the ball over the blocks with the Ramp.', hint: 'Leave a gap between the Ramp and the blocks so the ball has room to climb.',
    turns: 1, clubs: ['tractor', 'van'], me: [[-110, 14]], foes: [[215, -125], [215, 125]], ball: [-20, 0], items: ['ramp'],
    pieces: [-87, -58, -29, 0, 29, 58, 87].map(y => ({ kind: 'block', x: 170, y })),
    need: f => f.ramp, missed: 'The ball has to go up the Ramp.',
    solution: [{ use: { x: 79.03, y: 9.961, a: .057 }, plan: [[.709, -.172], null, null, null] }],
  },
  {
    id: 'well-oiled', name: 'Well Oiled', brief: 'The Speed Bump kills your run-up: make the ball reach the goal.', hint: 'Oil on the ball\'s path keeps it rolling, so put the slick where it is slowing down.',
    turns: 1, clubs: ['muscle', 'limo'], me: [[-125, -26]], foes: [[190, -26], [230, -55], [260, 89]], ball: [0, 15], items: ['oil'],
    pieces: [{ kind: 'bump', x: -67, y: -7, a: .32 }],
    solution: [{ use: { x: 84.032, y: 18.832, a: 0 }, plan: [[.919, .365], null, null, null] }],
  },
  {
    id: 'pinball-wizard', name: 'Pinball Wizard', brief: 'Score with a shot that comes off a corner bumper.', hint: 'Grow the bumpers, then knock the ball back into your own corner.',
    turns: 1, clubs: ['mini', 'gt'], me: [[-201, 74], [-60, 90]], foes: [[60, 90], [-120, -20], [-60, -20]], ball: [-208, 29], items: ['bumpers'],
    need: f => f.bumper, missed: 'It has to come off a corner bumper first.',
    solution: [{ use: {}, plan: [[.069, -.954], null, null, null] }],
  },
  {
    id: 'fashionably-late', name: 'Fashionably Late', brief: 'Their winger is about to hit a cross: meet it and score.', hint: 'Set off at once and you miss it, so let Late Run hold your car back.',
    turns: 1, clubs: ['cab', 'pickup'], me: [[-105, 15]], foes: [[70, -180], [250, -80], [250, 80]], ball: [80, -128], items: ['late'], moves: [[[0, .4], null, null, null]],
    solution: [{ use: { i: 0 }, plan: [[.922, .002], null, null, null] }],
  },
  {
    id: 'the-killer-ball', name: 'The Killer Ball', brief: 'Get the ball past their back line, then finish on your second turn.', hint: 'Through Ball slips it past the cars but cannot score, so leave it for the car behind them.',
    turns: 2, clubs: ['van', 'bus'], me: [[-106, 37], [99, -40]], foes: [[20, -66], [20, -22], [20, 22], [20, 66]], ball: [-60, 0], items: ['through'],
    pieces: [{ kind: 'cones', x: 20, y: -123 }, { kind: 'block', x: 20, y: -181 }, { kind: 'cones', x: 20, y: 123 }, { kind: 'block', x: 20, y: 181 }],
    solution: [{ use: {}, plan: [[.377, -.755], null, null, null] }, { plan: [null, [.865, .25], null, null] }],
  },
  {
    id: 'animal-magnetism', name: 'Animal Magnetism', brief: 'Bend the ball round their wall and in.', hint: 'Send it wide of the wall and let your far car pull it in with the Magnet.',
    turns: 1, clubs: ['rally', 'limo'], me: [[-120, 0], [222, 72]], foes: [[90, -44], [90, -2], [90, 40], [206, 9]], ball: [-49, 0], items: ['magnet'],
    solution: [{ use: { i: 1 }, plan: [[.942, .305], [.611, -.532], null, null] }],
  },
];

const byId = Object.fromEntries(CHALLENGES.map(c => [c.id, c]));
const PARKED = [null, null, null, null];

// Pieces and items for a turn, once startTurn has swept the last ones away.
function dress(ch, m, turnNo) {
  for (const { kind, x, y, a = 0 } of ch.pieces || []) m.fields.push({ kind, x, y, a, team: 1, ...(kind === 'cones' ? { down: 0 } : {}) });
  m.separate();
  m.hand[0] = ch.items?.[turnNo - 1] || m.hand[0];
  return m;
}

export function buildChallenge(ch) {
  const m = new Match('champion', 1, []); m.kickoff('forward', 'box');
  m.bobbles = [ch.me, ch.foes || []].flatMap((spots, team) => spots.map(([x, y], i) => Object.assign(m.bobbles[team * 4 + i], { x, y })));
  [m.ball.x, m.ball.y] = ch.ball;
  m.startTurn(); return dress(ch, m, 1);
}

export function nextChallengeTurn(ch, m, turnNo) { m.settle(); m.startTurn(); return dress(ch, m, turnNo); }

export const rivalPlan = (ch, turnNo) => (ch.moves?.[turnNo - 1] || PARKED).map(v => v && [...v]);

// Remembers what the ball has done. Forward every m.say event to say().
export function track() {
  const flags = { wall: false, bumper: false, foe: false, cars: [], boost: false, ramp: false, oil: false };
  return {
    flags,
    say(kind, d) {
      if (kind === 'knock' && d.ball) { if (d.a.team) flags.foe = true; else if (!flags.cars.includes(d.a.i)) flags.cars.push(d.a.i); }
      else if (kind === 'wall' && d.b.ball) flags.wall ||= Math.abs(d.y) > AY - 2; // the touchlines only: Blocks make this sound too
      else if (kind === 'bumper' && d.b.ball) flags.bumper = true;
      else if ((kind === 'boost' || kind === 'ramp' || kind === 'oil') && d.ball) flags[kind] = true;
    },
  };
}

export function judge(ch, m, turnNo, tracker) {
  if (m.scored === 1) return 'lost';
  if (m.scored === 0) return !ch.need || tracker && ch.need(tracker.flags) ? 'won' : 'lost';
  if (turnNo < ch.turns) return 'next';
  return ch.win === 'save' ? 'won' : 'lost';
}

const save = state => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {} };

export function loadChallenges() {
  const state = { done: {} };
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || 'null')?.done;
    for (const c of CHALLENGES) { const best = raw?.[c.id]?.best; if (Number.isInteger(best) && best >= 1) state.done[c.id] = { best: Math.min(best, c.turns) }; }
  } catch {}
  return state;
}

// Notes a win and saves. True the first time this challenge is beaten.
export function markChallenge(state, id, turns) {
  if (!byId[id]) return false;
  const was = state.done[id]; state.done[id] = { best: was ? Math.min(was.best, turns) : turns }; save(state);
  return !was;
}

export function resetChallenges() { try { localStorage.removeItem(KEY); } catch {} return { done: {} }; }
