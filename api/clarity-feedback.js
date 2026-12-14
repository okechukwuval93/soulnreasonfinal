'use strict';
const { handleFeedback, sendNode, clientIp } = require('../lib/clarity-core');

module.exports = async function clarityFeedback(req, res) {
  let out;
  try {
    out = await handleFeedback({ method: req.method, headers: req.headers || {}, body: req.body, ip: clientIp(req) });
  } catch (err) {
    console.log(JSON.stringify({ evt: 'clarity_feedback_crash', name: err && err.name }));
    out = { status: 500, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }, json: { ok: false, error: { code: 'server', message: 'Something went wrong. Please try again.' } } };
  }
  await sendNode(res, out);
};
