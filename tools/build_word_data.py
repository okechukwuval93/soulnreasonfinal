#!/usr/bin/env python3
"""Combine the monthly volumes (tools/src/word/vol-MM.json) into the data the site and the email engine use.
  tools/src/the-word.json  and  lib/the-word.json : {volumes:[...]}   (full text; the build and the email read this)
  tools/src/word-today.json : compact index of every day (title, reference, line for the home strip)
Run after parse_word.py / parse_volume.py. Fails if a volume is malformed (empty parts, leftover markup)."""
import json, glob, os, re, datetime
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
vols = [json.load(open(f, encoding='utf-8')) for f in sorted(glob.glob(os.path.join(HERE, 'src', 'word', 'vol-*.json')))]
for v in vols: v.setdefault('year', 2027)
vols.sort(key=lambda v: (v['year'], v['month']))
START = datetime.date(2027, 1, 1)           # Day 1 of the three-year journey; day numbers run on from here (2028 begins at Day 366)
bad = []
for v in vols:
    v['review']['next'] = re.sub(r'^NEXT VOLUME:\s*', '', v['review'].get('next', ''))
    for d in v['days']:
        flat = json.dumps(d, ensure_ascii=False)
        if re.search(r'\\\\|\*\*|(^|\s)#{1,3}\s', ' '.join((' '.join(x) if isinstance(x, list) else str(x)) for x in d.values())): bad.append((d['date'], 'leftover markup'))
        for k in ('title', 'ref', 'examination', 'prayer'):
            if len(d[k]) < 4: bad.append((d['date'], k))
        for k in ('context', 'reflection', 'connection', 'practice'):
            if not d[k] or any(len(p) < 20 for p in d[k]): bad.append((d['date'], k))
        if d['day'] != (datetime.date.fromisoformat(d['date']) - START).days + 1: bad.append((d['date'], 'day number'))
if bad: raise SystemExit('Problems: %s' % bad[:10])
# KJV text for passages the volumes give by reference only (tools/src/word/kjv-text.json). Used only where the volume has no verse text.
_k = os.path.join(HERE, 'src', 'word', 'kjv-text.json')
if os.path.exists(_k):
    KJV = json.load(open(_k, encoding='utf-8'))
    for v in vols:
        for d in v['days']:
            e = KJV.get(str(d['day']))
            if e and not d['verse']:
                assert e['ref'] == d['ref'], 'kjv-text reference mismatch on day %s: %s vs %s' % (d['day'], e['ref'], d['ref'])
                d['verse'] = ' '.join(e['verses'])
doys = [d['day'] for v in vols for d in v['days']]
assert doys == sorted(set(doys)), 'days overlap or are out of order'
data = {'title': 'The Word', 'translation': 'KJV', 'year': 2027, 'years': sorted({v['year'] for v in vols}), 'volumes': vols}
for p in (os.path.join(HERE, 'src', 'the-word.json'), os.path.join(ROOT, 'lib', 'the-word.json')):
    json.dump(data, open(p, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
idx = []
for v in vols:
    for d in v['days']:
        idx.append({'n': d['day'], 'd': d['date'], 't': d['title'], 'r': d['ref'], 'q': d['verse'] or d['examination'], 'k': 'verse' if d['verse'] else 'question', 'v': v['month'], 'y': v['year'],
                    'pl': [x for x in d['pillars']][:3]})
json.dump({'translation': 'KJV', 'items': idx, 'months': [{'m': v['month'], 'y': v['year'], 'theme': v['theme'], 'period': v['period']} for v in vols]}, open(os.path.join(HERE, 'src', 'word-today.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print('%d volumes, %d days (%s); missing: %s' % (len(vols), len(doys), ', '.join(v['period'] for v in vols), [(y, m) for y in (2027, 2028, 2029) for m in range(1, 13) if (y, m) not in [(v['year'], v['month']) for v in vols]][:3]) + ' ...')
