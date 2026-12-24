// Netlify Scheduled Function: runs the daily send at 04:00 UTC (same as the Vercel cron).
import { wrap } from './_adapter.mjs';
import handler from '../../api/send-daily.js';
const run = wrap(handler);
export default async (request, context) => {
  // Netlify stops a scheduled function after 30 seconds: stop cleanly before that.
  process.env.WORD_SEND_BUDGET_MS ||= '20000';
  process.env.SEND_LIMIT_MS ||= '26000';
  const secret = process.env.CRON_SECRET || '';
  const r = new Request('https://internal/api/send-daily', { method: 'GET', headers: { authorization: 'Bearer ' + secret } });
  const res = await run(r, context);
  console.log(JSON.stringify({ evt: 'send_daily_cron', status: res.status }));
};
export const config = { schedule: '0 4 * * *' };
