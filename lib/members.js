'use strict';
/*
 * Member accounts for Soul and Reason (phase one).
 *
 *  - Sign-in is a one-time "magic link" sent by email. No passwords are stored.
 *  - The link token is random, only its SHA-256 is kept, it lives 15 minutes and works once.
 *  - A session is a signed, HttpOnly cookie (30 days). Signing out everywhere bumps a version number on the record.
 *  - What is kept for a member: email, and their "My Space" and "The Word" progress (see NS below).
 *  - Nothing is stored unless Upstash is configured: accounts must be durable, so there is no memory fallback in production.
 */
const crypto = require('crypto');
const { getConfig, originAllowed } = require('./clarity-core');

const DAY = 86400000;
const LINK_TTL = 900;
const SESSION_DAYS = 30;
const MAX_BODY = 200000;

const b64u = (b) => Buffer.from(b).toString('base64url');
const sha = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');
const JSON_HEADERS = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' };
const respond = (status, json, extra = {}) => ({ status, json, headers: { ...JSON_HEADERS, ...extra } });
const err = (status, code, message, extra) => respond(status, { ok: false, error: { code, message } }, extra);

/* ---------------------------------------------------------------- config */

function memberConfig(env = process.env) {
  return {
    ...getConfig(env),
    siteUrl: (env.SITE_URL || '').replace(/\/+$/, ''),
    resendKey: env.RESEND_API_KEY || '',
    from: env.MAIL_FROM || '',
    replyTo: env.MAIL_REPLY_TO || '',
    secret: env.SESSION_SECRET || env.UNSUBSCRIBE_SECRET || '',
    counsellors: parseCounsellors(env.COUNSELLORS),
  };
}

// COUNSELLORS="Promise Madu:promise@example.com, Ada Obi:ada@example.com". Only the owner can change this list (it is an environment variable).
function parseCounsellors(raw) {
  const out = [];
  for (const part of String(raw || '').split(',')) {
    const i = part.indexOf(':'); if (i < 1) continue;
    const name = part.slice(0, i).trim(), email = part.slice(i + 1).trim().toLowerCase();
    if (/^[A-Za-z][A-Za-z .'-]{0,39}$/.test(name) && EMAIL_RE.test(email) && email.length <= 254 && !out.some((c) => c.email === email || c.name.toLowerCase() === name.toLowerCase())) out.push({ name, email });
  }
  return out;
}
const counsellorFor = (cfg, email) => (cfg.counsellors || []).find((c) => c.email === String(email || '').toLowerCase()) || null;
// What is needed for sessions (read/sync) and, in addition, for sending sign-in links.
const missingForSessions = (cfg, store) => [!store || !store.durable ? 'UPSTASH_REDIS_REST_URL / TOKEN' : '', cfg.secret.length < 24 ? 'SESSION_SECRET' : ''].filter(Boolean);
const missingForLinks = (cfg, store) => [...missingForSessions(cfg, store), !cfg.resendKey ? 'RESEND_API_KEY' : '', !cfg.from ? 'MAIL_FROM' : ''].filter(Boolean);

/* ---------------------------------------------------------------- key-value stores */

function createMemoryKv() {
  const m = new Map();
  const live = (k, now) => { const v = m.get(k); if (!v) return null; if (v.exp && v.exp <= now) { m.delete(k); return null; } return v; };
  return {
    durable: false,
    async get(k, now = Date.now()) { const v = live(k, now); return v ? v.v : null; },
    async set(k, v, ttl, now = Date.now()) { m.set(k, { v, exp: ttl ? now + ttl * 1000 : 0 }); },
    async del(k) { m.delete(k); },
    async take(k, now = Date.now()) { const v = live(k, now); m.delete(k); return v ? v.v : null; },
    async incr(k, ttl, now = Date.now()) { const v = live(k, now); const n = (v ? +v.v : 0) + 1; m.set(k, { v: String(n), exp: v ? v.exp : now + ttl * 1000 }); return n; },
    _m: m,
  };
}

function createUpstashKv(url, token, fetchImpl) {
  async function pipe(commands) {
    const res = await fetchImpl(`${url}/pipeline`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(commands) });
    if (!res.ok) throw new Error(`store_http_${res.status}`);
    return res.json();
  }
  const first = (o) => (o && o[0] && o[0].result != null ? o[0].result : null);
  return {
    durable: true,
    async get(k) { return first(await pipe([['GET', k]])); },
    async set(k, v, ttl) { await pipe([ttl ? ['SET', k, v, 'EX', ttl] : ['SET', k, v]]); },
    async del(k) { await pipe([['DEL', k]]); },
    async take(k) { return first(await pipe([['GETDEL', k]])); },
    async incr(k, ttl) { const o = await pipe([['INCR', k], ['EXPIRE', k, ttl]]); return Number(o[0].result); },
  };
}

function createKv(cfg, fetchImpl) {
  if (!cfg.upstashUrl || !cfg.upstashToken) return createMemoryKv();
  return createUpstashKv(cfg.upstashUrl, cfg.upstashToken, fetchImpl);
}

/* ---------------------------------------------------------------- progress model
 * Each namespace is a map  key -> { v: value, at: ms, d?: 1 }.  Last write wins per key; d marks a deletion.
 *   viewed  carousel id            -> { s, max, t }           (My Space: where you stopped in each carousel)
 *   saved   "id:slide"             -> { c, s, t }             (My Space: saved slides)
 *   notes   note id                -> { id, title, txt, t, u } (My Space: reflections)
 *   journal day number             -> string                  (The Word: the line written for a day)
 *   sealed  day number             -> 1                       (The Word: days read in stillness)
 *   last    "last"                 -> { n, s, t, at }         (The Word: where you stopped)
 */
const CAPS = { viewed: 100, saved: 500, notes: 1000, journal: 1100, sealed: 1100, last: 1 };
const NS = Object.keys(CAPS);
const slug = /^[a-z0-9-]{1,60}$/;
const int = (x, lo, hi) => { const n = Math.floor(+x); return Number.isFinite(n) && n >= lo && n <= hi ? n : null; };
const str = (x, max) => (typeof x === 'string' ? x.slice(0, max) : '');

function cleanValue(ns, key, v) {
  if (ns === 'viewed') {
    const s = int(v && v.s, 1, 200); if (!slug.test(key) || s == null) return null;
    return { s, max: int(v.max, 1, 200) || s, t: Math.max(0, Math.floor(+v.t) || 0) };
  }
  if (ns === 'saved') {
    const s = int(v && v.s, 1, 200); const c = v && v.c; if (!slug.test(c || '') || s == null || key !== `${c}:${s}`) return null;
    return { c, s, t: Math.max(0, Math.floor(+v.t) || 0) };
  }
  if (ns === 'notes') {
    if (!v || typeof v.txt !== 'string' || typeof v.id !== 'string' || v.id !== key || key.length > 40 || !/^[a-z0-9]+$/i.test(key)) return null;
    return { id: key, title: str(v.title, 120), txt: v.txt.slice(0, 20000), t: Math.max(0, Math.floor(+v.t) || 0), u: Math.max(0, Math.floor(+v.u) || 0) };
  }
  if (ns === 'journal') {
    const n = int(key, 1, 1096); if (n == null || String(n) !== key || typeof v !== 'string') return null;
    return v.slice(0, 4000);
  }
  if (ns === 'sealed') {
    const n = int(key, 1, 1096); if (n == null || String(n) !== key) return null;
    return 1;
  }
  if (ns === 'last') {
    const n = int(v && v.n, 1, 1096); if (key !== 'last' || n == null || !/^[a-z]+(-\d{4})?$/.test((v && v.s) || '')) return null;
    return { n, s: v.s, t: str(v.t, 90), at: Math.max(0, Math.floor(+v.at) || 0) };
  }
  return null;
}

const emptyData = () => Object.fromEntries(NS.map((n) => [n, {}]));

function mergeChanges(data, changes, now) {
  const out = emptyData();
  for (const ns of NS) out[ns] = { ...((data && data[ns]) || {}) };
  if (!changes || typeof changes !== 'object') return out;
  const future = now + 5 * 60 * 1000;
  for (const ns of NS) {
    const set = changes[ns]; if (!set || typeof set !== 'object') continue;
    for (const key of Object.keys(set).slice(0, CAPS[ns] + 50)) {
      const c = set[key]; if (!c || typeof c !== 'object') continue;
      let at = Math.floor(+c.at); if (!Number.isFinite(at) || at < 0) continue; if (at > future) at = now;
      const cur = out[ns][key];
      if (cur && cur.at > at) continue;                                   // a newer write is already stored
      if (c.d) { if (['journal', 'sealed', 'viewed', 'saved', 'notes', 'last'].includes(ns)) out[ns][key] = { d: 1, at }; continue; }
      const v = cleanValue(ns, key, c.v); if (v == null) continue;
      out[ns][key] = { v, at };
    }
  }
  // keep each namespace inside its cap: drop the oldest live entries, and old deletion markers first
  for (const ns of NS) {
    const keys = Object.keys(out[ns]);
    if (keys.length > CAPS[ns] * 2) {
      keys.sort((a, b) => (out[ns][a].d ? 0 : 1) - (out[ns][b].d ? 0 : 1) || out[ns][a].at - out[ns][b].at);
      keys.slice(0, keys.length - CAPS[ns] * 2).forEach((k) => delete out[ns][k]);
    }
  }
  return out;
}

// What the browser receives: only live values.
function viewOf(data) {
  const out = {};
  for (const ns of NS) { out[ns] = {}; for (const [k, e] of Object.entries((data && data[ns]) || {})) if (!e.d) out[ns][k] = e.v; }
  return out;
}

/* ---------------------------------------------------------------- sessions and cookies */

function signSession(cfg, email, sv, now) {
  const p = b64u(JSON.stringify({ e: email, x: now + SESSION_DAYS * DAY, v: sv }));
  return `${p}.${crypto.createHmac('sha256', cfg.secret).update(p).digest('base64url')}`;
}
function readSession(cfg, cookieHeader, now) {
  const m = /(?:^|;\s*)sr_session=([A-Za-z0-9_.-]+)/.exec(cookieHeader || ''); if (!m) return null;
  const [p, sig] = m[1].split('.'); if (!p || !sig) return null;
  const want = crypto.createHmac('sha256', cfg.secret).update(p).digest('base64url');
  const a = Buffer.from(sig), b = Buffer.from(want);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try { const s = JSON.parse(Buffer.from(p, 'base64url').toString('utf8')); return s && s.e && s.x > now && Number.isInteger(s.v) ? s : null; } catch (_) { return null; }
}
/* Counsellor desk sessions: separate cookie, 12 hours, SameSite=Strict, re-checked against the allow-list on every request. */
const DESK_HOURS = 12;
const deskSig = (cfg, p) => crypto.createHmac('sha256', cfg.secret).update('desk.' + p).digest('base64url');
function signDesk(cfg, email, v, now) { const p = b64u(JSON.stringify({ e: email, x: now + DESK_HOURS * 3600000, v })); return `${p}.${deskSig(cfg, p)}`; }
function readDesk(cfg, cookieHeader, now) {
  const m = /(?:^|;\s*)sr_desk=([A-Za-z0-9_.-]+)/.exec(cookieHeader || ''); if (!m) return null;
  const [p, sig] = m[1].split('.'); if (!p || !sig) return null;
  const a = Buffer.from(sig), b = Buffer.from(deskSig(cfg, p));
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try { const d = JSON.parse(Buffer.from(p, 'base64url').toString('utf8')); return d && d.e && d.x > now && Number.isInteger(d.v) ? d : null; } catch (_) { return null; }
}
const dvKey = (email) => `sr:dv:${sha(email)}`;
function deskCookie(headers, token, maxAge) {
  const sec = isLocalHost(headers.host) ? '' : '; Secure';
  return { 'set-cookie': [`sr_desk=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${sec}`] };
}
// Who is this counsellor? Null unless the desk cookie is valid, still unexpired, not revoked, and the person is still on the COUNSELLORS list.
async function deskIdentity(headers, deps = {}) {
  const env = deps.env || process.env, cfg = deps.cfg || memberConfig(env), fetchImpl = deps.fetchImpl || fetch;
  const store = deps.store || (handleMember._kv || (handleMember._kv = createKv(cfg, fetchImpl)));
  if (missingForSessions(cfg, store).length) return null;
  const now = (deps.now || Date.now)(), d = readDesk(cfg, (headers || {}).cookie, now); if (!d) return null;
  const c = counsellorFor(cfg, d.e); if (!c) return null;
  const v = Number(await store.get(dvKey(d.e))) || 1; if (v !== d.v) return null;
  return { name: c.name, email: c.email, expires: d.x };
}

const isLocalHost = (h) => /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(String(h || ''));
function cookies(headers, token, maxAge) {
  const sec = isLocalHost(headers.host) ? '' : '; Secure';
  return [
    `sr_session=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${sec}`,
    `sr_in=${token ? '1' : ''}; Path=/; SameSite=Lax; Max-Age=${maxAge}${sec}`,   // readable flag only: tells pages whether to sync
  ];
}
const setCookies = (headers, token) => ({ 'set-cookie': cookies(headers, token, token ? SESSION_DAYS * 86400 : 0) });
const clearCookies = (headers) => ({ 'set-cookie': cookies(headers, '', 0) });

/* ---------------------------------------------------------------- email */

function linkEmail(url, desk) {
  const what = desk ? 'counsellor desk sign-in link' : 'sign-in link';
  const text = `Your Soul and Reason ${what} (valid for 15 minutes, works once${desk ? '; the desk stays signed in for 12 hours' : ''}):\n\n${url}\n\nIf you did not ask for this, you can ignore this email. Nobody can sign in without the link.\n\nSoul and Reason\nWhere the mind meets the soul.`;
  const html = `<!doctype html><html><body style="margin:0;background:#0B132B;padding:28px 12px;font-family:Manrope,Arial,sans-serif;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">
<table role="presentation" width="100%" style="max-width:520px;background:#101a3a;border:1px solid #d2b570;border-radius:10px;" cellpadding="0" cellspacing="0"><tr><td style="padding:34px 30px;color:#ffffff;">
<p style="margin:0 0 6px;font-size:12px;letter-spacing:.14em;color:#e3c98a;">SOUL AND REASON</p>
<h1 style="margin:0 0 16px;font-family:'Cormorant Garamond',Georgia,serif;font-size:30px;line-height:1.15;color:#ffffff;">${desk ? 'Your counsellor desk link' : 'Your sign-in link'}</h1>
<p style="margin:0 0 22px;font-size:16px;line-height:1.6;color:#e6eaf5;">${desk ? 'Tap the button to open the counsellor desk. The link works once and expires in 15 minutes; the desk then stays signed in for 12 hours on this device.' : 'Tap the button to open My Space with your place kept. The link works once and expires in 15 minutes.'}</p>
<p style="margin:0 0 24px;"><a href="${url}" style="display:inline-block;background:#e3c98a;color:#0B132B;font-weight:700;font-size:16px;text-decoration:none;padding:14px 24px;border-radius:6px;">${desk ? 'Open the counsellor desk' : 'Sign in to My Space'}</a></p>
<p style="margin:0 0 6px;font-size:13px;line-height:1.5;color:#c5cce0;">Or paste this into your browser:<br><span style="word-break:break-all;color:#e3c98a;">${url}</span></p>
<p style="margin:18px 0 0;font-size:13px;line-height:1.5;color:#c5cce0;">If you did not ask for this, ignore this email. Nobody can sign in without the link.</p>
</td></tr></table></td></tr></table></body></html>`;
  return { text, html };
}

async function sendLink(cfg, to, url, fetchImpl, desk) {
  const { text, html } = linkEmail(url, desk);
  const body = { from: cfg.from, to: [to], subject: desk ? 'Your Soul and Reason counsellor desk link' : 'Your Soul and Reason sign-in link', html, text };
  if (cfg.replyTo) body.reply_to = cfg.replyTo;
  const res = await fetchImpl('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: `Bearer ${cfg.resendKey}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  return res.ok;
}

/* ---------------------------------------------------------------- handler */

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@.]{2,}$/;
const recKey = (email) => `sr:m:${sha(email)}`;

async function handleMember(req, deps = {}) {
  const env = deps.env || process.env;
  const cfg = deps.cfg || memberConfig(env);
  const fetchImpl = deps.fetchImpl || fetch;
  const store = deps.store || (handleMember._kv || (handleMember._kv = createKv(cfg, fetchImpl)));
  const now = (deps.now || Date.now)();
  const headers = req.headers || {};
  const log = deps.log || ((evt, d) => console.log(JSON.stringify({ evt, ...d })));

  if (!originAllowed(headers, cfg) || headers['x-clarity-client'] !== '1') return err(403, 'forbidden', 'This request was not allowed.');
  const isGet = req.method === 'GET';
  if (!isGet && req.method !== 'POST') return err(405, 'method', 'Use POST.', { allow: 'GET, POST' });
  const body = isGet ? {} : (req.body && typeof req.body === 'object' ? req.body : {});
  if (!isGet && JSON.stringify(body).length > MAX_BODY) return err(413, 'too_large', 'That is too much to save at once.');
  const action = isGet ? 'me' : String(body.action || '');
  const ip = String(req.ip || 'unknown');
  const ipKey = sha(`${cfg.hashSalt}|${ip}`).slice(0, 24);

  const down = missingForSessions(cfg, store);
  if (down.length && action !== 'logout') {
    log('member_unavailable', { missing: down });
    return err(503, 'unavailable', 'Accounts are not switched on yet. My Space still works on this device.');
  }

  /* ---- sign-in link ---- */
  if (action === 'link') {
    if (body.website) return respond(200, { ok: true });                               // honeypot: pretend it worked
    const email = String(body.email || '').trim().toLowerCase();
    if (!EMAIL_RE.test(email) || email.length > 254) return err(400, 'bad_email', 'Please enter a valid email address.');
    const m = missingForLinks(cfg, store);
    if (m.length) { log('member_link_unavailable', { missing: m }); return err(503, 'unavailable', 'Sign-in by email is not switched on yet. My Space still works on this device.'); }
    const a = await store.incr(`sr:ml:ip:${ipKey}`, 3600, now), b = await store.incr(`sr:ml:em:${sha(email).slice(0, 24)}`, 3600, now);
    if (a > 8 || b > 4) return err(429, 'burst', 'Too many sign-in emails were requested. Please wait a little while and try again.');
    const desk = body.next === 'desk';
    if (desk && !counsellorFor(cfg, email)) return respond(200, { ok: true });          // same answer either way: the list is never revealed
    const token = b64u(crypto.randomBytes(32));
    await store.set(`sr:mt:${sha(token)}`, JSON.stringify({ e: email, d: desk ? 1 : 0 }), LINK_TTL, now);
    const base = cfg.siteUrl || `https://${headers.host || 'localhost'}`;
    let sent = false;
    try { sent = await sendLink(cfg, email, `${base}/${desk ? 'counsellor-desk' : 'space'}.html#t=${token}`, fetchImpl, desk); } catch (_) { sent = false; }
    if (!sent) { await store.del(`sr:mt:${sha(token)}`); return err(502, 'send', 'We could not send the email just now. Please try again in a moment.'); }
    return respond(200, { ok: true });
  }

  /* ---- open the link ---- */
  if (action === 'verify') {
    const token = String(body.token || '');
    if (!/^[A-Za-z0-9_-]{20,80}$/.test(token)) return err(400, 'expired', 'That link is not valid. Please request a new one.');
    if ((await store.incr(`sr:mv:ip:${ipKey}`, 3600, now)) > 40) return err(429, 'burst', 'Too many attempts. Please wait a little while and try again.');
    let tv = null; try { tv = JSON.parse((await store.take(`sr:mt:${sha(token)}`, now)) || 'null'); } catch (_) { tv = null; }
    const email = tv && tv.e;
    if (!email) return err(400, 'expired', 'That link has expired or was already used. Please request a new one.');
    if (tv.d) {                                                                           // counsellor desk link: its own short session, no reader account
      const c = counsellorFor(cfg, email);
      if (!c) return err(400, 'expired', 'That link has expired or was already used. Please request a new one.');
      const v = Number(await store.get(dvKey(email))) || 1;
      return respond(200, { ok: true, desk: true, name: c.name }, deskCookie(headers, signDesk(cfg, email, v, now), DESK_HOURS * 3600));
    }
    let rec = null; try { rec = JSON.parse((await store.get(recKey(email))) || 'null'); } catch (_) { rec = null; }
    if (!rec) { rec = { email, created: now, sv: 1, data: emptyData() }; await store.set(recKey(email), JSON.stringify(rec)); }
    return respond(200, { ok: true, email, created: rec.created }, setCookies(headers, signSession(cfg, email, rec.sv, now)));
  }

  if (action === 'desk_me') {
    const id = await deskIdentity(headers, { cfg, store, now: () => now });
    return id ? respond(200, { ok: true, name: id.name, email: id.email, expires: id.expires }) : err(401, 'signed_out', 'You are signed out.', deskCookie(headers, '', 0));
  }
  if (action === 'desk_logout') {
    const id = await deskIdentity(headers, { cfg, store, now: () => now });
    if (id && body.everywhere) await store.set(dvKey(id.email), String((Number(await store.get(dvKey(id.email))) || 1) + 1));
    return respond(200, { ok: true }, deskCookie(headers, '', 0));
  }

  if (action === 'logout') {
    let extra = clearCookies(headers);
    if (body.everywhere && !down.length) {
      const s = readSession(cfg, headers.cookie, now);
      if (s) { try { const rec = JSON.parse((await store.get(recKey(s.e))) || 'null'); if (rec && rec.sv === s.v) { rec.sv += 1; await store.set(recKey(s.e), JSON.stringify(rec)); } } catch (_) { /* cookie is cleared regardless */ } }
    }
    return respond(200, { ok: true }, extra);
  }

  /* ---- everything below needs a valid session ---- */
  const sess = readSession(cfg, headers.cookie, now);
  let rec = null;
  if (sess) { try { rec = JSON.parse((await store.get(recKey(sess.e))) || 'null'); } catch (_) { rec = null; } }
  if (!sess || !rec || rec.sv !== sess.v) return err(401, 'signed_out', 'You are signed out.', clearCookies(headers));
  const refresh = sess.x - now < (SESSION_DAYS / 2) * DAY ? setCookies(headers, signSession(cfg, rec.email, rec.sv, now)) : {};

  if (action === 'me') return respond(200, { ok: true, email: rec.email, created: rec.created, data: viewOf(rec.data) }, refresh);

  if (action === 'sync') {
    rec.data = mergeChanges(rec.data, body.changes, now);
    rec.updated = now;
    await store.set(recKey(rec.email), JSON.stringify(rec));
    return respond(200, { ok: true, email: rec.email, data: viewOf(rec.data), at: now }, refresh);
  }

  if (action === 'export') return respond(200, { ok: true, export: { email: rec.email, created: new Date(rec.created).toISOString(), data: viewOf(rec.data) } });

  if (action === 'delete') {
    if (body.confirm !== true) return err(400, 'confirm', 'Please confirm that you want to delete your account.');
    await store.del(recKey(rec.email));
    return respond(200, { ok: true }, clearCookies(headers));
  }

  return err(400, 'action', 'Unknown request.');
}

module.exports = {
  memberConfig, parseCounsellors, counsellorFor, deskIdentity, signDesk, readDesk, createKv, createMemoryKv, createUpstashKv, mergeChanges, viewOf, cleanValue, emptyData,
  signSession, readSession, handleMember, missingForSessions, missingForLinks, NS, CAPS,
};
