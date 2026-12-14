'use strict';
const { sendNode, clientIp } = require('../lib/clarity-core');
const { handleTestimony } = require('../lib/testimony');

module.exports = async function handler(req, res) {
  let out;
  try {
    out = await handleTestimony({ method: req.method, headers: req.headers || {}, body: req.body, ip: clientIp(req) });
  } catch (err) {
    console.log(JSON.stringify({ evt: 'testimony_crash', name: err && err.name })); // class only, never content
    out = { status: 500, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }, json: { ok: false, error: { code: 'server', message: 'Something went wrong. Nothing was sent.' } } };
  }
  await sendNode(res, out);
};
