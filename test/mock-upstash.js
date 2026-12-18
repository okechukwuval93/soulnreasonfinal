'use strict';
// Tiny in-memory stand-in for Upstash's REST /pipeline endpoint. Test use only.
const http = require('http');
function start() {
  const kv = new Map(), hashes = new Map(), lists = new Map(), calls = [];
  const exec = (c) => {
    const [cmd, ...a] = c; calls.push(c);
    switch (String(cmd).toUpperCase()) {
      case 'INCR': { const n = (Number(kv.get(a[0])) || 0) + 1; kv.set(a[0], n); return { result: n }; }
      case 'DECR': { const n = (Number(kv.get(a[0])) || 0) - 1; kv.set(a[0], n); return { result: n }; }
      case 'GET': return { result: kv.has(a[0]) ? String(kv.get(a[0])) : null };
      case 'GETDEL': { const v = kv.has(a[0]) ? String(kv.get(a[0])) : null; kv.delete(a[0]); return { result: v }; }
      case 'EXPIRE': return { result: 1 };
      case 'HGET': return { result: (hashes.get(a[0]) || new Map()).get(a[1]) || null };
      case 'HSET': { const h = hashes.get(a[0]) || new Map(); h.set(a[1], a[2]); hashes.set(a[0], h); return { result: 1 }; }
      case 'LPUSH': { const l = lists.get(a[0]) || []; l.unshift(a[1]); lists.set(a[0], l); return { result: l.length }; }
      case 'SET': { if (a.includes('NX') && kv.has(a[0])) return { result: null }; kv.set(a[0], a[1]); return { result: 'OK' }; }
      case 'DEL': { kv.delete(a[0]); lists.delete(a[0]); return { result: 1 }; }
      case 'RPUSH': { const l = lists.get(a[0]) || []; l.push(a[1]); lists.set(a[0], l); return { result: l.length }; }
      case 'LLEN': return { result: (lists.get(a[0]) || []).length };
      case 'LRANGE': { const l = lists.get(a[0]) || []; const st = Number(a[1]), en = Number(a[2]); return { result: l.slice(st, en < 0 ? l.length + en + 1 : en + 1) }; }
      case 'LTRIM': return { result: 'OK' };
      case 'LREM': { const l = lists.get(a[0]) || []; const keep = l.filter((x) => x !== a[2]); lists.set(a[0], keep); return { result: l.length - keep.length }; }
      case 'MGET': return { result: a.map((k) => (kv.has(k) ? String(kv.get(k)) : null)) };
      case 'HMGET': { const h = hashes.get(a[0]) || new Map(); return { result: a.slice(1).map((f) => h.get(f) || null) }; }
      case 'HDEL': { const h = hashes.get(a[0]) || new Map(); return { result: h.delete(a[1]) ? 1 : 0 }; }
      case 'HLEN': return { result: (hashes.get(a[0]) || new Map()).size };
      case 'HSCAN': return { result: ['0', [...(hashes.get(a[0]) || new Map())].flat()] };
      case 'SCAN': { const all = [...kv.keys()], from = Number(a[0]), pre = String(a[2]).replace(/\*$/, ''), step = 2; return { result: [String(from + step < all.length ? from + step : 0), all.slice(from, from + step).filter((k) => k.startsWith(pre))] }; }
      default: return { error: 'ERR unknown command' };
    }
  };
  const state = { fail: false };
  const server = http.createServer((req, res) => {
    let raw = ''; req.on('data', (c) => (raw += c));
    req.on('end', () => {
      if (req.headers.authorization !== 'Bearer test-token') { res.writeHead(401); return res.end('{}'); }
      if (state.fail) { res.writeHead(500); return res.end('{}'); }
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify(JSON.parse(raw).map(exec)));
    });
  });
  return new Promise((r) => server.listen(0, '127.0.0.1', () => r({
    url: `http://127.0.0.1:${server.address().port}`, kv, hashes, lists, calls, state,
    close: () => new Promise((x) => { server.close(x); if (server.closeAllConnections) server.closeAllConnections(); }),
  })));
}
module.exports = { start };
