'use strict';
// Local harness: serves public/ and routes /api/* to the REAL handlers. Test use only.
const http = require('http'), fs = require('fs'), path = require('path');
const clarity = require("../api/clarity"), feedback = require("../api/clarity-feedback"), subscribe = require("../api/subscribe"), tearing = require("../api/tearing-room"), chat = require("../api/chat"), chatOps = require("../api/chat-ops"), testimony = require("../api/testimony");
const member = require('../api/member');
const admin = require('../api/admin');
const contribute = require('../api/contribute');
const sendDaily = require('../api/send-daily');
const PUB = path.join(__dirname, '..', 'public');
const vercel = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'vercel.json'), 'utf8'));
const GLOBAL_HEADERS = (vercel.headers.find((h) => h.source === '/(.*)') || { headers: [] }).headers;
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.wasm': 'application/wasm', '.css': 'text/css', '.jpg': 'image/jpeg', '.xml': 'application/xml', '.txt': 'text/plain', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.mp4': 'video/mp4' };
function start(port = 0) {
  const server = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x');
    for (const h of GLOBAL_HEADERS) res.setHeader(h.key, h.value);
    const wrap = (fn) => { let raw = ''; req.on('data', (c) => (raw += c)); req.on('end', () => {
      try { req.body = raw ? JSON.parse(raw) : undefined; } catch (_) { req.body = undefined; }
      res.status = (c) => { res.statusCode = c; return res; }; res.send = (b) => res.end(b); fn(req, res); }); };
    if (u.pathname === '/api/clarity') return wrap(clarity);
    if (u.pathname === '/api/clarity-feedback') return wrap(feedback);
    if (u.pathname === '/api/subscribe') { req.query = Object.fromEntries(u.searchParams); return wrap(subscribe); }
    if (u.pathname === '/api/tearing-room') return wrap(tearing);
    if (u.pathname === '/api/testimony') return wrap(testimony);
    if (u.pathname === '/api/chat') return wrap(chat);
    if (u.pathname === '/api/chat-ops') return wrap(chatOps);
    if (u.pathname === '/api/member') return wrap(member);
    if (u.pathname === '/api/admin') return wrap(admin);
    if (u.pathname === '/api/contribute') return wrap(contribute);
    if (u.pathname === '/api/send-daily') { req.query = Object.fromEntries(u.searchParams); return wrap(sendDaily); }
    if (u.pathname === '/support-the-movement') { res.statusCode = 308; res.setHeader('location', '/support-the-movement.html'); return res.end(); }
    if (u.pathname === '/_vercel/insights/script.js') { res.setHeader('content-type','text/javascript'); return res.end('/* stand-in for Vercel Web Analytics (served by Vercel in production) */'); }
    // The same redirects and rewrites Vercel applies (vercel.json), so the clean addresses are tested as they will be served.
    for (const r of vercel.redirects || []) { const re = new RegExp('^' + r.source.replace(/:(\w+)/g, '(?<$1>[^/]+)') + '$'), m = u.pathname.match(re); if (m) { res.statusCode = r.permanent ? 308 : 307; res.setHeader('location', r.destination.replace(/:(\w+)/g, (x, k) => m.groups[k])); return res.end(); } }
    for (const r of vercel.rewrites || []) if (u.pathname === r.source) u.pathname = r.destination;
    let f = u.pathname === '/' ? '/index.html' : u.pathname;
    const p = path.join(PUB, f);
    if (!p.startsWith(PUB) || !fs.existsSync(p)) { res.statusCode = 404; return res.end('nf'); }
    res.setHeader('content-type', types[path.extname(p)] || 'application/octet-stream');
    let body = fs.readFileSync(p);
    if (process.env.DEV_GZIP && /\.(html|css|js|json|svg)$/.test(p) && /gzip/.test(req.headers['accept-encoding'] || '')) { body = require('zlib').gzipSync(body, { level: 6 }); res.setHeader('content-encoding', 'gzip'); }  // mirrors Netlify/Vercel compression for speed tests
    res.end(body);
  });
  return new Promise((r) => server.listen(port, '127.0.0.1', () => r({ server, url: `http://127.0.0.1:${server.address().port}` })));
}
module.exports = { start };
