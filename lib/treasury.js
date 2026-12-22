'use strict';
// Contributions & Crypto Treasury. Donations and sponsorships in cryptocurrency, received in Soul and Reason's own Trust Wallet.
//
// What this does, and what it never does:
//  - It shows the receiving addresses, records what a visitor says they will send, and checks transactions on the public blockchains.
//  - A contribution counts as received ONLY when the blockchain shows a successful, final transfer of that asset to our address.
//    An intention, a pledge, a submitted hash or a screenshot is never counted as money.
//  - It holds no keys, signs nothing, moves nothing and converts nothing. Exchange work (Quidax) is recorded by hand by an admin.
//  - Amounts are kept as integers of the asset's smallest unit (satoshi, wei, lamport). USD figures are estimates kept beside them, with the rate and time.
const crypto = require('crypto');
const chains = require('./chains');
const accounts = require('./accounts');
const { originAllowed, visitorKey } = require('./clarity-core');

/* ---------------------------------------------------------------- what we accept */
// Supplied by Soul and Reason (December 2026). Changing one on the live site needs an admin account, the password, and 24 hours (see
// treasury_address); a change here takes effect with the next deploy. The Ethereum and BNB Smart Chain addresses are the same wallet address.
const WALLETS = {
  bitcoin: 'bc1qm46kmj5kqwsuxtywdx4ner9zq74cl3lfplrg9n',
  ethereum: '0x35462b0fdd3a1BC3E2c7b3Cf34b53e24e98205cA',
  bsc: '0x35462b0fdd3a1BC3E2c7b3Cf34b53e24e98205cA',
  solana: '7jjHStwwMscSAGhJTZZiB1w1yNQJkswA1Q4PW2D4mmNU',
};
const NETWORKS = { bitcoin: 'Bitcoin', ethereum: 'Ethereum', bsc: 'BNB Smart Chain', solana: 'Solana' };
// Token contracts and mints were checked on mainnet (symbol, name and 6 decimals read from the chain itself).
const ASSETS = [
  { id: 'btc', symbol: 'BTC', name: 'Bitcoin', chain: 'bitcoin', kind: 'native', decimals: 8, price: 'bitcoin', show: 8 },
  { id: 'eth', symbol: 'ETH', name: 'Ether', chain: 'ethereum', kind: 'native', decimals: 18, price: 'ethereum', show: 6 },
  { id: 'usdt-eth', symbol: 'USDT', name: 'Tether USD', chain: 'ethereum', kind: 'token', standard: 'ERC-20', token: '0xdAC17F958D2ee523a2206206994597C13D831ec7', decimals: 6, price: 'tether', stable: true, show: 2 },
  { id: 'usdc-eth', symbol: 'USDC', name: 'USD Coin', chain: 'ethereum', kind: 'token', standard: 'ERC-20', token: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48', decimals: 6, price: 'usd-coin', stable: true, show: 2 },
  { id: 'sol', symbol: 'SOL', name: 'Solana', chain: 'solana', kind: 'native', decimals: 9, price: 'solana', show: 6 },
  { id: 'usdc-sol', symbol: 'USDC', name: 'USD Coin', chain: 'solana', kind: 'token', standard: 'SPL token', token: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', decimals: 6, price: 'usd-coin', stable: true, show: 2 },
  { id: 'usdt-sol', symbol: 'USDT', name: 'Tether USD', chain: 'solana', kind: 'token', standard: 'SPL token', token: 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB', decimals: 6, price: 'tether', stable: true, show: 2 },
  // BEP-20 USDT and USDC use 18 decimals on BNB Smart Chain (not 6 as on Ethereum).
  { id: 'usdt-bsc', symbol: 'USDT', name: 'Tether USD', chain: 'bsc', kind: 'token', standard: 'BEP-20', token: '0x55d398326f99059fF775485246999027B3197955', decimals: 18, price: 'tether', stable: true, show: 2 },
  { id: 'usdc-bsc', symbol: 'USDC', name: 'USD Coin', chain: 'bsc', kind: 'token', standard: 'BEP-20', token: '0x8AC76a51cc950d9822D68b83fE1Ad97B32Cd580d', decimals: 18, price: 'usd-coin', stable: true, show: 2 },
];
// Refuse to offer anything whose own configuration does not validate.
for (const a of ASSETS) {
  a.valid = chains.validAddress(a.chain, WALLETS[a.chain]) && (!a.token || (a.chain === 'solana' ? chains.validSol(a.token) : chains.validEth(a.token)));
  a.network = NETWORKS[a.chain] + ' mainnet' + (a.standard ? ` (${a.standard})` : '');
}
const ASSET = Object.fromEntries(ASSETS.map((a) => [a.id, a]));
const NOT_SUPPORTED = {
  bitcoin: 'Only the Bitcoin network. Not Lightning, not "BTC" on BNB Smart Chain or any wrapped Bitcoin.',
  ethereum: 'Only Ethereum mainnet. Not BNB Smart Chain, Polygon, Arbitrum, Optimism, Base, Tron (TRC-20) or any other network, even if your wallet shows the same address.',
  bsc: 'Only BNB Smart Chain (BEP-20). Not Ethereum, opBNB, Polygon, Tron (TRC-20) or any other network, even if your wallet shows the same address. Your wallet needs a little BNB for the network fee.',
  solana: 'Only Solana mainnet. Not Ethereum, Tron or any bridge.',
};
const CATEGORIES = {
  education: 'Education and intellectual development', publications: 'Publications and research', media: 'Podcast and media production',
  outreach: 'Outreach and edification initiatives', academy: 'Academy and learning programmes', general: 'General institutional development',
};
const SUGGESTED_USD = [10, 25, 50, 100, 250, 500];

const STATUS = {
  awaiting_payment: 'Awaiting payment', submitted: 'Submitted for verification', pending: 'Pending: not yet visible on the blockchain',
  processing: 'Processing: waiting for confirmations', confirmed: 'Confirmed', underpaid: 'Confirmed: underpaid', overpaid: 'Confirmed: overpaid',
  expired: 'Expired', failed: 'Failed', refunded: 'Refunded',
};
const RECEIVED = new Set(['confirmed', 'underpaid', 'overpaid']);       // money that is really there, on the chain
const OPEN = new Set(['submitted', 'pending', 'processing']);           // waiting on the blockchain
const SP_STATUS = { enquiry: 'Enquiry', pledged: 'Commitment recorded', partially_paid: 'Partially paid', paid: 'Paid', closed: 'Closed' };

const SESSION_HOURS = 72, PENDING_HOURS = 72, RECHECK_MS = 20000, PAGE = 50, MAX_SCAN = 5000;
const K = {
  rec: (r) => `ct:c:${r}`, idx: 'ct:ci', sp: (r) => `ct:s:${r}`, sidx: 'ct:si', ev: (r) => `ct:ev:${r}`,
  tx: (c, h) => `ct:tx:${c}:${h}`, off: 'ct:off', addr: 'ct:addr', addrPending: 'ct:addr:pending', px: 'ct:px',
  audit: 'ct:audit', head: 'ct:audit:head', moves: 'ct:moves', pwf: (id) => `ct:pwf:${id}`, mail: (h) => `ct:mail:${h}`,
};

/* ---------------------------------------------------------------- config */
function treasuryConfig(env = process.env) {
  const acfg = accounts.accountsConfig(env);
  const num = (v, d, lo, hi) => { const n = parseInt(v, 10); return n >= lo && n <= hi ? n : d; };
  return {
    acfg, durable: accounts.storeReady(acfg, {}), off: env.TREASURY_OFF === '1',
    btcApi: (env.BTC_API_URL || 'https://mempool.space/api').replace(/\/+$/, ''),
    ethRpc: env.ETH_RPC_URL || 'https://ethereum-rpc.publicnode.com',
    bscRpc: env.BSC_RPC_URL || 'https://bsc-rpc.publicnode.com',
    solRpc: env.SOL_RPC_URL || 'https://api.mainnet-beta.solana.com',
    btcConf: num(env.BTC_CONFIRMATIONS, 3, 1, 12),
    tolerance: num(env.TREASURY_TOLERANCE_BP, 100, 0, 1000),                 // basis points: 100 = 1%
    prices: env.TREASURY_PRICES !== 'off', priceApi: (env.PRICE_API_URL || 'https://api.coingecko.com/api/v3').replace(/\/+$/, ''),
    defaults: { eth: !env.ETH_RPC_URL, bsc: !env.BSC_RPC_URL, sol: !env.SOL_RPC_URL, btc: !env.BTC_API_URL },
  };
}

/* ---------------------------------------------------------------- small helpers */
const HEADERS = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' };
const respond = (status, json, extra) => ({ status, json, headers: { ...HEADERS, ...(extra || {}) } });
const fail = (status, code, message, extra) => respond(status, { ok: false, error: { code, message } }, extra);
const sha = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');
const parse = (s) => { try { return JSON.parse(s); } catch (_) { return null; } };
const clean = (v, max) => String(v == null ? '' : v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim().slice(0, max);
const cleanText = (v, max) => String(v == null ? '' : v).replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim().slice(0, max);
const validEmail = (e) => /^[^\s@<>()",;:]{1,64}@[a-z0-9.-]+\.[a-z]{2,}$/i.test(e) && e.length <= 200;
const newRef = (p) => `${p}-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;
const newToken = () => crypto.randomBytes(18).toString('base64url');
const iso = (ms) => new Date(ms).toISOString();
const explorer = (chain, tx) => (chain === 'bitcoin' ? `https://mempool.space/tx/${tx}` : chain === 'ethereum' ? `https://etherscan.io/tx/${tx}` : chain === 'bsc' ? `https://bscscan.com/tx/${tx}` : `https://solscan.io/tx/${tx}`);
const addressLink = (chain, a) => (chain === 'bitcoin' ? `https://mempool.space/address/${a}` : chain === 'ethereum' ? `https://etherscan.io/address/${a}` : chain === 'bsc' ? `https://bscscan.com/address/${a}` : `https://solscan.io/account/${a}`);
function roundUnits(units, a) {                    // keep what people are asked to send readable: at most `show` decimals
  const step = 10n ** BigInt(Math.max(0, a.decimals - a.show));
  return ((units + step - 1n) / step) * step;
}
const fmt = (units, a) => chains.fromUnits(BigInt(units || 0), a.decimals);
function usdOf(units, a, rate) { if (!rate) return null; return (Number(BigInt(units)) / 10 ** a.decimals * rate).toFixed(2); }

/* ---------------------------------------------------------------- store-backed state */
async function loadState(run, now) {
  const [offRaw, addrRaw, pendRaw] = await run([['HGETALL', K.off], ['HGETALL', K.addr], ['HGETALL', K.addrPending]]);
  const pairs = (flat) => { const o = {}; for (let i = 0; i + 1 < (flat || []).length; i += 2) o[flat[i]] = parse(flat[i + 1]); return o; };
  const off = pairs(offRaw), addr = pairs(addrRaw), pending = pairs(pendRaw);
  // A change that has waited its 24 hours takes effect now.
  for (const [chain, p] of Object.entries(pending)) {
    if (p && p.effectiveAt <= now && chains.validAddress(chain, p.address)) {
      const was = (addr[chain] && addr[chain].address) || WALLETS[chain];
      addr[chain] = { address: p.address, since: now, by: p.by };
      await run([['HSET', K.addr, chain, JSON.stringify(addr[chain])], ['HDEL', K.addrPending, chain]]);
      await auditLog(run, now, 'system', 'address_change_live', chain, `${was} -> ${p.address}`);
      delete pending[chain];
    }
  }
  const address = (chain) => (addr[chain] && chains.validAddress(chain, addr[chain].address) ? addr[chain].address : WALLETS[chain]);
  return { off, addr, pending, address };
}
function publicAssets(state) {
  return ASSETS.filter((a) => a.valid).map((a) => ({
    id: a.id, symbol: a.symbol, name: a.name, chain: a.chain, network: a.network, kind: a.kind, standard: a.standard || '', token: a.token || '',
    decimals: a.decimals, show: a.show, stable: !!a.stable, on: !(state && state.off[a.id]), address: state ? state.address(a.chain) : WALLETS[a.chain],
    warning: NOT_SUPPORTED[a.chain], explorer: addressLink(a.chain, state ? state.address(a.chain) : WALLETS[a.chain]),
  }));
}
async function prices(cfg, run, fetchImpl, now) {
  if (!cfg.prices) return null;
  const hit = parse((await run([['GET', K.px]]))[0]);
  if (hit && hit.at > now - 120000) return hit;
  try {
    const ids = [...new Set(ASSETS.map((a) => a.price))].join(',');
    const j = await chains.getJson(fetchImpl, `${cfg.priceApi}/simple/price?ids=${ids}&vs_currencies=usd`, { headers: { accept: 'application/json' } }, 8000);
    const usd = {}; for (const id of Object.keys(j || {})) if (j[id] && j[id].usd > 0) usd[id] = j[id].usd;
    if (!Object.keys(usd).length) return hit || null;
    const out = { at: now, usd, source: 'CoinGecko' };
    await run([['SET', K.px, JSON.stringify(out), 'EX', 600]]);
    return out;
  } catch (_) { return hit || null; }
}

/* ---------------------------------------------------------------- tamper-evident audit trail */
// Each entry carries the hash of the one before it, so a removed or edited entry breaks the chain (shown in the admin).
async function auditLog(run, now, by, act, target, detail) {
  const [prev] = await run([['GET', K.head]]);
  const e = { at: now, by: by || '', act, target: String(target || '').slice(0, 120), detail: detail ? String(detail).slice(0, 300) : '', prev: prev || '' };
  e.h = sha(JSON.stringify(e));
  await run([['LPUSH', K.audit, JSON.stringify(e)], ['SET', K.head, e.h]]);
  try { await accounts.audit(run, now, by, 'treasury_' + act, target, detail); } catch (_) { /* the main log is a convenience copy */ }
}
async function readAudit(run, offset) {
  const [rows, total, head] = await run([['LRANGE', K.audit, offset, offset + PAGE - 1], ['LLEN', K.audit], ['GET', K.head]]);
  const items = rows.map(parse).filter(Boolean);
  // Check the links on this page (and that the newest entry is the recorded head).
  let intact = offset > 0 || !items.length || items[0].h === head;
  items.forEach((e, i) => {
    const { h, ...rest } = e; e.ok = sha(JSON.stringify(rest)) === h && (i === items.length - 1 || items[i + 1].h === e.prev);
    if (!e.ok) intact = false;
  });
  return { items, next: offset + rows.length < total ? offset + rows.length : null, total, intact };
}

/* ---------------------------------------------------------------- mail */
function mailer(cfg, fetchImpl, run, now) {
  const base = cfg.acfg.siteUrl || 'https://www.soulandreason.org';
  return {
    on: accounts.mailReady(cfg.acfg),
    base,
    async send(to, subject, opts) {
      if (!to || !accounts.mailReady(cfg.acfg)) return false;
      const k = K.mail(sha(String(to).toLowerCase()).slice(0, 24) + ':' + Math.floor(now / 86400000));
      const [n] = await run([['INCR', k], ['EXPIRE', k, 90000]]);
      if (Number(n) > 20) return false;                                // no address receives more than twenty of these a day
      return accounts.sendMail(cfg.acfg, fetchImpl, to, subject, { foot: 'This is a message about a contribution to Soul and Reason. It is an acknowledgement, not a tax receipt.', ...opts });
    },
    async owners(subject, lines) {
      for (const to of cfg.acfg.owners) await this.send(to, subject, { heading: subject, lines, button: 'Open the treasury', url: `${base}/admin.html#treasury`, foot: 'Sent to the Soul and Reason administrators.' });
    },
  };
}
const statusPage = (base, rec, token) => `${base}/support-the-movement.html#ref=${rec.ref}&t=${token || ''}`;

/* ---------------------------------------------------------------- records */
async function getRec(run, ref) { return /^SRC-[0-9A-F]{10}$/.test(ref) ? parse((await run([['GET', K.rec(ref)]]))[0]) : null; }
async function putRec(run, rec) { await run([['SET', K.rec(rec.ref), JSON.stringify(rec)]]); }
async function getSp(run, ref) { return /^SRS-[0-9A-F]{10}$/.test(ref) ? parse((await run([['GET', K.sp(ref)]]))[0]) : null; }
async function putSp(run, sp) { await run([['SET', K.sp(sp.ref), JSON.stringify(sp)]]); }
async function event(run, ref, now, type, detail) {
  await run([['LPUSH', K.ev(ref), JSON.stringify({ at: now, type, detail: String(detail || '').slice(0, 300) })], ['LTRIM', K.ev(ref), 0, 49]]);
}
function setStatus(rec, status, now, by, why) {
  if (rec.status === status) return false;
  rec.history = (rec.history || []).concat({ at: now, from: rec.status, to: status, by: by || 'system', why: why || '' }).slice(-30);
  rec.status = status; rec.updatedAt = now; return true;
}
const tokenOk = (rec, token) => !!rec && !!token && rec.tokenHash === sha(token);

function publicView(rec) {
  const a = ASSET[rec.asset];
  return {
    ref: rec.ref, kind: rec.kind, status: rec.status, label: STATUS[rec.status] || rec.status, createdAt: iso(rec.createdAt),
    asset: a ? { id: a.id, symbol: a.symbol, network: a.network, decimals: a.decimals } : null, address: rec.address,
    expected: rec.expected != null ? fmt(rec.expected, a) : null, expectedUsd: rec.usdIntent || null,
    received: rec.received != null ? fmt(rec.received, a) : null, usdValue: rec.usdValue || null,
    tx: rec.tx || null, txLink: rec.tx ? explorer(a.chain, rec.tx) : null, confirmations: rec.confirmations || 0,
    needs: a.chain === 'bitcoin' ? `${rec.btcConf || 3} confirmations` : a.chain === 'ethereum' ? 'Ethereum finality (about 15 minutes)' : a.chain === 'bsc' ? 'BNB Smart Chain finality (under a minute)' : 'Solana finality (under a minute)',
    detail: rec.detail || '', note: rec.publicNote || '', verifiedAt: rec.verifiedAt ? iso(rec.verifiedAt) : null,
    expiresAt: rec.status === 'awaiting_payment' ? iso(rec.createdAt + SESSION_HOURS * 3600000) : null, sponsorship: rec.sponsorRef || null,
  };
}

/* ---------------------------------------------------------------- verification */
// Asks the blockchain about one record and moves it on. Never marks anything received without a final, successful transfer to our address.
async function verifyRecord(cfg, run, rec, deps, by) {
  const now = deps.now, a = ASSET[rec.asset];
  if (!rec.tx || !OPEN.has(rec.status)) return rec;
  const net = { fetch: deps.chainFetch || deps.fetchImpl || fetch, btcApi: cfg.btcApi, ethRpc: cfg.ethRpc, bscRpc: cfg.bscRpc, solRpc: cfg.solRpc, btcConf: rec.btcConf || cfg.btcConf };
  rec.checkedAt = now; rec.checks = (rec.checks || 0) + 1;
  let r;
  try { r = await chains.verify(net, a.chain, rec.tx, a, rec.address); }
  catch (e) {
    rec.detail = 'The blockchain service did not answer. We will try again.';
    await event(run, rec.ref, now, 'provider_error', String(e && e.message || 'error').slice(0, 80));
    await putRec(run, rec); return rec;
  }
  const old = rec.status;
  if (!r.found) {
    if (now - (rec.submittedAt || rec.createdAt) > PENDING_HOURS * 3600000) { setStatus(rec, 'expired', now, by, 'not found on the blockchain within 72 hours'); rec.detail = 'This transaction was never found on the blockchain.'; }
    else { setStatus(rec, 'pending', now, by, 'not visible yet'); rec.detail = `Not visible on the ${NETWORKS[a.chain]} blockchain yet. New transactions can take a few minutes to appear.`; }
  } else if (!r.success) {
    setStatus(rec, 'failed', now, by, 'failed on chain'); rec.detail = 'The blockchain shows this transaction failed, so nothing was transferred.';
  } else if (r.pending) {
    setStatus(rec, 'processing', now, by, 'in the mempool'); rec.detail = 'Seen on the network, waiting to be included in a block.'; rec.confirmations = 0;
  } else if (!r.to) {
    setStatus(rec, 'failed', now, by, 'no transfer to our address');
    rec.detail = `This transaction did not send ${a.symbol} on ${a.network} to the Soul and Reason address. Check the asset and the network you used.`;
  } else {
    rec.confirmations = r.confirmations; rec.received = r.units.toString(); rec.txTime = r.time || null; rec.chainDetail = r.detail;
    if (rec.txTime && rec.createdAt && rec.source === 'public' && rec.sessionStarted && rec.txTime * 1000 < rec.createdAt - 3600000) rec.early = true;
    if (!r.final) { setStatus(rec, 'processing', now, by, 'waiting for finality'); rec.detail = `Found: ${fmt(r.units, a)} ${a.symbol}. Waiting for confirmations (${r.detail}).`; }
    else {
      let st = 'confirmed';
      if (rec.expected) {
        const exp = BigInt(rec.expected), tol = (exp * BigInt(cfg.tolerance)) / 10000n;
        if (r.units < exp - tol) st = 'underpaid'; else if (r.units > exp + tol) st = 'overpaid';
      }
      setStatus(rec, st, now, by, r.detail); rec.verifiedAt = now;
      const px = await prices(cfg, run, deps.fetchImpl || fetch, now);
      const rate = px && px.usd[a.price];
      if (rate) { rec.usdRate = rate; rec.usdAt = px.at; rec.usdValue = usdOf(r.units, a, rate); rec.usdSource = px.source; }
      rec.detail = `Confirmed on the ${NETWORKS[a.chain]} blockchain: ${fmt(r.units, a)} ${a.symbol} received (${r.detail}).`;
    }
  }
  if (rec.status !== old) await event(run, rec.ref, now, 'status', `${old} -> ${rec.status}: ${rec.detail}`);
  await putRec(run, rec);
  if (rec.status !== old) await afterStatus(cfg, run, rec, deps);
  return rec;
}
async function afterStatus(cfg, run, rec, deps) {
  const m = mailer(cfg, deps.fetchImpl || fetch, run, deps.now), a = ASSET[rec.asset];
  rec.mailed = rec.mailed || {};
  const amount = rec.received != null ? `${fmt(rec.received, a)} ${a.symbol}` : '';
  if (RECEIVED.has(rec.status) && !rec.mailed.confirmed) {
    rec.mailed.confirmed = true; await putRec(run, rec);
    if (rec.sponsorRef) await sponsorPaid(cfg, run, rec, deps);
    const lines = [
      `Thank you. The ${NETWORKS[a.chain]} blockchain confirms that ${amount} reached Soul and Reason.`,
      rec.status === 'underpaid' ? `This is less than the ${fmt(rec.expected, a)} ${a.symbol} you chose. Nothing more is needed unless you want to send the difference.` : '',
      rec.status === 'overpaid' ? `This is more than the ${fmt(rec.expected, a)} ${a.symbol} you chose. Thank you for your generosity. If it was a mistake, reply to this email.` : '',
      `Reference: ${rec.ref}. Transaction: ${rec.tx}.`,
      rec.usdValue ? `Estimated value at confirmation: about US$${rec.usdValue} (rate from ${rec.usdSource}, ${iso(rec.usdAt).slice(0, 16).replace('T', ' ')} UTC).` : '',
    ].filter(Boolean);
    if (rec.email) await m.send(rec.email, rec.kind === 'sponsorship' ? 'Your sponsorship payment is confirmed' : 'Your contribution is confirmed', { heading: 'Confirmed. Thank you.', lines, button: 'See the details', url: explorer(a.chain, rec.tx) });
    await m.owners(`Contribution confirmed: ${amount}`, [`${rec.kind === 'sponsorship' ? 'Sponsorship payment' : 'Donation'} ${rec.ref}: ${amount}${rec.usdValue ? ` (about US$${rec.usdValue})` : ''}, status ${STATUS[rec.status]}.`, `From: ${rec.anonymous ? 'anonymous' : rec.name || 'no name given'}.`]);
  }
  if ((rec.status === 'failed' || rec.status === 'expired') && rec.email && !rec.mailed.failed && rec.tx) {
    rec.mailed.failed = true; await putRec(run, rec);
    await m.send(rec.email, 'We could not confirm your contribution', { heading: 'We could not confirm this transaction', lines: [rec.detail, `Reference: ${rec.ref}. Transaction: ${rec.tx}.`, 'No funds were recorded. If you believe this is wrong, reply to this email and include the reference.'], button: 'Check the status', url: m.base + '/support-the-movement.html' });
  }
}
async function sponsorPaid(cfg, run, rec, deps) {
  const sp = await getSp(run, rec.sponsorRef); if (!sp) return;
  sp.payments = [...new Set([...(sp.payments || []), rec.ref])];
  const recs = (await run([['MGET', ...sp.payments.map(K.rec)]]))[0].map(parse).filter(Boolean);
  const paidUsd = recs.filter((x) => RECEIVED.has(x.status) && x.usdValue).reduce((s, x) => s + Number(x.usdValue), 0);
  sp.paidUsd = paidUsd.toFixed(2);
  if (sp.amountUsd && ['pledged', 'partially_paid'].includes(sp.status)) sp.status = paidUsd + 0.005 >= Number(sp.amountUsd) ? 'paid' : 'partially_paid';
  sp.updatedAt = deps.now; await putSp(run, sp);
}

/* ---------------------------------------------------------------- the public handler: /api/contribute */
async function handleContribute(req, deps = {}) {
  const env = deps.env || process.env, cfg = deps.cfg || treasuryConfig(env), headers = req.headers || {};
  const now = (deps.now || Date.now)(), fetchImpl = deps.fetchImpl || fetch;
  const log = deps.log || ((evt, f) => console.log(JSON.stringify({ evt, ...f })));
  const D = { ...deps, now, fetchImpl };
  if (!originAllowed(headers, cfg.acfg) || (req.method === 'POST' && headers['x-clarity-client'] !== '1')) return fail(403, 'forbidden', 'This request was not allowed.');
  const durable = deps.run ? true : cfg.durable;

  if (req.method === 'GET') {
    const q = req.query || {};
    if (q.cron) return cron(cfg, req, D);
    let state = null, px = null;
    if (durable && !cfg.off) { const run = accounts.runFor(cfg.acfg, deps); try { state = await loadState(run, now); px = await prices(cfg, run, fetchImpl, now); } catch (_) { state = null; } }
    return respond(200, { ok: true, open: durable && !cfg.off, assets: cfg.off ? [] : publicAssets(state), suggested: SUGGESTED_USD, categories: CATEGORIES,
      prices: px ? { usd: px.usd, at: iso(px.at), source: px.source } : null, btcConfirmations: cfg.btcConf, statuses: STATUS }, { 'cache-control': 'no-store' });
  }
  if (req.method !== 'POST') return fail(405, 'method', 'Method not allowed.', { allow: 'GET, POST' });
  if (cfg.off) return fail(503, 'off', 'Contributions are paused at the moment. Please try again later.');
  if (!durable) return fail(503, 'unavailable', 'Contributions are not switched on yet: the site has no database. Nothing was sent or recorded.');
  const b = req.body && typeof req.body === 'object' ? req.body : null;
  if (!b || JSON.stringify(b).length > 6000) return fail(400, 'bad_request', 'That request could not be read.');
  const run = accounts.runFor(cfg.acfg, deps), action = String(b.action || '');
  const vk = visitorKey(req.ip, cfg.acfg);
  const over = async (name, limit, sec) => { const k = `ct:rl:${name}:${vk}:${Math.floor(now / (sec * 1000))}`; const [n] = await run([['INCR', k], ['EXPIRE', k, sec]]); return Number(n) > limit; };
  try {
    const state = await loadState(run, now), m = mailer(cfg, fetchImpl, run, now);
    const pickAsset = (id) => { const a = ASSET[String(id || '')]; return a && a.valid && !state.off[a.id] ? a : null; };
    const person = () => {
      const anonymous = b.anonymous === true, email = clean(b.email, 200).toLowerCase();
      if (email && !validEmail(email)) return { error: 'That email address does not look right.' };
      return { anonymous, name: anonymous ? '' : clean(b.name, 80), email, message: cleanText(b.message, 600) };
    };

    if (action === 'start' || action === 'submit_direct') {
      if (await over('start', 12, 3600)) return fail(429, 'burst', 'Too many attempts. Please wait a while and try again.', { 'retry-after': '600' });
      const a = pickAsset(b.asset); if (!a) return fail(400, 'asset', 'Choose one of the listed cryptocurrencies and networks.');
      const p = person(); if (p.error) return fail(400, 'email', p.error);
      const kind = b.kind === 'sponsorship' ? 'sponsorship' : 'donation';
      let sp = null;
      if (kind === 'sponsorship') { sp = await getSp(run, String(b.sponsorRef || '')); if (!sp || !tokenOk(sp, String(b.sponsorToken || ''))) return fail(400, 'sponsor', 'Start from your sponsorship reference.'); }
      // What they mean to send: in the coin itself, or in US dollars converted at today's rate (stablecoins one to one).
      let expected = null, usdIntent = null, quote = null;
      if (b.amount != null && String(b.amount).trim() !== '') {
        const u = chains.toUnits(String(b.amount).trim(), a.decimals);
        if (u == null || u <= 0n) return fail(400, 'amount', `Enter an amount in ${a.symbol}, for example 0.01.`);
        expected = u;
      } else if (b.usd != null && String(b.usd).trim() !== '') {
        const usd = Number(b.usd);
        if (!(usd >= 1 && usd <= 1000000)) return fail(400, 'amount', 'Enter an amount between 1 and 1,000,000 US dollars.');
        usdIntent = usd.toFixed(2);
        if (a.stable) expected = chains.toUnits(usdIntent, a.decimals);
        else {
          const px = await prices(cfg, run, fetchImpl, now), rate = px && px.usd[a.price];
          if (!rate) return fail(503, 'price', `We cannot get a ${a.symbol} price right now. Enter the amount in ${a.symbol} instead.`);
          expected = roundUnits(chains.toUnits((usd / rate).toFixed(a.decimals), a.decimals), a); quote = { rate, at: px.at, source: px.source };
        }
      }
      const token = newToken();
      const rec = { ref: newRef('SRC'), tokenHash: sha(token), kind, sponsorRef: sp ? sp.ref : null, status: 'awaiting_payment', createdAt: now, updatedAt: now,
        asset: a.id, chain: a.chain, address: state.address(a.chain), expected: expected != null ? expected.toString() : null, usdIntent, quote,
        ...p, source: 'public', sessionStarted: action === 'start', btcConf: cfg.btcConf, history: [{ at: now, from: null, to: 'awaiting_payment', by: 'visitor' }] };
      await run([['SET', K.rec(rec.ref), JSON.stringify(rec)], ['ZADD', K.idx, now, rec.ref]]);
      await event(run, rec.ref, now, 'created', `${kind}, ${a.id}${expected != null ? ', expects ' + fmt(expected, a) : ''}`);
      if (sp) { sp.payments = [...new Set([...(sp.payments || []), rec.ref])]; await putSp(run, sp); }
      log('contribution_start', { asset: a.id, kind });
      if (action === 'start') {
        if (rec.email) {
          await m.send(rec.email, 'Your payment details for Soul and Reason', { heading: 'Your payment details', button: 'Submit your transaction', url: statusPage(m.base, rec, token), lines: [
            `Send ${expected != null ? fmt(expected, a) + ' ' : ''}${a.symbol} on ${a.network} to this address: ${rec.address}`,
            NOT_SUPPORTED[a.chain] + ' Sending on another network can lose the funds.',
            `When your wallet shows the transaction as sent, open the link below and paste its transaction ${a.chain === 'solana' ? 'signature' : 'hash'}. We confirm it on the blockchain before counting it.`,
            `Reference: ${rec.ref}. This payment page stays open for ${SESSION_HOURS} hours.`] });
        }
        return respond(200, { ok: true, token, record: publicView(rec) });
      }
      b.ref = rec.ref; b.token = token; b.action = 'submit';     // a hash given straight away: carry on as a submission
      return submit(cfg, run, b, D, m, rec);
    }
    if (action === 'submit') {
      if (await over('submit', 15, 3600)) return fail(429, 'burst', 'Too many attempts. Please wait a while and try again.', { 'retry-after': '600' });
      const rec = await getRec(run, String(b.ref || ''));
      if (!tokenOk(rec, String(b.token || ''))) return fail(404, 'not_found', 'We could not find that payment. Start again from this page.');
      return submit(cfg, run, b, D, m, rec);
    }
    if (action === 'status') {
      if (await over('status', 240, 3600)) return fail(429, 'burst', 'Please wait a little before checking again.', { 'retry-after': '60' });
      let rec = await getRec(run, String(b.ref || ''));
      if (!tokenOk(rec, String(b.token || ''))) return fail(404, 'not_found', 'We could not find that payment.');
      rec = await expireIfStale(run, rec, now);
      if (OPEN.has(rec.status) && now - (rec.checkedAt || 0) > RECHECK_MS) rec = await verifyRecord(cfg, run, rec, D, 'visitor');
      return respond(200, { ok: true, record: publicView(rec) });
    }
    if (action === 'sponsor') {
      if (await over('sponsor', 6, 3600)) return fail(429, 'burst', 'Too many attempts. Please wait a while and try again.', { 'retry-after': '600' });
      const name = clean(b.name, 100), org = clean(b.organisation, 140), email = clean(b.email, 200).toLowerCase(), category = String(b.category || '');
      const fields = {};
      if (name.length < 2) fields.name = 'Enter your name.';
      if (!validEmail(email)) fields.email = 'Enter an email address we can reply to.';
      if (!CATEGORIES[category]) fields.category = 'Choose what you would like to sponsor.';
      let amountUsd = null;
      if (b.amountUsd != null && String(b.amountUsd).trim() !== '') { const n = Number(b.amountUsd); if (!(n >= 1 && n <= 10000000)) fields.amountUsd = 'Enter an amount in US dollars, or leave it empty.'; else amountUsd = n.toFixed(2); }
      const currency = ASSET[String(b.currency || '')] ? String(b.currency) : '';
      const type = b.type === 'pledge' ? 'pledge' : 'enquiry';
      if (type === 'pledge' && !amountUsd) fields.amountUsd = 'A commitment needs an amount.';
      if (b.agree !== true) fields.agree = 'Please read and accept the contribution terms.';
      if (Object.keys(fields).length) return respond(400, { ok: false, error: { code: 'invalid', message: Object.values(fields)[0] }, fields });
      const token = newToken();
      // A pledge is a promise, not money. Its status says so until real payments are confirmed on the blockchain.
      const sp = { ref: newRef('SRS'), tokenHash: sha(token), createdAt: now, updatedAt: now, status: type === 'pledge' ? 'pledged' : 'enquiry', type,
        name, organisation: org, email, category, amountUsd, currency, message: cleanText(b.message, 1200), payments: [], paidUsd: '0.00' };
      await run([['SET', K.sp(sp.ref), JSON.stringify(sp)], ['ZADD', K.sidx, now, sp.ref]]);
      const mailed = await m.send(email, type === 'pledge' ? 'Your sponsorship commitment is recorded' : 'We received your sponsorship enquiry', { heading: type === 'pledge' ? 'Thank you for your commitment' : 'Thank you for your enquiry', lines: [
        `We received your ${type === 'pledge' ? 'sponsorship commitment' : 'enquiry'} for ${CATEGORIES[category]}${amountUsd ? `, US$${amountUsd}` : ''}.`,
        type === 'pledge' ? 'A commitment is not a payment. Nothing is counted as received until a payment is confirmed on the blockchain.' : 'Someone from Soul and Reason will reply to you by email.',
        `Your reference is ${sp.ref}.`] });
      await m.owners(`New sponsorship ${type}: ${CATEGORIES[category]}`, [`${name}${org ? ' (' + org + ')' : ''}, ${email}.`, amountUsd ? `Proposed: US$${amountUsd}${currency ? ' in ' + ASSET[currency].symbol + ' on ' + ASSET[currency].network : ''}.` : 'No amount given.', `Reference ${sp.ref}.`]);
      log('sponsor_' + type, { category });
      return respond(200, { ok: true, ref: sp.ref, token, status: sp.status, label: SP_STATUS[sp.status], mailed: !!mailed });
    }
    return fail(400, 'bad_request', 'That request could not be read.');
  } catch (err) {
    log('contribute_error', { name: err && err.name, msg: String(err && err.message || '').slice(0, 60) });
    return fail(503, 'store', 'Something went wrong on our side. Nothing was recorded. Please try again in a moment.');
  }
}
async function submit(cfg, run, b, D, m, rec) {
  const a = ASSET[rec.asset];
  if (rec.tx) return respond(200, { ok: true, record: publicView(rec), already: true });
  if (rec.status !== 'awaiting_payment') return fail(400, 'closed', 'This payment page is closed. Start a new one.');
  const tx = chains.normTx(a.chain, b.tx);
  if (!tx) return fail(400, 'tx', a.chain === 'solana' ? 'That does not look like a Solana transaction signature (a long code of letters and numbers).' : a.chain === 'ethereum' || a.chain === 'bsc' ? `That does not look like ${a.chain === 'bsc' ? 'a BNB Smart Chain' : 'an Ethereum'} transaction hash. It starts with 0x and has 64 more characters.` : 'That does not look like a Bitcoin transaction ID. It has 64 letters and numbers.');
  // One transaction can only ever be counted once, here or in any other record.
  const [claimed] = await run([['SET', K.tx(a.chain, tx), rec.ref, 'NX']]);
  if (claimed !== 'OK') return fail(409, 'duplicate', 'This transaction has already been submitted. Each transaction can be recorded once.');
  rec.tx = tx; rec.submittedAt = D.now; setStatus(rec, 'submitted', D.now, 'visitor', 'hash submitted');
  await putRec(run, rec); await event(run, rec.ref, D.now, 'submitted', tx);
  const token = String(b.token || '');
  if (rec.email && !rec.mailed) {
    rec.mailed = { submitted: true }; await putRec(run, rec);
    await m.send(rec.email, 'We received your transaction for verification', { heading: 'Submitted for verification', button: 'Check the status', url: statusPage(m.base, rec, token), lines: [
      `We are checking transaction ${tx} on the ${NETWORKS[a.chain]} blockchain.`, 'This is not yet a confirmation. You will get another email when the blockchain confirms it.', `Reference: ${rec.ref}.`] });
  }
  const done = await verifyRecord(cfg, run, rec, D, 'visitor');
  return respond(200, { ok: true, token, record: publicView(done) });
}
async function expireIfStale(run, rec, now) {
  if (rec.status === 'awaiting_payment' && now - rec.createdAt > SESSION_HOURS * 3600000) {
    setStatus(rec, 'expired', now, 'system', 'no transaction within 72 hours'); rec.detail = 'No transaction was submitted within 72 hours.';
    await putRec(run, rec); await event(run, rec.ref, now, 'status', 'awaiting_payment -> expired');
  }
  return rec;
}
// Once a day (Vercel Cron): re-check open records and close old payment pages.
async function cron(cfg, req, D) {
  const secret = (D.env || process.env).CRON_SECRET || '';
  if (!secret) return respond(503, { ok: false, error: 'not_configured' });
  const auth = String((req.headers || {}).authorization || '');
  if (!crypto.timingSafeEqual(Buffer.from(sha(auth)), Buffer.from(sha(`Bearer ${secret}`)))) return respond(401, { ok: false });
  const run = accounts.runFor(cfg.acfg, D);
  const refs = (await run([['ZREVRANGE', K.idx, 0, 499]]))[0];
  let checked = 0, expired = 0;
  for (let i = 0; i < refs.length; i += 100) {
    const recs = (await run([['MGET', ...refs.slice(i, i + 100).map(K.rec)]]))[0].map(parse).filter(Boolean);
    for (let rec of recs) {
      const was = rec.status; rec = await expireIfStale(run, rec, D.now); if (rec.status !== was) expired++;
      if (OPEN.has(rec.status) && checked < 40) { await verifyRecord(cfg, run, rec, D, 'daily check'); checked++; }
    }
  }
  return respond(200, { ok: true, checked, expired });
}

/* ---------------------------------------------------------------- the admin: actions named treasury_* in /api/admin */
const ADMIN_VIEW = (rec, events) => {
  const a = ASSET[rec.asset] || {};
  const { tokenHash, ...r } = rec;
  return { ...r, assetSymbol: a.symbol, network: a.network, expectedFmt: rec.expected != null ? fmt(rec.expected, a) : null, receivedFmt: rec.received != null ? fmt(rec.received, a) : null,
    label: STATUS[rec.status] || rec.status, txLink: rec.tx ? explorer(a.chain, rec.tx) : null, events: events || undefined };
};
async function allRecords(run, key, getKey) {
  const refs = (await run([['ZREVRANGE', key, 0, MAX_SCAN - 1]]))[0];
  const out = [];
  for (let i = 0; i < refs.length; i += 100) out.push(...(await run([['MGET', ...refs.slice(i, i + 100).map(getKey)]]))[0].map(parse).filter(Boolean));
  return out;
}
function filterRecs(recs, f) {
  const from = f.from ? Date.parse(f.from) : null, to = f.to ? Date.parse(f.to) + 86400000 : null, q = clean(f.q, 120).toLowerCase();
  return recs.filter((r) => (!f.kind || r.kind === f.kind) && (!f.status || (f.status === 'received' ? RECEIVED.has(r.status) : f.status === 'open' ? OPEN.has(r.status) : r.status === f.status))
    && (!f.asset || r.asset === f.asset) && (!f.chain || r.chain === f.chain) && (!from || r.createdAt >= from) && (!to || r.createdAt < to)
    && (!q || [r.ref, r.tx, r.name, r.email, r.sponsorRef].some((v) => v && String(v).toLowerCase().includes(q))));
}
function totals(recs) {
  const by = {}, net = {}, counts = {}; let usdDon = 0, usdSp = 0;
  for (const r of recs) {
    counts[r.status] = (counts[r.status] || 0) + 1;
    if (!RECEIVED.has(r.status)) continue;
    const a = ASSET[r.asset]; if (!a) continue;
    const t = by[a.id] || (by[a.id] = { asset: a.id, symbol: a.symbol, network: a.network, donations: 0n, sponsorships: 0n, count: 0, usd: 0 });
    t[r.kind === 'sponsorship' ? 'sponsorships' : 'donations'] += BigInt(r.received || 0); t.count++; t.usd += Number(r.usdValue || 0);
    const n = net[a.chain] || (net[a.chain] = { chain: a.chain, network: NETWORKS[a.chain], count: 0, usd: 0 }); n.count++; n.usd += Number(r.usdValue || 0);
    if (r.kind === 'sponsorship') usdSp += Number(r.usdValue || 0); else usdDon += Number(r.usdValue || 0);
  }
  return {
    byAsset: Object.values(by).map((t) => ({ ...t, donations: fmt(t.donations, ASSET[t.asset]), sponsorships: fmt(t.sponsorships, ASSET[t.asset]), usd: t.usd.toFixed(2) })),
    byNetwork: Object.values(net).map((n) => ({ ...n, usd: n.usd.toFixed(2) })), counts,
    usdDonations: usdDon.toFixed(2), usdSponsorships: usdSp.toFixed(2),
    received: recs.filter((r) => RECEIVED.has(r.status)).length, open: recs.filter((r) => OPEN.has(r.status)).length, awaiting: counts.awaiting_payment || 0,
  };
}
const csvCell = (v) => { let s = v == null ? '' : String(v); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
function csv(recs) {
  const cols = ['Reference', 'Created (UTC)', 'Kind', 'Status', 'Asset', 'Network', 'Receiving address', 'Expected', 'Received', 'USD estimate', 'USD rate', 'Rate time (UTC)', 'Transaction', 'Confirmations', 'Verified (UTC)', 'Name', 'Anonymous', 'Email', 'Sponsorship', 'Source', 'Message'];
  const rows = recs.map((r) => { const a = ASSET[r.asset] || {}; return [r.ref, iso(r.createdAt), r.kind, STATUS[r.status] || r.status, a.symbol, a.network, r.address,
    r.expected != null ? fmt(r.expected, a) : '', r.received != null ? fmt(r.received, a) : '', r.usdValue || '', r.usdRate || '', r.usdAt ? iso(r.usdAt) : '', r.tx || '', r.confirmations || '',
    r.verifiedAt ? iso(r.verifiedAt) : '', r.anonymous ? '' : r.name, r.anonymous ? 'yes' : 'no', r.email, r.sponsorRef || '', r.source, r.message]; });
  return [cols, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n');
}
async function balances(cfg, state, fetchImpl) {
  const net = { fetch: fetchImpl }, out = [];
  const safe = async (fn) => { try { return await fn(); } catch (_) { return null; } };
  const btc = state.address('bitcoin'), eth = state.address('ethereum'), sol = state.address('solana');
  const b = await safe(() => chains.getJson(fetchImpl, `${cfg.btcApi}/address/${btc}`));
  out.push({ chain: 'bitcoin', address: btc, items: b && b.chain_stats ? [
    { asset: 'btc', label: 'BTC received, all time', value: fmt(BigInt(b.chain_stats.funded_txo_sum), ASSET.btc) },
    { asset: 'btc', label: 'BTC balance now', value: fmt(BigInt(b.chain_stats.funded_txo_sum) - BigInt(b.chain_stats.spent_txo_sum), ASSET.btc) }] : null });
  const ethItems = await safe(async () => {
    const bal = await chains.rpc(net.fetch, cfg.ethRpc, 'eth_getBalance', [eth, 'latest']);
    const items = [{ asset: 'eth', label: 'ETH balance now', value: fmt(BigInt(bal), ASSET.eth) }];
    for (const id of ['usdt-eth', 'usdc-eth']) {
      const data = '0x70a08231' + '0'.repeat(24) + eth.slice(2).toLowerCase();
      const r = await chains.rpc(net.fetch, cfg.ethRpc, 'eth_call', [{ to: ASSET[id].token, data }, 'latest']);
      items.push({ asset: id, label: `${ASSET[id].symbol} (ERC-20) balance now`, value: fmt(BigInt(r && r !== '0x' ? r : 0), ASSET[id]) });
    }
    return items;
  });
  out.push({ chain: 'ethereum', address: eth, items: ethItems });
  const bsc = state.address('bsc');
  const bscItems = await safe(async () => {
    const bal = await chains.rpc(net.fetch, cfg.bscRpc, 'eth_getBalance', [bsc, 'latest']);
    const items = [{ asset: '', label: 'BNB balance now (for network fees only; not accepted as a gift)', value: fmt(BigInt(bal), { decimals: 18, show: 6 }) }];
    for (const id of ['usdt-bsc', 'usdc-bsc']) {
      const data = '0x70a08231' + '0'.repeat(24) + bsc.slice(2).toLowerCase();
      const r = await chains.rpc(net.fetch, cfg.bscRpc, 'eth_call', [{ to: ASSET[id].token, data }, 'latest']);
      items.push({ asset: id, label: `${ASSET[id].symbol} (BEP-20) balance now`, value: fmt(BigInt(r && r !== '0x' ? r : 0), ASSET[id]) });
    }
    return items;
  });
  out.push({ chain: 'bsc', address: bsc, items: bscItems });
  const solItems = await safe(async () => {
    const bal = await chains.rpc(net.fetch, cfg.solRpc, 'getBalance', [sol, { commitment: 'finalized' }]);
    const items = [{ asset: 'sol', label: 'SOL balance now', value: fmt(BigInt(bal.value), ASSET.sol) }];
    for (const id of ['usdc-sol', 'usdt-sol']) {
      const r = await chains.rpc(net.fetch, cfg.solRpc, 'getTokenAccountsByOwner', [sol, { mint: ASSET[id].token }, { encoding: 'jsonParsed', commitment: 'finalized' }]);
      const units = (r.value || []).reduce((s, x) => s + BigInt(x.account.data.parsed.info.tokenAmount.amount), 0n);
      items.push({ asset: id, label: `${ASSET[id].symbol} (SPL) balance now`, value: fmt(units, ASSET[id]) });
    }
    return items;
  });
  out.push({ chain: 'solana', address: sol, items: solItems });
  return out;
}
// Transfers into our addresses that nobody has submitted. Bitcoin and Solana can be listed from free public services; Ethereum cannot
// without an indexer (an Etherscan-style API key), so it is not listed rather than guessed.
async function unclaimed(cfg, run, state, fetchImpl) {
  const out = { bitcoin: null, solana: null, ethereum: 'Not available without an indexing service. Use the Etherscan link to compare by hand.', bsc: 'Not available without an indexing service. Use the BscScan link to compare by hand.' };
  const known = async (chain, hashes) => { if (!hashes.length) return []; const r = (await run([['MGET', ...hashes.map((h) => K.tx(chain, h))]]))[0]; return r; };
  try {
    const addr = state.address('bitcoin'), txs = await chains.getJson(fetchImpl, `${cfg.btcApi}/address/${addr}/txs`);
    const inc = (Array.isArray(txs) ? txs : []).map((t) => ({ tx: t.txid, units: t.vout.filter((o) => o.scriptpubkey_address === addr).reduce((s, o) => s + BigInt(o.value), 0n), confirmed: !!(t.status && t.status.confirmed), time: t.status && t.status.block_time }))
      .filter((t) => t.units > 0n);
    const seen = await known('bitcoin', inc.map((t) => t.tx));
    out.bitcoin = inc.filter((t, i) => !seen[i]).map((t) => ({ asset: 'btc', tx: t.tx, amount: fmt(t.units, ASSET.btc), confirmed: t.confirmed, time: t.time ? iso(t.time * 1000) : null, link: explorer('bitcoin', t.tx) }));
  } catch (_) { out.bitcoin = 'The Bitcoin service did not answer.'; }
  try {
    const sigs = await chains.rpc(fetchImpl, cfg.solRpc, 'getSignaturesForAddress', [state.address('solana'), { limit: 25, commitment: 'finalized' }]);
    const list = (sigs || []).filter((s) => !s.err);
    const seen = await known('solana', list.map((s) => s.signature));
    out.solana = list.filter((s, i) => !seen[i]).map((s) => ({ asset: 'sol', tx: s.signature, amount: null, confirmed: true, time: s.blockTime ? iso(s.blockTime * 1000) : null, link: explorer('solana', s.signature),
      note: 'Activity on the SOL address. Open it to see if it is an incoming transfer. Token (USDC, USDT) transfers go to separate token accounts and are not listed here.' }));
  } catch (_) { out.solana = 'The Solana service did not answer.'; }
  return out;
}
async function passwordOk(run, actor, password, now) {
  if (!actor || actor.via !== 'account' || !actor.id) return 'This needs an admin account (not the admin key), and your password.';
  const k = K.pwf(actor.id) + ':' + Math.floor(now / 900000);
  const [n] = await run([['GET', k]]);
  if (Number(n) >= 5) return 'Too many wrong passwords. Wait 15 minutes.';
  const u = parse((await run([['GET', accounts.K.user(actor.id)]]))[0]);
  if (!u || !(await accounts.checkPassword(String(password || ''), u.pw))) { await run([['INCR', k], ['EXPIRE', k, 1800]]); return 'Your password is not right.'; }
  return null;
}
const MOVE_TYPES = { to_exchange: 'Transfer from Trust Wallet to Quidax', conversion: 'Conversion on Quidax', withdrawal: 'Naira withdrawal from Quidax', from_exchange: 'Transfer from Quidax to Trust Wallet', other: 'Other treasury action' };

async function handleAdmin(run, actor, b, deps) {
  const env = deps.env || process.env, cfg = deps.cfg || treasuryConfig(env), now = deps.now, fetchImpl = deps.fetchImpl || fetch;
  const D = { ...deps, fetchImpl };
  const by = actor.username ? `@${actor.username}` : 'admin key';
  const state = await loadState(run, now);
  const a = b.action;
  const err = (status, code, message) => ({ error: [status, code, message] });
  if (a === 'treasury_summary') {
    const recs = await allRecords(run, K.idx, K.rec), sps = await allRecords(run, K.sidx, K.sp);
    const spCounts = {}; sps.forEach((s) => { spCounts[s.status] = (spCounts[s.status] || 0) + 1; });
    return { totals: totals(recs), sponsorships: { counts: spCounts, total: sps.length, committedUsd: sps.filter((s) => s.status !== 'closed' && s.amountUsd && s.type === 'pledge').reduce((x, s) => x + Number(s.amountUsd), 0).toFixed(2) },
      assets: publicAssets(state).map((x) => ({ ...x, offBy: state.off[x.id] || null, defaultAddress: WALLETS[x.chain] })),
      pendingAddress: state.pending, addressChanges: state.addr, statuses: STATUS, spStatuses: SP_STATUS, categories: CATEGORIES, moveTypes: MOVE_TYPES,
      providers: { bitcoin: cfg.defaults.btc ? 'mempool.space (free, public)' : 'Your BTC_API_URL', ethereum: cfg.defaults.eth ? 'PublicNode (free, public)' : 'Your ETH_RPC_URL', bsc: cfg.defaults.bsc ? 'PublicNode (free, public)' : 'Your BSC_RPC_URL', solana: cfg.defaults.sol ? 'Solana Foundation public RPC (free, rate-limited)' : 'Your SOL_RPC_URL', prices: cfg.prices ? 'CoinGecko (free)' : 'Off', btcConfirmations: cfg.btcConf, tolerance: cfg.tolerance / 100 + '%' },
      mail: accounts.mailReady(cfg.acfg), owners: cfg.acfg.owners.length, cron: !!env.CRON_SECRET, quidax: 'manual' };
  }
  if (a === 'treasury_list' || a === 'treasury_export') {
    const recs = filterRecs(await allRecords(run, K.idx, K.rec), b.filter || {});
    if (a === 'treasury_export') { await auditLog(run, now, by, 'export', `${recs.length} records`, JSON.stringify(b.filter || {}).slice(0, 200)); return { csv: csv(recs), count: recs.length }; }
    const off = Math.max(0, parseInt(b.offset, 10) || 0);
    return { items: recs.slice(off, off + PAGE).map((r) => ADMIN_VIEW(r)), next: off + PAGE < recs.length ? off + PAGE : null, total: recs.length, totals: totals(recs) };
  }
  if (a === 'treasury_record') {
    const rec = await getRec(run, String(b.ref || '')); if (!rec) return err(404, 'not_found', 'No such record.');
    const ev = (await run([['LRANGE', K.ev(rec.ref), 0, 49]]))[0].map(parse).filter(Boolean);
    return { item: ADMIN_VIEW(rec, ev) };
  }
  if (a === 'treasury_recheck') {
    let rec = await getRec(run, String(b.ref || '')); if (!rec) return err(404, 'not_found', 'No such record.');
    if (!OPEN.has(rec.status)) return err(400, 'final', 'Only records still waiting on the blockchain can be checked again.');
    rec = await verifyRecord(cfg, run, rec, D, by); await auditLog(run, now, by, 'recheck', rec.ref, rec.status);
    return { item: ADMIN_VIEW(rec) };
  }
  if (a === 'treasury_add_tx') {       // a transfer that arrived but was never submitted: recorded only if the chain confirms it
    const as = ASSET[String(b.asset || '')]; if (!as || !as.valid) return err(400, 'asset', 'Choose an asset and network.');
    const tx = chains.normTx(as.chain, b.tx); if (!tx) return err(400, 'tx', 'That transaction reference is not valid for this network.');
    const rec = { ref: newRef('SRC'), tokenHash: sha(newToken()), kind: b.kind === 'sponsorship' ? 'sponsorship' : 'donation', sponsorRef: null, status: 'awaiting_payment', createdAt: now, updatedAt: now,
      asset: as.id, chain: as.chain, address: state.address(as.chain), expected: null, anonymous: !clean(b.name, 80), name: clean(b.name, 80), email: '', message: cleanText(b.note, 600), source: 'admin', btcConf: cfg.btcConf, history: [] };
    if (b.sponsorRef) { const sp = await getSp(run, String(b.sponsorRef)); if (!sp) return err(400, 'sponsor', 'No sponsorship has that reference.'); rec.kind = 'sponsorship'; rec.sponsorRef = sp.ref; }
    const [claimed] = await run([['SET', K.tx(as.chain, tx), rec.ref, 'NX']]);
    if (claimed !== 'OK') return err(409, 'duplicate', 'This transaction is already recorded.');
    rec.tx = tx; rec.submittedAt = now; setStatus(rec, 'submitted', now, by, 'added by an administrator');
    await run([['SET', K.rec(rec.ref), JSON.stringify(rec)], ['ZADD', K.idx, now, rec.ref]]);
    await auditLog(run, now, by, 'add_tx', rec.ref, `${as.id} ${tx}`);
    return { item: ADMIN_VIEW(await verifyRecord(cfg, run, rec, D, by)) };
  }
  if (a === 'treasury_note') {
    const rec = await getRec(run, String(b.ref || '')); if (!rec) return err(404, 'not_found', 'No such record.');
    rec.adminNote = cleanText(b.note, 1000); rec.updatedAt = now; await putRec(run, rec);
    await auditLog(run, now, by, 'note', rec.ref, rec.adminNote.slice(0, 120)); return { item: ADMIN_VIEW(rec) };
  }
  if (a === 'treasury_close') {      // an open payment page or a record that will not resolve: closed by hand, with a reason
    const rec = await getRec(run, String(b.ref || '')); if (!rec) return err(404, 'not_found', 'No such record.');
    const to = b.to === 'failed' ? 'failed' : 'expired', why = clean(b.reason, 200);
    if (!['awaiting_payment', 'submitted', 'pending'].includes(rec.status)) return err(400, 'final', 'Only unpaid or not-yet-found records can be closed by hand.');
    if (!why) return err(400, 'reason', 'Give a reason.');
    setStatus(rec, to, now, by, why); rec.detail = why; await putRec(run, rec);
    await event(run, rec.ref, now, 'status', `closed by ${by}: ${why}`); await auditLog(run, now, by, 'close', rec.ref, `${to}: ${why}`);
    return { item: ADMIN_VIEW(rec) };
  }
  if (a === 'treasury_refund') {     // the refund itself is sent by a person from the wallet; this records it
    const rec = await getRec(run, String(b.ref || '')); if (!rec) return err(404, 'not_found', 'No such record.');
    if (!RECEIVED.has(rec.status)) return err(400, 'not_received', 'Only confirmed contributions can be marked refunded.');
    const bad = await passwordOk(run, actor, b.password, now); if (bad) return err(403, 'password', bad);
    const as = ASSET[rec.asset], rtx = chains.normTx(as.chain, b.refundTx);
    if (!rtx) return err(400, 'tx', 'Enter the transaction reference of the refund you sent.');
    let seen = null;
    try { const r = await chains.verify({ fetch: fetchImpl, btcApi: cfg.btcApi, ethRpc: cfg.ethRpc, bscRpc: cfg.bscRpc, solRpc: cfg.solRpc, btcConf: 1 }, as.chain, rtx, as, rec.address); seen = r.found ? (r.success ? 'found on chain' : 'failed on chain') : 'not found yet'; } catch (_) { seen = 'could not be checked'; }
    rec.refund = { tx: rtx, at: now, by, note: cleanText(b.note, 600), chainCheck: seen };
    setStatus(rec, 'refunded', now, by, `refund ${rtx} (${seen})`); await putRec(run, rec);
    await event(run, rec.ref, now, 'refund', `${rtx}: ${seen}`); await auditLog(run, now, by, 'refund', rec.ref, `${rtx} (${seen})`);
    return { item: ADMIN_VIEW(rec) };
  }
  if (a === 'treasury_wallet') {
    const as = ASSET[String(b.asset || '')]; if (!as) return err(400, 'asset', 'No such asset.');
    if (b.on === true) await run([['HDEL', K.off, as.id]]); else await run([['HSET', K.off, as.id, JSON.stringify({ by, at: now })]]);
    await auditLog(run, now, by, b.on === true ? 'asset_on' : 'asset_off', as.id, as.network);
    return { ok: true };
  }
  if (a === 'treasury_address') {     // a new receiving address: admin account + password + typed twice + 24 hours, owners emailed
    const chain = String(b.chain || ''); if (!WALLETS[chain]) return err(400, 'chain', 'No such network.');
    const addr = String(b.address || '').trim();
    if (!chains.validAddress(chain, addr)) return err(400, 'address', `That is not a valid ${NETWORKS[chain]} address.`);
    if (addr !== String(b.confirm || '').trim()) return err(400, 'confirm', 'The two addresses are not the same.');
    if (addr === state.address(chain)) return err(400, 'same', 'That is already the receiving address.');
    const bad = await passwordOk(run, actor, b.password, now); if (bad) return err(403, 'password', bad);
    const p = { address: addr, at: now, effectiveAt: now + 24 * 3600000, by };
    await run([['HSET', K.addrPending, chain, JSON.stringify(p)]]);
    await auditLog(run, now, by, 'address_change_requested', chain, `${state.address(chain)} -> ${addr}, live ${iso(p.effectiveAt)}`);
    await mailer(cfg, fetchImpl, run, now).owners(`Receiving address change requested: ${NETWORKS[chain]}`, [`${by} asked to change the ${NETWORKS[chain]} receiving address to ${addr}.`, `It takes effect at ${iso(p.effectiveAt).slice(0, 16).replace('T', ' ')} UTC unless an administrator cancels it in the treasury.`, 'If you did not expect this, cancel it now and change your password.']);
    return { pending: p };
  }
  if (a === 'treasury_address_cancel') {
    const chain = String(b.chain || ''); if (!state.pending[chain]) return err(400, 'none', 'There is no change waiting for that network.');
    await run([['HDEL', K.addrPending, chain]]); await auditLog(run, now, by, 'address_change_cancelled', chain, state.pending[chain].address);
    return { ok: true };
  }
  if (a === 'treasury_sponsorships') {
    const sps = await allRecords(run, K.sidx, K.sp), q = clean(b.q, 120).toLowerCase();
    const list = sps.filter((s) => (!b.status || s.status === b.status) && (!q || [s.ref, s.name, s.organisation, s.email].some((v) => v && v.toLowerCase().includes(q))));
    const off = Math.max(0, parseInt(b.offset, 10) || 0);
    return { items: list.slice(off, off + PAGE).map(({ tokenHash, ...s }) => ({ ...s, label: SP_STATUS[s.status], categoryLabel: CATEGORIES[s.category] })), next: off + PAGE < list.length ? off + PAGE : null, total: list.length };
  }
  if (a === 'treasury_sponsor_update') {
    const sp = await getSp(run, String(b.ref || '')); if (!sp) return err(404, 'not_found', 'No such sponsorship.');
    const to = String(b.status || '');
    if (!['pledged', 'closed', 'enquiry'].includes(to)) return err(400, 'status', 'Choose a status.');
    if (to === 'pledged') { const n = Number(b.amountUsd || sp.amountUsd); if (!(n >= 1)) return err(400, 'amount', 'A commitment needs an amount in US dollars.'); sp.amountUsd = n.toFixed(2); }
    const was = sp.status; sp.status = to; sp.type = to === 'pledged' ? 'pledge' : sp.type; sp.adminNote = cleanText(b.note, 1000) || sp.adminNote || ''; sp.updatedAt = now;
    if (to === 'pledged' && Number(sp.paidUsd) > 0) sp.status = Number(sp.paidUsd) + 0.005 >= Number(sp.amountUsd) ? 'paid' : 'partially_paid';
    await putSp(run, sp); await auditLog(run, now, by, 'sponsorship_' + to, sp.ref, `${was} -> ${sp.status}${sp.amountUsd ? ', US$' + sp.amountUsd : ''}`);
    if (to === 'pledged' && was !== 'pledged') await mailer(cfg, fetchImpl, run, now).send(sp.email, 'Your sponsorship commitment is recorded', { heading: 'Your commitment is recorded', lines: [`Thank you. We have recorded your commitment of US$${sp.amountUsd} for ${CATEGORIES[sp.category]}.`, 'A commitment is not a payment. Nothing is counted as received until a payment is confirmed on the blockchain.', `Your reference is ${sp.ref}.`] });
    return { ok: true, status: sp.status };
  }
  if (a === 'treasury_reconcile') {
    const recs = await allRecords(run, K.idx, K.rec), t = totals(recs.filter((r) => r.status !== 'refunded'));
    return { onChain: await balances(cfg, state, fetchImpl), recorded: t.byAsset, unclaimed: await unclaimed(cfg, run, state, fetchImpl), refunded: recs.filter((r) => r.status === 'refunded').length,
      note: 'Balances fall when funds are moved out of the wallet (for example to Quidax), so compare them with the treasury movements below. Bitcoin also shows everything ever received.' };
  }
  if (a === 'treasury_move') {        // Quidax and other exchange work, done by a person on Quidax itself and recorded here
    const type = String(b.type || ''); if (!MOVE_TYPES[type]) return err(400, 'type', 'Choose what was done.');
    const as = ASSET[String(b.asset || '')];
    const amount = clean(b.amount, 40); if (!/^\d{1,15}(\.\d{1,18})?$/.test(amount)) return err(400, 'amount', 'Enter the amount as a number.');
    const bad = await passwordOk(run, actor, b.password, now); if (bad) return err(403, 'password', bad);
    let tx = '', chainCheck = '';
    if (b.tx) {
      if (!as) return err(400, 'asset', 'Choose the asset to check the transaction.');
      tx = chains.normTx(as.chain, b.tx); if (!tx) return err(400, 'tx', 'That transaction reference is not valid for this network.');
      try { const r = await chains.verify({ fetch: fetchImpl, btcApi: cfg.btcApi, ethRpc: cfg.ethRpc, bscRpc: cfg.bscRpc, solRpc: cfg.solRpc, btcConf: 1 }, as.chain, tx, as, state.address(as.chain)); chainCheck = r.found ? (r.success ? 'found on chain' : 'failed on chain') : 'not found yet'; } catch (_) { chainCheck = 'could not be checked'; }
    }
    const mv = { id: crypto.randomBytes(6).toString('hex'), at: now, by, type, asset: as ? as.id : '', amount, tx, chainCheck, exchangeRef: clean(b.exchangeRef, 80), ngn: clean(b.ngn, 30), rate: clean(b.rate, 30), note: cleanText(b.note, 600), status: 'recorded by hand' };
    await run([['LPUSH', K.moves, JSON.stringify(mv)]]);
    await auditLog(run, now, by, 'treasury_move', mv.id, `${MOVE_TYPES[type]}: ${amount} ${as ? as.symbol : ''}${tx ? ' tx ' + tx : ''}${mv.exchangeRef ? ' ref ' + mv.exchangeRef : ''}`);
    return { item: mv };
  }
  if (a === 'treasury_moves') {
    const off = Math.max(0, parseInt(b.offset, 10) || 0);
    const [rows, total] = await run([['LRANGE', K.moves, off, off + PAGE - 1], ['LLEN', K.moves]]);
    return { items: rows.map(parse).filter(Boolean), next: off + rows.length < total ? off + rows.length : null };
  }
  if (a === 'treasury_audit') return readAudit(run, Math.max(0, parseInt(b.offset, 10) || 0));
  return err(400, 'bad_request', 'That request could not be read.');
}

module.exports = { handleContribute, handleAdmin, treasuryConfig, verifyRecord, ASSETS, ASSET, WALLETS, STATUS, SP_STATUS, CATEGORIES, NOT_SUPPORTED, K, csv, totals, publicView, roundUnits };
