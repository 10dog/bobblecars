// The Sports Hall, the 5-a-Side Cage and the Winter Pitch: their ground pictures and everything past the boards. Cosmetic only.
import { AX, AY, GOAL_W, DEEP, ROUND, TRIM } from './rules.js';
import { TAU, hash, hex, vn, BAY } from './bots.js';
import { THREE, toon, bake, solid, box, drum, PAINT } from './toon.js';
import { canvasOf, texture, GALLERY } from './crowd.js';
import { loopNoise, weld, parkScenery, SUMMER, lump, prism, hedge, bush, bench, bin, bags, hut, motor } from './park.js';

// --- Ground. Everything is one texel per pitch unit. ---
const TILE = 512, tiles = {}, wrapped = v => (Math.floor(v) % TILE + TILE) % TILE;
// A repeating picture of the ground beyond the boards. The pitch picture borrows it, so the join is invisible.
function tile(key, pixel) {
  if (tiles[key]) return tiles[key]; const g = canvasOf(TILE, TILE), img = g.createImageData(TILE, TILE), D = img.data;
  for (let j = 0; j < TILE; j++) for (let i = 0; i < TILE; i++) { const [c, m] = pixel(i, j, (BAY[(j & 3) * 4 + (i & 3)] + .5) / 16), q = (j * TILE + i) * 4; for (let k = 0; k < 3; k++) D[q + k] = c[k] * m; D[q + 3] = 255; }
  g.putImageData(img, 0, 0); return tiles[key] = { canvas: g.canvas, at: (x, y) => { const q = (wrapped(y) * TILE + wrapped(x)) * 4; return [D[q], D[q + 1], D[q + 2]]; } };
}
function spread({ canvas }) {
  const t = texture(canvas); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(10, 10); t.anisotropy = 4;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(TILE * 10, TILE * 10).rotateX(-Math.PI / 2), toon('#ffffff', { map: t })); m.position.y = -.8; m.receiveShadow = true; m.renderOrder = -3; return m;
}
// Runs pixel(x, y, spot) over the whole picture. It returns [colour, brightness].
function paint(GX, GY, past, pixel) {
  const w = GX * 2, h = GY * 2, img = new ImageData(w, h), D = img.data, s = {};
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const x = i + .5 - GX, y = j + .5 - GY, ax = Math.abs(x), ay = Math.abs(y), e = -past(x, y); s.ax = ax; s.ay = ay; s.e = e; s.r = Math.hypot(x, y); s.d = (BAY[(j & 3) * 4 + (i & 3)] + .5) / 16; s.h = hash(i * 7.3 + j * 3.1); s.mouth = ay < GOAL_W && ax > AX - 30; s.in = e > 0 || ax < AX + DEEP && ay < GOAL_W; s.net = s.in && ax > AX;
    const [c, m] = pixel(x, y, s), q = (j * w + i) * 4; for (let k = 0; k < 3; k++) D[q + k] = c[k] * m; D[q + 3] = 255;
  }
  return img;
}
// The stadium's markings. 1: touchline, halfway and centre circle. 2: boxes and the two half circles. t is half a line's width.
function marks(x, y, { ax, ay, e, r, mouth }, t = 1.7) {
  const on = (a, b) => Math.abs(a - b) < t, trim = e < TRIM && !mouth;
  if (ax < AX && (on(x, 0) && !trim || on(r, 71) || r < 3.3 + t) || on(ax, AX - 1) && ay < GOAL_W || !mouth && on(e, TRIM)) return 1;
  return on(ax, 235) && ay < 134.3 + t || on(ay, 136) && ax > 235 && ax < AX || on(Math.hypot(x, ay - AY + TRIM), 29) && !trim ? 2 : 0;
}
const mix = (a, b, k) => [0, 1, 2].map(i => a[i] + (b[i] - a[i]) * k), C = Object.fromEntries(Object.entries({
  white: '#f3f1e6', yellow: '#efc648', blue: '#3f6b98', red: '#a34d45', crumb: '#22301f', astroA: '#3b7a41', astroB: '#417f46', apron: '#2f6338',
  grass: '#5f7a57', frost: '#8ba291', dust: '#b6c5c6', hivis: '#ff7420', mud: '#66543f', churn: '#54432f', slush: '#8f8a80', bare: '#4c6843',
}).map(([k, v]) => [k, hex(v)]));

const PLANK = ['#bd8a50', '#c49258', '#b8844a', '#c99860'].map(hex);
const wood = () => tile('wood', (i, j) => {
  const row = j >> 3, off = Math.floor(hash(row * 3.7) * 128), along = (i + off) % TILE, n = loopNoise(i / 32, j / 2, 16, 256) * .6 + loopNoise(i / 8, j, 64, 512) * .4;
  return [PLANK[Math.floor(hash(row * 7.1 + (along >> 7) * 19.3) * 4)], (j & 7 && along & 127 ? 1 : .86) * (.95 + n * .1)];
});
export const hallFloor = () => spread(wood());
// Basketball in blue and badminton in red, faded under the football lines.
export function paintHall(GX, GY, past) {
  const W = wood(), on = (a, b) => Math.abs(a - b) < 1.1;
  return paint(GX, GY, past, (x, y, s) => {
    let c = W.at(x, y), m = 1; const { ax, ay, e, r } = s; if (!s.in) return [c, .92]; if (s.net) return [c, .74];
    if (on(ax, 304) && ay < 187 || on(ay, 186) && ax < 305 || on(ax, 198) && ay < 41 || on(ay, 40) && ax > 198 && ax < 304 || on(r, 44) || on(Math.hypot(ax - 304, y), 132) && ax < 304) c = mix(c, C.blue, .55);
    const u = Math.abs(ax - 148); if (on(u, 62) && ay < 119 || on(ay, 118) && u < 63 || on(ay, 34) && u < 62 || on(ax, 148) && ay > 34 && ay < 118) c = mix(c, C.red, .5);
    m = 1 + (vn(x * .012 + 5, y * .03 + 8) - .5) * .12; if (e < TRIM && !s.mouth) m *= .93; // varnish catches the lights
    const k = marks(x, y, s); return k ? [k > 1 ? C.yellow : C.white, 1] : [c, m];
  });
}

const TAR = ['#4d5055', '#54575b', '#484b50'].map(hex);
const tarmac = () => tile('tarmac', (i, j, d) => { const n = loopNoise(i / 64, j / 64, 8) * .7 + loopNoise(i / 8, j / 8, 64) * .3, h = hash(i * 5.1 + j * 9.7); return [TAR[Math.max(0, Math.min(2, Math.floor((n - .3) * 5 + d * .8)))], h > .985 ? 1.22 : h < .03 ? .85 : 1]; });
export const cageFloor = () => spread(tarmac());
export function paintCage(GX, GY, past) {
  return paint(GX, GY, past, (x, y, s) => {
    const n = vn(x * .02 + 11, y * .02 + 4), worn = Math.max(0, 1 - Math.hypot((s.ax - AX + 20) / 70, y / 100), .7 - s.r / 60), crumb = s.h > .93 - worn * .1;
    if (!s.in) return [C.apron, crumb ? .86 : 1]; if (marks(x, y, s)) return [C.white, s.h > .97 ? .9 : 1];
    if (crumb) return [mix(C.astroA, C.crumb, .4), 1];
    return [Math.floor((x + AX) / 66) & 1 ? C.astroA : C.astroB, (s.net ? .8 : 1) * (.97 + n * .06 + (s.h - .5) * .05) * (1 + worn * .08) * (s.e < TRIM && !s.mouth ? .92 : 1)];
  });
}

const SNOWS = ['#b9c6cf', '#c5d0d7', '#cfd9de', '#d8e0e3'].map(hex), SNOW = '#dfe7ea';
const snowfield = () => tile('snow', (i, j, d) => { const n = loopNoise(i / 64, j / 64, 8) * .6 + loopNoise(i / 16, j / 16, 32) * .3 + loopNoise(i / 4, j / 4, 128) * .1; return [SNOWS[Math.max(0, Math.min(3, Math.floor((n - .28) * 7 + d * .8 - .4)))], hash(i * 3.7 + j * 8.3) > .994 ? .84 : 1]; });
export const winterFloor = () => spread(snowfield());
export function paintWinter(GX, GY, past) {
  const S = snowfield();
  return paint(GX, GY, past, (x, y, s) => {
    if (!s.in) return [S.at(x, y), .96]; const { ax, e, r, d } = s, n = vn(x * .05 + 40, y * .05 + 9) * .55 + vn(x * .3, y * .3) * .45, big = vn(x * .017 + 31, y * .017 + 22);
    const worn = Math.max(1.12 - Math.hypot((ax - AX + 10) / 88, y / 116), .62 - r / 70, (big - .7) * 1.2, 0), mud = worn * (n + .36), k = marks(x, y, s);
    if (k && s.h > .03 + worn * .16) return [C.hivis, .97 + d * .05];
    let c = big * .6 + n * .5 + (e < TRIM ? .14 : 0), m = 1 + (Math.floor((x + AX) / 55) & 1 ? -.03 : .03); c = c > .66 + d * .06 ? C.dust : c > .46 + d * .08 ? C.frost : C.grass;
    // Somebody has swept along every line.
    if (marks(x, y, s, 5 + n * 2.5)) c = n > .6 + d * .1 ? C.grass : C.bare;
    if (mud > .38 + d * .1) { c = C.slush; m = .92 + n * .16; } if (mud > .52 + d * .1) { c = C.mud; m = .92 + n * .18; } if (mud > .78 + d * .1) c = C.churn;
    if (mud > .5 && vn(x * .09 + 7, y * .09 + 60) > .74) { c = C.slush; m = 1.06; }
    if (s.net) { c = n > .55 ? C.slush : C.mud; m = .84 + n * .2; } return [c, m];
  });
}

// --- Building kit. Places are in the camera's terms: u across the picture, out = distance beyond the far wall. ---
function placer(rot) {
  const LX = AX + DEEP, [across, deep] = rot ? [AY, LX] : [LX, AY], at = (u, out) => rot ? { x: LX + out, z: u, a: -Math.PI / 2 } : { x: u, z: -AY - out, a: 0 };
  // w runs across the picture, d away from the camera, y is the bottom edge.
  const block = (w, h, d, color, u, y, out, turn = 0) => { const p = at(u, out); return { geo: box(w, h, d), color, at: [p.x, y + h / 2, p.z], rot: [0, p.a + turn, 0] }; };
  const strip = (w, d, color, u, out, y = -.5) => { const p = at(u, out); return { geo: new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), color, at: [p.x, y, p.z], rot: [0, p.a, 0] }; };
  const put = (parts, u, out, turn = 0, s = 1, y = 0) => { const p = at(u, out); return { g: bake(parts), x: p.x, z: p.z, y, a: p.a + turn, s }; };
  return { across, deep, near: -deep * 2, at, block, strip, put };
}
const still = m => { m.castShadow = false; return m; };
const flatMesh = parts => { const m = new THREE.Mesh(bake(parts), PAINT); m.receiveShadow = true; m.renderOrder = -3; return m; };
const football = [{ geo: lump(4), color: '#f3f0e5', at: [0, 4, 0] }];

// --- Sports Hall. The roof and the wall on the camera's side are left off, like a doll's house. ---
const MATS = ['#2f5f9e', '#2a5590'], gymMats = [0, 1, 2, 3, 4].map(i => ({ geo: box(52, 4, 27), color: i === 3 ? '#b8443a' : MATS[i & 1], at: [(hash(i) - .5) * 4, 2 + i * 4.3, (hash(i + 5) - .5) * 3], rot: [0, (hash(i + 9) - .5) * .06, 0] }));
const longBench = [{ geo: box(64, 2, 8), color: '#d3a564', at: [0, 8, 0] }, { geo: box(58, 2, 3), color: '#a87840', at: [0, 3, 0] }, ...[-25, 25].map(x => ({ geo: box(3, 7, 8), color: '#a87840', at: [x, 3.5, 0] }))];
const vending = [{ geo: box(20, 35, 14), color: '#b8342c', at: [0, 17.5, 0] }, { geo: box(12, 24, 1), color: '#1e2a33', at: [-2.4, 21, 7.2] }, ...[0, 1, 2, 3].flatMap(r => [0, 1, 2].map(c => ({ geo: box(2.6, 3.4, 1), color: ['#efc648', '#5fae5b', '#e8e2cc', '#4f8fba'][(r + c) % 4], at: [-6 + c * 3.6, 12.5 + r * 5.4, 7.8] }))), { geo: box(3.4, 7, 1), color: '#e8e2cc', at: [6.6, 23, 7.2] }, { geo: box(12, 3, 1), color: '#14181c', at: [-2.4, 5, 7.2] }];
const doors = [{ geo: box(34, 32, 2), color: '#40566a', at: [0, 16, 0] }, ...[-8, 8].flatMap(x => [{ geo: box(15, 30, 2), color: '#5f7f96', at: [x, 15, .8] }, { geo: box(5, 9, 1), color: '#bcd3da', at: [x, 21, 2] }]), { geo: box(16, 4.6, 2), color: '#3fae62', at: [0, 35.5, 1] }];
const hoop = [{ geo: box(3, 3, 22), color: '#4a5a68', at: [0, 74, -11] }, { geo: box(38, 25, 1.6), color: '#ece8da', at: [0, 82, 0] }, { geo: box(15, 11, 1), color: '#b8443a', at: [0, 79, .7] }, { geo: box(12, 8.6, 1), color: '#ece8da', at: [0, 79, 1] }, { geo: new THREE.TorusGeometry(6, .9, 5, 12).rotateX(Math.PI / 2), color: '#e0672a', at: [0, 73, 8] }];
function scoreboard() {
  const g = canvasOf(384, 128), text = (t, x, y, px, c) => { g.font = `800 ${px}px "Barlow Condensed", "Arial Narrow", Impact, sans-serif`; g.fillStyle = c; g.fillText(t, x, y); }; g.textAlign = 'center';
  g.fillStyle = '#12161a'; g.fillRect(0, 0, 384, 128); g.fillStyle = '#e8e2cc'; g.fillRect(6, 6, 372, 3); g.fillRect(6, 119, 372, 3); text('HOME', 66, 42, 30, '#e8e2cc'); text('AWAY', 318, 42, 30, '#e8e2cc');
  for (const x of [66, 318]) text('88', x, 106, 62, '#3a1f1d'); text('88:88', 192, 60, 42, '#3a1f1d');
  g.save(); g.translate(192, 82); g.rotate(-.05); g.fillStyle = '#f3efdf'; g.fillRect(-84, -21, 168, 42); text('OUT OF ORDER', 0, 11, 30, '#a3342c'); g.restore(); const t = texture(g.canvas); t.magFilter = THREE.LinearFilter; t.anisotropy = 4; return t;
}
export function hallScenery(rot) {
  const { across, deep, near, at, block, strip, put } = placer(rot), group = new THREE.Group(), { front, deck, back, side, board } = GALLERY, H = across + side, TOP = 158, walls = [], trim = [], glow = [], WALL = '#cfc6ae', LOW = '#a9b4b4', STEEL = '#50626f', from = near - 420, long = back - from, mid = (back + from) / 2;
  // Far wall: padded underneath, then the gallery, then brickwork with high windows.
  walls.push(block(H * 2, deck, 4, LOW, 0, 0, front + 6), block(H * 2, TOP - deck, 4, WALL, 0, deck, back + 2), block(H * 2, 4, back - front, '#8d8f8c', 0, deck - 4, (back + front) / 2), block(H * 2 + 8, 5, 8, '#e2dcc8', 0, TOP, back + 2));
  trim.push(block(H * 2, 7, 2, '#2c4560', 0, deck - 6, front - 1), block(H * 2, 3, 1.4, '#b8443a', 0, deck + 34, back - .6));
  for (let i = 0, n = Math.round(H * 2 / 48), w = H * 2 / n; i < n; i++) { const u = -H + (i + .5) * w; trim.push(block(w - 1.6, deck - 7, 3, MATS[i & 1], u, 1, front + 2.6)); }
  for (let i = 0, n = Math.round(H * 2 / 112), w = H * 2 / n; i <= n; i++) { const u = -H + i * w; trim.push(block(7, TOP - deck, 5, STEEL, u, deck, back - 1), block(5, deck - 6, 4, STEEL, u, 0, front + 3)); if (i < n) { trim.push(block(w * .62, 24, 1.6, STEEL, u + w / 2, 112, back - .4)); for (const k of [-1, 0, 1]) glow.push(block(w * .19, 20, 1.6, '#cfe3ea', u + w / 2 + k * w * .2, 114, back - .9)); } }
  // Safety rail, low enough to see the front row over.
  const rail = []; for (const y of [5, 9.5, 14]) rail.push(block(H * 2, y > 10 ? 1.8 : 1, 1.4, y > 10 ? '#efc648' : '#c9c4b4', 0, deck + y - 1, front)); for (let i = 0, n = Math.round(H * 2 / 36); i <= n; i++) rail.push(block(1.8, 14, 1.8, '#c9c4b4', -H + i * H * 2 / n, deck, front));
  // Side walls run off the bottom of the picture. They stand wholly outside the pitch, so nothing is ever behind them.
  for (const s of [-1, 1]) {
    walls.push(block(4, TOP, long, WALL, s * (H + 2), 0, mid), block(8, 5, long, '#e2dcc8', s * (H + 2), TOP, mid)); trim.push(block(1.4, 3, long, '#b8443a', s * (H - .4), deck + 34, mid));
    for (let i = 0, n = Math.round(long / 48), w = long / n; i < n; i++) trim.push(block(3, 21, w - 1.6, MATS[i & 1], s * (H - 1.6), 2, from + (i + .5) * w)); for (let o = back - 110; o > from; o -= 112) trim.push(block(5, TOP - 24, 7, STEEL, s * (H - 1), 24, o));
    for (let k = 0; k < 9; k++) trim.push(block(2, 1.6, 40, '#d3a564', s * (H - 3.4), 28 + k * 7, -deep * .45)); for (const k of [-20, 0, 20]) trim.push(block(3, 62, 2.4, '#a87840', s * (H - 2), 25, -deep * .45 + k));
    glow.push(...[-.1, -.9, -1.7].map(k => block(5, 3, 84, '#fff8e2', s * (H - 5), 140, deep * k)));
  }
  for (let i = 0, n = Math.round(H / 75); i < n; i++) glow.push(block(74, 3, 6, '#fff8e2', -H + (i + .5) * H * 2 / n, 145, back - 7));
  const props = [put(gymMats, -across * .66, 20, .04, .85), put(gymMats, across + 34, near + 40, Math.PI / 2 + .1), put(longBench, across * .1, 22), put(longBench, across * .34, 21, .03), put(longBench, -H + 14, near + 60, Math.PI / 2), put(vending, H - 11, -34, -Math.PI / 2), put(doors, -H + 4, -34, Math.PI / 2), put(football, across * .52, 20), put(football, across * .56, 25, 1), put(football, -across - 40, near + 30, 2)], hoops = [-1, 1].map(s => put(hoop, s * (H - 22), -deep, -s * Math.PI / 2));
  const p = at(board.u, front - 3), sign = new THREE.Mesh(new THREE.PlaneGeometry(board.w, board.h), new THREE.MeshBasicMaterial({ map: scoreboard() })); sign.position.set(p.x, board.y + board.h / 2, p.z); sign.rotation.y = p.a; trim.push(block(board.w + 4, board.h + 4, 3, '#2a2f35', board.u, board.y - 2, front - 1.2));
  const room = still(solid(bake(walls), PAINT, .9)), light = new THREE.Mesh(bake(glow), new THREE.MeshBasicMaterial({ vertexColors: true })); room.receiveShadow = false;
  // Beyond the walls there is nothing at all, not more floor.
  const dark = new THREE.Mesh(bake([strip(3000, 2000, '#ffffff', 0, back + 1004), ...[-1, 1].map(s => strip(1500, 3000, '#ffffff', s * (H + 754), back + 4 - 1500))]), new THREE.MeshBasicMaterial({ color: '#15181d' })); dark.renderOrder = -3;
  group.add(dark, room, still(solid(bake(trim), PAINT, .5)), still(solid(bake(rail), PAINT, .4)), solid(weld(props), PAINT, .8), still(solid(weld(hoops), PAINT, .8)), light, sign); return { group };
}

// --- 5-a-Side Cage ---
const FENCE = { out: 13, side: 13, h: 78 };
// Diamond wire. Clear between the strands, so nothing behind it is lost.
function wire() { const g = canvasOf(32, 32); g.strokeStyle = '#c3ccd0'; g.lineWidth = 2.6; for (const o of [-32, 0, 32]) { g.beginPath(); g.moveTo(o, 0); g.lineTo(o + 32, 32); g.moveTo(o + 32, 0); g.lineTo(o, 32); g.stroke(); } const t = texture(g.canvas); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; return t; }
const bibs = [['#efc648', 0, 0], ['#e0672a', 5, 3], ['#efc648', -4, 4], ['#5fae5b', 2, 6]].map(([color, x, z], i) => ({ geo: box(8, 1.6, 6), color, at: [x, .8 + i * .7, z], rot: [0, i * .9, .08] }));
const bottles = [0, 1, 2, 3].map(i => ({ geo: drum(1.3, 5, 7), color: i & 1 ? '#4f8fba' : '#e8e2cc', at: [i * 3.6, 2.5, (i & 1) * 1.6] }));
const clubhouse = [{ geo: box(150, 34, 44), color: '#8f5a48', at: [0, 17, 0] }, { geo: box(156, 5, 50), color: '#3c444b', at: [0, 36, 0] }, { geo: box(152, 7, 2), color: '#2f6b4a', at: [0, 29, 22.6] }, { geo: box(26, 22, 2), color: '#b4bcc2', at: [-46, 11, 22.4] }, ...[5, 10, 15].map(y => ({ geo: box(26, 1, 1), color: '#8b949a', at: [-46, y, 23.6] })), { geo: box(16, 23, 2), color: '#2c4560', at: [6, 11.5, 22.4] }, ...[34, 56].map(x => ({ geo: box(15, 11, 2), color: '#a9c8d2', at: [x, 16, 22.4] }))];
const houses = c => [{ geo: box(58, 40, 40), color: c, at: [0, 20, 0] }, { geo: prism(62, 20, 48), color: '#4c5259', at: [0, 40, 0] }, { geo: box(7, 13, 7), color: '#7b4634', at: [20, 58, -4] }, { geo: box(9, 18, 2), color: '#efe8d5', at: [-16, 9, 20.4] }, ...[[-16, 29], [14, 29], [14, 11]].map(([x, y]) => ({ geo: box(12, 9, 2), color: '#b7d0d6', at: [x, y, 20.4] }))];
export function cageScenery(rot) {
  const { across, deep, near, at, block, strip, put } = placer(rot), group = new THREE.Group(), { out: O, side: S, h } = FENCE, X = across + S, far = O, close = near - O, frame = [], flat = [], props = [], bg = [], KICK = ['#2f6b4a', '#2a6143'], POST = '#33433d', span = far - close, mid = (far + close) / 2;
  // Kickboards all the way round: tall on the three far sides, shin high on the camera's.
  for (let i = 0, n = Math.round(X * 2 / 60), w = X * 2 / n; i < n; i++) { const u = -X + (i + .5) * w; frame.push(block(w - .6, 17, 5, KICK[i & 1], u, 0, far), block(w - .6, 9, 5, KICK[i & 1], u, 0, close)); }
  for (const s of [-1, 1]) for (let i = 0, n = Math.round(span / 60), w = span / n; i < n; i++) frame.push(block(5, 17, w - .6, KICK[i & 1], s * X, 0, close + (i + .5) * w));
  frame.push(block(X * 2 + 6, 2, 6.4, '#e4e2d8', 0, 17, far), block(X * 2 + 6, 1.6, 6.4, '#e4e2d8', 0, 9, close)); for (const s of [-1, 1]) frame.push(block(6.4, 2, span, '#e4e2d8', s * X, 17, mid));
  const pole = (u, o) => frame.push(block(3, h, 3, POST, u, 0, o)); for (let i = 0, n = Math.round(X * 2 / 80); i <= n; i++) pole(-X + i * X * 2 / n, far); for (const s of [-1, 1]) { for (let i = 1, n = Math.round(span / 80); i <= n; i++) pole(s * X, far - i * span / n); for (const y of [h - 2, h * .55]) frame.push(block(2, 2, span, POST, s * X, y, mid)); } for (const y of [h - 2, h * .55]) frame.push(block(X * 2, 2, 2, POST, 0, y, far));
  const mesh = new THREE.MeshBasicMaterial({ map: wire(), transparent: true, opacity: .5, depthWrite: false, side: THREE.DoubleSide }), sheet = (w, u, o, turn) => { const g = new THREE.PlaneGeometry(w, h - 18), uv = g.attributes.uv, p = at(u, o); for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / 11, uv.getY(i) * (h - 18) / 11); const m = new THREE.Mesh(g, mesh); m.position.set(p.x, 18 + (h - 18) / 2, p.z); m.rotation.y = p.a + turn; m.renderOrder = 2; group.add(m); };
  sheet(X * 2, 0, far, 0); for (const s of [-1, 1]) sheet(span, s * X, mid, Math.PI / 2);
  for (const [s, o] of [[-1, -deep * .7], [1, -deep * 1.25]]) { const u = s * (across + 66), turn = -s * Math.PI / 2; props.push(put(bench, u, o, turn), put(bags, u - s * 3, o - 34, turn), put(bibs, u - s * 13, o + 6, 1), put(bottles, u - s * 11, o - 10, turn), put(football, u - s * 12, o + 26)); }
  // Bench, bags and bibs on the tarmac, then the car park, the clubhouse and the houses over the hedge.
  props.push(put(bench, across * .04, 66), put(bench, -across * .28, 66), put(bags, across * .13, 64), put(bibs, -across * .18, 62), put(bottles, across * .22, 63), put(bags, -across * .4, 63, 1.2), put(bin, across * .32, 67), put(football, -across * .1, 60));
  const parkU = across * .6; ['#c9c4b4', '#8c3b32', '#3f6b8a', '#d0a23c'].forEach((c, i) => i !== 1 && bg.push(put(motor(c), parkU + (i - 1.5) * 40, 122, Math.PI / 2 + (hash(i) - .5) * .12, 1.05))); for (let i = 0; i <= 4; i++) flat.push(strip(2, 54, '#d8d6cc', parkU + (i - 2) * 40, 122, -.4)); flat.push(strip(162, 2, '#d8d6cc', parkU, 149, -.4));
  bg.push(put(clubhouse, -across * .42, 136)); flat.push(strip(156, 34, '#3a3d42', -across * .42 + 12, 106, -.45));
  const GREEN = ['#37532b', '#40602f', '#345030'], hedges = GREEN.map(c => bake(hedge(c))), grow = (u, o, turn, s) => { const p = at(u, o); bg.push({ g: hedges[bg.length % 3], x: p.x, z: p.z, a: p.a + turn, s }); };
  flat.push(strip(3000, 400, '#486030', 0, 172 + 200, -.45)); for (let u = -900; u < 900; u += 45) grow(u, 176, 0, .85 + hash(u) * .15); for (const s of [-1, 1]) { flat.push(strip(600, 1400, '#486030', s * (across + 150 + 300), -deep, -.45)); for (let o = 150; o > near - 300; o -= 43) grow(s * (across + 156), o, Math.PI / 2, .75 + hash(o * s) * .15); } for (let u = -across - 120; u < across + 120; u += 45) grow(u, near - 96, 0, .55);
  const HOUSE = ['#a8654c', '#b08a6a', '#96574a'].map(c => bake(houses(c))); for (let i = -7; i <= 7; i++) { const p = at(i * 74, 226 + (i & 1) * 5); bg.push({ g: HOUSE[(i + 9) % 3], x: p.x, z: p.z, a: p.a }); }
  for (let i = 0; i < 22; i++) { const s = i & 1 ? 1 : -1; bg.push(put(bush(GREEN[i % 3]), s * (across + 190 + hash(i) * 150), 120 - hash(i * 3.1) * (deep * 2 + 160), i, .9 + hash(i + 4) * .7)); }
  group.add(flatMesh(flat), solid(bake(frame), PAINT, .6), solid(weld(props), PAINT, .7), still(solid(weld(bg), PAINT, .9))); return { group };
}
// A slim floodlight outside each corner of the cage.
export function stanchion(sx, sz) {
  const g = new THREE.Group(), h = 158, lampMat = new THREE.MeshBasicMaterial({ color: '#c8ccd0' });
  g.add(still(solid(bake([{ geo: drum(2.6, h, 8, 1.7), color: '#59646a', at: [0, h / 2, 0] }, { geo: box(11, 5, 11), color: '#8b8d8c', at: [0, 2.5, 0] }, { geo: box(34, 2.6, 2.6), color: '#59646a', at: [0, h, 0] }, ...[-11, 11].map(x => ({ geo: box(16, 11, 4), color: '#23272d', at: [x, h + 3, 3], rot: [.5, 0, 0] }))]), PAINT, .8)), new THREE.Mesh(bake([-11, 11].map(x => ({ geo: box(13, 8, 1.4), at: [x, h + 1.8, 5.2], rot: [.5, 0, 0] }))), lampMat));
  g.position.set(sx * (AX + DEEP + 36), 0, sz * (AY + 34)); g.rotation.y = Math.atan2(-sx * AX, -sz * AY); g.userData.lampMat = lampMat; return g;
}

// --- Winter Pitch: the park under snow. ---
const UP = new THREE.Vector3(0, 1, 0), limb = (a, b, r, color = '#54463c') => { const p = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(p), l = d.length(), e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d.clone().normalize())); return { geo: drum(r, l, 5, r * .55), color, at: p.addScaledVector(d, .5).toArray(), rot: [e.x, e.y, e.z] }; };
const bareTree = (h, seed) => { const parts = [limb([0, 0, 0], [0, h * .62, 0], h * .05)]; for (let i = 0; i < 7; i++) { const a = i * 2.4 + seed, y = h * (.3 + i * .05), l = h * (.36 - i * .025), tip = [Math.cos(a) * l, y + h * .27, Math.sin(a) * l], half = [tip[0] * .55, y + h * .15, tip[2] * .55]; parts.push(limb([0, y, 0], tip, h * .024), limb(half, [half[0] + Math.cos(a + 1) * h * .12, half[1] + h * .17, half[2] + Math.sin(a + 1) * h * .12], h * .015)); if (i % 2) parts.push({ geo: lump(h * .05), color: SNOW, at: [half[0], half[1] + h * .015, half[2]], scale: [1.5, .55, 1.5] }); } return [...parts, { geo: lump(h * .09), color: SNOW, at: [0, 1, 0], scale: [1.5, .5, 1.5] }]; };
const pine = (c, h) => [{ geo: drum(h * .05, h * .2, 6), color: '#5a4331', at: [0, h * .1, 0] }, ...[[.3, .24], [.24, .48], [.17, .7]].flatMap(([r, y]) => [{ geo: drum(h * r, h * .36, 8, h * .02), color: c, at: [0, h * (y + .1), 0] }, { geo: drum(h * r * .66, h * .24, 8, h * .015), color: SNOW, at: [0, h * (y + .175), 0] }])];
const WINTER = { ...SUMMER, shade: '#9dadb9', path: ['#96989a', '#a9aaa8'], yard: '#8f9599', mud: ['#a3a39f', '#8c877e'], greens: ['#3f5a45', '#4a6650', '#3a5341'],
  trees: [bareTree(96, 0), pine('#3c5e4a', 104), bareTree(84, 1.7), pine('#466a52', 88)], hut: [...hut, { geo: prism(124, 15.5, 54), color: SNOW, at: [0, 36.5, 0] }],
  hedge: c => [...hedge(c), { geo: box(47, 4, 16), color: SNOW, at: [0, 20, 0] }, { geo: box(21, 4, 13), color: SNOW, at: [-9, 23.6, 0] }], bush: c => [...bush(c), { geo: lump(8), color: SNOW, at: [0, 9, 0], scale: [1.15, .6, 1] }, { geo: lump(5), color: SNOW, at: [9, 7.4, 3], scale: [1, .5, 1] }],
  motor: c => [...motor(c), { geo: box(20, 2.6, 16.8), color: SNOW, at: [-2, 20.4, 0] }, { geo: box(9, 1.6, 16), color: SNOW, at: [14.5, 11.6, 0] }], bench: [...bench, { geo: box(29, 1.6, 6), color: SNOW, at: [0, 8.8, .4] }] };
const snowman = [{ geo: lump(11), color: '#eef3f4', at: [0, 9, 0] }, { geo: lump(8), color: '#eef3f4', at: [0, 23, 0] }, { geo: lump(5.6), color: '#eef3f4', at: [0, 34, 0] }, { geo: drum(6.6, 2.6, 10), color: '#b8443a', at: [0, 29.4, 0] }, { geo: box(3, 10, 2), color: '#b8443a', at: [3, 24, 7] }, { geo: drum(1.3, 7, 6, .2), color: '#e0762a', at: [0, 34, 8], rot: [Math.PI / 2, 0, 0] }, ...[-2, 2].map(x => ({ geo: box(1.3, 1.3, 1.3), color: '#1a1c21', at: [x, 36, 5.2] })), { geo: drum(6, 1.2, 10), color: '#23272d', at: [0, 38.4, 0] }, { geo: drum(3.9, 6, 10), color: '#23272d', at: [0, 42, 0] }, limb([7, 25, 0], [19, 33, 2], 1), limb([-7, 25, 0], [-19, 31, 2], 1)];
const shovel = [{ geo: drum(.9, 26, 6), color: '#9a774e', at: [0, 18, 0], rot: [-.3, 0, 0] }, { geo: box(10, 11, 1.4), color: '#b8443a', at: [0, 4, 3.6], rot: [-.3, 0, 0] }];
const FLAKES = 340, DRIFT = { x: 560, y: 250, z: 380 };
export function winterScenery(rot) {
  const park = parkScenery(rot, WINTER), { group } = park, { across, put } = placer(rot), heap = [bake([{ geo: lump(9), color: '#d3dde2', at: [0, 0, 0], scale: [1.35, .8, 1] }]), bake([{ geo: lump(9), color: '#e2e9ec', at: [0, 0, 0], scale: [1.2, .95, .95] }])], bank = []; let n = 0;
  // Snow shovelled off the pitch, heaped against the outside of the boards. Lower on the camera's side.
  const pile = (x, z, a) => { const i = n++, low = rot ? x < -AX : z > AY - 20, s = (low ? .58 : .85) + hash(i * 1.7) * (low ? .12 : .4); bank.push({ g: heap[i % 2], x: x + (hash(i * 2.3) - .5) * 3, z: z + (hash(i * 4.1) - .5) * 3, a: a + (hash(i) - .5) * .5, s }); };
  const O = 14, STEP = 13; for (const s of [-1, 1]) {
    for (let x = -(AX - ROUND); x <= AX - ROUND; x += STEP) pile(x, s * (AY + O), 0); for (let z = -GOAL_W; z <= GOAL_W; z += STEP) pile(s * (AX + DEEP + O - 2), z, Math.PI / 2);
    for (const k of [-1, 1]) { for (let i = 1; i < 8; i++) { const t = i / 8 * TAU / 4; pile(s * (AX - ROUND + Math.cos(t) * (ROUND + O)), k * (AY - ROUND + Math.sin(t) * (ROUND + O)), t); } for (let z = GOAL_W + 22; z < AY - ROUND + 6; z += STEP) pile(s * (AX + O), k * z, Math.PI / 2); for (let x = AX + 26; x < AX + DEEP + 8; x += STEP) pile(s * x, k * (GOAL_W + O), 0); }
  }
  group.add(solid(weld(bank), PAINT, .7), solid(weld([put(snowman, -across * .8, 70, .2), put(shovel, across * .42, 25), put(shovel, -across * .3, 24, .4)]), PAINT, .8));
  // Slow, drifting flakes. No clock means reduced motion, so no snow in the air.
  const snow = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1.5), new THREE.MeshBasicMaterial({ color: '#f6fafb' }), FLAKES), A = snow.instanceMatrix.array, F = Array.from({ length: FLAKES }, (_, i) => ({ x: hash(i * 1.3), y: hash(i * 2.9 + 4), z: hash(i * 5.3 + 7), v: 20 + hash(i * 7.7) * 16, w: .5 + hash(i * 3.1) * .7 })), M = new THREE.Matrix4(); snow.frustumCulled = false; snow.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  F.forEach((f, i) => snow.setMatrixAt(i, M.makeScale(.65 + f.w * .5, .65 + f.w * .5, .65 + f.w * .5))); group.add(snow);
  const update = (dt, clock) => {
    park.update(dt, clock); snow.visible = clock > 0; if (!clock) return;
    F.forEach((f, i) => { const j = i * 16 + 12, x = f.x + clock * .012, sway = Math.sin(clock * f.w + i) * 9; A[j] = (x % 1 - .5) * 2 * DRIFT.x + sway; A[j + 1] = DRIFT.y - (f.y * DRIFT.y + clock * f.v) % DRIFT.y; A[j + 2] = (f.z - .5) * 2 * DRIFT.z + sway * .5; }); snow.instanceMatrix.needsUpdate = true;
  };
  update(0, 0); return { group, update };
}
