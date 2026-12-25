'use strict';
const test = require('node:test'), assert = require('node:assert');
const text = require('../lib/book-text');
const books = require('../lib/books');
const { createExec } = require('./mock-upstash');

const long = 'Patience in the wilderness forms a leader long before anyone gives that leader a crown to wear. '.repeat(3);
const xml = ['Contents', 'Chapter 1', 'The Cave', 'Chapter 1', 'The Cave', long].map((t) => `<w:p><w:r><w:t>${t}</w:t></w:r></w:p>`).join('');
const env = { UPSTASH_REDIS_REST_URL: 'https://x.upstash.io', UPSTASH_REDIS_REST_TOKEN: 't', ADMIN_KEY: 'k'.repeat(40) };

test('passages carry their chapter, and the contents list is skipped', () => {
  const p = text.passages(text.paragraphs(xml));
  assert.strictEqual(p.length, 1);
  assert.strictEqual(p[0].c, 'Chapter 1: The Cave');
});

test('only the owner can upload; visitors get short cited excerpts', async () => {
  books._reset();
  const db = createExec();
  const fetchImpl = async (u, o) => ({ ok: true, json: async () => JSON.parse(o.body).map((c) => db.exec(c)) });
  const call = (body, extra = {}) => books.handleBooks({ method: 'POST', headers: { 'x-clarity-client': '1', ...extra }, body, ip: '1.1.1.1' }, { env, fetchImpl });
  const owner = { 'x-admin-key': env.ADMIN_KEY };
  const chunk = { books: 'chunk', id: 'cave', n: 0, passages: text.passages(text.paragraphs(xml)) };
  assert.strictEqual((await call(chunk)).status, 401);
  assert.strictEqual((await call(chunk, { 'x-admin-key': 'wrong' })).status, 401);
  assert.strictEqual((await call(chunk, owner)).status, 200);
  assert.strictEqual((await call({ books: 'publish', id: 'cave', title: 'Cave Book', chunks: 2 }, owner)).status, 409);
  assert.strictEqual((await call({ books: 'publish', id: 'cave', title: 'Cave Book', chunks: 1 }, owner)).status, 200);
  const found = await call({ books: 'search', q: 'patience in the wilderness' });
  assert.strictEqual(found.json.hits[0].title, 'Cave Book');
  assert.ok(found.json.hits[0].text.length <= 1601 && found.json.hits[0].text.includes('crown to wear'));
  assert.deepStrictEqual((await call({ books: 'search', q: 'car engine repair' })).json.hits, []);
  assert.deepStrictEqual((await call({ books: 'titles' })).json, { ok: true, titles: ['Cave Book'] });
  await call({ books: 'remove', id: 'cave' }, owner);
  assert.deepStrictEqual((await call({ books: 'search', q: 'patience in the wilderness' })).json.hits, []);
});

test('searches are limited, so a book cannot be copied out quickly', async () => {
  const db = createExec();
  const fetchImpl = async (u, o) => ({ ok: true, json: async () => JSON.parse(o.body).map((c) => db.exec(c)) });
  let last;
  for (let i = 0; i < 11; i++) last = await books.handleBooks({ method: 'POST', headers: { 'x-clarity-client': '1' }, body: { books: 'search', q: 'patience' }, ip: '2.2.2.2' }, { env, fetchImpl });
  assert.strictEqual(last.status, 429);
});

test('other heading styles are recognised', () => {
  const body = 'A long enough paragraph about formation and patience in the life of a person. '.repeat(4);
  const c = (paras) => text.passages(paras).map((p) => p.c);
  assert.deepStrictEqual(c(['— CHAPTER 1 —', 'The Mirror', body]), ['CHAPTER 1: The Mirror']);
  assert.deepStrictEqual(c(['2. What Is in Your Hand?', body]), ['Chapter 2. What Is in Your Hand?']);
  assert.deepStrictEqual(c(['MONTH 2 Emotional Intelligence', body, 'Week 1: Awareness', body]), ['MONTH 2 Emotional Intelligence', 'Month 2, Week 1: Awareness']);
});

test('related words count as the same idea', () => {
  const index = text.prepare([{ b: 'A', c: '', x: 'Lead a deliberate life, choosing each day what you will give yourself to.' }, { b: 'B', c: '', x: 'The engine of a car needs oil.' }]);
  assert.deepStrictEqual(text.search(index, 'What does it mean to live intentionally?', 3, 400).map((h) => h.title), ['A']);
  assert.deepStrictEqual(text.search(index, 'how do I bake bread', 3, 400), []);
});

test('search by meaning: numbers in, nearest short excerpts out, no words needed', async () => {
  books._reset();
  const meaning = require('../lib/meaning');
  const axis = (i) => { const v = new Float32Array(384); v[i] = 1; return meaning.pack(v); };
  const db = createExec();
  const fetchImpl = async (u, o) => ({ ok: true, json: async () => JSON.parse(o.body).map((c) => db.exec(c)) });
  const call = (body) => books.handleBooks({ method: 'POST', headers: { 'x-clarity-client': '1', 'x-admin-key': env.ADMIN_KEY }, body, ip: '3.3.3.3' }, { env, fetchImpl });
  await call({ books: 'chunk', id: 'two', n: 0, passages: [{ c: 'One', x: long, v: axis(0) }, { c: 'Two', x: long, v: axis(1) }] });
  await call({ books: 'publish', id: 'two', title: 'Two', chunks: 1 });
  const found = (await call({ books: 'meaning', v: axis(1) })).json;
  assert.strictEqual(found.ready, true);
  assert.deepStrictEqual(found.hits.map((h) => h.chapter), ['Two']);
  assert.ok(found.hits[0].text.length <= 1601);
  assert.deepStrictEqual((await call({ books: 'meaning', v: axis(5) })).json.hits, []);
  assert.deepStrictEqual((await call({ books: 'meaning', v: 'rubbish' })).json.hits, []);
});

test('the meaning numbers on the site match the current search index', () => {
  const fs = require('fs'), crypto = require('crypto');
  const raw = fs.readFileSync(__dirname + '/../public/assets/desk-index.json');
  const v = JSON.parse(fs.readFileSync(__dirname + '/../public/assets/desk-vectors.json', 'utf8'));
  assert.strictEqual(v.index, crypto.createHash('sha256').update(raw).digest('hex').slice(0, 16));
  assert.strictEqual(v.docs.length, JSON.parse(raw).docs.length);
});

test('a written answer exists only with a key, uses only the passages, and is capped', async () => {
  books._reset();
  const db = createExec();
  const sent = [];
  const fetchImpl = async (u, o) => {
    if (String(u).endsWith('/v1/messages')) { sent.push(JSON.parse(o.body)); return { ok: true, json: async () => ({ content: [{ type: 'text', text: 'Patience forms a leader [1].' }] }) }; }
    return { ok: true, json: async () => JSON.parse(o.body).map((c) => db.exec(c)) };
  };
  const call = (e, body, extra = {}, ip = '3.3.3.3') => books.handleBooks({ method: 'POST', headers: { 'x-clarity-client': '1', ...extra }, body, ip }, { env: e, fetchImpl });
  const owner = { 'x-admin-key': env.ADMIN_KEY };
  await call(env, { books: 'chunk', id: 'cave', n: 0, passages: text.passages(text.paragraphs(xml)) }, owner);
  await call(env, { books: 'publish', id: 'cave', title: 'Cave Book', chunks: 1 }, owner);
  const ask = { books: 'answer', q: 'patience in the wilderness' };
  assert.strictEqual((await call(env, { books: 'search', q: ask.q })).json.ai, false);
  assert.strictEqual((await call(env, ask)).status, 503);
  assert.strictEqual(sent.length, 0);
  const on = { ...env, ANTHROPIC_API_KEY: 'test-key' };
  assert.strictEqual((await call(on, { books: 'search', q: ask.q })).json.ai, true);
  assert.strictEqual(sent.length, 0);   // searching alone sends nothing to the AI
  const r = await call(on, ask);
  assert.strictEqual(r.json.answer, 'Patience forms a leader [1].');
  assert.deepStrictEqual(r.json.sources[0], { title: 'Cave Book', chapter: 'Chapter 1: The Cave' });
  assert.ok(r.json.sources.slice(1).every((x) => x.title === 'The Word'));   // daily readings come after the books
  assert.match(JSON.stringify(sent[0].messages), /crown to wear/);
  let last;
  for (let i = 0; i < 8; i++) last = await call({ ...on, LIB_AI_PER_DAY: '3' }, ask);
  assert.strictEqual(last.status, 429);
});

test('the daily readings support the books: all 1,096 days, in full, kept apart', async () => {
  books._reset();
  const db = createExec();
  const fetchImpl = async (u, o) => ({ ok: true, json: async () => JSON.parse(o.body).map((c) => db.exec(c)) });
  const daily = require('../lib/daily');
  assert.strictEqual(daily.DAYS.length, 1096);
  const r = (await books.handleBooks({ method: 'POST', headers: { 'x-clarity-client': '1' }, body: { books: 'search', q: 'forgive someone who hurt me' }, ip: '4.4.4.4' }, { env, fetchImpl })).json;
  assert.deepStrictEqual(r.hits, []);   // no books stored in this test
  assert.ok(r.daily.length >= 1 && r.daily.length <= 3);
  assert.ok(r.daily[0].verse && r.daily[0].sections.some((s) => s[0] === 'Prayer'));
  assert.ok(daily.byWords('Romans 12:2', 3).every((d) => /Romans 12:1/.test(d.ref)));   // a reference finds its own verse
  assert.deepStrictEqual(daily.byWords('Psalm 23:1', 3), []);   // and nothing unrelated when there is no reading on it
  assert.match(r.daily[0].page, /^the-word-[a-z]+(-20\d\d)?\.html#day-\d+$/);
  assert.strictEqual(require('../lib/word-vectors.json').stamp, daily.stamp());   // vectors match the readings
  const byMeaning = daily.byMeaning(require('../lib/meaning').unpack(require('../lib/word-vectors.json').days[800]), 3);
  assert.strictEqual(byMeaning[0].day, 801);
});
