'use strict';
// Signed unsubscribe link for The Word (also the RFC 8058 one-click target).
const { handleUnsubscribe } = require('../lib/word');
const { getConfig, createStore, createMemoryStore } = require('../lib/clarity-core');

module.exports = async function unsubscribe(req, res) {
  let out;
  try {
    const cfg = getConfig(process.env);
    const store = createStore(cfg, fetch, (e, d) => console.log(JSON.stringify({ evt: e, ...d })), createMemoryStore());
    out = await handleUnsubscribe({ method: req.method, query: req.query || {}, body: req.body }, { store });
  } catch (err) {
    console.log(JSON.stringify({ evt: 'unsubscribe_crash', name: err && err.name }));
    out = { status: 500, headers: { 'content-type': 'text/plain; charset=utf-8' }, html: 'Something went wrong. Please try again.' };
  }
  for (const [k, v] of Object.entries(out.headers || {})) res.setHeader(k, v);
  res.statusCode = out.status; res.end(out.html);
};
