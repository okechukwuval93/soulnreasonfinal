#!/usr/bin/env node
'use strict';
// Owner/authorised-staff tool for reviewing testimony submissions. Output contains private text and (optional) email addresses:
// run it only on a trusted, private machine. Nothing is published until YOU add an entry to tools/src/testimonies.json and rebuild.
//   node scripts/read-testimonies.js                        list pending testimonies
//   node scripts/read-testimonies.js --json TM-XXXXXXXXXX   print the entry in the exact form for testimonies.json (name shown as the sender chose)
//   node scripts/read-testimonies.js --delete TM-XXXXXXXXXX  remove one (published, declined or withdrawn)
const { parseKey, decrypt } = require('../lib/tearing-room');
const url = process.env.UPSTASH_REDIS_REST_URL, token = process.env.UPSTASH_REDIS_REST_TOKEN, key = parseKey(process.env.TEARING_ROOM_KEY);
if (!url || !token || !key) { console.error('Set UPSTASH_REDIS_REST_URL, UPSTASH_REDIS_REST_TOKEN and TEARING_ROOM_KEY.'); process.exit(1); }
const pipe = async (c) => (await fetch(`${url}/pipeline`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(c) })).json();
const shown = (p) => (p.showAs === 'anonymous' || !p.name) ? 'Anonymous' : p.showAs === 'first' ? p.name.split(/\s+/)[0] : p.name;
(async () => {
  const arg = (f) => { const i = process.argv.indexOf(f); return i > 0 ? process.argv[i + 1] : null; };
  const del = arg('--delete'), js = arg('--json');
  if (del) { if (!/^TM-[0-9A-F]{10}$/.test(del)) return console.error('Give a reference like TM-0123456789.'); await pipe([['DEL', `tm:item:${del}`]]); return console.log('Deleted', del); }
  if (js) {
    if (!/^TM-[0-9A-F]{10}$/.test(js)) return console.error('Give a reference like TM-0123456789.');
    const r = (await pipe([['GET', `tm:item:${js}`]]))[0].result; if (!r) return console.error('Not found (expired or deleted).');
    const p = decrypt(r, key);
    return console.log(JSON.stringify({ name: shown(p), country: p.country || '', issue: p.issue || '', story: p.story }, null, 2));
  }
  const q = (await pipe([['LRANGE', 'tm:queue', 0, 99]]))[0].result || [];
  if (!q.length) return console.log('No pending testimonies.');
  for (const line of q) {
    const [ref, at] = line.split('|'); const r = (await pipe([['GET', `tm:item:${ref}`]]))[0].result;
    if (!r) { console.log(`\n${ref}  ${at}  (expired or deleted)`); continue; }
    const p = decrypt(r, key);
    console.log(`\n${ref}  ${at}\n  name given: ${p.name || '(none)'}   show as: ${p.showAs} → "${shown(p)}"\n  country: ${p.country || '-'}\n  issue: ${p.issue || '-'}\n  private email (never publish): ${p.email || '-'}\n  testimony: ${p.story}`);
  }
})().catch((e) => { console.error('Failed:', e.message); process.exit(1); });
