'use strict';
// Private book search. The text of the books lives only in the database: never in this repository or in public/.
// Visitors get short excerpts. Uploading, listing and removing are for the owner (an admin account, or ADMIN_KEY).
const crypto = require('crypto');
const text = require('./book-text');
const meaning = require('./meaning');
const accounts = require('./accounts');
const { trConfig, makePipeline } = require('./tearing-room');
const { originAllowed, visitorKey, detectCrisis } = require('./clarity-core');

const PER_MINUTE = 10, PER_DAY = 40, ALL_PER_DAY = 3000, PER_CHUNK = 150, MAX_CHUNKS = 40, MAX_BOOKS = 100;
const HEADERS = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' };
const out = (status, json) => ({ status, headers: { ...HEADERS }, json });
const fail = (status, code, message) => out(status, { ok: false, error: { code, message } });
const parse = (s) => { try { return JSON.parse(s); } catch (_) { return null; } };
const sha = (s) => crypto.createHash('sha256').update(String(s)).digest();
let cache = null; // { ver, index }: kept between warm invocations so the books are not fetched for every question

async function loadIndex(run) {
  const [ver, flat] = await run([['GET', 'lib:ver'], ['HGETALL', 'lib:books']]);
  if (cache && cache.ver === ver) return cache.index;
  const list = [];
  for (let i = 0; i < (flat || []).length; i += 2) {
    const meta = parse(flat[i + 1]); if (!meta) continue;
    for (let n = 0; n < meta.chunks; n++) {
      const [raw] = await run([['GET', `lib:book:${flat[i]}:${n}`]]);
      (parse(raw) || []).forEach((p) => list.push({ b: meta.title, c: p.c, x: p.x, v: meaning.valid(p.v) ? meaning.unpack(p.v) : null }));
    }
  }
  cache = { ver, index: text.prepare(list) };
  return cache.index;
}

// The nearest passages, at most two from one book, as the same short excerpts.
function closest(list, v, limit) {
  const per = {};
  return list.filter((p) => p.v).map((p) => ({ p, s: meaning.near(v, p.v) })).filter((x) => x.s >= meaning.CLOSE).sort((a, b) => b.s - a.s)
    .filter((x) => { per[x.p.b] = (per[x.p.b] || 0) + 1; return per[x.p.b] <= 2; }).slice(0, limit)
    .map(({ p }) => ({ title: p.b, chapter: p.c, text: p.x.length > 400 ? p.x.slice(0, 400).replace(/\s+\S*$/, '') + '…' : p.x }));
}

async function handleBooks(req, deps = {}) {
  const env = deps.env || process.env, cfg = trConfig(env), headers = req.headers || {}, now = deps.now ? deps.now() : Date.now();
  if (req.method !== 'POST') return fail(405, 'method', 'Method not allowed.');
  if (!originAllowed(headers, cfg.base) || headers['x-clarity-client'] !== '1') return fail(403, 'forbidden', 'This request was not allowed.');
  if (!cfg.durable) return fail(503, 'not_open', 'Book search is not switched on.');
  const pipe = makePipeline(cfg, deps.fetchImpl || fetch);
  const run = async (cmds) => { const r = await pipe(cmds); if (r.some((x) => !x || x.error)) throw new Error('store_command_failed'); return r.map((x) => x.result); };
  const b = typeof req.body === 'string' ? parse(req.body) : req.body;
  if (!b || typeof b !== 'object') return fail(400, 'bad_request', 'That request could not be read.');
  const who = visitorKey(req.ip, cfg.base);
  try {
    // 'search' takes the words. 'meaning' takes only the numbers the visitor's own browser made from them.
    if (b.books === 'search' || b.books === 'meaning') {
      const byMeaning = b.books === 'meaning';
      const q = byMeaning ? '' : String(b.q || '').trim().slice(0, 600);
      if (byMeaning ? !meaning.valid(b.v) : (!q || detectCrisis(q))) return out(200, { ok: true, hits: [] });
      const day = new Date(now).toISOString().slice(0, 10), m = `lib:m:${Math.floor(now / 60000)}:${who}`, d = `lib:d:${day}:${who}`, g = `lib:g:${day}`;
      const [mm, , dd, , gg] = await run([['INCR', m], ['EXPIRE', m, 90], ['INCR', d], ['EXPIRE', d, 90000], ['INCR', g], ['EXPIRE', g, 90000]]);
      if (mm > PER_MINUTE || dd > PER_DAY || gg > ALL_PER_DAY) return fail(429, 'daily_limit', 'The book search limit has been reached. Please try again later.');
      const limit = b.mode === 'deep' ? 5 : (b.mode === 'quick' ? 2 : 3), index = await loadIndex(run);
      if (!byMeaning) return out(200, { ok: true, hits: text.search(index, q, limit, 400) });
      return out(200, { ok: true, ready: index.list.some((p) => p.v), hits: closest(index.list, meaning.unpack(b.v), limit) });
    }

    // Titles only, so visitors can see what the search covers.
    if (b.books === 'titles') {
      const [flat] = await run([['HGETALL', 'lib:books']]);
      const titles = [];
      for (let i = 1; i < (flat || []).length; i += 2) { const m = parse(flat[i]); if (m) titles.push(m.title); }
      return out(200, { ok: true, titles: titles.sort() });
    }

    // Everything below is for the owner.
    const key = String(env.ADMIN_KEY || '').trim(), given = headers['x-admin-key'];
    if (given) {
      const rl = `ad:rl:${Math.floor(now / 600000)}:${who}`;
      const [fails] = await run([['GET', rl]]);
      if (Number(fails) >= 10) return fail(429, 'burst', 'Too many wrong keys. Please wait ten minutes.');
      if (key.length < 32 || !crypto.timingSafeEqual(sha(given), sha(key))) { await run([['INCR', rl], ['EXPIRE', rl, 1200]]); return fail(401, 'auth', 'That key is not right.'); }
    } else if (!(await accounts.adminIdentity(headers, { cfg: accounts.accountsConfig(env), run, now: () => now }))) {
      return fail(401, 'signed_out', 'Sign in with an admin account, or use the admin key.');
    }
    if (b.books === 'list') {
      const [flat] = await run([['HGETALL', 'lib:books']]);
      const books = [];
      for (let i = 0; i < (flat || []).length; i += 2) { const m = parse(flat[i + 1]); if (m) books.push({ id: flat[i], title: m.title, passages: m.passages, at: m.at }); }
      return out(200, { ok: true, books });
    }
    const id = String(b.id || '');
    if (!/^[a-z0-9-]{1,60}$/.test(id)) return fail(400, 'bad_request', 'That book name could not be used.');
    if (b.books === 'chunk') {
      const n = Number(b.n), list = b.passages;
      if (!Number.isInteger(n) || n < 0 || n >= MAX_CHUNKS || !Array.isArray(list) || !list.length || list.length > PER_CHUNK) return fail(400, 'bad_request', 'That part of the book could not be read.');
      const clean = list.map((p) => ({ c: String((p && p.c) || '').slice(0, 200), x: String((p && p.x) || '').slice(0, 3000), ...(p && meaning.valid(p.v) ? { v: p.v } : {}) }));
      await run([['SET', `lib:book:${id}:${n}`, JSON.stringify(clean)]]);
      return out(200, { ok: true });
    }
    if (b.books === 'publish') {
      const chunks = Number(b.chunks), title = String(b.title || '').trim().slice(0, 120);
      if (!title || !Number.isInteger(chunks) || chunks < 1 || chunks > MAX_CHUNKS) return fail(400, 'bad_request', 'A title and at least one part are needed.');
      const [count, there] = await run([['HLEN', 'lib:books'], ['HGET', 'lib:books', id]]);
      if (!there && count >= MAX_BOOKS) return fail(400, 'full', 'The library is full.');
      const parts = await run(Array.from({ length: chunks }, (_, n) => ['GET', `lib:book:${id}:${n}`]));
      if (parts.some((p) => !p)) return fail(409, 'incomplete', 'Part of the book did not arrive. Please upload it again.');
      const passages = parts.reduce((t, p) => t + (parse(p) || []).length, 0);
      await run([['HSET', 'lib:books', id, JSON.stringify({ title, chunks, passages, at: new Date(now).toISOString() })], ['INCR', 'lib:ver']]);
      return out(200, { ok: true, passages });
    }
    if (b.books === 'remove') {
      await run([['HDEL', 'lib:books', id], ['DEL', ...Array.from({ length: MAX_CHUNKS }, (_, n) => `lib:book:${id}:${n}`)], ['INCR', 'lib:ver']]);
      return out(200, { ok: true });
    }
    return fail(400, 'bad_request', 'That request could not be read.');
  } catch (_) {
    console.log(JSON.stringify({ evt: 'books_error', action: String(b.books).slice(0, 10) }));
    return fail(502, 'store', 'The library could not be reached. Please try again.');
  }
}
module.exports = { handleBooks, PER_CHUNK, _reset: () => { cache = null; } };
