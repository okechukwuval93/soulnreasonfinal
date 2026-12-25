'use strict';
/* "Send email": the owner writes a message in the admin and sends it to everyone who chose news or the letter.
   - The words are saved with the send, so "Continue" always sends the same message.
   - Every accepted address is recorded: a repeated, double-clicked or resumed send emails nobody twice.
   - Each request works for a few seconds and reports what is left; the admin page carries on by itself.
   Redis: bc:list (newest ids), bc:<id> (hash), bc:<id>:sent, bc:<id>:refused, bc:<id>:lock. */
const crypto = require('crypto');
const word = require('./word');
const { eligible, resendBatch } = require('./campaign');

const LISTS = ['carousel', 'letter'];
const EVERY_LIST = ['carousel', 'letter', 'word']; // "everyone": also people who only asked for The Word
const PICTURES = { christmas: { path: '/assets/img/christmas-2026.jpg', alt: 'Merry Christmas from Soul and Reason' } };
const listsFor = (c) => (c.everyone ? EVERY_LIST : LISTS);
const MAX = { subject: 150, message: 4000, label: 40, url: 500 };
const EMAIL_OK = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[^\s@<>()[\]\\,;:".]{2,}$/;
const BUDGET_MS = 7000, KEEP = 30;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const no = (code, error, message) => ({ error: [code, error, message] });
const hash = (s) => crypto.createHash('sha256').update(s).digest('hex').slice(0, 32);

function mailCfg(env) {
  return { apiKey: env.RESEND_API_KEY || '', from: env.MAIL_FROM || '', replyTo: env.MAIL_REPLY_TO || '', secret: env.UNSUBSCRIBE_SECRET || '',
    site: (env.SITE_URL || 'https://www.soulandreason.org').replace(/\/$/, ''), address: env.MAIL_ADDRESS || '',
    batch: Math.min(100, Number(env.WORD_SEND_BATCH) || 100), pauseMs: env.WORD_SEND_PAUSE_MS != null ? Number(env.WORD_SEND_PAUSE_MS) : 650 };
}
const missing = (m) => [['RESEND_API_KEY', m.apiKey], ['MAIL_FROM', m.from], ['UNSUBSCRIBE_SECRET', m.secret.length >= 24]].filter((x) => !x[1]).map((x) => x[0]);

function content(b) {
  const s = (v) => String(typeof v === 'string' ? v : '').replace(/\r\n?/g, '\n').trim();
  const c = { subject: s(b.subject).replace(/\s+/g, ' '), message: s(b.message), label: s(b.linkLabel), url: s(b.linkUrl) };
  if (!c.subject) return no(400, 'no_subject', 'Write a subject.');
  if (!c.message) return no(400, 'no_message', 'Write your message.');
  for (const k of Object.keys(MAX)) if (c[k].length > MAX[k]) return no(400, 'too_long', `The ${k === 'url' ? 'link' : k === 'label' ? 'button words' : k} is too long (at most ${MAX[k]} characters).`);
  if (!!c.url !== !!c.label) return no(400, 'half_button', 'For a button, fill in both the words and the link. Or leave both empty.');
  if (c.url && !/^https:\/\/[^\s"<>]+$/.test(c.url)) return no(400, 'bad_link', 'The link must start with https://');
  if (b.picture) { if (!Object.hasOwn(PICTURES, b.picture)) return no(400, 'bad_picture', 'That picture is not available.'); c.picture = b.picture; }
  if (b.everyone === true || b.everyone === '1') c.everyone = true;
  return { c };
}

function render(c, { site, newsUrl, allUrl, address }) {
  const e = word.esc;
  const link = (t) => e(t).replace(/https:\/\/[^\s<]*[^\s<.,;:!?)]/g, (u) => `<a href="${u}" style="color:#A91F28;">${u}</a>`);
  const paras = c.message.split(/\n{2,}/).map((p) => `<p style="margin:0 0 16px;font:400 17px/1.7 Georgia,serif;color:#1B2238;">${link(p).replace(/\n/g, '<br>')}</p>`).join('');
  const button = c.url ? `<p style="margin:26px 0 8px;text-align:center;"><a href="${e(c.url)}" style="display:inline-block;background:#A91F28;color:#fff;text-decoration:none;padding:15px 28px;border-radius:2px;font:600 14px Arial,sans-serif;">${e(c.label)}</a></p>` : '';
  const pic = c.picture && PICTURES[c.picture];
  const picture = pic ? `<img src="${e(site + pic.path)}" alt="${e(pic.alt)}" width="560" style="display:block;width:100%;height:auto;border:0;background:#fff;">` : '';
  const why = c.everyone ? 'you signed up for emails from Soul and Reason' : 'you asked for news from Soul and Reason';
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${e(c.subject)}</title></head><body style="margin:0;background:#070D1E;">
<div style="max-width:560px;margin:0 auto;padding:24px 12px;">
<p style="text-align:center;color:#F6F1E3;font:600 18px Georgia,serif;letter-spacing:.22em;">SOUL <em style="color:#D2B570;">and</em> REASON</p>
${picture}<div style="background:#FAF6EA;padding:32px 28px;border-top:3px solid #A91F28;"><h1 style="margin:0 0 20px;font:600 26px/1.3 Georgia,serif;color:#0B1330;">${e(c.subject)}</h1>${paras}${button}</div>
<div style="padding:22px 16px;text-align:center;font:400 12px/1.8 Arial,sans-serif;color:#A9AEBF;">You are receiving this because ${why}.${address ? '<br>' + e(address) : ''}<br>
<a href="${e(newsUrl)}" style="color:#D2B570;">Stop news emails</a> &nbsp;·&nbsp; <a href="${e(allUrl)}" style="color:#D2B570;">Stop all emails</a> &nbsp;·&nbsp; <a href="${e(site)}/legal.html#privacy-policy" style="color:#D2B570;">Privacy</a></div></div></body></html>`;
  const text = [c.subject, '', c.message, ...(c.url ? ['', `${c.label}: ${c.url}`] : []), '', 'Soul and Reason', '', `Stop news emails: ${newsUrl}`, `Stop all emails: ${allUrl}`, ...(address ? [address] : [])].join('\n');
  return { html, text };
}
function messageFor(c, email, m, subject = c.subject) {
  const newsUrl = word.unsubLink(m.site, email, m.secret, 'news'), allUrl = word.unsubLink(m.site, email, m.secret, 'all');
  const r = render(c, { site: m.site, newsUrl, allUrl, address: m.address });
  return { from: m.from, to: [email], subject, html: r.html, text: r.text, ...(m.replyTo ? { reply_to: m.replyTo } : {}),
    headers: { 'List-Unsubscribe': `<${newsUrl}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } };
}

const toObj = (flat) => { const o = {}; for (let i = 0; i < (flat || []).length; i += 2) o[flat[i]] = flat[i + 1]; return o; };
const publicRecord = (id, r) => ({ id, subject: r.subject, at: r.at, by: r.by, status: r.status, sent: Number(r.sent) || 0, refused: Number(r.refused) || 0, remaining: Number(r.remaining) || 0, problem: r.problem || '' });

async function deliver(run, id, c, m, deps) {
  const K = `bc:${id}`, fetchImpl = deps.fetchImpl || fetch, clock = deps.clock || Date.now, sleepFn = deps.sleep || sleep;
  const [got] = await run([['SET', `${K}:lock`, '1', 'NX', 'EX', 60]]);
  if (got !== 'OK') return no(409, 'busy', 'This message is already being sent. Wait a minute, then look again.');
  try {
    const subs = await eligible(run, listsFor(c));
    const [done, bad] = await run([['SMEMBERS', `${K}:sent`], ['SMEMBERS', `${K}:refused`]]);
    const skip = new Set([...(done || []), ...(bad || [])]), pending = subs.filter((e) => !skip.has(e));
    const started = clock(); let stopped = '', problem = '', i = 0;
    const accepted = (chunk) => run([['SADD', `${K}:sent`, ...chunk]]);
    for (; i < pending.length && !stopped; i += m.batch) {
      if (i && clock() - started > BUDGET_MS) { stopped = 'time'; break; }
      const chunk = pending.slice(i, i + m.batch);
      try { await resendBatch(m, chunk.map((e) => messageFor(c, e, m)), `${id}-${hash(chunk.join('|'))}`, fetchImpl); await accepted(chunk); }
      catch (err) {
        if (err.kind !== 'rejected') { stopped = err.kind; problem = err.message; break; }
        // One bad address can spoil a batch: send one by one to find it.
        for (const e of chunk) {
          if (clock() - started > BUDGET_MS) { stopped = 'time'; break; }
          try { await resendBatch(m, [messageFor(c, e, m)], `${id}-${hash(e)}`, fetchImpl); await accepted([e]); }
          catch (e2) { if (e2.kind === 'rejected') await run([['SADD', `${K}:refused`, e]]); else { stopped = e2.kind; problem = e2.message; break; } }
          await sleepFn(m.pauseMs);
        }
      }
      if (!stopped && i + m.batch < pending.length) await sleepFn(m.pauseMs);
    }
    const [sentNow, badNow] = await run([['SMEMBERS', `${K}:sent`], ['SMEMBERS', `${K}:refused`]]);
    const seen = new Set([...(sentNow || []), ...(badNow || [])]), remaining = subs.filter((e) => !seen.has(e)).length;
    const status = remaining === 0 ? 'sent' : 'unfinished';
    await run([['HSET', K, 'status', status, 'sent', String((sentNow || []).length), 'refused', String((badNow || []).length), 'remaining', String(remaining), 'problem', problem]]);
    return { id, status, sent: (sentNow || []).length, refused: (badNow || []).length, remaining, stopped, problem };
  } finally {
    await run([['DEL', `${K}:lock`]]).catch(() => {});
  }
}

async function handleAdmin(run, actor, b, deps = {}) {
  const env = deps.env || process.env, now = deps.now || Date.now(), m = mailCfg(env), by = actor.username ? `@${actor.username}` : 'admin key';

  if (b.action === 'mail_summary') {
    const subs = await eligible(run, LISTS);
    const [ids] = await run([['LRANGE', 'bc:list', 0, KEEP - 1]]);
    const rows = ids.length ? await run(ids.map((id) => ['HGETALL', `bc:${id}`])) : [];
    return { audience: subs.length, everyone: (await eligible(run, EVERY_LIST)).length, setup: missing(m), history: ids.map((id, i) => publicRecord(id, toObj(rows[i]))).filter((r) => r.subject) };
  }

  const miss = missing(m);
  if (miss.length) return no(503, 'not_configured', `Email is not set up yet: ${miss.join(', ')}. Nothing was sent.`);

  if (b.action === 'mail_test') {
    const { c, error } = content(b); if (error) return { error };
    const to = String(b.to || '').trim().toLowerCase();
    if (!EMAIL_OK.test(to)) return no(400, 'bad_address', 'Enter a valid email address for the test.');
    try { await resendBatch(m, [messageFor(c, to, m, `[Test] ${c.subject}`)], `test-${hash(to + now)}`, deps.fetchImpl || fetch); }
    catch (e) { return no(502, 'provider_failed', `The email service did not accept the test (${String(e.message).slice(0, 60)}).`); }
    return { test: true };
  }

  const id = String(b.id || '');
  if (!/^[a-z0-9]{12,32}$/.test(id)) return no(400, 'bad_request', 'That request could not be read.');
  const [flat] = await run([['HGETALL', `bc:${id}`]]);
  const saved = toObj(flat);

  if (b.action === 'mail_send') {
    const { c, error } = content(b); if (error) return { error };
    if (saved.content && saved.content !== JSON.stringify(c)) return no(409, 'changed', 'This message was already started with different words. Reload the page and try again.');
    if (!saved.content) {
      if (!(await eligible(run, listsFor(c))).length) return no(400, 'nobody', 'Nobody has signed up for news or the letter yet.');
      await run([['HSET', `bc:${id}`, 'content', JSON.stringify(c), 'subject', c.subject, 'at', new Date(now).toISOString(), 'by', by, 'status', 'unfinished'],
        ['LPUSH', 'bc:list', id], ['LTRIM', 'bc:list', 0, KEEP - 1]]);
    }
    return deliver(run, id, c, m, deps);
  }
  if (b.action === 'mail_continue') {
    if (!saved.content) return no(404, 'gone', 'That message could not be found.');
    return deliver(run, id, JSON.parse(saved.content), m, deps);
  }
  return no(400, 'bad_request', 'That request could not be read.');
}

module.exports = { handleAdmin, render, content, LISTS };
