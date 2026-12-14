#!/usr/bin/env python3
"""Parse a "The Word" volume (.docx) into tools/src/the-word.json and lib/the-word.json.
Usage: python3 tools/parse_word.py tools/src/word/the-word-2027-01.docx
Fails loudly if any day is missing a part, so a malformed volume never reaches the site or the email."""
import json, re, subprocess, sys, os
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
src = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, 'src', 'word', 'the-word-2027-01.docx')
md = subprocess.run(['pandoc', src, '-t', 'markdown', '--wrap=none'], capture_output=True, text=True, check=True).stdout
def clean(t):
    t = re.sub(r'\\([\'"!.#*_\[\]()<>-])', r'\1', t)          # pandoc escapes
    t = t.replace('\\\n', ' ').replace('\u00a0', ' ').replace('---', '\u2014').replace('--', '\u2013')
    t = re.sub(r'\*\*(.+?)\*\*', r'\1', t); t = re.sub(r'(?<!\*)\*(?!\*)(.+?)(?<!\*)\*(?!\*)', r'\1', t)
    return re.sub(r'[ \t]+', ' ', t).strip()
SMALL = {'of', 'the', 'and', 'to', 'in', 'on', 'for', 'with', 'a', 'an', 'at', 'by', 'from', 'than'}
def titlecase(t):
    w = t.lower().split(' ')
    return ' '.join(x if (i and x in SMALL) else x[:1].upper() + x[1:] for i, x in enumerate(w))
def paras(block):
    out = []
    for p in re.split(r'\n\s*\n', block.strip()):
        p = re.sub(r'^\s*>\s?', '', p, flags=re.M); p = clean(p.replace('\n', ' '))
        if p: out.append(p)
    return out
def bullets(block):
    return [clean(re.sub(r'^\s*-\s+', '', b.replace('\n', ' '))) for b in re.split(r'\n\s*\n', block.strip()) if b.strip().startswith('-')]
# ---- front matter
head, _, rest = md.partition('# DAY 001')
about = re.search(r'# ABOUT THIS VOLUME\s+(.*?)\n## THE YEAR ONE', head, re.S)
inquiry = re.search(r'## THE YEAR ONE MOVEMENT: (.*?)\n(.*?)\n## THE SIX', head, re.S)
pill = re.search(r'## THE SIX SOUL AND REASON PILLARS\s+(.*)$', head, re.S)
pillars = []
for b in bullets(pill.group(1)):
    n, _, d = b.partition(' \u2014 ') if ' \u2014 ' in b else b.partition(' --- ')
    pillars.append({'name': n.strip(), 'about': d.strip()})
vol = re.search(r'VOLUME (\d+) \\\| ([A-Z]+ \d{4})', head)
parts_md = '# DAY 001' + rest
review = None
if '# MONTH-END REVIEW' in parts_md:
    parts_md, rv = parts_md.split('# MONTH-END REVIEW', 1)
    qs = bullets(rv.split('## Questions for monthly integration', 1)[1].split('NEXT VOLUME', 1)[0])
    intro = paras(rv.split('## Questions for monthly integration', 1)[0])
    nxt = clean(rv.split('NEXT VOLUME:', 1)[1]) if 'NEXT VOLUME:' in rv else ''
    review = {'summary': ' '.join(intro), 'questions': qs, 'next': nxt}
MONTHS = {m: i + 1 for i, m in enumerate('January February March April May June July August September October November December'.split())}
days = []
for blk in re.split(r'(?m)^# DAY ', parts_md)[1:]:
    m = re.match(r'(\d{3}) --- (.+)\n', blk); num = int(m.group(1)); title = titlecase(clean(m.group(2)))
    dm = re.search(r'\*\*(\w+), (\d+) (\w+) (\d{4})\*\*', blk)
    prim = re.search(r'\*\*PRIMARY SCRIPTURE\*\* (.+?) \(KJV\)\s*\n\s*\n((?:>.*\n?)+)', blk)
    sup = re.search(r'\*\*SUPPORTING SCRIPTURES\*\* (.+?)(?:\n\s*\n|\n\*\*)', blk, re.S)
    pil = re.search(r'\*\*SOUL AND REASON PILLARS\*\* (.+?)\n\s*\n', blk, re.S)
    def sec(name, nxt):
        r = re.search(r'## %s\s*\n(.*?)(?=\n## %s|\n# |\Z)' % (re.escape(name), nxt), blk, re.S)
        return r.group(1) if r else None
    S = {
      'context': sec('1. BIBLICAL CONTEXT', r'2\.'), 'reflection': sec('2. REFLECTION', r'3\.'), 'connection': sec('3. HUMAN CONNECTION', r'4\.'),
      'practice': sec('4. PRACTICAL RESPONSE', r'5\.'), 'examination': sec('5. SOUL EXAMINATION', r'6\.'), 'study': sec('6. FURTHER BIBLICAL STUDY', r'7\.'),
      'meditation': sec('7. CLOSING MEDITATION', 'DAILY'), 'declaration': sec('DAILY DECLARATION', 'PRAYER'), 'prayer': sec('PRAYER', r'\Z')}
    d = {'day': num, 'title': title, 'weekday': dm.group(1), 'date': '%s-%02d-%02d' % (dm.group(4), MONTHS[dm.group(3)], int(dm.group(2))),
         'ref': clean(prim.group(1)), 'verse': ' '.join(paras(prim.group(2))).strip('\u201c\u201d"" '),
         'supporting': [x.strip() for x in re.split(r';\s*', clean(sup.group(1)))], 'pillars': [x.strip() for x in clean(pil.group(1)).split('\u00b7')]}
    for k, v in S.items():
        if v is None: raise SystemExit('Day %d is missing part: %s' % (num, k))
        ps = paras(v)
        d[k] = ' '.join(ps) if k in ('examination', 'meditation', 'declaration', 'prayer') else ps
    d['examination'] = d['examination'].strip('\u201c\u201d"" ')
    d['study'] = [x.strip() for x in re.split(r';\s*', ' '.join(d['study']))]
    days.append(d)
assert [d['day'] for d in days] == list(range(1, len(days) + 1)), 'days out of sequence'
out = {'month': 1, 'volume': int(vol.group(1)), 'period': vol.group(2).title(), 'theme': 'The Nature of God', 'translation': 'KJV',
       'about': clean(about.group(1)).replace('\n', ' '), 'inquiry': {'heading': clean(inquiry.group(1)), 'text': clean(inquiry.group(2))}, 'movements': [], 'pillars': pillars, 'days': days, 'review': review}
for d in days: d['day'] = int(d['date'][8:10])      # January: day number = day of the year
json.dump(out, open(os.path.join(HERE, 'src', 'word', 'vol-01.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('parsed %d days, %d pillars; first %s - %s; last %s' % (len(days), len(pillars), days[0]['date'], days[0]['title'], days[-1]['date']))
