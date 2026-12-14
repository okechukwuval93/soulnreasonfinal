'use strict';
// Runs once a day from Vercel Cron (see vercel.json). Sends today's reading of The Word to everyone on the "word" list.
const { handleSendDaily } = require('../lib/word');
const { getConfig, createStore, createMemoryStore } = require('../lib/clarity-core');

module.exports = async function sendDaily(req, res) {
  let out;
  try {
    const cfg = getConfig(process.env);
    const store = createStore(cfg, fetch, (e, d) => console.log(JSON.stringify({ evt: e, ...d })), createMemoryStore());
    out = await handleSendDaily({ method: req.method, headers: req.headers || {}, query: req.query || {} }, { store });
  } catch (err) {
    console.log(JSON.stringify({ evt: 'send_daily_crash', name: err && err.name }));
    out = { status: 500, headers: { 'content-type': 'application/json; charset=utf-8' }, json: { ok: false, error: 'server' } };
  }
  for (const [k, v] of Object.entries(out.headers || {})) res.setHeader(k, v);
  res.statusCode = out.status; res.end(JSON.stringify(out.json));
};
