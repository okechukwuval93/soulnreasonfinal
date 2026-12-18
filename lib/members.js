'use strict';
/*
 * My Space and The Word progress for signed-in members: the data model, merging and limits.
 * Sign-in, sessions and everything else about accounts live in accounts.js, which stores this data per account.
 * Also: the COUNSELLORS list parser (the owner's environment-variable list of the care team).
 */
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@.]{2,}$/;

// COUNSELLORS="Promise Madu:promise@example.com, Ada Obi:ada@example.com". Only the owner can change this list (it is an environment variable).
function parseCounsellors(raw) {
  const out = [];
  for (const part of String(raw || '').split(',')) {
    const i = part.indexOf(':'); if (i < 1) continue;
    const name = part.slice(0, i).trim(), email = part.slice(i + 1).trim().toLowerCase();
    if (/^[A-Za-z][A-Za-z .'-]{0,39}$/.test(name) && EMAIL_RE.test(email) && email.length <= 254 && !out.some((c) => c.email === email || c.name.toLowerCase() === name.toLowerCase())) out.push({ name, email });
  }
  return out;
}

/* ---------------------------------------------------------------- progress model
 * Each namespace is a map  key -> { v: value, at: ms, d?: 1 }.  Last write wins per key; d marks a deletion.
 *   viewed  carousel id            -> { s, max, t }           (My Space: where you stopped in each carousel)
 *   saved   "id:slide"             -> { c, s, t }             (My Space: saved slides)
 *   notes   note id                -> { id, title, txt, t, u } (My Space: reflections)
 *   journal day number             -> string                  (The Word: the line written for a day)
 *   sealed  day number             -> 1                       (The Word: days read in stillness)
 *   last    "last"                 -> { n, s, t, at }         (The Word: where you stopped)
 */
const CAPS = { viewed: 100, saved: 500, notes: 1000, journal: 1100, sealed: 1100, last: 1 };
const NS = Object.keys(CAPS);
const slug = /^[a-z0-9-]{1,60}$/;
const int = (x, lo, hi) => { const n = Math.floor(+x); return Number.isFinite(n) && n >= lo && n <= hi ? n : null; };
const str = (x, max) => (typeof x === 'string' ? x.slice(0, max) : '');

function cleanValue(ns, key, v) {
  if (ns === 'viewed') {
    const s = int(v && v.s, 1, 200); if (!slug.test(key) || s == null) return null;
    return { s, max: int(v.max, 1, 200) || s, t: Math.max(0, Math.floor(+v.t) || 0) };
  }
  if (ns === 'saved') {
    const s = int(v && v.s, 1, 200); const c = v && v.c; if (!slug.test(c || '') || s == null || key !== `${c}:${s}`) return null;
    return { c, s, t: Math.max(0, Math.floor(+v.t) || 0) };
  }
  if (ns === 'notes') {
    if (!v || typeof v.txt !== 'string' || typeof v.id !== 'string' || v.id !== key || key.length > 40 || !/^[a-z0-9]+$/i.test(key)) return null;
    return { id: key, title: str(v.title, 120), txt: v.txt.slice(0, 20000), t: Math.max(0, Math.floor(+v.t) || 0), u: Math.max(0, Math.floor(+v.u) || 0) };
  }
  if (ns === 'journal') {
    const n = int(key, 1, 1096); if (n == null || String(n) !== key || typeof v !== 'string') return null;
    return v.slice(0, 4000);
  }
  if (ns === 'sealed') {
    const n = int(key, 1, 1096); if (n == null || String(n) !== key) return null;
    return 1;
  }
  if (ns === 'last') {
    const n = int(v && v.n, 1, 1096); if (key !== 'last' || n == null || !/^[a-z]+(-\d{4})?$/.test((v && v.s) || '')) return null;
    return { n, s: v.s, t: str(v.t, 90), at: Math.max(0, Math.floor(+v.at) || 0) };
  }
  return null;
}

const emptyData = () => Object.fromEntries(NS.map((n) => [n, {}]));

function mergeChanges(data, changes, now) {
  const out = emptyData();
  for (const ns of NS) out[ns] = { ...((data && data[ns]) || {}) };
  if (!changes || typeof changes !== 'object') return out;
  const future = now + 5 * 60 * 1000;
  for (const ns of NS) {
    const set = changes[ns]; if (!set || typeof set !== 'object') continue;
    for (const key of Object.keys(set).slice(0, CAPS[ns] + 50)) {
      const c = set[key]; if (!c || typeof c !== 'object') continue;
      let at = Math.floor(+c.at); if (!Number.isFinite(at) || at < 0) continue; if (at > future) at = now;
      const cur = out[ns][key];
      if (cur && cur.at > at) continue;                                   // a newer write is already stored
      if (c.d) { if (['journal', 'sealed', 'viewed', 'saved', 'notes', 'last'].includes(ns)) out[ns][key] = { d: 1, at }; continue; }
      const v = cleanValue(ns, key, c.v); if (v == null) continue;
      out[ns][key] = { v, at };
    }
  }
  // keep each namespace inside its cap: drop the oldest live entries, and old deletion markers first
  for (const ns of NS) {
    const keys = Object.keys(out[ns]);
    if (keys.length > CAPS[ns] * 2) {
      keys.sort((a, b) => (out[ns][a].d ? 0 : 1) - (out[ns][b].d ? 0 : 1) || out[ns][a].at - out[ns][b].at);
      keys.slice(0, keys.length - CAPS[ns] * 2).forEach((k) => delete out[ns][k]);
    }
  }
  return out;
}

// What the browser receives: only live values.
function viewOf(data) {
  const out = {};
  for (const ns of NS) { out[ns] = {}; for (const [k, e] of Object.entries((data && data[ns]) || {})) if (!e.d) out[ns][k] = e.v; }
  return out;
}

module.exports = { parseCounsellors, mergeChanges, viewOf, cleanValue, emptyData, NS, CAPS };
