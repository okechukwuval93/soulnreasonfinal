'use strict';
// Contributions & Crypto Treasury. The blockchains are stand-ins shaped like the real answers (mempool.space, Ethereum JSON-RPC,
// Solana JSON-RPC: the same shapes lib/chains.js was checked against on mainnet). Nothing here touches a real chain or a real inbox.
const test = require('node:test');
const assert = require('node:assert');
const upstash = require('./mock-upstash');
const chains = require('../lib/chains');
const T = require('../lib/treasury');
const accounts = require('../lib/accounts');
const { handleAdmin: siteAdmin } = require('../lib/admin');

const ETH = T.WALLETS.ethereum, BTC = T.WALLETS.bitcoin, SOL = T.WALLETS.solana;
const USDT = T.ASSET['usdt-eth'].token, USDC_SOL = T.ASSET['usdc-sol'].token;
const H = { 'x-clarity-client': '1', host: 'x', origin: 'http://x' };
const hx = (n) => '0x' + BigInt(n).toString(16);
const pad = (a) => '0x' + '0'.repeat(24) + a.slice(2).toLowerCase();
const TXH = (n) => '0x' + String(n).padStart(64, 'a');
const SIG = 'a'.repeat(87).replace(/a/g, () => '5');   // 87 base58 chars
const solSig = (n) => { const b = Buffer.alloc(64, n); let x = 0n; for (const v of b) x = x * 256n + BigInt(v); let s = ''; const A = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'; while (x > 0n) { s = A[Number(x % 58n)] + s; x /= 58n; } return s; };

function chainWorld() {
  const w = { eth: {}, bsc: {}, btc: {}, sol: {}, ethHead: 1000, ethFinal: 990, btcTip: 500, mails: [], price: { bitcoin: 50000, ethereum: 2000, solana: 100, tether: 1, 'usd-coin': 1 } };
  const res = (body, status = 200) => ({ ok: status < 400, status, text: async () => (typeof body === 'string' ? body : JSON.stringify(body)), json: async () => body });
  w.fetch = async (url, init = {}) => {
    url = String(url);
    if (url.startsWith('https://api.resend.com')) { w.mails.push(JSON.parse(init.body)); return res({ id: 'm' }); }
    if (url.includes('/simple/price')) { if (w.priceDown) throw new Error('down'); const o = {}; for (const [k, v] of Object.entries(w.price)) o[k] = { usd: v }; return res(o); }
    if (url.startsWith('https://mempool.space/api')) {
      if (url.endsWith('/blocks/tip/height')) return res(String(w.btcTip));
      const m = url.match(/\/tx\/([0-9a-f]{64})$/); if (m) return w.btc[m[1]] ? res(w.btc[m[1]]) : res('Transaction not found', 404);
      return res('nf', 404);
    }
    const body = JSON.parse(init.body || '{}'), p = body.params || [];
    const ok = (result) => res({ jsonrpc: '2.0', id: 1, result });
    if (url.includes('ethereum')) {
      const t = w.eth[p[0]];
      if (body.method === 'eth_getTransactionByHash') return ok(t ? t.tx : null);
      if (body.method === 'eth_getTransactionReceipt') return ok(t ? t.rc : null);
      if (body.method === 'eth_blockNumber') return ok(hx(w.ethHead));
      if (body.method === 'eth_getBlockByNumber') return ok(p[0] === 'finalized' ? { number: hx(w.ethFinal), hash: '0xf' } : { number: p[0], hash: '0xblock' + parseInt(p[0], 16), timestamp: hx(1797600000) });
    }
    if (url.includes('bsc')) {                                   // BNB Smart Chain: same JSON-RPC shapes as Ethereum, its own transactions
      const t = w.bsc[p[0]];
      if (body.method === 'eth_getTransactionByHash') return ok(t ? t.tx : null);
      if (body.method === 'eth_getTransactionReceipt') return ok(t ? t.rc : null);
      if (body.method === 'eth_blockNumber') return ok(hx(5000));
      if (body.method === 'eth_getBlockByNumber') return ok(p[0] === 'finalized' ? { number: hx(4998), hash: '0xf' } : { number: p[0], hash: '0xblock' + parseInt(p[0], 16), timestamp: hx(1797600000) });
    }
    if (url.includes('solana')) { if (body.method === 'getTransaction') { const t = w.sol[p[0]]; return ok(t && (p[1].commitment === 'confirmed' || t.final) ? t.tx : null); } }
    return res({ error: { code: -1 } });
  };
  w.ethNative = (h, to, wei, block = 900, status = '0x1') => { w.eth[h] = { tx: { hash: h, to, value: hx(wei) }, rc: { status, blockNumber: hx(block), blockHash: '0xblock' + block, logs: [] } }; };
  w.ethToken = (h, token, to, units, block = 900) => { w.eth[h] = { tx: { hash: h, to: token, value: '0x0' }, rc: { status: '0x1', blockNumber: hx(block), blockHash: '0xblock' + block, logs: [{ address: token, topics: [chains.TRANSFER, pad('0x' + '1'.repeat(40)), pad(to)], data: hx(units) }] } }; };
  w.bscToken = (h, token, to, units, block = 4990) => { w.bsc[h] = { tx: { hash: h, to: token, value: '0x0' }, rc: { status: '0x1', blockNumber: hx(block), blockHash: '0xblock' + block, logs: [{ address: token, topics: [chains.TRANSFER, pad('0x' + '1'.repeat(40)), pad(to)], data: hx(units) }] } }; };
  w.btcTx = (id, addr, sats, height) => { w.btc[id] = { txid: id, vout: [{ scriptpubkey_address: addr, value: sats }, { scriptpubkey_address: 'bc1qother', value: 5 }], status: height ? { confirmed: true, block_height: height, block_time: 1797600000 } : { confirmed: false } }; };
  w.solToken = (sig, mint, owner, before, after, final = true) => { w.sol[sig] = { final, tx: { slot: 1, blockTime: 1797600000, meta: { err: null, preTokenBalances: [{ accountIndex: 2, mint, owner, uiTokenAmount: { amount: String(before) } }], postTokenBalances: [{ accountIndex: 2, mint, owner, uiTokenAmount: { amount: String(after) } }] }, transaction: { message: { accountKeys: [] } } } }; };
  return w;
}

async function rig(over = {}) {
  const up = await upstash.start(), w = chainWorld();
  const env = { UPSTASH_REDIS_REST_URL: up.url, UPSTASH_REDIS_REST_TOKEN: 'test-token', CLARITY_HASH_SALT: 's', RESEND_API_KEY: 're_test', MAIL_FROM: 'Soul and Reason <hello@example.test>', OWNER_EMAILS: 'owner@example.test', SITE_URL: 'https://site.test', ADMIN_KEY: 'admin-key-for-tests-0123456789-abcdef', CRON_SECRET: 'cron-secret', ...over };
  let clock = Date.parse('2026-12-01T10:00:00Z');
  const fetchImpl = (url, init) => (String(url).startsWith(up.url) ? fetch(url, init) : w.fetch(url, init));
  const deps = () => ({ env, fetchImpl, now: () => clock, log: () => {} });
  const call = (body, ip = '1.1.1.1', h = H) => T.handleContribute({ method: 'POST', headers: h, body, ip }, deps());
  const get = (query = {}) => T.handleContribute({ method: 'GET', headers: H, query }, deps());
  const run = accounts.makeRun(accounts.accountsConfig(env), fetch);
  const admin = (body, actor = { via: 'key' }) => T.handleAdmin(run, actor, body, { env, fetchImpl, now: clock });
  return { up, w, env, call, get, run, admin, tick: (ms) => { clock += ms; }, now: () => clock, close: () => up.close() };
}
const start = (r, o, ip) => r.call({ action: 'start', kind: 'donation', name: 'Ada', email: 'ada@example.test', ...o }, ip);

test('the supplied wallets, contracts and mints all validate; every pair is listed with its own warning', async () => {
  assert.ok(T.ASSETS.every((a) => a.valid), 'nothing is offered that does not validate');
  assert.deepStrictEqual(T.ASSETS.map((a) => a.id), ['btc', 'eth', 'usdt-eth', 'usdc-eth', 'sol', 'usdc-sol', 'usdt-sol', 'usdt-bsc', 'usdc-bsc']);
  assert.deepStrictEqual(T.WALLETS, { bitcoin: 'bc1qm46kmj5kqwsuxtywdx4ner9zq74cl3lfplrg9n', ethereum: '0x35462b0fdd3a1BC3E2c7b3Cf34b53e24e98205cA', bsc: '0x35462b0fdd3a1BC3E2c7b3Cf34b53e24e98205cA', solana: '7jjHStwwMscSAGhJTZZiB1w1yNQJkswA1Q4PW2D4mmNU' });
  const r = await rig(); const g = await r.get();
  assert.strictEqual(g.status, 200); assert.strictEqual(g.json.open, true);
  const by = Object.fromEntries(g.json.assets.map((a) => [a.id, a]));
  assert.strictEqual(by.btc.address, BTC); assert.strictEqual(by['usdt-eth'].address, ETH); assert.strictEqual(by['usdc-sol'].address, SOL);
  assert.match(by['usdt-eth'].network, /ERC-20/); assert.match(by['usdt-eth'].warning, /Tron \(TRC-20\)/); assert.match(by['usdc-sol'].network, /SPL/);
  assert.strictEqual(by['usdc-eth'].token, '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48');
  assert.strictEqual(by['usdt-bsc'].address, ETH); assert.match(by['usdt-bsc'].network, /BNB Smart Chain mainnet \(BEP-20\)/); assert.match(by['usdt-bsc'].warning, /Not Ethereum/);
  assert.strictEqual(by['usdt-bsc'].decimals, 18); assert.match(by['usdt-bsc'].explorer, /^https:\/\/bscscan\.com\/address\//);
  await r.close();
  // No database: the wallets still show, but nothing can be recorded.
  const g2 = await T.handleContribute({ method: 'GET', headers: H }, { env: { CLARITY_HASH_SALT: 's' } });
  assert.strictEqual(g2.json.open, false); assert.strictEqual(g2.json.assets.length, 9);
  const p = await T.handleContribute({ method: 'POST', headers: H, body: { action: 'start', asset: 'btc' } }, { env: { CLARITY_HASH_SALT: 's' } });
  assert.strictEqual(p.status, 503);
});

test('a donation in USDT: details emailed, hash checked, confirmed only once final, emailed once', async () => {
  const r = await rig();
  const s = await start(r, { asset: 'usdt-eth', usd: 25, message: 'For the books' });
  assert.strictEqual(s.status, 200); const { token, record } = s.json;
  assert.strictEqual(record.status, 'awaiting_payment'); assert.strictEqual(record.expected, '25'); assert.strictEqual(record.address, ETH);
  assert.match(r.w.mails[0].text, new RegExp(ETH)); assert.match(r.w.mails[0].text, /Sending on another network can lose the funds/);
  assert.ok(!/tax[- ]deductible/i.test(r.w.mails[0].text)); assert.match(r.w.mails[0].text, /not a tax receipt/);

  assert.strictEqual((await r.call({ action: 'submit', ref: record.ref, token, tx: 'not-a-hash' })).status, 400);
  assert.strictEqual((await r.call({ action: 'submit', ref: record.ref, token: 'wrong', tx: TXH(1) })).status, 404, 'the reference alone is not enough');

  r.w.ethToken(TXH(1), USDT, ETH, 25000000, 995);              // in a block, not yet finalized
  let out = await r.call({ action: 'submit', ref: record.ref, token, tx: TXH(1) });
  assert.strictEqual(out.json.record.status, 'processing'); assert.strictEqual(out.json.record.received, '25');
  assert.ok(r.w.mails.some((m) => m.subject === 'We received your transaction for verification'));
  assert.ok(!r.w.mails.some((m) => /confirmed/i.test(m.subject)), 'no confirmation before finality');

  out = await r.call({ action: 'status', ref: record.ref, token });
  assert.strictEqual(out.json.record.status, 'processing', 'checked again only after 20 seconds');
  r.w.ethFinal = 1000; r.tick(21000);
  out = await r.call({ action: 'status', ref: record.ref, token });
  assert.strictEqual(out.json.record.status, 'confirmed'); assert.strictEqual(out.json.record.usdValue, '25.00');
  assert.strictEqual(r.w.mails.filter((m) => m.subject === 'Your contribution is confirmed').length, 1);
  assert.ok(r.w.mails.some((m) => m.to[0] === 'owner@example.test' && /Contribution confirmed/.test(m.subject)));
  r.tick(21000); await r.call({ action: 'status', ref: record.ref, token });
  assert.strictEqual(r.w.mails.filter((m) => m.subject === 'Your contribution is confirmed').length, 1, 'never twice');

  // The same transaction cannot be counted again, from any record.
  const s2 = await start(r, { asset: 'usdt-eth' });
  const dup = await r.call({ action: 'submit', ref: s2.json.record.ref, token: s2.json.token, tx: TXH(1).toUpperCase().replace('0X', '0x') });
  assert.strictEqual(dup.status, 409);
  await r.close();
});

test('BNB Smart Chain: BEP-20 USDT with 18 decimals is confirmed; the same hash on Ethereum is a different payment', async () => {
  const r = await rig(), BUSDT = T.ASSET['usdt-bsc'].token, BUSDC = T.ASSET['usdc-bsc'].token;
  const s = await start(r, { asset: 'usdt-bsc', usd: '25' });
  assert.strictEqual(s.json.record.expected, '25'); assert.strictEqual(s.json.record.address, ETH);
  r.w.bscToken(TXH(31), BUSDT, ETH, 25n * 10n ** 18n);
  const bad = await r.call({ action: 'submit', ref: s.json.record.ref, token: s.json.token, tx: '0x12' });
  assert.match(bad.json.error.message, /BNB Smart Chain transaction hash/);
  const ok = (await r.call({ action: 'submit', ref: s.json.record.ref, token: s.json.token, tx: TXH(31) })).json.record;
  assert.strictEqual(ok.status, 'confirmed'); assert.strictEqual(ok.received, '25'); assert.strictEqual(ok.usdValue, '25.00'); assert.match(ok.txLink, /^https:\/\/bscscan\.com\/tx\//);
  // BEP-20 USDC sent but USDT chosen: not counted.
  r.w.bscToken(TXH(32), BUSDC, ETH, 10n * 10n ** 18n);
  const s2 = await start(r, { asset: 'usdt-bsc' });
  assert.strictEqual((await r.call({ action: 'submit', ref: s2.json.record.ref, token: s2.json.token, tx: TXH(32) })).json.record.status, 'failed');
  // Sent as USDT on Ethereum, but "USDT on BNB Smart Chain" chosen: the BNB Chain has no such transaction, so it waits and is never counted.
  r.w.ethToken(TXH(33), USDT, ETH, 5000000, 900);
  const s3 = await start(r, { asset: 'usdt-bsc' });
  assert.strictEqual((await r.call({ action: 'submit', ref: s3.json.record.ref, token: s3.json.token, tx: TXH(33) })).json.record.status, 'pending');
  // The dedupe lock is per network, so the BNB Chain hash does not block an unrelated Ethereum record (and vice versa).
  r.w.ethToken(TXH(31), USDT, ETH, 5000000, 900);
  const s4 = await start(r, { asset: 'usdt-eth' });
  assert.strictEqual((await r.call({ action: 'submit', ref: s4.json.record.ref, token: s4.json.token, tx: TXH(31) })).json.record.status, 'confirmed');
  await r.close();
});

test('underpaid, overpaid, wrong token, wrong address and failed transactions', async () => {
  const r = await rig();
  const sub = async (asset, o, tx) => { const s = await start(r, { asset, ...o }); return (await r.call({ action: 'submit', ref: s.json.record.ref, token: s.json.token, tx })).json.record; };
  r.w.ethNative(TXH(2), ETH, 10n ** 17n, 900);                                     // 0.1 ETH
  assert.strictEqual((await sub('eth', { amount: '0.2' }, TXH(2))).status, 'underpaid');
  r.w.ethNative(TXH(3), ETH, 3n * 10n ** 17n, 900);
  assert.strictEqual((await sub('eth', { amount: '0.2' }, TXH(3))).status, 'overpaid');
  r.w.ethNative(TXH(4), ETH, 2n * 10n ** 17n + 10n ** 15n, 900);                   // 0.201: inside the 1% tolerance
  assert.strictEqual((await sub('eth', { amount: '0.2' }, TXH(4))).status, 'confirmed');
  r.w.ethToken(TXH(5), USDT, ETH, 5000000, 900);                                   // USDT sent, USDC chosen
  const wrongToken = await sub('usdc-eth', {}, TXH(5));
  assert.strictEqual(wrongToken.status, 'failed'); assert.match(wrongToken.detail, /did not send USDC/);
  r.w.ethNative(TXH(6), '0x' + '2'.repeat(40), 10n ** 17n, 900);
  assert.strictEqual((await sub('eth', {}, TXH(6))).status, 'failed');
  r.w.ethNative(TXH(7), ETH, 10n ** 17n, 900, '0x0');
  const reverted = await sub('eth', {}, TXH(7)); assert.strictEqual(reverted.status, 'failed'); assert.match(reverted.detail, /failed/);
  assert.ok(r.w.mails.filter((m) => m.subject === 'We could not confirm your contribution').length >= 3);
  await r.close();
});

test('Bitcoin waits for confirmations; Solana tokens; not found becomes pending, then expired', async () => {
  const r = await rig();
  const id = 'b'.repeat(64);
  r.w.btcTx(id, BTC, 150000, 500);                                                 // 1 confirmation of 3
  const s = await start(r, { asset: 'btc', amount: '0.0015' });
  let rec = (await r.call({ action: 'submit', ref: s.json.record.ref, token: s.json.token, tx: id })).json.record;
  assert.strictEqual(rec.status, 'processing'); assert.strictEqual(rec.confirmations, 1);
  r.w.btcTip = 502; r.tick(21000);
  rec = (await r.call({ action: 'status', ref: s.json.record.ref, token: s.json.token })).json.record;
  assert.strictEqual(rec.status, 'confirmed'); assert.strictEqual(rec.received, '0.0015'); assert.strictEqual(rec.usdValue, '75.00');

  const sig = solSig(7); assert.ok(chains.normTx('solana', sig));
  r.w.solToken(sig, USDC_SOL, SOL, 1000000, 11000000);
  const s2 = await start(r, { asset: 'usdc-sol', usd: 10 });
  rec = (await r.call({ action: 'submit', ref: s2.json.record.ref, token: s2.json.token, tx: sig })).json.record;
  assert.strictEqual(rec.status, 'confirmed'); assert.strictEqual(rec.received, '10');

  const s3 = await start(r, { asset: 'eth' });
  rec = (await r.call({ action: 'submit', ref: s3.json.record.ref, token: s3.json.token, tx: TXH(9) })).json.record;
  assert.strictEqual(rec.status, 'pending');
  r.tick(73 * 3600000);
  rec = (await r.call({ action: 'status', ref: s3.json.record.ref, token: s3.json.token })).json.record;
  assert.strictEqual(rec.status, 'expired');

  const s4 = await start(r, { asset: 'sol' }); r.tick(73 * 3600000);
  assert.strictEqual((await r.call({ action: 'status', ref: s4.json.record.ref, token: s4.json.token })).json.record.status, 'expired');
  await r.close();
});

test('the blockchain service being down never marks anything; prices down still records, without a USD figure', async () => {
  const r = await rig();
  const s = await start(r, { asset: 'eth' });
  const real = r.w.fetch; r.w.fetch = async (u, i) => { if (String(u).includes('ethereum')) throw new Error('down'); return real(u, i); };
  let rec = (await r.call({ action: 'submit', ref: s.json.record.ref, token: s.json.token, tx: TXH(11) })).json.record;
  assert.strictEqual(rec.status, 'submitted'); assert.match(rec.detail, /did not answer/);
  r.w.fetch = real; r.w.priceDown = true; r.w.ethNative(TXH(11), ETH, 10n ** 16n, 900); r.tick(21000);
  rec = (await r.call({ action: 'status', ref: s.json.record.ref, token: s.json.token })).json.record;
  assert.strictEqual(rec.status, 'confirmed'); assert.strictEqual(rec.usdValue, null);
  const usd = await start(r, { asset: 'btc', usd: 50 });
  assert.strictEqual(usd.status, 503, 'no made-up price: ask for the amount in BTC instead');
  await r.close();
});

test('sponsorships: an enquiry or a pledge is never money; payments are linked and counted', async () => {
  const r = await rig();
  const bad = await r.call({ action: 'sponsor', type: 'pledge', name: 'A', email: 'x', category: 'nope' });
  assert.strictEqual(bad.status, 400); assert.ok(bad.json.fields.email && bad.json.fields.category && bad.json.fields.amountUsd && bad.json.fields.agree);
  const sp = await r.call({ action: 'sponsor', type: 'pledge', name: 'Grace Okafor', organisation: 'Lamp Trust', email: 'grace@example.test', category: 'publications', amountUsd: 100, currency: 'usdc-eth', agree: true });
  assert.strictEqual(sp.status, 200); assert.strictEqual(sp.json.status, 'pledged');
  assert.ok(r.w.mails.some((m) => m.to[0] === 'grace@example.test' && /not a payment/.test(m.text)));
  assert.ok(r.w.mails.some((m) => m.to[0] === 'owner@example.test' && /sponsorship pledge/.test(m.subject)));
  let sum = await r.admin({ action: 'treasury_summary' });
  assert.strictEqual(sum.totals.received, 0, 'a pledge is not received funds'); assert.strictEqual(sum.sponsorships.committedUsd, '100.00');

  const pay = await r.call({ action: 'start', kind: 'sponsorship', sponsorRef: sp.json.ref, sponsorToken: 'wrong', asset: 'usdc-eth', usd: 40 });
  assert.strictEqual(pay.status, 400);
  const p1 = await r.call({ action: 'start', kind: 'sponsorship', sponsorRef: sp.json.ref, sponsorToken: sp.json.token, asset: 'usdc-eth', usd: 40 });
  r.w.ethToken(TXH(20), T.ASSET['usdc-eth'].token, ETH, 40000000, 900);
  await r.call({ action: 'submit', ref: p1.json.record.ref, token: p1.json.token, tx: TXH(20) });
  let list = await r.admin({ action: 'treasury_sponsorships' });
  assert.strictEqual(list.items[0].status, 'partially_paid'); assert.strictEqual(list.items[0].paidUsd, '40.00');
  const p2 = await r.call({ action: 'start', kind: 'sponsorship', sponsorRef: sp.json.ref, sponsorToken: sp.json.token, asset: 'usdc-eth', usd: 60 });
  r.w.ethToken(TXH(21), T.ASSET['usdc-eth'].token, ETH, 60000000, 900);
  await r.call({ action: 'submit', ref: p2.json.record.ref, token: p2.json.token, tx: TXH(21) });
  list = await r.admin({ action: 'treasury_sponsorships' });
  assert.strictEqual(list.items[0].status, 'paid');
  sum = await r.admin({ action: 'treasury_summary' });
  assert.strictEqual(sum.totals.usdSponsorships, '100.00'); assert.strictEqual(sum.totals.usdDonations, '0.00');
  await r.close();
});

test('admin: totals, filters, CSV (formula-safe), asset switch, add an unreported transfer, close, refund', async () => {
  const r = await rig();
  const s = await start(r, { asset: 'eth', name: '=HYPERLINK("x")' });
  r.w.ethNative(TXH(30), ETH, 10n ** 18n, 900);
  await r.call({ action: 'submit', ref: s.json.record.ref, token: s.json.token, tx: TXH(30) });
  await start(r, { asset: 'btc' });
  const sum = await r.admin({ action: 'treasury_summary' });
  assert.strictEqual(sum.totals.received, 1); assert.strictEqual(sum.totals.awaiting, 1);
  assert.deepStrictEqual(sum.totals.byAsset.map((x) => [x.symbol, x.donations]), [['ETH', '1']]);
  assert.strictEqual(sum.totals.usdDonations, '2000.00'); assert.strictEqual(sum.quidax, 'manual');
  const l = await r.admin({ action: 'treasury_list', filter: { status: 'received' } });
  assert.strictEqual(l.total, 1); assert.ok(!('tokenHash' in l.items[0]));
  assert.strictEqual((await r.admin({ action: 'treasury_list', filter: { q: TXH(30).slice(0, 20) } })).total, 1);
  assert.strictEqual((await r.admin({ action: 'treasury_list', filter: { from: '2027-01-01' } })).total, 0);
  const ex = await r.admin({ action: 'treasury_export', filter: {} });
  assert.strictEqual(ex.count, 2); assert.match(ex.csv, /^Reference,Created \(UTC\)/); assert.match(ex.csv, /"'=HYPERLINK\(""x""\)"/, 'formulas are neutralised');

  await r.admin({ action: 'treasury_wallet', asset: 'btc', on: false });
  assert.strictEqual((await r.get()).json.assets.find((a) => a.id === 'btc').on, false);
  assert.strictEqual((await start(r, { asset: 'btc' })).status, 400, 'a switched-off asset cannot be used');
  await r.admin({ action: 'treasury_wallet', asset: 'btc', on: true });
  assert.strictEqual((await start(r, { asset: 'btc' })).status, 200);

  r.w.btcTx('c'.repeat(64), BTC, 20000, 490);
  const add = await r.admin({ action: 'treasury_add_tx', asset: 'btc', tx: 'c'.repeat(64), note: 'seen in the wallet' });
  assert.strictEqual(add.item.status, 'confirmed'); assert.strictEqual(add.item.source, 'admin');
  assert.strictEqual((await r.admin({ action: 'treasury_add_tx', asset: 'btc', tx: 'c'.repeat(64) })).error[0], 409);
  const fake = await r.admin({ action: 'treasury_add_tx', asset: 'btc', tx: 'd'.repeat(64) });
  assert.strictEqual(fake.item.status, 'pending', 'an admin cannot record money the chain does not show');

  const open = (await r.admin({ action: 'treasury_list', filter: { status: 'awaiting_payment' } })).items[0];
  assert.strictEqual((await r.admin({ action: 'treasury_close', ref: open.ref, to: 'expired' })).error[1], 'reason');
  assert.strictEqual((await r.admin({ action: 'treasury_close', ref: open.ref, to: 'expired', reason: 'test' })).item.status, 'expired');
  assert.strictEqual((await r.admin({ action: 'treasury_close', ref: add.item.ref, reason: 'x' })).error[1], 'final', 'received money cannot be closed away');

  assert.strictEqual((await r.admin({ action: 'treasury_refund', ref: add.item.ref, refundTx: 'e'.repeat(64) })).error[0], 403, 'refunds need an admin account and password');
  await r.close();
});

test('changing a receiving address: account + password + typed twice, then 24 hours, owners told, cancellable', async () => {
  const r = await rig();
  const pw = 'a long good password 42';
  await r.run([['SET', accounts.K.user('u1'), JSON.stringify({ id: 'u1', username: 'val', pw: await accounts.hashPassword(pw) })]]);
  const actor = { via: 'account', id: 'u1', username: 'val' };
  const NEW = '0x' + 'b'.repeat(40);
  assert.strictEqual((await r.admin({ action: 'treasury_address', chain: 'ethereum', address: NEW, confirm: NEW, password: pw })).error[0], 403, 'the admin key cannot change addresses');
  assert.strictEqual((await r.admin({ action: 'treasury_address', chain: 'ethereum', address: '0x123', confirm: '0x123', password: pw }, actor)).error[1], 'address');
  assert.strictEqual((await r.admin({ action: 'treasury_address', chain: 'ethereum', address: NEW, confirm: '0x' + 'c'.repeat(40), password: pw }, actor)).error[1], 'confirm');
  assert.strictEqual((await r.admin({ action: 'treasury_address', chain: 'ethereum', address: NEW, confirm: NEW, password: 'wrong' }, actor)).error[1], 'password');
  const ok = await r.admin({ action: 'treasury_address', chain: 'ethereum', address: NEW, confirm: NEW, password: pw }, actor);
  assert.ok(ok.pending); assert.ok(r.w.mails.some((m) => /address change requested/i.test(m.subject)));
  assert.strictEqual((await r.get()).json.assets.find((a) => a.id === 'eth').address, ETH, 'nothing changes for 24 hours');
  await r.admin({ action: 'treasury_address_cancel', chain: 'ethereum' });
  r.tick(25 * 3600000);
  assert.strictEqual((await r.get()).json.assets.find((a) => a.id === 'eth').address, ETH, 'a cancelled change never goes live');
  await r.admin({ action: 'treasury_address', chain: 'ethereum', address: NEW, confirm: NEW, password: pw }, actor);
  const before = await start(r, { asset: 'eth' });
  r.tick(25 * 3600000);
  assert.strictEqual((await r.get()).json.assets.find((a) => a.id === 'eth').address, NEW);
  assert.strictEqual((await r.admin({ action: 'treasury_record', ref: before.json.record.ref })).item.address, ETH, 'an existing payment keeps the address it was given');
  for (let i = 0; i < 5; i++) await r.admin({ action: 'treasury_address', chain: 'bitcoin', address: BTC, confirm: BTC, password: 'nope' + i }, actor);
  await r.close();
});

test('Quidax and other exchange work is recorded by hand, with a password, and never moves funds', async () => {
  const r = await rig();
  const pw = 'another long password 7';
  await r.run([['SET', accounts.K.user('u2'), JSON.stringify({ id: 'u2', username: 'ada', pw: await accounts.hashPassword(pw) })]]);
  const actor = { via: 'account', id: 'u2', username: 'ada' };
  const before = r.w.mails.length, calls = [];
  const wrap = r.w.fetch; r.w.fetch = async (u, i) => { calls.push(String(u)); return wrap(u, i); };
  const mv = await r.admin({ action: 'treasury_move', type: 'to_exchange', asset: 'usdt-eth', amount: '50', exchangeRef: 'QDX-123', note: 'for naira', password: pw }, actor);
  assert.strictEqual(mv.item.status, 'recorded by hand'); assert.strictEqual(mv.item.exchangeRef, 'QDX-123');
  assert.ok(!calls.some((u) => /quidax/i.test(u)), 'no call to any exchange');
  assert.strictEqual((await r.admin({ action: 'treasury_move', type: 'conversion', amount: '1', password: pw })).error[0], 403, 'not with the key');
  assert.strictEqual((await r.admin({ action: 'treasury_moves' })).items.length, 1);
  assert.strictEqual(r.w.mails.length, before);
  await r.close();
});

test('the audit trail is hash-chained and shows tampering', async () => {
  const r = await rig();
  await r.admin({ action: 'treasury_wallet', asset: 'sol', on: false });
  await r.admin({ action: 'treasury_wallet', asset: 'sol', on: true });
  await r.admin({ action: 'treasury_export', filter: {} });
  let a = await r.admin({ action: 'treasury_audit' });
  assert.strictEqual(a.items.length, 3); assert.strictEqual(a.intact, true);
  const list = r.up.lists.get('ct:audit'), e = JSON.parse(list[1]); e.detail = 'edited'; list[1] = JSON.stringify(e);
  a = await r.admin({ action: 'treasury_audit' });
  assert.strictEqual(a.intact, false); assert.strictEqual(a.items[1].ok, false);
  await r.close();
});

test('rate limits, the daily check, and the site admin routes treasury actions', async () => {
  const r = await rig();
  let last; for (let i = 0; i < 13; i++) last = await start(r, { asset: 'eth', email: '' });
  assert.strictEqual(last.status, 429);
  assert.strictEqual((await start(r, { asset: 'eth', email: '' }, '9.9.9.9')).status, 200);
  assert.strictEqual((await r.call({ action: 'start', asset: 'eth' }, '1.1.1.1', { ...H, origin: 'https://evil.test' })).status, 403);

  const s = await r.call({ action: 'start', asset: 'eth' }, '7.7.7.7');
  await r.call({ action: 'submit', ref: s.json.record.ref, token: s.json.token, tx: TXH(40) }, '7.7.7.7');
  r.w.ethNative(TXH(40), ETH, 10n ** 16n, 900);
  assert.strictEqual((await r.get({ cron: '1' })).status, 401);
  const c = await T.handleContribute({ method: 'GET', headers: { ...H, authorization: 'Bearer cron-secret' }, query: { cron: '1' } }, { env: r.env, fetchImpl: (u, i) => (String(u).startsWith(r.up.url) ? fetch(u, i) : r.w.fetch(u, i)), now: () => r.now() + 3600000 });
  assert.strictEqual(c.status, 200); assert.ok(c.json.checked >= 1);
  assert.strictEqual((await r.admin({ action: 'treasury_record', ref: s.json.record.ref })).item.status, 'confirmed');

  const out = await siteAdmin({ method: 'POST', headers: { ...H, 'x-admin-key': r.env.ADMIN_KEY }, body: { action: 'treasury_summary' }, ip: '3.3.3.3' }, { env: r.env, fetchImpl: (u, i) => (String(u).startsWith(r.up.url) ? fetch(u, i) : r.w.fetch(u, i)), log: () => {} });
  assert.strictEqual(out.status, 200); assert.ok(out.json.totals);
  const anon = await siteAdmin({ method: 'POST', headers: H, body: { action: 'treasury_summary' }, ip: '3.3.3.4' }, { env: r.env, log: () => {} });
  assert.strictEqual(anon.status, 401, 'nobody else can read the treasury');
  await r.close();
});

test('amount helpers keep exact integers and readable amounts', () => {
  assert.strictEqual(chains.toUnits('0.1', 18), 10n ** 17n); assert.strictEqual(chains.toUnits('1.0000001', 6), null); assert.strictEqual(chains.toUnits('-1', 6), null);
  assert.strictEqual(chains.fromUnits(1500000n, 6), '1.5');
  assert.strictEqual(chains.fromUnits(T.roundUnits(123456789123456789n, T.ASSET.eth), 18), '0.123457');
});
