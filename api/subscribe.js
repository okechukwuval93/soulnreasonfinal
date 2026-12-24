'use strict';
const { handleSubscribe, sendNode, clientIp, getConfig, createStore, createMemoryStore } = require('../lib/clarity-core');
const { handleConfirm } = require('../lib/confirm');

// ?c=<signed token> is the link in the confirmation email.
async function confirmPage(req, res) {
  let out;
  const log = (e, d) => console.log(JSON.stringify({ evt: e, ...d }));
  try {
    const store = createStore(getConfig(process.env), fetch, log, createMemoryStore());
    out = await handleConfirm({ method: req.method, query: req.query }, { store, log });
  } catch (err) {
    log('confirm_crash', { name: err && err.name });
    out = { status: 500, headers: { 'content-type': 'text/plain; charset=utf-8' }, html: 'Something went wrong. Please try again.' };
  }
  for (const [k, v] of Object.entries(out.headers || {})) res.setHeader(k, v);
  res.statusCode = out.status; res.end(out.html);
}

module.exports = async function subscribe(req, res) {
  if (req.query && req.query.c) return confirmPage(req, res);
  let out;
  try {
    out = await handleSubscribe({ method: req.method, headers: req.headers || {}, body: req.body, ip: clientIp(req) });
  } catch (err) {
    console.log(JSON.stringify({ evt: 'subscribe_crash', name: err && err.name })); // class only
    out = { status: 500, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }, json: { ok: false, error: { code: 'server', message: 'Something went wrong. Please try again.' } } };
  }
  await sendNode(res, out);
};
