import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { handleAccounts, isAccountPath } from '../accounts.mjs';

const ORIGIN = 'https://10dog.com', BASE = '/games/carfooty', DAY = 86400e3, T0 = Date.UTC(2026, 11, 30);
const MIGRATION = readFileSync(new URL('../migrations/0001_accounts.sql', import.meta.url), 'utf8') + '\n' + readFileSync(new URL('../migrations/0002_carfooty_v2.sql', import.meta.url), 'utf8');

// Just enough of D1 on top of node:sqlite. before() runs once ahead of the next write, to play the part of another tab.
function fakeD1() {
  const db = new DatabaseSync(':memory:'); db.exec(MIGRATION);
  const log = [], state = { db, log, before: null };
  const prepare = (sql, args = []) => ({
    sql, bind: (...a) => prepare(sql, a),
    async first() { return db.prepare(sql).get(...args) ?? null; },
    async run() { const hook = state.before; state.before = null; await hook?.(); return this.now(); },
    now() { const { changes } = db.prepare(sql).run(...args); log.push({ sql, changes: Number(changes) }); return { success: true, meta: { changes: Number(changes) } }; },
  });
  const batch = async list => {
    const hook = state.before; state.before = null; await hook?.();
    db.exec('BEGIN'); try { const out = list.map(s => s.now()); db.exec('COMMIT'); return out; } catch (e) { db.exec('ROLLBACK'); throw e; }
  };
  return Object.assign(state, { prepare, batch, rows: () => db.prepare('SELECT * FROM accounts').all() });
}
const makeEnv = (more = {}) => ({ DB: fakeD1(), SESSION_SECRET: 'test-only-secret-that-is-long-enough', GOOGLE_CLIENT_ID: 'client-1', GOOGLE_CLIENT_SECRET: 'shh', ...more });

// A browser: keeps cookies by name and sends them back.
function browser(env, deps = {}) {
  const jar = new Map(), b = { jar, now: T0, last: null };
  b.go = async (path, { method = 'GET', body, headers = {}, raw } = {}) => {
    const h = new Headers({ ...(method === 'POST' && { Origin: ORIGIN }), ...(body !== undefined && { 'Content-Type': 'application/json' }), ...headers });
    if (jar.size) h.set('Cookie', [...jar].map(([k, v]) => `${k}=${v}`).join('; '));
    const res = b.last = await handleAccounts(new Request(path.startsWith('http') ? path : `${ORIGIN}${BASE}${path}`, { method, headers: h, body: raw ?? (body === undefined ? undefined : JSON.stringify(body)) }), env, { now: b.now, ...deps, ...b.deps });
    for (const c of res.headers.getSetCookie()) { const [, k, v] = c.match(/^([^=]+)=([^;]*)/); if (/Max-Age=0/.test(c)) jar.delete(k); else jar.set(k, v); }
    return res;
  };
  b.me = async () => (await b.go('/api/me')).json();
  b.save = async e => { const res = await b.go('/api/stats', { method: 'POST', body: e }); return { status: res.status, ...await res.json() }; };
  return b;
}
let n = 0;
const win = (more = {}) => ({ id: `match-${++n}`, type: 'match', mode: 'quick', club: 'van', opp: 'bus', won: true, gf: 3, ga: 0, saves: 1, items: { nos: 1 }, level: 'normal', champion: null, golden: false, turns: 9, ...more });

// Google's side of the handshake. claims can change what comes back.
function google(claims = {}, seen = {}) {
  let nonce, challenge;
  const visit = async b => {
    const out = await b.go('/auth/google'), to = new URL(out.headers.get('Location'));
    nonce = to.searchParams.get('nonce'); challenge = to.searchParams.get('code_challenge'); seen.to = to;
    return to.searchParams.get('state');
  };
  const answer = async (url, init) => {
    seen.token = { url, body: new URLSearchParams(init.body) };
    assert.equal(createHash('sha256').update(seen.token.body.get('code_verifier')).digest('base64url'), challenge);
    const payload = { iss: 'https://accounts.google.com', aud: 'client-1', sub: '1001', name: 'Dave Smith', exp: T0 / 1000 + 3600, nonce, ...claims };
    return Response.json({ access_token: 'never-kept', id_token: `h.${Buffer.from(JSON.stringify(payload)).toString('base64url')}.s` });
  };
  return { visit, answer, seen };
}
async function signIn(b, claims) {
  const g = google(claims), state = await g.visit(b); b.deps = { fetch: g.answer };
  const res = await b.go(`/auth/google/callback?code=abc&state=${state}`);
  return { result: res.headers.get('Location'), ...g.seen };
}

test('Only account routes are claimed, and the rest of them are 404 or 405', async () => {
  assert.ok(isAccountPath(`${BASE}/api/me`) && isAccountPath(`${BASE}/auth/google`));
  assert.ok(!isAccountPath(`${BASE}/`) && !isAccountPath(`${BASE}/ws`) && !isAccountPath('/api/me'));
  const b = browser(makeEnv());
  assert.equal((await b.go('/api/nope')).status, 404); assert.equal((await b.go('/api/constructor')).status, 404);
  const res = await b.go('/api/stats'); assert.equal(res.status, 405); assert.equal(res.headers.get('Allow'), 'POST');
  assert.equal((await b.go('/auth/logout')).status, 405); assert.equal((await b.go('/api/me', { method: 'POST' })).status, 405);
});

test('A first visit gets a guest cookie, no database row, and stays the same guest', async () => {
  const env = makeEnv(), b = browser(env), me = await b.me();
  assert.deepEqual(me.account, { guest: true, name: null, admin: false }); assert.equal(me.google, true); assert.equal(me.stats.played, 0);
  const set = b.last.headers.get('Set-Cookie');
  for (const part of ['HttpOnly', 'Secure', 'SameSite=Lax', `Path=${BASE}`, 'Max-Age=34560000']) assert.ok(set.includes(part), part);
  assert.equal(b.last.headers.get('Cache-Control'), 'no-store');
  assert.equal(env.DB.rows().length, 0);
  await b.me(); assert.equal(b.last.headers.get('Set-Cookie'), null);
  await b.save(win()); const { id } = env.DB.rows()[0];
  b.now += 8 * DAY; await b.me(); assert.ok(b.last.headers.get('Set-Cookie')); // renewed
  await b.save(win()); assert.deepEqual(env.DB.rows().map(r => r.id), [id]);
});

test('Changed, borrowed and expired cookies are refused', async () => {
  const env = makeEnv(), b = browser(env); await b.me(); await b.save(win());
  const good = b.jar.get('pcf_session'), [body, sig] = good.split('.');
  const other = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(body, 'base64url')), id: 'someone-else' })).toString('base64url');
  for (const bad of [`${other}.${sig}`, `${body}.${sig.slice(0, -2)}AA`, body, `${good}.x`, '', '...', '%%%.%%%']) {
    b.jar.set('pcf_session', bad); assert.equal((await b.save(win())).status, 401, bad);
  }
  b.jar.set('pcf_session', good); b.now += 401 * DAY; assert.equal((await b.save(win())).status, 401);
  assert.equal((await b.me()).stats.played, 0); // a new guest
  await b.go('/auth/google'); const swapped = browser(env); swapped.jar.set('pcf_session', b.jar.get('pcf_oauth')); assert.equal((await swapped.save(win())).status, 401);
});

test('Each result is one row write, on one row', async () => {
  const env = makeEnv(), b = browser(env); await b.me(); env.DB.log.length = 0;
  for (let i = 1; i <= 5; i++) {
    const { stats } = await b.save(win()); assert.equal(stats.played, i);
    assert.equal(env.DB.log.length, i); assert.equal(env.DB.log.at(-1).changes, 1);
  }
  const [row, ...rest] = env.DB.rows(); assert.equal(rest.length, 0); assert.equal(row.rev, 5); assert.equal(row.google_sub, null); assert.equal(JSON.parse(row.stats).wins, 5);
});

test('The same event again is not counted and not written', async () => {
  const env = makeEnv(), b = browser(env), e = win(); await b.me();
  assert.deepEqual((await b.save(e)).unlocked, ['first-win', 'margin-3', 'clean-1']); const again = await b.save(e);
  assert.equal(again.status, 200); assert.equal(again.stats.played, 1); assert.deepEqual(again.unlocked, []); assert.equal(env.DB.log.length, 1);
});

test('Two tabs saving at once both count', async () => {
  const env = makeEnv(), b = browser(env); await b.me();
  env.DB.before = () => b.save(win()); assert.equal((await b.save(win())).stats.played, 2); // both create the row
  env.DB.before = () => b.save(win()); assert.equal((await b.save(win())).stats.played, 4);
  assert.equal(JSON.parse(env.DB.rows()[0].stats).played, 4);
});

test('Impossible numbers are clamped and junk is refused without a write', async () => {
  const env = makeEnv(), b = browser(env); await b.me();
  const { stats } = await b.save(win({ gf: 1e6, saves: 1e6, items: { nos: 1e6, laser: 5 } }));
  assert.deepEqual([stats.gf, stats.saves, stats.items], [10, 60, { nos: 30 }]); env.DB.log.length = 0;
  const post = (raw, type = 'application/json') => b.go('/api/stats', { method: 'POST', raw, headers: { 'Content-Type': type } }).then(r => r.status);
  assert.equal((await b.save(win({ club: 'tank' }))).status, 400); assert.equal((await b.save(win({ id: '' }))).status, 400); assert.equal((await b.save([])).status, 400);
  assert.equal(await post('{nope'), 400); assert.equal(await post(''), 400); assert.equal(await post(JSON.stringify(win()), 'text/plain'), 415);
  assert.equal(await post(JSON.stringify(win({ pad: 'x'.repeat(5000) }))), 413);
  assert.equal(env.DB.log.length, 0);
});

test('Posts from another site are refused', async () => {
  const env = makeEnv(), b = browser(env); await b.me(); await b.save(win());
  for (const path of ['/api/stats', '/api/delete', '/auth/logout']) for (const Origin of ['https://evil.example', 'null', `${ORIGIN}.evil.example`, '']) assert.equal((await b.go(path, { method: 'POST', body: win(), headers: { Origin } })).status, 403);
  assert.equal(env.DB.rows().length, 1); assert.ok(b.jar.has('pcf_session'));
});

test('Without a database or a proper secret the API says 503 and sign-in says so politely', async () => {
  for (const gap of [{ DB: undefined }, { SESSION_SECRET: undefined }, { SESSION_SECRET: 'short' }]) {
    const b = browser(makeEnv(gap)), res = await b.go('/api/me'); assert.equal(res.status, 503); assert.equal((await res.json()).error, 'accounts are off');
    assert.equal((await b.save(win())).status, 503); assert.equal((await b.go('/auth/google')).headers.get('Location'), `${BASE}/?signin=unavailable`);
  }
  const b = browser(makeEnv({ GOOGLE_CLIENT_SECRET: undefined })); assert.equal((await b.me()).google, false);
  assert.equal((await b.go('/auth/google')).headers.get('Location'), `${BASE}/?signin=unavailable`); assert.equal((await b.go('/auth/google/callback?code=a&state=b')).headers.get('Location'), `${BASE}/?signin=unavailable`);
});

test('A database that has not been set up yet is a 503, not a crash', async t => {
  t.mock.method(console, 'error', () => {});
  const env = makeEnv(), b = browser(env); await b.me(); env.DB.db.exec('DROP TABLE accounts'); assert.equal((await b.save(win())).status, 503);
});

test('Signing in with Google keeps the guest record and changes the cookie', async () => {
  const env = makeEnv(), b = browser(env); await b.me(); await b.save(win()); const guest = env.DB.rows()[0].id, old = b.jar.get('pcf_session');
  const { result, to, token } = await signIn(b);
  assert.equal(result, `${BASE}/?signin=ok`);
  assert.equal(to.origin + to.pathname, 'https://accounts.google.com/o/oauth2/v2/auth');
  assert.equal(to.searchParams.get('scope'), 'openid profile'); assert.equal(to.searchParams.get('code_challenge_method'), 'S256');
  assert.equal(to.searchParams.get('redirect_uri'), `${ORIGIN}${BASE}/auth/google/callback`);
  assert.equal(token.url, 'https://oauth2.googleapis.com/token'); assert.equal(token.body.get('code'), 'abc');
  const rows = env.DB.rows(); assert.equal(rows.length, 1); assert.equal(rows[0].google_sub, '1001'); assert.notEqual(rows[0].id, guest);
  assert.ok(!JSON.stringify(rows).includes('never-kept'));
  const me = await b.me(); assert.deepEqual(me.account, { guest: false, name: 'Dave Smith', admin: false }); assert.equal(me.stats.played, 1); assert.ok(!b.jar.has('pcf_oauth'));
  const stale = browser(env); stale.jar.set('pcf_session', old); assert.equal((await stale.me()).account.guest, true); // the old cookie opens nothing
});

test('Signing in before playing makes an empty account', async () => {
  const env = makeEnv(), b = browser(env); await b.me(); await signIn(b);
  assert.equal(env.DB.rows().length, 1); assert.deepEqual((await b.me()).account, { guest: false, name: 'Dave Smith', admin: false });
});

test('ADMIN_SUBS marks only listed Google accounts as admin', async () => {
  const env = makeEnv({ ADMIN_SUBS: '1001, 9999' }), b = browser(env);
  assert.equal((await b.me()).account.admin, false);
  await signIn(b, { sub: '1001', name: 'Admin' });
  assert.equal((await b.me()).account.admin, true);
  await signIn(b, { sub: '2002', name: 'Player' });
  assert.equal((await b.me()).account.admin, false);
});

test('A second device merges its guest into the account, once', async () => {
  const env = makeEnv(), one = browser(env), two = browser(env), shared = win(); await one.me(); await two.me();
  await one.save(win()); await signIn(one); await two.save(shared); await two.save(win({ club: 'cab' }));
  assert.equal(env.DB.rows().length, 2); assert.equal((await signIn(two)).result, `${BASE}/?signin=ok`);
  assert.equal(env.DB.rows().length, 1); assert.equal((await one.me()).stats.played, 3); assert.equal((await two.me()).stats.clubs.cab.p, 1);
  assert.equal((await two.save(shared)).stats.played, 3); // its retry arrives after the merge
  await signIn(two); assert.equal((await two.me()).stats.played, 3); // signing in again adds nothing
});

test('A result saved in the middle of a merge is not lost', async () => {
  for (const which of ['guest', 'account']) {
    const env = makeEnv(), one = browser(env), two = browser(env); await one.me(); await two.me(); await one.save(win()); await signIn(one); await two.save(win());
    const other = which === 'guest' ? browser(env) : one; if (which === 'guest') other.jar.set('pcf_session', two.jar.get('pcf_session'));
    env.DB.before = () => other.save(win());
    await signIn(two); assert.equal(env.DB.rows().length, 1); assert.equal((await one.me()).stats.played, 3, which);
  }
});

test('Switching to a different Google account never mixes the two', async () => {
  const env = makeEnv(), b = browser(env); await b.me(); await b.save(win()); await signIn(b);
  await signIn(b, { sub: '2002', name: 'Pat' }); let me = await b.me(); assert.equal(me.account.name, 'Pat'); assert.equal(me.stats.played, 0);
  await signIn(b); me = await b.me(); assert.equal(me.account.name, 'Dave Smith'); assert.equal(me.stats.played, 1); assert.equal(env.DB.rows().length, 2);
});

test('Sign-ins that do not add up fail and change nothing', async t => {
  const said = t.mock.method(console, 'error', () => {}), env = makeEnv();
  for (const claims of [{ nonce: 'other' }, { aud: 'client-2' }, { aud: ['client-1', 'client-2'] }, { iss: 'https://evil.example' }, { exp: T0 / 1000 - 1 }, { exp: undefined }, { sub: undefined }, { sub: '' }]) {
    const b = browser(env); await b.me(); assert.equal((await signIn(b, claims)).result, `${BASE}/?signin=failed`, JSON.stringify(claims)); assert.ok(!b.jar.has('pcf_oauth'));
  }
  const tries = [
    async (b, g) => { await g.visit(b); return 'code=abc&state=wrong'; }, async (b, g) => { await g.visit(b); return 'code=abc'; }, async (b, g) => `error=access_denied&state=${await g.visit(b)}`,
    async (b, g) => { const s = await g.visit(b); b.jar.delete('pcf_oauth'); return `code=abc&state=${s}`; }, async (b, g) => { const s = await g.visit(b); b.now += 11 * 60e3; return `code=abc&state=${s}`; },
  ];
  for (const attempt of tries) {
    const b = browser(env), g = google(); b.deps = { fetch: () => assert.fail('must not reach Google') }; await b.me();
    assert.equal((await b.go(`/auth/google/callback?${await attempt(b, g)}`)).headers.get('Location'), `${BASE}/?signin=failed`);
  }
  for (const fetch of [async () => new Response('{"error":"secret-detail"}', { status: 400 }), async () => { throw new Error('secret-detail'); }, async () => Response.json({})]) {
    const b = browser(env), g = google(); await b.me(); const s = await g.visit(b); b.deps = { fetch }; assert.equal((await b.go(`/auth/google/callback?code=abc&state=${s}`)).headers.get('Location'), `${BASE}/?signin=failed`);
  }
  assert.equal(env.DB.rows().length, 0);
  assert.ok(!JSON.stringify(said.mock.calls.map(c => c.arguments)).includes('secret-detail'));
});

test('Names are tidied and kept short', async () => {
  const env = makeEnv(), b = browser(env); await b.me(); await signIn(b, { name: `  <b>Zoë</b>\n\u202e ${'🚗'.repeat(60)}` });
  const { name } = (await b.me()).account; assert.equal([...name].length, 40); assert.ok(name.startsWith('<b>Zoë</b> 🚗')); // the page escapes it
  await signIn(b, { name: undefined }); assert.equal((await b.me()).account.name, 'Player');
});

test('Logging out leaves the account and starts a new guest', async () => {
  const env = makeEnv(), b = browser(env); await b.me(); await b.save(win()); await signIn(b);
  assert.equal((await b.go('/auth/logout', { method: 'POST' })).status, 200); assert.ok(!b.jar.has('pcf_session'));
  const me = await b.me(); assert.equal(me.account.guest, true); assert.equal(me.stats.played, 0); assert.equal(env.DB.rows().length, 1);
  await signIn(b); assert.equal((await b.me()).stats.played, 1);
});

test('Deleting removes the row and the cookie, for guests and accounts', async () => {
  for (const withGoogle of [false, true]) {
    const env = makeEnv(), b = browser(env), other = browser(env); await b.me(); await b.save(win()); if (withGoogle) await signIn(b); other.jar.set('pcf_session', b.jar.get('pcf_session'));
    assert.equal((await b.go('/api/delete', { method: 'POST' })).status, 200); assert.equal(env.DB.rows().length, 0); assert.ok(!b.jar.has('pcf_session'));
    assert.deepEqual((await other.me()).account, { guest: true, name: null, admin: false }); // another device that was signed in
  }
});

// --- The browser half, talking to the real handler ---
test('The profile works offline, then sends everything once when a server turns up', async t => {
  const env = makeEnv(), b = browser(env), box = new Map(); let up = false, lost = false, posts = 0;
  const put = { localStorage: { getItem: k => box.get(k) ?? null, setItem: (k, v) => box.set(k, v), removeItem: k => box.delete(k) }, location: new URL(`${ORIGIN}${BASE}/?room=ABCD&signin=ok`), history: { replaceState: (a, c, to) => { put.location.href = new URL(to, ORIGIN).href; } } };
  for (const [k, v] of Object.entries(put)) Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true });
  t.mock.method(globalThis, 'fetch', async (url, o = {}) => {
    if (!up) return new Response('Not found', { status: 404 });
    const res = await b.go(url.slice(BASE.length), { method: o.method, raw: o.body, headers: { ...o.headers } });
    if (o.method === 'POST') { posts++; if (lost) { lost = false; throw new TypeError('connection lost'); } }
    return res;
  });
  const { initProfile, recordEvent, takeSigninResult } = await import('../src/profile.js'), idle = () => new Promise(r => setTimeout(r, 60)), local = () => JSON.parse(box.get('pcf_profile_v1'));
  assert.match(takeSigninResult(), /Signed in/); assert.equal(location.search, '?room=ABCD'); assert.equal(takeSigninResult(), null);
  await initProfile(); const e = win();
  assert.deepEqual(recordEvent(e).map(a => a.id), ['first-win', 'margin-3', 'clean-1']); assert.deepEqual(recordEvent(e), []); assert.deepEqual(recordEvent({ junk: 1 }), []); recordEvent(win());
  assert.equal(local().stats.played, 2); assert.equal(local().queue.length, 2);

  up = true; await initProfile(); assert.equal(posts, 2); assert.equal(local().queue.length, 0); assert.equal(JSON.parse(env.DB.rows()[0].stats).played, 2);
  recordEvent(win()); await idle(); assert.equal(posts, 3); assert.equal(local().queue.length, 0); // straight away once online

  lost = true; recordEvent(win()); await idle(); assert.equal(local().queue.length, 1); assert.equal(local().stats.played, 4); // saved there, but the answer never came
  await initProfile(); assert.equal(local().queue.length, 0); assert.equal(local().stats.played, 4); assert.equal(JSON.parse(env.DB.rows()[0].stats).played, 4);

  b.jar.clear(); recordEvent(win()); await idle(); assert.equal(local().queue.length, 0); assert.equal(env.DB.rows().length, 2); // lost cookie: carries on as a new guest
});

test('Progress and match logs save to accounts, matches, and match_players', async () => {
  const env = makeEnv(), b = browser(env); await b.me();
  const pRes = await b.go('/api/progress', { method: 'POST', body: { career: { crown: true, hat: 'crown' }, season: { club: 'van', round: 2 }, cosmetics: { hat: 'crown' } } });
  assert.equal(pRes.status, 200);
  const me = await b.me();
  assert.equal(me.career.crown, true); assert.equal(me.season.round, 2); assert.equal(me.cosmetics.hat, 'crown');
  const mRes = await b.go('/api/match', { method: 'POST', body: { id: 'm-1', kind: 'league', mode: 'qualifier', venue: 'park', home_club: 'van', away_club: 'bus', home_goals: 3, away_goals: 1, turns: 18, winner: 0, side: 0, players: { home: 'You', away: 'CPU' }, stats: { home: { xg: 2.1 }, away: { xg: 0.9 } }, log: { v: 1, kicks: [] } } });
  assert.equal(mRes.status, 200);
  assert.equal(env.DB.db.prepare('SELECT count(*) as n FROM matches').get().n, 1);
  assert.equal(env.DB.db.prepare('SELECT count(*) as n FROM match_players').get().n, 1);
});

test('Match records and progress snapshots queue offline and flush when back online', async t => {
  const env = makeEnv(), b = browser(env), box = new Map(); let up = false;
  const put = { localStorage: { getItem: k => box.get(k) ?? null, setItem: (k, v) => box.set(k, v), removeItem: k => box.delete(k) }, location: new URL(`${ORIGIN}${BASE}/`), history: { replaceState: () => {} } };
  for (const [k, v] of Object.entries(put)) Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true });
  t.mock.method(globalThis, 'fetch', async (url, o = {}) => {
    if (!up) throw new TypeError('offline');
    return b.go(url.slice(BASE.length), { method: o.method, raw: o.body, headers: { ...o.headers } });
  });
  const { initProfile, recordMatch, syncProgress } = await import('../src/profile.js');
  await initProfile();
  recordMatch({ id: 'm-off-1', kind: 'league', mode: 'qualifier', venue: 'stadium', home_club: 'fourby', away_club: 'tr6', home_goals: 3, away_goals: 2, turns: 14, winner: 0, side: 0, stats: { home: { xg: 1.8 }, away: { xg: 1.2 } }, log: { v: 1, kicks: [] } });
  syncProgress({ career: { crown: false }, season: { club: 'fourby', stage: 'cup', round: 7 }, cosmetics: {} });
  syncProgress({ career: { crown: true }, season: { club: 'fourby', stage: 'done', round: 7 }, cosmetics: { crown: true } });
  assert.equal(JSON.parse(box.get('pcf_match_queue_v1')).length, 1);
  assert.equal(JSON.parse(box.get('pcf_progress_pending_v1')).season.stage, 'done');

  up = true;
  await initProfile();
  assert.equal(box.has('pcf_match_queue_v1'), false);
  assert.equal(box.has('pcf_progress_pending_v1'), false);
  assert.equal(env.DB.db.prepare('SELECT count(*) as n FROM matches').get().n, 1);
  const me = await b.me();
  assert.equal(me.season.stage, 'done');
  assert.equal(me.career.crown, true);
});
