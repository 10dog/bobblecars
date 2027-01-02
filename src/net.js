// Lightweight WebSocket client for Proper Car Football online rooms.
const HOLD = 60000;     // the room keeps a dropped player's seat this long
const BEAT = 5000;      // between pings. Two missed foreground intervals (~10s) means the line is dead
const WAKE_DEADLINE = 2500; // wake-up ping deadline when returning to foreground or coming back online
const PATIENCE = 8000;  // the longest wait for a connection, or for an answer to a rejoin
const STALE = 180000;   // a saved seat this old is gone. It is saved again on every beat, at worst once a minute in a hidden tab
const KEY = 'headknockRoom', OPEN = 1, ROOM_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const newCode = () => { let s = ''; const b = crypto.getRandomValues(new Uint8Array(4)); for (let i = 0; i < 4; i++) s += ROOM_CHARS[b[i] % ROOM_CHARS.length]; return s; };

export class Net {
  // env can stand in for the browser's WebSocket, location, sessionStorage, localStorage, document and window in tests.
  constructor(onEvent, env = {}) {
    this.onEvent = onEvent;
    this.env = env;
    this.ws = null;
    this.id = null;
    this.token = null;
    this.room = null;
    this.beat = null;
    this.wakeTimer = null;
    this.wakeSleep = null;
    this.away = null;     // set while getting back into a room after losing the connection
    this.held = null;     // a resume message waiting for the room view that comes right behind it
    this.verdict = null;  // settles the rejoin being tried
    const doc = env.document || globalThis.document;
    const win = env.window || globalThis.window;
    this._doc = doc;
    this._win = win;
    this._onWake = () => this.wake();
    doc?.addEventListener?.('visibilitychange', this._onWake);
    win?.addEventListener?.('focus', this._onWake);
    win?.addEventListener?.('online', this._onWake);
  }

  destroy() {
    this._doc?.removeEventListener?.('visibilitychange', this._onWake);
    this._win?.removeEventListener?.('focus', this._onWake);
    this._win?.removeEventListener?.('online', this._onWake);
    this.quit();
  }

  isHidden() { return !!(this.env.document || globalThis.document)?.hidden; }

  wake() {
    if (this.isHidden()) return;
    if (this.wakeSleep) { const fn = this.wakeSleep; this.wakeSleep = null; fn(); }
    const ws = this.ws;
    if (ws?.readyState === OPEN && !this.away) {
      this.raw({ type: 'ping' });
      clearTimeout(this.wakeTimer);
      this.wakeTimer = setTimeout(() => {
        this.wakeTimer = null;
        if (this.ws === ws && !this.isHidden()) this.lost(ws);
      }, WAKE_DEADLINE);
    }
  }

  resync() {
    if (!this.room || !this.token || this.away || this.ws?.readyState !== OPEN) return false;
    this.raw({ type: 'rejoin', code: this.room.code, token: this.token });
    return true;
  }

  get online() { return !!this.room; } // stays true while reconnecting
  get reconnecting() { return !!this.away; }
  get me() { return this.room?.players?.find(p => p.id === this.id) || null; }
  get side() { return this.me ? this.me.seat : -1; }
  get isHost() { return !!(this.room && this.room.host === this.id); }

  connect(roomCode = '') {
    const clean = String(roomCode || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
    if (this.ws?.readyState === OPEN && this.wsRoom === clean) return Promise.resolve();
    this.hangUp();
    this.wsRoom = clean;
    return new Promise((resolve, reject) => {
      const Socket = this.env.WebSocket || globalThis.WebSocket, at = this.env.location || globalThis.location;
      const ws = new Socket(`${at.protocol === 'https:' ? 'wss:' : 'ws:'}//${at.host}${at.pathname.replace(/[^/]*$/, '')}ws${clean ? `?room=${clean}` : ''}`);
      this.ws = ws;
      const fail = () => { clearTimeout(limit); if (this.ws === ws) this.hangUp(); reject(new Error('Could not connect to server')); };
      const limit = setTimeout(fail, PATIENCE);
      let up = false;
      ws.onopen = () => {
        if (this.ws !== ws) return;
        up = true; clearTimeout(limit);
        let quiet = 0;
        this.beat = setInterval(() => {
          if (this.isHidden()) { this.raw({ type: 'ping' }); return; }
          if (++quiet >= 2) this.lost(ws); else this.raw({ type: 'ping' });
        }, BEAT);
        ws.onmessage = e => {
          if (this.ws !== ws) return;
          quiet = 0;
          clearTimeout(this.wakeTimer);
          this.wakeTimer = null;
          let msg;
          try { msg = JSON.parse(e.data); } catch { return; }
          this.hear(msg);
        };
        resolve();
      };
      ws.onerror = () => { if (!up) fail(); };
      ws.onclose = () => { if (up) this.lost(ws); else fail(); };
    });
  }

  hear(msg) {
    const { type } = msg;
    if (type === 'pong') { this.remember(); return; }
    if (type === 'you') { this.id = msg.id; this.token = msg.token || null; return; }
    if (type === 'rejoin_failed') {
      if (this.verdict) { this.verdict(msg.live ? 'live' : 'no'); return; }
      if (this.room && !this.away) { this.forget(); this.quit({ type: 'disconnected', text: msg.text }); }
      return;
    }
    if (type === 'resume') { this.held = msg; return; } // side, isHost and online only make sense once the room is in
    if (type === 'replaced') { this.forget(true); this.quit({ type: 'disconnected', text: 'This match was opened in another tab' }); return; }
    if (type === 'room') {
      const { held } = this;
      this.room = msg; this.held = this.away = null;
      this.remember();
      this.verdict?.('in');
      if (held) this.onEvent(held);
    }
    this.onEvent(msg);
  }

  // The connection went without us asking.
  lost(ws) {
    if (this.ws !== ws) return;
    this.hangUp();
    if (!this.room || this.away) return; // recover() is already on it
    if (this.token) this.recover(); else this.quit({ type: 'disconnected' });
  }

  async recover() {
    const away = this.away = { until: Date.now() + HOLD }, seat = { code: this.room.code, token: this.token };
    this.onEvent({ type: 'reconnecting' });
    for (let wait = 500; this.away === away; wait = Math.min(wait * 2, 5000)) {
      const got = await this.rejoin(seat), left = away.until - Date.now();
      if (this.away !== away) return; // back in, or left for good
      if (got === 'no' || left <= 0) { this.forget(); this.quit({ type: 'disconnected' }); return; }
      await new Promise(done => {
        const t = setTimeout(() => { this.wakeSleep = null; done(); }, Math.min(wait, left));
        this.wakeSleep = () => { clearTimeout(t); done(); };
      });
    }
  }

  // Asks for our seat back: 'in', 'no' (it is gone), 'live' (another tab has it) or 'gone' (no answer).
  async rejoin({ code, token, soft }) {
    try { await this.connect(code); } catch { return 'gone'; }
    return new Promise(done => {
      const limit = setTimeout(() => this.hangUp(), PATIENCE);
      this.verdict = v => { clearTimeout(limit); this.verdict = null; done(v); };
      this.raw({ type: 'rejoin', code, token, ...(soft ? { soft } : {}) });
    });
  }

  raw(msg) { if (this.ws?.readyState === OPEN) this.ws.send(JSON.stringify(msg)); }
  send(msg) { if (!this.away) this.raw(msg); }

  hangUp() {
    const { ws } = this;
    this.ws = this.held = null;
    clearInterval(this.beat);
    clearTimeout(this.wakeTimer);
    this.wakeTimer = null;
    this.verdict?.('gone');
    try { ws?.close(); } catch {}
  }

  quit(news = null) {
    this.room = this.away = this.token = null;
    if (this.wakeSleep) { const fn = this.wakeSleep; this.wakeSleep = null; fn(); }
    this.hangUp();
    if (news) this.onEvent(news);
  }

  async create(name, club, mode, pool = null, venue = 'stadium') {
    if (this.away) this.quit();
    const code = newCode();
    await this.connect(code);
    this.send({ type: 'create', code, name, club, mode, pool, venue });
  }

  async join(code, name, club) {
    if (this.away) this.quit();
    await this.connect(code);
    this.send({ type: 'join', code, name, club });
  }

  // Closing a socket still delivers what was sent before it, so the room hears this first.
  leave() {
    this.raw({ type: 'leave' });
    this.forget();
    this.quit();
  }

  // --- Getting back in after a refresh ---
  // The seat is kept per tab, so two tabs never fight over one. The shared copy is for a tab that was closed and opened again.
  store(kind) { try { return this.env[kind] || globalThis[kind] || null; } catch { return null; } }
  read(kind) {
    try {
      const got = JSON.parse(this.store(kind).getItem(KEY));
      return got.code && got.token && Math.abs(Date.now() - got.t) < STALE ? got : null;
    } catch { return null; }
  }
  remember() {
    if (!this.room || !this.token) return;
    const data = JSON.stringify({ code: this.room.code, token: this.token, t: Date.now() });
    for (const kind of ['sessionStorage', 'localStorage']) try { this.store(kind).setItem(KEY, data); } catch {}
  }
  forget(tabOnly = false, token = this.token) {
    for (const kind of tabOnly ? ['sessionStorage'] : ['sessionStorage', 'localStorage']) {
      if (kind === 'localStorage' && this.read(kind)?.token !== token) continue; // another tab's seat
      try { this.store(kind).removeItem(KEY); } catch {}
    }
  }
  seat() {
    const mine = this.read('sessionStorage'), shared = mine || this.read('localStorage');
    return shared && { code: shared.code, token: shared.token, soft: !mine };
  }

  saved() { const seat = this.seat(); return seat && { code: seat.code }; }

  // Takes the saved seat back. True once we are in, with resume and room already passed on. Never throws.
  async resume() {
    if (this.room) return true;
    const seat = this.seat();
    if (!seat) return false;
    const got = await this.rejoin(seat);
    if (got === 'in') return true;
    if (got === 'no') this.forget(false, seat.token);
    if (got !== 'gone') this.hangUp();
    return false;
  }
}
