// Party Pixels game server: serves the site and relays room presence over WebSocket.
// Each room is a set of players; every player keeps one small JSON "presence" object
// (name, input, and for the host the game state). The server merges and forwards it.
//
// Optional environment variables:
//   PORT              port to listen on (Render sets this)
//   ADSENSE_CLIENT    your AdSense publisher id, like ca-pub-1234567890123456. When set, the
//                     AdSense script goes into every page (turn on Auto ads in AdSense) and
//                     /ads.txt is served. When unset, no ads and no ad scripts at all.
//   ADSENSE_SLOT      the id of one responsive display ad unit you create in AdSense (digits).
//                     Ads then appear in a few marked spots on the home page and below the
//                     Breach Line game, never on top of gameplay. Keep AdSense Auto ads off,
//                     or exclude /breach and /shiftlink, so nothing covers the games.
//   CONTACT_EMAIL     shown on the About and Privacy pages.
const http = require('http');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');
const { WebSocketServer } = require('ws');

const PORT = process.env.PORT || 3000;
const ADS = /^ca-pub-\d{10,20}$/.test(process.env.ADSENSE_CLIENT || '') ? process.env.ADSENSE_CLIENT : '';
const SLOT = ADS && /^\d{6,12}$/.test(process.env.ADSENSE_SLOT || '') ? process.env.ADSENSE_SLOT : '';
const CONTACT = /^[^\s@<>"']+@[^\s@<>"']+\.[a-z]{2,}$/i.test(process.env.CONTACT_EMAIL || '') ? process.env.CONTACT_EMAIL : '';
const MAX_PEERS = 8;          // per room
const MAX_PRESENCE = 6000;    // bytes of JSON per player
const ROOM_RE = /^[a-z0-9][a-z0-9_.-]{0,47}$/;
const GAMES = { paint: 6, boxes: 4, breach: 6, shift: 4 };   // public room size per game

/* ---------------- static files ---------------- */
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml; charset=utf-8' };
const ROUTES = {
  '/': 'index.html', '/index.html': 'index.html', '/paint': 'index.html', '/boxes': 'index.html',
  '/breach': 'breach.html', '/shiftlink': 'shiftlink.html',
  '/disco.js': 'disco.js', '/pp.js': 'pp.js', '/manifest.webmanifest': 'manifest.webmanifest',
  '/og.png': 'og.png', '/icon-192.png': 'icon-192.png', '/icon-512.png': 'icon-512.png'
};
const adTag = ADS ? `<meta name="pp-ad-client" content="${ADS}">${SLOT ? `<meta name="pp-ad-slot" content="${SLOT}">` : ''}<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${ADS}" crossorigin="anonymous"></script>` : '';
const cache = new Map();   // file -> {raw, gz, type}
function load(file) {
  if (cache.has(file)) return cache.get(file);
  const full = path.join(__dirname, 'public', file);
  if (!fs.existsSync(full)) return null;
  let raw = fs.readFileSync(full);
  const type = TYPES[path.extname(file)] || 'application/octet-stream';
  if (file.endsWith('.html')) raw = Buffer.from(raw.toString('utf8').replace('<!--ADS-->', adTag));
  const entry = { raw, type, gz: /text|javascript|json|xml/.test(type) ? zlib.gzipSync(raw) : null };
  cache.set(file, entry);
  return entry;
}
function send(req, res, status, entry, maxAge) {
  const headers = { 'content-type': entry.type, 'cache-control': maxAge ? `public, max-age=${maxAge}` : 'no-cache', 'x-content-type-options': 'nosniff', 'referrer-policy': 'strict-origin-when-cross-origin', 'vary': 'accept-encoding' };
  let body = entry.raw;
  if (entry.gz && /\bgzip\b/.test(req.headers['accept-encoding'] || '')) { body = entry.gz; headers['content-encoding'] = 'gzip'; }
  res.writeHead(status, headers); res.end(req.method === 'HEAD' ? undefined : body);
}
const text = (type, s) => ({ raw: Buffer.from(s), type: TYPES[type], gz: zlib.gzipSync(Buffer.from(s)) });
function origin(req) {
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost').split(',')[0].trim();
  const proto = String(req.headers['x-forwarded-proto'] || 'http').split(',')[0].trim() === 'https' ? 'https' : 'http';
  return /^[a-z0-9.-]+(:\d+)?$/i.test(host) ? `${proto}://${host}` : 'https://localhost';
}

/* ---------------- small pages ---------------- */
const page = (title, body) => `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title} · Party Pixels</title>
<meta name="description" content="${title} for Party Pixels, free browser multiplayer games.">${adTag}
<link href="https://fonts.googleapis.com/css2?family=Yatra+One&family=Poppins:wght@400;700&display=swap" rel="stylesheet">
<style>body{margin:0;background:#22081c;color:#fff1d6;font:16px/1.65 Poppins,system-ui,sans-serif}main{max-width:760px;margin:0 auto;padding:32px 20px 60px}h1,h2{font-family:"Yatra One",serif;font-weight:400;color:#ffd34d;line-height:1.1}h1{font-size:44px;text-shadow:3px 3px 0 #ff2e88}a{color:#ffd34d}header{background:#350d2b;border-bottom:4px solid #ffd34d;padding:14px 20px}header a{font-family:"Yatra One",serif;font-size:26px;text-decoration:none;text-shadow:3px 3px 0 #ff2e88}</style></head>
<body><header><a href="/">Party Pixels</a></header><main>${body}</main></body></html>`;
const contactLine = CONTACT ? `<p>Questions, feedback or a bug to report? Write to <a href="mailto:${CONTACT}">${CONTACT}</a>.</p>` : '';
const PAGES = {
  '/about': page('About', `<h1>About Party Pixels</h1>
<p>Party Pixels is a home for quick, original browser games you play together: open a room, send the link, and everyone joins from their own phone or laptop. No downloads and no accounts.</p>
<p>The games are Paint Rush (a real-time painting race), Breach Line (a 1v1 to 3v3 tactical team shooter), Box Claim (a dots-and-boxes duel) and Shiftlink (an alien-transformation city adventure you can play solo or with a crew of up to 4), all wrapped in an 80s filmi look with an original disco soundtrack.</p>
${contactLine}<p><a href="/privacy">Privacy policy</a></p>`),
  '/privacy': page('Privacy policy', `<h1>Privacy policy</h1>
<p>Last updated December 2026.</p>
<h2>What we keep</h2>
<p>There are no accounts. Your nickname, level, XP, streak, challenge progress and sound setting are saved only in your own browser (local storage). Clearing your browser data removes them.</p>
<h2>Multiplayer rooms</h2>
<p>When you join a room, the nickname you chose and your in-game moves are sent through our game server to the other players in that room, only while you are in it. Nothing from rooms is stored after everyone leaves.</p>
<h2>Advertising</h2>
<p>${ADS ? 'This site shows ads from Google AdSense. Google and its partners may use cookies or similar technologies to show ads based on your visits to this and other sites. You can turn off personalised ads in <a href="https://adssettings.google.com" rel="noopener">Google Ad Settings</a>, and learn more in <a href="https://policies.google.com/technologies/ads" rel="noopener">how Google uses data from partner sites</a>. Visitors in the EEA, UK and Switzerland are asked for consent first.' : 'The site does not currently show ads. If that changes, this section will explain how ad partners such as Google AdSense use cookies, and how to opt out.'}</p>
<h2>Hosting and fonts</h2>
<p>The site is hosted on Render, which keeps standard server logs. Fonts load from Google Fonts.</p>
<h2>Children</h2>
<p>The games are for a general audience and we do not knowingly collect personal information from children.</p>
${contactLine}`)
};

/* ---------------- rooms ---------------- */
const rooms = new Map(); // name -> Map(peerId -> {ws, presence})
function counts() {
  const games = Object.fromEntries(Object.keys(GAMES).map(g => [g, 0])); let total = 0;
  for (const [name, room] of rooms) { const g = name.split('-')[0]; if (g in games) { games[g] += room.size; total += room.size; } }
  return { games, total };
}
function quickRoom(game) {
  const cap = GAMES[game];
  for (let n = 1; n < 1000; n++) { const r = rooms.get(`${game}-pub${n}`); if (!r || r.size < cap) return `pub${n}`; }
  return 'pub1';
}

/* ---------------- http ---------------- */
const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  const p = url.pathname.replace(/\/+$/, '') || '/';
  if (p === '/healthz') { res.writeHead(200); return res.end('ok'); }
  if (p === '/api/stats') { res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }); return res.end(JSON.stringify(counts())); }
  if (p === '/api/quick') {
    const game = url.searchParams.get('game');
    if (!(game in GAMES)) { res.writeHead(400); return res.end('bad game'); }
    res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }); return res.end(JSON.stringify({ room: quickRoom(game) }));
  }
  if (p === '/ads.txt') {
    if (!ADS) { res.writeHead(404, { 'content-type': 'text/plain' }); return res.end('Not found'); }
    return send(req, res, 200, text('.txt', `google.com, ${ADS.replace('ca-', '')}, DIRECT, f08c47fec0942fa0\n`), 3600);
  }
  if (p === '/robots.txt') return send(req, res, 200, text('.txt', `User-agent: *\nAllow: /\nSitemap: ${origin(req)}/sitemap.xml\n`), 3600);
  if (p === '/sitemap.xml') {
    const o = origin(req);
    const urls = ['/', '/breach', '/paint', '/boxes', '/shiftlink', '/about', '/privacy'].map(u => `<url><loc>${o}${u}</loc></url>`).join('');
    return send(req, res, 200, text('.xml', `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls}</urlset>`), 3600);
  }
  if (PAGES[p]) return send(req, res, 200, text('.html', PAGES[p]), 0);
  const file = ROUTES[p];
  let entry = file && load(file);
  if (entry && entry.type.startsWith('text/html')) {
    const raw = Buffer.from(entry.raw.toString('utf8').replace(/content="\/og\.png"/g, `content="${origin(req)}/og.png"`));
    entry = { raw, type: entry.type, gz: zlib.gzipSync(raw) };
  }
  if (!entry) { res.writeHead(404, { 'content-type': 'text/html; charset=utf-8' }); return res.end(page('Not found', '<h1>Yeh scene film mein nahi hai</h1><p>This page does not exist. <a href="/">Back to the games</a>.</p>')); }
  send(req, res, 200, entry, entry.type === 'image/png' ? 86400 : 0);
});

/* ---------------- websocket ---------------- */
const BAD = /\b(fuck|shit|bitch|cunt|dick|nigg\w*|fag\w*|rape\w*|chut\w*|bhosd\w*|madarchod|behenchod|bc|mc|gandu|lund|randi|chod\w*)\b/gi;
const cleanNick = v => String(v).replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '').trim().slice(0, 14).replace(BAD, m => '*'.repeat(m.length)) || 'Player';
const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 16 * 1024 });
function sendWs(ws, msg) { if (ws.readyState === 1) ws.send(JSON.stringify(msg)); }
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
  let tokens = 120, last = Date.now();   // about 60 messages a second, bursts of 120

  sendWs(ws, { t: 'hello', you: id, peers: [...room].map(([pid, p]) => ({ peer: pid, presence: p.presence })) });
  broadcast(room, { t: 'p', peer: id, patch: {} }, id);

  ws.on('message', raw => {
    const now = Date.now(); tokens = Math.min(120, tokens + (now - last) * 0.06); last = now;
    if (tokens < 1) return; tokens--;
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (m && m.t === 'ping') return sendWs(ws, { t: 'pong' });   // lets a client notice a dead line quickly
    if (!m || m.t !== 'p' || !m.patch || typeof m.patch !== 'object' || Array.isArray(m.patch)) return;
    const next = { ...me.presence }, patch = {};
    for (const [k, v0] of Object.entries(m.patch)) {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
      const v = k === 'nick' && v0 !== null ? cleanNick(v0) : v0;
      patch[k] = v;
      if (v === null) delete next[k]; else next[k] = v;
    }
    if (JSON.stringify(next).length > MAX_PRESENCE) return;
    me.presence = next;
    broadcast(room, { t: 'p', peer: id, patch }, id);
    if (patch.nick !== undefined && patch.nick !== m.patch.nick) sendWs(ws, { t: 'p', peer: id, patch: { nick: patch.nick } });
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
}, 10000);   // a phone that vanished without closing is dropped within 20 seconds

server.listen(PORT, () => console.log(`Party Pixels on http://localhost:${PORT}${ADS ? ' (ads on)' : ''}`));
