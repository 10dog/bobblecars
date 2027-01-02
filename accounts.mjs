// Player accounts for the Cloudflare site: guest sessions, saved stats, Google sign-in. Called by worker.mjs.
// Only plain Web APIs in here, so the Node tests run the same code against a stand-in database.
import { applyEvent, cleanEvent, emptyStats, mergeStats, tidyStats } from './src/stats.js';

const BASE = '/games/carfooty', HOME = `${BASE}/`, CALLBACK = `${BASE}/auth/google/callback`;
const SESSION = 'pcf_session', OAUTH = 'pcf_oauth';
const DAY = 86400, SESSION_AGE = 400 * DAY, RENEW_AFTER = 7 * DAY, OAUTH_AGE = 600; // seconds; 400 days is the most browsers allow
const MAX_BODY = 4096, MAX_BIG_BODY = 196608, TRIES = 8;

class Refused extends Error { constructor(status, code, headers) { super(code); Object.assign(this, { status, headers }); } }

const json = (body, status = 200, headers = {}) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers } });
// Only ever sends people to fixed addresses, never to anything taken from the request.
function redirect(to, cookies = []) {
  const res = new Response(null, { status: 302, headers: { Location: to, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' } });
  for (const c of cookies) res.headers.append('Set-Cookie', c);
  return res;
}
const landing = (result, cookies) => redirect(`${HOME}?signin=${result}`, cookies);

// --- Signed cookies ---
const bytes = s => new TextEncoder().encode(s);
const toB64 = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromB64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const token = () => toB64(crypto.getRandomValues(new Uint8Array(32)));
const hmacKey = secret => crypto.subtle.importKey('raw', bytes(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);

// The kind is part of what is signed, so a sign-in cookie can never be passed off as a session.
async function seal(env, kind, data) {
  const body = toB64(bytes(JSON.stringify(data)));
  return `${body}.${toB64(await crypto.subtle.sign('HMAC', await hmacKey(env.SESSION_SECRET), bytes(`${kind}.${body}`)))}`;
}
async function unseal(env, kind, value, now) {
  try {
    const [body, sig, extra] = value.split('.');
    if (extra !== undefined || !await crypto.subtle.verify('HMAC', await hmacKey(env.SESSION_SECRET), fromB64(sig), bytes(`${kind}.${body}`))) return null;
    const data = JSON.parse(new TextDecoder().decode(fromB64(body)));
    return data.exp > now / 1000 ? data : null;
  } catch { return null; }
}
const cookie = (name, value, age, path = BASE) => `${name}=${value}; Path=${path}; Max-Age=${age}; HttpOnly; Secure; SameSite=Lax`;
const readCookie = (req, name) => (req.headers.get('Cookie') || '').split(/;\s*/).find(c => c.startsWith(`${name}=`))?.slice(name.length + 1) || '';
const sameText = (a, b) => { let diff = a.length ^ b.length; for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i); return diff === 0; };

const session = (req, env, now) => unseal(env, 'session', readCookie(req, SESSION), now);
const sessionCookie = async (env, id, now) => {
  const iat = Math.floor(now / 1000);
  return cookie(SESSION, await seal(env, 'session', { id, iat, exp: iat + SESSION_AGE }), SESSION_AGE);
};
const endSession = cookie(SESSION, '', 0);

// --- Database ---
const byId = (env, id) => env.DB.prepare('SELECT id, google_sub, name, stats, career, season, cosmetics, rev FROM accounts WHERE id = ?').bind(id).first();
const byGoogle = (env, sub) => env.DB.prepare('SELECT id, google_sub, name, stats, career, season, cosmetics, rev FROM accounts WHERE google_sub = ?').bind(sub).first();
const statsOf = row => { try { return tidyStats(JSON.parse(row.stats)); } catch { return emptyStats(); } };
const jsonOr = (text, fallback) => { if (!text) return fallback; try { const v = JSON.parse(text); return v && typeof v === 'object' ? v : fallback; } catch { return fallback; } };
const progressOfRow = row => ({
  career: jsonOr(row?.career, null),
  season: jsonOr(row?.season, null),
  cosmetics: jsonOr(row?.cosmetics, {}),
});

// One write per event. If another tab saved in between, the revision no longer matches, nothing is written, and we go again from the new copy.
async function saveEvent(env, id, event, now) {
  for (let n = 0; n < TRIES; n++) {
    const row = await byId(env, id), { stats, unlocked, applied } = applyEvent(row ? statsOf(row) : emptyStats(), event, now);
    if (!applied) return { stats, unlocked };
    const { meta } = await env.DB.prepare(`INSERT INTO accounts (id, stats, rev, created_at, updated_at) VALUES (?1, ?2, 1, ?3, ?3)
      ON CONFLICT (id) DO UPDATE SET stats = excluded.stats, rev = rev + 1, updated_at = excluded.updated_at WHERE rev = ?4`).bind(id, JSON.stringify(stats), now, row?.rev ?? -1).run();
    if (meta.changes) return { stats, unlocked };
  }
  throw new Refused(503, 'busy');
}

// Puts this browser's guest and this Google account together. Returns the account id to carry on with.
async function link(env, guestId, { sub, name }, now) {
  for (let n = 0; n < TRIES; n++) {
    const [known, mine] = await Promise.all([byGoogle(env, sub), guestId ? byId(env, guestId) : null]);
    const guest = mine && !mine.google_sub ? mine : null; // already someone else's Google account: switch, never merge
    if (known && !guest) {
      if (known.name !== name) await env.DB.prepare('UPDATE accounts SET name = ? WHERE id = ?').bind(name, known.id).run();
      return known.id;
    }
    if (known) {
      // Both or neither: the guest only goes if both rows are still as read, and the total is only written once the guest has gone.
      const total = JSON.stringify(mergeStats(statsOf(known), statsOf(guest), now));
      const keepCareer = known.career && known.career !== '{}' ? known.career : (guest.career || '{}');
      const keepSeason = known.season || guest.season || null;
      const keepCosmetics = known.cosmetics && known.cosmetics !== '{}' ? known.cosmetics : (guest.cosmetics || '{}');
      const [gone] = await env.DB.batch([
        env.DB.prepare('DELETE FROM accounts WHERE id = ?1 AND rev = ?2 AND google_sub IS NULL AND EXISTS (SELECT 1 FROM accounts WHERE id = ?3 AND rev = ?4)').bind(guest.id, guest.rev, known.id, known.rev),
        env.DB.prepare('UPDATE accounts SET stats = ?1, name = ?2, career = ?3, season = ?4, cosmetics = ?5, rev = rev + 1, updated_at = ?6 WHERE id = ?7 AND rev = ?8 AND NOT EXISTS (SELECT 1 FROM accounts WHERE id = ?9)').bind(total, name, keepCareer, keepSeason, keepCosmetics, now, known.id, known.rev, guest.id),
        env.DB.prepare('UPDATE OR IGNORE match_players SET account_id = ?1 WHERE account_id = ?2').bind(known.id, guest.id),
        env.DB.prepare('DELETE FROM match_players WHERE account_id = ?1').bind(guest.id),
      ]);
      if (gone.meta.changes) return known.id;
      continue;
    }
    // A new id, so a guest cookie from before signing in is worth nothing afterwards.
    const id = crypto.randomUUID();
    try {
      if (guest) {
        const [upd] = await env.DB.batch([
          env.DB.prepare('UPDATE accounts SET id = ?1, google_sub = ?2, name = ?3, rev = rev + 1, updated_at = ?4 WHERE id = ?5 AND google_sub IS NULL').bind(id, sub, name, now, guest.id),
          env.DB.prepare('UPDATE OR IGNORE match_players SET account_id = ?1 WHERE account_id = ?2').bind(id, guest.id),
        ]);
        if (upd.meta.changes) return id;
      } else {
        const { meta } = await env.DB.prepare('INSERT INTO accounts (id, google_sub, name, stats, rev, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, 1, ?5, ?5)').bind(id, sub, name, JSON.stringify(emptyStats()), now).run();
        if (meta.changes) return id;
      }
    } catch (e) { if (!/unique/i.test(e.message) || n === TRIES - 1) throw e; } // the same person signing in twice at once
  }
  throw new Refused(503, 'busy');
}

// --- Requests ---
const configured = env => !!env.DB && typeof env.SESSION_SECRET === 'string' && env.SESSION_SECRET.length >= 32;
const hasGoogle = env => !!(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
const isAdmin = (env, sub) => !!(sub && typeof env.ADMIN_SUBS === 'string' && env.ADMIN_SUBS.split(/[\s,]+/).includes(sub));

function sameOrigin(req, url) { if (req.headers.get('Origin') !== url.origin) throw new Refused(403, 'wrong origin'); }

async function readJson(req, limit = MAX_BODY) {
  if (!/^application\/json\s*(;|$)/i.test(req.headers.get('Content-Type') || '')) throw new Refused(415, 'json only');
  if (Number(req.headers.get('Content-Length')) > limit) throw new Refused(413, 'too big');
  const read = new TextDecoder(); let size = 0, text = '';
  for await (const part of req.body || []) { if ((size += part.length) > limit) throw new Refused(413, 'too big'); text += read.decode(part, { stream: true }); }
  try { return JSON.parse(text + read.decode()); } catch { throw new Refused(400, 'bad json'); }
}

async function me({ req, env, now }) {
  const who = await session(req, env, now), id = who?.id || crypto.randomUUID(), row = who && await byId(env, id);
  const fresh = !who || now / 1000 - who.iat > RENEW_AFTER ? { 'Set-Cookie': await sessionCookie(env, id, now) } : {};
  const { career, season, cosmetics } = progressOfRow(row);
  return json({ account: { guest: !row?.google_sub, name: row?.google_sub ? row.name : null, admin: isAdmin(env, row?.google_sub) }, stats: row ? statsOf(row) : emptyStats(), career, season, cosmetics, google: hasGoogle(env) }, 200, fresh);
}

async function progress({ req, env, url, now }) {
  sameOrigin(req, url);
  const who = await session(req, env, now); if (!who) throw new Refused(401, 'no session');
  const body = await readJson(req, MAX_BIG_BODY);
  if (!body || typeof body !== 'object') throw new Refused(400, 'bad progress');
  const row = await byId(env, who.id);
  const career = 'career' in body ? JSON.stringify(body.career && typeof body.career === 'object' ? body.career : {}) : (row?.career || '{}');
  const season = 'season' in body ? (body.season && typeof body.season === 'object' ? JSON.stringify(body.season) : null) : (row?.season ?? null);
  const cosmetics = 'cosmetics' in body ? JSON.stringify(body.cosmetics && typeof body.cosmetics === 'object' ? body.cosmetics : {}) : (row?.cosmetics || '{}');
  await env.DB.prepare(`INSERT INTO accounts (id, stats, career, season, cosmetics, rev, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?5, 1, ?6, ?6)
    ON CONFLICT (id) DO UPDATE SET career = excluded.career, season = excluded.season, cosmetics = excluded.cosmetics, rev = rev + 1, updated_at = excluded.updated_at`)
    .bind(who.id, JSON.stringify(emptyStats()), career, season, cosmetics, now).run();
  return json({ ok: true });
}

const cleanStr = (v, max = 32, fallback = '') => typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : fallback;
const cleanInt = (v, fallback = 0) => Number.isInteger(v) && v >= 0 && v <= 99999 ? v : fallback;

async function recordMatch({ req, env, url, now }) {
  sameOrigin(req, url);
  const who = await session(req, env, now); if (!who) throw new Refused(401, 'no session');
  const m = await readJson(req, MAX_BIG_BODY);
  const id = cleanStr(m?.id, 64);
  if (!id || !cleanStr(m?.home_club, 24) || !cleanStr(m?.away_club, 24)) throw new Refused(400, 'bad match');
  const side = m.side === 0 || m.side === 1 ? m.side : 0;
  const winner = m.winner === 0 || m.winner === 1 ? m.winner : null;
  await env.DB.batch([
    env.DB.prepare(`INSERT OR IGNORE INTO matches (id, at, version, kind, mode, venue, home_club, away_club, home_goals, away_goals, turns, winner, forfeit, players, stats, log)
      VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16)`)
      .bind(id, Number.isFinite(m.at) ? Math.floor(m.at) : now, cleanStr(m.version, 16, '1'), cleanStr(m.kind, 16, 'quick'), cleanStr(m.mode, 16, 'qualifier'),
        cleanStr(m.venue, 16, 'stadium'), cleanStr(m.home_club, 24), cleanStr(m.away_club, 24), cleanInt(m.home_goals), cleanInt(m.away_goals),
        cleanInt(m.turns), winner, m.forfeit ? 1 : 0, JSON.stringify(m.players || {}), JSON.stringify(m.stats || {}), m.log ? JSON.stringify(m.log) : null),
    env.DB.prepare('INSERT OR IGNORE INTO match_players (match_id, account_id, side) VALUES (?1, ?2, ?3)').bind(id, who.id, side),
  ]);
  return json({ ok: true });
}

async function stats({ req, env, url, now }) {
  sameOrigin(req, url);
  const who = await session(req, env, now); if (!who) throw new Refused(401, 'no session');
  const event = cleanEvent(await readJson(req)); if (!event) throw new Refused(400, 'bad event');
  return json(await saveEvent(env, who.id, event, now));
}

async function forget({ req, env, url, now }) {
  sameOrigin(req, url);
  const who = await session(req, env, now);
  if (who) await env.DB.batch([
    env.DB.prepare('DELETE FROM match_players WHERE account_id = ?').bind(who.id),
    env.DB.prepare('DELETE FROM accounts WHERE id = ?').bind(who.id),
  ]);
  return json({ ok: true }, 200, { 'Set-Cookie': endSession });
}

function logout({ req, url }) { sameOrigin(req, url); return json({ ok: true }, 200, { 'Set-Cookie': endSession }); }

async function toGoogle({ env, url, now }) {
  if (!configured(env) || !hasGoogle(env)) return landing('unavailable');
  const state = token(), nonce = token(), verifier = token(), exp = Math.floor(now / 1000) + OAUTH_AGE;
  const ask = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID, redirect_uri: url.origin + CALLBACK, response_type: 'code', scope: 'openid profile', state, nonce,
    code_challenge: toB64(await crypto.subtle.digest('SHA-256', bytes(verifier))), code_challenge_method: 'S256', prompt: 'select_account',
  });
  return redirect(`https://accounts.google.com/o/oauth2/v2/auth?${ask}`, [cookie(OAUTH, await seal(env, 'oauth', { state, nonce, verifier, exp }), OAUTH_AGE, `${BASE}/auth`)]);
}

// The token comes straight from Google over TLS, so its claims are checked but not its signature (OpenID Connect Core 3.1.3.7).
async function askGoogle({ env, url, now, ask }, { nonce, verifier }) {
  const res = await ask('https://oauth2.googleapis.com/token', {
    method: 'POST', signal: AbortSignal.timeout(10000),
    body: new URLSearchParams({ grant_type: 'authorization_code', code: url.searchParams.get('code'), client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET, redirect_uri: url.origin + CALLBACK, code_verifier: verifier }),
  });
  if (!res.ok) throw new Refused(502, `token exchange ${res.status}`);
  const c = JSON.parse(new TextDecoder().decode(fromB64((await res.json()).id_token.split('.')[1])));
  if (!['https://accounts.google.com', 'accounts.google.com'].includes(c.iss) || c.aud !== env.GOOGLE_CLIENT_ID || !(c.exp > now / 1000) || c.nonce !== nonce) throw new Refused(502, 'bad claims');
  if (typeof c.sub !== 'string' || !/^[\x21-\x7e]{1,255}$/.test(c.sub)) throw new Refused(502, 'bad subject');
  const name = [...String(c.name || '').replace(/[\p{C}\s]+/gu, ' ').trim()].slice(0, 40).join('');
  return { sub: c.sub, name: name || 'Player' };
}

async function fromGoogle(ctx) {
  const { req, env, url, now } = ctx, done = cookie(OAUTH, '', 0, `${BASE}/auth`);
  if (!configured(env) || !hasGoogle(env)) return landing('unavailable');
  try {
    const started = await unseal(env, 'oauth', readCookie(req, OAUTH), now);
    if (!started || !sameText(url.searchParams.get('state') || '', started.state)) throw new Refused(400, 'bad state');
    if (!url.searchParams.get('code')) throw new Refused(400, 'no code');
    const google = await askGoogle(ctx, started), who = await session(req, env, now);
    return landing('ok', [done, await sessionCookie(env, await link(env, who?.id, google, now), now)]);
  } catch (e) {
    console.error('Google sign-in failed:', e instanceof Refused ? e.message : e.name); // never the code or a token
    return landing('failed', [done]);
  }
}

const ROUTES = {
  '/api/me': ['GET', me, true],
  '/api/stats': ['POST', stats, true],
  '/api/progress': ['POST', progress, true],
  '/api/match': ['POST', recordMatch, true],
  '/api/delete': ['POST', forget, true],
  '/auth/logout': ['POST', logout],
  '/auth/google': ['GET', toGoogle],
  '/auth/google/callback': ['GET', fromGoogle],
};
export const isAccountPath = path => path.startsWith(`${BASE}/api/`) || path.startsWith(`${BASE}/auth/`);

export async function handleAccounts(req, env, { fetch: ask = fetch, now = Date.now() } = {}) {
  const url = new URL(req.url), [method, run, needsStore] = ROUTES[url.pathname.slice(BASE.length)] || [];
  try {
    if (!run) throw new Refused(404, 'not found');
    if (req.method !== method) throw new Refused(405, 'wrong method', { Allow: method });
    if (needsStore && !configured(env)) throw new Refused(503, 'accounts are off');
    return await run({ req, env, url, now, ask });
  } catch (e) {
    if (e instanceof Refused) return json({ error: e.message }, e.status, e.headers);
    console.error('Accounts error:', e.message);
    return json({ error: 'unavailable' }, 503);
  }
}
