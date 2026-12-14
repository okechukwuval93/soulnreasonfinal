'use strict';
// Testimony submissions. A testimony is NEVER published automatically: it is stored encrypted in a private review queue,
// and a person from the team reads it, checks with the sender where needed, and only then adds it to the site.
//  - Closed unless TESTIMONY_OPEN=1 AND a durable store AND the encryption key exist.
//  - Explicit consent to publication is required; the sender chooses how their name is shown.
//  - Honest failure: never says "received" unless it was written to the store.
const crypto = require('crypto');
const { originAllowed, visitorKey } = require('./clarity-core');
const { trConfig, encrypt, makePipeline, clean } = require('./tearing-room');

const HEADERS = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' };
const respond = (status, json, extra = {}) => ({ status, json, headers: { ...HEADERS, ...extra } });
const fail = (status, code, message, extra) => respond(status, { ok: false, error: { code, message } }, extra);
const SHOW = ['full', 'first', 'anonymous'];
const TTL = 60 * 60 * 24 * 90; // pending testimonies not reviewed within 90 days are deleted automatically

function testimonyConfig(env) { const tr = trConfig(env); return { tr, open: env.TESTIMONY_OPEN === '1' && !!tr.key && tr.durable }; }

function validate(b) {
  if (!b || typeof b !== 'object') return { ok: false, http: 400, code: 'bad_request', message: 'That could not be read.' };
  if (clean(b.website, 50)) return { ok: true, bot: true };
  if (b.consent !== true) return { ok: false, http: 400, code: 'consent', message: 'Please agree to the testimony being reviewed and, if approved, published.' };
  const story = clean(b.story, 1500);
  if (story.length < 20) return { ok: false, http: 400, code: 'story', message: 'Please write a little more. A few sentences is enough.' };
  const showAs = SHOW.includes(b.showAs) ? b.showAs : 'anonymous';
  const email = clean(b.email, 254).toLowerCase();
  if (email && !/^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']{2,}$/.test(email)) return { ok: false, http: 400, code: 'email', message: 'That email address does not look right. You can leave it empty.' };
  const idem = clean(b.idem, 64);
  if (!/^[a-z0-9-]{16,64}$/.test(idem)) return { ok: false, http: 400, code: 'bad_request', message: 'That could not be read.' };
  return { ok: true, idem, rec: { name: clean(b.name, 80), showAs, country: clean(b.country, 60), issue: clean(b.issue, 100), story, email } };
}

async function notify(cfg, fetchImpl) {
  const hook = cfg.tr.webhook; if (!hook || !/^https:\/\//.test(hook)) return false;
  try { const ac = new AbortController(); const t = setTimeout(() => ac.abort(), 4000);
    const r = await fetchImpl(hook, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text: 'Soul and Reason: a new testimony is waiting for review' }), signal: ac.signal }); clearTimeout(t); return !!(r && r.ok); } catch (_) { return false; }
}

async function handleTestimony(req, deps = {}) {
  const env = deps.env || process.env, cfg = testimonyConfig(env), headers = req.headers || {};
  const now = deps.now ? deps.now() : Date.now();
  const fetchImpl = deps.fetchImpl || fetch;
  const log = deps.log || ((evt, f) => console.log(JSON.stringify({ evt, ...f })));
  const pipe = deps.pipeline || (cfg.tr.durable ? makePipeline(cfg.tr, fetchImpl) : null);

  if (req.method === 'GET') return respond(200, { ok: true, open: cfg.open && !!pipe });
  if (req.method !== 'POST') return fail(405, 'method', 'Method not allowed.', { allow: 'GET, POST' });
  if (!originAllowed(headers, cfg.tr.base) || headers['x-clarity-client'] !== '1') return fail(403, 'forbidden', 'This request was not allowed.');
  let b = req.body;
  if (typeof b === 'string') { if (b.length > 8000) return fail(413, 'too_long', 'That was too long to send.'); try { b = JSON.parse(b); } catch (_) { b = null; } }
  const v = validate(b);
  if (!v.ok) return fail(v.http, v.code, v.message);
  if (v.bot) return respond(200, { ok: true, ref: 'TM-0000000000' });
  if (!cfg.open || !pipe) return fail(503, 'not_open', 'Online testimonies are not open yet, so nothing was sent. You can email your testimony to the team instead.');
  try {
    const rk = `tm:rl:${Math.floor(now / 3600000)}:${visitorKey(req.ip, cfg.tr.base)}`;
    const rl = await pipe([['INCR', rk], ['EXPIRE', rk, 7200]]);
    if (Number(rl[0].result) > 3) return fail(429, 'burst', 'Please wait a little before sending another.', { 'retry-after': '1800' });
    const ref = 'TM-' + crypto.randomBytes(5).toString('hex').toUpperCase();
    const claim = await pipe([['SET', `tm:idem:${v.idem}`, ref, 'NX', 'EX', 86400], ['GET', `tm:idem:${v.idem}`]]);
    if (claim[0].result !== 'OK') return respond(200, { ok: true, ref: claim[1].result, repeat: true, published: false });
    const w = await pipe([['SET', `tm:item:${ref}`, encrypt({ ...v.rec, at: new Date(now).toISOString() }, cfg.tr.key), 'EX', TTL], ['LPUSH', 'tm:queue', `${ref}|${new Date(now).toISOString()}`], ['EXPIRE', 'tm:queue', TTL]]);
    if (w.some((x) => x && x.error)) { await pipe([['DEL', `tm:item:${ref}`], ['DEL', `tm:idem:${v.idem}`]]).catch(() => {}); throw new Error('store_write_failed'); }
    const notified = await notify(cfg, fetchImpl);
    log('testimony', { status: 200, notified });
    return respond(200, { ok: true, ref, published: false });
  } catch (e) {
    log('testimony', { status: 503, reason: String(e && e.message).slice(0, 40) });
    return fail(503, 'unavailable', 'We could not save your testimony, so it was NOT received. Your text is still here. Please try again, or email it to the team.');
  }
}

module.exports = { handleTestimony, validate, testimonyConfig };
