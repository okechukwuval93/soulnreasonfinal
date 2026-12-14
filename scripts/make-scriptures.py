#!/usr/bin/env python3
"""Rebuild tools/src/scriptures.json from the owner's list (refs + themes) and kjv-text.txt (N|verse text).
Usage: python3 scripts/make-scriptures.py <The_300.txt> <kjv-text.txt>"""
import re, sys, json
lst, txt = sys.argv[1], sys.argv[2]
text = {}
for ln in open(txt, encoding='utf-8'):
    ln = ln.rstrip('\n')
    if '|' in ln:
        n, t = ln.split('|', 1); text[int(n)] = t.strip()
secs, cur = [], None
for ln in open(lst, encoding='utf-8').read().splitlines():
    ln = ln.strip()
    m = re.match(r'^(I{1,3}|IV|V|VI{0,3}|IX|X)\.\s+(.+)$', ln)
    if m: cur = {'id': 's%d' % (len(secs) + 1), 'roman': m.group(1), 'title': m.group(2).title().replace(' And ', ' and '), 'items': []}; secs.append(cur); continue
    m = re.match(r'^(\d+)\.\s+(.+?)\s+—\s+(.+)$', ln)
    if m and cur:
        n = int(m.group(1)); cur['items'].append({'n': n, 'ref': m.group(2).strip(), 'note': m.group(3).strip(), 'text': text.get(n)})
tot = sum(len(s['items']) for s in secs)
assert tot == 300, tot
json.dump({'label': 'King James Version (public domain)', 'sections': secs}, open('tools/src/scriptures.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('sections', len(secs), 'entries', tot, 'with text', sum(1 for s in secs for i in s['items'] if i['text']))
