// The twelve car clubs: gritty low-poly models, home/away kits, cosmetic juice, wear, and thumbnails.
// Looks only; never touches the rules.
import { THREE, PAINT, toon, bake, solid, box, drum, fade, snapshot, renderThumb, refine } from './toon.js';

export const CLUBS = {
  van: { name: 'White Van', club: 'Van United', code: 'VAN', style: 'Balanced', c: '#f2b838', d: '#7a4a16', away: { c: '#f0ece1', d: '#5a6069' } },
  bus: { name: 'Double Decker', club: 'Double Deckers', code: 'BUS', style: 'Defensive', c: '#d9342b', d: '#6b1614', away: { c: '#45a56c', d: '#154028' } },
  cab: { name: 'Black Cab', club: 'Black Cabs', code: 'CAB', style: 'Solid', c: '#30353d', d: '#14171c', away: { c: '#8f2d45', d: '#3d121d' } },
  fourby: { name: '4x4', club: '4x4x2s', code: '442', style: 'Pressing', c: '#4f86d9', d: '#1e3660', away: { c: '#d9b878', d: '#5c4520' } },
  mini: { name: 'Mini', club: 'The Minis', code: 'MIN', style: 'Wide', c: '#38b6d9', d: '#195470', away: { c: '#c8d628', d: '#1d2026' } },
  tractor: { name: 'Tractor', club: 'Tractor Boys', code: 'TRA', style: 'All-Out', c: '#379a46', d: '#e8c238', away: { c: '#c9382b', d: '#e8dfc5' } },
  rally: { name: '90s Rally', club: 'The Boy Racers', code: 'BOY', style: 'Flair', c: '#2d62d9', d: '#e3b530', away: { c: '#dde3ea', d: '#c92a2a' } },
  muscle: { name: 'Muscle Car', club: 'Muscle Car Soccer Club', code: 'MSC', style: 'Trickster', c: '#e6562e', d: '#691f10', away: { c: '#2b4c8c', d: '#142342' } },
  camper: { name: 'Camper', club: 'The Campers', code: 'CMP', style: 'Crafty', c: '#3db89e', d: '#18574c', away: { c: '#e68a35', d: '#6e3810' } },
  pickup: { name: 'Pickup', club: 'Flatbed FC', code: 'FLT', style: 'Physical', c: '#d97e32', d: '#5e2f12', away: { c: '#8c58b8', d: '#3b1e54' } },
  icecream: { name: 'Ice Cream Van', club: '99 Whippy FC', code: 'ICE', style: 'Opportunist', c: '#f28ca8', d: '#3e88c4', away: { c: '#72c9a6', d: '#633c24' } },
  tow: { name: 'Breakdown Truck', club: 'Tow-tal Football', code: 'TOW', style: 'Enforcer', c: '#f2d52c', d: '#1d2026', away: { c: '#2455a6', d: '#f2d52c' } },
  fiesta: { name: 'Fiesta ST', club: 'ST United', code: 'FST', style: 'Wingers', c: '#6ec42b', d: '#1c2026', away: { c: '#d92b3a', d: '#1c2026' } },
  abarth: { name: 'Abarth 500', club: 'Scorpion FC', code: 'ABA', style: 'Fierce', c: '#d8dde3', d: '#d42626', away: { c: '#f0c420', d: '#1d2026' } },
  tr6: { name: 'Triumph TR6', club: 'Racing Green Rovers', code: 'TR6', style: 'Composed', c: '#1c5e3a', d: '#b8864b', away: { c: '#efe9d8', d: '#8f2424' } },
  caterham: { name: 'Caterham Seven', club: 'Seven Stars FC', code: 'CAT', style: 'Blitz', c: '#1f6b3e', d: '#f0c420', away: { c: '#c8cfd6', d: '#c92a2a' } },
  gt: { name: 'Continental GT', club: 'Scuderia Veloce', code: 'VEL', style: 'Clinical', boss: true, c: '#c92626', d: '#e3b530', away: { c: '#d8dde3', d: '#9c2020' } },
  limo: { name: 'The Executive', club: 'Gaffer United', code: 'GAF', style: 'Ruthless', boss: true, c: '#1f232b', d: '#d8ad4c', away: { c: '#f2ece0', d: '#9e7a28' } },
};
export const LEAGUE_CLUBS = Object.keys(CLUBS).filter(k => !CLUBS[k].boss);
export const BOSS_CLUBS = Object.keys(CLUBS).filter(k => CLUBS[k].boss);

// Roof topper anchor [x, y] per vehicle so hats sit flush on every silhouette.
const ROOF_AT = {
  van: [-5.5, 18.3], bus: [-1.0, 22.8], cab: [-3.4, 16.6], fourby: [-5.6, 17.5],
  mini: [-4.2, 15.0], tractor: [-6.2, 21.8], rally: [-2.6, 14.3], muscle: [-3.8, 13.6],
  camper: [-2.4, 18.4], pickup: [2.0, 16.6], icecream: [-8.4, 17.9], tow: [5.5, 17.6],
  fiesta: [-2.6, 14.9], abarth: [-2.6, 15.1], tr6: [-4.2, 11.4], caterham: [-5.6, 13.0],
  gt: [-1.5, 12.1], limo: [-1.5, 15.0],
};

function hexRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function colorDist(a, b) {
  const [r1, g1, b1] = hexRgb(a), [r2, g2, b2] = hexRgb(b);
  const rm = (r1 + r2) * .5;
  return Math.hypot((r1 - r2) * (1 + rm / 512), (g1 - g2) * 1.15, (b1 - b2) * (1 + (255 - rm) / 512));
}
export function kitsClash(a, b) {
  return colorDist(a.c, b.c) < 68;
}
// Returns [{ c, d, isAway }, { c, d, isAway }] — Home keeps its kit; Away only flips on clash when autoResolve is true (kick-off).
export function resolveKits(k0, k1, want = [0, 0], autoResolve = true) {
  const c0 = CLUBS[k0] || CLUBS.van, c1 = CLUBS[k1] || CLUBS.bus;
  const pick = (club, away) => away && club.away ? { c: club.away.c, d: club.away.d, isAway: true } : { c: club.c, d: club.d, isAway: false };
  const out = [pick(c0, !!want[0]), pick(c1, !!want[1])];
  if (autoResolve && kitsClash(out[0], out[1])) {
    const alt = pick(c1, !out[1].isAway);
    if (colorDist(out[0].c, alt.c) > colorDist(out[0].c, out[1].c)) out[1] = alt;
  }
  return out;
}

const PI = Math.PI;
const CREAM = '#e6dec9', WHITE = '#f5f2e9', TRIM = '#22252b', DARK = '#16181d', TYRE = '#1a1c21', RIM = '#9fa6ad', GOLD = '#e3b530', STEEL = '#565b63';
const GLASS = '#384c5c', WINDSHIELD = '#8da5b3', LAMP = '#f7df99', TAXI = '#ffe047', AMBER = '#d98a2b', RED = '#c43227', CHROME = '#bab5a6', MUD = '#54432e', WOOD = '#7d522c';
const MID = 6.5, REST = 3.0, WHEEL = 2.95, AXLE = 10.6;

// --- Part builders ---
const part = (geo, color, at, rot, scale) => ({ geo, color, at, rot, scale });
const twin = (geo, color, [x, y, z], rot, scale) => [-1, 1].map(s => part(geo, color, [x, y, s * z], rot, scale));

// Extruded side profile [x, y] to width w, tapering inward along Z by ratio k between heights y0..y1.
function side(pts, w, k = 0, y0 = 0, y1 = 1) {
  const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(p => new THREE.Vector2(...p))), { depth: w, bevelEnabled: false }).translate(0, 0, -w / 2);
  const p = g.attributes.position;
  if (k) {
    for (let i = 0; i < p.count; i++) {
      const t = Math.min(1, Math.max(0, (p.getY(i) - y0) / (y1 - y0)));
      p.setZ(i, p.getZ(i) * (1 - k * t));
    }
    g.computeVertexNormals();
  }
  return g;
}

// Sloped window pane lying cleanly between two side-view points.
function pane([ax, ay], [bx, by], w, color) {
  const l = Math.hypot(bx - ax, by - ay);
  return part(box(l * .78, .55, w), color, [(ax + bx) / 2, (ay + by) / 2, 0], [0, 0, Math.atan2(by - ay, bx - ax)]);
}

// Tapered greenhouse cabin with windscreen, optional rear glass, and recessed side windows.
function cabin(color, [a, b, c, d], y0, y1, w, k, wins, rear = true) {
  const topW = w * (1 - k);
  const p = [
    part(side([[a, y0], [d, y0], [c, y1], [b, y1]], w, k, y0, y1), color, [0, 0, 0]),
    pane([c, y1], [d, y0], topW - .8, WINDSHIELD),
  ];
  if (rear) p.push(pane([a, y0], [b, y1], topW - 1.2, GLASS));
  for (const [e, f, g, h] of wins) {
    p.push(part(side([[e, y0 + .7], [h, y0 + .7], [g, y1 - 1.2], [f, y1 - 1.2]], w + .35, k, y0, y1), GLASS, [0, 0, 0]));
  }
  return p;
}

const lower = (color, pts, w, k = .04, y0 = 3, y1 = 9) => part(side(pts, w, k, y0, y1), color, [0, 0, 0]);

// A curved wheel-arch flare over both wheels of an axle. It stays just inside the tyre, so it never widens the car.
function arch(color, x, halfW, { r = 3.25, t = .95, y = WHEEL, out = .7, deep = 1.6, from = .1, to = PI - .1, n = 6 } = {}) {
  const ring = R => Array.from({ length: n + 1 }, (_, i) => { const a = from + (to - from) * i / n; return new THREE.Vector2(Math.cos(a) * R, Math.sin(a) * R); });
  const g = new THREE.ExtrudeGeometry(new THREE.Shape([...ring(r + t), ...ring(r).reverse()]), { depth: deep, bevelEnabled: false }).translate(0, 0, -deep / 2);
  return twin(g, color, [x, y, halfW + out - deep / 2]);
}

// Round headlight sitting proud of its chrome ring.
const lamp = (x, y, z, r = 1.35) => [
  ...twin(drum(r + .25, .8, 10), CHROME, [x, y, z], [0, 0, PI / 2]),
  ...twin(drum(r, .8, 10), LAMP, [x + .3, y, z], [0, 0, PI / 2]),
];

// Door mirrors, kept inside the width of the tyres.
const mirrors = (x, y, halfW) => twin(box(.9, 1.9, 1.7), TRIM, [x, y, halfW + .05]);

// Dark wheel wells + underbody chassis + exhaust tucked under the rear bumper + mud thrown up behind the front wheels.
function underbody(len, halfW, axF = AXLE, axR = -AXLE) {
  const halfL = len / 2;
  return [
    part(box(len - 4, 2.0, halfW * 1.42), DARK, [0, 3.0, 0]),
    ...[axF, axR].flatMap(x => twin(drum(3.35, 1.9, 14), DARK, [x, 3.7, halfW - .8], [PI / 2, 0, 0])),
    part(drum(.75, 3.4, 8), '#6b6f75', [-halfL + .5, 2.4, 3.6], [0, 0, PI / 2]),
    ...twin(box(5.4, .9, .9), MUD, [axF - 7.0, 3.4, halfW - .25]),
    ...twin(box(2.6, 1.55, .9), MUD, [axF - 5.4, 3.8, halfW - .25]),
  ];
}

// Standard headlights, indicators, grille, and taillights for angular cars.
function lights(fx, rx, hy, ty, halfW) {
  return [
    ...twin(box(1.1, 2.1, 2.9), LAMP, [fx, hy, halfW - 2.3]),
    ...twin(box(1.15, 1.1, 1.2), AMBER, [fx - .05, hy - .5, halfW - .7]),
    part(box(.9, 2.0, halfW * 1.15), TRIM, [fx + .05, hy - .1, 0]),
    ...twin(box(.9, 2.1, 2.7), RED, [rx, ty, halfW - 2.1]),
    ...twin(box(.95, .9, 1.0), AMBER, [rx - .05, ty - .6, halfW - .7]),
  ];
}

// Twelve distinct silhouettes, all sized around the r=17.5 hitbox circle.
const MODELS = {
  // Tall flat-nosed panel van: short stubby hood, high boxy cargo body, bold livery band, rear doors, roof rack + ladder.
  van: (c, d) => ({
    axF: 11.0, axR: -10.6, halfW: 7.4, fx: 17.2, rx: -17.2,
    lid: [[12.6, 9.4], [17.0, 8.2], 11.8],
    bumper: TRIM,
    parts: [
      part(side([[-17.0, 3.4], [7.2, 3.4], [7.4, 16.6], [6.4, 17.6], [-16.2, 17.6], [-17.0, 16.6]], 14.8, .05, 3.4, 17.6), c, [0, 0, 0]),
      lower(c, [[6.4, 3.2], [16.8, 3.2], [17.2, 8.2], [12.6, 9.6], [6.4, 9.6]], 14.6, .03),
      ...cabin(c, [6.2, 6.2, 9.6, 12.8], 9.4, 16.9, 14.2, .07, [[7.8, 7.8, 9.2, 11.4]], false),
      // Clean panel-van rubber side rub-strip (no coloured stripe on the white van)
      ...twin(box(24.0, 1.0, .32), TRIM, [-4.9, 5.4, 7.42]),
      part(box(.3, 12.4, .4), TRIM, [-17.05, 10.2, 0]),
      ...twin(box(.5, 3.6, 4.4), GLASS, [-17.0, 13.6, 3.3]),
      // Roof rack bolted to the roof + wooden ladder strapped along one edge, clear of the roof topper
      ...[-13.5, -5.5, 2.5].map(x => part(box(.9, .9, 12.8), TRIM, [x, 17.85, 0])),
      ...[3.7, 6.1].map(z => part(box(20.5, .8, .75), WOOD, [-5.5, 18.6, z])),
      ...[-14, -10.5, -7, -3.5, 0, 3.5].map(x => part(box(.75, .5, 2.4), WOOD, [x, 18.6, 4.9])),
      ...mirrors(11.0, 10.6, 7.1),
      ...lights(17.0, -17.0, 6.8, 6.8, 7.4),
      ...underbody(34, 7.4, 11.0, -10.6),
    ],
  }),

  // Classic London Double Decker (Routemaster): solid red upper deck overhanging a stepped half-cab nose, red pillars, proud chrome grille.
  bus: (c, d) => ({
    axF: 11.2, axR: -10.8, halfW: 7.4, fx: 17.5, rx: -17.5,
    lid: [[12.6, 8.6], [17.0, 8.1], 6.4],
    bumper: TRIM,
    parts: [
      // Lower deck body: full length at rear, stepping in to classic half-cab bonnet at front
      part(side([[-17.2, 3.4], [12.8, 3.4], [12.8, 13.0], [-17.2, 13.0]], 14.8, .03, 3.4, 13.0), c, [0, 0, 0]),
      // Classic proud lower nose / bonnet protruding under the upper deck
      part(side([[12.2, 3.4], [17.0, 3.4], [17.3, 7.8], [16.4, 8.8], [12.2, 9.2]], 14.4, .05, 3.4, 9.2), c, [0, 0, 0]),
      // Overhanging full-length upper deck with rounded front brow & solid red roof
      part(side([[-17.2, 12.8], [16.6, 12.8], [17.0, 20.6], [15.4, 22.6], [-15.4, 22.6], [-17.2, 20.8]], 14.8, .05, 12.8, 22.6), c, [0, 0, 0]),
      // Subtle cream pinstripe along the sides between decks (leaves the front boldly red)
      ...twin(box(30.4, 1.0, .35), CREAM, [-2.0, 12.8, 7.45]),
      part(box(34.4, 1.1, 15.0), d, [-.1, 4.1, 0]),
      // Side windows: lower deck (3 bays) + upper deck (4 bays) with crisp red pillars between
      ...[-11.8, -3.4, 5.0].map(x => part(box(6.4, 3.4, 15.05), GLASS, [x, 9.6, 0])),
      ...[-12.4, -4.4, 3.6, 11.2].map(x => part(box(6.0, 3.8, 14.95), GLASS, [x, 17.6, 0])),
      // Front lower driver windscreen (recessed under overhang, framed in red)
      part(box(.7, 3.2, 10.6), WINDSHIELD, [12.8, 10.8, 0]),
      part(box(.8, 3.4, 1.1), c, [12.9, 10.8, 0]),
      // Front upper windscreen (twin panes with bold red centre pillar and thick red brow above)
      ...twin(box(.7, 3.4, 4.6), WINDSHIELD, [16.85, 17.7, 2.9]),
      // Compact route destination blind framed cleanly in red below the upper windscreen
      part(box(.75, 1.6, 6.8), DARK, [16.85, 14.4, 0]),
      part(box(.85, .65, 4.8), TAXI, [16.9, 14.4, 0]),
      // Rear upper & lower windows + recessed rear-left boarding alcove
      part(box(.7, 3.6, 10.8), GLASS, [-17.1, 17.6, 0]),
      part(box(.7, 3.4, 7.6), GLASS, [-17.1, 9.6, 2.0]),
      // Open boarding platform on the nearside rear corner, with its grab pole
      part(box(3.6, 7.5, 4.4), DARK, [-15.5, 8.4, -5.3]),
      part(drum(.35, 7.6, 6), CREAM, [-17.15, 8.45, -7.35]),
      // Roof vents only (keeps roof unmistakably solid red)
      ...[-7.5, 5.5].map(x => part(box(3.2, .7, 3.4), TRIM, [x, 22.9, 0])),
      // Proud chrome Routemaster radiator grille + round headlights on red front wings
      part(box(.9, 3.8, 5.0), CHROME, [17.15, 6.1, 0]),
      part(box(1.0, 3.0, 3.8), TRIM, [17.2, 6.1, 0]),
      ...lamp(17.1, 6.3, 5.0, 1.3),
      ...twin(box(.9, 2.2, 1.8), RED, [-17.2, 6.4, 5.4]),
      ...underbody(34.4, 7.4, 11.2, -10.8),
    ],
  }),

  // Classic London Black Cab: upright rounded cabin, proud chrome grille, bulbous front wings, bright yellow TAXI roof sign.
  cab: (c, d) => ({
    axF: 10.6, axR: -10.4, halfW: 7.2, fx: 16.8, rx: -16.6,
    lid: [[6.4, 9.4], [15.8, 8.2], 9.2],
    bumper: CHROME,
    sign: [1.7, 17.75],
    parts: [
      // Lower body with proud upright nose & rounded boot
      lower(c, [[-16.2, 3.2], [16.4, 3.2], [16.8, 8.2], [6.4, 9.6], [-10.6, 9.6], [-16.4, 7.8]], 14.2, .05),
      // Tall upright taxi greenhouse
      ...cabin(c, [-11.0, -9.2, 3.6, 6.6], 9.4, 16.6, 13.6, .12, [[-9.2, -8.2, -3.4, -3.4], [-2.2, -2.2, 2.4, 5.2]]),
      // Bulbous front wings + chrome side trim
      ...twin(side([[6.0, 3.2], [16.2, 3.2], [16.4, 7.2], [12.4, 8.4], [6.6, 8.0]], 1.8), c, [0, 0, 6.4]),
      ...twin(box(30.4, .5, .8), CHROME, [.3, 7.35, 6.98]),
      // Bright window line and roof gutters: these catch the light, so the paint can stay black
      ...twin(box(17.0, .4, .7), CHROME, [-2.4, 9.75, 6.6]),
      ...twin(box(12.4, .45, .45), CHROME, [-2.8, 16.6, 5.8]),
      // Iconic proud upright chrome radiator grille + round headlights
      part(box(1.1, 4.4, 5.0), CHROME, [16.5, 6.4, 0]),
      part(box(1.2, 3.6, 3.8), TRIM, [16.6, 6.4, 0]),
      ...lamp(16.6, 6.9, 4.9, 1.45),
      ...twin(box(.9, 2.2, 1.8), RED, [-16.2, 6.4, 5.2]),
      // Yellow TAXI sign standing on the front of the roof, yellow on top too so it reads from overhead
      part(box(2.7, .7, 6.2), TRIM, [1.7, 16.75, 0]),
      part(box(2.1, 1.5, 5.6), TAXI, [1.7, 17.75, 0]),
      ...underbody(32.5, 7.2, 10.6, -10.4),
    ],
  }),

  // Boxy classic 4x4 off-roader: high stance, chunky wheel arches, cream roof cap, bullbar, centered rear spare tyre.
  fourby: (c, d) => ({
    axF: 10.6, axR: -9.8, halfW: 7.3, fx: 16.4, rx: -15.6,
    lid: [[5.4, 9.8], [15.6, 9.0], 11.6],
    bumper: TRIM,
    parts: [
      lower(c, [[-15.2, 4.0], [15.6, 4.0], [16.0, 9.0], [5.2, 9.9], [-15.2, 9.9]], 14.6, .03, 4.0, 9.9),
      ...cabin(c, [-14.8, -13.8, 2.8, 5.0], 9.8, 16.8, 14.0, .08, [[-13.2, -12.8, -7.2, -7.2], [-6.0, -6.0, 2.0, 3.9]]),
      part(box(17.4, .7, 13.2), WHITE, [-5.5, 17.0, 0]),
      ...twin(box(14.8, .7, .65), TRIM, [-5.8, 17.55, 5.4]),
      part(box(30.6, 1.3, 14.85), d, [.2, 5.2, 0]),
      ...arch(TRIM, 10.6, 7.3, { t: 1.2 }),
      ...arch(TRIM, -9.8, 7.3, { t: 1.2 }),
      // Slatted grille between round lamps, behind a bullbar that leaves the lamps clear
      part(box(.9, 3.0, 6.6), TRIM, [15.8, 7.0, 0]),
      ...lamp(15.9, 7.3, 5.2, 1.3),
      ...twin(box(1.1, 4.6, .8), TRIM, [16.7, 6.5, 2.6]),
      part(box(1.0, .9, 8.4), TRIM, [16.7, 8.6, 0]),
      ...twin(box(.9, 2.2, 2.2), RED, [-15.2, 7.4, 5.3]),
      part(drum(3.4, 2.2, 14), TYRE, [-16.3, 9.4, 0], [0, 0, PI / 2]),
      part(drum(1.8, 2.4, 10), RIM, [-16.3, 9.4, 0], [0, 0, PI / 2]),
      part(drum(.7, 2.5, 8), TRIM, [-16.3, 9.4, 0], [0, 0, PI / 2]),
      ...underbody(31, 7.3, 10.6, -9.8),
    ],
  }),

  // Classic compact Mini: stubby wheelbase, contrast white roof, twin bonnet stripes, round lamps.
  // Away kit: Citron lime-green with matte black bonnet, body-coloured roof, and a brass padlock on the driver's door.
  mini: (c, d) => {
    const bean = c === CLUBS.mini.away.c;
    return {
      axF: 8.6, axR: -8.6, halfW: 6.9, fx: 13.6, rx: -13.6,
      lid: bean ? [[4.8, 8.8], [13.0, 7.4], 10.4] : [[4.8, 8.8], [13.0, 7.4], 10.4, [1.5, 1.5, 2.2]],
      lidColor: bean ? TRIM : c,
      bumper: CHROME,
      parts: [
        lower(c, [[-13.2, 3.0], [13.2, 3.0], [13.6, 7.4], [4.8, 8.9], [-13.4, 8.9]], 13.8, .05),
        ...cabin(c, [-12.2, -10.2, 1.8, 5.0], 8.8, 14.4, 13.2, .14, [[-9.6, -8.4, -3.4, -3.4], [-2.2, -2.2, 1.0, 3.8]]),
        // Classic contrast white roof cap (home kit only; away kit keeps a matching Citron roof)
        ...(bean ? [] : [part(box(12.6, .75, 11.6), WHITE, [-4.2, 14.55, 0])]),
        // Brass door bolt & padlock on the driver's side (+Z) for the away kit
        ...(bean ? [
          part(box(2.8, .55, .35), CHROME, [-2.4, 7.7, 6.95]),
          part(box(.75, .75, .55), CHROME, [-3.2, 7.7, 7.08]),
          part(box(.6, .5, .32), STEEL, [-3.2, 7.45, 7.12]),
          part(box(1.05, 1.15, .45), GOLD, [-3.2, 6.85, 7.12]),
        ] : []),
        // Chunky black arch flares + lower sill
        ...arch(TRIM, 8.6, 6.9, { t: .8 }),
        ...arch(TRIM, -8.6, 6.9, { t: .8 }),
        part(box(26.4, .9, 14.0), d, [0, 4.6, 0]),
        // Cute round headlights + wide chrome grille
        ...lamp(13.4, 6.7, 4.7, 1.55),
        part(box(.9, 2.0, 5.6), CHROME, [13.4, 6.1, 0]),
        part(box(1.0, 1.3, 4.8), TRIM, [13.45, 6.1, 0]),
        ...twin(box(.9, 2.2, 1.6), RED, [-13.2, 6.5, 5.2]),
        ...underbody(26.5, 6.9, 8.6, -8.6),
      ],
    };
  },

  // 90s Rally Saloon (Boy Racers): bonnet scoop, wide arches, tall rear rally wing, fog lamps, gold wheels on home kit.
  rally: (c, d) => ({
    axF: 10.8, axR: -10.6, halfW: 7.3, fx: 17.2, rx: -17.0,
    lid: [[6.4, 8.8], [16.6, 7.4], 11.4],
    lidParts: [part(box(4.8, 1.3, 5.2), c, [4.0, .85, 0]), part(box(.5, .8, 4.4), DARK, [6.3, .95, 0])],
    bumper: TRIM,
    rimColor: d,
    parts: [
      lower(c, [[-16.8, 3.1], [16.8, 3.1], [17.2, 7.4], [6.4, 8.9], [-9.4, 8.9], [-17.0, 8.3]], 14.6, .04),
      ...cabin(c, [-9.6, -6.6, 2.0, 6.6], 8.8, 14.2, 13.6, .15, [[-7.2, -5.8, -1.8, -1.8], [-.7, -.7, 1.2, 5.0]]),
      // Roof vent (the bonnet scoop is on the lid)
      part(box(1.5, .7, 2.6), c, [1.0, 14.4, 0]),
      // Big 90s rally rear wing: accent blade between body-coloured endplates
      ...twin(box(1.6, 4.4, .7), c, [-15.2, 10.3, 5.0]),
      part(box(3.2, .7, 13.4), d, [-15.4, 12.6, 0], [0, 0, .08]),
      ...twin(box(3.8, 2.0, .6), c, [-15.4, 12.6, 6.8]),
      // Side slash, wide arches, and mud flaps
      ...twin(box(28.0, 1.2, .5), d, [-.5, 5.5, 7.27]),
      ...arch(c, 10.8, 7.3, { t: 1.1 }),
      ...arch(c, -10.6, 7.3, { t: 1.1 }),
      ...twin(box(.4, 2.6, 2.0), d, [6.9, 2.4, 6.9]),
      ...twin(box(.4, 2.6, 2.0), d, [-14.5, 2.4, 6.9]),
      // Headlights + big yellow rally fog lights
      ...lights(16.9, -16.8, 6.4, 6.9, 7.3),
      ...twin(drum(1.35, .9, 10), TAXI, [17.9, 5.1, 3.6], [0, 0, PI / 2]),
      ...underbody(34, 7.3, 10.8, -10.6),
    ],
  }),

  // Classic Farm Tractor: huge rear wheels, small exposed front wheels, narrow tall bonnet, upright exhaust stack, tall rear glass cab.
  tractor: (c, d) => ({
    axF: 11.4, axR: -8.6, halfW: 7.4, fx: 16.8, rx: -15.6,
    wheelR: 1.62, wheelF: .95,
    lid: [[1.8, 12.4], [14.4, 11.7], 6.4],
    bumper: TRIM, bw: 8.4,
    rimColor: d,
    parts: [
      // Narrow tall engine bonnet + dark chassis block
      part(side([[.8, 6.1], [15.2, 6.1], [15.6, 10.9], [14.6, 11.8], [.8, 12.6]], 6.8), c, [0, 0, 0]),
      part(box(16.0, 3.2, 5.2), DARK, [6.0, 5.0, 0]),
      // Front weight block carrying the bumper bar
      part(box(3.4, 2.6, 4.6), DARK, [15.0, 4.6, 0]),
      // Exposed front axle beam
      part(box(2.2, 1.6, 13.4), TRIM, [11.4, 3.2, 0]),
      // Accent bonnet side stripe + front radiator grille
      ...twin(box(13.6, 1.2, .35), d, [8.2, 9.8, 3.45]),
      part(box(.9, 4.8, 5.6), TRIM, [15.5, 9.0, 0]),
      part(box(.95, 1.1, 4.8), d, [15.55, 10.6, 0]),
      // Twin side-mounted round tractor headlights
      ...twin(drum(1.25, 1.6, 10), DARK, [13.2, 8.6, 4.4], [0, 0, PI / 2]),
      ...twin(drum(1.0, .45, 10), LAMP, [14.0, 8.6, 4.4], [0, 0, PI / 2]),
      // Tall vertical exhaust stack on right side of bonnet
      part(drum(.75, 8.4, 8), TRIM, [9.2, 14.8, 3.8]),
      part(drum(.95, 2.2, 8), STEEL, [9.2, 14.2, 3.8]),
      part(box(.9, 1.2, 1.4), TRIM, [8.8, 19.0, 3.8], [0, 0, .4]),
      // Tall boxy glassed rear cab + overhanging roof
      part(side([[-13.2, 6.4], [.8, 6.4], [.8, 12.6], [-13.2, 12.6]], 10.8, .04, 6.4, 12.6), c, [0, 0, 0]),
      ...cabin(c, [-12.8, -12.4, -.4, .8], 12.4, 20.6, 10.6, .06, [[-11.2, -11.0, -1.6, -.6]]),
      part(box(14.8, 1.2, 12.0), WHITE, [-6.2, 21.1, 0]),
      // Big curved rear mudguards over the massive rear tyres
      ...arch(c, -8.6, 7.4, { r: 5.1, t: 1.0, y: 4.78, deep: 4.0, out: 1.3, from: .25, to: PI - .25, n: 8 }),
      // Rear hitch + taillights
      part(box(2.2, 2.6, 4.6), TRIM, [-14.2, 5.2, 0]),
      ...twin(box(.9, 1.8, 1.8), RED, [-13.9, 8.8, 6.8]),
    ],
  }),

  // Classic American Muscle Car (Muscle Car Soccer Club): long low bonnet, fastback roof, twin white racing stripes, ducktail.
  muscle: (c, d) => ({
    axF: 11.0, axR: -10.6, halfW: 7.4, fx: 17.6, rx: -17.4,
    lid: [[4.4, 8.6], [17.0, 7.4], 11.4, [1.8, 1.8, 1.7]],
    lidParts: [part(box(4.2, 1.3, 2.6), TRIM, [5.6, .8, 0]), part(box(.5, .7, 1.9), CHROME, [7.7, .95, 0])],
    bumper: CHROME,
    parts: [
      lower(c, [[-17.2, 3.0], [17.2, 3.0], [17.6, 7.4], [4.4, 8.7], [-17.4, 8.4]], 14.8, .05),
      // Low slung fastback cabin
      ...cabin(c, [-14.2, -7.8, .4, 4.6], 8.6, 13.3, 13.8, .17, [[-9.2, -6.8, -2.4, -2.4], [-1.3, -1.3, .2, 3.4]]),
      // Twin white racing stripes in one line over the nose, roof, and boot (the bonnet ones are on the lid)
      ...twin(box(8.0, .3, 1.8), WHITE, [-3.75, 13.38, 1.7]),
      ...twin(box(2.0, .3, 1.8), WHITE, [-15.0, 8.55, 1.7]),
      // Ducktail rear lip + full-width dark grille with quad round lamps + broad rear haunches
      part(box(1.9, 1.2, 14.0), d, [-16.6, 8.9, 0], [0, 0, .18]),
      part(box(1.0, 2.3, 13.4), DARK, [17.3, 6.15, 0]),
      ...twin(drum(1.05, 1.1, 10), LAMP, [17.4, 6.2, 5.3], [0, 0, PI / 2]),
      ...twin(drum(.85, 1.1, 10), LAMP, [17.35, 6.2, 3.1], [0, 0, PI / 2]),
      ...twin(box(.9, 1.8, 3.4), RED, [-17.3, 6.6, 4.6]),
      ...arch(c, -10.6, 7.4, { t: 1.2 }),
      // Lower side rocker trim
      part(box(34.4, 1.1, 15.0), d, [0, 4.2, 0]),
      ...underbody(34.5, 7.4, 11.0, -10.6),
    ],
  }),

  // Classic Split-Screen Camper Van: two-tone paint, pop-top roof, bright split windscreen, clean V-nose (no protruding nose disc).
  camper: (c, d) => ({
    axF: 11.6, axR: -10.4, halfW: 7.3, fx: 17.0, rx: -16.8,
    lid: [[14.4, 5.2], [15.8, 5.0], 2.0],
    bumper: CHROME,
    parts: [
      // Lower body in primary club colour
      part(side([[-16.4, 3.4], [16.4, 3.4], [16.8, 9.8], [-16.6, 9.8]], 14.6, .03, 3.4, 9.8), c, [0, 0, 0]),
      // Upper cabin in classic cream
      part(side([[-16.4, 9.8], [16.4, 9.8], [15.4, 16.6], [-15.4, 16.6]], 14.4, .08, 9.8, 16.6), CREAM, [0, 0, 0]),
      // Clean cream V-nose dipping down on the front (no protruding emblem/wheel)
      part(side([[-6.8, 9.7], [6.8, 9.7], [0, 5.0]], .36), d, [16.72, 0, 0], [0, PI / 2, 0]),
      part(side([[-6.1, 9.9], [6.1, 9.9], [0, 5.7]], .4), CREAM, [16.78, 0, 0], [0, PI / 2, 0]),
      // Side windows (cab window forward + 2 side bays) + bright split front windscreen + rear glass
      ...[10.6, 3.0, -4.8].map(x => part(box(6.0, 3.9, 14.3), GLASS, [x, 13.0, 0])),
      ...twin(box(.7, 4.0, 5.2), WINDSHIELD, [16.1, 13.0, 3.1], [0, 0, -.12]),
      part(box(.7, 3.8, 10.2), GLASS, [-16.0, 13.0, 0]),
      // Pop-top: dark canvas under a white lid, with a club-colour panel so the kit reads from overhead
      part(box(18.6, 1.4, 10.4), d, [-2.4, 17.0, 0]),
      part(box(20.4, .7, 11.8), WHITE, [-2.4, 17.9, 0]),
      part(box(15.6, .3, 7.4), c, [-2.4, 18.25, 0]),
      ...twin(box(32.8, .65, .6), d, [0, 9.8, 7.1]),
      // Classic round headlights on the front corners + rear engine vents + taillights
      ...lamp(16.7, 6.4, 5.1, 1.35),
      part(box(.5, 1.3, 7.0), TRIM, [-16.6, 8.3, 0]),
      ...twin(box(.9, 2.2, 1.6), RED, [-16.5, 6.6, 5.2]),
      ...underbody(33, 7.3, 11.6, -10.4),
    ],
  }),

  // Rugged utility pickup: long flat hood, upright short single cab, deep open flatbed with dark floor, rollbar, cargo.
  pickup: (c, d) => ({
    axF: 11.4, axR: -10.6, halfW: 7.3, fx: 17.8, rx: -17.8,
    lid: [[9.4, 9.6], [17.4, 8.6], 12.2],
    bumper: CHROME,
    parts: [
      lower(c, [[-17.4, 3.6], [17.4, 3.6], [17.8, 8.6], [9.4, 9.8], [-1.8, 9.8], [-1.8, 6.4], [-17.4, 6.4]], 14.6),
      ...cabin(c, [-1.8, -1.4, 5.4, 9.4], 9.6, 16.4, 13.8, .12, [[-.4, -.2, 4.4, 7.4]]),
      ...twin(box(15.6, 3.6, 1.3), c, [-9.6, 8.0, 6.65]),
      part(box(1.2, 3.3, 12.2), d, [-17.0, 7.95, 0]),
      part(box(15.2, .45, 12.2), '#33302b', [-9.4, 6.4, 0]),
      ...[-13.5, -9.5, -5.5].map(x => part(box(2.2, .5, 11.8), '#262420', [x, 6.65, 0])),
      part(box(3.8, 2.8, 11.4), '#4c5157', [-4.2, 7.9, 0]),
      // Spare tyre lying in the bed
      part(drum(2.7, 1.5, 12), TYRE, [-11.6, 7.55, 1.6]),
      part(drum(1.4, 1.6, 10), RIM, [-11.6, 7.6, 1.6]),
      ...arch(d, 11.4, 7.3),
      ...arch(d, -10.6, 7.3),
      ...mirrors(6.6, 11.0, 7.1),
      ...twin(box(1.1, 7.6, 1.1), TRIM, [-2.6, 13.2, 5.6]),
      part(box(1.2, 1.2, 12.4), TRIM, [-2.6, 16.8, 0]),
      ...twin(box(34.4, .8, .5), CREAM, [0, 7.7, 7.27]),
      ...lights(17.5, -17.5, 7.2, 7.4, 7.3),
      ...underbody(35, 7.3, 11.4, -10.6),
    ],
  }),

  // Cup Boss 1 — Continental GT (Scuderia Veloce): razor-low wedge supercar, rear engine louvres, wide rear wing, gold rims.
  gt: (c, d) => ({
    axF: 11.2, axR: -10.8, halfW: 7.7, fx: 18.0, rx: -17.4,
    lid: [[6.4, 7.4], [17.4, 5.2], 12.2],
    lidParts: [part(box(10.8, .3, 1.8), d, [5.5, .5, 0])],
    bumper: TRIM,
    rimColor: d,
    parts: [
      lower(c, [[-17.2, 2.8], [17.4, 2.8], [18.0, 5.1], [6.4, 7.6], [-8.8, 7.9], [-17.4, 7.4]], 15.4, .06, 2.8, 7.9),
      // Sleek forward-set bubble canopy
      ...cabin(c, [-8.4, -4.8, 2.6, 7.2], 7.4, 11.9, 13.0, .24, [[-5.6, -4.0, 1.8, 5.2]]),
      // Rear engine deck louvres + side air intakes
      ...[-9.8, -11.6, -13.4].map(x => part(box(1.0, .5, 7.6), DARK, [x, 8.45 + x * .06, 0])),
      ...twin(box(5.6, 2.2, .7), DARK, [-4.2, 5.4, 7.55]),
      // Low wide GT wing + gold centre stripe
      ...twin(box(1.4, 2.8, .7), TRIM, [-15.8, 8.6, 5.2]),
      part(box(3.0, .55, 14.4), d, [-16.0, 10.0, 0], [0, 0, .06]),
      ...twin(box(3.4, 1.7, .5), TRIM, [-16.0, 9.9, 7.2]),
      part(box(7.0, .3, 1.8), d, [-1.1, 11.95, 0]),
      // Swollen arches over both axles
      ...arch(c, 11.2, 7.7, { t: 1.0, out: .55 }),
      ...arch(c, -10.8, 7.7, { t: 1.1, out: .55 }),
      // Sharp front splitter + recessed lamps + quad taillights
      part(box(2.0, .6, 15.6), TRIM, [17.4, 3.0, 0]),
      ...twin(box(1.2, 1.1, 3.2), LAMP, [17.3, 5.2, 4.9]),
      ...twin(drum(1.05, .9, 10), RED, [-17.3, 6.2, 5.1], [0, 0, PI / 2]),
      ...twin(drum(.95, .9, 10), RED, [-17.3, 6.2, 2.8], [0, 0, PI / 2]),
      ...underbody(35, 7.7, 11.2, -10.8),
    ],
  }),

  // Cup Boss 2 — The Executive (Gaffer United): stretched luxury saloon, gold coachline, tinted windows, proud chrome grille.
  limo: (c, d) => ({
    axF: 12.0, axR: -11.8, halfW: 7.4, fx: 17.9, rx: -17.7,
    lid: [[7.8, 9.0], [17.3, 8.2], 12.2],
    bumper: CHROME,
    rimColor: d,
    parts: [
      lower(c, [[-17.4, 3.2], [17.4, 3.2], [17.8, 8.2], [7.8, 9.2], [-17.0, 9.0], [-17.6, 8.2]], 14.8, .04, 3.2, 9.2),
      // Long stretched executive cabin with dark privacy glass
      ...cabin(c, [-13.4, -11.4, 5.0, 8.0], 9.0, 14.8, 13.8, .12, [[-11.2, -10.2, -5.6, -5.6], [-4.4, -4.4, .4, .4], [1.6, 1.6, 4.2, 6.6]]),
      // Gold coachline, chrome sills between the wheels, and bright window line and roof gutters over the black paint
      ...twin(box(34.4, .65, .7), d, [0, 7.6, 7.2]),
      ...twin(box(16.4, .65, .7), CHROME, [.1, 4.2, 7.35]),
      ...twin(box(21.0, .4, .7), CHROME, [-2.7, 9.35, 6.7]),
      ...twin(box(16.0, .45, .45), CHROME, [-3.2, 14.8, 5.9]),
      // Proud temple chrome grille + gold bonnet mascot + pennants on the front wings
      part(box(1.1, 4.4, 6.2), CHROME, [17.6, 6.2, 0]),
      part(box(1.2, 3.4, 4.8), TRIM, [17.65, 6.1, 0]),
      part(box(1.3, 1.5, .8), d, [16.7, 9.1, 0]),
      ...twin(drum(.22, 3.6, 6), CHROME, [15.4, 9.6, 6.5]),
      ...twin(box(2.2, 1.4, .3), d, [14.3, 10.7, 6.5]),
      ...twin(box(1.0, 2.0, 2.8), LAMP, [17.5, 6.4, 5.2]),
      ...twin(box(.9, 2.1, 2.8), RED, [-17.4, 6.4, 5.2]),
      ...underbody(35.4, 7.4, 12.0, -11.8),
    ],
  }),

  // Classic Mr Whippy Ice Cream Van: cream upper, pastel pink/blue livery, wide serving hatch, awning, and giant roof cone.
  icecream: (c, d) => ({
    axF: 10.6, axR: -10.4, halfW: 7.3, fx: 16.8, rx: -16.8,
    lid: [[12.0, 9.4], [16.5, 8.2], 11.4],
    bumper: CHROME,
    parts: [
      // Lower pastel skirt + cream upper box
      part(side([[-16.6, 3.4], [8.0, 3.4], [8.0, 10.2], [-16.6, 10.2]], 14.6, .03, 3.4, 10.2), c, [0, 0, 0]),
      part(side([[-16.6, 10.0], [8.2, 10.0], [8.0, 16.8], [6.6, 17.8], [-15.8, 17.8], [-16.6, 16.8]], 14.6, .05, 10.0, 17.8), WHITE, [0, 0, 0]),
      // Accent waist stripe + front stubby bonnet
      part(box(24.9, 1.35, 14.85), d, [-4.3, 10.1, 0]),
      lower(c, [[7.2, 3.2], [16.4, 3.2], [16.8, 8.2], [12.0, 9.6], [7.2, 9.6]], 14.4, .03),
      ...cabin(WHITE, [6.6, 6.6, 9.6, 12.4], 9.4, 17.0, 14.0, .07, [[7.8, 7.8, 9.2, 11.2]], false),
      // Wide serving hatch window on both sides + striped awning canopy
      ...twin(box(12.2, 4.2, .45), GLASS, [-3.8, 13.4, 7.25]),
      ...twin(box(12.8, .55, 1.3), CREAM, [-3.8, 11.1, 7.55]),
      ...twin(box(13.2, .65, 1.5), c, [-3.8, 15.8, 7.6], [0, 0, 0]),
      ...[-8.2, -3.8, .6].flatMap(x => twin(box(2.1, .7, 1.55), d, [x, 15.82, 7.62])),
      // Giant soft-serve ice cream cone mounted forward on the roof (leaving rear clear for Crown)
      part(drum(1.7, 1.1, 10), d, [2.2, 18.1, 0]),
      part(drum(1.5, 3.2, 10), '#d9a45b', [2.2, 19.8, 0], [0, 0, -.12]),
      part(drum(2.15, 1.8, 10), WHITE, [2.4, 21.8, 0]),
      part(drum(1.45, 1.5, 10), WHITE, [2.5, 23.0, 0]),
      part(box(.55, 2.6, .55), '#4f2c1a', [3.2, 23.2, .8], [.25, 0, -.35]),
      ...lamp(16.6, 6.7, 4.9, 1.3),
      part(box(.9, 2.2, 6.2), CHROME, [16.7, 6.4, 0]),
      ...twin(box(.9, 2.1, 2.4), RED, [-16.6, 6.6, 5.1]),
      ...underbody(33.2, 7.3, 10.6, -10.4),
    ],
  }),

  // Breakdown / Recovery Truck (AA/RAC style): yellow upright cab, amber beacon bar, low steel deck, angled tow boom + hook.
  tow: (c, d) => ({
    axF: 10.8, axR: -10.6, halfW: 7.3, fx: 17.0, rx: -17.0,
    lid: [[11.0, 9.6], [16.6, 8.6], 11.4],
    bumper: TRIM,
    parts: [
      // Heavy steel chassis deck at the rear + forward upright cab
      part(box(20.6, 2.6, 14.4), STEEL, [-6.4, 5.2, 0]),
      ...twin(box(20.2, 2.2, 1.1), c, [-6.4, 7.4, 6.65]),
      ...twin(box(19.0, .8, 1.2), d, [-6.4, 5.4, 6.72]),
      lower(c, [[2.4, 3.2], [16.6, 3.2], [17.0, 8.4], [11.0, 9.7], [2.4, 9.7]], 14.4, .03),
      ...cabin(c, [2.6, 3.0, 8.4, 11.4], 9.5, 16.6, 13.8, .08, [[4.2, 4.4, 7.6, 10.0]]),
      // Amber recovery lightbar on the cab roof
      part(box(2.0, 1.1, 9.2), TRIM, [6.2, 17.0, 0]),
      ...twin(box(1.7, 1.25, 3.0), AMBER, [6.2, 17.2, 2.7]),
      part(box(1.7, 1.25, 2.2), WHITE, [6.2, 17.2, 0]),
      // A-frame recovery crane boom + winch + dangling hook at the rear
      ...twin(box(1.3, 7.6, 1.1), d, [-3.0, 9.8, 3.2], [0, 0, .28]),
      part(box(1.4, 1.4, 7.6), d, [-4.0, 13.2, 0]),
      part(box(12.2, 1.5, 1.8), c, [-9.6, 12.6, 0], [0, 0, -.26]),
      part(drum(1.2, 3.4, 10), TRIM, [-4.6, 7.8, 0], [PI / 2, 0, 0]),
      part(box(.5, 3.4, .5), CHROME, [-15.2, 9.6, 0]),
      part(box(1.1, 1.2, 1.4), AMBER, [-15.2, 7.8, 0]),
      ...arch(TRIM, -10.6, 7.3, { t: 1.0 }),
      ...mirrors(10.0, 10.8, 7.0),
      ...lights(16.8, -16.8, 6.8, 6.4, 7.3),
      ...underbody(33.8, 7.3, 10.8, -10.6),
    ],
  }),

  // Modern 3-door Hot Hatch (Fiesta ST): compact sporty hatchback, black roof, stubby tailgate, aggressive rear spoiler.
  fiesta: (c, d) => ({
    axF: 10.0, axR: -9.8, halfW: 7.2, fx: 16.0, rx: -15.4,
    lid: [[5.8, 9.1], [15.4, 7.5], 11.8],
    bumper: d,
    rimColor: TRIM,
    parts: [
      lower(c, [[-15.0, 3.2], [15.4, 3.2], [16.0, 7.2], [5.8, 9.2], [-14.2, 9.6], [-15.4, 7.4]], 14.4, .06, 3.2, 9.6),
      // Contrasting dark hot-hatch greenhouse + stubby rear tailgate
      ...cabin(d, [-13.6, -11.4, 1.8, 6.0], 9.0, 14.6, 13.4, .14, [[-11.6, -10.4, -4.4, -4.4], [-3.4, -3.4, 1.2, 4.5]]),
      // Sporty side skirts + black grille + front chin splitter
      ...twin(box(18.0, 1.1, .9), d, [.1, 3.6, 7.0]),
      part(box(1.4, .75, 14.2), d, [15.6, 3.3, 0]),
      part(box(.9, 2.3, 6.8), TRIM, [15.8, 5.7, 0]),
      // Bold roof-top hot-hatch spoiler hanging off the rear edge
      part(box(3.4, .85, 12.2), d, [-12.6, 14.8, 0], [0, 0, .14]),
      ...twin(box(1.4, 1.6, .6), d, [-11.8, 14.1, 5.4]),
      ...arch(c, 10.0, 7.2, { t: .95, out: .5 }),
      ...arch(c, -9.8, 7.2, { t: .95, out: .5 }),
      ...twin(box(1.1, 1.5, 3.1), LAMP, [15.6, 6.6, 4.7]),
      ...twin(box(.9, 2.4, 2.6), RED, [-15.1, 7.2, 4.9]),
      ...mirrors(5.4, 9.8, 6.9),
      ...underbody(30.6, 7.2, 10.0, -9.8),
    ],
  }),

  // Abarth 500: genuinely tiny stubby Italian pocket rocket, rounded dome roof, bold red side stripe, rear lip & dual pipes.
  abarth: (c, d) => ({
    axF: 8.6, axR: -8.4, halfW: 6.7, fx: 13.6, rx: -13.4,
    lid: [[5.4, 8.8], [13.1, 7.5], 10.6],
    bumper: c,
    rimColor: TRIM,
    parts: [
      // Compact rounded lower shell (Mini-sized footprint)
      lower(c, [[-13.0, 3.2], [13.0, 3.2], [13.6, 7.4], [5.4, 9.0], [-11.6, 9.2], [-13.4, 7.2]], 13.4, .07, 3.2, 9.2),
      // Tall bubbly hatchback cabin
      ...cabin(c, [-11.8, -9.2, 1.6, 5.6], 8.9, 14.9, 12.6, .16, [[-9.8, -8.2, -3.4, -3.4], [-2.4, -2.4, 1.0, 4.2]]),
      // Iconic Abarth racing side stripe + mirror caps + sporty chin lip
      ...twin(box(20.6, 1.25, .45), d, [-.2, 5.1, 6.65]),
      ...twin(box(.9, 1.7, 1.6), d, [4.8, 9.6, 6.45]),
      part(box(1.1, .8, 12.8), d, [13.3, 3.6, 0]),
      part(box(2.4, .75, 10.4), d, [-10.0, 15.0, 0], [0, 0, .14]),
      // Classic round 500 headlights + lower intake + vertical taillights + twin pipes
      ...lamp(13.3, 6.9, 4.3, 1.25),
      part(box(.9, 1.6, 6.2), TRIM, [13.4, 4.9, 0]),
      ...twin(box(.9, 2.5, 2.0), RED, [-13.1, 6.8, 4.7]),
      ...twin(drum(.55, 2.2, 8), CHROME, [-13.3, 3.0, 3.4], [0, 0, PI / 2]),
      ...underbody(26.2, 6.7, 8.6, -8.4),
    ],
  }),

  // Classic British Racing Green Triumph TR6 Convertible: long squared-off bonnet, open cabin with tan leather seats, chrome trim.
  tr6: (c, d) => ({
    axF: 10.8, axR: -10.4, halfW: 7.0, fx: 16.4, rx: -16.2,
    lid: [[4.4, 8.5], [15.8, 8.1], 11.4],
    bumper: CHROME,
    parts: [
      // Long squared-off classic roadster body with recessed open cockpit
      lower(c, [[-16.0, 3.2], [16.0, 3.2], [16.3, 8.0], [4.2, 8.7], [4.2, 6.4], [-8.8, 6.4], [-8.8, 8.6], [-16.0, 8.2]], 14.0, .04, 3.2, 8.7),
      // Side doors enclosing the open cabin
      ...twin(box(13.4, 2.4, 1.5), c, [-2.3, 7.5, 6.25]),
      // Open cabin floor, dark walnut/trim dashboard, steering wheel, and twin tan leather seats
      part(box(12.6, .8, 11.2), DARK, [-2.3, 6.1, 0]),
      part(box(2.2, 2.1, 11.0), TRIM, [3.2, 7.6, 0]),
      part(drum(1.3, .45, 10), DARK, [1.8, 8.4, 2.8], [0, 0, 1.2]),
      ...twin(box(4.0, 1.1, 4.0), d, [-2.6, 6.8, 2.8]),
      ...twin(box(1.3, 3.6, 4.0), d, [-4.8, 8.5, 2.8], [0, 0, .18]),
      // Folded soft-top tonneau cover behind the seats
      part(box(2.6, 1.4, 11.8), TRIM, [-7.6, 8.9, 0]),
      // Chrome-framed raked windscreen
      part(box(.65, 3.7, 12.2), CHROME, [3.4, 10.1, 0], [0, 0, .42]),
      part(box(.75, 2.9, 11.0), WINDSHIELD, [3.45, 10.1, 0], [0, 0, .42]),
      // Chrome side rub strip, classic TR6 black grille with round chrome headlights, rear chrome deck strip
      ...twin(box(30.4, .45, .5), CHROME, [0, 6.8, 7.02]),
      part(box(.9, 2.4, 10.8), TRIM, [16.1, 6.2, 0]),
      ...lamp(16.1, 6.4, 4.9, 1.3),
      ...twin(box(.9, 1.7, 2.6), RED, [-16.0, 6.6, 4.7]),
      ...underbody(32.0, 7.0, 10.8, -10.4),
    ],
  }),

  // Caterham Seven: tiny open-wheel British track/kit car, narrow tapered fuselage, yellow nose cone, exposed front wheels, roll bar.
  caterham: (c, d) => ({
    axF: 10.2, axR: -9.6, halfW: 6.4, fx: 14.8, rx: -13.6,
    lid: [[1.6, 7.9], [10.8, 7.1], 6.4],
    bumper: TRIM,
    bw: 7.4,
    parts: [
      // Narrow central body + bold contrasting nose cone (Lotus Yellow)
      part(side([[-13.2, 3.0], [10.8, 3.0], [10.8, 7.2], [1.4, 8.0], [1.4, 5.8], [-9.2, 5.8], [-9.2, 8.0], [-13.2, 7.6]], 7.8, .05, 3.0, 8.0), c, [0, 0, 0]),
      part(side([[10.4, 3.0], [14.8, 3.6], [14.6, 6.2], [10.4, 7.2]], 6.8, .12, 3.0, 7.2), d, [0, 0, 0]),
      part(box(.7, 2.0, 4.6), TRIM, [14.65, 4.8, 0]),
      // Narrow cockpit sidewalls, twin black bucket seats, steering wheel, and chrome side exhaust pipe
      ...twin(box(11.0, 2.2, .9), c, [-3.9, 6.9, 3.45]),
      part(box(10.2, .8, 6.2), DARK, [-3.9, 5.5, 0]),
      ...twin(box(3.4, 1.0, 2.4), TRIM, [-4.4, 6.2, 1.5]),
      ...twin(box(1.1, 3.3, 2.4), TRIM, [-6.2, 7.8, 1.5], [0, 0, .2]),
      part(drum(1.1, .4, 10), DARK, [.2, 7.8, 1.5], [0, 0, 1.2]),
      part(drum(.55, 14.5, 8), CHROME, [-.2, 4.2, 4.6], [0, 0, PI / 2]),
      // Small low aero windscreen + iconic tall rear roll-bar hoop
      part(box(.55, 2.8, 7.2), CHROME, [1.2, 9.1, 0], [0, 0, .38]),
      part(box(.65, 2.2, 6.2), WINDSHIELD, [1.25, 9.1, 0], [0, 0, .38]),
      ...twin(drum(.38, 4.6, 8), TRIM, [-8.0, 10.1, 2.9]),
      part(drum(.38, 6.0, 8), TRIM, [-8.0, 12.4, 0], [PI / 2, 0, 0]),
      // Front suspension wishbones + exposed cycle mudguards over front wheels + flared rear mudguards
      ...twin(box(.7, .5, 4.4), TRIM, [10.2, 3.6, 4.2]),
      ...arch(c, 10.2, 6.4, { r: 3.1, t: .75, out: .8, deep: 2.6 }),
      ...arch(c, -9.6, 6.4, { r: 3.15, t: .9, out: .9, deep: 3.2 }),
      // Exposed stalk-mounted round headlights + rear lights
      ...lamp(11.4, 6.2, 4.5, 1.05),
      ...twin(box(.8, 1.5, 1.8), RED, [-13.2, 6.0, 2.6]),
      part(box(24, 1.8, 7.0), DARK, [-.5, 3.0, 0]),
    ],
  }),
};

// Realistic low-poly wheels: dark rubber tread, recessed sidewall, metallic rim, and dark hub lug ring.
const CAP = [part(drum(1.6, .6, 12), RIM, [0, 0, 0]), part(drum(.65, .7, 8), TRIM, [0, 0, 0])];
const wheel = (capped, rim = RIM) => bake([
  part(drum(WHEEL, 2.5, 14), TYRE, [0, 0, 0], [PI / 2, 0, 0]),
  part(drum(WHEEL * .74, 2.68, 14), DARK, [0, 0, 0], [PI / 2, 0, 0]),
  ...(capped
    ? [
        part(drum(WHEEL * .55, 2.8, 12), rim, [0, 0, 0], [PI / 2, 0, 0]),
        part(drum(WHEEL * .24, 2.9, 8), TRIM, [0, 0, 0], [PI / 2, 0, 0]),
        part(box(WHEEL * .88, .45, 2.86), STEEL, [0, 0, 0]),
      ]
    : [
        part(drum(WHEEL * .48, 2.76, 10), STEEL, [0, 0, 0], [PI / 2, 0, 0]),
        part(drum(WHEEL * .2, 2.86, 8), DARK, [0, 0, 0], [PI / 2, 0, 0]),
      ]),
]);

let shared = null;
const cache = {}, rimWheels = {};
const wheelFor = rim => rim ? (rimWheels[rim] ??= wheel(true, rim)) : common().wheel;
const shadowTex = () => {
  const c = document.createElement('canvas'); c.width = 64; c.height = 64;
  const ctx = c.getContext('2d'), g = ctx.createRadialGradient(32, 32, 6, 32, 32, 30);
  g.addColorStop(0, 'rgba(10,14,12,0.52)'); g.addColorStop(.68, 'rgba(10,14,12,0.28)'); g.addColorStop(1, 'rgba(10,14,12,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
};
const neonMats = {};
const neonMatFor = hexColor => neonMats[hexColor] ??= (() => {
  const c = document.createElement('canvas'); c.width = 96; c.height = 64;
  const ctx = c.getContext('2d');
  const [r, g, b] = hexRgb(hexColor);
  ctx.clearRect(0, 0, 96, 64);
  // Soft elongated rectangular underglow matching the car's sills and bumpers (not a round dot).
  const layers = [
    [6, 6, 84, 52, 18, 0.16],
    [13, 12, 70, 40, 12, 0.28],
    [20, 17, 56, 30, 8, 0.42],
  ];
  for (const [x, y, w, h, rad, a] of layers) {
    ctx.fillStyle = `rgba(${r},${g},${b},${a})`;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, rad);
    ctx.fill();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
})();
// Crisp golden Crown roof topper unlocked by winning the Sunday League.
const crownGeo = () => bake([
  part(drum(3.4, 1.4, 10), GOLD, [0, .7, 0]),
  part(drum(2.8, 1.5, 10), '#a82323', [0, 1.3, 0]),
  ...[0, 1, 2, 3, 4].map(i => {
    const a = i * (PI * 2 / 5);
    return part(box(1.2, 2.4, 1.1), GOLD, [Math.cos(a) * 2.8, 2.1, Math.sin(a) * 2.8], [0, -a, 0]);
  }),
  ...[0, 1, 2, 3, 4].map(i => {
    const a = i * (PI * 2 / 5);
    return part(drum(.55, .6, 8), '#fff2b2', [Math.cos(a) * 2.9, 3.4, Math.sin(a) * 2.9]);
  }),
  part(drum(.75, .75, 8), '#fff2b2', [0, 2.6, 0]),
]);

const common = () => shared ??= {
  wheel: wheel(true),
  bare: wheel(false),
  cap: bake(CAP),
  crown: crownGeo(),
  puff: new THREE.IcosahedronGeometry(1, 1),
  smoke: toon('#8e8c84', { transparent: true, opacity: .78 }),
  shadowGeo: new THREE.PlaneGeometry(40, 23).rotateX(-PI / 2),
  shadowMat: new THREE.MeshBasicMaterial({ map: shadowTex(), transparent: true, depthWrite: false }),
  neonGeo: new THREE.PlaneGeometry(45, 25).rotateX(-PI / 2),
};

const shapes = (kind, c, d) => cache[kind + c + d] ??= (() => {
  const spec = (MODELS[kind] || MODELS.van)(c, d);
  const { parts, lid: [[x, y], [fx, fy], w, stripes], lidParts = [], lidColor = c, bumper = CHROME } = spec;
  const l = Math.hypot(fx - x, fy - y);
  const lid = [
    part(box(l, .65, w), lidColor, [l / 2, .2, 0]),
    ...(stripes ? [part(box(l, .3, stripes[0]), WHITE, [l / 2, .45, stripes[2]]), part(box(l, .3, stripes[1]), WHITE, [l / 2, .45, -stripes[2]])] : []),
    ...lidParts,
  ];
  const bw = spec.bw || spec.halfW * 1.92;
  const bump = [
    part(box(1.5, 1.8, bw), bumper, [0, 0, bw / 2]),
    part(box(1.7, .7, 3.4), bumper === TRIM ? CREAM : TRIM, [0, 0, bw / 2]),
  ];
  return {
    body: bake(parts),
    lid: bake(lid),
    at: [x, y],
    slope: Math.atan2(fy - y, fx - x),
    bumper: bake(bump),
    bw,
    axF: spec.axF,
    axR: spec.axR,
    halfW: spec.halfW,
    fx: spec.fx,
    rx: spec.rx,
    lamps: parts.filter(p => p.color === LAMP).map(p => p.at),
    sign: spec.sign || null,
    wheelR: spec.wheelR || 1,
    wheelF: spec.wheelF || 1,
    rimColor: spec.rimColor || null,
  };
})();

// Signals a car can show: brake lights, a Late Run traffic light, and NOS flames. Built the first time they are needed.
const glowTex = () => { const c = document.createElement('canvas'); c.width = c.height = 64; const ctx = c.getContext('2d'), g = ctx.createRadialGradient(32, 32, 2, 32, 32, 31); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.35, 'rgba(255,255,255,.5)'); g.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); };
const LAMPS = [['#ff2a1f', '#3a1210'], ['#ffb01f', '#3a2a0e'], ['#3cf25a', '#0f3316']];
let signs = null;
const signals = () => signs ??= {
  red: new THREE.MeshBasicMaterial({ color: '#ff2418' }),
  halo: new THREE.SpriteMaterial({ map: glowTex(), color: '#ff2a1a', transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending }), // over the body, so it shows whichever way the car faces
  lamp: box(1.1, 2.3, 3.4),
  case: bake([part(box(5.4, 13.6, 2.6), '#15171c', [0, 0, 0]), part(box(1, 4, 1), '#15171c', [0, -8.4, 0])]),
  bulb: new THREE.CircleGeometry(1.75, 14),
  on: LAMPS.map(([c]) => new THREE.MeshBasicMaterial({ color: c })), off: LAMPS.map(([, c]) => new THREE.MeshBasicMaterial({ color: c })),
  jet: new THREE.ConeGeometry(1, 1, 8).translate(0, .5, 0).rotateZ(PI / 2), // base at the exhaust, tip along -X
  hot: new THREE.MeshBasicMaterial({ color: '#ff7a1a', transparent: true, opacity: .85, depthWrite: false }), core: new THREE.MeshBasicMaterial({ color: '#fff0a0' }),
};
function showBrakes(g, on) {
  const u = g.userData; if (!u.brakes) { if (!on) return; const K = signals(), { rx, halfW } = u.shapes; u.brakes = new THREE.Group(); u.body.add(u.brakes);
    for (const s of [-1, 1]) { const m = new THREE.Mesh(K.lamp, K.red), h = new THREE.Sprite(K.halo); m.position.set(rx - .5, 7 - REST, s * (halfW - 1.9)); h.position.set(rx - 2.2, 7 - REST, s * (halfW - 1.9)); h.scale.setScalar(21); u.brakes.add(m, h); } }
  u.brakes.visible = on;
}
// lamp: 0 none, 1 red, 2 amber, 3 green. The light always faces the camera, whichever way the car points.
function showLight(g, lamp, turn) {
  const u = g.userData; if (!u.light) { if (!lamp) return; const K = signals(); u.light = new THREE.Group(); u.light.add(solid(K.case, PAINT, .5)); u.bulbs = [0, 1, 2].map(i => { const m = new THREE.Mesh(K.bulb, K.off[i]); m.position.set(0, 4.2 - i * 4.2, 1.4); u.light.add(m); return m; }); u.light.position.y = (ROOF_AT[u.kind]?.[1] || 16) * SCALE_Y + 15; g.add(u.light); }
  u.light.visible = !!lamp; if (!lamp) return; const K = signals(); u.light.rotation.set(-.45, turn, 0, 'YXZ'); u.bulbs.forEach((m, i) => { m.material = lamp === i + 1 ? K.on[i] : K.off[i]; m.scale.setScalar(lamp === i + 1 ? 1.12 : .9); });
}
// Twin exhaust flames, k from 0 (out) to 1 (flat out).
function showFlames(g, k, t) {
  const u = g.userData; if (!u.jets) { if (!k) return; const K = signals(), { rx } = u.shapes; u.jets = new THREE.Group(); u.pivot.add(u.jets); for (const s of [-1, 1]) for (const [mat, w] of [[K.hot, 1], [K.core, .55]]) { const m = new THREE.Mesh(K.jet, mat); m.position.set(rx - .4, 3.6 - MID, s * 4); m.userData.w = w; u.jets.add(m); } }
  u.jets.visible = k > .02; if (k > .02) u.jets.children.forEach((m, i) => { const f = .75 + .25 * Math.sin(t * 61 + i * 2.3), w = m.userData.w; m.scale.set((5 + 15 * k) * f * w, 2.6 * w * (.6 + k * .4), 2.6 * w * (.6 + k * .4)); });
}

// Floodlit night: every club gets glowing lamps, subtle headlight beams, and lit roof signs. Dark cars also get
// a restrained under-body pool on the grass so their black outline separates without washing out the paint.
const lin = hex => { const c = new THREE.Color(hex); return `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`; };
const isDark = hex => { const c = new THREE.Color(hex); return .2126 * c.r + .7152 * c.g + .0722 * c.b < .1; };
const poolTex = (withBody = false) => {
  const c = document.createElement('canvas'); c.width = 192; c.height = 112; const ctx = c.getContext('2d'); // 2 px per unit, car centre at (76, 56)
  const spot = (x, y, rx, ry, rgb, a) => { ctx.save(); ctx.translate(x, y); ctx.scale(rx, ry); const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, `rgba(${rgb},${a})`); g.addColorStop(.5, `rgba(${rgb},${a * .55})`); g.addColorStop(1, `rgba(${rgb},0)`); ctx.fillStyle = g; ctx.fillRect(-1, -1, 2, 2); ctx.restore(); };
  if (withBody) spot(76, 56, 52, 34, '166,186,204', .09);
  for (const s of [-1, 1]) spot(136, 56 + s * 11, 34, 15, '255,226,160', .18);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
};
let nightKit = null;
const night = () => nightKit ??= (() => {
  const paint = PAINT.clone(), glow = { map: glowTex(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };
  // Lamps are found by their colour, so they need no extra meshes and still crumple (and dim) with the bodywork.
  paint.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `float lit = 1. - smoothstep(.02, .14, min(distance(vColor, ${lin(LAMP)}), distance(vColor, ${lin(TAXI)}))); outgoingLight = mix(outgoingLight, vColor * 1.18, lit);\n#include <opaque_fragment>`); };
  paint.customProgramCacheKey = () => 'nightpaint';
  const poolOpt = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };
  return { paint, lamp: new THREE.SpriteMaterial({ ...glow, color: LAMP, opacity: .34 }), sign: new THREE.SpriteMaterial({ ...glow, color: TAXI, opacity: .4 }),
    poolGeo: new THREE.PlaneGeometry(96, 56).rotateX(-PI / 2).translate(10, 0, 0),
    beamMat: new THREE.MeshBasicMaterial({ map: poolTex(false), ...poolOpt }),
    darkPoolMat: new THREE.MeshBasicMaterial({ map: poolTex(true), ...poolOpt }) };
})();
function showNight(g, on, ground) {
  const u = g.userData, G = u.shapes; if (!on && !u.lit) return; const K = night();
  if (!u.lit) {
    u.lit = new THREE.Group(); u.body.add(u.lit); const dot = (mat, x, y, z, w, h) => { const s = new THREE.Sprite(mat); s.position.set(x, y - REST, z); s.scale.set(w, h, 1); u.lit.add(s); };
    for (const [x, y, z] of G.lamps) dot(K.lamp, x + 1.3, y + .3, z, 6.5, 6.5);
    u.pool = new THREE.Mesh(K.poolGeo, u.dark ? K.darkPoolMat : K.beamMat); u.pool.position.y = .36; u.pool.renderOrder = -1.3; g.add(u.pool);
    if (G.sign) dot(K.sign, G.sign[0], G.sign[1] + 1.4, 0, 17, 12);
  }
  u.lit.visible = on; if (u.pool) u.pool.visible = on && ground;
  if (on || u.shell.material === K.paint) u.shell.material = on ? K.paint : PAINT;
}

// Built facing +X, wheels on y = 0, centred on the origin, with a unified crisp silhouette outline and ground contact shadow.
const SCALE_X = 1.04, SCALE_Y = 1.08, SCALE_Z = 1.2;
const RIDE = MID * SCALE_Y; // pivot height that puts the tyres exactly on y = 0 once the car is scaled
export function makeCar(kind, color, dark, hat = null) {
  const g = new THREE.Group(), pivot = new THREE.Group(), body = new THREE.Group(), G = shapes(kind, color, dark), K = common();
  const shadow = new THREE.Mesh(K.shadowGeo, K.shadowMat);
  shadow.position.y = .28; shadow.renderOrder = -1.5; shadow.userData.shadow = true; g.add(shadow);
  let neon = null, neonMat = null, neonLight = null;
  if (kind === 'rally') {
    const glowHex = color === '#dde3ea' ? dark : color;
    neonMat = neonMatFor(glowHex);
    neon = new THREE.Mesh(K.neonGeo, neonMat);
    neon.position.y = .42; neon.renderOrder = -1.2; neon.visible = false; neon.userData.neon = true;
    neonLight = new THREE.PointLight(glowHex, 0, 56, 1.7);
    neonLight.position.set(0, 3.2, 0);
    g.add(neon, neonLight);
  }
  pivot.position.y = RIDE; body.position.y = REST - MID; g.add(pivot); pivot.add(body);
  const add = (geo, t, x, y, z) => { const m = solid(geo, PAINT, t); m.position.set(x, y - REST, z); body.add(m); return m; };
  const shell = add(G.body, .62, 0, 0, 0);
  const front = add(G.bumper, 0, G.fx, 4.05, -G.bw / 2);
  const rear = add(G.bumper, 0, G.rx, 4.05, -G.bw / 2);
  const lid = add(G.lid, .3, ...G.at, 0); lid.rotation.z = G.slope;
  if (hat === 'crown') {
    const [rx, ry] = ROOF_AT[kind] || [-2, 16];
    add(K.crown, .45, rx, ry, 0);
  }
  const wz = G.halfW - .45, wGeo = wheelFor(G.rimColor);
  const positions = [[G.axR, -wz], [G.axR, wz], [G.axF, -wz], [G.axF, wz]];
  const wheels = positions.map(([x, z], i) => {
    const sc = i < 2 ? G.wheelR : G.wheelF;
    const m = solid(wGeo, PAINT, 0);
    m.rotation.order = 'YXZ';
    m.scale.setScalar(sc);
    m.position.set(x, WHEEL * sc - MID, z);
    pivot.add(m);
    return m;
  });
  pivot.scale.set(SCALE_X, SCALE_Y, SCALE_Z);
  g.userData = { shapes: G, shell, shadow, neon, neonMat, neonLight, sq: 0, sv: 0, sx: 0, sz: 0, steer: 0, kind, dark: isDark(color), pivot, body, front, rear, lid, wheels, slope: G.slope, bumper: G.bumper, wear: 0, t: Math.random() * 20, rpm: .82 + Math.random() * .36, tum: 0, phase: '', burst: 0, since: 9, next: 1.2 + Math.random() * 3.5, wasPow: 0, puffs: [], drops: [] };
  return g;
}

const M = new THREE.Matrix4(), MAX_PUFFS = 5;
function puff(g, yaw, size, kick) {
  const u = g.userData; let p = u.puffs.find(p => p.t >= p.life); if (!g.parent || !g.visible) return;
  if (!p) { if (u.puffs.length >= MAX_PUFFS) return; const K = common(); p = { m: solid(K.puff, K.smoke, 0) }; p.m.castShadow = false; u.puffs.push(p); }
  g.updateMatrix(); p.m.position.set(u.shapes.rx - 1.5, 3.0, 3.8).applyMatrix4(g.matrix);
  const a = yaw + (Math.random() - .5) * .6;
  Object.assign(p, { t: 0, life: .6 + Math.random() * .3, size: size * g.scale.x, x: -Math.cos(a) * kick, z: -Math.sin(a) * kick });
  p.m.scale.setScalar(.01); p.m.visible = true; if (p.m.parent !== g.parent) g.parent.add(p.m);
}
function drift(u, dt) {
  for (const p of u.puffs) {
    if (p.t >= p.life) continue;
    p.t += dt; const k = p.t / p.life;
    if (k >= 1) { p.m.visible = false; p.m.removeFromParent(); continue; }
    p.m.position.x += p.x * dt; p.m.position.z += p.z * dt; p.m.position.y += 10 * dt;
    p.m.scale.setScalar(p.size * (k < .3 ? .35 + k / .3 * .65 : Math.max(.05, 1 - (k - .3) * 1.2)));
  }
}

function shed(g, from, geo, way) {
  const p = g.parent; if (!p || !g.visible) return;
  const m = solid(geo, PAINT.clone(), 0), yaw = g.rotation.y, v = 22 + Math.random() * 14; m.material.transparent = true;
  from.updateWorldMatrix(true, false); m.position.setFromMatrixPosition(M.copy(p.matrixWorld).invert().multiply(from.matrixWorld)); m.scale.copy(g.scale); m.rotation.set(0, yaw, 0, 'YXZ'); p.add(m);
  g.userData.drops.push({ m, t: 0, x: Math.cos(yaw) * way * v, z: -Math.sin(yaw) * way * v, up: 55, spin: Math.random() < .5 ? -5 : 5 });
}
function settle(u, dt) {
  for (let i = u.drops.length; i--;) {
    const d = u.drops[i], m = d.m, floor = 1.2 * m.scale.y; d.t += dt; d.up -= 260 * dt; m.position.y += d.up * dt;
    if (m.position.y > floor) { m.position.x += d.x * dt; m.position.z += d.z * dt; m.rotation.y += d.spin * dt; m.rotation.x = Math.sin(d.t * 12) * .5; }
    else { m.position.y = floor; m.rotation.x = 0; d.up = d.up < -45 ? -d.up * .3 : 0; }
    if (d.t > 1.2) { m.material.opacity = Math.max(0, 1 - (d.t - 1.2) / .9); m.castShadow = false; if (m.children[0]) m.children[0].visible = false; }
    if (d.t > 2.1) { m.removeFromParent(); m.material.dispose(); u.drops.splice(i, 1); }
  }
}

export function updateCar(g, s, dt) {
  const u = g.userData, { pivot, body } = u, k = s.big ? .7 : 1, go = Math.min(1, s.speed / 250), parked = s.speed < 15 && !s.air; u.t += dt;
  const lf = s.lean * Math.cos(s.prec - s.yaw), lr = s.lean * Math.sin(s.prec - s.yaw), tf = s.tilt * Math.cos(s.way - s.yaw), tr = s.tilt * Math.sin(s.way - s.yaw);
  if (s.tum) u.tum = s.tum; else if (u.tum) { u.tum = Math.atan2(Math.sin(u.tum), Math.cos(u.tum)) * Math.exp(-dt * 16); if (Math.abs(u.tum) < .01) u.tum = 0; }
  const rx = lr * .7, rz = -lf * .7 - u.tum, sit = s.tum ? 0 : Math.abs(Math.sin(rz)) * 10 + (1 - Math.cos(rz)) * 6 + Math.abs(Math.sin(rx)) * 7;
  pivot.rotation.set(rx, 0, rz); pivot.position.y = RIDE + sit;
  for (let n = 3, h = Math.min(dt, .05) / 3; n--;) { u.sv += (-560 * u.sq - 13 * u.sv) * h; u.sq += u.sv * h; }
  pivot.scale.set(SCALE_X * (1 - u.sq * u.sx), SCALE_Y * (1 + u.sq * .55), SCALE_Z * (1 - u.sq * u.sz));
  if (u.shadow) u.shadow.visible = !s.air && s.phase !== 'lobby';
  const showNeon = !!(s.night && !s.air && s.phase !== 'lobby');
  if (u.neon) u.neon.visible = showNeon;
  if (u.neonLight) u.neonLight.intensity = showNeon ? 2.1 : 0;

  const pow = s.power || 0, revving = s.phase === 'show' && pow > .04;
  const rev = s.calm || s.air ? 0 : (revving ? .32 + pow * .48 : parked ? .14 + pow * .24 : .26 * go) * k;
  const beat = u.t * (30 * u.rpm + (revving ? 24 : 14) * pow);
  const hum = (Math.sin(beat) * .65 + Math.sin(beat * 1.63) * .35) * rev;
  u.steer += ((s.steer || 0) - u.steer) * Math.min(1, dt * 14);
  // A Speed Bump throws the body up on its springs; it lands and settles.
  const jolt = s.bounce && !s.calm ? s.bounce * Math.abs(Math.sin((1 - s.bounce) * 11)) : 0;
  body.position.set(s.arm * 2.2, REST - MID + hum + jolt * 7, 0);
  body.rotation.set(lr * .3 + tr + (s.roll || 0) * .22 + Math.sin(beat * .77) * rev * .045, 0, -(lf * .3 + tf) + (s.bounce && !s.calm ? Math.cos((1 - s.bounce) * 11) * s.bounce * .2 : 0));
  showBrakes(g, !!s.brake); showLight(g, s.lamp || 0, s.yaw + (s.cam ? -PI / 2 : 0)); showFlames(g, s.flame || 0, u.t);
  const spin = revving && !s.calm ? pow * 20 * dt : Math.min(s.speed / WHEEL, 26) * dt * (s.fwd ?? 1);
  u.wheels.forEach((w, i) => { w.rotation.z = (w.rotation.z - spin) % (2 * PI); if (i >= 2) w.rotation.y = -u.steer; });

  const w = u.wear, rattle = s.calm ? 0 : Math.sin(u.t * 33 * u.rpm) * .05 * go, f = w < .15 ? 0 : w < .4 ? .55 : 1, b = w < .4 ? 0 : w < .7 ? .4 : 1;
  u.front.rotation.set(f * (.18 + rattle), f * .16, 0); u.rear.rotation.set(b * (.2 + rattle), -b * .16, 0); u.lid.rotation.z = u.slope + (w < .4 ? 0 : (w < .7 ? .16 : .36) + rattle);

  if (s.phase !== u.phase) { if (s.phase === 'play') { u.burst = 3; u.since = 0; } if (s.phase === 'show' && pow > .04 && !s.calm) puff(g, s.yaw, 2.8 + pow * .8, 22); u.phase = s.phase; }
  u.since += dt; if (u.since > .4) u.burst = 0;
  if (!s.calm) {
    if (u.burst && s.speed > 200 && u.since > (3 - u.burst) * .06) { u.burst--; puff(g, s.yaw, 3.6, 36); }
    if (parked && pow > .15 && u.wasPow <= .15) puff(g, s.yaw, 2.6, 15);
    if (parked && (u.next -= dt * (1 + pow * 1.2 + (revving ? 2.5 : 0))) < 0) { u.next = 2.8 + Math.random() * 4.4; puff(g, s.yaw, 2.1 + pow * .9, 9 + pow * 10); }
  }
  u.wasPow = pow;
  drift(u, dt); settle(u, dt);

  const o = s.ghost ? .45 : 1; if ((u.fade ?? 1) !== o) { fade(g, o); g.traverse(m => { if (m.userData.ink) m.visible = o === 1; }); if (u.shadow) u.shadow.material = common().shadowMat; if (u.neon && u.neonMat) u.neon.material = u.neonMat; }
  showNight(g, !!s.night && o === 1, !s.air && s.phase !== 'lobby');
}

export function damageCar(g, level) {
  const u = g?.userData, was = u?.wear; if (!u?.body || !(level > was)) return; u.wear = level; const past = v => was < v && level >= v;
  if (past(.55)) { shed(g, u.front, u.bumper, 1); u.front.visible = false; }
  if (past(.85)) { shed(g, u.rear, u.bumper, -1); u.rear.visible = false; const w = u.wheels[u.wheels.length - 1]; if (w) { shed(g, w, common().cap, 1); w.geometry = common().bare; } }
}

const ROUGH = new THREE.Color('#5b574f'), DENT = 9, DEEPEST = 4.6;
export function dentCar(g, x, z, hit) {
  const u = g?.userData, l = Math.hypot(x, z); if (!u?.shell || !l) return; const nx = x / l, nz = z / l; u.sx = Math.abs(nx); u.sz = Math.abs(nz); u.sv = Math.min(7, u.sv + hit / 110);
  const deep = Math.min(3.6, (hit - 170) / 130); if (deep < .3) return;
  if (!u.own) { u.own = (u.shapes.fine ??= refine(u.shapes.body, 4.5)).clone(); u.base = u.own.attributes.position.array.slice(); u.shell.geometry = u.own; if (u.shell.children[0]) u.shell.children[0].geometry = u.own; }
  const P = u.own.attributes.position.array, N = u.own.attributes.normal.array, C = u.own.attributes.color.array, B = u.base, far = Math.min(16 / Math.max(.01, Math.abs(nx)), 7.4 / Math.max(.01, Math.abs(nz))), cx = nx * far, cz = nz * far;
  for (let i = 0; i < P.length; i += 9) { let hurt = false;
    for (let j = i; j < i + 9; j += 3) { const d = Math.hypot(B[j] - cx, (B[j + 1] - 7.5) * .75, B[j + 2] - cz); if (d >= DENT) continue; const q = Math.sin(B[j] * 1.9 + B[j + 1] * 2.7 + B[j + 2] * 1.3) * .5 + .5, k = (1 - d / DENT) * deep * (.55 + q * .9); if (k < .1) continue; hurt = true;
      let mx = P[j] - nx * k - B[j], my = P[j + 1] - k * .3 - B[j + 1], mz = P[j + 2] - nz * k - B[j + 2]; const m = Math.max(1, Math.hypot(mx, my, mz) / DEEPEST); P[j] = B[j] + mx / m; P[j + 1] = Math.max(1.5, B[j + 1] + my / m); P[j + 2] = B[j + 2] + mz / m;
      const f = Math.min(.55, k * .16 * (q > .45 ? 1 : .3)); C[j] += (ROUGH.r - C[j]) * f; C[j + 1] += (ROUGH.g - C[j + 1]) * f; C[j + 2] += (ROUGH.b - C[j + 2]) * f; }
    if (hurt) { const ax = P[i + 3] - P[i], ay = P[i + 4] - P[i + 1], az = P[i + 5] - P[i + 2], bx = P[i + 6] - P[i], by = P[i + 7] - P[i + 1], bz = P[i + 8] - P[i + 2], n = [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx], k = Math.hypot(...n); if (k > .001) for (let j = 0; j < 9; j++) N[i + j] = n[j % 3] / k; } }
  for (const k of ['position', 'normal', 'color']) u.own.attributes[k].needsUpdate = true;
}

const thumbs = {};
export const carThumb = (kind, color, dark, hat = null) => thumbs[kind + color + dark + (hat || '')] ??= (() => { const g = makeCar(kind, color, dark, hat); if (g.userData.shadow) g.userData.shadow.visible = false; return snapshot(g, 160, 110, 44); })();
export function makeIdlePreview(kind, color, dark, hat = null) {
  const root = new THREE.Group(), car = makeCar(kind, color, dark, hat);
  if (car.userData.shadow) car.userData.shadow.visible = false;
  root.add(car);
  return {
    tick(canvas, dt, calm) {
      updateCar(car, { speed: 0, power: .15, lean: 0, prec: 0, tilt: 0, way: 0, arm: 0, yaw: 0, air: false, big: false, ghost: false, phase: 'lobby', calm }, dt);
      renderThumb(root, canvas, 160, 110, 44);
    },
  };
}
