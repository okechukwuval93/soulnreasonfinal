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
  assert.ok(found.json.hits[0].text.length <= 402);
  assert.deepStrictEqual((await call({ books: 'search', q: 'car engine repair' })).json.hits, []);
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
