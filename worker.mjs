// Cloudflare version of server.mjs: same rooms, running in one Durable Object.
import { DurableObject } from 'cloudflare:workers';
import { newClient, handleMsg, dropClient, dropQuiet } from './rooms.mjs';
import { handleAccounts, isAccountPath } from './accounts.mjs';

const MAX_PLAYERS = 200;
const MAX_MESSAGE = 64 * 1024;
const MAX_PER_SECOND = 30;

export class Rooms extends DurableObject {
  online = 0;

  fetch() {
    if (this.online >= MAX_PLAYERS) return new Response('Server is full', { status: 503 });
    const { 0: browser, 1: socket } = new WebSocketPair();
    socket.accept();
    if (!this.online++) this.sweep = setInterval(dropQuiet, 5000);
    const client = newClient({ send: msg => { try { socket.send(JSON.stringify(msg)); } catch {} }, close: () => { try { socket.close(); } catch {} close(); } });
    let open = true, second = 0, count = 0;
    const close = () => { if (!open) return; open = false; if (!--this.online) clearInterval(this.sweep); dropClient(client); };
    socket.addEventListener('message', e => {
      const now = Math.floor(Date.now() / 1000);
      if (now !== second) { second = now; count = 0; }
      if (++count > MAX_PER_SECOND || typeof e.data !== 'string' || e.data.length > MAX_MESSAGE) { socket.close(1008); close(); return; }
      try { handleMsg(client, JSON.parse(e.data)); } catch {}
    });
    socket.addEventListener('close', () => { try { socket.close(); } catch {} close(); });
    socket.addEventListener('error', close);
    return new Response(null, { status: 101, webSocket: browser });
  }
}

export default {
  fetch(req, env) {
    const url = new URL(req.url), { pathname } = url;
    if (url.hostname === 'games.10dog.com' || pathname.startsWith('/proper-car-footy')) {
      const tail = pathname.replace(/^\/proper-car-footy\/?/, '');
      return Response.redirect(`https://10dog.com/games/carfooty/${tail}${url.search}`, 301);
    }
    if (isAccountPath(pathname)) return handleAccounts(req, env);
    if (pathname !== '/games/carfooty/ws') return env.ASSETS.fetch(req);
    if (req.headers.get('Upgrade') !== 'websocket') return new Response('Not found', { status: 404 });
    // One Durable Object per room code, scoped to the published version so updates never land on old room code.
    const room = (url.searchParams.get('room') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
    return env.ROOMS.get(env.ROOMS.idFromName(room ? `${env.VERSION.id}:${room}` : env.VERSION.id)).fetch(req);
  },
};
