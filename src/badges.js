// Crisp pixel-art league crest (48x54) and 7 club shields (32x36 + 16x18 mini).
// Always render at integer CSS multiples (32x36, 64x72, 16x18, 48x54, 96x108) for sharp pixels.

function renderGrid(rows, map, w, h, cls) {
  const byColor = new Map();
  for (let y = 0; y < rows.length; y++) {
    const r = rows[y];
    let x = 0;
    while (x < r.length) {
      const ch = r[x];
      if (ch === '.' || ch === ' ') { x++; continue; }
      let x2 = x + 1;
      while (x2 < r.length && r[x2] === ch) x2++;
      const col = map[ch];
      if (col) {
        if (!byColor.has(col)) byColor.set(col, []);
        byColor.get(col).push(`M${x} ${y}h${x2 - x}v1h${x - x2}z`);
      }
      x = x2;
    }
  }
  const paths = [...byColor.entries()].map(([col, d]) => `<path fill="${col}" d="${d.join('')}"/>`).join('');
  return `<svg class="${cls}" viewBox="0 0 ${w} ${h}" shape-rendering="crispEdges" aria-hidden="true">${paths}</svg>`;
}

// 32x36 heater shield mask: '.' outside, 'K' ink border, 'G' gold rim, ' ' inner field
const SHIELD32 = [
  '....KKKKKKKKKKKKKKKKKKKKKKKK....',
  '..KKGGGGGGGGGGGGGGGGGGGGGGGGKK..',
  '.KGGKKKKKKKKKKKKKKKKKKKKKKKKGGK.',
  '.KGK                        KGK.',
  '.KGK                        KGK.',
  '.KGK                        KGK.',
  '.KGK                        KGK.',
  '.KGK                        KGK.',
  '.KGK                        KGK.',
  '.KGK                        KGK.',
  '.KGK                        KGK.',
  '.KGK                        KGK.',
  '.KGK                        KGK.',
  '.KGK                        KGK.',
  '.KGK                        KGK.',
  '.KGK                        KGK.',
  '.KGK                        KGK.',
  '.KGK                        KGK.',
  '.KGK                        KGK.',
  '..KGK                      KGK..',
  '..KGK                      KGK..',
  '..KKGK                    KGKK..',
  '...KGK                    KGK...',
  '...KKGK                  KGKK...',
  '....KGK                  KGK....',
  '....KKGK                KGKK....',
  '.....KGKK              KKGK.....',
  '......KGKK            KKGK......',
  '.......KGKK          KKGK.......',
  '........KGKK        KKGK........',
  '.........KGKK      KKGK.........',
  '..........KGKK    KKGK..........',
  '...........KGGK  KGGK...........',
  '............KKGKKGKK............',
  '..............KGGK..............',
  '...............KK...............',
];

// 16x18 compact shield mask for the scoreboard
const SHIELD16 = [
  '..KKKKKKKKKKKK..',
  '.KGGGGGGGGGGGGK.',
  '.KG          GK.',
  '.KG          GK.',
  '.KG          GK.',
  '.KG          GK.',
  '.KG          GK.',
  '.KG          GK.',
  '.KG          GK.',
  '.KG          GK.',
  '..KG        GK..',
  '..KG        GK..',
  '...KG      GK...',
  '....KG    GK....',
  '.....KG  GK.....',
  '......KGGK......',
  '.......KK.......',
  '................',
];

// Draw club heraldry cleanly inside the shield mask.
// Palette keys: K ink, G gold, C primary club colour, D dark club accent, W cream, S highlight
function paintShield(mask, drawFn) {
  const h = mask.length, w = mask[0].length;
  return mask.map((row, y) => {
    let out = '';
    for (let x = 0; x < w; x++) {
      const m = row[x];
      if (m !== ' ') { out += m; continue; }
      out += drawFn(x, y, w, h) || 'C';
    }
    return out;
  });
}

// Club-specific pixel heraldry (reads clearly at both 32x36 and 16x18!)
const PATTERNS = {
  // Ashby Vale: crisp sky/navy diagonal sash + star + pond waves at base
  beetle(x, y, w, h) {
    const u = x / w, v = y / h;
    if (v > .66) {
      const wave = ((Math.floor(x / (w > 20 ? 3 : 2)) + Math.floor(y / 2)) & 1);
      return v > .72 ? (wave ? 'D' : 'C') : 'W';
    }
    const diag = (u - v * .85);
    if (Math.abs(diag - .04) < .13) return 'W';
    if (Math.abs(diag - .04) < .19) return 'D';
    // Gold star top-right
    if (w > 20 && ((x === 22 && y >= 7 && y <= 11) || (y === 9 && x >= 20 && x <= 24))) return 'G';
    return diag < 0 ? 'D' : 'C';
  },
  // Ringway Town: classic bold vertical stripes + dark crossbar + gold wheel ring
  hatch(x, y, w, h) {
    const cx = w / 2, cy = h * .46;
    const dist = Math.hypot(x - cx + .5, y - cy);
    if (w > 20) {
      if (y >= 12 && y <= 20) {
        if (y === 12 || y === 20) return 'G';
        if (dist >= 2.2 && dist <= 4.1) return 'G';
        if (dist < 1.3) return 'W';
        return 'K';
      }
      return (Math.floor((x - 4) / 4) & 1) ? 'W' : 'C';
    }
    if (y >= 6 && y <= 9) return (Math.abs(x - 7.5) < 2 && (y === 7 || y === 8)) ? 'G' : 'K';
    return (Math.floor(x / 2) & 1) ? 'W' : 'C';
  },
  // Millbrook Athletic: halved shield + crisp dark chevron + gold crown pip
  saloon(x, y, w, h) {
    const cx = w / 2 - .5, dx = Math.abs(x - cx);
    if (w > 20) {
      const chevY = 12 + dx * .75;
      if (y >= chevY && y <= chevY + 4.2) return 'D';
      if (y >= chevY - 1.2 && y < chevY) return 'G';
      if (dx < 2.2 && y >= 6 && y <= 9) return 'G';
      if (y > 22 && dx < 1.5) return 'D';
      return x < w / 2 ? 'C' : 'W';
    }
    const chevY = 5.5 + dx * .75;
    if (y >= chevY && y <= chevY + 2.3) return 'D';
    return x < w / 2 ? 'C' : 'W';
  },
  // Dock Street: bold amber hoops + central dark anchor silhouette
  van(x, y, w, h) {
    const cx = w / 2 - .5, dx = Math.abs(x - cx);
    if (w > 20) {
      // Anchor stem, ring, crossbar, and curved flukes
      if (dx <= 1 && y >= 8 && y <= 24) return 'K';
      if (dx <= 3.5 && y >= 11 && y <= 12.5) return 'K';
      if (y >= 6 && y <= 8 && dx >= 1 && dx <= 2.2) return 'W';
      if (y >= 20 && y <= 25 && dx >= 3.5 && dx <= 6.5 && Math.abs(y - (25 - (dx - 3) * 1.1)) < 1.8) return 'K';
      if (y >= 24 && y <= 26 && dx <= 4) return 'K';
      return (Math.floor((y - 3) / 5) & 1) ? 'D' : 'C';
    }
    if (dx <= .6 && y >= 4 && y <= 12) return 'K';
    if (y === 6 && dx <= 2.5) return 'K';
    return (Math.floor((y - 2) / 3) & 1) ? 'D' : 'C';
  },
  // Fenside United: diagonal split + bold cream double chevron
  pickup(x, y, w, h) {
    const cx = w / 2 - .5, dx = Math.abs(x - cx);
    if (w > 20) {
      const v1 = 19 - dx * .72, v2 = 25 - dx * .72;
      if ((y >= v1 && y <= v1 + 2.8) || (y >= v2 && y <= v2 + 2.5)) return 'W';
      if (dx < 2.2 && y >= 6 && y <= 10 && dx + Math.abs(y - 8) <= 2.6) return 'G';
      return y < 14 ? 'C' : 'D';
    }
    const v1 = 9.5 - dx * .7;
    if (y >= v1 && y <= v1 + 2) return 'W';
    return y < 8 ? 'C' : 'D';
  },
  // Moorside Albion: vertical split + bold cream twin peaks + gold sun
  fourby(x, y, w, h) {
    if (w > 20) {
      // Gold sun top-center
      if (Math.hypot(x - 15.5, y - 8.5) <= 2.6) return 'G';
      // Twin moorland peaks
      const p1 = 23 - Math.abs(x - 11) * 1.1, p2 = 21 - Math.abs(x - 20) * 1.05;
      const ridge = Math.min(p1, p2);
      if (y >= ridge && y <= ridge + 2.5) return 'W';
      if (y > ridge + 2.5) return 'D';
      return x < 16 ? 'C' : 'D';
    }
    const ridge = Math.min(11 - Math.abs(x - 5.5), 10 - Math.abs(x - 10.5));
    if (y >= ridge && y <= ridge + 1.6) return 'W';
    if (y > ridge + 1.6) return 'D';
    return x < 8 ? 'C' : 'D';
  },
  // Eastgate Rovers: bold cream gate-arch & cross on rose/plum quarters
  estate(x, y, w, h) {
    const cx = w / 2 - .5, dx = Math.abs(x - cx);
    if (w > 20) {
      // Archway pillars & battlement header
      if (y >= 10 && y <= 24 && dx >= 3.5 && dx <= 6) return 'W';
      if (y >= 9 && y <= 12 && dx <= 6) return 'W';
      if (y >= 7 && y <= 8 && (dx <= 1.2 || (dx >= 4 && dx <= 6))) return 'G';
      if (y >= 13 && y <= 24 && dx < 3.5) return 'K';
      return ((x < 16) ^ (y < 16)) ? 'D' : 'C';
    }
    if (y >= 5 && y <= 12 && dx >= 1.5 && dx <= 3) return 'W';
    if (y >= 4 && y <= 6 && dx <= 3) return 'W';
    if (y >= 7 && y <= 12 && dx < 1.5) return 'K';
    return ((x < 8) ^ (y < 8)) ? 'D' : 'C';
  },
};

const badgeCache = {};
export function clubBadge(kind, c, d, mini = false) {
  const key = `${kind}|${c}|${d}|${mini ? 1 : 0}`;
  if (badgeCache[key]) return badgeCache[key];
  const mask = mini ? SHIELD16 : SHIELD32;
  const rows = paintShield(mask, PATTERNS[kind] || PATTERNS.beetle);
  const map = { K: '#14181c', G: '#d8ad4c', C: c, D: d, W: '#f0ead8' };
  const svg = renderGrid(rows, map, mask[0].length, mask.length, mini ? 'badge mini' : 'badge');
  return badgeCache[key] = svg;
}

// 48x54 pixel-art league crest: dark shield, brass border, chequered racing band, crisp car silhouette, classic ball.
const CREST_ROWS = (() => {
  const w = 48, h = 54, g = Array.from({ length: h }, () => Array(w).fill('.'));
  const set = (x, y, ch) => { if (x >= 0 && x < w && y >= 0 && y < h) g[y][x] = ch; };
  const fill = (x0, y0, x1, y1, ch) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) set(x, y, ch); };
  const halfW = y => {
    if (y < 2 || y > 51) return 0;
    if (y <= 26) return 21;
    const t = (y - 26) / 25;
    return Math.max(1, Math.round(21 * (1 - t * t * .95)));
  };
  for (let y = 2; y <= 51; y++) {
    const hw = halfW(y), x0 = 24 - hw, x1 = 23 + hw;
    for (let x = x0; x <= x1; x++) {
      const edge = (x - x0 < 2) || (x1 - x < 2) || y <= 3 || y >= 50;
      const rim = (x - x0 < 4) || (x1 - x < 4) || y <= 5 || y >= 48;
      const inEdge = (x - x0 < 5) || (x1 - x < 5) || y === 6;
      if (edge) g[y][x] = 'K';
      else if (rim) g[y][x] = 'G';
      else if (inEdge) g[y][x] = 'K';
      else g[y][x] = ((x >= 13 && x <= 18) || (x >= 29 && x <= 34)) ? 'F' : 'E';
    }
  }
  // Red league header + chequered flag strip + gold rule
  for (let y = 7; y <= 11; y++) for (let x = 8; x <= 39; x++) if (g[y][x] === 'E' || g[y][x] === 'F') g[y][x] = 'R';
  for (let y = 12; y <= 15; y++) for (let x = 8; x <= 39; x++) if (g[y][x] === 'E' || g[y][x] === 'F') g[y][x] = (((x >> 2) + (y >> 1)) & 1) ? 'W' : 'K';
  for (let x = 8; x <= 39; x++) if (g[16][x] === 'E' || g[16][x] === 'F') g[16][x] = 'G';
  // Crisp stylised fastback car silhouette (facing right)
  fill(14, 21, 31, 22, 'W');
  fill(12, 23, 33, 25, 'W');
  fill(10, 26, 37, 30, 'W');
  fill(15, 22, 22, 25, 'B'); // rear glass
  fill(24, 22, 31, 25, 'B'); // windscreen
  fill(10, 27, 11, 28, 'R'); // taillight
  fill(36, 27, 37, 28, 'G'); // headlight
  // Wheels
  fill(13, 29, 18, 33, 'K'); fill(15, 30, 16, 32, 'W');
  fill(29, 29, 34, 33, 'K'); fill(31, 30, 32, 32, 'W');
  // Classic ball below car
  for (let y = 36; y <= 45; y++) for (let x = 19; x <= 28; x++) {
    const d = Math.hypot(x - 23.5, y - 40.5);
    if (d <= 4.6) g[y][x] = d > 3.7 ? 'K' : 'W';
  }
  fill(22, 39, 25, 42, 'K');
  set(20, 37, 'K'); set(27, 37, 'K'); set(20, 44, 'K'); set(27, 44, 'K');
  // Flanking gold stars
  for (const sx of [13, 34]) {
    set(sx, 39, 'G'); set(sx, 40, 'G'); set(sx, 41, 'G'); set(sx - 1, 40, 'G'); set(sx + 1, 40, 'G');
  }
  return g.map(r => r.join(''));
})();

export const CREST = renderGrid(
  CREST_ROWS,
  { K: '#14181c', G: '#d8ad4c', E: '#1b3324', F: '#244631', R: '#a53030', W: '#f0ead8', B: '#345472' },
  48, 54, 'crest'
);
