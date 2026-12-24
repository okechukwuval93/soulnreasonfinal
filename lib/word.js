'use strict';
/* The Word: one reading a day.
   - readingFor(): which reading a calendar date gets (the same rule the web page uses).
   - renderDailyEmail(): the reading as an email (HTML + plain text) in the Soul and Reason colours.
   - handleSendDaily(): the once-a-day send, run by Vercel Cron. Resumable, and never sends the same day twice to the same address.
   - handleUnsubscribe(): one-click and confirm-page unsubscribe with a signed link.
   Nothing here has been run against a real mail provider: tests use a stand-in. */

const crypto = require('crypto');
const DATA = require('./the-word.json');

const MONTH_SLUG = ['', 'january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const LAUNCH = '2027-01-01';              // Day 1; the volumes supplied so far run on from here (2027 is Days 1-365, 2028 begins at Day 366)
const BY_DATE = new Map();
for (const v of DATA.volumes) for (const d of v.days) BY_DATE.set(d.date, Object.assign({}, d, { month: v.month, volume: v.volume, theme: v.theme, period: v.period, slug: MONTH_SLUG[v.month] + ((v.year || 2027) > 2027 ? '-' + v.year : ''), year: v.year || 2027, lastOfMonth: d.date === v.days[v.days.length - 1].date, review: v.review }));
const N = BY_DATE.size;                                           // days supplied so far
const VOLUME = DATA;

function isoDateLagos(now) {                 // the owner's day: Africa/Lagos, UTC+1, no daylight saving
  return new Date(now + 3600000).toISOString().slice(0, 10);
}
// Exact-date lookup: the reading published for that calendar day, or null (before launch, after 2027, or a month not supplied yet).
function readingFor(iso) { return BY_DATE.get(iso) || null; }
function periodNote(iso) {
  if (iso < LAUNCH) return 'preview';
  return BY_DATE.has(iso) ? 'live' : 'gap';
}
function readingByDay(n) { for (const r of BY_DATE.values()) if (r.day === n) return r; return null; }

const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const NAVY = '#070D1E', NAVY2 = '#0B1330', GOLD = '#D2B570', GOLD_INK = '#8A6A22', CRIMSON = '#B22222', IVORY = '#FAF6EA', PAPER_INK = '#1B2238', MUTED = '#5A6178';
const SERIF = "Georgia,'Times New Roman',serif", SANS = "-apple-system,'Segoe UI',Helvetica,Arial,sans-serif";

function dateLine(r) {
  return new Date(r.date + 'T00:00:00Z').toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }) + ' · ' + r.theme;
}
function noteLine() { return ''; }


/* Sunday edition: the same daily email carries a short look back at the week and a look ahead (no second send, no second cron). */
function addDays(iso, n) { const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
function weekNote(iso, site) {
  if (new Date(iso + 'T00:00:00Z').getUTCDay() !== 0) return null;
  const back = []; for (let i = 6; i >= 1; i--) { const x = readingFor(addDays(iso, -i)); if (x) back.push(x); }
  const next = readingFor(addDays(iso, 1));
  if (!back.length && !next) return null;
  return { back, next, hub: `${site}/the-word.html?stay=1` };
}

/* ---------------------------------------------------------------- email */
function renderDailyEmail({ reading: r, iso, siteUrl, unsubUrl, address }) {
  const site = String(siteUrl || '').replace(/\/$/, '');
  const link = `${site}/the-word-${r.slug}.html#day-${r.day}`;
  const subject = `The Word · Day ${r.day}: ${r.title} (${r.ref})`;
  const lead = r.verse || r.examination;
  const pre = r.verse ? `${r.ref} — “${lead.slice(0, 90)}${lead.length > 90 ? '…' : ''}”` : `${r.ref} — ${lead.slice(0, 100)}${lead.length > 100 ? '…' : ''}`;
  const note = '';
  const wk = weekNote(iso, site);
  const wl = (x) => `${site}/the-word-${x.slug}.html#day-${x.day}`;
  const weekHtml = wk ? `<tr><td style="padding:0 40px 30px;"><p style="margin:0 0 10px;font:600 11px ${SANS};letter-spacing:.22em;color:${GOLD_INK};">THIS WEEK IN THE WORD</p>${wk.back.map((x) => `<p style="margin:0 0 6px;font:400 15px/1.6 ${SERIF};color:${PAPER_INK};"><a href="${esc(wl(x))}" style="color:${NAVY2};">Day ${x.day} · ${esc(x.title)}</a> <span style="font:400 12px ${SANS};color:${MUTED};">${esc(x.ref)}</span></p>`).join('')}${wk.next ? `<p style="margin:12px 0 0;font:italic 400 16px/1.6 ${SERIF};color:${NAVY2};">Tomorrow: ${esc(wk.next.title)} (${esc(wk.next.ref)}).</p>` : ''}<p style="margin:10px 0 0;font:400 13px ${SANS};"><a href="${esc(wk.hub)}" style="color:${CRIMSON};">All the months of The Word</a></p></td></tr>` : '';
  const label = (t) => `<p style="margin:0 0 8px;font:600 11px ${SANS};letter-spacing:.22em;color:${GOLD_INK};text-transform:uppercase;">${esc(t)}</p>`;
  const para = (ps) => ps.map((p) => `<p style="margin:0 0 14px;font:400 17px/1.7 ${SERIF};color:${PAPER_INK};">${esc(p)}</p>`).join('');
  const block = (t, body) => `<tr><td style="padding:0 40px 26px;">${label(t)}${body}</td></tr>`;
  const rule = `<tr><td style="padding:2px 40px 28px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td height="1" style="height:1px;font-size:1px;line-height:1px;background:${GOLD};opacity:.55;">&nbsp;</td></tr></table></td></tr>`;
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light only"><title>${esc(subject)}</title></head>
<body style="margin:0;padding:0;background:${NAVY};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:${NAVY};">${esc(pre)}&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${NAVY}" style="background:${NAVY};"><tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;">
<tr><td bgcolor="${NAVY2}" align="center" style="background:${NAVY2};padding:34px 24px 26px;border-top:3px solid ${CRIMSON};">
  <a href="${esc(site)}/the-word.html" style="text-decoration:none;"><img src="${esc(site)}/assets/img/emblem.png" width="46" alt="Soul and Reason" style="display:block;margin:0 auto 14px;height:auto;border:0;"></a>
  <p style="margin:0;font:600 20px ${SERIF};letter-spacing:.22em;color:#F6F1E3;">SOUL <span style="font-style:italic;font-weight:400;color:${GOLD};letter-spacing:.04em;">and</span> REASON</p>
  <p style="margin:10px 0 0;font:500 10px ${SANS};letter-spacing:.34em;color:${GOLD};">THE WORD</p>
</td></tr>
<tr><td bgcolor="${IVORY}" style="background:${IVORY};">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">
<tr><td align="center" style="padding:40px 40px 6px;">
  <p style="margin:0 0 10px;font:600 12px ${SANS};letter-spacing:.3em;color:${CRIMSON};">DAY ${String(r.day).padStart(3, '0')} · ${esc(r.period.split(' ')[0].toUpperCase())}</p>
  <h1 style="margin:0 0 12px;font:600 32px/1.15 ${SERIF};color:${NAVY2};">${esc(r.title)}</h1>
  <p style="margin:0;font:400 13px ${SANS};color:${MUTED};letter-spacing:.04em;">${esc(dateLine(r))}</p>
  ${note ? `<p style="margin:12px 0 0;font:italic 400 13px/1.5 ${SERIF};color:${MUTED};">${esc(note)}</p>` : ''}
</td></tr>
<tr><td style="padding:26px 40px 8px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
  <td width="3" bgcolor="${GOLD}" style="width:3px;background:${GOLD};">&nbsp;</td>
  <td style="padding:6px 0 6px 22px;">${r.verse ? `<p style="margin:0 0 12px;font:italic 400 22px/1.5 ${SERIF};color:${NAVY2};">“${esc(r.verse)}”</p>` : `<p style="margin:0 0 8px;font:600 11px ${SANS};letter-spacing:.22em;color:${GOLD_INK};">PRIMARY SCRIPTURE</p>`}
  <p style="margin:0;font:600 ${r.verse ? 12 : 17}px ${SANS};letter-spacing:.2em;color:${CRIMSON};text-transform:uppercase;">${esc(r.ref)} · KJV</p>${r.verse ? '' : `<p style="margin:10px 0 0;font:italic 400 15px/1.6 ${SERIF};color:${MUTED};">Open your Bible and read this passage in the King James Version before you read on.</p>`}</td>
</tr></table></td></tr>
${(r.pillars.length || r.supporting.length) ? `<tr><td style="padding:14px 40px 28px;">${r.pillars.length ? `<p style="margin:0;font:400 13px/1.7 ${SANS};color:${MUTED};">${esc(r.pillars.join(' · '))}</p>` : ''}${r.supporting.length ? `<p style="margin:6px 0 0;font:400 13px/1.7 ${SANS};color:${MUTED};">Also read: ${esc(r.supporting.join('; '))}</p>` : ''}</td></tr>` : '<tr><td style="padding:0 0 12px;">&nbsp;</td></tr>'}
${rule}
${block('Biblical context', para(r.context))}
${block('Reflection', para(r.reflection))}
${block('Human connection', para(r.connection))}
${block('Practical response', para(r.practice))}
<tr><td style="padding:0 28px 28px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${NAVY2}" style="background:${NAVY2};border-radius:2px;"><tr><td style="padding:26px 26px 24px;">
  <p style="margin:0 0 10px;font:600 11px ${SANS};letter-spacing:.22em;color:${GOLD};">SOUL EXAMINATION</p>
  <p style="margin:0;font:italic 400 19px/1.6 ${SERIF};color:#F6F1E3;">${esc(r.examination)}</p></td></tr></table></td></tr>
${r.study.length ? block(r.verse ? 'Further biblical study' : 'Cross-references', `<p style="margin:0;font:400 16px/1.7 ${SERIF};color:${PAPER_INK};">${esc(r.study.join('  ·  '))}</p>`) : ''}
${rule}
${r.meditation ? `<tr><td align="center" style="padding:0 44px 30px;"><p style="margin:0 0 10px;font:600 11px ${SANS};letter-spacing:.22em;color:${GOLD_INK};">CLOSING MEDITATION</p>
  <p style="margin:0;font:italic 400 20px/1.6 ${SERIF};color:${NAVY2};">${esc(r.meditation)}</p></td></tr>` : ''}
${r.declaration ? `<tr><td style="padding:0 40px 26px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
  <td width="3" bgcolor="${CRIMSON}" style="width:3px;background:${CRIMSON};">&nbsp;</td>
  <td style="padding:4px 0 4px 20px;"><p style="margin:0 0 8px;font:600 11px ${SANS};letter-spacing:.22em;color:${CRIMSON};">DAILY DECLARATION</p><p style="margin:0;font:400 17px/1.7 ${SERIF};color:${PAPER_INK};">${esc(r.declaration)}</p></td>
</tr></table></td></tr>` : ''}
${r.lastOfMonth && r.review && r.review.questions.length ? `<tr><td style="padding:0 40px 26px;"><p style="margin:0 0 10px;font:600 11px ${SANS};letter-spacing:.22em;color:${GOLD_INK};">MONTH-END EXAMINATION</p>${r.review.questions.map((q, i) => `<p style="margin:0 0 10px;font:400 16px/1.65 ${SERIF};color:${PAPER_INK};">${i + 1}. ${esc(q)}</p>`).join('')}</td></tr>` : ''}
<tr><td style="padding:0 28px 34px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${NAVY2}" style="background:${NAVY2};border-radius:2px;"><tr><td style="padding:26px;">
  <p style="margin:0 0 10px;font:600 11px ${SANS};letter-spacing:.22em;color:${GOLD};">PRAYER</p>
  <p style="margin:0;font:400 17px/1.75 ${SERIF};color:#EFE9D8;">${esc(r.prayer)}</p></td></tr></table></td></tr>
${weekHtml}
<tr><td align="center" style="padding:0 40px 40px;"><a href="${esc(link)}" style="display:inline-block;background:${CRIMSON};color:#FFFFFF;font:600 13px ${SANS};letter-spacing:.14em;text-decoration:none;padding:15px 28px;border-radius:2px;">READ IT ON THE SITE</a>
  <p style="margin:16px 0 0;font:400 12px/1.6 ${SANS};color:${MUTED};">Psychological and philosophical observations are careful applications, not substitutes for Scripture or clinical advice.</p></td></tr>
</table></td></tr>
<tr><td bgcolor="${NAVY2}" align="center" style="background:${NAVY2};padding:26px 28px 30px;border-bottom:3px solid ${CRIMSON};">
  <p style="margin:0 0 6px;font:italic 400 18px ${SERIF};color:${GOLD};">Where the Mind Meets the Soul.</p>
  <p style="margin:0 0 14px;font:400 12px/1.7 ${SANS};color:#A9AEBF;">You are receiving The Word because you asked for it on the Soul and Reason website.${address ? '<br>' + esc(address) : ''}</p>
  <p style="margin:0;font:400 12px ${SANS};"><a href="${esc(unsubUrl)}" style="color:${GOLD};">Unsubscribe</a> &nbsp;·&nbsp; <a href="${esc(site)}/legal.html#privacy-policy" style="color:${GOLD};">Privacy</a> &nbsp;·&nbsp; <a href="${esc(site)}/the-word.html" style="color:${GOLD};">Past readings</a></p>
  <p style="margin:18px 0 0;padding-top:14px;border-top:1px solid #2A3560;font:600 10px ${SANS};letter-spacing:.3em;text-transform:uppercase;color:#8F8A74;">Designed by <span style="font:italic 600 15px ${SERIF};letter-spacing:.02em;text-transform:none;color:${GOLD};">Okechukwu Valentine</span></p>
</td></tr>
</table></td></tr></table></body></html>`;
  const text = [
    'SOUL AND REASON · THE WORD', '',
    `DAY ${r.day}: ${r.title.toUpperCase()}`, dateLine(r), '',
    r.verse ? `“${r.verse}”` : 'PRIMARY SCRIPTURE', `${r.ref} (KJV)`, r.verse ? '' : 'Open your Bible and read this passage in the King James Version before you read on.', '',
    r.pillars.length ? `Pillars: ${r.pillars.join(' · ')}` : '', r.supporting.length ? `Also read: ${r.supporting.join('; ')}` : '', '',
    'BIBLICAL CONTEXT', r.context.join('\n\n'), '', 'REFLECTION', r.reflection.join('\n\n'), '', 'HUMAN CONNECTION', r.connection.join('\n\n'), '', 'PRACTICAL RESPONSE', r.practice.join('\n\n'), '',
    'SOUL EXAMINATION', r.examination, '', r.study.length ? (r.verse ? 'FURTHER BIBLICAL STUDY' : 'CROSS-REFERENCES') : '', r.study.join('; '), '',
    r.meditation ? 'CLOSING MEDITATION' : '', r.meditation, '', r.declaration ? 'DAILY DECLARATION' : '', r.declaration, '', 'PRAYER', r.prayer, '',
    r.lastOfMonth && r.review && r.review.questions.length ? 'MONTH-END EXAMINATION\n' + r.review.questions.map((q, i) => (i + 1) + '. ' + q).join('\n') + '\n' : '',
    wk ? 'THIS WEEK IN THE WORD\n' + wk.back.map((x) => `Day ${x.day} · ${x.title} (${x.ref})`).join('\n') + (wk.next ? `\nTomorrow: ${wk.next.title} (${wk.next.ref})` : '') + `\nAll the months: ${wk.hub}\n` : '',
    `Read it on the site: ${link}`, '', 'Where the Mind Meets the Soul.', 'Designed by Okechukwu Valentine', '', `Unsubscribe: ${unsubUrl}`,
  ].filter((x, i, a) => x !== '' || (a[i - 1] !== '' && i > 0)).join('\n');
  return { subject, html, text, preheader: pre, link };
}

/* ----------------------------------------------------------- unsubscribe */
const b64u = (buf) => buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
// scope 'word' (The Word's daily email; the original links) or 'all' (every Soul and Reason list, used by campaigns).
// The scope is part of what is signed, so a Word link cannot be turned into an "all" link.
function unsubToken(email, secret, scope) { return b64u(crypto.createHmac('sha256', secret).update((scope === 'all' ? 'unsuball:' : scope === 'news' ? 'unsubnews:' : 'unsub:') + String(email).toLowerCase()).digest()).slice(0, 32); }
function verifyToken(email, token, secret, scope) {
  const a = Buffer.from(unsubToken(email, secret, scope)), b = Buffer.from(String(token || ''));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
function unsubLink(site, email, secret, scope) { return `${site.replace(/\/$/, '')}/api/unsubscribe?e=${encodeURIComponent(email)}&t=${unsubToken(email, secret, scope)}${scope === 'all' || scope === 'news' ? '&l=' + scope : ''}`; }

function cfgFrom(env) {
  return {
    cronSecret: env.CRON_SECRET || '', apiKey: env.RESEND_API_KEY || '', from: env.MAIL_FROM || '', replyTo: env.MAIL_REPLY_TO || '',
    unsubSecret: env.UNSUBSCRIBE_SECRET || '', site: (env.SITE_URL || 'https://www.soulandreason.org').replace(/\/$/, ''), address: env.MAIL_ADDRESS || '',
    budgetMs: Number(env.WORD_SEND_BUDGET_MS) || 45000, batch: Math.min(100, Number(env.WORD_SEND_BATCH) || 100), pauseMs: env.WORD_SEND_PAUSE_MS != null ? Number(env.WORD_SEND_PAUSE_MS) : 650,
  };
}
const J = (status, json, extra) => ({ status, json, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...(extra || {}) } });
const eqSecret = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const EMAIL_OK = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[^\s@<>()[\]\\,;:".]{2,}$/;

async function resendBatch(apiKey, messages, idem, fetchImpl) {
  const res = await fetchImpl('https://api.resend.com/emails/batch', {
    method: 'POST', headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json', 'idempotency-key': idem }, body: JSON.stringify(messages),
  });
  if (!res.ok) { const e = new Error('provider_' + res.status); e.status = res.status; throw e; }
  return true;
}

function messageFor(email, mail, cfg) {
  const url = unsubLink(cfg.site, email, cfg.unsubSecret);
  const m = renderDailyEmail({ reading: mail.reading, iso: mail.iso, siteUrl: cfg.site, unsubUrl: url, address: cfg.address });
  return { from: cfg.from, to: [email], subject: m.subject, html: m.html, text: m.text, ...(cfg.replyTo ? { reply_to: cfg.replyTo } : {}),
    headers: { 'List-Unsubscribe': `<${url}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } };
}

async function handleSendDaily(req, deps = {}) {
  const env = deps.env || process.env, cfg = cfgFrom(env), log = deps.log || ((e, d) => console.log(JSON.stringify({ evt: e, ...d })));
  const fetchImpl = deps.fetchImpl || fetch, now = deps.now ? deps.now() : Date.now(), sleepFn = deps.sleep || sleep;
  if (!['GET', 'POST'].includes(req.method)) return J(405, { ok: false, error: 'method' });
  if (!cfg.cronSecret) return J(503, { ok: false, error: 'not_configured', missing: ['CRON_SECRET'] });
  const auth = String((req.headers || {}).authorization || '');
  if (!auth.startsWith('Bearer ') || !eqSecret(auth.slice(7), cfg.cronSecret)) return J(401, { ok: false, error: 'unauthorised' });
  const missing = [['RESEND_API_KEY', cfg.apiKey], ['MAIL_FROM', cfg.from], ['UNSUBSCRIBE_SECRET', cfg.unsubSecret.length >= 24 ? 'x' : '']].filter((x) => !x[1]).map((x) => x[0]);
  if (missing.length) return J(503, { ok: false, error: 'not_configured', missing, note: 'Nothing was sent.' });
  const q = req.query || {};
  let iso = isoDateLagos(now);
  if (q.date) { if (!/^\d{4}-\d{2}-\d{2}$/.test(String(q.date)) || !q.to) return J(400, { ok: false, error: 'date_needs_test_address' }); iso = String(q.date); }
  const mail = { reading: readingFor(iso), iso };
  if (!mail.reading) { log('word_skipped', { date: iso }); return J(200, { ok: true, skipped: true, date: iso, reason: periodNote(iso) === 'preview' ? 'before_launch' : 'no_volume_for_this_date_yet' }); }
  // Test send: one address, nothing marked as sent, no subscriber touched.
  if (q.to) {
    const to = String(q.to).trim().toLowerCase(); if (!EMAIL_OK.test(to)) return J(400, { ok: false, error: 'bad_address' });
    try { await resendBatch(cfg.apiKey, [messageFor(to, mail, cfg)], `word-test-${iso}-${crypto.createHash('sha256').update(to + now).digest('hex').slice(0, 10)}`, fetchImpl); }
    catch (e) { log('word_test_failed', { reason: String(e.message).slice(0, 30) }); return J(502, { ok: false, error: 'provider_failed' }); }
    return J(200, { ok: true, test: true, day: mail.reading.day, date: iso });
  }
  const store = deps.store; if (!store || !store.subList) return J(503, { ok: false, error: 'no_store' });
  let subs, done;
  try { subs = (await store.subList('word')).map((s) => s.email).filter((e) => EMAIL_OK.test(e)); done = new Set(await store.sentGet('sr:word-sent:' + iso)); }
  catch (e) { log('word_store_failed', { reason: String(e.message).slice(0, 30) }); return J(503, { ok: false, error: 'store_unavailable', note: 'Nothing was sent.' }); }
  const pending = subs.filter((e) => !done.has(e));
  const clock = deps.clock || Date.now, started = clock(); let sent = 0, batches = 0;
  for (let i = 0; i < pending.length; i += cfg.batch) {
    if (batches && clock() - started > cfg.budgetMs) break;
    const chunk = pending.slice(i, i + cfg.batch);
    try { await resendBatch(cfg.apiKey, chunk.map((e) => messageFor(e, mail, cfg)), `word-${iso}-${crypto.createHash('sha256').update(chunk.join('|')).digest('hex').slice(0, 24)}`, fetchImpl); }
    catch (e) { log('word_batch_failed', { reason: String(e.message).slice(0, 30), sent }); return J(502, { ok: false, error: 'provider_failed', day: mail.reading.day, date: iso, subscribers: subs.length, sent: done.size + sent, remaining: pending.length - sent, note: 'Run it again to continue; addresses already reached are skipped.' }); }
    await store.sentAdd('sr:word-sent:' + iso, chunk); sent += chunk.length; batches += 1;
    if (i + cfg.batch < pending.length) await sleepFn(cfg.pauseMs);
  }
  const remaining = pending.length - sent;
  log('word_sent', { day: mail.reading.day, date: iso, subscribers: subs.length, sent, remaining });
  return J(200, { ok: true, partial: remaining > 0, day: mail.reading.day, date: iso, subscribers: subs.length, alreadySent: done.size, sent, remaining });
}

/* ------------------------------------------------------------ unsubscribe */
const PAGE = (title, body, label = 'THE WORD') => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${esc(title)}</title></head>
<body style="margin:0;background:${NAVY};color:#F6F1E3;font:17px/1.7 ${SERIF};"><main style="max-width:520px;margin:0 auto;padding:64px 24px;text-align:center;">
<p style="letter-spacing:.22em;font-size:18px;margin:0 0 6px;">SOUL <em style="color:${GOLD};letter-spacing:.04em;">and</em> REASON</p><p style="font:500 10px ${SANS};letter-spacing:.34em;color:${GOLD};margin:0 0 36px;">${label}</p>${body}</main></body></html>`;
const H = (status, html) => ({ status, html, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } });

async function handleUnsubscribe(req, deps = {}) {
  const env = deps.env || process.env, cfg = cfgFrom(env), log = deps.log || ((e, d) => console.log(JSON.stringify({ evt: e, ...d })));
  if (cfg.unsubSecret.length < 24) return H(503, PAGE('Unavailable', '<p>Unsubscribing is not set up on this site yet. Please reply to any email from us and we will remove you.</p>'));
  const q = req.query || {}, body = req.body && typeof req.body === 'object' ? req.body : {};
  const email = String(q.e || body.e || '').trim().toLowerCase(), token = String(q.t || body.t || '');
  const l0 = String(q.l || body.l || ''), all = l0 === 'all', news = l0 === 'news', scope = all ? 'all' : news ? 'news' : 'word';
  if (!EMAIL_OK.test(email) || !verifyToken(email, token, cfg.unsubSecret, scope)) return H(400, PAGE('Link not valid', '<p>This unsubscribe link is not valid. Please use the link in your most recent email, or reply to it and we will remove you.</p>'));
  if (req.method === 'POST') {
    try { for (const l of all ? ['carousel', 'letter', 'word'] : news ? ['carousel', 'letter'] : ['word']) await deps.store.subRemove(email, l); } catch (e) { log('word_unsub_failed', { reason: String(e.message).slice(0, 30) }); return H(503, PAGE('Try again', '<p>We could not save that just now, so you are <strong>not</strong> unsubscribed yet. Please try again in a moment.</p>')); }
    log('word_unsub', {});
    // One-click clients (RFC 8058) ignore the body; people see this page.
    return H(200, PAGE('Unsubscribed', `<h1 style="font-weight:600;font-size:28px;margin:0 0 12px;">You are unsubscribed.</h1><p style="color:#C9C4B4;">${all ? 'You will not receive any more emails from Soul and Reason.' : news ? 'You will not receive news emails any more.' : 'You will not receive The Word by email any more.'} Your reading stays open on the site any time.</p><p><a href="${esc(cfg.site)}/the-word.html" style="color:${GOLD};">Read today&rsquo;s Word</a></p>${all ? '' : `<p><a href="${esc(unsubLink(cfg.site, email, cfg.unsubSecret, 'all'))}" style="color:${GOLD};">Stop every other email from us too</a></p>`}`));
  }
  if (req.method !== 'GET') return H(405, PAGE('Not allowed', '<p>That request is not allowed.</p>'));
  // A page view alone never unsubscribes (mail scanners open links): the button does.
  return H(200, PAGE('Unsubscribe', `<h1 style="font-weight:600;font-size:28px;margin:0 0 12px;">${all ? 'Stop all emails from Soul and Reason?' : news ? 'Stop receiving news emails?' : 'Stop receiving The Word?'}</h1><p style="color:#C9C4B4;">This removes <strong>${esc(email)}</strong> from ${all ? 'every Soul and Reason email list' : news ? 'the news and letter list' : 'the daily email'}.</p>
<form method="post" action="/api/unsubscribe"><input type="hidden" name="e" value="${esc(email)}"><input type="hidden" name="t" value="${esc(token)}">${scope === 'word' ? '' : `<input type="hidden" name="l" value="${scope}">`}<button type="submit" style="background:${CRIMSON};color:#fff;border:0;padding:15px 28px;font:600 13px ${SANS};letter-spacing:.14em;border-radius:2px;cursor:pointer;">YES, UNSUBSCRIBE ME</button></form>
<p style="margin-top:28px;"><a href="${esc(cfg.site)}/the-word.html" style="color:${GOLD};">No, keep it coming</a></p>`));
}

module.exports = { VOLUME, N, MONTH_SLUG, isoDateLagos, readingFor, readingByDay, periodNote, renderDailyEmail, unsubToken, verifyToken, unsubLink, handleSendDaily, handleUnsubscribe, esc, PAGE };
