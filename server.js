/* Turbo City Rush : serveur multijoueur (salles + relais). Node >= 18, dépendance : ws */
const http = require('http');
const crypto = require('crypto');
const { WebSocketServer } = require('ws');

const PORT = process.env.PORT || 3000;
const MAXP = 8, MINP = 2;
const CD_MS = +process.env.CD_MS || 10000;               // compte à rebours de la salle d'attente
const ORIGINS = (process.env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean); // ex: https://toi.github.io
const MAX_ROOMS = 200;

const server = http.createServer((req, res) => {
  res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' });
  res.end('Turbo City Rush server OK\n');
});
const wss = new WebSocketServer({
  server,
  maxPayload: 64 * 1024,
  verifyClient: (info, cb) => {
    if (!ORIGINS.length) return cb(true);
    cb(ORIGINS.includes(info.origin), 403, 'origin');
  }
});

const rooms = new Map();
const uid = () => crypto.randomBytes(4).toString('hex');
const clean = s => String(s == null ? '' : s).replace(/[^A-Za-z0-9\u00C0-\u00FF _-]/g, '').trim().slice(0, 12);
const send = (ws, m) => { if (ws.readyState === 1) ws.send(JSON.stringify(m)); };
const toAll = (room, m, except) => { for (const p of room.players) if (p.id !== except) send(p.ws, m); };
const okArr = (d, n) => Array.isArray(d) && d.length <= n;

function newRoom(pref, game) {
  const set = { m: pref && pref.m === 2 ? 2 : 0, t: pref && Number.isInteger(pref.t) && pref.t >= 0 && pref.t <= 7 ? pref.t : 0, d: pref && Number.isInteger(pref.d) && pref.d >= 0 && pref.d <= 2 ? pref.d : 1, bots: 1 };
  const room = { id: uid(), game: game || 'race', players: [], set, phase: 'lobby', cdEnd: 0, lastCd: -2, auth: null };
  rooms.set(room.id, room);
  return room;
}
const cdLeft = r => r.phase === 'count' ? Math.max(0, Math.ceil((r.cdEnd - Date.now()) / 1000)) : null;
function pubRoom(room) {
  return { t: 'room', pl: room.players.map(p => ({ id: p.id, name: p.name, car: p.car })), set: room.set, cd: cdLeft(room) };
}
function pushRoom(room) { room.lastCd = cdLeft(room); toAll(room, pubRoom(room)); }
function recount(room) {
  if (room.phase === 'lobby' && room.players.length >= MINP) { room.phase = 'count'; room.cdEnd = Date.now() + CD_MS; }
  else if (room.phase === 'count' && room.players.length < MINP) { room.phase = 'lobby'; room.cdEnd = 0; }
  if (room.phase === 'count' && room.players.length >= MAXP) room.cdEnd = Math.min(room.cdEnd, Date.now() + 3000);
}
function launch(room) {
  room.phase = 'race';
  room.auth = room.players[0].id;
  toAll(room, {
    t: 'go',
    pl: room.players.map(p => ({ id: p.id, name: p.name, car: p.car })),
    set: room.set, seed: crypto.randomInt(1, 2147483647), night: Math.random() < 0.5, auth: room.auth
  });
}
function removePlayer(ws) {
  const room = ws.room; if (!room) return;
  const i = room.players.findIndex(p => p.ws === ws); if (i < 0) return;
  const [gone] = room.players.splice(i, 1); ws.room = null;
  if (!room.players.length) { rooms.delete(room.id); return; }
  if (room.phase === 'race') {
    toAll(room, { t: 'left', id: gone.id });
    if (room.auth === gone.id) { room.auth = room.players[0].id; toAll(room, { t: 'auth', id: room.auth }); }
  } else { recount(room); pushRoom(room); }
}

wss.on('connection', ws => {
  ws.isAlive = true; ws.room = null; ws.me = null; ws.n = 0; ws.win = Date.now();
  ws.on('pong', () => { ws.isAlive = true; });
  ws.on('message', raw => {
    const now = Date.now();
    if (now - ws.win > 1000) { ws.win = now; ws.n = 0; }
    if (++ws.n > 200) return;                       // anti-flood
    let m; try { m = JSON.parse(raw.toString()); } catch (e) { return; }
    if (!m || typeof m.t !== 'string') return;
    if (m.t === 'join') {
      if (ws.room) return;
      const game = m.game === 'tank' ? 'tank' : 'race';
      let room = null;
      for (const r of rooms.values()) if (r.game === game && (r.phase === 'lobby' || r.phase === 'count') && r.players.length < MAXP) { room = r; break; }
      if (!room) { if (rooms.size >= MAX_ROOMS) return send(ws, { t: 'busy' }); room = newRoom(m.pref, game); }
      let name = clean(m.name) || 'PILOTE', base = name, n = 2;
      while (room.players.some(p => p.name.toLowerCase() === name.toLowerCase())) name = base.slice(0, 10) + ' ' + (n++);
      const me = { id: uid(), ws, name, car: Number.isInteger(m.car) && m.car >= 0 && m.car < (game === 'tank' ? 32 : 16) ? m.car : 0 };
      ws.me = me; ws.room = room; room.players.push(me);
      send(ws, { t: 'hi', id: me.id });
      recount(room); pushRoom(room);
      return;
    }
    const room = ws.room, me = ws.me; if (!room || !me) return;
    const lobby = room.phase === 'lobby' || room.phase === 'count';
    if (m.t === 'set' && lobby) {
      if (room.game === 'tank') return;
      const v = m.v;
      if (m.k === 'm' && (v === 0 || v === 2)) room.set.m = v;
      else if (m.k === 't' && Number.isInteger(v) && v >= 0 && v <= 7) room.set.t = v;
      else if (m.k === 'd' && Number.isInteger(v) && v >= 0 && v <= 2) room.set.d = v;
      else if (m.k === 'bots' && (v === 0 || v === 1)) room.set.bots = v;
      else return;
      if (room.phase === 'count') room.cdEnd = Math.max(room.cdEnd, Date.now() + 5000);   // laisse le temps de voir le changement
      pushRoom(room);
    } else if (room.phase === 'race') {
      if (m.t === 's' && okArr(m.d, 16)) toAll(room, { t: 's', i: me.id, d: m.d }, me.id);
      else if (room.game === 'tank') {                // combat de tanks : tout le monde peut envoyer tirs et morts
        if (m.t === 'f' && okArr(m.d, 10)) toAll(room, { t: 'f', i: me.id, d: m.d }, me.id);
        else if (m.t === 'k') toAll(room, { t: 'k', i: me.id, by: String(m.by || '').slice(0, 16) }, me.id);
      } else if (room.auth === me.id) {
        if (m.t === 'b' && okArr(m.d, 25)) toAll(room, { t: 'b', d: m.d }, me.id);
        else if (m.t === 'k' && okArr(m.d, 16)) toAll(room, { t: 'k', d: m.d }, me.id);
        else if (m.t === 'f' && okArr(m.d, 10)) toAll(room, { t: 'f', d: m.d }, me.id);
        else if (m.t === 'kill') { const p = room.players.find(p => p.id === m.id); if (p) send(p.ws, { t: 'kill' }); }
      }
    }
  });
  ws.on('close', () => removePlayer(ws));
  ws.on('error', () => {});
});

setInterval(() => {                                   // compte à rebours des salles
  const now = Date.now();
  for (const room of rooms.values()) {
    if (room.phase !== 'count') continue;
    if (now >= room.cdEnd) launch(room);
    else if (cdLeft(room) !== room.lastCd) pushRoom(room);
  }
}, 250);
setInterval(() => {                                   // détecte les connexions mortes
  for (const ws of wss.clients) { if (!ws.isAlive) { ws.terminate(); continue; } ws.isAlive = false; ws.ping(); }
}, 25000);

server.listen(PORT, () => console.log('Turbo City Rush server sur le port ' + PORT));
