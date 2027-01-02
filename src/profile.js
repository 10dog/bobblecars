// The player's profile: keeps lifetime stats on this device, syncs them with the server when there is one, and draws the profile screen.
import { ACHIEVEMENTS, applyEvent, cleanEvent, emptyStats, progressOf, tidyStats } from './stats.js';
import { POWERS } from './rules.js';
import { clubBadge } from './badges.js';

const KEY = 'pcf_profile_v1', MATCH_KEY = 'pcf_match_queue_v1', PROG_KEY = 'pcf_progress_pending_v1', MAX_QUEUE = 500, MAX_MATCH_QUEUE = 25;
const api = path => location.pathname.replace(/[^/]*$/, '') + path;
const $ = q => document.querySelector(q);
const esc = s => String(s).replace(/[&<>"'|]/g, c => `&#${c.charCodeAt(0)};`);

// link: 'on' talking to the server, 'off' there is no account server here, 'down' there is one but it did not answer.
let link = 'off', google = false, account = null, flushing = null, serverProgress = null, progSeq = 0;

// Always read fresh before changing anything: another tab may have saved since.
let memory = null, matchMem = null, progMem = null; // stand in when storage is blocked
function load() {
  let raw = memory;
  try { raw = JSON.parse(localStorage.getItem(KEY)) || memory; } catch {}
  return { stats: tidyStats(raw?.stats), queue: Array.isArray(raw?.queue) ? raw.queue.filter(cleanEvent) : [] };
}
function store(p) { memory = p; try { localStorage.setItem(KEY, JSON.stringify(p)); memory = null; } catch {} }
function loadMatches() {
  let raw = matchMem;
  try { raw = JSON.parse(localStorage.getItem(MATCH_KEY) || 'null') ?? matchMem; } catch {}
  return Array.isArray(raw) ? raw.filter(m => m && typeof m.id === 'string') : [];
}
function storeMatches(list) {
  const cut = list.slice(-MAX_MATCH_QUEUE);
  matchMem = cut;
  try { if (cut.length) localStorage.setItem(MATCH_KEY, JSON.stringify(cut)); else localStorage.removeItem(MATCH_KEY); matchMem = null; } catch {}
}
function loadProgress() {
  let raw = progMem;
  try { raw = JSON.parse(localStorage.getItem(PROG_KEY) || 'null') ?? progMem; } catch {}
  return raw && typeof raw === 'object' ? raw : null;
}
function storeProgress(p) {
  progMem = p;
  try { if (p) localStorage.setItem(PROG_KEY, JSON.stringify(p)); else localStorage.removeItem(PROG_KEY); progMem = null; } catch {}
}
function wipe() {
  memory = matchMem = progMem = null;
  try { localStorage.removeItem(KEY); localStorage.removeItem(MATCH_KEY); localStorage.removeItem(PROG_KEY); } catch {}
}
// The server's copy, plus whatever it has not been told yet.
function adopt(stats, queue) { store({ stats: queue.reduce((s, e) => applyEvent(s, e).stats, tidyStats(stats)), queue }); }

const post = (path, body, keepalive = true) => fetch(api(path), { method: 'POST', credentials: 'same-origin', keepalive, ...(body && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }) });

async function hello() {
  try {
    const res = await fetch(api('api/me'), { credentials: 'same-origin', cache: 'no-store' }), isJson = /json/.test(res.headers.get('Content-Type') || '');
    const me = isJson ? await res.json() : {};
    if (!res.ok) { link = res.status >= 500 && me.error !== 'accounts are off' ? 'down' : 'off'; return false; }
    if (!me.account || !me.stats) { link = 'off'; return false; }
    link = 'on'; account = me.account; google = !!me.google;
    serverProgress = {
      career: me.career || null,
      season: me.season || null,
      cosmetics: me.cosmetics || {},
      signedIn: !me.account.guest,
    };
    adopt(me.stats, load().queue);
    return true;
  } catch { link = 'down'; return false; }
}

// Sends what is waiting, oldest first, one at a time. Whatever fails stays queued for next time.
const flush = () => flushing ??= (async () => {
  let renewed = false;
  await null; // so an empty queue cannot finish before flushing is set
  try {
    for (let e; link === 'on' && (e = load().queue[0]);) {
      const res = await post('api/stats', e, true);
      if (res.status === 401 && !renewed) { renewed = true; if (await hello()) continue; return false; }
      const refused = [400, 413, 415].includes(res.status); // it will never be accepted, so let it go
      if (!res.ok && !refused) return false;
      const saved = res.ok && await res.json(), now = load(), rest = now.queue.filter(q => q.id !== e.id);
      if (saved) adopt(saved.stats, rest); else store({ ...now, queue: rest });
    }
    for (let m; link === 'on' && (m = loadMatches()[0]);) {
      const res = await post('api/match', m, false);
      if (res.status === 401 && !renewed) { renewed = true; if (await hello()) continue; return false; }
      const refused = [400, 413, 415].includes(res.status);
      if (!res.ok && !refused) return false;
      storeMatches(loadMatches().filter(q => q.id !== m.id));
    }
    while (link === 'on') {
      const snap = loadProgress();
      if (!snap) break;
      const seq = progSeq;
      const res = await post('api/progress', snap, false);
      if (res.status === 401 && !renewed) { renewed = true; if (await hello()) continue; return false; }
      const refused = [400, 413, 415].includes(res.status);
      if (!res.ok && !refused) return false;
      if (progSeq === seq) { storeProgress(null); break; }
    }
    return link === 'on';
  } catch { link = 'down'; return false; } finally { flushing = null; }
})();

const hasPending = () => load().queue.length > 0 || loadMatches().length > 0 || !!loadProgress();
const kick = () => { if (link === 'on') flush(); else if (link === 'down') initProfile(); };
if (typeof addEventListener === 'function') {
  addEventListener('online', () => { if (hasPending()) kick(); });
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && hasPending()) kick();
  });
}

export async function initProfile() {
  const hadPending = !!loadProgress();
  try { if (await hello()) await flush(); } catch {}
  return serverProgress ? { ...serverProgress, hadPending } : null;
}
export function getServerProgress() { return serverProgress; }
export function isAdminAccount() { return !!account?.admin; }
export function syncProgress(body) {
  progSeq++;
  storeProgress(body);
  kick();
}
export function recordMatch(match) {
  if (!match || typeof match.id !== 'string') return;
  const list = loadMatches().filter(m => m.id !== match.id);
  list.push(match);
  storeMatches(list);
  kick();
}

// Counts it here at once and returns any achievements it earned; the server hears about it in the background.
export function recordEvent(event) {
  try {
    const e = cleanEvent(event), p = load(); if (!e) return [];
    const { stats, unlocked, applied } = applyEvent(p.stats, e); if (!applied) return [];
    store({ stats, queue: [...p.queue, e].slice(-MAX_QUEUE) });
    if (link === 'on') flush(); else if (link === 'down') initProfile();
    return ACHIEVEMENTS.filter(a => unlocked.includes(a.id)).map(({ id, name, text }) => ({ id, name, text }));
  } catch { return []; }
}

export function takeSigninResult() {
  const url = new URL(location.href), result = url.searchParams.get('signin'); if (result === null) return null;
  url.searchParams.delete('signin'); history.replaceState(null, '', url.pathname + url.search + url.hash);
  return { ok: 'Signed in. Your stats are saved to your account.', failed: 'Google sign-in did not go through. Nothing has changed.', unavailable: 'Google sign-in is not available right now.' }[result] || null;
}

// --- The profile screen ---
const GOOGLE_G = '<svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.7 1.2 9.2 3.6l6.9-6.9C35.9 2.4 30.5 0 24 0 14.6 0 6.5 5.4 2.6 13.2l8 6.2C12.4 13.7 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M47 24.6c0-1.6-.2-3.1-.4-4.6H24v9h12.9c-.6 3-2.3 5.5-4.8 7.2l7.7 6C44.4 38 47 31.8 47 24.6z"/><path fill="#FBBC05" d="M10.5 28.6c-.5-1.5-.8-3-.8-4.6s.3-3.1.8-4.6l-8-6.2A24 24 0 0 0 0 24c0 3.9.9 7.5 2.6 10.8z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.7-6c-2.2 1.4-4.9 2.3-8.2 2.3-6.3 0-11.6-4.2-13.5-9.9l-8 6.2C6.5 42.6 14.6 48 24 48z"/></svg>';

export function titleAccountHtml() {
  if (link !== 'on' || !account) return '';
  if (account.guest) return google ? `<button id="tgoogle" class="gbtn">${GOOGLE_G}Sign in with Google</button>` : '';
  return `<button id="tprofile" class="tacc-user" title="Signed in with Google">${GOOGLE_G}<span>${esc(account.name || 'Player')}</span></button>`;
}

export async function startGoogleSignIn() {
  await flush();
  location.assign(api('auth/google'));
}

function accountBar() {
  const waiting = load().queue.length, late = waiting ? ` ${waiting} result${waiting > 1 ? 's' : ''} waiting to send.` : '';
  if (link === 'off') return '<span><b>Saved on this device</b><small>Clearing your browser data clears these too.</small></span>';
  if (link === 'down') return `<span><b>Saved on this device</b><small>Can’t reach the server just now.${late}</small></span>`;
  const forget = '<button id="pforget">Delete my data</button>';
  return account.guest
    ? `<span><b>Playing as a guest</b><small>${google ? 'Sign in to keep your stats on any device.' : 'Your stats are saved for this browser.'}</small></span><div>${forget}${google ? `<button id="pgoogle" class="gbtn">${GOOGLE_G}Sign in with Google</button>` : ''}</div>`
    : `<span><b>${esc(account.name || 'Player')}</b><small>Signed in with Google.</small></span><div>${forget}<button id="pout">Sign out</button></div>`;
}

export async function profileModal({ menu, back, click = () => {}, icon, hasSeason = false, onClear = () => {} }) {
  const { CLUBS } = await import('./cars.js'); // already loaded by the game; kept out of the top so the rest runs without Three.js
  const s = load().stats, got = ACHIEVEMENTS.filter(a => s.unlocked[a.id]).length, list = [...ACHIEVEMENTS].sort((a, b) => !!s.unlocked[b.id] - !!s.unlocked[a.id]);
  const tile = (n, label, tip) => `<div class="ptile" data-tip="${label}|${tip}"><b>${n}</b><small>${label}</small></div>`;
  const prevG = ((s.psxg / 100) - s.ga);
  const prevStr = `${prevG >= 0 ? '+' : ''}${prevG.toFixed(1)}`;
  const tiles = [
    tile(s.played, 'Played', `${s.wins} won, ${s.losses} lost.`), tile(s.wins, 'Won', s.played ? `${Math.round(100 * s.wins / s.played)}% of matches.` : 'Nothing yet.'),
    tile(s.gf, 'Goals', `${s.ga} let in. Most in one match: ${s.best.gf}.`),
    tile((s.xg / 100).toFixed(1), 'xG', `Expected goals: ${(s.xg / 100).toFixed(2)} · On-target xGOT: ${(s.xgot / 100).toFixed(2)} (${s.onTarget}/${s.shots} shots on target).`),
    tile((s.xga / 100).toFixed(1), 'xGA', `Expected goals conceded: ${(s.xga / 100).toFixed(2)} · Post-shot xG faced: ${(s.psxg / 100).toFixed(2)} (${prevStr} goals prevented).`),
    tile(s.assists, 'Assists', `Goals set up by a teammate (${s.longAssists} long ball, ${s.crossAssists} cross).`),
    tile(s.saves, 'Saves', `Most in one match: ${s.best.saves}.`),
    tile(s.clearances, 'Clearances', 'Cleared out of your defensive third.'), tile(s.blocks, 'Blocks', 'Opponent cars knocked off their run.'),
    tile(s.posts + s.bars, 'Woodwork', `${s.posts} post${s.posts === 1 ? '' : 's'}, ${s.bars} crossbar${s.bars === 1 ? '' : 's'}.`), tile(s.bumpers, 'Bumpers', 'Corner bumpers used.'),
    tile(s.cleanSheets, 'Clean sheets', 'Matches won without letting one in.'), tile(s.best.streak, 'Best run', `Wins in a row. Right now: ${s.streak}.`),
    tile(s.leagueTitles + s.cupTitles, 'Trophies', `${s.leagueTitles} League, ${s.cupTitles} Car Cup.`), tile(Object.keys(s.challenges).length, 'Challenges', 'Different challenges finished.'),
  ].join('');
  const badges = list.map(a => {
    const at = s.unlocked[a.id], n = progressOf(a, s);
    return `<div class="pach${at ? ' got' : ''}"><b>${a.name}</b><small>${a.text}</small>${at ? `<i>${new Date(at).toLocaleDateString()}</i>` : a.goal > 1 ? `<i><span style="width:${100 * n / a.goal}%"></span></i><em>${n} / ${a.goal}</em>` : ''}</div>`;
  }).join('');
  const items = Object.entries(POWERS).map(([k, p]) => `<div class="pitem${s.items[k] ? '' : ' none'}" data-tip="${p.name}|Used ${s.items[k] || 0} time${s.items[k] === 1 ? '' : 's'}.">${icon(k)}<span>${p.name}</span><b>${s.items[k] || 0}</b></div>`).join('');
  const clubs = Object.keys(CLUBS).filter(k => s.clubs[k]).sort((a, b) => s.clubs[b].p - s.clubs[a].p).map(k => {
    const c = CLUBS[k], r = s.clubs[k];
    return `<div class="pclub">${clubBadge(k, c.c, c.d, true)}<span>${c.club}</span><i>${r.p}</i><i>${r.w}</i><i>${r.gf}</i><i>${r.ga || 0}</i></div>`;
  }).join('');
  menu(`<h2>Your Record</h2>
    <div class="pacc">${accountBar()}</div>
    <div class="pscroll" tabindex="0" role="region" aria-label="Your record">
      <div class="ptiles">${tiles}</div>
      <h3>Achievements <span>${got} / ${ACHIEVEMENTS.length}</span></h3><div class="pachs">${badges}</div>
      <h3>Clubs</h3>${clubs ? `<div class="pclubs"><div class="pclub head"><span>Club</span><i>Played</i><i>Won</i><i>GF</i><i>GA</i></div>${clubs}</div>` : '<p class="muted">Play a match and it goes in the book.</p>'}
      <h3>Power-ups used</h3><div class="pitems">${items}</div>
    </div>
    <div class="acts"><a href="./privacy.html" target="_blank" rel="noopener">Privacy</a><button id="done">Done</button></div>`, 'profile', back);

  const bar = $('#menu .pacc'), again = () => { if (bar.isConnected) profileModal({ menu, back, click, icon, hasSeason, onClear }); };
  const say = text => { if (bar.isConnected) bar.innerHTML = `<span role="status"><b>${text}</b></span>`; };
  const on = (id, fn) => { const b = $(id); if (b) b.onclick = () => { click(); fn(); }; };
  // Both leave this browser with a clean sheet and a new guest.
  const leave = async (path, busy) => {
    say(busy);
    try {
      if (!await flush() && path === 'auth/logout') throw 0; // results still waiting belong to this account
      if (!(await post(path)).ok) throw 0;
      wipe(); onClear(); account = null; await hello(); again();
    } catch { say('Could not reach the server. Nothing has changed.'); setTimeout(again, 2500); }
  };
  const goGoogle = async () => { say('Off to Google…'); await flush(); location.assign(api('auth/google')); };
  on('#done', back);
  on('#pgoogle', () => {
    if (!hasSeason) return goGoogle();
    bar.innerHTML = `<span><b>Overwrite local season?</b><small>Signing in loads your account’s saved league and overwrites the active guest season on this device.</small></span><div><button id="pcancel">Cancel</button><button id="pgo" class="main">Sign in</button></div>`;
    on('#pcancel', again); on('#pgo', goGoogle); $('#pgo').focus();
  });
  on('#pout', () => leave('auth/logout', 'Signing out…'));
  on('#pforget', () => {
    bar.innerHTML = `<span><b>Delete everything?</b><small>Your stats and achievements${account.guest ? '' : ' and your account'} go for good.</small></span><div><button id="pkeep">Keep it</button><button id="pwipe" class="danger">Delete</button></div>`;
    on('#pkeep', again); on('#pwipe', () => leave('api/delete', 'Deleting…')); $('#pkeep').focus();
  });
}
