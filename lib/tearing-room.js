'use strict';
// Edifying Room: private request intake. Deliberately conservative:
//  - Off unless the owner sets TEARING_ROOM_OPEN=1 AND a durable store AND an encryption key exist.
//  - Never says "received" unless the request was really written to the store.
//  - Sensitive fields are encrypted (AES-256-GCM) before storage, auto-expire, and are never logged.
//  - No age gate (owner's decision). Visitors are not asked their age.
const crypto = require('crypto');
const { getConfig, originAllowed, visitorKey } = require('./clarity-core');
const { detectCrisis } = require('./crisis');

const CONSENT_VERSION = '2026-12-v2';  // v2: requests are kept until deleted, not auto-deleted
const HEADERS = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' };
const respond = (status, json, extra = {}) => ({ status, json, headers: { ...HEADERS, ...extra } });
const fail = (status, code, message, extra) => respond(status, { ok: false, error: { code, message } }, extra);
const CHANNELS = ['text', 'voice', 'appointment'];
// Optional, from the Clarity Desk's "Speak to someone" form: what it is about, and which guided path the visitor was on.
const CATEGORIES = ['listen', 'prayer', 'decision', 'faith', 'relationships', 'grief', 'other'];

function parseKey(raw) {
  if (!raw) return null;
  const s = String(raw).trim();
  let b = null;
  if (/^[0-9a-fA-F]{64}$/.test(s)) b = Buffer.from(s, 'hex');
  else { try { b = Buffer.from(s, 'base64'); } catch (_) { b = null; } }
  return b && b.length === 32 ? b : null;
}

function trConfig(env) {
  const base = getConfig(env);
  const key = parseKey(env.TEARING_ROOM_KEY);
  // Requests are kept until someone deletes them (read-tearing-requests.js --delete). Set TEARING_ROOM_RETENTION_DAYS (1-365) to auto-delete instead.
  const set = parseInt(env.TEARING_ROOM_RETENTION_DAYS, 10);
  const days = set > 0 ? Math.min(365, set) : 0;
  const durable = !!(base.upstashUrl && base.upstashToken);
  return { base, key, durable, retentionSec: days * 86400, retentionDays: days || null, webhook: env.TEARING_ROOM_NOTIFY_WEBHOOK || '',
    open: env.TEARING_ROOM_OPEN === '1' && !!key && durable };
}

function encrypt(obj, key) {
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', key, iv);
  const ct = Buffer.concat([c.update(JSON.stringify(obj), 'utf8'), c.final()]);
  return 'v1.' + Buffer.concat([iv, c.getAuthTag(), ct]).toString('base64');
}
function decrypt(str, key) {
  if (!str || !str.startsWith('v1.')) throw new Error('bad_format');
  const raw = Buffer.from(str.slice(3), 'base64');
  const d = crypto.createDecipheriv('aes-256-gcm', key, raw.subarray(0, 12));
  d.setAuthTag(raw.subarray(12, 28));
  return JSON.parse(Buffer.concat([d.update(raw.subarray(28)), d.final()]).toString('utf8'));
}

const clean = (v, max) => String(v == null ? '' : v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, max);

function validate(b) {
  if (!b || typeof b !== 'object') return { ok: false, http: 400, code: 'bad_request', message: 'That request could not be read.' };
  if (clean(b.website, 50)) return { ok: true, bot: true };
  if (b.consent !== true) return { ok: false, http: 400, code: 'consent', message: 'Please read and agree to how this service works before sending.' };
  if (!CHANNELS.includes(b.channel)) return { ok: false, http: 400, code: 'channel', message: 'Please choose how you would like to talk.' };
  const email = clean(b.email, 254).toLowerCase();
  if (!/^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']{2,}$/.test(email)) return { ok: false, http: 400, code: 'email', message: 'Please enter an email address we can reply to.' };
  const idem = clean(b.idem, 64);
  if (!/^[a-z0-9-]{16,64}$/.test(idem)) return { ok: false, http: 400, code: 'bad_request', message: 'That request could not be read.' };
  const previous = ['yes', 'no', 'unsure', ''].includes(b.previous) ? b.previous : '';
  const category = CATEGORIES.includes(b.category) ? b.category : '';
  const source = b.source === 'desk' ? 'desk' : '';
  const path = /^[a-z0-9-]{1,40}$/.test(String(b.path || '')) ? String(b.path) : '';
  return { ok: true, idem, rec: { name: clean(b.name, 80), email, channel: b.channel, previous, description: clean(b.description, 1500), access: clean(b.access, 300), times: clean(b.times, 200), category, source, path } };
}

const newRef = () => 'TR-' + crypto.randomBytes(5).toString('hex').toUpperCase();

function makePipeline(cfg, fetchImpl) {
  return async (commands) => {
    const res = await fetchImpl(`${cfg.base.upstashUrl}/pipeline`, { method: 'POST', headers: { Authorization: `Bearer ${cfg.base.upstashToken}`, 'Content-Type': 'application/json' }, body: JSON.stringify(commands) });
    if (!res.ok) throw new Error('store_http_' + res.status);
    return res.json();
  };
}

async function handleTearingRoom(req, deps = {}) {
  const env = deps.env || process.env;
  const cfg = trConfig(env);
  const fetchImpl = deps.fetchImpl || fetch;
  const log = deps.log || ((evt, f) => console.log(JSON.stringify({ evt, ...f })));
  const now = deps.now ? deps.now() : Date.now();
  const headers = req.headers || {};

  if (req.method === 'GET') return respond(200, { ok: true, open: cfg.open, minors: false });
  if (req.method !== 'POST') return fail(405, 'method', 'Method not allowed.', { allow: 'GET, POST' });
  if (!originAllowed(headers, cfg.base) || headers['x-clarity-client'] !== '1') return fail(403, 'forbidden', 'This request was not allowed.');

  let body = req.body;
  if (typeof body === 'string') {
    if (body.length > 9000) return fail(413, 'too_long', 'That was too long to send. Please shorten it.');
    try { body = JSON.parse(body); } catch (_) { body = null; }
  }
  const v = validate(body);
  if (!v.ok) { log('tearing_room', { status: v.http, code: v.code }); return fail(v.http, v.code, v.message); }
  if (v.bot) return respond(200, { ok: true, ref: 'TR-0000000000' });

  if (!cfg.open) {
    log('tearing_room', { status: 503, reason: 'not_open' });
    return fail(503, 'not_open', 'Online requests are not open yet. Nothing was sent.');
  }

  const pipe = deps.pipeline || makePipeline(cfg, fetchImpl);
  try {
    const vkey = visitorKey(req.ip, cfg.base);
    const mk = `tr:rl:m:${Math.floor(now / 60000)}:${vkey}`, dk = `tr:rl:d:${new Date(now).toISOString().slice(0, 10)}:${vkey}`;
    const rl = await pipe([['INCR', mk], ['EXPIRE', mk, 120], ['INCR', dk], ['EXPIRE', dk, 90000]]);
    if (Number(rl[0].result) > 3 || Number(rl[2].result) > 8) return fail(429, 'burst', 'Please wait a little before sending again.', { 'retry-after': '60' });

    const ref = newRef();
    const claim = await pipe([['SET', `tr:idem:${v.idem}`, ref, 'NX', 'EX', 86400], ['GET', `tr:idem:${v.idem}`]]);
    const existing = claim[1] && claim[1].result;
    if (claim[0].result !== 'OK' && existing) return respond(200, { ok: true, ref: existing, duplicate: true });

    const iso = new Date(now).toISOString();
    // A safety flag for the receiving team, from the same check the Clarity Desk uses. Stored encrypted with the request.
    const flag = detectCrisis(`${v.rec.description} ${v.rec.access}`) || '';
    const payload = { ...v.rec, flag, consent: { version: CONSENT_VERSION, at: iso }, created: iso };
    const T = cfg.retentionSec;
    const w = await pipe([
      ['SET', `tr:req:${ref}`, encrypt(payload, cfg.key), ...(T ? ['EX', T] : [])],
      ['LPUSH', 'tr:queue', `${ref}|${iso}|${v.rec.channel}`],
      ...(T ? [['EXPIRE', 'tr:queue', T]] : []),
    ]);
    if (w.some((x) => x && x.error)) {
      await pipe([['DEL', `tr:req:${ref}`], ['DEL', `tr:idem:${v.idem}`]]).catch(() => {});
      throw new Error('store_write_failed');
    }

    let notified = false;
    if (cfg.webhook && /^https:\/\//.test(cfg.webhook)) {
      try {
        const ac = new AbortController(); const t = setTimeout(() => ac.abort(), 4000);
        const r = await fetchImpl(cfg.webhook, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text: `Edifying Room: new ${v.rec.channel} request ${ref}` }), signal: ac.signal });
        clearTimeout(t); notified = !!(r && r.ok);
      } catch (_) { notified = false; }
    }
    // Signed in? Keep the reference on their account so they can see where it stands in My Space (status only: the text stays encrypted here).
    let linked = false;
    try {
      const uid = deps.sessionUserId ? await deps.sessionUserId(req.headers || {}) : await require('./accounts').sessionUserId(req.headers || {}, { env: deps.env, fetchImpl, now: () => now });
      if (uid) { const l = await pipe([['LPUSH', `tr:user:${uid}`, `${ref}|${iso}|${v.rec.channel}`], ['LTRIM', `tr:user:${uid}`, 0, 49]]); linked = !l.some((x) => x && x.error); }
    } catch (_) { linked = false; }
    log('tearing_room', { status: 200, channel: v.rec.channel, source: v.rec.source || 'room', notified, linked }); // never the content
    return respond(200, { ok: true, ref, retentionDays: cfg.retentionDays, linked });
  } catch (e) {
    log('tearing_room', { status: 503, reason: String(e && e.message).slice(0, 40) });
    return fail(503, 'unavailable', 'We could not save your request, so it has NOT been received. Please try again, or email us instead.');
  }
}

module.exports = { handleTearingRoom, makePipeline, clean, validate, trConfig, encrypt, decrypt, parseKey, CONSENT_VERSION, CATEGORIES };
