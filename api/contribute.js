'use strict';
// Donations and sponsorships in cryptocurrency: GET for the wallets, POST to start, submit a transaction, check it, or send a sponsorship enquiry.
// GET ?cron=1 is the daily re-check (Vercel Cron, with CRON_SECRET). See lib/treasury.js.
const { sendNode, clientIp } = require('../lib/clarity-core');
const { handleContribute } = require('../lib/treasury');

module.exports = async function handler(req, res) {
  let out;
  try {
    let query = req.query;
    if (!query) { try { query = Object.fromEntries(new URL(req.url, 'http://x').searchParams); } catch (_) { query = {}; } }
    out = await handleContribute({ method: req.method, headers: req.headers || {}, body: req.body, query, ip: clientIp(req) });
  } catch (err) {
    console.log(JSON.stringify({ evt: 'contribute_crash', name: err && err.name }));
    out = { status: 500, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }, json: { ok: false, error: { code: 'server', message: 'Something went wrong. Nothing was recorded. Please try again.' } } };
  }
  await sendNode(res, out);
};
