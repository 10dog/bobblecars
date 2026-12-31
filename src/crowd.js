// The crowd: home and away blocks in club colours, scarves, handheld signs, and who is jumping. Cosmetic only.
import { AX, AY, GOAL_W, GOAL_H, DEEP } from './rules.js';
import { TAU, hash, hex, vn } from './bots.js';
import { THREE, INK, PAINT, toon, bake, box } from './toon.js';
import { CLUBS } from './cars.js';

export const canvasOf = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c.getContext('2d', { willReadFrequently: true }); };
export const texture = c => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.NearestFilter; return t; };
// Takes a group off the stage for good. PAINT and the ink materials are shared by everything, so they stay.
export function free(g) {
  g.removeFromParent();
  g.traverse(o => { o.geometry?.dispose(); if (o.isInstancedMesh) o.dispose(); if (o.material && o.material !== PAINT && !o.userData.ink) { o.material.map?.dispose(); o.material.dispose(); } });
}

// Everything left of SPLIT is home, everything right of it is away: about 65/35 once both ends are counted.
const SPLIT = 205, NOMANS = 17, ROWS = 7, GAP = 11, LEGS = 5, UP = 50 * Math.PI / 180, US = Math.sin(UP), UC = Math.cos(UP);
const TOPS = ['#8f3a32', '#2c4560', '#cfa34a', '#c7c3b2', '#5d6b45', '#6b4a63', '#4a4f57', '#7d5a3c'], SKIN = ['#e7c9a5', '#c09473', '#8a5a3a', '#d7ab85'], COATS = ['#5b5e63', '#7a6a55', '#a89f8c', '#46505c'], PARKAS = ['#3d4a3c', '#33415a', '#6b4a38', '#4a4550', '#7a6a4a'], CREAM = '#f2f0e8', HIVIS = '#d9e63a';
const rand = (s, k) => s.h * k % 1;
const side = x => x < SPLIT ? 0 : 1;

// Seats on steps. The side nearest the camera stays low so it never hides the pitch.
function terraces(rot, g) {
  const seats = [], steps = [], near = rot ? [-1, 0] : [0, 1];
  for (const [ox, oz] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) { const low = ox === near[0] && oz === near[1];
    for (let r = 0; r < ROWS; r++) { const out = (ox ? AX + DEEP : AY) + 32 + r * 16, half = ox ? AY + 24 : AX + DEEP + 30 + r * 16, y = low ? -4 - r * 5 : r * 10, shade = .96 - r * .055, base = { y, shade, turn: ox ? 1 : 0, r, low };
      steps.push({ geo: box(ox ? 16 : half * 2, 12, ox ? half * 2 : 16), color: new THREE.Color('#3a3d42').multiplyScalar(.92 - r * .1), at: [ox * out, y - 6, oz * out] });
      for (let s = -half + 6; s < half - 4; s += GAP) { const h = hash(s * 3.1 + r * 71.7 + ox * 9 + oz * 5), at = s + (r & 1) * 5; if (h < .1 || oz && Math.abs(at - SPLIT) < NOMANS) continue; seats.push({ ...base, x: ox ? ox * out : at, z: oz ? oz * out : at, h, team: ox ? (ox + 1) / 2 : side(at) }); }
      if (oz) for (const k of [-1, 1]) if ((r + (k > 0)) % 2) seats.push({ ...base, x: SPLIT + k * 7, z: oz * out, h: .5, team: -1 }); } }
  g.add(new THREE.Mesh(bake(steps), toon('#ffffff', { vertexColors: true }))); return seats;
}
// Straggly lines of people on the ground. rows: [end?, distance out, from, to, row number, how patchy], each used on both sides.
const TOUCHLINE = [[0, AY + 30, -AX + 6, AX, 0, .4], [0, AY + 44, -AX + 20, AX - 20, 1, .6], [1, AX + DEEP + 28, -GOAL_W - 20, GOAL_W + 22, 0, .25], [1, AX + DEEP + 42, -GOAL_W, GOAL_W, 1, .5], [1, AX + 30, GOAL_W + 32, AY - 20, 0, .4], [1, AX + 30, -AY + 22, -GOAL_W - 30, 0, .4]];
const OUTSIDE = [[0, AY + 25, -AX + 6, AX, 0, .32], [0, AY + 38, -AX + 20, AX - 20, 1, .55], [1, AX + DEEP + 27, -AY + 40, AY - 40, 0, .28], [1, AX + DEEP + 40, -GOAL_W - 20, GOAL_W + 20, 1, .5]]; // far enough back to clear the cage
function standing(rot, rows) {
  const seats = [], near = rot ? [-1, 0] : [0, 1];
  const row = (ox, oz, out, from, to, r, keep) => { const low = ox === near[0] && oz === near[1]; if (low && r) return;
    for (let s = from; s < to; s += 12) { const h = hash(s * 2.3 + r * 41.9 + ox * 13 + oz * 7), at = s + (h - .5) * 5, q = out + (low ? 7 : 0) + rand({ h }, 31) * 5; if (vn(s * .03 + ox * 17 + 50, r * 5 + oz * 9 + 30) < keep || oz && Math.abs(at - SPLIT) < 26) continue;
      seats.push({ x: ox ? ox * q : at, z: oz ? oz * q : at, y: LEGS, h, shade: 1, turn: ox ? 1 : 0, r, low, team: ox ? (ox + 1) / 2 : side(at) }); } };
  for (const o of [-1, 1]) {
    for (const [end, ...r] of rows) row(end ? o : 0, end ? 0 : o, ...r);
    seats.push({ x: SPLIT, z: o * (rows[0][1] + (o === near[1] ? 8 : 1)), y: LEGS, h: .5, shade: 1, turn: 0, r: 0, low: o === near[1], team: -1 });
  }
  return seats;
}
// The Sports Hall's balcony along the far wall: distances beyond the pitch, heights, and the scoreboard hung on its rail (u: along the wall), which people and signs keep clear of.
export const GALLERY = { front: 34, deck: 22, back: 70, side: 70, board: { u: -112, w: 78, h: 26, y: 9 } };
function gallery(rot) {
  const seats = [], [far, across] = rot ? [AX + DEEP, AY] : [AY, AX + DEEP], half = across + GALLERY.side - 12, split = SPLIT * across / (AX + DEEP), spot = (u, out, r, q) => seats.push({ x: rot ? far + out : u, z: rot ? u : -far - out, y: GALLERY.deck + LEGS + r * 6, shade: 1 - r * .06, turn: rot ? 1 : 0, r, low: false, mid: Math.abs(u) < across - 46, ...q });
  for (let r = 0; r < 2; r++) for (let s = -half; s < half; s += 11.5) { const h = hash(s * 2.7 + r * 53.3), u = s + (h - .5) * 4 + r * 5; if (h < .14 + r * .12 || Math.abs(u - split) < 18 || Math.abs(u - GALLERY.board.u) < GALLERY.board.w / 2 + 4) continue; spot(u, GALLERY.front + 8 + r * 13, r, { h, team: u < split ? 0 : 1 }); }
  spot(split, GALLERY.front + 9, 0, { h: .5, team: -1 }); return seats;
}
// How each kind of crowd is laid out. signs: how many home and away. seated: no legs or shadows. blocks: tall things signs keep off, as [x0, x1, z0, z1, top, bottom].
const LAYOUTS = {
  terraces: { build: terraces, signs: [4, 3], seated: true, blocks: () => [-470, 470].flatMap(x => [-330, 330].map(z => [x - 30, x + 30, z - 24, z + 24, 285])) },
  touchline: { build: rot => standing(rot, TOUCHLINE), signs: [2, 1] },
  cage: { build: rot => standing(rot, OUTSIDE), signs: [2, 1] },
  gallery: { build: gallery, signs: [3, 2], blocks: rot => { const { front, board: { u, w, h, y } } = GALLERY, a = u - w / 2 - 4, b = u + w / 2 + 4; return [rot ? [AX + DEEP + front - 4, AX + DEEP + front, a, b, y + h, y] : [a, b, -AY - front, -AY - front + 4, y + h, y]]; } },
};

// --- Signs. A bar splits a sign into two lines. ---
const SHARED = ['REF NEEDS|SPECS', 'I PAID £10|FOR THIS', 'CAME FOR|THE PIE', 'IS IT|HALF TIME?', 'DAD TRACK|BACK', 'MAN ON!', 'MIND THE|PAINTWORK', 'CHECK YOUR|MIRRORS', 'WHO ATE THE|ORANGES?', 'I LEFT THE|OVEN ON', 'HOOF IT', 'UNLUCKY|SON', 'MOT|PENDING', 'MEANT TO|BE AT WORK', 'STILL OWES|ME SUBS', 'IN OFF|THE BUMPER', 'WASH YOUR|OWN KIT', 'BIG FAN OF|THE CONES', 'NOT A|FREE KICK', 'HI MUM', 'DAVE IS|MY DAD', 'SEND IT', 'HANDBRAKE!', 'WE WANT|EXTRA TIME', 'WE DON\'T', 'IT\'S ONLY|A GAME', 'IT IS NOT|JUST A GAME', 'JUMPERS|FOR POSTS', 'GOOD FEET|FOR A CAR'];
const HOME = ['HOME END', 'OUR SHED|OUR RULES', 'WE MOWED|THIS', 'WARM BEER|LOUD FANS', 'YOU PARKED|WHERE?', 'FORTRESS|(LEAKY ROOF)', 'SAME SEAT|SINCE \'86', 'MIND OUR|FLOWERBEDS', 'I LIVE|NEXT DOOR'];
const AWAY = ['3 HOURS ON|THE COACH', 'ARE WE|LOST?', 'AWAY DAYS', 'NICE SHED|LADS', 'WHERE ARE|THE LOOS?', 'SAT NAV|SAID SO', 'WORTH|THE TOLL', 'COACH GOES|AT FIVE', 'PACKED|LUNCH FC'];
const OWN = {
  van: ['NO TOOLS|LEFT IN NET', 'CLEAN ME|LATER', 'VAN-TASTIC', 'WHITE VAN|MAGIC'], bus: ['WAIT AGES|SCORE TWICE', 'PARK|THE BUS', 'DING DING', 'ROOM|UPSTAIRS'], cab: ['METER\'S|RUNNING', 'FARE PLAY', 'NOT SOUTH|OF HALFWAY', 'KEEP|THE CHANGE'],
  fourby: ['4-4-2|OR ELSE', 'NEVER SEEN|A FIELD', 'LOW RANGE|HIGH PRESS', 'SCHOOL RUN|ULTRAS'], mini: ['SMALL BUT|PARKED', 'MINI|MIGHTY', 'FITS|ANYWHERE', 'KNEES|TOGETHER'], tractor: ['OO ARR', 'PLOUGH ON', 'GET OFF|OUR LAND', '40 CARS|BEHIND US'],
  rally: ['FLAT OUT|SINCE \'95', 'LEFT 3|INTO NET', 'MUM\'S CAR|OUR CLUB', 'LOUD PIPES|LOUD FANS'], muscle: ['BIG BLOCK|BACK FOUR', '8 TO THE|GALLON', 'STRAIGHT|LINE FC', 'CORNERS?|NO THANKS'], camper: ['KETTLE\'S|ON', 'HAPPY|CAMPERS', 'WE SLEPT|HERE', 'PITCH 14|WITH HOOKUP'],
  pickup: ['FLAT BACK|FOUR', 'TAILGATE|PARTY', 'LOAD OF|GOALS', 'STRAP|IT DOWN'],
  icecream: ['99 WITH|A FLAKE', 'CHIMES ON|GAME ON', 'SCREAM FOR|GOALS', 'TWO SCOOPS|AT HALF TIME'],
  tow: ['TOW-TAL|FOOTBALL', 'CALL THE|BREAKDOWN', 'HOOKED IT|IN', 'WINCH IT|HOME'],
  fiesta: ['POP &|BANG FC', 'CAR PARK|ULTRAS', 'ST FOR|STRIKER', 'REVS UP|LADS'],
  abarth: ['SMALL CAR|BIG NOISE', 'STING IN|THE TAIL', 'POCKET|ROCKET', 'SCORPION|KICK'],
  tr6: ['TOP DOWN|EVEN IN RAIN', 'PROPER|CLASSIC', 'NO ROOF|NO FEAR', 'MIND THE|CHROME'],
  caterham: ['NO DOORS|NO PROBLEM', 'TRACK DAY|LADS', 'KIT CAR|KINGS', 'BUILT IN|A SHED'],
  gt: ['MOLTO|VELOCE', 'MIND THE|CARBON', 'PAY PER|SCREAM', 'BELLA|FIGURA'], limo: ['YES BOSS', 'GAFFER IN', 'THE GAFFER|IS WATCHING', 'TINTED|WINDOWS FC'],
};
const luma = c => { const [r, g, b] = hex(c); return r * .3 + g * .59 + b * .11; }, on = c => luma(c) > 125 ? INK : CREAM;
const shuffle = (l, seed) => l.map((t, i) => [hash(seed + i * 3.7), t]).sort((a, b) => a[0] - b[0]).map(q => q[1]);
const FONT = '800 "Barlow Condensed", "Arial Narrow", Impact, sans-serif', CAP = 6.2, LEAD = 8.4, DOTS = 6; // letter height and line step in pitch units, texels per unit
if (typeof document !== 'undefined') document.fonts?.load('800 20px "Barlow Condensed"').catch(() => {});
let ruler = null;
const measure = text => { ruler ??= canvasOf(1, 1); ruler.font = `800 100px "Barlow Condensed", "Arial Narrow", Impact, sans-serif`; const px = 100 * CAP * DOTS / ruler.measureText('H').actualBoundingBoxAscent, l = text.split('|'); return { l, px, w: Math.max(...l.map(t => ruler.measureText(t).width)) * px / 100 / DOTS + 8, h: CAP + (l.length - 1) * LEAD + 6.5 }; };
// The board is cut to the words, never the other way round.
function signFace({ l, px, w, h }, kit, style) {
  const g = canvasOf(Math.ceil(w * DOTS), Math.ceil(h * DOTS)), W = g.canvas.width, H = g.canvas.height, c = kit?.c ?? CREAM, d = kit?.d ?? '#4a4f57';
  const [paper, words, trim] = [[c, on(c), d], [CREAM, luma(c) < 120 ? c : luma(d) < 120 ? d : INK, c], [d, Math.abs(luma(c) - luma(d)) > 85 ? c : on(d), c]][style];
  g.fillStyle = INK; g.fillRect(0, 0, W, H); g.fillStyle = trim; g.fillRect(4, 4, W - 8, H - 8); g.fillStyle = paper; g.fillRect(10, 10, W - 20, H - 20);
  g.fillStyle = words; g.font = `800 ${px}px "Barlow Condensed", "Arial Narrow", Impact, sans-serif`; g.textAlign = 'center'; l.forEach((t, i) => g.fillText(t, W / 2, (3.25 + CAP + i * LEAD) * DOTS)); const t = texture(g.canvas); t.anisotropy = 4; t.magFilter = THREE.LinearFilter; return t;
}

export class Crowd {
  // mode: a key of LAYOUTS. winter: thick coats, bobble hats and more scarves.
  constructor({ mode, winter = false }, rot, kits = null) {
    const L = this.layout = LAYOUTS[mode]; this.winter = winter; this.rot = rot; this.group = new THREE.Group(); const seats = this.seats = L.build(rot, this.group), n = seats.length;
    const many = (geo, count) => { const m = new THREE.InstancedMesh(geo, toon(), count); m.frustumCulled = false; m.castShadow = !L.seated; this.group.add(m); return m; };
    this.bodies = many(winter ? box(8.8, 11.6, 6.8) : box(7, 11, 5), n); this.heads = many(box(5, 5, 5), n); this.wraps = seats.flatMap((s, i) => s.team >= 0 && rand(s, 19) < (winter ? .8 : .5) ? [i] : []); this.scarves = many(box(1, 2.4, 1), this.wraps.length); this.legs = L.seated ? null : many(box(5.6, LEGS + 1, 4), n);
    this.tops = winter ? seats.flatMap((s, i) => s.team >= 0 && rand(s, 23) < .78 ? [i] : []) : []; this.hats = winter ? many(bake([{ geo: box(5.8, 3, 5.8), at: [0, 2.4, 0] }, { geo: box(2.4, 2.2, 2.4), at: [0, 4.8, 0] }]), this.tops.length) : null;
    const m = new THREE.Matrix4(), c = new THREE.Color(); seats.forEach((s, i) => { m.makeRotationY(s.turn * TAU / 4).setPosition(s.x, 0, s.z); for (const p of [this.bodies, this.heads, this.legs]) p?.setMatrixAt(i, m); this.heads.setColorAt(i, c.set(SKIN[Math.floor(rand(s, 41) * 4)]).multiplyScalar(s.shade)); this.legs?.setColorAt(i, c.set(['#2b3342', '#3b3630', '#24262b'][Math.floor(rand(s, 57) * 3)])); }); this.tops.forEach((k, i) => this.hats.setMatrixAt(i, m.makeRotationY(seats[k].turn * TAU / 4).setPosition(seats[k].x, 0, seats[k].z)));
    this.last = 0; this.level = [0, 0]; this.sunk = [0, 0]; this.phase = [0, 0]; this.signs = []; this.boards = new THREE.Group(); this.group.add(this.boards); this.dress(kits);
  }
  // kits: [{ k: club key, c, d }, { ... }], or null for a neutral crowd.
  dress(kits) {
    const key = kits ? kits.map(k => k.k + k.c + k.d).join() : '-'; if (key === this.key) return; this.key = key; const c = new THREE.Color(), pale = new THREE.Color('#93a0b0');
    // Near-black kits vanish against the steps, so lift them to slate.
    const dye = (m, i, tone, s) => { c.set(tone); const l = c.r * .21 + c.g * .72 + c.b * .07; if (l < .05) c.lerp(pale, l < .02 ? .16 : .36); m.setColorAt(i, c.multiplyScalar(s.shade * (.9 + rand(s, 83) * .2))); };
    const wear = s => { const v = rand(s, 97), kit = kits?.[s.team]; if (this.winter && s.team >= 0 && rand(s, 61) < .4) return PARKAS[Math.floor(rand(s, 67) * 5)]; return s.team < 0 ? HIVIS : !kit ? TOPS[Math.floor(v * 8)] : v < .64 ? kit.c : v < .84 ? kit.d : COATS[Math.floor(v * 400) % 4]; };
    this.seats.forEach((s, i) => dye(this.bodies, i, wear(s), s));
    this.wraps.forEach((n, i) => { const s = this.seats[n], kit = kits?.[s.team], v = rand(s, 97); dye(this.scarves, i, !kit ? TOPS[Math.floor(rand(s, 53) * 8)] : v < .64 ? (rand(s, 29) < .5 && luma(kit.d) > 50 ? kit.d : CREAM) : kit.c, s); });
    this.tops.forEach((n, i) => { const s = this.seats[n], kit = kits?.[s.team]; dye(this.hats, i, !kit ? TOPS[Math.floor(rand(s, 71) * 8)] : rand(s, 71) < .6 ? kit.c : kit.d, s); });
    for (const m of [this.bodies, this.heads, this.scarves, this.legs, this.hats]) if (m) m.instanceColor.needsUpdate = true;
    this.letter(kits);
  }
  // Works in screen axes (u across, v up) so no sign covers the pitch, a pylon, or another sign.
  letter(kits) {
    free(this.boards); this.boards = new THREE.Group(); this.group.add(this.boards); this.signs = []; for (const s of this.seats) s.cap = false;
    const { rot, seats, layout } = this, uv = (x, y, z) => rot ? [z, y * UC + x * US] : [x, y * UC - z * US], ends = AX + DEEP + 6, taken = [];
    const block = (x0, x1, z0, z1, h, y0 = 0) => { const p = [x0, x1].flatMap(x => [z0, z1].flatMap(z => [uv(x, y0, z), uv(x, h, z)])), u = p.map(q => q[0]), v = p.map(q => q[1]); taken.push([Math.min(...u), Math.max(...u), Math.min(...v), Math.max(...v)]); };
    block(-AX - 6, AX + 6, -AY - 6, AY + 6, 8); block(-ends, ends, -GOAL_W - 6, GOAL_W + 6, GOAL_H); for (const b of layout.blocks?.(rot) ?? []) block(...b);
    const pole = new THREE.MeshBasicMaterial({ color: '#5a4630' }), stick = box(1.3, 1, 1.3), used = new Set(), [nx, nz] = rot ? [-1, 0] : [0, 1];
    for (const t of [0, 1]) { const kit = kits?.[t], seed = [...(kit?.k ?? 'any')].reduce((a, q) => a * 7 + q.charCodeAt(0), t * 31) % 997, code = CLUBS[kit?.k]?.code, mine = shuffle(kit ? [...OWN[kit.k] ?? [], ...code ? [`UP THE|${code}`, `${code} 'TIL|TEATIME`] : []] : [], seed), local = shuffle(t ? AWAY : HOME, seed + 9), any = shuffle(SHARED, seed + 5).filter(q => !used.has(q));
      const every = seats.filter(s => s.team === t && !s.low && s.r < 4 && (s.mid ?? Math.abs(s.x) < AX + 10)), front = every.filter(s => s.r < 2), want = layout.signs[t]; let made = 0;
      for (let i = 0; made < want && i < 40; i++) { const text = [mine, local, any, mine, any][i % 5].shift() ?? any.shift(); if (!text) break; const f = measure(text), hw = f.w / 2, hh = f.h / 2;
        for (let n = 0; n < 70; n++) { const spots = n < 50 ? front : every, s = spots[Math.floor(hash(seed + i * 13.1 + n * 1.9) * spots.length)]; if (!s) break;
          // Hold it clear of every head it hangs over; those people then keep their jumps small.
          const under = seats.filter(q => { const du = rot ? q.z - s.z : q.x - s.x, dn = (q.x - s.x) * nx + (q.z - s.z) * nz; return Math.abs(du) < hw + 5 && dn > -9 && dn < 19; }), y = Math.max(...under.map(q => q.y)) + 20 + hh * .8, x = s.x + nx * 5, z = s.z + nz * 5, [u, v] = uv(x, y, z), r = [u - hw - 6, u + hw + 6, v - hh - 3, v + hh + 9];
          if (y - s.y > 46 || under.some(q => q.team !== t) || taken.some(q => r[0] < q[1] && r[1] > q[0] && r[2] < q[3] && r[3] > q[2])) continue;
          const g = new THREE.Group(), face = new THREE.Mesh(new THREE.PlaneGeometry(f.w, f.h), new THREE.MeshBasicMaterial({ map: signFace(f, kit, made % 3) })), long = y - s.y - 7;
          for (const k of f.w > 30 ? [-.36, .36] : [0]) { const p = new THREE.Mesh(stick, pole); p.scale.y = long; p.position.set(rot ? -nx * 1.6 : k * f.w, -long / 2, rot ? k * f.w : -nz * 1.6); g.add(p); }
          g.add(face); g.position.set(x, y, z); this.boards.add(g); this.signs.push({ g, face, y, team: t, h: hash(i + seed), tilt: (hash(i * 9.3 + seed + t * 5) - .5) * .22, text }); taken.push(r); used.add(text); for (const q of under) if (q.y + 34 > y - hh * .8) q.cap = true; made++; break; } }
    }
  }
  // fans: null = everybody follows hype, 0 or 1 = only that team's supporters do and the rest go flat.
  update(clock, hype, fans, cam) {
    const still = !clock && !hype, d = Math.min(.2, Math.max(0, clock - this.last)), k = still ? 1 : Math.min(1, d * 7), { level: L, sunk: S, phase: F, rot } = this; this.last = clock;
    for (const t of [0, 1]) { const flat = !still && fans != null && fans !== t; L[t] += ((flat ? 0 : hype) - L[t]) * k; S[t] += (flat - S[t]) * k; F[t] = still ? 0 : F[t] + d * (2.6 + 7.4 * L[t]); }
    const A = this.bodies.instanceMatrix.array, B = this.heads.instanceMatrix.array, G = this.legs?.instanceMatrix.array, C = this.scarves.instanceMatrix.array, wild = L.map(l => Math.max(0, (l - .5) * 2)), feet = LEGS / 2;
    this.seats.forEach((s, i) => { const t = s.team, j = i * 16 + 13; let up = 0, bow = 0;
      if (t >= 0) { if (s.h * 7 % 1 < .34 + L[t] * .66) up = Math.max(0, Math.sin(F[t] * (1 + s.h * .7) + s.h * 40)) * (1.4 + L[t] * 3.6 + wild[t] * 9) * (1 - S[t] * .8); if (s.cap) up = Math.min(2, up); bow = S[t] * 1.6; }
      s.up = up - bow; A[j] = s.y + 5.5 + s.up; B[j] = s.y + 13.5 + s.up - bow * .6; if (G) G[j] = s.y - feet + up; });
    // Scarves sit round the neck, then go up over the head at full stretch.
    this.wraps.forEach((n, i) => { const s = this.seats[n], j = i * 16, a = s.cap ? 0 : Math.min(1, wild[s.team] * 1.6), k = this.winter ? 1.8 : 0, [w, q] = s.turn ? [5.8 + k, 7.8 + k] : [7.8 + k, 5.8 + k]; C[j] = w + ((rot ? 1.4 : 12) - w) * a; C[j + 10] = q + ((rot ? 12 : 1.4) - q) * a; C[j + 5] = 1; C[j + 15] = 1; C[j + 12] = s.x; C[j + 13] = s.y + 11 + s.up + 8.5 * a; C[j + 14] = s.z; });
    this.tops.forEach((n, i) => { this.hats.instanceMatrix.array[i * 16 + 13] = B[n * 16 + 13]; });
    for (const m of [this.bodies, this.heads, this.scarves, this.legs, this.hats]) if (m) m.instanceMatrix.needsUpdate = true;
    // Boards lie parallel to the picture: always upright, square-on, and the right way round.
    for (const { g, face, y, team: t, h, tilt = 0 } of this.signs) { const p = F[t] * (.7 + h * .4) + h * 20; g.position.y = y + Math.max(0, Math.sin(p)) * (1.2 + L[t] * 2 + wild[t] * 5) * (1 - S[t] * .85) - S[t] * 2; face.quaternion.copy(cam.quaternion); face.rotateZ(tilt + Math.sin(p * .8) * (.015 + wild[t] * .06) * (1 - S[t])); }
  }
  dispose() { free(this.group); }
}
