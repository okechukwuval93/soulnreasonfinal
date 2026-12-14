'use strict';
const { handleClarity, sendNode, clientIp } = require('../lib/clarity-core');

module.exports = async function clarity(req, res) {
  let out;
  try {
    out = await handleClarity({ method: req.method, headers: req.headers || {}, body: req.body, ip: clientIp(req) });
  } catch (err) {
    console.log(JSON.stringify({ evt: 'clarity_crash', name: err && err.name })); // class only, never content
    out = { status: 500, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }, json: { ok: false, error: { code: 'server', message: 'Something went wrong. Please try again.' } } };
  }
  await sendNode(res, out);
};
