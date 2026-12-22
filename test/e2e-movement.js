'use strict';
// Support the Movement: the donation and sponsorship paths, payment details and QR code, blockchain checking (with stand-in chains), phone layout.
// No real database, blockchain, price service or email is touched: the store is mock-upstash and every outside call is answered here.
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const upstash = require('./mock-upstash'); const chains = require('../lib/chains');
let pass = 0, fail = 0; const ok = (n, c) => { if (c) { pass++; console.log('PASS', n); } else { fail++; console.log('FAIL', n); } };
const ETH = '0x35462b0fdd3a1BC3E2c7b3Cf34b53e24e98205cA', USDT = '0xdAC17F958D2ee523a2206206994597C13D831ec7', SOL = '7jjHStwwMscSAGhJTZZiB1w1yNQJkswA1Q4PW2D4mmNU', BTC = 'bc1qm46kmj5kqwsuxtywdx4ner9zq74cl3lfplrg9n';
(async () => {
  const up = await upstash.start();
  Object.assign(process.env, { UPSTASH_REDIS_REST_URL: up.url, UPSTASH_REDIS_REST_TOKEN: 'test-token', CLARITY_HASH_SALT: 'e2e', RESEND_API_KEY: '', MAIL_FROM: '', TREASURY_OFF: '' });
  const real = global.fetch, hx = (n) => '0x' + BigInt(n).toString(16), pad = (a) => '0x' + '0'.repeat(24) + a.slice(2).toLowerCase();
  // Stand-in Ethereum: a USDT hash ending in 1 pays the amount in its 2nd-to-last hex digit (x 10 USDT) to us; ending in 2 pays someone else.
  global.fetch = async (url, init = {}) => {
    const u = String(url);
    if (u.startsWith(up.url) || u.startsWith('http://127.0.0.1') || u.startsWith('http://localhost')) return real(url, init);
    const res = (b) => ({ ok: true, status: 200, text: async () => JSON.stringify(b), json: async () => b });
    if (u.includes('/simple/price')) return res({ bitcoin: { usd: 50000 }, ethereum: { usd: 2000 }, solana: { usd: 100 }, tether: { usd: 1 }, 'usd-coin': { usd: 1 } });
    if (u.includes('ethereum')) {
      const b = JSON.parse(init.body), p = b.params || [], h = String(p[0] || ''), r = (x) => res({ jsonrpc: '2.0', id: 1, result: x });
      const known = /^0x[0-9a-f]{64}$/.test(h) && /[12]$/.test(h), ours = h.endsWith('1'), units = known ? BigInt(parseInt(h[64], 16) * 10) * 1000000n : 0n;
      if (b.method === 'eth_getTransactionByHash') return r(known ? { hash: h, to: USDT, value: '0x0' } : null);
      if (b.method === 'eth_getTransactionReceipt') return r(known ? { status: '0x1', blockNumber: hx(900), blockHash: '0xb900', logs: [{ address: USDT, topics: [chains.TRANSFER, pad('0x' + '1'.repeat(40)), pad(ours ? ETH : '0x' + '3'.repeat(40))], data: hx(units) }] } : null);
      if (b.method === 'eth_blockNumber') return r(hx(1000));
      if (b.method === 'eth_getBlockByNumber') return r(p[0] === 'finalized' ? { number: hx(990) } : { number: p[0], hash: '0xb900', timestamp: hx(Math.floor(Date.now() / 1000)) });
    }
    return res({ error: { code: -1, message: 'not in this test' } });
  };
  const dev = require('./dev-server'); const srv = await dev.start();
  const html = fs.readFileSync(path.join(__dirname, '..', 'public', 'support-the-movement.html'), 'utf8');
  ok('the page carries no receiving address in its HTML (addresses come only from the server, so a stale copy cannot be shown)', ![ETH, SOL, BTC].some((a) => html.includes(a)));
  ok('the accepted-assets table lists all nine coin-network pairs with the official token contracts and mints', ['0xdAC17F958D2ee523a2206206994597C13D831ec7', '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48', 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB', '0x55d398326f99059fF775485246999027B3197955', '0x8AC76a51cc950d9822D68b83fE1Ad97B32Cd580d'].every((t) => html.includes(t)) && (html.match(/<tr><th scope="row">/g) || []).length === 9);
  ok('it warns plainly about networks that are not supported, and never asks for a recovery phrase', /Not supported:<\/strong> Tron \(TRC-20\)/.test(html) && /On BNB Smart Chain we accept only USDT and USDC \(BEP-20\)/.test(html) && /never ask for your recovery phrase/.test(html));
  ok('it makes no tax-deductibility claim', !/is tax[- ]deductible(?! in any)/i.test(html.replace(/does not claim that contributions are tax-deductible/g, '').replace(/no claim that it is tax-deductible/g, '')));
  const about = fs.readFileSync(path.join(__dirname, '..', 'public', 'about.html'), 'utf8');
  ok('every page links to it: the About menu, the phone menu and the footer', (about.match(/href="support-the-movement.html"/g) || []).length >= 3);
  const legal = fs.readFileSync(path.join(__dirname, '..', 'public', 'legal.html'), 'utf8');
  ok('the legal page has contribution terms and a privacy note for contributions', /id="contribution-terms"/.test(legal) && /Contributions in cryptocurrency \(optional\)/.test(legal) && /not tax receipts/.test(legal));

  const b = await chromium.launch();
  for (const [name, vp] of [['desktop', { width: 1280, height: 900 }], ['phone', { width: 390, height: 844 }]]) {
    const c = await b.newContext({ viewport: vp, permissions: ['clipboard-read', 'clipboard-write'] }); await c.addInitScript(() => { try { sessionStorage.setItem('sr_intro', '1'); } catch (e) {} });
    const p = await c.newPage(); p.errors = []; p.on('pageerror', (e) => p.errors.push(String(e)));
    await p.goto(srv.url + '/support-the-movement'); await p.waitForSelector('#stmTab-donate');
    ok(name + ': /support-the-movement opens the page, with the donation path chosen', /support-the-movement\.html$/.test(p.url()) && (await p.getAttribute('#stmTab-donate', 'aria-selected')) === 'true');
    ok(name + ': the coins are grouped by network and marked native or token', await p.evaluate(() => [...document.querySelectorAll('.stm-net-h')].map((x) => x.textContent).join('|') === 'Bitcoin network|Ethereum network|Solana network|BNB Smart Chain network' && /ERC-20 token/.test(document.querySelector('input[value="usdt-eth"]').closest('label').textContent) && /SPL token$/.test(document.querySelector('input[value="usdc-sol"]').closest('label').textContent)));
    await p.click('.stm-go'); ok(name + ': it will not go on without a coin and network', /Choose a cryptocurrency and network/.test(await p.textContent('.stm-err')));
    await p.click('label:has(input[value="usdt-eth"])'); await p.click('.stm-go');
    ok(name + ': nor without the contribution terms', /contribution terms/.test(await p.textContent('.stm-err')) && await p.evaluate(() => document.activeElement.name === 'agree'));
    await p.click('label:has(input[value="50"])'); ok(name + ': it shows what will be asked for', /send 50 USDT/.test(await p.textContent('.stm-approx')));
    await p.check('.stm-agree input'); await p.click('.stm-go'); await p.waitForSelector('.stm-pay');
    ok(name + ': the payment details show the amount, the network and the address', /50 USDT/.test(await p.textContent('.stm-big')) && /Ethereum mainnet \(ERC-20\)/.test(await p.textContent('.stm-network')) && (await p.textContent('.stm-addr')) === ETH);
    ok(name + ': the QR code is drawn, with a text alternative naming the address', await p.evaluate((a) => { const s = document.querySelector('.stm-qr-img svg'); return !!s && s.getAttribute('role') === 'img' && (s.getAttribute('aria-label') || '').includes(a); }, ETH));
    await p.click('.stm-address .stm-copy'); ok(name + ': Copy address puts the exact address on the clipboard', (await p.evaluate(() => navigator.clipboard.readText())) === ETH && /Copied/.test(await p.textContent('.stm-address .stm-copy')));
    ok(name + ': the page address now holds a private link to come back to', /#ref=SRC-[0-9A-F]{10}&t=/.test(p.url()));
    await p.fill('#stmTx', '0x12'); await p.click('.stm-submit button[type=submit]'); await p.waitForFunction(() => document.querySelector('.stm-submit .stm-err').textContent); ok(name + ': a malformed hash gets a plain explanation', /does not look like an Ethereum transaction hash/.test(await p.textContent('.stm-submit .stm-err')));
    await p.fill('#stmTx', '0x' + (name === 'phone' ? 'e' : 'a').repeat(62) + '51'); await p.click('.stm-submit button[type=submit]'); await p.waitForSelector('.stm-status');
    ok(name + ': a final transfer of the full amount to our address is confirmed', /confirmed/i.test(await p.textContent('.stm-status h2')) && /50 USDT/.test(await p.textContent('.stm-facts')) && /not a tax receipt/.test(await p.textContent('.stm-status')));
    const link = p.url(); await p.reload(); await p.waitForSelector('.stm-status');
    ok(name + ': the private link shows the same confirmed status after a reload', /Confirmed/.test(await p.textContent('.stm-badge')) && p.url() === link);
    await p.click('.stm-status .btn-ghost'); await p.waitForSelector('#stmTab-donate');
    ok(name + ': the device remembers it under Your contributions', await p.evaluate(() => /SRC-[0-9A-F]{10}/.test(document.querySelector('.stm-recent').textContent)));
    // the same hash cannot be used twice; a transfer to someone else is not counted
    await p.click('label:has(input[value="usdt-eth"])'); await p.click('label:has(input[value="any"])'); await p.check('.stm-agree input'); await p.click('.stm-go'); await p.waitForSelector('.stm-pay');
    ok(name + ': "Any amount" asks for no fixed sum', /any amount of USDT/.test(await p.textContent('.stm-big')));
    await p.fill('#stmTx', '0x' + (name === 'phone' ? 'e' : 'a').repeat(62) + '51'); await p.click('.stm-submit button[type=submit]'); await p.waitForFunction(() => document.querySelector('.stm-submit .stm-err').textContent, null, { timeout: 5000 }).catch(() => {});
    ok(name + ': a hash already recorded is refused', /already/i.test(await p.textContent('.stm-submit .stm-err')));
    await p.fill('#stmTx', '0x' + (name === 'phone' ? 'f' : 'd').repeat(62) + '22'); await p.click('.stm-submit button[type=submit]'); await p.waitForSelector('.stm-status');
    ok(name + ': a transfer to another address is marked failed, and nothing is counted', /Failed/.test(await p.textContent('.stm-badge')) && /Nothing was recorded as received/.test(await p.textContent('.stm-status')));
    // sponsorship
    await p.click('.stm-status .btn-ghost'); await p.click('#stmTab-sponsor'); await p.click('.stm-go'); await p.waitForFunction(() => document.querySelector('#stmPanel .stm-err').textContent);
    ok(name + ': the sponsorship form says what is missing and moves to it', /name/i.test(await p.textContent('#stmPanel .stm-err')) && await p.evaluate(() => document.activeElement.id === 'stmSpName'));
    await p.fill('#stmSpName', 'Test Sponsor'); await p.fill('#stmSpOrg', 'Example Trust'); await p.fill('#stmSpEmail', 'sponsor@example.com');
    await p.selectOption('#stmSpCat', { index: 3 }); await p.check('input[name=type][value=pledge]'); await p.click('.stm-go'); await p.waitForFunction(() => /amount/i.test(document.querySelector('#stmPanel .stm-err').textContent), null, { timeout: 5000 }).catch(() => {});
    ok(name + ': a commitment needs an amount', /amount/i.test(await p.textContent('#stmPanel .stm-err')));
    await p.fill('#stmSpAmt', '300'); await p.check('#stmPanel .stm-agree input'); await p.click('.stm-go'); await p.waitForSelector('.stm-done');
    ok(name + ': a commitment is recorded as a promise, not as money', /commitment is recorded/.test(await p.textContent('.stm-done h2')) && /not a payment/.test(await p.textContent('.stm-done')) && /SRS-[0-9A-F]{10}/.test(await p.textContent('.stm-done')));
    ok(name + ': with email switched off it does not claim to have sent one', !/sent a copy/.test(await p.textContent('.stm-done')));
    await p.click('.stm-done .btn-primary'); ok(name + ': "Pay now" opens the payment form for that sponsorship', /Paying towards sponsorship SRS-/.test(await p.textContent('#stmPanel')));
    ok(name + ': no sideways scroll, no page errors', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth) && p.errors.length === 0);
    if (p.errors.length) console.log(p.errors);
    await c.close();
  }
  { const c = await b.newContext({ javaScriptEnabled: false }); const p = await c.newPage(); await p.goto(srv.url + '/support-the-movement.html');
    ok('without JavaScript the page explains itself and gives an email address', /needs JavaScript/.test(await p.textContent('#stm')) && /hello@soulandreason\.org/.test(await p.textContent('#stm'))); await c.close(); }
  await b.close(); srv.server.close(); up.close(); console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
