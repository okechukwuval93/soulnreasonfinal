'use strict';
/* Dated campaigns. The first: "Happy New Year 2027".
   - Website: the flyer appears on 1 January 2027 at 00:00 in Lagos (WAT, UTC+1) and is hidden again from 1 January 2028.
     Whether it is showing is decided here, on the server, from the server's own clock: a visitor's device clock or
     time zone plays no part. Before the start nothing about it (not even the image) is served.
   - Email: one greeting to everyone on the Soul and Reason email lists (sr:subs, the same list The Word uses).
     Sent by Vercel Cron, through Resend, in batches. Every address is recorded once it is accepted, so a run that is
     repeated, overlaps or resumes never emails anyone twice. Failures are kept and retried; nothing is sent before the start.
   - Testing without touching the real schedule: off production (local, or a Vercel preview) the page may pass
     ?sr-clock=2027-01-01T00:00:00%2B01:00 (or set CAMPAIGN_CLOCK) to see the site as it will be then. Production ignores both,
     and the email send always uses the real clock everywhere. */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const word = require('./word');
const { getConfig } = require('./clarity-core');

const DAY = 86400000;
const NY2027 = {
  id: 'ny2027',
  name: 'Happy New Year 2027',
  start: Date.UTC(2026, 11, 31, 23, 0, 0),   // 1 January 2027, 00:00 Africa/Lagos (WAT is UTC+1 all year: no daylight saving)
  end: Date.UTC(2027, 11, 31, 23, 0, 0),     // 1 January 2028, 00:00 Lagos: on show through 31 December 2027
  lists: ['letter'],                        // The Letter (the newsletter). The sign-up box promises carousels, the letter and The Word, "nothing else",
                                             // so a greeting goes to those who chose the letter, not to Word-only or carousel-only subscribers.
  retryDays: 7,                              // the daily email job finishes or retries an unfinished send for a week
  schedule: '0 23 31 12 *',                  // Vercel Cron (UTC): 23:00 on 31 December = midnight in Lagos
  startLabel: '1 January 2027, 12:00 AM (Africa/Lagos, WAT)',
  endLabel: '31 December 2027, 11:59 PM (Africa/Lagos, WAT)',
  files: { webp: 'ny2027.webp', jpg: 'ny2027.jpg' },
  size: { webp: 2000, jpg: 1200 },
  alt: 'Soul and Reason. Happy New Year 2027. Karis Shalom: grace, peace, multiplied. “Grace and peace be multiplied unto you through the knowledge of God, and of Jesus our Lord.” 2 Peter 1:2 (KJV). www.soulandreason.org. Where the mind meets the soul.',
  title: 'Happy New Year 2027 from Soul and Reason',
  subject: 'Happy New Year from Soul and Reason: grace and peace, multiplied',
  preheader: '“Grace and peace be multiplied unto you through the knowledge of God, and of Jesus our Lord.” 2 Peter 1:2',
  verse: 'Grace and peace be multiplied unto you through the knowledge of God, and of Jesus our Lord.',
  verseRef: '2 Peter 1:2 (KJV)',
  message: [
    'As 2027 begins, we pray over you the words Peter wrote to the early church.',
    'Karis is grace: the favour of God we could never earn. Shalom is peace: not only calm, but wholeness, a mind at rest and a soul made well. Peter does not pray for a little of either. He prays for both to be multiplied, and he names where they grow: in the knowledge of God.',
    'That is the road we will keep walking with you this year: thinking carefully, believing deeply, and letting both bring us nearer to Him. Thank you for being part of Soul and Reason.',
    'May 2027 be the year your mind is renewed and your soul finds rest.',
  ],
};
const CAMPAIGNS = { ny2027: NY2027 };
const K = (c) => ({ state: `cp:${c.id}:state`, sent: `cp:${c.id}:sent`, failed: `cp:${c.id}:failed`, log: `cp:${c.id}:log`, lock: `cp:${c.id}:lock` });
const MAX_TRIES = 3;            // an address the provider rejects this many times is given up on (and shown in the admin)
const LOG_KEEP = 100;

const phase = (c, now) => (now < c.start ? 'before' : now < c.end ? 'live' : 'after');
const inRetryWindow = (c, now) => now >= c.start && now < c.start + c.retryDays * DAY;

// Off production only: a simulated clock for the website (never for sending).
function siteClock(env, query, realNow) {
  if (String(env.VERCEL_ENV || '') === 'production') return { now: realNow, simulated: false };
  const raw = String((query && (query.clock || query['sr-clock'])) || env.CAMPAIGN_CLOCK || '');
  const t = raw ? Date.parse(raw) : NaN;
  return Number.isFinite(t) ? { now: t, simulated: true } : { now: realNow, simulated: false };
}
// Cache only until the next change, so the CDN can never keep showing (or hiding) it across midnight.
function edgeCache(c, now, simulated, maxSec = 300) {
  if (simulated) return 'no-store';
  const next = now < c.start ? c.start : now < c.end ? c.end : 0;
  const sec = next ? Math.max(1, Math.min(maxSec, Math.floor((next - now) / 1000))) : maxSec;
  return `public, max-age=0, s-maxage=${sec}`;
}

let FILES = null;
function imageBytes(c, kind) {
  FILES = FILES || {};
  const key = c.id + '.' + kind;
  if (!FILES[key]) FILES[key] = fs.readFileSync(path.join(__dirname, 'campaign', c.files[kind]));
  return FILES[key];
}
const imagePath = (c, kind) => `/api/send-daily?campaign=image&id=${c.id}&f=${kind}`;

const J = (status, json, cache) => ({ status, json, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': cache || 'no-store' } });

/* ---------------------------------------------------------------- public: is it showing, and the image */
function handlePublic(req, deps = {}) {
  const env = deps.env || process.env, q = req.query || {};
  const c = CAMPAIGNS[String(q.id || 'ny2027')];
  if (!c) return J(404, { ok: false, error: 'unknown' });
  if (req.method !== 'GET' && req.method !== 'HEAD') return J(405, { ok: false, error: 'method' });
  const clock = siteClock(env, q, deps.now ? deps.now() : Date.now()), p = phase(c, clock.now);
  if (q.campaign === 'image') {
    const kind = q.f === 'jpg' ? 'jpg' : 'webp';
    // From the start onwards (kept after the end, so emails already sent keep their picture).
    if (p === 'before') return { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': edgeCache(c, clock.now, clock.simulated, 60) }, body: Buffer.from('Not found') };
    return { status: 200, headers: { 'content-type': kind === 'jpg' ? 'image/jpeg' : 'image/webp', 'cache-control': clock.simulated ? 'no-store' : 'public, max-age=86400, s-maxage=2592000', 'x-content-type-options': 'nosniff' }, body: imageBytes(c, kind) };
  }
  const base = { ok: true, live: p === 'live', ...(clock.simulated ? { simulated: new Date(clock.now).toISOString() } : {}) };
  if (p !== 'live') return J(200, base, edgeCache(c, clock.now, clock.simulated));   // nothing about it before (or after) its year
  return J(200, { ...base, campaign: { id: c.id, title: c.title, alt: c.alt, image: imagePath(c, 'webp') + (clock.simulated ? '&clock=' + encodeURIComponent(new Date(clock.now).toISOString()) : ''), width: c.size.webp, height: c.size.webp, until: new Date(c.end).toISOString() } }, edgeCache(c, clock.now, clock.simulated));
}

/* ---------------------------------------------------------------- the email */
const esc = word.esc;
const NAVY = '#070D1E', NAVY2 = '#0B1330', GOLD = '#D2B570', CRIMSON = '#B22222', IVORY = '#FAF6EA', INK = '#1B2238', MUTED = '#5A6178';
const SERIF = "Georgia,'Times New Roman',serif", SANS = "-apple-system,'Segoe UI',Helvetica,Arial,sans-serif";

function renderEmail(c, { site, unsubUrl, address }) {
  site = String(site || '').replace(/\/$/, '');
  const img = site + imagePath(c, 'jpg');
  const p = (t) => `<p style="margin:0 0 16px;font:400 17px/1.7 ${SERIF};color:${INK};">${esc(t)}</p>`;
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light only"><title>${esc(c.subject)}</title></head>
<body style="margin:0;padding:0;background:${NAVY};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:${NAVY};">${esc(c.preheader)}&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${NAVY}" style="background:${NAVY};"><tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;">
<tr><td bgcolor="${NAVY2}" style="background:${NAVY2};border-top:3px solid ${CRIMSON};line-height:0;font-size:0;">
  <a href="${esc(site)}/" style="text-decoration:none;"><img src="${esc(img)}" width="600" height="600" alt="${esc(c.alt)}" style="display:block;width:100%;max-width:600px;height:auto;border:0;outline:none;color:#F6F1E3;font:400 15px/1.5 ${SANS};"></a>
</td></tr>
<tr><td bgcolor="${IVORY}" style="background:${IVORY};padding:38px 40px 10px;">
  <p style="margin:0 0 8px;font:600 12px ${SANS};letter-spacing:.3em;color:${CRIMSON};">HAPPY NEW YEAR · 2027</p>
  <h1 style="margin:0 0 22px;font:600 30px/1.2 ${SERIF};color:${NAVY2};">Grace and peace, multiplied.</h1>
  ${p(c.message[0])}
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:6px 0 22px;"><tr>
    <td width="3" bgcolor="${GOLD}" style="width:3px;background:${GOLD};">&nbsp;</td>
    <td style="padding:6px 0 6px 20px;"><p style="margin:0 0 10px;font:italic 400 21px/1.5 ${SERIF};color:${NAVY2};">“${esc(c.verse)}”</p>
      <p style="margin:0;font:600 12px ${SANS};letter-spacing:.2em;color:${CRIMSON};text-transform:uppercase;">${esc(c.verseRef)}</p></td>
  </tr></table>
  ${c.message.slice(1).map(p).join('\n  ')}
  <p style="margin:8px 0 0;font:italic 400 18px/1.6 ${SERIF};color:${NAVY2};">Happy New Year,<br>Soul and Reason</p>
</td></tr>
<tr><td bgcolor="${IVORY}" align="center" style="background:${IVORY};padding:22px 40px 40px;">
  <a href="${esc(site)}/" style="display:inline-block;background:${CRIMSON};color:#FFFFFF;font:600 13px ${SANS};letter-spacing:.14em;text-decoration:none;padding:15px 28px;border-radius:2px;">VISIT SOUL AND REASON</a>
</td></tr>
<tr><td bgcolor="${NAVY2}" align="center" style="background:${NAVY2};padding:26px 28px 30px;border-bottom:3px solid ${CRIMSON};">
  <p style="margin:0 0 6px;font:italic 400 18px ${SERIF};color:${GOLD};">Where the Mind Meets the Soul.</p>
  <p style="margin:0 0 14px;font:400 12px/1.7 ${SANS};color:#A9AEBF;">You are receiving this because you signed up for The Letter on the Soul and Reason website.${address ? '<br>' + esc(address) : ''}</p>
  <p style="margin:0;font:400 12px ${SANS};"><a href="${esc(unsubUrl)}" style="color:${GOLD};">Unsubscribe from all emails</a> &nbsp;·&nbsp; <a href="${esc(site)}/legal.html#privacy-policy" style="color:${GOLD};">Privacy</a> &nbsp;·&nbsp; <a href="${esc(site)}/" style="color:${GOLD};">soulandreason.org</a></p>
</td></tr>
</table></td></tr></table></body></html>`;
  const text = ['SOUL AND REASON', 'HAPPY NEW YEAR · 2027', '', 'Grace and peace, multiplied.', '', c.message[0], '', `“${c.verse}”`, c.verseRef, '',
    ...c.message.slice(1).flatMap((m) => [m, '']), 'Happy New Year,', 'Soul and Reason', '', `Visit Soul and Reason: ${site}/`, '', 'Where the Mind Meets the Soul.', '',
    'You are receiving this because you signed up for The Letter on the Soul and Reason website.', `Unsubscribe from all emails: ${unsubUrl}`].join('\n');
  return { subject: c.subject, html, text };
}

function mailCfg(env) {
  return { apiKey: env.RESEND_API_KEY || '', from: env.MAIL_FROM || '', replyTo: env.MAIL_REPLY_TO || '', unsubSecret: env.UNSUBSCRIBE_SECRET || '',
    site: (env.SITE_URL || 'https://www.soulandreason.org').replace(/\/$/, ''), address: env.MAIL_ADDRESS || '',
    batch: Math.min(100, Number(env.CAMPAIGN_BATCH) || 100), pauseMs: env.CAMPAIGN_PAUSE_MS != null ? Number(env.CAMPAIGN_PAUSE_MS) : 650 };
}
const missingMail = (m) => [['RESEND_API_KEY', m.apiKey], ['MAIL_FROM', m.from], ['UNSUBSCRIBE_SECRET', m.unsubSecret.length >= 24 ? 'x' : '']].filter((x) => !x[1]).map((x) => x[0]);

function messageFor(c, email, m) {
  const url = word.unsubLink(m.site, email, m.unsubSecret, 'all');
  const r = renderEmail(c, { site: m.site, unsubUrl: url, address: m.address });
  return { from: m.from, to: [email], subject: r.subject, html: r.html, text: r.text, ...(m.replyTo ? { reply_to: m.replyTo } : {}),
    headers: { 'List-Unsubscribe': `<${url}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' }, tags: [{ name: 'campaign', value: c.id }] };
}

// One call to Resend's batch endpoint. Throws an error carrying .status and .kind ('quota', 'transient' or 'rejected').
async function resendBatch(m, messages, idem, fetchImpl) {
  let res;
  try {
    res = await fetchImpl('https://api.resend.com/emails/batch', { method: 'POST', headers: { authorization: `Bearer ${m.apiKey}`, 'content-type': 'application/json', 'idempotency-key': idem }, body: JSON.stringify(messages) });
  } catch (e) { const er = new Error('network'); er.kind = 'transient'; throw er; }
  if (res.ok) return true;
  let name = ''; try { const j = await res.json(); name = String((j && (j.name || j.error)) || ''); } catch (_) { /* no body */ }
  const er = new Error(`provider_${res.status}${name ? '_' + name.slice(0, 40) : ''}`); er.status = res.status;
  er.kind = /quota/i.test(name) ? 'quota' : (res.status === 429 || res.status >= 500) ? 'transient' : (res.status === 401 || res.status === 403) ? 'config' : 'rejected';
  throw er;
}
const idemKey = (c, emails) => `${c.id}-${crypto.createHash('sha256').update(emails.slice().sort().join('|')).digest('hex').slice(0, 32)}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const parse = (s) => { try { return JSON.parse(s); } catch (_) { return null; } };
const EMAIL_OK = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[^\s@<>()[\]\\,;:".]{2,}$/;

// Everyone on the campaign's lists (people choose carousel, letter and/or word when they sign up). An address that
// unsubscribed has been removed from those lists in sr:subs, so it is not here.
async function eligible(run, lists) {
  const out = []; let cursor = '0';
  for (let i = 0; i < 1000; i++) {
    const [[next, flat]] = await run([['HSCAN', 'sr:subs', cursor, 'COUNT', 500]]);
    for (let j = 0; j < flat.length; j += 2) {
      const r = parse(flat[j + 1]), e = String(flat[j]).trim().toLowerCase();
      if (r && Array.isArray(r.lists) && r.lists.some((l) => lists.includes(l)) && EMAIL_OK.test(e)) out.push(e);
    }
    cursor = String(next); if (cursor === '0') break;
  }
  return Array.from(new Set(out));
}

/* Send (or carry on sending). trigger: 'cron' | 'daily' | 'admin'. Never before the start; once per address. */
async function runSend(c, { run, env, now, fetchImpl, trigger, budgetMs, sleepFn, clock, log, by }) {
  const m = mailCfg(env), keys = K(c);
  clock = clock || Date.now; sleepFn = sleepFn || sleep; log = log || (() => {});
  if (now < c.start) return { ok: false, code: 'not_yet', message: `Nothing is sent before ${c.startLabel}.` };
  const missing = missingMail(m);
  if (missing.length) {
    await recordRun(run, c, now, { trigger, by, outcome: 'not_configured', missing });
    await run([['HSET', keys.state, 'lastError', 'Email is not set up: ' + missing.join(', '), 'lastRunAt', new Date(now).toISOString()]]);
    return { ok: false, code: 'not_configured', missing, message: 'Email is not set up yet: ' + missing.join(', ') + '. Nothing was sent.' };
  }
  const lockId = crypto.randomBytes(8).toString('hex');
  const [got] = await run([['SET', keys.lock, lockId, 'NX', 'EX', 120]]);
  if (got !== 'OK') return { ok: false, code: 'busy', message: 'A send is already running. Nothing more was started.' };
  const started = clock();
  let sent = 0, rejected = 0, stopped = '', eligibleCount = 0, remaining = 0;
  try {
    const subs = await eligible(run, c.lists); eligibleCount = subs.length;
    const [done, failedRaw, st] = await run([['SMEMBERS', keys.sent], ['HGETALL', keys.failed], ['HGET', keys.state, 'startedAt']]);
    const doneSet = new Set(done || []), failed = {};
    for (let i = 0; i < (failedRaw || []).length; i += 2) failed[failedRaw[i]] = parse(failedRaw[i + 1]) || { tries: 1 };
    const pending = subs.filter((e) => !doneSet.has(e) && !((failed[e] && failed[e].tries) >= MAX_TRIES));
    await run([['HSET', keys.state, 'status', 'sending', 'lastRunAt', new Date(now).toISOString(), ...(st ? [] : ['startedAt', new Date(now).toISOString()])]]);
    const ok = async (chunk) => { await run([['SADD', keys.sent, ...chunk], ['HDEL', keys.failed, ...chunk]]); sent += chunk.length; };
    const bad = async (email, reason) => {
      const prev = failed[email] || { tries: 0 };
      failed[email] = { tries: (prev.tries || 0) + 1, reason: String(reason).slice(0, 80), at: new Date(now).toISOString() };
      await run([['HSET', keys.failed, email, JSON.stringify(failed[email])]]); rejected += 1;
    };
    let i = 0;
    for (; i < pending.length; i += m.batch) {
      if (i && clock() - started > budgetMs) { stopped = 'time'; break; }
      const chunk = pending.slice(i, i + m.batch);
      let err = null;
      for (let attempt = 0; attempt < 3; attempt++) {           // retry a temporary failure twice, with a pause
        try { await resendBatch(m, chunk.map((e) => messageFor(c, e, m)), idemKey(c, chunk), fetchImpl); err = null; break; }
        catch (e) { err = e; if (e.kind !== 'transient') break; await sleepFn(1000 * (attempt + 1) * 2); }
      }
      if (!err) await ok(chunk);
      else if (err.kind === 'rejected') {
        // The provider refused the batch (often one bad address spoils it): send one by one to find the address.
        for (const e of chunk) {
          try { await resendBatch(m, [messageFor(c, e, m)], idemKey(c, [e]), fetchImpl); await ok([e]); }
          catch (e2) { if (e2.kind === 'rejected') await bad(e, e2.message); else { err = e2; break; } }
          await sleepFn(m.pauseMs);
        }
        if (err.kind !== 'rejected') { stopped = err.kind; await run([['HSET', keys.state, 'lastError', err.message]]); break; }
      } else { stopped = err.kind; await run([['HSET', keys.state, 'lastError', err.message]]); break; }   // quota, provider down or key wrong: keep for the next run
      if (i + m.batch < pending.length) await sleepFn(m.pauseMs);
    }
    const [sentNow, failedNow] = await run([['SCARD', keys.sent], ['HGETALL', keys.failed]]);
    const given = []; for (let j = 0; j < (failedNow || []).length; j += 2) { const f = parse(failedNow[j + 1]); if (f && f.tries >= MAX_TRIES) given.push(failedNow[j]); }
    const sentSet = new Set(await run([['SMEMBERS', keys.sent]]).then((r) => r[0] || []));
    remaining = subs.filter((e) => !sentSet.has(e) && !given.includes(e)).length;
    const status = remaining === 0 ? 'completed' : 'partial';
    await run([['HSET', keys.state, 'status', status, 'eligible', String(eligibleCount), 'sent', String(sentNow), 'gaveUp', String(given.length), 'remaining', String(remaining),
      ...(status === 'completed' ? ['completedAt', new Date(now).toISOString(), 'lastError', ''] : [])]]);
    await recordRun(run, c, now, { trigger, by, outcome: status, eligible: eligibleCount, sent, rejected, remaining, stopped, ms: clock() - started });
    log('campaign_run', { id: c.id, trigger, eligible: eligibleCount, sent, rejected, remaining, stopped });
    return { ok: true, status, eligible: eligibleCount, sent, rejected, remaining, stopped };
  } catch (e) {
    await recordRun(run, c, now, { trigger, by, outcome: 'error', sent, error: String(e && e.message).slice(0, 60) }).catch(() => {});
    throw e;
  } finally {
    await run([['DEL', keys.lock]]).catch(() => {});
  }
}
async function recordRun(run, c, now, entry) {
  const k = K(c);
  await run([['LPUSH', k.log, JSON.stringify({ at: new Date(now).toISOString(), ...entry })], ['LTRIM', k.log, 0, LOG_KEEP - 1]]);
}

function makeRun(env, fetchImpl) {
  const cfg = getConfig(env);
  if (!cfg.upstashUrl || !cfg.upstashToken) return null;
  return async (cmds) => {
    const res = await fetchImpl(`${cfg.upstashUrl}/pipeline`, { method: 'POST', headers: { Authorization: `Bearer ${cfg.upstashToken}`, 'Content-Type': 'application/json' }, body: JSON.stringify(cmds) });
    if (!res.ok) throw new Error(`store_http_${res.status}`);
    const out = await res.json();
    if (!Array.isArray(out) || out.some((x) => !x || x.error)) throw new Error('store_command_failed');
    return out.map((x) => x.result);
  };
}

/* ---------------------------------------------------------------- cron (in api/send-daily.js) */
const eqSecret = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };
function cronAuthorised(headers, env) {
  const s = env.CRON_SECRET || '', auth = String((headers || {}).authorization || '');
  return !!s && auth.startsWith('Bearer ') && eqSecret(auth.slice(7), s);
}
async function handleCron(req, deps = {}) {
  const env = deps.env || process.env, now = deps.now ? deps.now() : Date.now(), c = NY2027;
  if (!['GET', 'POST'].includes(req.method)) return J(405, { ok: false, error: 'method' });
  if (!env.CRON_SECRET) return J(503, { ok: false, error: 'not_configured', missing: ['CRON_SECRET'] });
  if (!cronAuthorised(req.headers, env)) return J(401, { ok: false, error: 'unauthorised' });
  const run = deps.run || makeRun(env, deps.fetchImpl || fetch);
  if (!run) return J(503, { ok: false, error: 'no_store' });
  if (now < c.start) return J(200, { ok: true, skipped: true, reason: 'before_start', startsAt: new Date(c.start).toISOString() });
  try {
    const out = await runSend(c, { run, env, now, fetchImpl: deps.fetchImpl || fetch, trigger: deps.trigger || 'cron', budgetMs: deps.budgetMs || 45000, sleepFn: deps.sleep, clock: deps.clock, log: deps.log });
    return J(out.ok || out.code === 'busy' ? 200 : 503, out);
  } catch (e) { return J(503, { ok: false, error: 'store_unavailable', note: 'Whatever was recorded as sent stays sent; the next run carries on.' }); }
}

/* ---------------------------------------------------------------- admin (lib/admin.js routes campaign_*) */
async function handleAdmin(run, actor, b, deps) {
  const env = deps.env || process.env, now = deps.now || Date.now(), c = CAMPAIGNS[String(b.id || 'ny2027')];
  if (!c) return { error: [404, 'unknown', 'That campaign does not exist.'] };
  const by = actor.username ? `@${actor.username}` : 'admin key', k = K(c), m = mailCfg(env);
  if (b.action === 'campaign_summary') {
    const subs = await eligible(run, c.lists);
    const [st, sentN, failedRaw, logRaw] = await run([['HGETALL', k.state], ['SCARD', k.sent], ['HGETALL', k.failed], ['LRANGE', k.log, 0, 49]]);
    const state = {}; for (let i = 0; i < (st || []).length; i += 2) state[st[i]] = st[i + 1];
    const failed = []; for (let i = 0; i < (failedRaw || []).length; i += 2) { const f = parse(failedRaw[i + 1]) || {}; failed.push({ email: failedRaw[i], tries: f.tries || 1, reason: f.reason || '', at: f.at || '', gaveUp: (f.tries || 1) >= MAX_TRIES }); }
    const sentSet = new Set(await run([['SMEMBERS', k.sent]]).then((r) => r[0] || []));
    const pending = subs.filter((e) => !sentSet.has(e) && !failed.some((f) => f.gaveUp && f.email === e)).length;
    const p = phase(c, now);
    const email = now < c.start ? 'scheduled' : state.status || (inRetryWindow(c, now) ? 'due' : 'not_sent');
    const r = renderEmail(c, { site: m.site, unsubUrl: `${m.site}/api/unsubscribe?…`, address: m.address });
    return {
      campaign: { id: c.id, name: c.name, start: new Date(c.start).toISOString(), end: new Date(c.end).toISOString(), startLabel: c.startLabel, endLabel: c.endLabel },
      website: { phase: p, live: p === 'live' }, audience: c.lists,
      email: { status: email, eligible: subs.length, sent: sentN || 0, failed: failed.filter((f) => f.gaveUp).length, retrying: failed.filter((f) => !f.gaveUp).length, pending,
        startedAt: state.startedAt || '', completedAt: state.completedAt || '', lastRunAt: state.lastRunAt || '', lastError: state.lastError || '',
        canResume: now >= c.start && now < c.end && pending > 0, setup: missingMail(m), cron: !!env.CRON_SECRET },
      failures: failed.slice(0, 100),
      history: (logRaw || []).map(parse).filter(Boolean),
      preview: { subject: r.subject, text: r.text, alt: c.alt, image: 'data:image/jpeg;base64,' + imageBytes(c, 'jpg').toString('base64') },
    };
  }
  if (b.action === 'campaign_test') {
    const to = String(b.to || '').trim().toLowerCase();
    if (!EMAIL_OK.test(to)) return { error: [400, 'bad_address', 'Please enter one valid email address.'] };
    const missing = missingMail(m);
    if (missing.length) return { error: [503, 'not_configured', 'Email is not set up yet: ' + missing.join(', ') + '.'] };
    // A test is one email to one address. It is not recorded as sent, so that address still gets the real one.
    // Before the start the picture is not served yet, so the test points at it anyway: it shows from midnight.
    try { await resendBatch(m, [{ ...messageFor(c, to, m), subject: '[Test] ' + c.subject }], `${c.id}-test-${crypto.randomBytes(6).toString('hex')}`, deps.fetchImpl || fetch); }
    catch (e) { return { error: [502, 'provider_failed', 'The email service did not accept it (' + e.message + ').'] }; }
    await recordRun(run, c, now, { trigger: 'test', by, outcome: 'test_sent' });
    return { tested: true, imageNote: now < c.start ? 'The picture in the email is only served from the start, so in a test sent before then it will not load yet.' : '' };
  }
  if (b.action === 'campaign_resume') {
    if (now < c.start) return { error: [409, 'not_yet', `Nothing is sent before ${c.startLabel}. It starts by itself.`] };
    if (now >= c.end) return { error: [409, 'ended', 'This campaign has ended.'] };
    const out = await runSend(c, { run, env, now, fetchImpl: deps.fetchImpl || fetch, trigger: 'admin', by, budgetMs: 20000, sleepFn: deps.sleep });
    if (!out.ok) return { error: [out.code === 'busy' ? 409 : 503, out.code, out.message] };
    return { result: out };
  }
  return { error: [400, 'bad_request', 'That request could not be read.'] };
}

module.exports = { NY2027, CAMPAIGNS, K, phase, inRetryWindow, siteClock, edgeCache, handlePublic, handleCron, handleAdmin, renderEmail, runSend, eligible, makeRun, cronAuthorised, resendBatch, MAX_TRIES };
