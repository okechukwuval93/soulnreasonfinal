'use strict';
const { sendNode, clientIp } = require('../lib/clarity-core');
const { handleTranslate } = require('../lib/translate');

module.exports = async function handler(req, res) {
  let out;
  try {
    out = await handleTranslate({ method: req.method, headers: req.headers || {}, body: req.body, ip: clientIp(req) });
  } catch (err) {
    console.log(JSON.stringify({ evt: 'translate_crash', name: err && err.name })); // class only, never content
    out = { status: 500, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }, json: { ok: false, error: { code: 'server', message: 'Translation is not available right now, so the page stays in English.' } } };
  }
  await sendNode(res, out);
};
