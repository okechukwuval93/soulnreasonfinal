'use strict';
// Tiny in-memory stand-in for Upstash's REST /pipeline endpoint. Test and local-preview use only.
// createExec() gives the command engine on its own, for in-process tests; start() serves it over HTTP like Upstash.
const http = require('http');

function createExec(opts = {}) {
  const now = opts.now || Date.now;
  const kv = new Map(), hashes = new Map(), lists = new Map(), sets = new Map(), zsets = new Map(), exp = new Map(), calls = [];
  const stores = [kv, hashes, lists, sets, zsets];
  const drop = (k) => { let n = 0; for (const s of stores) if (s.delete(k)) n = 1; exp.delete(k); return n; };
  const live = (k) => { const e = exp.get(k); if (e && e <= now()) drop(k); };
  const has = (k) => { live(k); return stores.some((s) => s.has(k)); };
  const str = (k) => { live(k); return kv.has(k) ? String(kv.get(k)) : null; };
  const hash = (k, make) => { live(k); let h = hashes.get(k); if (!h && make) { h = new Map(); hashes.set(k, h); } return h || new Map(); };
  const list = (k, make) => { live(k); let l = lists.get(k); if (!l && make) { l = []; lists.set(k, l); } return l || []; };
  const set = (k, make) => { live(k); let s = sets.get(k); if (!s && make) { s = new Set(); sets.set(k, s); } return s || new Set(); };
  const zset = (k, make) => { live(k); let z = zsets.get(k); if (!z && make) { z = new Map(); zsets.set(k, z); } return z || new Map(); };
  const range = (len, a, b) => { let st = Number(a), en = Number(b); if (st < 0) st = Math.max(0, len + st); if (en < 0) en = len + en; return [st, Math.min(en, len - 1)]; };
  const exec = (c) => {
    const [cmd, ...a] = c; calls.push(c);
    switch (String(cmd).toUpperCase()) {
      case 'INCR': { const n = (Number(str(a[0])) || 0) + 1; kv.set(a[0], n); return { result: n }; }
      case 'DECR': { const n = (Number(str(a[0])) || 0) - 1; kv.set(a[0], n); return { result: n }; }
      case 'GET': return { result: str(a[0]) };
      case 'GETDEL': { const v = str(a[0]); drop(a[0]); return { result: v }; }
      case 'EXISTS': return { result: a.filter((k) => has(k)).length };
      case 'EXPIRE': { if (!has(a[0])) return { result: 0 }; exp.set(a[0], now() + Number(a[1]) * 1000); return { result: 1 }; }
      case 'TTL': { if (!has(a[0])) return { result: -2 }; const e = exp.get(a[0]); return { result: e ? Math.ceil((e - now()) / 1000) : -1 }; }
      case 'SET': {
        const up = a.map((x) => String(x).toUpperCase());
        if (up.includes('NX') && has(a[0])) return { result: null };
        drop(a[0]); kv.set(a[0], a[1]);
        const i = up.indexOf('EX'); if (i > 1) exp.set(a[0], now() + Number(a[i + 1]) * 1000);
        return { result: 'OK' };
      }
      case 'DEL': return { result: a.reduce((n, k) => n + (has(k) ? drop(k) : 0), 0) };
      case 'MGET': return { result: a.map((k) => str(k)) };
      case 'HGET': return { result: hash(a[0]).get(a[1]) || null };
      case 'HSET': { const h = hash(a[0], true); let n = 0; for (let i = 1; i < a.length; i += 2) { if (!h.has(a[i])) n++; h.set(a[i], a[i + 1]); } return { result: n }; }
      case 'HSETNX': { const h = hash(a[0], true); if (h.has(a[1])) return { result: 0 }; h.set(a[1], a[2]); return { result: 1 }; }
      case 'HMGET': { const h = hash(a[0]); return { result: a.slice(1).map((f) => h.get(f) || null) }; }
      case 'HDEL': { const h = hash(a[0]); return { result: a.slice(1).filter((f) => h.delete(f)).length }; }
      case 'HLEN': return { result: hash(a[0]).size };
      case 'HGETALL': return { result: [...hash(a[0])].flat() };
      case 'HSCAN': return { result: ['0', [...hash(a[0])].flat()] };
      case 'LPUSH': { const l = list(a[0], true); for (const v of a.slice(1)) l.unshift(v); return { result: l.length }; }
      case 'RPUSH': { const l = list(a[0], true); l.push(...a.slice(1)); return { result: l.length }; }
      case 'LLEN': return { result: list(a[0]).length };
      case 'LRANGE': { const l = list(a[0]); const [st, en] = range(l.length, a[1], a[2]); return { result: en < st ? [] : l.slice(st, en + 1) }; }
      case 'LTRIM': { const l = list(a[0]); if (!lists.has(a[0])) return { result: 'OK' }; const [st, en] = range(l.length, a[1], a[2]); lists.set(a[0], en < st ? [] : l.slice(st, en + 1)); return { result: 'OK' }; }
      case 'LREM': { const l = list(a[0]); const keep = l.filter((x) => x !== a[2]); if (lists.has(a[0])) lists.set(a[0], keep); return { result: l.length - keep.length }; }
      case 'SADD': { const s = set(a[0], true); let n = 0; for (const v of a.slice(1)) if (!s.has(v)) { s.add(v); n++; } return { result: n }; }
      case 'SREM': { const s = set(a[0]); return { result: a.slice(1).filter((v) => s.delete(v)).length }; }
      case 'SMEMBERS': return { result: [...set(a[0])] };
      case 'SCARD': return { result: set(a[0]).size };
      case 'SISMEMBER': return { result: set(a[0]).has(a[1]) ? 1 : 0 };
      case 'ZADD': { const z = zset(a[0], true); let n = 0; for (let i = 1; i < a.length; i += 2) { if (!z.has(a[i + 1])) n++; z.set(a[i + 1], Number(a[i])); } return { result: n }; }
      case 'ZREM': { const z = zset(a[0]); return { result: a.slice(1).filter((m) => z.delete(m)).length }; }
      case 'ZCARD': return { result: zset(a[0]).size };
      case 'ZREVRANGE': { const all = [...zset(a[0])].sort((x, y) => y[1] - x[1]).map((x) => x[0]); const [st, en] = range(all.length, a[1], a[2]); return { result: en < st ? [] : all.slice(st, en + 1) }; }
      case 'SCAN': { const all = [...kv.keys()].filter((k) => has(k)), from = Number(a[0]), pre = String(a[2]).replace(/\*$/, ''), step = 2; return { result: [String(from + step < all.length ? from + step : 0), all.slice(from, from + step).filter((k) => k.startsWith(pre))] }; }
      default: return { error: 'ERR unknown command' };
    }
  };
  // The same shape as accounts.makeRun: results only, and a store error throws.
  const run = async (commands) => { const out = commands.map(exec); if (out.some((x) => x.error)) throw new Error('store_command_failed'); return out.map((x) => x.result); };
  return { exec, run, kv, hashes, lists, sets, zsets, exp, calls };
}

function start(opts = {}) {
  const engine = createExec(opts);
  const state = { fail: false };
  const server = http.createServer((req, res) => {
    let raw = ''; req.on('data', (c) => (raw += c));
    req.on('end', () => {
      if (req.headers.authorization !== `Bearer ${opts.token || 'test-token'}`) { res.writeHead(401); return res.end('{}'); }
      if (state.fail) { res.writeHead(500); return res.end('{}'); }
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify(JSON.parse(raw).map(engine.exec)));
    });
  });
  return new Promise((r) => server.listen(opts.port || 0, '127.0.0.1', () => r({
    url: `http://127.0.0.1:${server.address().port}`, ...engine, state,
    close: () => new Promise((x) => { server.close(x); if (server.closeAllConnections) server.closeAllConnections(); }),
  })));
}
module.exports = { start, createExec };
