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
const accounts = require('./accounts');
const treasury = require('./treasury');
const campaign = require('./campaign');
const broadcast = require('./broadcast');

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
  // Two ways in: an account with the admin role (OWNER_EMAILS, or promoted by another admin), or ADMIN_KEY as a break-glass key.
  return { tr, key, team: parseCounsellors(env.COUNSELLORS), open: tr.durable, keyOn: key.length >= MIN_KEY };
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
  if (!cfg.open) return fail(503, 'not_open', 'The admin is not switched on. Set the Upstash keys, then OWNER_EMAILS or ADMIN_KEY (32 or more characters), and redeploy.');
  const pipe = makePipeline(cfg.tr, deps.fetchImpl || fetch);
  const run = async (cmds) => { const r = await pipe(cmds); if (r.some((x) => !x || x.error)) throw new Error('store_command_failed'); return r.map((x) => x.result); };

  const b = typeof req.body === 'string' ? (req.body.length > 12000 ? null : parse(req.body)) : req.body;
  let action = '', actor = null;
  const acfg = accounts.accountsConfig(env);
  try {
    // An admin account first (no key needed), then the key.
    const viaAccount = headers['x-admin-key'] ? null : await accounts.adminIdentity(headers, { cfg: acfg, run, now: () => now });
    if (viaAccount) actor = { id: viaAccount.id, username: viaAccount.username, name: viaAccount.name, cookie: viaAccount.cookie, via: 'account' };
    else {
      const ak = `ad:rl:${Math.floor(now / 600000)}:${visitorKey(req.ip, cfg.tr.base)}`;
      const [fails] = await run([['GET', ak]]);
      if (Number(fails) >= MAX_FAILS) return fail(429, 'burst', 'Too many wrong keys. Please wait ten minutes.', { 'retry-after': '600' });
      if (!headers['x-admin-key']) return fail(401, 'signed_out', 'Sign in with an admin account, or use the admin key.', null);
      if (!cfg.keyOn || !safeEq(headers['x-admin-key'] || '', cfg.key)) {
        await run([['INCR', ak], ['EXPIRE', ak, 1200]]);
        log('admin', { status: 401 });
        return fail(401, 'auth', cfg.keyOn ? 'That key is not right.' : 'The admin key is not switched on. Sign in with an admin account.');
      }
      actor = { via: 'key' };
    }
    const by = actor.username ? `@${actor.username}` : 'admin key';
    const ok = (json) => respond(200, { ok: true, ...json }, actor.cookie || {});
    if (!b || typeof b !== 'object') return fail(400, 'bad_request', 'That request could not be read.');
    if (['accounts', 'audit', 'account_role', 'account_status', 'account_revoke', 'account_decline'].includes(b.action)) {
      action = b.action;
      const out = await accounts.adminAccounts(run, acfg, actor, b, now);
      if (out.error) return fail(...out.error);
      log('admin', { status: 200, action });
      return ok(out);
    }
    if (/^treasury_[a-z_]+$/.test(String(b.action || ''))) {       // Contributions & Crypto Treasury (lib/treasury.js)
      action = b.action;
      const out = await treasury.handleAdmin(run, actor, b, { env, now, fetchImpl: deps.fetchImpl, chainFetch: deps.chainFetch, cfg: deps.treasuryCfg });
      if (out.error) return fail(...out.error);
      log('admin', { status: 200, action });
      return ok(out);
    }
    if (/^campaign_[a-z]+$/.test(String(b.action || ''))) {          // dated campaigns, such as Happy New Year 2027 (lib/campaign.js)
      action = b.action;
      const out = await campaign.handleAdmin(run, actor, b, { env, now, fetchImpl: deps.fetchImpl, sleep: deps.sleep });
      if (out.error) return fail(...out.error);
      if (action !== 'campaign_summary') await accounts.audit(run, now, by, action === 'campaign_test' ? 'campaign_test_sent' : 'campaign_send_resumed', String(b.id || 'ny2027'));
      log('admin', { status: 200, action });
      return ok(out);
    }
    if (/^mail_[a-z]+$/.test(String(b.action || ''))) {              // write-and-send to the news list (lib/broadcast.js)
      action = b.action;
      const out = await broadcast.handleAdmin(run, actor, b, { env, now, fetchImpl: deps.fetchImpl, sleep: deps.sleep });
      if (out.error) return fail(...out.error);
      if (action !== 'mail_summary') await accounts.audit(run, now, by, action === 'mail_test' ? 'mail_test_sent' : 'mail_sent', '');
      log('admin', { status: 200, action });
      return ok(out);
    }
    cfg.team = await accounts.staffList(run, acfg);
    action = ['summary', 'list', 'handled', 'delete', 'assign', 'whoami'].includes(b.action) ? b.action : '';
    if (action === 'whoami') return ok({ via: actor.via, name: actor.name || '', username: actor.username || '' });
    const kind = String(b.kind || ''), K = Object.prototype.hasOwnProperty.call(KINDS, kind) ? KINDS[kind] : null;

    if (action === 'summary') {
      const [rq, rd, tq, td, subs, fb, accts, apps] = await run([['LLEN', 'tr:queue'], ['HLEN', 'tr:done'], ['LLEN', 'tm:queue'], ['HLEN', 'tm:done'], ['HLEN', 'sr:subs'], ['LLEN', 'cd:feedback'], ['ZCARD', accounts.K.users], ['SCARD', accounts.K.apply]]);
      // What is switched on, so the dashboard can say what still needs setting up. Yes/no only: never the values.
      const setup = { intake: cfg.tr.open, key: !!cfg.tr.key, team: cfg.team.length, ai: !!getConfig(env).apiKey };
      setup.mail = !!(acfg.resendKey && acfg.from); setup.owners = acfg.owners.length; setup.key = setup.key; setup.adminKey = cfg.keyOn;
      return ok({ via: actor.via, me: actor.username ? `${actor.name} (@${actor.username})` : '', canDecrypt: !!cfg.tr.key, team: cfg.team, setup, counts: { requests: Math.max(0, rq - rd), testimonies: Math.max(0, tq - td), subscribers: subs, feedback: fb, requestsAll: rq, testimoniesAll: tq, accounts: Number(accts) || 0, applications: Number(apps) || 0 } });
    }
    if (action === 'list') {
      if (K && !cfg.tr.key) return fail(503, 'no_key', 'These are encrypted. Set TEARING_ROOM_KEY to read them.');
      const offset = Math.max(0, parseInt(b.cursor, 10) || 0), cursor = /^\d{1,20}$/.test(String(b.cursor || '')) ? String(b.cursor) : '0';
      const page = K ? await listRecords(run, cfg, kind, offset)
        : kind === 'subscribers' ? await listSubscribers(run, cursor)
          : kind === 'members' ? await listMembers(run, cursor)
            : kind === 'feedback' ? await listFeedback(run, offset) : null;
      if (!page) return fail(400, 'bad_request', 'That request could not be read.');
      return ok(page);
    }
    const ref = String(b.ref || '');
    if (action === 'handled' && K && K.re.test(ref)) {
      if (b.on === true) {
        const [there] = await run([['GET', K.item + ref]]);
        if (there == null) return fail(404, 'gone', 'That one has already been deleted.');
      }
      const at = new Date(now).toISOString();
      await run([b.on === true ? ['HSET', K.done, ref, at] : ['HDEL', K.done, ref]]);
      await accounts.audit(run, now, by, b.on === true ? 'marked_handled' : 'marked_open', ref);
      log('admin', { status: 200, action, kind });
      return ok({ handled: b.on === true ? at : null });
    }
    if (action === 'assign' && kind === 'requests' && K.re.test(ref)) {
      const to = String(b.to || '').trim().toLowerCase();
      if (!to) {
        await run([['HDEL', ASSIGN, ref]]);
        await accounts.audit(run, now, by, 'unassigned', ref);
        log('admin', { status: 200, action, kind });
        return ok({ assigned: null });
      }
      const person = cfg.team.find((t) => t.email === to);
      if (!person) return fail(400, 'not_on_team', 'Requests can only be assigned to the care team: approved counsellor accounts, or the COUNSELLORS list.');
      const [there] = await run([['GET', K.item + ref]]);
      if (there == null) return fail(404, 'gone', 'That one has already been deleted.');
      const assigned = { name: person.name, email: person.email, at: new Date(now).toISOString() };
      await run([['HSET', ASSIGN, ref, JSON.stringify(assigned)]]);
      await accounts.audit(run, now, by, 'assigned', ref, person.name);
      log('admin', { status: 200, action, kind });   // never who, or which request
      return ok({ assigned: { ...assigned, onTeam: true } });
    }
    if (action === 'delete' && K && K.re.test(ref)) {
      await removeRecord(run, kind, ref);
      await accounts.audit(run, now, by, 'deleted', ref);
      log('admin', { status: 200, action, kind });
      return ok({});
    }
    if (action === 'delete' && kind === 'subscribers' && ref && ref.length <= 254) {
      await run([['HDEL', 'sr:subs', ref]]);
      await accounts.audit(run, now, by, 'subscriber_removed', '');
      log('admin', { status: 200, action, kind });
      return ok({});
    }
    return fail(400, 'bad_request', 'That request could not be read.');
  } catch (e) {
    log('admin', { status: 503, action, reason: String(e && e.message).slice(0, 40) });
    return fail(503, 'unavailable', action === 'delete' || action === 'handled' || action === 'assign' ? 'That may not have been saved. Refresh and check before trying again.' : 'We could not reach the database just now. Please try again.');
  }
}

module.exports = { handleAdmin, adminConfig };
