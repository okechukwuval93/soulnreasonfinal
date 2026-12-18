'use strict';
// Live text chat between a visitor and a counsellor on duty. Deliberately conservative:
//  - Closed unless CHAT_OPEN=1 AND a durable store AND the encryption key AND at least one operator exist.
//  - "On duty" means a counsellor's console sent a heartbeat in the last 90 seconds. Nobody is ever shown as available otherwise.
//  - Messages are encrypted (AES-256-GCM) before storage, expire automatically, and are never logged.
//  - No age gate (owner's decision). Visitors are not asked their age.
//  - Never says a message was sent unless it was really written to the store.
//  - Works by short polling (Vercel functions cannot hold a socket open), so messages arrive within a few seconds, not instantly.
const crypto = require('crypto');
const { originAllowed, visitorKey } = require('./clarity-core');
const { trConfig, encrypt, decrypt, makePipeline, clean } = require('./tearing-room');
const members = require('./members');
const accounts = require('./accounts');

const HEADERS = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' };
const respond = (status, json, extra = {}) => ({ status, json, headers: { ...HEADERS, ...extra } });
const fail = (status, code, message, extra) => respond(status, { ok: false, error: { code, message } }, extra);
const DUTY_FRESH_MS = 90000, MAX_MSGS = 300, MAX_TEXT = 1000, MAX_NOTE = 2000;
const dayKey = (now) => new Date(now + 3600000).toISOString().slice(0, 10).replace(/-/g, ''); // Africa/Lagos day
const noteKey = (id, me) => `lc:note:${id}:${me.toLowerCase().replace(/[^a-z]/g, '_')}`;
const ID_RE = /^[a-f0-9]{16}$/;

function parseOperators(raw) {
  const out = [];
  for (const part of String(raw || '').split(',')) {
    const i = part.indexOf(':'); if (i < 1) continue;
    const name = part.slice(0, i).trim(), secret = part.slice(i + 1).trim();
    if (/^[A-Za-z][A-Za-z .'-]{0,39}$/.test(name) && secret.length >= 24 && !out.some((o) => o.name.toLowerCase() === name.toLowerCase())) out.push({ name, secret });
  }
  return out;
}
function chatConfig(env) {
  const tr = trConfig(env);
  const operators = parseOperators(env.CHAT_OPERATORS);
  const hours = Math.min(168, Math.max(1, parseInt(env.CHAT_RETENTION_HOURS, 10) || 24));
  const targetMin = Math.min(120, Math.max(1, parseInt(env.CHAT_RESPONSE_TARGET_MIN, 10) || 5));
  const counsellors = members.parseCounsellors(env.COUNSELLORS);            // the owner's list (these people sign in with an account)
  const roster = [...operators.map((o) => ({ name: o.name })), ...counsellors.filter((c) => !operators.some((o) => o.name.toLowerCase() === c.name.toLowerCase())).map((c) => ({ name: c.name }))];
  return { tr, operators, counsellors, roster, retentionSec: hours * 3600, retentionHours: hours, targetSec: targetMin * 60,
    open: env.CHAT_OPEN === '1' && !!tr.key && tr.durable };   // counsellor accounts can staff the chat, so an empty roster no longer keeps it shut
}
const sha = (s) => crypto.createHash('sha256').update(String(s)).digest();
const safeEq = (a, b) => crypto.timingSafeEqual(sha(a), sha(b));
const parseBody = (req) => {
  let b = req.body;
  if (typeof b === 'string') { if (b.length > 6000) return { tooLong: true }; try { b = JSON.parse(b); } catch (_) { b = null; } }
  return b && typeof b === 'object' ? b : null;
};

// Everyone who could be on duty: the access-code operators and COUNSELLORS list, plus anyone who has signed in to the desk with an account.
async function onDutyNames(pipe, cfg, now) {
  const seen = ((await pipe([['SMEMBERS', 'lc:dutyset']]))[0] || {}).result || [];
  const names = [...new Map([...cfg.roster.map((o) => o.name), ...seen].map((n) => [String(n).toLowerCase(), String(n)])).values()];
  if (!names.length) return [];
  const r = await pipe(names.map((n) => ['GET', `lc:duty:${n.toLowerCase()}`]));
  return names.filter((n, i) => { const v = Number(r[i] && r[i].result); return v && now - v < DUTY_FRESH_MS; });
}

async function decodeMessages(pipe, cfg, id, after) {
  const r = await pipe([['LRANGE', `lc:msgs:${id}`, after, -1]]);
  const items = (r[0] && r[0].result) || [];
  const messages = items.map((enc, k) => { try { const m = decrypt(enc, cfg.tr.key); return { i: after + k, f: m.f, o: m.o || '', t: m.t, x: m.x }; } catch (_) { return { i: after + k, f: 's', o: '', t: 0, x: '(a message could not be read)' }; } });
  return { messages, next: after + items.length };
}
const appendMsg = (cfg, id, m) => [['RPUSH', `lc:msgs:${id}`, encrypt(m, cfg.tr.key)], ['EXPIRE', `lc:msgs:${id}`, cfg.retentionSec]];

async function notify(cfg, fetchImpl, text) {
  const hook = cfg.tr.webhook; if (!hook || !/^https:\/\//.test(hook)) return false;
  try { const ac = new AbortController(); const t = setTimeout(() => ac.abort(), 4000);
    const r = await fetchImpl(hook, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text }), signal: ac.signal }); clearTimeout(t); return !!(r && r.ok); } catch (_) { return false; }
}

// ---------- visitor side ----------
async function handleChat(req, deps = {}) {
  const env = deps.env || process.env, cfg = chatConfig(env), headers = req.headers || {};
  const now = deps.now ? deps.now() : Date.now();
  const fetchImpl = deps.fetchImpl || fetch;
  const log = deps.log || ((evt, f) => console.log(JSON.stringify({ evt, ...f })));
  const pipe = deps.pipeline || (cfg.tr.durable ? makePipeline(cfg.tr, fetchImpl) : null);

  if (req.method === 'GET') {
    if (!cfg.open || !pipe) return respond(200, { ok: true, open: false, onDuty: false });
    try { return respond(200, { ok: true, open: true, retentionHours: cfg.retentionHours, onDuty: (await onDutyNames(pipe, cfg, now)).length > 0 }); }
    catch (_) { return respond(200, { ok: true, open: false, onDuty: false }); }
  }
  if (req.method !== 'POST') return fail(405, 'method', 'Method not allowed.', { allow: 'GET, POST' });
  if (!originAllowed(headers, cfg.tr.base) || headers['x-clarity-client'] !== '1') return fail(403, 'forbidden', 'This request was not allowed.');
  const b = parseBody(req);
  if (b && b.tooLong) return fail(413, 'too_long', 'That was too long to send.');
  if (!b) return fail(400, 'bad_request', 'That request could not be read.');
  if (clean(b.website, 50)) return respond(200, { ok: true, id: '0000000000000000', token: 'x' });

  if (b.action === 'start') {
    if (b.consent !== true) return fail(400, 'consent', 'Please read and agree to how this chat works before starting.');
    if (!cfg.open || !pipe) return fail(503, 'not_open', 'Live chat is not open yet. Nothing was started.');
    try {
      const names = await onDutyNames(pipe, cfg, now);
      if (!names.length) return fail(503, 'no_one_on_duty', 'No counsellor is on duty right now, so a chat has not been started. Please use the written request or email instead.');
      const vkey = visitorKey(req.ip, cfg.tr.base);
      const rk = `lc:rl:s:${Math.floor(now / 600000)}:${vkey}`;
      const rl = await pipe([['INCR', rk], ['EXPIRE', rk, 1200]]);
      if (Number(rl[0].result) > 3) return fail(429, 'burst', 'Please wait a little before starting another chat.', { 'retry-after': '120' });
      const id = crypto.randomBytes(8).toString('hex'), token = crypto.randomBytes(24).toString('base64url');
      const name = clean(b.name, 40), T = cfg.retentionSec;
      const cmds = [['SET', `lc:tok:${id}`, sha(token).toString('hex'), 'EX', T], ['SET', `lc:st:${id}`, 'waiting', 'EX', T], ['SET', `lc:t:${id}`, String(now), 'EX', T],
        ['LPUSH', 'lc:open', id], ['EXPIRE', 'lc:open', T]];
      if (name) cmds.push(['SET', `lc:name:${id}`, encrypt({ name }, cfg.tr.key), 'EX', T]);
      const w = await pipe(cmds);
      if (w.some((x) => x && x.error)) { await pipe([['DEL', `lc:tok:${id}`], ['DEL', `lc:st:${id}`]]).catch(() => {}); throw new Error('store_write_failed'); }
      const notified = await notify(cfg, fetchImpl, 'Live chat: someone is waiting');
      log('live_chat', { evt2: 'start', notified });
      return respond(200, { ok: true, id, token, retentionHours: cfg.retentionHours });
    } catch (e) { log('live_chat', { status: 503, reason: String(e && e.message).slice(0, 40) }); return fail(503, 'unavailable', 'We could not start the chat, so nothing was started. Please try again, or use the written request or email.'); }
  }

  if (!['send', 'poll', 'close'].includes(b.action)) return fail(400, 'bad_request', 'That request could not be read.');
  if (!cfg.open || !pipe) return fail(503, 'not_open', 'Live chat is not open.');
  const id = String(b.id || ''), token = String(b.token || '');
  if (!ID_RE.test(id) || !token) return fail(400, 'bad_request', 'That request could not be read.');
  try {
    const g = await pipe([['GET', `lc:tok:${id}`], ['GET', `lc:st:${id}`], ['GET', `lc:claim:${id}`], ['GET', `lc:t:${id}`]]);
    const stored = g[0] && g[0].result, status = g[1] && g[1].result;
    if (!stored || !status || !safeEq(sha(token).toString('hex'), stored)) return fail(404, 'no_chat', 'This chat has ended or could not be found.');
    const claimedBy = (g[2] && g[2].result) || null;

    if (b.action === 'poll') {
      const after = Math.max(0, parseInt(b.after, 10) || 0);
      const { messages, next } = await decodeMessages(pipe, cfg, id, after);
      const duty = status === 'closed' ? [] : await onDutyNames(pipe, cfg, now);
      return respond(200, { ok: true, status, operator: claimedBy, onDuty: duty.length > 0, waitingSec: status === 'waiting' ? Math.max(0, Math.round((now - Number((g[3] && g[3].result) || now)) / 1000)) : 0, messages, next });
    }
    if (b.action === 'close') {
      if (b.erase === true) { await pipe([['DEL', `lc:msgs:${id}`], ['DEL', `lc:name:${id}`], ...(claimedBy ? [['DEL', noteKey(id, claimedBy)]] : []), ['SET', `lc:st:${id}`, 'closed', 'EX', 3600]]); return respond(200, { ok: true, erased: true }); }
      if (status !== 'closed') await pipe([['SET', `lc:st:${id}`, 'closed', 'EX', cfg.retentionSec], ...appendMsg(cfg, id, { f: 's', t: now, x: 'The visitor ended the chat.' })]);
      return respond(200, { ok: true });
    }
    // send
    if (status === 'closed') return fail(410, 'closed', 'This chat has ended, so that message was NOT sent.');
    const text = clean(b.text, MAX_TEXT); if (!text) return fail(400, 'empty', 'Please type a message first.');
    const mk = `lc:rl:m:${Math.floor(now / 60000)}:${id}`;
    const r = await pipe([['INCR', mk], ['EXPIRE', mk, 120], ['LLEN', `lc:msgs:${id}`]]);
    if (Number(r[0].result) > 20) return fail(429, 'burst', 'Please slow down a little.', { 'retry-after': '30' });
    if (Number(r[2].result) >= MAX_MSGS) return fail(429, 'too_long', 'This chat has reached its length limit. Please end it and start a new one.');
    const w = await pipe(appendMsg(cfg, id, { f: 'v', t: now, x: text }));
    if (w.some((x) => x && x.error)) throw new Error('store_write_failed');
    return respond(200, { ok: true });
  } catch (e) {
    log('live_chat', { status: 503, reason: String(e && e.message).slice(0, 40) });
    return fail(503, 'unavailable', b.action === 'send' ? 'That message was NOT sent. Please try again.' : 'We could not reach the chat just now.');
  }
}

// ---------- counsellor side ----------
async function handleChatOps(req, deps = {}) {
  const env = deps.env || process.env, cfg = chatConfig(env), headers = req.headers || {};
  const now = deps.now ? deps.now() : Date.now();
  const fetchImpl = deps.fetchImpl || fetch;
  const log = deps.log || ((evt, f) => console.log(JSON.stringify({ evt, ...f })));
  const pipe = deps.pipeline || (cfg.tr.durable ? makePipeline(cfg.tr, fetchImpl) : null);

  if (req.method === 'GET') return respond(200, { ok: true, open: cfg.open });
  if (req.method !== 'POST') return fail(405, 'method', 'Method not allowed.', { allow: 'GET, POST' });
  if (!originAllowed(headers, cfg.tr.base) || headers['x-clarity-client'] !== '1') return fail(403, 'forbidden', 'This request was not allowed.');
  if (!cfg.open || !pipe) return fail(503, 'not_open', 'Live chat is not switched on.');
  const b = parseBody(req);
  if (!b || b.tooLong) return fail(400, 'bad_request', 'That request could not be read.');

  try {
    const vkey = visitorKey(req.ip, cfg.tr.base), ak = `lc:rl:auth:${Math.floor(now / 600000)}:${vkey}`;
    const prior = await pipe([['GET', ak]]);
    if (Number(prior[0].result) >= 10) return fail(429, 'burst', 'Too many failed sign-ins. Please wait ten minutes.', { 'retry-after': '600' });
    const nm = String(headers['x-chat-operator-name'] || '').trim().toLowerCase(), sec = String(headers['x-chat-operator-secret'] || '');
    let op = null, good = false;
    if (!nm && !sec) {
      // Account sign-in: an active account with the counsellor or admin role, checked on every request (suspension or a role change takes effect at once).
      const id = deps.deskIdentity ? await deps.deskIdentity(headers) : await accounts.deskIdentity(headers, { env, now: () => now, fetchImpl });
      if (id && id.name && !id.denied) { op = { name: id.name }; good = true; }
      if (id && id.denied) return fail(403, id.denied === 'name' ? 'name_taken' : 'not_staff', id.denied === 'name' ? `Another member of the team already uses the name "${id.name}" on the desk. Add an initial or surname in Account settings.` : 'The desk is for the care team. Ask the admin to approve your account.');
    } else {
      op = cfg.operators.find((o) => o.name.toLowerCase() === nm);
      // Always compare against something so timing does not reveal whether a name exists.
      good = safeEq(sec, op ? op.secret : crypto.randomBytes(24).toString('hex')) && !!op;
    }
    if (!good) { await pipe([['INCR', ak], ['EXPIRE', ak, 1200]]); return fail(401, 'auth', 'Sign-in failed.'); }
    const me = op.name, T = cfg.retentionSec;
    const dutyKey = `lc:duty:${me.toLowerCase()}`;
    const heartbeat = () => pipe([['SET', dutyKey, String(now), 'EX', 300], ['SADD', 'lc:dutyset', me]]);

    if (b.action === 'duty') {
      if (b.on === true) await heartbeat(); else await pipe([['DEL', dutyKey]]);
      return respond(200, { ok: true, me, onDuty: b.on === true });
    }
    if (b.action === 'resume_get' || b.action === 'resume_set') {
      // Where this counsellor left off: the chat they had open. Never restores "on duty": availability is always a deliberate choice.
      const rk = `lc:resume:${me.toLowerCase()}`;
      if (b.action === 'resume_set') {
        const rid = String(b.id || '');
        if (rid && !ID_RE.test(rid)) return fail(400, 'bad_request', 'That request could not be read.');
        await (rid ? pipe([['SET', rk, rid, 'EX', T]]) : pipe([['DEL', rk]]));
        return respond(200, { ok: true });
      }
      const rid = (await pipe([['GET', rk]]))[0].result;
      let ok = null;
      if (rid && ID_RE.test(rid)) { const g = await pipe([['GET', `lc:st:${rid}`], ['GET', `lc:claim:${rid}`]]); const st = g[0] && g[0].result, cl = g[1] && g[1].result; if (st && st !== 'closed' && cl === me) ok = rid; }
      return respond(200, { ok: true, me, openId: ok });
    }
    if (b.action === 'list') {
      if (b.on === true) await heartbeat();
      const ids = ((await pipe([['LRANGE', 'lc:open', 0, 59]]))[0].result || []).filter((i, k, a) => ID_RE.test(i) && a.indexOf(i) === k);
      const cmds = []; for (const id of ids) cmds.push(['GET', `lc:st:${id}`], ['GET', `lc:claim:${id}`], ['GET', `lc:t:${id}`], ['GET', `lc:name:${id}`], ['LLEN', `lc:msgs:${id}`]);
      const r = ids.length ? await pipe(cmds) : [];
      const chats = [];
      ids.forEach((id, k) => {
        const [st, cl, t, nm2, n] = r.slice(k * 5, k * 5 + 5).map((x) => x && x.result);
        if (!st) return;
        let name = ''; try { if (nm2) name = decrypt(nm2, cfg.tr.key).name || ''; } catch (_) {}
        chats.push({ id, status: st, claimedBy: cl || null, mine: cl === me, name, ageSec: Math.max(0, Math.round((now - Number(t || now)) / 1000)), count: Number(n) || 0 });
      });
      chats.sort((a, c) => (a.status === 'waiting' ? 0 : a.status === 'active' ? 1 : 2) - (c.status === 'waiting' ? 0 : c.status === 'active' ? 1 : 2) || c.ageSec - a.ageSec);
      const open = chats.filter((c) => c.status !== 'closed'), waitingC = chats.filter((c) => c.status === 'waiting');
      const longest = waitingC.reduce((m, c) => Math.max(m, c.ageSec), 0);
      const tk = await pipe([['GET', `lc:stat:${me.toLowerCase()}:${dayKey(now)}`]]);
      const summary = { waiting: waitingC.length, mine: open.filter((c) => c.mine).length, longestWaitSec: longest, targetSec: cfg.targetSec, overTarget: longest > cfg.targetSec, takenToday: Number(tk[0] && tk[0].result) || 0 };
      const duty = await onDutyNames(pipe, cfg, now);
      return respond(200, { ok: true, me, onDuty: duty.includes(me), colleagues: duty, chats, summary });
    }

    const id = String(b.id || ''); if (!ID_RE.test(id)) return fail(400, 'bad_request', 'That request could not be read.');
    const g = await pipe([['GET', `lc:st:${id}`], ['GET', `lc:claim:${id}`]]);
    const status = g[0] && g[0].result, claimedBy = (g[1] && g[1].result) || null;
    if (!status) return fail(404, 'no_chat', 'That chat has ended or could not be found.');

    if (b.action === 'claim') {
      if (status === 'closed') return fail(410, 'closed', 'That chat has ended.');
      const c = await pipe([['SET', `lc:claim:${id}`, me, 'NX', 'EX', T], ['GET', `lc:claim:${id}`]]);
      const holder = c[1] && c[1].result;
      if (c[0].result !== 'OK' && holder !== me) return fail(409, 'taken', `${holder || 'Someone else'} is already with this person.`);
      if (c[0].result === 'OK') { const sk = `lc:stat:${me.toLowerCase()}:${dayKey(now)}`; await pipe([['SET', `lc:st:${id}`, 'active', 'EX', T], ...appendMsg(cfg, id, { f: 's', t: now, x: `${me} has joined the chat.` }), ['INCR', sk], ['EXPIRE', sk, 259200]]); }
      return respond(200, { ok: true });
    }
    if (claimedBy && claimedBy !== me) return fail(403, 'not_yours', `${claimedBy} is with this person.`);
    if (b.action === 'read') {
      const after = Math.max(0, parseInt(b.after, 10) || 0);
      const { messages, next } = await decodeMessages(pipe, cfg, id, after);
      return respond(200, { ok: true, status, claimedBy, messages, next });
    }
    if (b.action === 'note_get' || b.action === 'note_set') {
      // Private to the counsellor who has this chat. The key includes their name; nobody else can read or overwrite it.
      if (claimedBy !== me) return fail(403, 'not_yours', 'Take this chat first to keep private notes on it.');
      const nk = noteKey(id, me);
      if (b.action === 'note_get') {
        const r = await pipe([['GET', nk]]); let x = '', t = 0;
        try { if (r[0] && r[0].result) { const d = decrypt(r[0].result, cfg.tr.key); x = d.x || ''; t = d.t || 0; } } catch (_) {}
        return respond(200, { ok: true, note: x, savedAt: t });
      }
      const text = String(b.text == null ? '' : b.text).replace(/\r/g, '').trim().slice(0, MAX_NOTE);
      const w = text ? await pipe([['SET', nk, encrypt({ x: text, t: now }, cfg.tr.key), 'EX', T]]) : await pipe([['DEL', nk]]);
      if (w.some((x) => x && x.error)) throw new Error('store_write_failed');
      return respond(200, { ok: true, savedAt: text ? now : 0 });
    }
    if (!claimedBy && ['send', 'release', 'close'].includes(b.action) && b.action !== 'close') return fail(409, 'unclaimed', 'Take this chat first.');
    if (b.action === 'release') {
      await pipe([['DEL', `lc:claim:${id}`], ['SET', `lc:st:${id}`, 'waiting', 'EX', T], ...appendMsg(cfg, id, { f: 's', t: now, x: `${me} has handed this chat back to the team. Someone else will join.` })]);
      return respond(200, { ok: true });
    }
    if (b.action === 'close') {
      if (status !== 'closed') await pipe([['SET', `lc:st:${id}`, 'closed', 'EX', T], ...appendMsg(cfg, id, { f: 's', t: now, x: `${me} ended the chat.` })]);
      return respond(200, { ok: true });
    }
    if (b.action === 'send') {
      if (status === 'closed') return fail(410, 'closed', 'That chat has ended, so the message was NOT sent.');
      const text = clean(b.text, MAX_TEXT); if (!text) return fail(400, 'empty', 'Please type a message first.');
      const mk = `lc:rl:om:${Math.floor(now / 60000)}:${me.toLowerCase()}`;
      const r = await pipe([['INCR', mk], ['EXPIRE', mk, 120], ['LLEN', `lc:msgs:${id}`]]);
      if (Number(r[0].result) > 40) return fail(429, 'burst', 'Please slow down a little.');
      if (Number(r[2].result) >= MAX_MSGS) return fail(429, 'too_long', 'This chat has reached its length limit.');
      const w = await pipe(appendMsg(cfg, id, { f: 'o', o: me, t: now, x: text }));
      if (w.some((x) => x && x.error)) throw new Error('store_write_failed');
      return respond(200, { ok: true });
    }
    return fail(400, 'bad_request', 'That request could not be read.');
  } catch (e) {
    log('live_chat_ops', { status: 503, reason: String(e && e.message).slice(0, 40) });
    return fail(503, 'unavailable', 'Could not reach the chat store. Nothing was changed.');
  }
}

module.exports = { handleChat, handleChatOps, chatConfig, parseOperators };
