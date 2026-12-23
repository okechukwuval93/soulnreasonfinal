'use strict';
const { handleClarity, sendNode, clientIp } = require('../lib/clarity-core');
const { handleBooks } = require('../lib/books'); // shares this address so the host's function count stays the same

module.exports = async function clarity(req, res) {
  let out;
  try {
    const request = { method: req.method, headers: req.headers || {}, body: req.body, ip: clientIp(req) };
    const books = req.method === 'POST' && /"books":/.test(typeof req.body === 'string' ? req.body : JSON.stringify(req.body || {}).slice(0, 20));
    out = books ? await handleBooks(request) : await handleClarity(request);
  } catch (err) {
    console.log(JSON.stringify({ evt: 'clarity_crash', name: err && err.name })); // class only, never content
    out = { status: 500, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }, json: { ok: false, error: { code: 'server', message: 'Something went wrong. Please try again.' } } };
  }
  await sendNode(res, out);
};
