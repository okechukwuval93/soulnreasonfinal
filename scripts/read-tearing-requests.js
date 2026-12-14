#!/usr/bin/env node
'use strict';
// Owner/authorised-staff tool: list and decrypt pending Edifying Room requests.
// Needs UPSTASH_REDIS_REST_URL, UPSTASH_REDIS_REST_TOKEN and TEARING_ROOM_KEY in your shell. Output contains sensitive text:
// run it only on a trusted, private machine and do not paste it into chats, tickets or shared documents.
//   node scripts/read-tearing-requests.js            list recent requests
//   node scripts/read-tearing-requests.js --delete TR-XXXXXXXXXX   remove one request once handled
const { parseKey, decrypt } = require('../lib/tearing-room');
const url = process.env.UPSTASH_REDIS_REST_URL, token = process.env.UPSTASH_REDIS_REST_TOKEN, key = parseKey(process.env.TEARING_ROOM_KEY);
if (!url || !token || !key) { console.error('Set UPSTASH_REDIS_REST_URL, UPSTASH_REDIS_REST_TOKEN and TEARING_ROOM_KEY.'); process.exit(1); }
const pipe = async (c) => (await fetch(`${url}/pipeline`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(c) })).json();
(async () => {
  const i = process.argv.indexOf('--delete');
  if (i > 0) { const ref = process.argv[i + 1]; if (!/^TR-[0-9A-F]{10}$/.test(ref || '')) return console.error('Give a reference like TR-0123456789.'); await pipe([['DEL', `tr:req:${ref}`]]); return console.log('Deleted', ref); }
  const q = (await pipe([['LRANGE', 'tr:queue', 0, 99]]))[0].result || [];
  if (!q.length) return console.log('No pending requests.');
  for (const line of q) {
    const [ref, at, channel] = line.split('|');
    const r = (await pipe([['GET', `tr:req:${ref}`]]))[0].result;
    if (!r) { console.log(`\n${ref}  ${at}  ${channel}  (expired or deleted)`); continue; }
    const p = decrypt(r, key);
    console.log(`\n${ref}  ${at}  wants: ${channel}\n  name: ${p.name || '(none)'}\n  reply to: ${p.email}\n  spoken to us before: ${p.previous || '-'}\n  access needs: ${p.access || '-'}\n  preferred times: ${p.times || '-'}\n  message: ${p.description || '(none written)'}`);
  }
})().catch((e) => { console.error('Failed:', e.message); process.exit(1); });
