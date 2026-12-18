'use strict';
// My Space and The Word progress: the merge model the account handler stores per account (see accounts.test.js for sign-in and sessions).
const test = require('node:test');
const assert = require('node:assert/strict');
const { mergeChanges, viewOf, emptyData, parseCounsellors } = require('../lib/members');

test('sync merges last-write-wins per key, keeps deletions, and returns live values only', () => {
  let data = emptyData(); const call = (b) => { data = mergeChanges(data, b.changes, 2000); return { status: 200, json: { data: viewOf(data) } }; };
  const s1 = call({ action: 'sync', changes: {
    journal: { 3: { v: 'first line', at: 100 }, 4: { v: 'other', at: 100 } },
    sealed: { 3: { v: 1, at: 100 } },
    viewed: { 'the-crowd': { v: { s: 4, max: 6, t: 500 }, at: 500 } },
    saved: { 'the-crowd:4': { v: { c: 'the-crowd', s: 4, t: 500 }, at: 500 } },
    notes: { abc12: { v: { id: 'abc12', title: 'T', txt: 'note body', t: 1, u: 700 }, at: 700 } },
    last: { last: { v: { n: 3, s: 'january-2027', t: 'Title', at: 900 }, at: 900 } },
  } });
  assert.equal(s1.status, 200); assert.equal(s1.json.data.journal[3], 'first line'); assert.equal(s1.json.data.last.last.n, 3);
  // an older edit from a second device loses; a newer one wins
  const s2 = call({ action: 'sync', changes: { journal: { 3: { v: 'stale', at: 50 } }, notes: { abc12: { v: { id: 'abc12', title: 'T', txt: 'edited', t: 1, u: 800 }, at: 800 } } } });
  assert.equal(s2.json.data.journal[3], 'first line'); assert.equal(s2.json.data.notes.abc12.txt, 'edited');
  // deletions propagate and an older re-add cannot resurrect them
  const s3 = call({ action: 'sync', changes: { saved: { 'the-crowd:4': { d: 1, at: 1000 } }, journal: { 4: { d: 1, at: 1000 } } } });
  assert.equal(s3.json.data.saved['the-crowd:4'], undefined); assert.equal(s3.json.data.journal[4], undefined);
  const s4 = call({ action: 'sync', changes: { saved: { 'the-crowd:4': { v: { c: 'the-crowd', s: 4, t: 500 }, at: 500 } } } });
  assert.equal(s4.json.data.saved['the-crowd:4'], undefined);
});

test('sync validates and bounds what it stores', () => {
  const now = 1000;
  const out = viewOf(mergeChanges(emptyData(), {
    journal: { 0: { v: 'x', at: 1 }, 1: { v: 'y'.repeat(9000), at: 1 }, '1097': { v: 'z', at: 1 }, abc: { v: 'q', at: 1 } },
    viewed: { 'Bad Id!': { v: { s: 1, max: 1, t: 0 }, at: 1 }, ok: { v: { s: 9999, max: 1, t: 0 }, at: 1 } },
    last: { last: { v: { n: 5, s: '<script>', t: 't', at: 1 }, at: 1 } },
    notes: { 'x y': { v: { id: 'x y', txt: 'a' }, at: 1 }, good1: { v: { id: 'good1', txt: 'a'.repeat(30000), title: 'T'.repeat(500) }, at: 1 } },
    hacked: { a: { v: 1, at: 1 } },
  }, now));
  assert.deepEqual(Object.keys(out.journal), ['1']); assert.equal(out.journal[1].length, 4000);
  assert.deepEqual(out.viewed, {}); assert.deepEqual(out.last, {});
  assert.equal(out.notes.good1.txt.length, 20000); assert.equal(out.notes.good1.title.length, 120); assert.equal(out.hacked, undefined);
  // timestamps from the future are clamped to now
  const f = mergeChanges(emptyData(), { sealed: { 7: { v: 1, at: 9e15 } } }, now); assert.equal(f.sealed[7].at, now);
});

test('COUNSELLORS list: names and emails are validated and de-duplicated', () => {
  assert.deepEqual(parseCounsellors('Promise Madu:Promise@Example.com, bad, 1x:a@b.co, Ada:nope, Ada:ada@example.com, Ada B:ada@example.com').map((c) => [c.name, c.email]), [['Promise Madu', 'promise@example.com'], ['Ada', 'ada@example.com']]);
});

