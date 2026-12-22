'use strict';
// Address and transaction checks for the three chains Soul and Reason receives on: Bitcoin, Ethereum and Solana.
// No dependencies. Everything here only READS public blockchain data; nothing signs, sends or holds funds.

/* ---------------------------------------------------------------- Keccak-256 (Ethereum's hash, for EIP-55 address checksums) */
const RC = [0x0000000000000001n, 0x0000000000008082n, 0x800000000000808An, 0x8000000080008000n, 0x000000000000808Bn, 0x0000000080000001n,
  0x8000000080008081n, 0x8000000000008009n, 0x000000000000008An, 0x0000000000000088n, 0x0000000080008009n, 0x000000008000000An,
  0x000000008000808Bn, 0x800000000000008Bn, 0x8000000000008089n, 0x8000000000008003n, 0x8000000000008002n, 0x8000000000000080n,
  0x000000000000800An, 0x800000008000000An, 0x8000000080008081n, 0x8000000000008080n, 0x0000000080000001n, 0x8000000080008008n];
const ROT = [[0, 36, 3, 41, 18], [1, 44, 10, 45, 2], [62, 6, 43, 15, 61], [28, 55, 25, 21, 56], [27, 20, 39, 8, 14]]; // ROT[x][y]
const M64 = (1n << 64n) - 1n;
const rotl = (v, n) => (n === 0 ? v : ((v << BigInt(n)) | (v >> BigInt(64 - n))) & M64);
function keccakF(A) {
  for (let round = 0; round < 24; round++) {
    const C = [0, 1, 2, 3, 4].map((x) => A[x] ^ A[x + 5] ^ A[x + 10] ^ A[x + 15] ^ A[x + 20]);
    for (let x = 0; x < 5; x++) { const D = C[(x + 4) % 5] ^ rotl(C[(x + 1) % 5], 1); for (let y = 0; y < 5; y++) A[x + 5 * y] ^= D; }
    const B = new Array(25).fill(0n);
    for (let x = 0; x < 5; x++) for (let y = 0; y < 5; y++) B[y + 5 * ((2 * x + 3 * y) % 5)] = rotl(A[x + 5 * y], ROT[x][y]);
    for (let x = 0; x < 5; x++) for (let y = 0; y < 5; y++) A[x + 5 * y] = B[x + 5 * y] ^ ((~B[((x + 1) % 5) + 5 * y] & M64) & B[((x + 2) % 5) + 5 * y]);
    A[0] ^= RC[round];
  }
}
function keccak256(input) {
  const msg = Buffer.isBuffer(input) ? input : Buffer.from(String(input), 'utf8');
  const rate = 136, padLen = rate - (msg.length % rate);
  const p = Buffer.concat([msg, Buffer.alloc(padLen)]);
  p[msg.length] ^= 0x01; p[p.length - 1] ^= 0x80;
  const A = new Array(25).fill(0n);
  for (let off = 0; off < p.length; off += rate) {
    for (let i = 0; i < rate / 8; i++) A[i] ^= p.readBigUInt64LE(off + i * 8);
    keccakF(A);
  }
  const out = Buffer.alloc(32);
  for (let i = 0; i < 4; i++) out.writeBigUInt64LE(A[i], i * 8);
  return out.toString('hex');
}

/* ---------------------------------------------------------------- Ethereum addresses (EIP-55) */
function ethChecksum(addr) {
  const lower = String(addr).toLowerCase().replace(/^0x/, ''), h = keccak256(lower);
  return '0x' + [...lower].map((c, i) => (parseInt(h[i], 16) >= 8 ? c.toUpperCase() : c)).join('');
}
// Mixed-case addresses must carry a correct checksum; all-lower or all-upper is accepted (no checksum to check) and normalised.
function validEth(addr) {
  const a = String(addr || '').trim();
  if (!/^0x[0-9a-fA-F]{40}$/.test(a)) return false;
  const body = a.slice(2);
  if (body === body.toLowerCase() || body === body.toUpperCase()) return true;
  return ethChecksum(a) === a;
}

/* ---------------------------------------------------------------- Bitcoin addresses (bech32 / bech32m, mainnet bc1...) */
const B32 = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l';
function polymod(values) {
  const G = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3]; let chk = 1;
  for (const v of values) { const b = chk >>> 25; chk = ((chk & 0x1ffffff) << 5) ^ v; for (let i = 0; i < 5; i++) if ((b >>> i) & 1) chk ^= G[i]; }
  return chk >>> 0;
}
const hrpExpand = (h) => [...[...h].map((c) => c.charCodeAt(0) >> 5), 0, ...[...h].map((c) => c.charCodeAt(0) & 31)];
function convertBits(data, from, to, pad) {
  let acc = 0, bits = 0; const out = [], maxv = (1 << to) - 1;
  for (const v of data) { if (v < 0 || v >> from) return null; acc = (acc << from) | v; bits += from; while (bits >= to) { bits -= to; out.push((acc >> bits) & maxv); } }
  if (pad) { if (bits) out.push((acc << (to - bits)) & maxv); } else if (bits >= from || ((acc << (to - bits)) & maxv)) return null;
  return out;
}
function validBtc(addr) {
  const a = String(addr || '').trim();
  if (a !== a.toLowerCase() && a !== a.toUpperCase()) return false;
  const s = a.toLowerCase(), pos = s.lastIndexOf('1');
  if (!s.startsWith('bc1') || pos !== 2 || s.length < 14 || s.length > 74) return false;
  const data = [...s.slice(pos + 1)].map((c) => B32.indexOf(c));
  if (data.some((d) => d < 0)) return false;
  const pm = polymod([...hrpExpand('bc'), ...data]), ver = data[0];
  if (!((ver === 0 && pm === 1) || (ver > 0 && pm === 0x2bc830a3))) return false;   // bech32 for v0, bech32m for v1+
  const prog = convertBits(data.slice(1, -6), 5, 8, false);
  if (!prog || prog.length < 2 || prog.length > 40 || ver > 16) return false;
  if (ver === 0 && prog.length !== 20 && prog.length !== 32) return false;
  return true;
}

/* ---------------------------------------------------------------- Solana (base58, 32-byte keys, 64-byte signatures) */
const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
function b58decode(str) {
  const s = String(str || '');
  if (!s || [...s].some((c) => B58.indexOf(c) < 0)) return null;
  let n = 0n; for (const c of s) n = n * 58n + BigInt(B58.indexOf(c));
  const bytes = []; while (n > 0n) { bytes.unshift(Number(n & 255n)); n >>= 8n; }
  for (const c of s) { if (c === '1') bytes.unshift(0); else break; }
  return Buffer.from(bytes);
}
const validSol = (addr) => { const b = b58decode(String(addr || '').trim()); return !!b && b.length === 32; };

/* ---------------------------------------------------------------- transaction references */
const TX = {
  bitcoin: (h) => /^[0-9a-fA-F]{64}$/.test(h),
  ethereum: (h) => /^0x[0-9a-fA-F]{64}$/.test(h),
  bsc: (h) => /^0x[0-9a-fA-F]{64}$/.test(h),
  solana: (h) => { const b = b58decode(h); return !!b && b.length === 64; },
};
function normTx(chain, raw) {
  let h = String(raw || '').trim();
  if ((chain === 'ethereum' || chain === 'bsc') && /^[0-9a-fA-F]{64}$/.test(h)) h = '0x' + h;
  if (chain !== 'solana') h = h.toLowerCase();
  return TX[chain] && TX[chain](h) ? h : null;
}
const validAddress = (chain, a) => (chain === 'bitcoin' ? validBtc(a) : chain === 'ethereum' || chain === 'bsc' ? validEth(a) : chain === 'solana' ? validSol(a) : false);

/* ---------------------------------------------------------------- amounts: integers of the smallest unit, never floats */
function toUnits(amount, decimals) {
  const s = String(amount == null ? '' : amount).trim();
  if (!/^\d{1,15}(\.\d{1,18})?$/.test(s)) return null;
  const [w, f = ''] = s.split('.');
  if (f.length > decimals) return null;
  return BigInt(w) * 10n ** BigInt(decimals) + BigInt((f + '0'.repeat(decimals)).slice(0, decimals) || '0');
}
function fromUnits(units, decimals) {
  const u = BigInt(units), neg = u < 0n, v = neg ? -u : u, base = 10n ** BigInt(decimals);
  const w = v / base, f = (v % base).toString().padStart(decimals, '0').replace(/0+$/, '');
  return (neg ? '-' : '') + w.toString() + (f ? '.' + f : '');
}

/* ---------------------------------------------------------------- reading the chains */
const TRANSFER = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef'; // keccak256("Transfer(address,address,uint256)")

async function getJson(fetchImpl, url, init, ms = 12000) {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetchImpl(url, { ...(init || {}), signal: ctl.signal });
    if (r.status === 404) return { notFound: true };
    if (!r.ok) throw new Error('http_' + r.status);
    const text = await r.text();
    try { return JSON.parse(text); } catch (_) { return { text }; }
  } finally { clearTimeout(t); }
}
async function rpc(fetchImpl, url, method, params) {
  const j = await getJson(fetchImpl, url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) });
  if (j && j.error) throw new Error('rpc_' + (j.error.code || 'error'));
  return j ? j.result : null;
}

// Every verifier answers the same shape:
//   { found, success, to: <did it pay our address>, units: <BigInt received by our address in this asset>, confirmations, final, detail }
// "final" means enough confirmations (Bitcoin, Ethereum) or the "finalized" commitment (Solana).
async function verifyBitcoin(net, tx, asset, address) {
  const base = net.btcApi.replace(/\/+$/, '');
  const t = await getJson(net.fetch, `${base}/tx/${tx}`);
  if (!t || t.notFound) return { found: false };
  if (!Array.isArray(t.vout)) throw new Error('bad_response');
  let units = 0n; for (const o of t.vout) if (o.scriptpubkey_address === address) units += BigInt(o.value);
  let confirmations = 0;
  if (t.status && t.status.confirmed) {
    const tip = await getJson(net.fetch, `${base}/blocks/tip/height`);
    const height = Number(tip && (tip.text || tip)); confirmations = height && t.status.block_height ? height - t.status.block_height + 1 : 1;
  }
  return { found: true, success: true, to: units > 0n, units, confirmations, final: confirmations >= net.btcConf, time: (t.status && t.status.block_time) || null, detail: t.status && t.status.confirmed ? `block ${t.status.block_height}` : 'in the mempool' };
}
async function verifyEthereum(net, tx, asset, address) {
  const [t, rc] = await Promise.all([rpc(net.fetch, net.ethRpc, 'eth_getTransactionByHash', [tx]), rpc(net.fetch, net.ethRpc, 'eth_getTransactionReceipt', [tx])]);
  if (!t) return { found: false };
  const me = address.toLowerCase();
  if (!rc || !rc.blockNumber) return { found: true, success: true, to: asset.token ? false : String(t.to || '').toLowerCase() === me, units: 0n, confirmations: 0, final: false, pending: true, detail: 'waiting to be included in a block' };
  const success = rc.status === '0x1';
  let units = 0n;
  if (!asset.token) { if (String(t.to || '').toLowerCase() === me) units = BigInt(t.value); }
  else {
    const topicTo = '0x' + '0'.repeat(24) + me.slice(2);
    for (const l of rc.logs || []) {
      if (String(l.address).toLowerCase() === asset.token.toLowerCase() && l.topics && l.topics[0] === TRANSFER && String(l.topics[2]).toLowerCase() === topicTo && !l.removed) units += BigInt(l.data);
    }
  }
  // "finalized" is the network's own guarantee against reorganisation (about 13 minutes after inclusion), better than counting blocks.
  const [head, fin, blk] = await Promise.all([rpc(net.fetch, net.ethRpc, 'eth_blockNumber', []), rpc(net.fetch, net.ethRpc, 'eth_getBlockByNumber', ['finalized', false]), rpc(net.fetch, net.ethRpc, 'eth_getBlockByNumber', [rc.blockNumber, false])]);
  const n = BigInt(rc.blockNumber), confirmations = Number(BigInt(head) - n + 1n), finalized = !!fin && BigInt(fin.number) >= n;
  const canonical = !!blk && blk.hash === rc.blockHash;
  return { found: true, success, to: units > 0n, units: success ? units : 0n, confirmations, final: success && finalized && canonical, time: blk ? Number(BigInt(blk.timestamp)) : null,
    detail: `block ${Number(n)}${finalized ? ', finalized' : ', not yet finalized'}` };
}
async function verifySolana(net, sig, asset, address) {
  // Ask for the newest transaction format the endpoint knows (version 1 exists on mainnet), falling back for older endpoints.
  let ver = net.solVersion != null ? net.solVersion : 1;
  const get = async (c) => {
    try { return await rpc(net.fetch, net.solRpc, 'getTransaction', [sig, { encoding: 'jsonParsed', maxSupportedTransactionVersion: ver, commitment: c }]); }
    catch (e) { if (ver > 0 && /rpc_-32602/.test(e.message)) { ver = 0; return get(c); } throw e; }
  };
  let t = await get('finalized'), final = !!t;
  if (!t) t = await get('confirmed');
  if (!t) return { found: false };
  const meta = t.meta || {}, success = meta.err == null;
  let units = 0n;
  if (!asset.token) {
    const keys = ((t.transaction && t.transaction.message && t.transaction.message.accountKeys) || []).map((k) => (typeof k === 'string' ? k : k.pubkey));
    const i = keys.indexOf(address);
    if (i >= 0 && meta.preBalances && meta.postBalances) units = BigInt(meta.postBalances[i]) - BigInt(meta.preBalances[i]);
  } else {
    const sum = (list) => (list || []).filter((b) => b.owner === address && b.mint === asset.token).reduce((s, b) => s + BigInt(b.uiTokenAmount.amount), 0n);
    units = sum(meta.postTokenBalances) - sum(meta.preTokenBalances);
  }
  if (units < 0n) units = 0n;
  return { found: true, success, to: units > 0n, units: success ? units : 0n, confirmations: final ? 32 : 1, final: success && final, time: t.blockTime || null, detail: final ? `slot ${t.slot}, finalized` : `slot ${t.slot}, confirmed but not yet finalized` };
}
function verify(net, chain, tx, asset, address) {
  if (chain === 'bitcoin') return verifyBitcoin(net, tx, asset, address);
  if (chain === 'ethereum') return verifyEthereum(net, tx, asset, address);
  // BNB Smart Chain works like Ethereum (same transactions, receipts, Transfer logs and a "finalized" block tag), on its own endpoint.
  if (chain === 'bsc') { if (!net.bscRpc) throw new Error('no_bsc_rpc'); return verifyEthereum({ ...net, ethRpc: net.bscRpc }, tx, asset, address); }
  if (chain === 'solana') return verifySolana(net, tx, asset, address);
  throw new Error('unknown_chain');
}

module.exports = { keccak256, ethChecksum, validEth, validBtc, validSol, validAddress, b58decode, normTx, toUnits, fromUnits, verify, rpc, getJson, TRANSFER };
