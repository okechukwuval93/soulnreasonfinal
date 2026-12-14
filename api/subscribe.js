'use strict';
const { handleSubscribe, sendNode, clientIp } = require('../lib/clarity-core');

module.exports = async function subscribe(req, res) {
  let out;
  try {
    out = await handleSubscribe({ method: req.method, headers: req.headers || {}, body: req.body, ip: clientIp(req) });
  } catch (err) {
    console.log(JSON.stringify({ evt: 'subscribe_crash', name: err && err.name })); // class only
    out = { status: 500, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }, json: { ok: false, error: { code: 'server', message: 'Something went wrong. Please try again.' } } };
  }
  await sendNode(res, out);
};
