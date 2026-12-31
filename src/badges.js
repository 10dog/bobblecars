// Crisp vector league crest (48x54) and 12 distinct club shields (48x54).
// Bold silhouettes and clean geometry so every badge stays sharp at 16px, 32px, and 64px.

const INK = '#14181c';
const GOLD = '#d8ad4c';
const CREAM = '#f2ecdc';

// Distinct outer silhouettes on a 48x54 viewBox (2px ink outline, gold inner trim).
const SHAPES = {
  shield:  'M5 5 Q15 7 24 3 Q33 7 43 5 L43 27 C43 40 32 48 24 51 C16 48 5 40 5 27 Z',
  heater:  'M6 5 H42 V26 C42 39 33 47 24 51 C15 47 6 39 6 26 Z',
  round:   'M24 5 A22 22 0 1 1 23.99 5 Z',
  hex:     'M24 3 L43 14 V40 L24 51 L5 40 V14 Z',
  tyre:    'M24 5 A22 22 0 1 1 23.99 5 Z',
  penn:    'M6 4 H42 V27 L24 51 L6 27 Z',
  arch:    'M6 48 V25 A18 18 0 0 1 42 25 V48 Q24 53 6 48 Z',
  diamond: 'M24 3 L45 27 L24 51 L3 27 Z',
  slim:    'M10 5 Q24 2 38 5 V31 Q37 45 24 51 Q11 45 10 31 Z',
};

const CLUB_SHAPE = {
  van: 'shield',
  bus: 'round',
  cab: 'heater',
  fourby: 'hex',
  mini: 'round',
  tractor: 'tyre',
  rally: 'penn',
  muscle: 'heater',
  camper: 'arch',
  pickup: 'diamond',
  icecream: 'arch',
  tow: 'hex',
  fiesta: 'penn',
  abarth: 'shield',
  tr6: 'round',
  caterham: 'slim',
  gt: 'slim',
  limo: 'shield',
};

// Tyre lugs around the Tractor Boys roundel
const TYRE_LUGS = Array.from({ length: 12 }, (_, i) => {
  const a = (i * 30) * Math.PI / 180;
  const cx = 24 + Math.cos(a) * 22.2;
  const cy = 27 + Math.sin(a) * 22.2;
  return `<rect x="${(cx - 2.6).toFixed(1)}" y="${(cy - 2.6).toFixed(1)}" width="5.2" height="5.2" rx="1" transform="rotate(${i * 30} ${cx.toFixed(1)} ${cy.toFixed(1)})" fill="${INK}"/>`;
}).join('');

function starPath(cx, cy, r) {
  const pts = [];
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5 - Math.PI / 2;
    const rad = i % 2 ? r * 0.44 : r;
    pts.push(`${(cx + Math.cos(a) * rad).toFixed(1)},${(cy + Math.sin(a) * rad).toFixed(1)}`);
  }
  return `<polygon points="${pts.join(' ')}" fill="${GOLD}" stroke="${INK}" stroke-width="1.2" stroke-linejoin="round"/>`;
}

// Club-specific bold heraldry (drawn inside the clipped silhouette).
function clubArt(kind, c, d, mini) {
  switch (kind) {
    case 'van':
      return `
        <rect x="0" y="0" width="48" height="54" fill="${c}"/>
        <rect x="19" y="0" width="10" height="54" fill="${d}"/>
        <rect x="0" y="21" width="48" height="10" fill="${CREAM}"/>
        <rect x="0" y="20" width="48" height="2" fill="${INK}"/>
        <rect x="0" y="30" width="48" height="2" fill="${INK}"/>
        ${mini ? '' : `<rect x="14" y="12" width="20" height="3.2" rx="1" fill="${CREAM}" stroke="${INK}" stroke-width="1.2"/>
        <rect x="17" y="10" width="2.4" height="7" fill="${INK}"/>
        <rect x="28.6" y="10" width="2.4" height="7" fill="${INK}"/>`}`;
    case 'bus':
      return `
        <rect x="0" y="0" width="48" height="54" fill="${CREAM}"/>
        <circle cx="24" cy="27" r="15.5" fill="none" stroke="${c}" stroke-width="6.5"/>
        <rect x="4" y="22.5" width="40" height="9" rx="1.5" fill="${d}" stroke="${INK}" stroke-width="1.4"/>
        ${mini ? '' : `<rect x="11" y="25.6" width="26" height="2.8" rx="1" fill="${CREAM}"/>`}`;
    case 'cab':
      return `
        <rect x="0" y="0" width="24" height="54" fill="${c}"/>
        <rect x="24" y="0" width="24" height="54" fill="${d}"/>
        <rect x="0" y="20" width="48" height="12" fill="${GOLD}"/>
        <path d="M4 20h6v6H4zm12 0h6v6h-6zm12 0h6v6h-6zm12 0h6v6h-6zM10 26h6v6h-6zm12 0h6v6h-6zm12 0h6v6h-6z" fill="${INK}"/>
        <rect x="0" y="19" width="48" height="2" fill="${CREAM}"/>
        <rect x="0" y="31" width="48" height="2" fill="${CREAM}"/>
        ${mini ? '' : `<rect x="16" y="10" width="16" height="5.5" rx="2" fill="${GOLD}" stroke="${INK}" stroke-width="1.6"/>`}`;
    case 'fourby':
      return `
        <rect x="0" y="0" width="48" height="54" fill="${c}"/>
        <circle cx="24" cy="14.5" r="5" fill="${GOLD}"/>
        <polygon points="2,42 16,20 26,34 35,17 48,42 48,54 2,54" fill="${d}"/>
        <polygon points="16,20 11.5,27 16,25 20.5,27" fill="${CREAM}"/>
        <polygon points="35,17 30,25 35,23 40,25" fill="${CREAM}"/>
        <rect x="0" y="38" width="48" height="16" fill="#23442e"/>`;
    case 'mini':
      return `
        <rect x="0" y="0" width="48" height="54" fill="${c}"/>
        <rect x="19" y="0" width="10" height="54" fill="${CREAM}"/>
        <rect x="0" y="22" width="48" height="10" fill="${CREAM}"/>
        <rect x="21.5" y="0" width="5" height="54" fill="#b83730"/>
        <rect x="0" y="24.5" width="48" height="5" fill="#b83730"/>
        <circle cx="24" cy="27" r="${mini ? 6.5 : 7.5}" fill="${d}" stroke="${GOLD}" stroke-width="2"/>
        ${mini ? '' : `<circle cx="24" cy="27" r="3" fill="${CREAM}"/>`}`;
    case 'tractor':
      return `
        <rect x="0" y="0" width="48" height="54" fill="${c}"/>
        <circle cx="24" cy="27" r="14" fill="${INK}"/>
        <circle cx="24" cy="27" r="8.5" fill="${d}" stroke="${GOLD}" stroke-width="2"/>
        <circle cx="24" cy="27" r="3.4" fill="${INK}"/>
        ${mini ? '' : `<path d="M24 11V16M24 38V43M8 27H13M35 27H40" stroke="${c}" stroke-width="2.4" stroke-linecap="round"/>`}`;
    case 'rally':
      return `
        <rect x="0" y="0" width="48" height="54" fill="${c}"/>
        <polygon points="32,0 48,0 48,16 14,54 0,54 0,38" fill="${CREAM}"/>
        <polygon points="37,0 48,0 48,10 8,54 0,54 0,43" fill="${d}"/>
        ${mini ? '' : starPath(15, 15, 5.8)}`;
    case 'muscle':
      return `
        <rect x="0" y="0" width="48" height="54" fill="${c}"/>
        <rect x="0" y="0" width="48" height="54" fill="${d}" opacity=".35"/>
        <rect x="14.5" y="0" width="7" height="54" fill="${CREAM}"/>
        <rect x="26.5" y="0" width="7" height="54" fill="${CREAM}"/>
        ${mini ? '' : starPath(24, 21, 6.2)}`;
    case 'camper':
      return `
        <rect x="0" y="0" width="48" height="54" fill="${CREAM}"/>
        <polygon points="0,24 24,35 48,24 48,54 0,54" fill="${c}"/>
        <polyline points="0,24 24,35 48,24" fill="none" stroke="${d}" stroke-width="3.5"/>
        <circle cx="24" cy="17" r="5" fill="${GOLD}"/>
        ${mini ? '' : `<path d="M4 42 Q14 38 24 42 T44 42" fill="none" stroke="${CREAM}" stroke-width="2.4"/>`}`;
    case 'pickup':
      return `
        <rect x="0" y="0" width="48" height="27" fill="${c}"/>
        <rect x="0" y="27" width="48" height="27" fill="${d}"/>
        <polyline points="8,31 24,20 40,31" fill="none" stroke="${CREAM}" stroke-width="4.5" stroke-linejoin="miter"/>
        ${mini ? '' : `<polyline points="11,39 24,30 37,39" fill="none" stroke="${GOLD}" stroke-width="3.4"/>`}`;
    case 'icecream':
      return `
        <rect x="0" y="0" width="48" height="54" fill="${CREAM}"/>
        <rect x="0" y="0" width="16" height="54" fill="${c}"/>
        <rect x="32" y="0" width="16" height="54" fill="${d}"/>
        <polygon points="17,27 31,27 24,45" fill="#d9a45b" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/>
        <circle cx="24" cy="22" r="7.5" fill="${CREAM}" stroke="${INK}" stroke-width="1.6"/>
        ${mini ? '' : `<circle cx="24" cy="15.5" r="4.5" fill="${CREAM}" stroke="${INK}" stroke-width="1.4"/>`}`;
    case 'tow':
      return `
        <rect x="0" y="0" width="48" height="54" fill="${c}"/>
        <polygon points="0,34 48,14 48,25 0,45" fill="${d}"/>
        <polygon points="0,48 48,28 48,39 0,54" fill="${d}"/>
        ${mini ? '' : `<path d="M24 12 V26 M24 26 A5 5 0 1 1 19 31" fill="none" stroke="${INK}" stroke-width="3.2" stroke-linecap="round"/>`}`;
    case 'fiesta':
      return `
        <rect x="0" y="0" width="48" height="54" fill="${c}"/>
        <polygon points="0,0 48,0 48,22 0,34" fill="${d}"/>
        <polygon points="0,34 48,22 48,28 0,40" fill="${CREAM}"/>
        ${mini ? '' : `<polygon points="12,18 36,12 32,20 16,24" fill="${c}" stroke="${INK}" stroke-width="1.4"/>`}`;
    case 'abarth':
      return `
        <rect x="0" y="0" width="48" height="54" fill="${c}"/>
        <polygon points="0,0 48,0 48,28 0,28" fill="${d}"/>
        <rect x="0" y="26" width="48" height="4" fill="${GOLD}"/>
        ${mini ? '' : `<path d="M24 15 V38 M17 22 Q24 19 31 22 M16 30 Q24 27 32 30" fill="none" stroke="${INK}" stroke-width="2.6" stroke-linecap="round"/>`}`;
    case 'tr6':
      return `
        <rect x="0" y="0" width="48" height="54" fill="${c}"/>
        <circle cx="24" cy="27" r="15" fill="none" stroke="${d}" stroke-width="4.5"/>
        <rect x="8" y="24" width="32" height="6" fill="${CREAM}" stroke="${INK}" stroke-width="1.4"/>
        ${mini ? '' : `<circle cx="24" cy="27" r="4.5" fill="${d}" stroke="${INK}" stroke-width="1.4"/>`}`;
    case 'caterham':
      return `
        <rect x="0" y="0" width="48" height="54" fill="${c}"/>
        <rect x="19" y="0" width="10" height="54" fill="${d}"/>
        ${mini ? '' : `<path d="M16 14 H32 L21 40" fill="none" stroke="${CREAM}" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M16 14 H32 L21 40" fill="none" stroke="${INK}" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>`}`;
    case 'gt':
      return `
        <rect x="0" y="0" width="48" height="54" fill="${c}"/>
        <rect x="0" y="0" width="18" height="13" fill="#23663a"/>
        <rect x="18" y="0" width="12" height="13" fill="${CREAM}"/>
        <rect x="30" y="0" width="18" height="13" fill="#b83730"/>
        <rect x="0" y="12.5" width="48" height="2" fill="${INK}"/>
        <rect x="20.5" y="14" width="7" height="40" fill="${d}"/>
        ${mini ? '' : starPath(24, 29, 5.8)}`;
    case 'limo':
      return `
        <rect x="0" y="0" width="48" height="54" fill="${c}"/>
        <rect x="0" y="34" width="48" height="5" fill="${d}"/>
        <polygon points="12,30 10,16 18,22 24,12 30,22 38,16 36,30" fill="${GOLD}" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/>
        ${mini ? '' : `<circle cx="24" cy="12" r="2.2" fill="#b83730"/><circle cx="10" cy="16" r="1.9" fill="${CREAM}"/><circle cx="38" cy="16" r="1.9" fill="${CREAM}"/>`}`;
    default:
      return `<rect x="0" y="0" width="48" height="54" fill="${c}"/>`;
  }
}

const artCache = {};
let uid = 0;

export function clubBadge(kind, c, d, mini = false) {
  const key = `${kind}|${c}|${d}|${mini ? 1 : 0}`;
  const art = artCache[key] ??= clubArt(kind, c, d, mini);
  const shapeKey = CLUB_SHAPE[kind] || 'shield';
  const pathD = SHAPES[shapeKey];
  const clipId = `bc_${++uid}`;
  const isTyre = shapeKey === 'tyre';
  const rimStroke = isTyre ? INK : GOLD;
  return `<svg class="${mini ? 'badge mini' : 'badge'}" viewBox="0 0 48 54" aria-hidden="true">
    <defs><clipPath id="${clipId}"><path d="${pathD}"/></clipPath></defs>
    ${isTyre ? TYRE_LUGS : ''}
    <path d="${pathD}" fill="${INK}" stroke="${INK}" stroke-width="4.4" stroke-linejoin="round"/>
    <g clip-path="url(#${clipId})">${art}</g>
    <path d="${pathD}" fill="none" stroke="${rimStroke}" stroke-width="${mini ? 3.2 : 2.6}" stroke-linejoin="round"/>
    <path d="${pathD}" fill="none" stroke="${INK}" stroke-width="1.4" stroke-linejoin="round"/>
  </svg>`;
}

// Crisp vector League Crest for the Title screen (48x54).
export const CREST = `<svg class="crest" viewBox="0 0 48 54" aria-hidden="true">
  <defs><clipPath id="pcf_crest_clip"><path d="M5 4 H43 V27 C43 40 33 48 24 51 C15 48 5 40 5 27 Z"/></clipPath></defs>
  <path d="M5 4 H43 V27 C43 40 33 48 24 51 C15 48 5 40 5 27 Z" fill="${INK}" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>
  <g clip-path="url(#pcf_crest_clip)">
    <rect x="4" y="4" width="40" height="48" fill="#1b3626"/>
    <rect x="13" y="16" width="6" height="36" fill="#234832"/>
    <rect x="29" y="16" width="6" height="36" fill="#234832"/>
    <rect x="4" y="4" width="40" height="7.5" fill="#b83730"/>
    <rect x="4" y="11.5" width="40" height="4.5" fill="${CREAM}"/>
    <path d="M5 11.5h4.5v2.25H5zm9 0h4.5v2.25H14zm9 0h4.5v2.25H23zm9 0h4.5v2.25H32zm9 0h4.5v2.25H41zM9.5 13.75H14V16H9.5zm9 0H23V16h-4.5zm9 0H32V16h-4.5zm9 0H41V16h-4.5z" fill="${INK}"/>
    <rect x="4" y="16" width="40" height="1.8" fill="${GOLD}"/>
    <!-- Stylised car profile -->
    <path d="M11 29 L13 24 L17 21 H30 L34 24 L37 25.5 V30 H11 Z" fill="${CREAM}" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/>
    <polygon points="16.5,24.5 18.5,22.2 23.5,22.2 23.5,24.5" fill="#345472"/>
    <polygon points="25,24.5 25,22.2 29.8,22.2 32.5,24.5" fill="#345472"/>
    <rect x="11.2" y="26.5" width="2" height="2" fill="#b83730"/>
    <rect x="34.8" y="26.5" width="2" height="2" fill="${GOLD}"/>
    <circle cx="16.5" cy="30.5" r="3.4" fill="${INK}"/><circle cx="16.5" cy="30.5" r="1.4" fill="${CREAM}"/>
    <circle cx="31.5" cy="30.5" r="3.4" fill="${INK}"/><circle cx="31.5" cy="30.5" r="1.4" fill="${CREAM}"/>
    <!-- Football -->
    <circle cx="24" cy="40.5" r="5" fill="${CREAM}" stroke="${INK}" stroke-width="1.5"/>
    <polygon points="24,38.2 26.2,39.8 25.4,42.3 22.6,42.3 21.8,39.8" fill="${INK}"/>
    <circle cx="13.5" cy="40.5" r="1.5" fill="${GOLD}"/>
    <circle cx="34.5" cy="40.5" r="1.5" fill="${GOLD}"/>
  </g>
  <path d="M5 4 H43 V27 C43 40 33 48 24 51 C15 48 5 40 5 27 Z" fill="none" stroke="${GOLD}" stroke-width="2.6" stroke-linejoin="round"/>
  <path d="M5 4 H43 V27 C43 40 33 48 24 51 C15 48 5 40 5 27 Z" fill="none" stroke="${INK}" stroke-width="1.4" stroke-linejoin="round"/>
</svg>`;
