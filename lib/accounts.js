'use strict';
/*
 * Accounts for Soul and Reason: one identity per person, whatever their role.
 *
 *  Identity     sr:u:<id> holds name, username, email, password hash, role, status. Username and email each have an index key
 *               (sr:ix:u:<username>, sr:ix:e:<sha(email)>) claimed with SET NX, so the database itself refuses a duplicate,
 *               even when two people sign up at the same moment.
 *  Passwords    scrypt (Node's crypto, no dependency), salted, never logged or returned. Sign-in failures all look the same
 *               and take the same time, so nobody can test which accounts exist.
 *  Sessions     a random token in an HttpOnly cookie; only its hash is stored (sr:s:<hash>), one record per device.
 *               60 days without a visit ends it, and every visit renews it, so closing the browser or restarting the device
 *               does not sign anyone out. The token is replaced at most once a day; the old one keeps working for ten minutes
 *               (slow networks, two tabs) and hands over the new one. Sign-out, password reset, suspension and admin
 *               revocation end sessions on the server.
 *  Roles        member, counsellor, admin. Sign-up always makes a member. Only the admin (or the owner's OWNER_EMAILS /
 *               COUNSELLORS settings) can grant more, and every change is written to an audit log.
 *  Email        Resend: verify your email, reset password, sign-in link, change of email, password changed.
 *
 * Redis has no row-level security, so isolation lives here: every read is keyed by the signed-in account's id, and the
 * database token never leaves the server.
 */
const crypto = require('crypto');
const { getConfig, originAllowed } = require('./clarity-core');
const { mergeChanges, viewOf, emptyData, parseCounsellors } = require('./members');
const { parseKey, decrypt } = require('./tearing-room');

const DAY = 86400000;
const IDLE_DAYS = 60;
const ROTATE_MS = DAY;
const GRACE_S = 600;
const TOUCH_MS = 3600000;
const STALE_MS = 2 * DAY;            // a sign-up never confirmed for two days no longer holds its username or email
const TTL = { verify: 172800, reset: 1800, email: 3600, link: 900 };
const MAX_FAILS = 8, LOCK_S = 900;
const MAX_BODY = 200000;
const TERMS_VERSION = '2026-12-18';
const ROLES = ['member', 'counsellor', 'admin'];
const RANK = { member: 0, counsellor: 1, admin: 2 };
const STATUSES = ['pending', 'active', 'suspended', 'disabled'];
const DASH = { member: 'space.html', counsellor: 'counsellor-desk.html', admin: 'admin.html' };

const K = {
  user: (id) => `sr:u:${id}`,
  data: (id) => `sr:ud:${id}`,
  uname: (u) => `sr:ix:u:${u}`,
  email: (e) => `sr:ix:e:${sha(e)}`,
  users: 'sr:users',                 // sorted set: join time -> id
  sess: (h) => `sr:s:${h}`,
  usess: (id) => `sr:us:${id}`,
  token: (h) => `sr:tk:${h}`,
  fails: (v) => `sr:lf:${sha(v).slice(0, 32)}`,
  apply: 'sr:apply',                 // set: ids with a counsellor application waiting
  staff: 'sr:staff',                 // set: ids given the counsellor or admin role in the admin
  cname: 'sr:cn',                    // hash: lower-case desk name -> id (visitors see this name, so two people can't share it)
  audit: 'sr:audit',
  myreq: (id) => `tr:user:${id}`,
  legacy: (e) => `sr:m:${sha(e)}`,   // phase-one records (email sign-in only)
};

const sha = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');
const b64u = (b) => Buffer.from(b).toString('base64url');
const newToken = () => b64u(crypto.randomBytes(32));
const newId = () => crypto.randomBytes(8).toString('hex');
const parse = (s) => { try { return s ? JSON.parse(s) : null; } catch (_) { return null; } };
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const JSON_HEADERS = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' };
const respond = (status, json, extra = {}) => ({ status, json, headers: { ...JSON_HEADERS, ...extra } });
const err = (status, code, message, extra, more) => respond(status, { ok: false, error: { code, message }, ...(more || {}) }, extra);

/* ---------------------------------------------------------------- config and store */

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@.]{2,}$/;
const normEmail = (e) => String(e || '').trim().toLowerCase();
const validEmail = (e) => typeof e === 'string' && e.length <= 254 && EMAIL_RE.test(e);

function accountsConfig(env = process.env) {
  const base = getConfig(env);
  const emails = (raw) => [...new Set(String(raw || '').split(',').map(normEmail).filter(validEmail))];
  const operatorNames = String(env.CHAT_OPERATORS || '').split(',').map((p) => p.slice(0, Math.max(0, p.indexOf(':'))).trim().toLowerCase()).filter(Boolean);
  return {
    ...base,
    siteUrl: (env.SITE_URL || '').replace(/\/+$/, ''),
    resendKey: env.RESEND_API_KEY || '',
    from: env.MAIL_FROM || '',
    replyTo: env.MAIL_REPLY_TO || '',
    owners: emails(env.OWNER_EMAILS),
    counsellors: parseCounsellors(env.COUNSELLORS),
    operatorNames,
    trKey: parseKey(env.TEARING_ROOM_KEY),
  };
}

function makeRun(cfg, fetchImpl) {
  return async (commands) => {
    const res = await fetchImpl(`${cfg.upstashUrl}/pipeline`, { method: 'POST', headers: { Authorization: `Bearer ${cfg.upstashToken}`, 'Content-Type': 'application/json' }, body: JSON.stringify(commands) });
    if (!res.ok) throw new Error(`store_http_${res.status}`);
    const out = await res.json();
    if (!Array.isArray(out) || out.some((x) => !x || x.error)) throw new Error('store_command_failed');
    return out.map((x) => x.result);
  };
}
const storeReady = (cfg, deps) => !!(deps.run || (cfg.upstashUrl && cfg.upstashToken));
const mailReady = (cfg) => !!(cfg.resendKey && cfg.from);
function runFor(cfg, deps) {
  if (deps.run) return deps.run;
  const key = `${cfg.upstashUrl}|${cfg.upstashToken}`;
  if (!runFor._c || runFor._k !== key) { runFor._c = makeRun(cfg, deps.fetchImpl || fetch); runFor._k = key; }
  return deps.fetchImpl ? makeRun(cfg, deps.fetchImpl) : runFor._c;
}

/* ---------------------------------------------------------------- names, usernames, passwords */

const normUsername = (u) => String(u || '').trim().replace(/^@/, '').toLowerCase();
const RESERVED = new Set(['admin', 'administrator', 'root', 'support', 'help', 'soulandreason', 'soul', 'reason', 'counsellor', 'counselor', 'desk',
  'staff', 'team', 'moderator', 'mod', 'system', 'official', 'owner', 'hello', 'info', 'contact', 'security', 'abuse', 'null', 'undefined', 'account',
  'accounts', 'api', 'www', 'mail', 'edifying', 'edifyingroom', 'clarity', 'claritydesk', 'myspace', 'signin', 'login', 'logout', 'register']);
function usernameProblem(u) {
  if (u.length < 3) return 'Usernames need at least 3 characters.';
  if (u.length > 30) return 'Usernames can be up to 30 characters.';
  if (!/^[a-z0-9._]+$/.test(u)) return 'Use only letters, numbers, dots and underscores.';
  if (!/^[a-z0-9]/.test(u) || !/[a-z0-9]$/.test(u)) return 'Start and end with a letter or a number.';
  if (/[._]{2}/.test(u)) return 'Dots and underscores cannot sit side by side.';
  if (!/[a-z]/.test(u)) return 'Include at least one letter.';
  if (RESERVED.has(u.replace(/[._]/g, ''))) return 'That username is reserved.';
  return '';
}
const cleanName = (n) => String(n || '').replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim();
function nameProblem(n) {
  if (n.length < 2) return 'Please enter your full name.';
  if (n.length > 80) return 'Please keep your name under 80 characters.';
  if (!/\p{L}/u.test(n)) return 'Please enter your name in letters.';
  return '';
}
const COMMON = new Set(('password password1 password12 password123 password1234 passw0rd p@ssw0rd 123456789 1234567890 12345678910 0123456789 qwertyuiop qwerty123 ' +
  'qwerty1234 1q2w3e4r5t 1qaz2wsx3edc iloveyou1 iloveyou12 iloveyou123 sunshine1 princess1 football1 baseball1 welcome1 welcome123 letmein123 ' +
  'admin12345 administrator trustno123 superman1 starwars1 dragon1234 monkey1234 abc1234567 abcdefghij abcdef1234 aaaaaaaaaa 1111111111 ' +
  'jesuschrist jesus12345 jesuslovesme godisgood1 godisgood123 blessed123 christ1234 faith12345 soulandreason soulreason').split(' '));
// Optional WhatsApp number. Stored as +<country code><number>. A local Nigerian number (0803...) becomes +234803...
function normPhone(raw) {
  const t = String(raw == null ? '' : raw).trim();
  if (!t) return '';
  if (!/^\+?[\d\s().-]{7,24}$/.test(t)) return null;
  let d = t.replace(/\D/g, '');
  if (!t.startsWith('+')) { if (d.startsWith('00')) d = d.slice(2); else if (d.startsWith('0') && d.length === 11) d = '234' + d.slice(1); }
  return /^[1-9]\d{7,14}$/.test(d) ? '+' + d : null;
}
const PHONE_HELP = 'Please enter a WhatsApp number with its country code, for example +234 803 123 4567, or leave it empty.';

function passwordProblem(pw, ctx = {}) {
  if (typeof pw !== 'string' || pw.length < 10) return 'Use at least 10 characters.';
  if (pw.length > 200) return 'Use 200 characters or fewer.';
  const low = pw.toLowerCase();
  if (COMMON.has(low) || new Set(pw).size < 5) return 'That password is too easy to guess. Try a short phrase only you would think of.';
  for (const w of [ctx.username, normEmail(ctx.email).split('@')[0]]) if (w && w.length >= 4 && low.includes(w)) return 'Leave your username and email out of your password.';
  return '';
}
const SCRYPT = { N: 16384, r: 8, p: 1, len: 64 };
const scrypt = (pw, salt, o) => new Promise((ok, no) => crypto.scrypt(String(pw).normalize('NFKC'), salt, o.len, { N: o.N, r: o.r, p: o.p, maxmem: 64 * 1024 * 1024 }, (e, k) => (e ? no(e) : ok(k))));
async function hashPassword(pw) {
  const salt = crypto.randomBytes(16), k = await scrypt(pw, salt, SCRYPT);
  return `scrypt$${SCRYPT.N}$${SCRYPT.r}$${SCRYPT.p}$${salt.toString('base64')}$${k.toString('base64')}`;
}
let dummy = null;
async function checkPassword(pw, stored) {
  if (!stored) { dummy = dummy || hashPassword(newToken()); stored = await dummy; pw = `${pw}\u0000x`; }   // same work when there is no account
  const p = String(stored).split('$');
  if (p.length !== 6 || p[0] !== 'scrypt') return false;
  const want = Buffer.from(p[5], 'base64');
  const got = await scrypt(pw, Buffer.from(p[4], 'base64'), { N: +p[1], r: +p[2], p: +p[3], len: want.length });
  return got.length === want.length && crypto.timingSafeEqual(got, want);
}

/* ---------------------------------------------------------------- roles and views */

function roleOf(cfg, u) {
  let r = ROLES.includes(u.role) ? u.role : 'member';
  if (u.verified && cfg.counsellors.some((c) => c.email === u.email) && RANK[r] < RANK.counsellor) r = 'counsellor';
  if (u.verified && cfg.owners.includes(u.email)) r = 'admin';
  return r;
}
const grantedBy = (cfg, u) => (u.verified && cfg.owners.includes(u.email) ? 'OWNER_EMAILS' : u.verified && cfg.counsellors.some((c) => c.email === u.email) && (u.role || 'member') === 'member' ? 'COUNSELLORS' : '');
function selfView(cfg, u) {
  const role = roleOf(cfg, u);
  return { id: u.id, name: u.name, username: u.username, email: u.email, whatsapp: u.whatsapp || '', role, status: u.status, created: u.created, verified: u.verified || 0,
    lastLogin: u.lastLogin || null, title: u.title || '', bio: u.bio || '', avail: u.avail || '', applied: u.apply ? u.apply.at : 0, dashboard: DASH[role] };
}
function adminView(cfg, u, sessions) {
  return { ...selfView(cfg, u), storedRole: u.role || 'member', grantedBy: grantedBy(cfg, u), application: u.apply || null, sessions: sessions == null ? null : sessions };
}

/* ---------------------------------------------------------------- devices and cookies */

function deviceLabel(ua) {
  ua = String(ua || '');
  const b = /Edg\//.test(ua) ? 'Edge' : /OPR\/|Opera/.test(ua) ? 'Opera' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'A browser';
  const o = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Mac OS X|Macintosh/.test(ua) ? 'Mac' : /CrOS/.test(ua) ? 'Chromebook' : /Linux/.test(ua) ? 'Linux' : '';
  return o ? `${b} on ${o}` : b;
}
const isLocal = (h) => /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(String(h || ''));
function sessionCookies(headers, token) {
  const sec = isLocal(headers.host) ? '' : '; Secure', age = token ? IDLE_DAYS * 86400 : 0;
  const c = [
    `sr_sid=${token || ''}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${sec}`,
    `sr_in=${token ? '1' : ''}; Path=/; SameSite=Lax; Max-Age=${age}${sec}`,            // readable flag only: "there may be a session"
  ];
  if (!token) c.push(`sr_session=; Path=/; Max-Age=0${sec}`, `sr_desk=; Path=/; Max-Age=0${sec}`);   // phase-one cookies, retired
  return { 'set-cookie': c };
}
const readToken = (cookie) => { const m = /(?:^|;\s*)sr_sid=([A-Za-z0-9_-]{30,80})/.exec(cookie || ''); return m ? m[1] : null; };

// The new token, sealed with the old one: only whoever holds the old token can open it during the grace period.
function seal(token, next) {
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', crypto.createHash('sha256').update('rotate|' + token).digest(), iv);
  const ct = Buffer.concat([c.update(next, 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), ct]).toString('base64url');
}
function unseal(token, box) {
  try {
    const b = Buffer.from(box, 'base64url'), d = crypto.createDecipheriv('aes-256-gcm', crypto.createHash('sha256').update('rotate|' + token).digest(), b.subarray(0, 12));
    d.setAuthTag(b.subarray(12, 28)); return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8');
  } catch (_) { return null; }
}

/* ---------------------------------------------------------------- sessions */

async function startSession(run, u, headers, now) {
  const token = newToken(), h = sha(token);
  const s = { uid: u.id, sid: newId(), created: now, seen: now, rot: now, dev: deviceLabel(headers['user-agent']) };
  await run([['SET', K.sess(h), JSON.stringify(s), 'EX', IDLE_DAYS * 86400], ['SADD', K.usess(u.id), h]]);
  return token;
}

// Who is signed in on this request? { u, s, h, cookie } or null. Only active accounts have sessions.
async function currentSession(cfg, run, headers, now) {
  const token = readToken(headers.cookie); if (!token) return null;
  let h = sha(token), cookie = {};
  let s = parse((await run([['GET', K.sess(h)]]))[0]);
  if (s && s.moved) {                                    // an old token inside its grace period: hand over the new one again
    const next = unseal(token, s.box); if (!next || sha(next) !== s.moved) return null;
    h = s.moved; s = parse((await run([['GET', K.sess(h)]]))[0]);
    if (s) cookie = sessionCookies(headers, next);
  }
  if (!s || !s.uid) return null;
  const u = parse((await run([['GET', K.user(s.uid)]]))[0]);
  if (!u || u.status !== 'active') { await run([['DEL', K.sess(h)], ['SREM', K.usess(s.uid), h]]); return null; }
  if (!cookie['set-cookie'] && now - (s.rot || 0) > ROTATE_MS) {
    const next = newToken(), nh = sha(next), ns = { ...s, seen: now, rot: now };
    await run([
      ['SET', K.sess(nh), JSON.stringify(ns), 'EX', IDLE_DAYS * 86400], ['SADD', K.usess(u.id), nh],
      ['SET', K.sess(h), JSON.stringify({ moved: nh, box: seal(token, next) }), 'EX', GRACE_S], ['SREM', K.usess(u.id), h],
    ]);
    s = ns; h = nh; cookie = sessionCookies(headers, next);
  } else if (now - (s.seen || 0) > TOUCH_MS) {
    s.seen = now; await run([['SET', K.sess(h), JSON.stringify(s), 'EX', IDLE_DAYS * 86400]]);
  }
  return { u, s, h, cookie };
}

async function endSessions(run, uid, keepH) {
  const hs = (await run([['SMEMBERS', K.usess(uid)]]))[0] || [];
  const drop = hs.filter((x) => x !== keepH);
  if (drop.length) await run([...drop.map((x) => ['DEL', K.sess(x)]), ['SREM', K.usess(uid), ...drop]]);
  return drop.length;
}
async function listSessions(run, uid, curH) {
  const hs = (await run([['SMEMBERS', K.usess(uid)]]))[0] || [];
  if (!hs.length) return [];
  const raws = (await run([['MGET', ...hs.map(K.sess)]]))[0] || [];
  const out = [], dead = [];
  hs.forEach((x, i) => { const s = parse(raws[i]); if (!s || s.moved || !s.sid) dead.push(x); else out.push({ sid: s.sid, dev: s.dev, created: s.created, seen: s.seen, current: x === curH, _h: x }); });
  if (dead.length) await run([['SREM', K.usess(uid), ...dead]]);
  return out.sort((a, b) => (b.current - a.current) || b.seen - a.seen);
}

/* ---------------------------------------------------------------- one-time email tokens */

async function issueToken(run, kind, payload, now) {
  const t = newToken();
  await run([['SET', K.token(sha(t)), JSON.stringify({ k: kind, ...payload, at: now }), 'EX', TTL[kind]]]);
  return t;
}
const tokenOk = (t) => typeof t === 'string' && /^[A-Za-z0-9_-]{30,80}$/.test(t);
async function peekToken(run, t, kind) { if (!tokenOk(t)) return null; const v = parse((await run([['GET', K.token(sha(t))]]))[0]); return v && v.k === kind ? v : null; }
async function takeToken(run, t, kind) { if (!tokenOk(t)) return null; const v = parse((await run([['GETDEL', K.token(sha(t))]]))[0]); return v && v.k === kind ? v : null; }

/* ---------------------------------------------------------------- users */

const getUser = async (run, id) => (id && /^[a-f0-9]{16}$/.test(id) ? parse((await run([['GET', K.user(id)]]))[0]) : null);
const saveUser = (run, u) => run([['SET', K.user(u.id), JSON.stringify(u)]]);
async function findUser(run, ident) {
  const isEmail = /^[^@\s]+@/.test(String(ident).trim()), v = isEmail ? normEmail(ident) : normUsername(ident);
  if (!v) return null;
  const id = (await run([['GET', isEmail ? K.email(v) : K.uname(v)]]))[0];
  const u = await getUser(run, id);
  return u && (isEmail ? u.email : u.username) === v ? u : null;
}
// Take an index key for this id. A key held by nothing, or by a sign-up never confirmed for two days, is released first.
async function claim(run, key, id, now) {
  if ((await run([['SET', key, id, 'NX']]))[0] === 'OK') return true;
  const other = (await run([['GET', key]]))[0];
  if (other === id) return true;
  if (other) {
    const o = await getUser(run, other);
    if (o && !(o.status === 'pending' && !o.verified && now - o.created > STALE_MS)) return false;
    if (o) await removeUser(run, o); else await run([['DEL', key]]);
  }
  return (await run([['SET', key, id, 'NX']]))[0] === 'OK';
}
async function removeUser(run, u) {
  const [a, b, c] = await run([['GET', K.uname(u.username)], ['GET', K.email(u.email)], ['HGET', K.cname, String(u.name || '').toLowerCase()]]);
  await endSessions(run, u.id);
  await run([['DEL', K.user(u.id)], ['DEL', K.data(u.id)], ['DEL', K.myreq(u.id)], ['ZREM', K.users, u.id], ['SREM', K.apply, u.id], ['SREM', K.staff, u.id],
    ...(a === u.id ? [['DEL', K.uname(u.username)]] : []), ...(b === u.id ? [['DEL', K.email(u.email)]] : []),
    ...(c === u.id ? [['HDEL', K.cname, String(u.name).toLowerCase()]] : [])]);
}
async function releaseDeskName(run, u) {
  const key = String(u.name || '').toLowerCase(); if (!key) return;
  if ((await run([['HGET', K.cname, key]]))[0] === u.id) await run([['HDEL', K.cname, key]]);
}
// Phase-one accounts kept My Space data under the email. Move it once, the first time that person signs in.
async function adoptLegacy(run, u) {
  const old = parse((await run([['GET', K.legacy(u.email)]]))[0]);
  if (!old || !old.data) return;
  const cur = parse((await run([['GET', K.data(u.id)]]))[0]) || emptyData();
  const merged = emptyData();
  for (const ns of Object.keys(merged)) merged[ns] = { ...(old.data[ns] || {}), ...(cur[ns] || {}) };
  await run([['SET', K.data(u.id), JSON.stringify(merged)], ['DEL', K.legacy(u.email)]]);
}
async function audit(run, now, by, act, target, detail) {
  const e = { at: now, by: by || '', act, target: target || '', detail: detail ? String(detail).slice(0, 200) : '' };
  await run([['LPUSH', K.audit, JSON.stringify(e)], ['LTRIM', K.audit, 0, 4999]]);
}
const who = (u) => (u ? `@${u.username}` : '');

/* ---------------------------------------------------------------- email */

function mailBody({ heading, lines, button, url, foot }) {
  const text = `${heading}\n\n${lines.join('\n\n')}${url ? `\n\n${button}: ${url}` : ''}\n\n${foot || 'If this was not you, you can ignore this email.'}\n\nSoul and Reason\nWhere the mind meets the soul.`;
  const html = `<!doctype html><html><body style="margin:0;background:#0B132B;padding:28px 12px;font-family:Manrope,Arial,sans-serif;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">
<table role="presentation" width="100%" style="max-width:520px;background:#101a3a;border:1px solid #d2b570;border-radius:10px;" cellpadding="0" cellspacing="0"><tr><td style="padding:34px 30px;color:#ffffff;">
<p style="margin:0 0 6px;font-size:12px;letter-spacing:.14em;color:#e3c98a;">SOUL AND REASON</p>
<h1 style="margin:0 0 16px;font-family:'Cormorant Garamond',Georgia,serif;font-size:30px;line-height:1.15;color:#ffffff;">${esc(heading)}</h1>
${lines.map((l) => `<p style="margin:0 0 16px;font-size:16px;line-height:1.6;color:#e6eaf5;">${esc(l)}</p>`).join('')}
${url ? `<p style="margin:8px 0 24px;"><a href="${esc(url)}" style="display:inline-block;background:#e3c98a;color:#0B132B;font-weight:700;font-size:16px;text-decoration:none;padding:14px 24px;border-radius:6px;">${esc(button)}</a></p>
<p style="margin:0 0 6px;font-size:13px;line-height:1.5;color:#c5cce0;">Or paste this into your browser:<br><span style="word-break:break-all;color:#e3c98a;">${esc(url)}</span></p>` : ''}
<p style="margin:18px 0 0;font-size:13px;line-height:1.5;color:#c5cce0;">${esc(foot || 'If this was not you, you can ignore this email.')}</p>
</td></tr></table></td></tr></table></body></html>`;
  return { text, html };
}
async function sendMail(cfg, fetchImpl, to, subject, opts) {
  if (!mailReady(cfg)) return false;
  const { text, html } = mailBody(opts);
  const body = { from: cfg.from, to: [to], subject, html, text };
  if (cfg.replyTo) body.reply_to = cfg.replyTo;
  try {
    const res = await fetchImpl('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: `Bearer ${cfg.resendKey}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    return res.ok;
  } catch (_) { return false; }
}
const first = (u) => String(u.name || '').split(' ')[0] || 'there';

/* ---------------------------------------------------------------- the request handler: /api/member */

async function handleAccounts(req, deps = {}) {
  const env = deps.env || process.env;
  const cfg = deps.cfg || accountsConfig(env);
  const fetchImpl = deps.fetchImpl || fetch;
  const now = (deps.now || Date.now)();
  const headers = req.headers || {};
  const log = deps.log || ((evt, d) => console.log(JSON.stringify({ evt, ...d })));

  if (!originAllowed(headers, cfg) || headers['x-clarity-client'] !== '1') return err(403, 'forbidden', 'This request was not allowed.');
  const isGet = req.method === 'GET';
  if (!isGet && req.method !== 'POST') return err(405, 'method', 'Use POST.', { allow: 'GET, POST' });
  const body = isGet ? {} : (req.body && typeof req.body === 'object' ? req.body : {});
  if (!isGet && JSON.stringify(body).length > MAX_BODY) return err(413, 'too_large', 'That is too much to save at once.');
  const action = isGet ? 'me' : String(body.action || '');

  if (!storeReady(cfg, deps)) {
    if (action === 'logout') return respond(200, { ok: true }, sessionCookies(headers, ''));
    log('accounts_unavailable', { missing: 'UPSTASH_REDIS_REST_URL / TOKEN' });
    return err(503, 'unavailable', 'Accounts are not switched on yet. My Space still works on this device.');
  }
  const run = runFor(cfg, deps);
  const ipKey = sha(`${cfg.hashSalt}|${req.ip || 'unknown'}`).slice(0, 24);
  const base = cfg.siteUrl || `https://${headers.host || 'localhost'}`;
  const mail = (to, subject, opts) => sendMail(cfg, fetchImpl, to, subject, opts);
  const win = (sec) => Math.floor(now / (sec * 1000));
  const over = async (name, limit, sec) => { const k = `sr:rl:${name}:${win(sec)}`; const [n] = await run([['INCR', k], ['EXPIRE', k, sec]]); return Number(n) > limit; };
  const signedIn = async (u, extraCookie) => {
    const token = await startSession(run, u, headers, now);
    u.lastLogin = { at: now, dev: deviceLabel(headers['user-agent']) };
    await saveUser(run, u);
    await adoptLegacy(run, u);
    return respond(200, { ok: true, user: selfView(cfg, u) }, { ...(extraCookie || {}), ...sessionCookies(headers, token) });
  };
  const statusStop = (u) => (u.status === 'suspended' ? err(403, 'suspended', 'This account is suspended. If you think this is a mistake, write to hello@soulandreason.org.')
    : u.status === 'disabled' ? err(403, 'disabled', 'This account has been closed.') : null);

  try {
    /* ---------- open to everyone ---------- */

    if (action === 'check') {                     // username availability (emails are never checked here: that would reveal who has an account)
      if (await over(`chk:${ipKey}`, 60, 600)) return err(429, 'burst', 'Too many checks. Please wait a few minutes.');
      const u = normUsername(body.username), problem = usernameProblem(u);
      if (problem) return respond(200, { ok: true, username: u, available: false, message: problem });
      const id = (await run([['GET', K.uname(u)]]))[0];
      let free = !id;
      if (id) { const o = await getUser(run, id); free = !o || (o.status === 'pending' && !o.verified && now - o.created > STALE_MS); }
      return respond(200, { ok: true, username: u, available: free, message: free ? 'Available.' : 'That username is taken.' });
    }

    if (action === 'register') {
      if (body.website) return respond(200, { ok: true, email: normEmail(body.email) });           // honeypot
      if (!mailReady(cfg)) return err(503, 'unavailable', 'New accounts are not open yet: the email service is not set up.');
      const name = cleanName(body.name), username = normUsername(body.username), email = normEmail(body.email), pw = body.password;
      const problems = {};
      const np = nameProblem(name); if (np) problems.name = np;
      const up = usernameProblem(username); if (up) problems.username = up;
      if (!validEmail(email)) problems.email = 'Please enter a valid email address.';
      const pp = passwordProblem(pw, { username, email }); if (pp) problems.password = pp;
      if (typeof body.confirm === 'string' && body.confirm !== pw) problems.confirm = 'The passwords do not match.';
      const whatsapp = normPhone(body.whatsapp); if (whatsapp === null) problems.whatsapp = PHONE_HELP;
      if (body.terms !== true) problems.terms = 'Please accept the terms and privacy notice.';
      if (Object.keys(problems).length) return err(400, 'invalid', 'Please check the highlighted fields.', null, { fields: problems });
      if (await over(`reg:${ipKey}`, 8, 3600)) return err(429, 'burst', 'Too many sign-ups from here. Please wait an hour and try again.');

      const id = newId();
      const u = { id, name, username, email, ...(whatsapp ? { whatsapp } : {}), pw: await hashPassword(pw), role: 'member', status: 'pending', created: now, verified: 0, pwAt: now, pwv: 1, terms: { v: TERMS_VERSION, at: now } };
      await saveUser(run, u);
      if (!(await claim(run, K.uname(username), id, now))) {
        await run([['DEL', K.user(id)]]);
        return err(409, 'username_taken', 'That username is taken. Please choose another.', null, { fields: { username: 'That username is taken.' } });
      }
      if (!(await claim(run, K.email(email), id, now))) {
        await run([['DEL', K.uname(username)], ['DEL', K.user(id)]]);
        // Someone already has this email. Tell them, not the person typing: the screen looks the same either way.
        const owner = await findUser(run, email);
        if (owner && !(await over(`dup:${sha(email).slice(0, 24)}`, 2, 3600))) {
          await mail(email, 'Someone tried to create a Soul and Reason account with your email', { heading: 'You already have an account',
            lines: [`Hello ${first(owner)},`, `Someone (perhaps you) just tried to create a new Soul and Reason account with this email address. No new account was made. Your username is @${owner.username}.`],
            button: 'Sign in', url: `${base}/account.html`, foot: 'If you have forgotten your password, use "Forgot password" on the sign-in page. If this was not you, nothing has changed.' });
        }
        log('accounts', { act: 'register', status: 200 });
        return respond(200, { ok: true, email });
      }
      await run([['ZADD', K.users, now, id]]);
      const t = await issueToken(run, 'verify', { uid: id }, now);
      const sent = await mail(email, 'Confirm your Soul and Reason account', { heading: 'Confirm your email',
        lines: [`Welcome, ${first(u)}.`, 'Tap the button to confirm this address and open your account. The link lasts 48 hours.'], button: 'Confirm my email', url: `${base}/account.html#verify=${t}` });
      await audit(run, now, who(u), 'register', who(u));
      log('accounts', { act: 'register', status: 200, sent });
      return respond(200, { ok: true, email, sent });
    }

    if (action === 'resend_verify') {
      const target = String(body.email || body.id || '').trim();
      if (!target) return err(400, 'invalid', 'Please enter your email or username.');
      if (await over(`rsv:${ipKey}`, 6, 3600) || await over(`rsv:${sha(target.toLowerCase()).slice(0, 24)}`, 3, 3600)) return err(429, 'burst', 'Too many emails asked for. Please wait an hour.');
      const u = await findUser(run, target);
      if (u && u.status === 'pending') {
        const t = await issueToken(run, 'verify', { uid: u.id }, now);
        await mail(u.email, 'Confirm your Soul and Reason account', { heading: 'Confirm your email', lines: [`Hello ${first(u)},`, 'Here is a new link to confirm this address. It lasts 48 hours.'], button: 'Confirm my email', url: `${base}/account.html#verify=${t}` });
      }
      return respond(200, { ok: true });
    }

    if (action === 'verify_email') {
      if (await over(`tok:${ipKey}`, 40, 3600)) return err(429, 'burst', 'Too many attempts. Please wait a little while.');
      const t = await takeToken(run, body.token, 'verify');
      const u = t && await getUser(run, t.uid);
      if (!u) return err(400, 'expired', 'That link has expired or was already used. Sign in, and we can send a new one.');
      if (u.status === 'pending') u.status = 'active';
      if (!u.verified) u.verified = now;
      const stop = statusStop(u); if (stop) return stop;
      await audit(run, now, who(u), 'verify_email', who(u));
      return signedIn(u);
    }

    if (action === 'login') {
      const ident = String(body.id || '').trim(), pw = typeof body.password === 'string' ? body.password : '';
      if (!ident || !pw) return err(400, 'invalid', 'Enter your username or email, and your password.');
      if (await over(`li:${ipKey}`, 30, 900)) return err(429, 'burst', 'Too many sign-in attempts from here. Please wait 15 minutes.');
      const fk = K.fails(/^[^@\s]+@/.test(ident) ? normEmail(ident) : normUsername(ident));
      if (Number((await run([['GET', fk]]))[0]) >= MAX_FAILS) return err(429, 'locked', 'Too many tries for this account. Wait 15 minutes, or use "Forgot password".');
      const u = await findUser(run, ident);
      const good = await checkPassword(pw, u ? u.pw : null);
      if (!u || !good) {
        await run([['INCR', fk], ['EXPIRE', fk, LOCK_S]]);
        log('accounts', { act: 'login', status: 401 });
        return err(401, 'bad_login', 'That username or email and password do not match.');
      }
      await run([['DEL', fk]]);
      if (u.status === 'pending') return err(403, 'unverified', 'Please confirm your email first. Check your inbox, or we can send the link again.');
      const stop = statusStop(u); if (stop) return stop;
      log('accounts', { act: 'login', status: 200 });
      return signedIn(u);
    }

    if (action === 'forgot') {
      const target = String(body.email || body.id || '').trim();
      if (!target) return err(400, 'invalid', 'Please enter your email or username.');
      if (!mailReady(cfg)) return err(503, 'unavailable', 'Password reset is not switched on yet: the email service is not set up.');
      if (await over(`fg:${ipKey}`, 10, 3600)) return err(429, 'burst', 'Too many reset emails asked for. Please wait an hour.');
      const u = await findUser(run, target);
      if (u && (u.status === 'active' || u.status === 'pending') && !(await over(`fg:${u.id}`, 3, 3600))) {
        const t = await issueToken(run, 'reset', { uid: u.id, pwv: u.pwv || 0 }, now);
        await mail(u.email, 'Reset your Soul and Reason password', { heading: 'Reset your password',
          lines: [`Hello ${first(u)},`, `Tap the button to choose a new password for @${u.username}. The link lasts 30 minutes and works once. Every device signed in to your account will be signed out.`],
          button: 'Choose a new password', url: `${base}/account.html#reset=${t}`, foot: 'If you did not ask for this, ignore this email: your password stays as it is.' });
      }
      return respond(200, { ok: true });
    }

    if (action === 'reset_check') {
      const t = await peekToken(run, body.token, 'reset'), u = t && await getUser(run, t.uid);
      return respond(200, { ok: true, valid: !!(u && (u.pwv || 0) === t.pwv), username: u ? u.username : '' });
    }

    if (action === 'reset') {
      if (await over(`tok:${ipKey}`, 40, 3600)) return err(429, 'burst', 'Too many attempts. Please wait a little while.');
      const t = await peekToken(run, body.token, 'reset'), u = t && await getUser(run, t.uid);
      if (!u || (u.pwv || 0) !== t.pwv || !(u.status === 'active' || u.status === 'pending')) return err(400, 'expired', 'That link has expired or was already used. Please ask for a new one.');
      const pp = passwordProblem(body.password, u); if (pp) return err(400, 'invalid', pp, null, { fields: { password: pp } });
      if (!(await takeToken(run, body.token, 'reset'))) return err(400, 'expired', 'That link has expired or was already used. Please ask for a new one.');
      u.pw = await hashPassword(body.password); u.pwAt = now; u.pwv = (u.pwv || 0) + 1;
      if (u.status === 'pending') u.status = 'active';
      if (!u.verified) u.verified = now;                          // they proved they own the address
      await endSessions(run, u.id);
      await run([['DEL', K.fails(u.username)], ['DEL', K.fails(u.email)]]);
      await mail(u.email, 'Your Soul and Reason password was changed', { heading: 'Password changed', lines: [`Hello ${first(u)},`, 'Your password was just reset, and every device was signed out.'], foot: 'If this was not you, reset your password now and write to hello@soulandreason.org.' });
      await audit(run, now, who(u), 'password_reset', who(u));
      return signedIn(u);
    }

    if (action === 'link') {                       // "email me a sign-in link": a second way into the same account
      if (body.website) return respond(200, { ok: true });
      const email = normEmail(body.email);
      if (!validEmail(email)) return err(400, 'bad_email', 'Please enter a valid email address.');
      if (!mailReady(cfg)) return err(503, 'unavailable', 'Sign-in by email is not switched on yet.');
      if (await over(`lk:${ipKey}`, 8, 3600) || await over(`lk:${sha(email).slice(0, 24)}`, 4, 3600)) return err(429, 'burst', 'Too many sign-in emails were asked for. Please wait a little while.');
      const u = await findUser(run, email);
      if (u && u.status === 'active') {
        const next = ['desk', 'admin', 'space'].includes(body.next) ? body.next : '';
        const t = await issueToken(run, 'link', { uid: u.id, next }, now);
        await mail(email, 'Your Soul and Reason sign-in link', { heading: 'Your sign-in link', lines: [`Hello ${first(u)},`, 'Tap the button to sign in. The link works once and lasts 15 minutes.'], button: 'Sign in', url: `${base}/account.html#link=${t}` });
      }
      return respond(200, { ok: true });
    }

    if (action === 'login_link' || action === 'verify') {
      if (await over(`tok:${ipKey}`, 40, 3600)) return err(429, 'burst', 'Too many attempts. Please wait a little while.');
      const t = await takeToken(run, body.token, 'link'), u = t && await getUser(run, t.uid);
      if (!u) return err(400, 'expired', 'That link has expired or was already used. Please ask for a new one.');
      if (u.status === 'pending') return err(403, 'unverified', 'Please confirm your email first.');
      const stop = statusStop(u); if (stop) return stop;
      const out = await signedIn(u); out.json.next = t.next || ''; return out;
    }

    if (action === 'confirm_email') {
      const t = await takeToken(run, body.token, 'email'), u = t && await getUser(run, t.uid);
      if (!u || (u.pwv || 0) !== t.pwv) return err(400, 'expired', 'That link has expired or was already used.');
      const old = u.email;
      if (old !== t.email) {
        if (!(await claim(run, K.email(t.email), u.id, now))) return err(409, 'email_taken', 'That email is now used by another account.');
        if ((await run([['GET', K.email(old)]]))[0] === u.id) await run([['DEL', K.email(old)]]);
        u.email = t.email; u.verified = now;
        await saveUser(run, u);
        await mail(old, 'Your Soul and Reason email was changed', { heading: 'Email changed', lines: [`Hello ${first(u)},`, `Your account @${u.username} now uses a different email address.`], foot: 'If this was not you, write to hello@soulandreason.org straight away.' });
        await audit(run, now, who(u), 'email_change', who(u));
      }
      const cur = await currentSession(cfg, run, headers, now);
      return respond(200, { ok: true, email: u.email, user: cur && cur.u.id === u.id ? selfView(cfg, u) : null }, cur ? cur.cookie : {});
    }

    if (action === 'logout') {
      const cur = await currentSession(cfg, run, headers, now).catch(() => null);
      if (cur) {
        if (body.everywhere) { await endSessions(run, cur.u.id); await audit(run, now, who(cur.u), 'sign_out_everywhere', who(cur.u)); }
        else await run([['DEL', K.sess(cur.h)], ['SREM', K.usess(cur.u.id), cur.h]]);
      }
      return respond(200, { ok: true }, sessionCookies(headers, ''));
    }

    /* ---------- everything below needs a session ---------- */

    const cur = await currentSession(cfg, run, headers, now);
    if (!cur) return err(401, 'signed_out', 'You are signed out.', sessionCookies(headers, ''));
    const { u } = cur, refresh = cur.cookie, role = roleOf(cfg, u);

    if (action === 'me') {
      const data = parse((await run([['GET', K.data(u.id)]]))[0]) || emptyData();
      return respond(200, { ok: true, user: selfView(cfg, u), email: u.email, created: u.created, data: viewOf(data) }, refresh);
    }

    if (action === 'sync') {
      const data = mergeChanges(parse((await run([['GET', K.data(u.id)]]))[0]) || emptyData(), body.changes, now);
      await run([['SET', K.data(u.id), JSON.stringify(data)]]);
      return respond(200, { ok: true, user: selfView(cfg, u), email: u.email, data: viewOf(data), at: now }, refresh);
    }

    if (action === 'export') {
      const data = parse((await run([['GET', K.data(u.id)]]))[0]) || emptyData();
      const { dashboard, ...me } = selfView(cfg, u);
      return respond(200, { ok: true, export: { account: { ...me, created: new Date(u.created).toISOString() }, data: viewOf(data) } }, refresh);
    }

    if (action === 'profile') {
      const name = cleanName(body.name), np = nameProblem(name);
      if (np) return err(400, 'invalid', np, null, { fields: { name: np } });
      let wa;
      if (typeof body.whatsapp === 'string') { wa = normPhone(body.whatsapp); if (wa === null) return err(400, 'invalid', PHONE_HELP, null, { fields: { whatsapp: PHONE_HELP } }); }
      if (name !== u.name) { await releaseDeskName(run, u); u.name = name; }
      if (wa !== undefined) { if (wa) u.whatsapp = wa; else delete u.whatsapp; }
      if (RANK[role] >= RANK.counsellor) {
        if (typeof body.title === 'string') u.title = cleanName(body.title).slice(0, 80);
        if (typeof body.bio === 'string') u.bio = String(body.bio).replace(/[\u0000-\u0008\u000b-\u001f<>]/g, '').trim().slice(0, 600);
        if (typeof body.avail === 'string') u.avail = cleanName(body.avail).slice(0, 200);
      }
      u.updated = now;
      await saveUser(run, u);
      return respond(200, { ok: true, user: selfView(cfg, u) }, refresh);
    }

    if (action === 'password') {
      if (!(await checkPassword(String(body.current || ''), u.pw))) return err(400, 'bad_password', 'Your current password is not right.', null, { fields: { current: 'Not right.' } });
      const pp = passwordProblem(body.password, u); if (pp) return err(400, 'invalid', pp, null, { fields: { password: pp } });
      u.pw = await hashPassword(body.password); u.pwAt = now; u.pwv = (u.pwv || 0) + 1;
      await saveUser(run, u);
      const ended = await endSessions(run, u.id, cur.h);
      await mail(u.email, 'Your Soul and Reason password was changed', { heading: 'Password changed', lines: [`Hello ${first(u)},`, 'Your password was just changed. Other devices were signed out.'], foot: 'If this was not you, reset your password now and write to hello@soulandreason.org.' });
      await audit(run, now, who(u), 'password_change', who(u));
      return respond(200, { ok: true, signedOutOthers: ended }, refresh);
    }

    if (action === 'email') {
      if (!(await checkPassword(String(body.password || ''), u.pw))) return err(400, 'bad_password', 'Your password is not right.', null, { fields: { password: 'Not right.' } });
      const email = normEmail(body.email);
      if (!validEmail(email)) return err(400, 'invalid', 'Please enter a valid email address.', null, { fields: { email: 'Please enter a valid email address.' } });
      if (email === u.email) return err(400, 'invalid', 'That is already your email.', null, { fields: { email: 'That is already your email.' } });
      if (!mailReady(cfg)) return err(503, 'unavailable', 'Changing email is not switched on yet: the email service is not set up.');
      if (await over(`em:${u.id}`, 4, 3600)) return err(429, 'burst', 'Too many changes asked for. Please wait an hour.');
      const taken = (await run([['GET', K.email(email)]]))[0];
      if (!taken) {                                      // same answer either way: this never reveals whether another account uses that address
        const t = await issueToken(run, 'email', { uid: u.id, email, pwv: u.pwv || 0 }, now);
        await mail(email, 'Confirm your new Soul and Reason email', { heading: 'Confirm your new email', lines: [`Hello ${first(u)},`, `Tap the button to use this address for @${u.username}. The link lasts one hour.`], button: 'Confirm this email', url: `${base}/account.html#email=${t}` });
        await mail(u.email, 'A change of email was requested', { heading: 'Change of email requested', lines: [`Hello ${first(u)},`, 'Someone signed in to your account asked to change its email address. Nothing changes until the new address is confirmed.'], foot: 'If this was not you, change your password now.' });
      }
      return respond(200, { ok: true, pending: email }, refresh);
    }

    if (action === 'sessions') return respond(200, { ok: true, sessions: (await listSessions(run, u.id, cur.h)).map(({ _h, ...s }) => s) }, refresh);

    if (action === 'revoke') {
      const list = await listSessions(run, u.id, cur.h);
      if (body.others) { const n = await endSessions(run, u.id, cur.h); await audit(run, now, who(u), 'sign_out_others', who(u)); return respond(200, { ok: true, ended: n }, refresh); }
      const s = list.find((x) => x.sid === String(body.sid || ''));
      if (!s) return err(404, 'not_found', 'That device is already signed out.');
      await run([['DEL', K.sess(s._h)], ['SREM', K.usess(u.id), s._h]]);
      return respond(200, { ok: true, ended: 1 }, s.current ? sessionCookies(headers, '') : refresh);
    }

    if (action === 'apply') {                        // a member asks to join the care team; only the admin can say yes
      if (role !== 'member') return err(400, 'invalid', 'You are already on the care team.');
      if (body.withdraw) { delete u.apply; await saveUser(run, u); await run([['SREM', K.apply, u.id]]); return respond(200, { ok: true, user: selfView(cfg, u) }, refresh); }
      const note = String(body.note || '').replace(/[\u0000-\u0008\u000b-\u001f<>]/g, '').trim().slice(0, 1000);
      if (note.length < 20) return err(400, 'invalid', 'Please say a little about your training and how you serve (20 characters or more).');
      u.apply = { at: now, note };
      await saveUser(run, u); await run([['SADD', K.apply, u.id]]);
      await audit(run, now, who(u), 'counsellor_apply', who(u));
      return respond(200, { ok: true, user: selfView(cfg, u) }, refresh);
    }

    if (action === 'requests') {                     // this person's own Edifying Room requests, and where each one stands
      const lines = (await run([['LRANGE', K.myreq(u.id), 0, 49]]))[0] || [];
      const refs = lines.map((l) => String(l).split('|')[0]).filter((r) => /^TR-[0-9A-F]{10}$/.test(r));
      if (!refs.length) return respond(200, { ok: true, requests: [] }, refresh);
      const res = await run([...refs.map((r) => ['EXISTS', `tr:req:${r}`]), ['HMGET', 'tr:done', ...refs], ['HMGET', 'tr:assign', ...refs]]);
      const done = res[refs.length] || [], asg = res[refs.length + 1] || [];
      const requests = lines.map((l, i) => {
        const [ref, at, channel] = String(l).split('|'); const a = parse(asg[i]);
        const status = done[i] ? 'handled' : !Number(res[i]) ? 'closed' : a && a.name ? 'assigned' : 'received';
        return { ref, at, channel: channel || '', status, with: status === 'assigned' ? String(a.name).split(' ')[0] : '' };
      });
      return respond(200, { ok: true, requests }, refresh);
    }

    if (action === 'desk_requests' || action === 'desk_handled') {   // a counsellor's own assigned requests, and nobody else's
      if (RANK[role] < RANK.counsellor) return err(403, 'forbidden', 'This is for the care team.');
      if (!cfg.trKey) return respond(200, { ok: true, requests: [], note: 'Edifying Room requests need TEARING_ROOM_KEY.' }, refresh);
      const flat = (await run([['HGETALL', 'tr:assign']]))[0] || [];
      const pairs = Array.isArray(flat) ? flat : Object.entries(flat).flat();
      const mine = [];
      for (let i = 0; i < pairs.length; i += 2) { const a = parse(pairs[i + 1]); if (a && a.email === u.email) mine.push(pairs[i]); }
      if (action === 'desk_handled') {
        const ref = String(body.ref || '');
        if (!mine.includes(ref)) return err(404, 'not_found', 'That request is not assigned to you.');
        await run([['HSET', 'tr:done', ref, JSON.stringify({ at: new Date(now).toISOString(), by: u.name })]]);
        await audit(run, now, who(u), 'request_handled', ref);
        return respond(200, { ok: true }, refresh);
      }
      if (!mine.length) return respond(200, { ok: true, requests: [] }, refresh);
      const res = await run([['MGET', ...mine.map((r) => `tr:req:${r}`)], ['HMGET', 'tr:done', ...mine]]);
      const requests = mine.map((ref, i) => {
        const raw = res[0][i]; if (!raw) return null;
        let p = null; try { p = decrypt(raw, cfg.trKey); } catch (_) { return { ref, unreadable: true }; }
        return { ref, at: p.at || p.created || '', channel: p.channel || '', name: p.name || '', email: p.email || '', times: p.times || '', access: p.access || '', previous: p.previous || '', text: p.description || '', handled: !!res[1][i] };
      }).filter(Boolean);
      return respond(200, { ok: true, requests }, refresh);
    }

    if (action === 'delete') {
      if (body.confirm !== true) return err(400, 'confirm', 'Please confirm that you want to delete your account.');
      if (!(await checkPassword(String(body.password || ''), u.pw))) return err(400, 'bad_password', 'Your password is not right.', null, { fields: { password: 'Not right.' } });
      await removeUser(run, u);
      await audit(run, now, who(u), 'account_delete', who(u));
      return respond(200, { ok: true }, sessionCookies(headers, ''));
    }

    return err(400, 'action', 'Unknown request.');
  } catch (e) {
    log('accounts_error', { act: action, reason: String(e && e.message).slice(0, 40) });
    return err(503, 'unavailable', 'We could not reach the accounts service just now. Please try again.');
  }
}

/* ---------------------------------------------------------------- used by the desk, the admin and the Edifying Room */

// Who is at the counsellor desk? An active account with the counsellor or admin role, whose display name is theirs alone.
async function deskIdentity(headers, deps = {}) {
  const cfg = deps.cfg || accountsConfig(deps.env || process.env);
  if (!storeReady(cfg, deps)) return null;
  const run = runFor(cfg, deps), now = (deps.now || Date.now)();
  const cur = await currentSession(cfg, run, headers || {}, now); if (!cur) return null;
  const role = roleOf(cfg, cur.u); if (RANK[role] < RANK.counsellor) return { denied: 'role', name: cur.u.name };
  const key = cur.u.name.toLowerCase();
  if (cfg.operatorNames.includes(key)) return { denied: 'name', name: cur.u.name };
  const [set, held] = await run([['HSETNX', K.cname, key, cur.u.id], ['HGET', K.cname, key]]);
  if (!Number(set) && held !== cur.u.id) return { denied: 'name', name: cur.u.name };
  return { id: cur.u.id, name: cur.u.name, email: cur.u.email, username: cur.u.username, role, cookie: cur.cookie };
}
// For the admin: an active account with the admin role.
async function adminIdentity(headers, deps = {}) {
  const cfg = deps.cfg || accountsConfig(deps.env || process.env);
  if (!storeReady(cfg, deps)) return null;
  const run = runFor(cfg, deps);
  const cur = await currentSession(cfg, run, headers || {}, (deps.now || Date.now)());
  return cur && roleOf(cfg, cur.u) === 'admin' ? { id: cur.u.id, username: cur.u.username, name: cur.u.name, cookie: cur.cookie } : null;
}
// For the Edifying Room: the signed-in person's id, so a request can be shown back to them. Never throws.
async function sessionUserId(headers, deps = {}) {
  try {
    const cfg = deps.cfg || accountsConfig(deps.env || process.env);
    if (!storeReady(cfg, deps) || !readToken((headers || {}).cookie)) return null;
    const cur = await currentSession(cfg, runFor(cfg, deps), headers, (deps.now || Date.now)());
    return cur ? cur.u.id : null;
  } catch (_) { return null; }
}
// The verified care team: COUNSELLORS plus accounts given the counsellor or admin role.
async function staffList(run, cfg) {
  const ids = (await run([['SMEMBERS', K.staff]]))[0] || [];
  const raws = ids.length ? (await run([['MGET', ...ids.map(K.user)]]))[0] : [];
  const out = cfg.counsellors.map((c) => ({ name: c.name, email: c.email }));
  for (const raw of raws || []) { const u = parse(raw); if (u && u.status === 'active' && RANK[roleOf(cfg, u)] >= RANK.counsellor && !out.some((x) => x.email === u.email)) out.push({ name: u.name, email: u.email }); }
  return out;
}

/* ---------------------------------------------------------------- admin actions on accounts */

const PAGE = 50;
async function adminAccounts(run, cfg, actor, b, now) {
  const by = actor.username ? `@${actor.username}` : 'admin key';
  const a = String(b.action || '');
  const sessionsOf = async (us) => (us.length ? (await run(us.map((u) => ['SCARD', K.usess(u.id)]))).map(Number) : []);

  if (a === 'accounts') {
    const filter = ['all', 'applications', 'staff', 'pending', 'suspended'].includes(b.filter) ? b.filter : 'all';
    const q = String(b.q || '').trim();
    if (q) { const u = await findUser(run, q); return { items: u ? [adminView(cfg, u, (await sessionsOf([u]))[0])] : [], next: null }; }
    let ids, next = null;
    if (filter === 'applications') ids = (await run([['SMEMBERS', K.apply]]))[0] || [];
    else {
      const off = Math.max(0, Math.floor(+b.offset) || 0), take = filter === 'all' ? PAGE : 2000;
      ids = (await run([['ZREVRANGE', K.users, off, off + take - 1]]))[0] || [];
      if (filter === 'all' && ids.length === PAGE) next = off + PAGE;
    }
    const raws = ids.length ? (await run([['MGET', ...ids.map(K.user)]]))[0] : [];
    let us = (raws || []).map(parse).filter(Boolean);
    if (filter === 'staff') us = us.filter((u) => RANK[roleOf(cfg, u)] >= RANK.counsellor);
    if (filter === 'pending') us = us.filter((u) => u.status === 'pending');
    if (filter === 'suspended') us = us.filter((u) => u.status === 'suspended' || u.status === 'disabled');
    if (filter === 'applications') us = us.filter((u) => u.apply).sort((x, y) => x.apply.at - y.apply.at);
    us = us.slice(0, filter === 'all' ? PAGE : 200);
    const counts = await sessionsOf(us);
    return { items: us.map((u, i) => adminView(cfg, u, counts[i])), next };
  }

  if (a === 'audit') {
    const off = Math.max(0, Math.floor(+b.offset) || 0);
    const [rows, total] = await run([['LRANGE', K.audit, off, off + PAGE - 1], ['LLEN', K.audit]]);
    return { items: (rows || []).map(parse).filter(Boolean), next: off + (rows || []).length < Number(total) ? off + PAGE : null };
  }

  const u = await getUser(run, String(b.id || ''));
  if (!u) return { error: [404, 'not_found', 'That account no longer exists.'] };
  const self = actor.id && actor.id === u.id;

  if (a === 'account_role') {
    const role = String(b.role || '');
    if (!ROLES.includes(role)) return { error: [400, 'invalid', 'Choose member, counsellor or admin.'] };
    if (self) return { error: [400, 'self', 'You cannot change your own role. Ask another admin.'] };
    if (u.status === 'pending') return { error: [400, 'invalid', 'This person has not confirmed their email yet.'] };
    const before = u.role || 'member';
    u.role = role;
    if (role !== 'member') { delete u.apply; await run([['SREM', K.apply, u.id], ['SADD', K.staff, u.id]]); }
    else { await run([['SREM', K.staff, u.id]]); await releaseDeskName(run, u); }
    await saveUser(run, u);
    await audit(run, now, by, 'role', who(u), `${before} -> ${role}`);
    return { item: adminView(cfg, u, (await sessionsOf([u]))[0]) };
  }

  if (a === 'account_status') {
    const status = String(b.status || '');
    if (!['active', 'suspended', 'disabled'].includes(status)) return { error: [400, 'invalid', 'Choose active, suspended or disabled.'] };
    if (self) return { error: [400, 'self', 'You cannot change your own account status.'] };
    const before = u.status;
    u.status = status === 'active' && !u.verified ? 'pending' : status;
    await saveUser(run, u);
    let ended = 0;
    if (u.status !== 'active') ended = await endSessions(run, u.id);
    await audit(run, now, by, 'status', who(u), `${before} -> ${u.status}${ended ? `, ${ended} session(s) ended` : ''}`);
    return { item: adminView(cfg, u, (await sessionsOf([u]))[0]) };
  }

  if (a === 'account_revoke') {
    const ended = await endSessions(run, u.id);
    await audit(run, now, by, 'revoke_sessions', who(u), `${ended} session(s)`);
    return { item: adminView(cfg, u, 0), ended };
  }

  if (a === 'account_decline') {
    if (!u.apply) return { item: adminView(cfg, u, (await sessionsOf([u]))[0]) };
    delete u.apply; await saveUser(run, u); await run([['SREM', K.apply, u.id]]);
    await audit(run, now, by, 'application_declined', who(u));
    return { item: adminView(cfg, u, (await sessionsOf([u]))[0]) };
  }

  return { error: [400, 'action', 'Unknown request.'] };
}

module.exports = {
  handleAccounts, accountsConfig, deskIdentity, audit, adminIdentity, sessionUserId, staffList, adminAccounts, makeRun, runFor, storeReady,
  hashPassword, checkPassword, passwordProblem, normPhone, usernameProblem, nameProblem, normUsername, normEmail, roleOf, currentSession, deviceLabel,
  K, IDLE_DAYS, ROTATE_MS, GRACE_S, TERMS_VERSION, DASH,
};
