'use strict';
// Runs once a day from Vercel Cron (see vercel.json). Sends today's reading of The Word to everyone on the "word" list.
// The same function also carries dated campaigns (lib/campaign.js), so the site stays within its function limit:
//   ?campaign=status   public: is the New Year greeting showing now (decided by the server's clock)
//   ?campaign=image    public: the flyer, served only from 1 January 2027, 00:00 Lagos
//   the "0 23 31 12 *" cron (or ?campaign=send with the cron secret): the New Year email
// For a week from the start, the daily run also finishes or retries an unfinished campaign send.
const { handleSendDaily } = require('../lib/word');
const campaign = require('../lib/campaign');
const { getConfig, createStore, createMemoryStore } = require('../lib/clarity-core');

module.exports = async function sendDaily(req, res) {
  let out;
  const q = req.query || {}, h = req.headers || {}, log = (e, d) => console.log(JSON.stringify({ evt: e, ...d }));
  try {
    if (q.campaign === 'status' || q.campaign === 'image') out = campaign.handlePublic({ method: req.method, query: q });
    else if (q.campaign === 'send' || h['x-vercel-cron-schedule'] === campaign.NY2027.schedule) out = await campaign.handleCron({ method: req.method, headers: h }, { log });
    else {
      const started = Date.now();
      const cfg = getConfig(process.env);
      const store = createStore(cfg, fetch, log, createMemoryStore());
      out = await handleSendDaily({ method: req.method, headers: h, query: q }, { store });
      // Safe recovery: if the New Year send was cut short (provider trouble, daily quota, time), the daily job carries it on.
      if (!q.to && !q.date && campaign.inRetryWindow(campaign.NY2027, Date.now()) && campaign.cronAuthorised(h, process.env)) {
        const left = (Number(process.env.SEND_LIMIT_MS) || 52000) - (Date.now() - started);
        if (left > 6000) {
          const c = await campaign.handleCron({ method: req.method, headers: h }, { trigger: 'daily', budgetMs: left - 4000, log });
          out.json = { ...out.json, campaign: c.json };
        }
      }
    }
  } catch (err) {
    console.log(JSON.stringify({ evt: 'send_daily_crash', name: err && err.name }));
    out = { status: 500, headers: { 'content-type': 'application/json; charset=utf-8' }, json: { ok: false, error: 'server' } };
  }
  for (const [k, v] of Object.entries(out.headers || {})) res.setHeader(k, v);
  res.statusCode = out.status; res.end(out.body !== undefined ? out.body : JSON.stringify(out.json));
};
