'use strict';
const { sendNode, clientIp } = require('../lib/clarity-core');
const { handleAccounts } = require('../lib/accounts');

module.exports = async function member(req, res) {
  let out;
  try {
    out = await handleAccounts({ method: req.method, headers: req.headers || {}, body: req.body, ip: clientIp(req) });
  } catch (err) {
    console.log(JSON.stringify({ evt: 'member_crash', name: err && err.name })); // class only, never the content
    out = { status: 500, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }, json: { ok: false, error: { code: 'server', message: 'Something went wrong. Please try again.' } } };
  }
  await sendNode(res, out);
};
