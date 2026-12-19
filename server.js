// Party Pixels game server: serves the site and relays room presence over WebSocket.
// Each room is a set of players; every player keeps one small JSON "presence" object
// (name, input, and for the host the game state). The server merges and forwards it.
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { WebSocketServer } = require('ws');

const PORT = process.env.PORT || 3000;
const MAX_PEERS = 8;          // per room
const MAX_PRESENCE = 6000;    // bytes of JSON per player
const ROOM_RE = /^[a-z0-9][a-z0-9_.-]{0,47}$/;

const FILES = {
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/index.html': ['index.html', 'text/html; charset=utf-8'],
  '/breach': ['breach.html', 'text/html; charset=utf-8'],
  '/shiftlink': ['shiftlink.html', 'text/html; charset=utf-8'],
  '/disco.js': ['disco.js', 'text/javascript; charset=utf-8'],
};

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname === '/healthz') { res.writeHead(200); return res.end('ok'); }
  const f = FILES[url.pathname];
  if (!f) { res.writeHead(404, { 'content-type': 'text/plain' }); return res.end('Not found'); }
  fs.readFile(path.join(__dirname, 'public', f[0]), (err, buf) => {
    if (err) { res.writeHead(500); return res.end('Error'); }
    res.writeHead(200, { 'content-type': f[1], 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff' });
    res.end(buf);
  });
});

const rooms = new Map(); // name -> Map(peerId -> {ws, presence})
const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 16 * 1024 });

function send(ws, msg) { if (ws.readyState === 1) ws.send(JSON.stringify(msg)); }
function broadcast(room, msg, except) {
  const s = JSON.stringify(msg);
  for (const [id, p] of room) if (id !== except && p.ws.readyState === 1) p.ws.send(s);
}

wss.on('connection', (ws, req) => {
  const name = new URL(req.url, 'http://x').searchParams.get('room') || '';
  if (!ROOM_RE.test(name)) return ws.close(1008, 'bad room');
  let room = rooms.get(name);
  if (!room) rooms.set(name, room = new Map());
  if (room.size >= MAX_PEERS) return ws.close(1013, 'room full');

  const id = crypto.randomBytes(8).toString('hex');
  const me = { ws, presence: {} };
  room.set(id, me);
  ws.isAlive = true;
  ws.on('pong', () => { ws.isAlive = true; });

  send(ws, { t: 'hello', you: id, peers: [...room].map(([pid, p]) => ({ peer: pid, presence: p.presence })) });
  broadcast(room, { t: 'p', peer: id, patch: {} }, id);

  ws.on('message', raw => {
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (!m || m.t !== 'p' || !m.patch || typeof m.patch !== 'object' || Array.isArray(m.patch)) return;
    const next = { ...me.presence };
    for (const [k, v] of Object.entries(m.patch)) {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
      if (v === null) delete next[k]; else next[k] = v;
    }
    if (JSON.stringify(next).length > MAX_PRESENCE) return;
    me.presence = next;
    broadcast(room, { t: 'p', peer: id, patch: m.patch }, id);
  });

  ws.on('close', () => {
    room.delete(id);
    broadcast(room, { t: 'left', peer: id });
    if (!room.size) rooms.delete(name);
  });
});

setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.isAlive) { ws.terminate(); continue; }
    ws.isAlive = false; ws.ping();
  }
}, 30000);

server.listen(PORT, () => console.log(`Party Pixels on http://localhost:${PORT}`));
