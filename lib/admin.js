'use strict';
// Owner's admin: read and manage what the site has stored. Deliberately conservative:
//  - Off unless ADMIN_KEY (32+ characters) AND a durable store exist.
//  - The key is checked on every request; ten wrong keys from one address locks it out for ten minutes.
//  - Never returns a member's reflections or progress: the privacy policy says nobody here reads them. Email and join date only.
//  - Logs the action and status only, never content, emails or references.
const crypto = require('crypto');
const { originAllowed, visitorKey } = require('./clarity-core');
const { trConfig, decrypt, makePipeline } = require('./tearing-room');
const { parseCounsellors } = require('./members');
const { getConfig } = require('./clarity-core');

const HEADERS = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' };
const respond = (status, json, extra = {}) => ({ status, json, headers: { ...HEADERS, ...extra } });
const fail = (status, code, message, extra) => respond(status, { ok: false, error: { code, message } }, extra);

const MIN_KEY = 32, PAGE = 50, MAX_FAILS = 10, MAX_SCANS = 40;
// Encrypted records: a queue of "REF|date|..." lines, one item per reference, and a hash of the ones marked handled.
const KINDS = {
  requests: { re: /^TR-[0-9A-F]{10}$/, queue: 'tr:queue', item: 'tr:req:', done: 'tr:done',
    show: (p, line) => ({ channel: p.channel || line[2] || '', name: p.name || '', email: p.email || '', previous: p.previous || '', access: p.access || '', times: p.times || '', text: p.description || '',
      category: p.category || '', source: p.source || '', path: p.path || '', flag: p.flag || '' }) },
  testimonies: { re: /^TM-[0-9A-F]{10}$/, queue: 'tm:queue', item: 'tm:item:', done: 'tm:done',
    show: (p) => ({ name: p.name || '', showAs: p.showAs || 'anonymous', email: p.email || '', country: p.country || '', issue: p.issue || '', text: p.story || '',
      publish: { name: publicName(p), country: p.country || '', issue: p.issue || '', story: p.story || '' } }) },
};
const publicName = (p) => (p.showAs === 'anonymous' || !p.name) ? 'Anonymous' : p.showAs === 'first' ? p.name.split(/\s+/)[0] : p.name;

function adminConfig(env) {
  const tr = trConfig(env), key = String(env.ADMIN_KEY || '').trim();
  // Who requests can be assigned to: the verified team in COUNSELLORS (set only by the owner, as an environment variable).
  return { tr, key, team: parseCounsellors(env.COUNSELLORS), open: key.length >= MIN_KEY && tr.durable };
}
const ASSIGN = 'tr:assign';
const sha = (s) => crypto.createHash('sha256').update(String(s)).digest();
const safeEq = (a, b) => crypto.timingSafeEqual(sha(a), sha(b));
const parse = (s) => { try { return JSON.parse(s); } catch (_) { return null; } };

async function listRecords(run, cfg, kind, offset) {
  const K = KINDS[kind];
  const [lines, total] = await run([['LRANGE', K.queue, offset, offset + PAGE - 1], ['LLEN', K.queue]]);
  if (!lines.length) return { items: [], next: null };
  const refs = lines.map((l) => l.split('|')[0]);
  const [raws, done, assigned] = await run([['MGET', ...refs.map((r) => K.item + r)], ['HMGET', K.done, ...refs], ['HMGET', kind === 'requests' ? ASSIGN : K.done, ...refs]]);
  const items = [], gone = [];
  lines.forEach((l, i) => {
    if (raws[i] == null) { gone.push(l); return; }      // deleted elsewhere (for example with the command-line script)
    const line = l.split('|'), base = { ref: refs[i], at: line[1] || '', handled: done[i] || null };
    if (kind === 'requests') {
      const a = parse(assigned[i]);
      base.assigned = a && a.email ? { name: a.name || '', email: a.email, at: a.at || '', onTeam: cfg.team.some((t) => t.email === a.email) } : null;
    }
    try { items.push({ ...base, ...K.show(decrypt(raws[i], cfg.tr.key), line) }); } catch (_) { items.push({ ...base, unreadable: true }); }
  });
  if (gone.length) await run(gone.flatMap((l) => [['LREM', K.queue, 0, l], ['HDEL', K.done, l.split('|')[0]], ...(kind === 'requests' ? [['HDEL', ASSIGN, l.split('|')[0]]] : [])]));
  const end = offset + lines.length;
  return { items, next: end < total ? end - gone.length : null };
}

async function removeRecord(run, kind, ref) {
  const K = KINDS[kind];
  const [lines] = await run([['LRANGE', K.queue, 0, -1]]);
  await run([['DEL', K.item + ref], ['HDEL', K.done, ref], ...(kind === 'requests' ? [['HDEL', ASSIGN, ref]] : []), ...lines.filter((l) => l.split('|')[0] === ref).map((l) => ['LREM', K.queue, 0, l])]);
}

// SCAN-style commands return uneven pages, so keep going until there is a screenful or nothing is left.
async function scan(run, command, take) {
  const items = []; let cursor = String(command.cursor || '0');
  for (let i = 0; i < MAX_SCANS; i++) {
    const [[next, batch]] = await run([command.build(cursor)]);
    cursor = String(next);
    items.push(...await take(batch));
    if (cursor === '0' || items.length >= PAGE) break;
  }
  return { items, next: cursor === '0' ? null : cursor };
}
const listSubscribers = (run, cursor) => scan(run, { cursor, build: (c) => ['HSCAN', 'sr:subs', c, 'COUNT', PAGE] }, async (flat) => {
  const out = [];
  for (let i = 0; i < flat.length; i += 2) { const r = parse(flat[i + 1]) || {}; out.push({ email: flat[i], lists: Array.isArray(r.lists) ? r.lists : [], at: r.t || '' }); }
  return out;
});
const listMembers = (run, cursor) => scan(run, { cursor, build: (c) => ['SCAN', c, 'MATCH', 'sr:m:*', 'COUNT', 500] }, async (keys) => {
  if (!keys.length) return [];
  const [raws] = await run([['MGET', ...keys]]);
  return raws.map(parse).filter((r) => r && r.email).map((r) => ({ email: r.email, at: r.created ? new Date(r.created).toISOString() : '' }));   // nothing else leaves the server
});
async function listFeedback(run, offset) {
  const [rows, total] = await run([['LRANGE', 'cd:feedback', offset, offset + PAGE - 1], ['LLEN', 'cd:feedback']]);
  const end = offset + rows.length;
  return { items: rows.map(parse).filter(Boolean).map((r) => ({ at: r.t || '', rating: r.rating, topic: r.topic || '', hadPlan: !!r.hadPlan, text: r.comment || '' })), next: rows.length && end < total ? end : null };
}

async function handleAdmin(req, deps = {}) {
  const env = deps.env || process.env, cfg = adminConfig(env), headers = req.headers || {};
  const now = deps.now ? deps.now() : Date.now();
  const log = deps.log || ((evt, f) => console.log(JSON.stringify({ evt, ...f })));
  if (req.method !== 'POST') return fail(405, 'method', 'Method not allowed.', { allow: 'POST' });
  if (!originAllowed(headers, cfg.tr.base) || headers['x-clarity-client'] !== '1') return fail(403, 'forbidden', 'This request was not allowed.');
  if (!cfg.open) return fail(503, 'not_open', 'The admin is not switched on. Set ADMIN_KEY (32 or more characters) and the Upstash keys, then redeploy.');
  const pipe = makePipeline(cfg.tr, deps.fetchImpl || fetch);
  const run = async (cmds) => { const r = await pipe(cmds); if (r.some((x) => !x || x.error)) throw new Error('store_command_failed'); return r.map((x) => x.result); };

  const b = typeof req.body === 'string' ? (req.body.length > 6000 ? null : parse(req.body)) : req.body;
  let action = '';
  try {
    const ak = `ad:rl:${Math.floor(now / 600000)}:${visitorKey(req.ip, cfg.tr.base)}`;
    const [fails] = await run([['GET', ak]]);
    if (Number(fails) >= MAX_FAILS) return fail(429, 'burst', 'Too many wrong keys. Please wait ten minutes.', { 'retry-after': '600' });
    if (!safeEq(headers['x-admin-key'] || '', cfg.key)) {
      await run([['INCR', ak], ['EXPIRE', ak, 1200]]);
      log('admin', { status: 401 });
      return fail(401, 'auth', 'That key is not right.');
    }
    if (!b || typeof b !== 'object') return fail(400, 'bad_request', 'That request could not be read.');
    action = ['summary', 'list', 'handled', 'delete', 'assign'].includes(b.action) ? b.action : '';
    const kind = String(b.kind || ''), K = Object.prototype.hasOwnProperty.call(KINDS, kind) ? KINDS[kind] : null;

    if (action === 'summary') {
      const [rq, rd, tq, td, subs, fb] = await run([['LLEN', 'tr:queue'], ['HLEN', 'tr:done'], ['LLEN', 'tm:queue'], ['HLEN', 'tm:done'], ['HLEN', 'sr:subs'], ['LLEN', 'cd:feedback']]);
      // What is switched on, so the dashboard can say what still needs setting up. Yes/no only: never the values.
      const setup = { intake: cfg.tr.open, key: !!cfg.tr.key, team: cfg.team.length, ai: !!getConfig(env).apiKey };
      return respond(200, { ok: true, canDecrypt: !!cfg.tr.key, team: cfg.team, setup, counts: { requests: Math.max(0, rq - rd), testimonies: Math.max(0, tq - td), subscribers: subs, feedback: fb, requestsAll: rq, testimoniesAll: tq } });
    }
    if (action === 'list') {
      if (K && !cfg.tr.key) return fail(503, 'no_key', 'These are encrypted. Set TEARING_ROOM_KEY to read them.');
      const offset = Math.max(0, parseInt(b.cursor, 10) || 0), cursor = /^\d{1,20}$/.test(String(b.cursor || '')) ? String(b.cursor) : '0';
      const page = K ? await listRecords(run, cfg, kind, offset)
        : kind === 'subscribers' ? await listSubscribers(run, cursor)
          : kind === 'members' ? await listMembers(run, cursor)
            : kind === 'feedback' ? await listFeedback(run, offset) : null;
      if (!page) return fail(400, 'bad_request', 'That request could not be read.');
      return respond(200, { ok: true, ...page });
    }
    const ref = String(b.ref || '');
    if (action === 'handled' && K && K.re.test(ref)) {
      if (b.on === true) {
        const [there] = await run([['GET', K.item + ref]]);
        if (there == null) return fail(404, 'gone', 'That one has already been deleted.');
      }
      const at = new Date(now).toISOString();
      await run([b.on === true ? ['HSET', K.done, ref, at] : ['HDEL', K.done, ref]]);
      log('admin', { status: 200, action, kind });
      return respond(200, { ok: true, handled: b.on === true ? at : null });
    }
    if (action === 'assign' && kind === 'requests' && K.re.test(ref)) {
      const to = String(b.to || '').trim().toLowerCase();
      if (!to) {
        await run([['HDEL', ASSIGN, ref]]);
        log('admin', { status: 200, action, kind });
        return respond(200, { ok: true, assigned: null });
      }
      const person = cfg.team.find((t) => t.email === to);
      if (!person) return fail(400, 'not_on_team', 'Requests can only be assigned to someone on the verified team list (COUNSELLORS).');
      const [there] = await run([['GET', K.item + ref]]);
      if (there == null) return fail(404, 'gone', 'That one has already been deleted.');
      const assigned = { name: person.name, email: person.email, at: new Date(now).toISOString() };
      await run([['HSET', ASSIGN, ref, JSON.stringify(assigned)]]);
      log('admin', { status: 200, action, kind });   // never who, or which request
      return respond(200, { ok: true, assigned: { ...assigned, onTeam: true } });
    }
    if (action === 'delete' && K && K.re.test(ref)) {
      await removeRecord(run, kind, ref);
      log('admin', { status: 200, action, kind });
      return respond(200, { ok: true });
    }
    if (action === 'delete' && kind === 'subscribers' && ref && ref.length <= 254) {
      await run([['HDEL', 'sr:subs', ref]]);
      log('admin', { status: 200, action, kind });
      return respond(200, { ok: true });
    }
    return fail(400, 'bad_request', 'That request could not be read.');
  } catch (e) {
    log('admin', { status: 503, action, reason: String(e && e.message).slice(0, 40) });
    return fail(503, 'unavailable', action === 'delete' || action === 'handled' || action === 'assign' ? 'That may not have been saved. Refresh and check before trying again.' : 'We could not reach the database just now. Please try again.');
  }
}

module.exports = { handleAdmin, adminConfig };
