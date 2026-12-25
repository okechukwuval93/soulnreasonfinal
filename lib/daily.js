'use strict';
// The 1,096 daily readings of The Word, searched beside the books as support. The owner chose (2026-12-25) that the
// Clarity Desk shows any reading in full, including days The Word pages have not opened yet.
const crypto = require('crypto');
const fs = require('fs'), path = require('path');
const text = require('./book-text');
const meaning = require('./meaning');
const DATA = require('./the-word.json');
let VECTORS = {};
try { VECTORS = require('./word-vectors.json'); } catch (_) {}   // without them, search by words still works

const MONTHS = ['', 'january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const DAYS = [];
DATA.volumes.forEach((v) => v.days.forEach((r) => DAYS.push({ r, page: `the-word-${MONTHS[v.month]}${(v.year || 2027) === 2027 ? '' : '-' + v.year}.html` })));

const all = (x) => [].concat(x || []).join(' ');
// What is matched by words, and what the meaning numbers are made from.
const searchText = (r) => [r.title, r.ref, r.verse, all(r.context), all(r.reflection), all(r.connection), all(r.practice), r.examination, r.meditation, r.declaration, r.prayer].join(' ');
const meaningText = (r) => `${r.title}. ${r.verse} ${all(r.reflection)}`;
const stamp = () => crypto.createHash('sha256').update(DAYS.map((d) => meaningText(d.r)).join('\n')).digest('hex').slice(0, 16);

let words = null, focus = null, vecs;
function reading({ r, page }) {
  const sections = [['Biblical context', r.context], ['Reflection', r.reflection], ['Human connection', r.connection], ['Practical response', r.practice],
    ['Soul examination', r.examination], ['Closing meditation', r.meditation], ['Daily declaration', r.declaration], ['Prayer', r.prayer]]
    .map(([name, v]) => [name, [].concat(v || []).filter(Boolean)]).filter((s) => s[1].length);
  return { day: r.day, date: r.date, title: r.title, ref: r.ref, verse: r.verse, page: `${page}#day-${r.day}`, sections };
}

// Readings are long, so a stray shared word is not enough: two of the question's ideas (or its only one) must be in the
// title, verse or reflection. A scripture reference in the question finds the readings on that verse, ranges included.
const REF = /((?:[1-3]\s*)?[A-Za-z]+)\s+(\d+):(\d+)(?:\s*[-–]\s*(\d+)(?!:))?/g;
const FILLER = /\b(someone|somebody|something|anyone|make|made|get|got|way|thing|things|feel|am|does|really|want|need)\b/gi;
const refs = (s) => [...String(s).matchAll(REF)].map((m) => ({ book: m[1].toLowerCase().replace(/\s/g, '').replace(/^psalms$/, 'psalm'), ch: +m[2], from: +m[3], to: +(m[4] || m[3]) }));
const covers = (list, a) => list.some((r) => r.book === a.book && r.ch === a.ch && a.from >= r.from && a.from <= r.to);
function byWords(q, limit) {
  const asked = refs(q)[0];
  if (asked) {
    const main = DAYS.filter((d) => covers(refs(d.r.ref), asked)), also = DAYS.filter((d) => !main.includes(d) && covers(refs(all(d.r.supporting)), asked));
    const found = main.concat(also).slice(0, limit);
    if (found.length) return found.map(reading);
    q = q.replace(REF, ' ');   // no reading on that verse: search the rest of the question, if there is any
  }
  if (!words) {
    words = text.prepare(DAYS.map((d) => ({ b: '', c: d.r.title, x: searchText(d.r) })));
    focus = text.prepare(DAYS.map((d) => ({ b: '', c: d.r.title, x: [d.r.title, d.r.verse, all(d.r.reflection)].join(' ') })));
  }
  const wanted = text.ideas(text.terms(q.replace(FILLER, ' '))), n = wanted.length;
  if (!n) return [];
  const scored = DAYS.map((d, i) => {
    const whole = text.match(words.list[i].tf, wanted, (w) => words.df['_' + w], DAYS.length);
    const near = text.match(focus.list[i].tf, wanted, (w) => focus.df['_' + w], DAYS.length);
    return { d, whole, near, s: whole.s + 2 * near.s };
  });
  let found = scored.filter((x) => x.near.hit >= Math.min(n, 2));
  if (!found.length && n === 2) found = scored.filter((x) => x.near.hit && x.whole.hit === 2);
  return found.sort((a, b) => b.s - a.s).slice(0, limit).map((x) => reading(x.d));
}

function byMeaning(v, limit) {
  if (vecs === undefined) vecs = VECTORS.stamp === stamp() ? VECTORS.days.map(meaning.unpack) : null;
  if (!vecs) return [];
  return vecs.map((x, i) => ({ i, s: meaning.near(v, x) })).filter((x) => x.s >= meaning.CLOSE).sort((a, b) => b.s - a.s).slice(0, limit).map((x) => reading(DAYS[x.i]));
}

module.exports = { byWords, byMeaning, meaningText, stamp, DAYS };
