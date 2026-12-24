'use strict';
/* Confirmation email (double opt-in). Used only when email sending is configured: a sign-up is not saved until
   the person presses the button behind a signed link that expires. Nothing is stored before that. */
const crypto = require('crypto');
const { PAGE, esc } = require('./word');

const DAYS = 7;
const LISTS = ['carousel', 'letter', 'word'];
const b64 = (s) => Buffer.from(s).toString('base64url');
const sign = (data, secret) => crypto.createHmac('sha256', secret).update('confirm:' + data).digest('base64url').slice(0, 32);

function mailConfig(env) {
  return { apiKey: env.RESEND_API_KEY || '', from: env.MAIL_FROM || '', replyTo: env.MAIL_REPLY_TO || '', secret: env.UNSUBSCRIBE_SECRET || '',
    site: (env.SITE_URL || 'https://www.soulandreason.org').replace(/\/$/, ''), address: env.MAIL_ADDRESS || '', dailyCap: Number(env.CONFIRM_DAILY_CAP) || 50 };
}
const enabled = (m) => !!(m.apiKey && m.from && m.secret.length >= 24);

function makeToken(email, lists, secret, now) {
  const data = b64(JSON.stringify({ e: email, l: lists, x: now + DAYS * 86400000 }));
  return data + '.' + sign(data, secret);
}
function readToken(token, secret, now) {
  const [data, mac] = String(token || '').split('.');
  if (!data || !mac || secret.length < 24) return null;
  const a = Buffer.from(sign(data, secret)), b = Buffer.from(mac);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  let p; try { p = JSON.parse(Buffer.from(data, 'base64url').toString('utf8')); } catch (_) { return null; }
  const lists = Array.isArray(p.l) ? p.l.filter((l) => LISTS.includes(l)) : [];
  if (!p.e || !lists.length || !(p.x > now)) return null;
  return { email: String(p.e), lists };
}

function describe(lists) {
  const out = [];
  if (lists.includes('carousel') || lists.includes('letter')) out.push('news and new carousels');
  if (lists.includes('word')) out.push('The Word, one reading each morning (from 1 January 2027)');
  return out.join(', and ');
}

async function sendConfirmation(m, email, lists, now, fetchImpl) {
  const url = `${m.site}/api/subscribe?c=${makeToken(email, lists, m.secret, now)}`;
  const what = describe(lists);
  const text = `Please confirm your sign-up\n\nSomeone, we hope you, asked for ${what} from Soul and Reason at this address.\n\nConfirm here (the link works for ${DAYS} days):\n${url}\n\nIf this wasn't you, ignore this email. Nothing more will be sent.${m.address ? '\n\n' + m.address : ''}`;
  const html = `<div style="background:#0E1530;padding:32px 16px;font:16px/1.7 Georgia,serif;color:#F6F1E3;"><div style="max-width:480px;margin:0 auto;text-align:center;">
<p style="letter-spacing:.22em;font-size:18px;margin:0 0 28px;">SOUL <em>and</em> REASON</p><h1 style="font-size:24px;margin:0 0 14px;">Please confirm your sign-up</h1>
<p>Someone, we hope you, asked for ${esc(what)} at this address.</p>
<p style="margin:28px 0;"><a href="${esc(url)}" style="background:#A91F28;color:#fff;text-decoration:none;padding:15px 28px;border-radius:2px;font:600 14px Arial,sans-serif;">Yes, sign me up</a></p>
<p style="font-size:14px;color:#C9C4B4;">The link works for ${DAYS} days. If this wasn&rsquo;t you, ignore this email. Nothing more will be sent.</p>${m.address ? `<p style="font-size:12px;color:#8F8A74;">${esc(m.address)}</p>` : ''}</div></div>`;
  const res = await fetchImpl('https://api.resend.com/emails', {
    method: 'POST', headers: { authorization: `Bearer ${m.apiKey}`, 'content-type': 'application/json' },
    body: JSON.stringify({ from: m.from, to: [email], subject: 'Confirm your Soul and Reason sign-up', html, text, ...(m.replyTo ? { reply_to: m.replyTo } : {}) }),
  });
  if (!res.ok) throw new Error('provider_' + res.status);
}

const H = (status, html) => ({ status, html, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex', 'referrer-policy': 'no-referrer' } });
const page = (title, body) => PAGE(title, body, 'EMAIL SIGN-UP');
const p = (t) => `<p style="color:#C9C4B4;">${t}</p>`;
const h1 = (t) => `<h1 style="font-weight:600;font-size:28px;margin:0 0 12px;">${t}</h1>`;

async function handleConfirm(req, deps) {
  const env = deps.env || process.env, m = mailConfig(env), now = deps.now ? deps.now() : Date.now(), log = deps.log || (() => {});
  const token = String((req.query || {}).c || '');
  const t = readToken(token, m.secret, now);
  if (!t) return H(400, page('Link not valid', h1('This link has expired or is not valid.') + p(`<a href="${esc(m.site)}/join.html#newsletter" style="color:#D9B968;">Sign up again</a> and we will send a new one.`)));
  // Opening the link saves nothing (mail scanners open links): the button does.
  if (req.method === 'GET') {
    return H(200, page('Confirm your sign-up', h1('One press to finish') + p(`This adds <strong>${esc(t.email)}</strong> for ${esc(describe(t.lists))}.`)
      + `<form method="post" action="/api/subscribe?c=${esc(token)}"><button type="submit" style="background:#A91F28;color:#fff;border:0;padding:15px 28px;font:600 13px Arial,sans-serif;letter-spacing:.14em;border-radius:2px;cursor:pointer;">YES, SIGN ME UP</button></form>`));
  }
  if (req.method !== 'POST') return H(405, page('Not allowed', p('That request is not allowed.')));
  try {
    if (!deps.store.durable) throw new Error('no_store');
    await deps.store.subUpsert(t.email, t.lists, new Date(now).toISOString());
  } catch (err) {
    log('confirm', { status: 503, reason: String(err && err.message).slice(0, 40) });
    return H(503, page('Try again', p('We could not save that just now, so you are <strong>not</strong> signed up yet. Please try the link again in a moment.')));
  }
  log('confirm', { status: 200, lists: t.lists.join('+') });
  return H(200, page('You are signed up', h1('You are signed up.') + p(`<a href="${esc(m.site)}/" style="color:#D9B968;">Go to Soul and Reason</a>`)));
}

module.exports = { mailConfig, enabled, makeToken, readToken, sendConfirmation, handleConfirm };
