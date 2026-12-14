#!/usr/bin/env python3
"""Parse one monthly "The Word" volume (.docx) for February-December into tools/src/word/vol-MM.json.
(January has its own richer layout: tools/parse_word.py.)  Usage: python3 tools/parse_volume.py tools/src/word/the-word-2027-03.docx
Fails loudly if a day lacks a part or the days do not match the month, so a malformed volume never reaches the site or the email.
Verse TEXT is kept only where the document supplies it; nothing is ever filled in from memory."""
import json, re, subprocess, sys, os, datetime
HERE = os.path.dirname(os.path.abspath(__file__))
# The October source has a typo in one reference ("15:42– fame"); the day's context (corruption/incorruption, dishonour/glory, weakness/power) is 1 Corinthians 15:42-44.
REF_FIXES = {'1 Corinthians 15:42– fame': '1 Corinthians 15:42–44'}
THEMES_2028 = {1: 'Character and Integrity', 2: 'Love, Relationships and Human Connection', 3: 'Emotional Intelligence and Self-Mastery', 4: 'Discipline and Personal Responsibility', 5: 'Morality, Justice and Righteousness'}
THEMES_2028.update({11: 'Money, Work and Stewardship', 12: 'Community, Service and Belonging', 6: 'Pride, Humility and the Ego', 7: 'Trials, Pain and Resilience', 8: 'Forgiveness and Reconciliation', 9: 'Communication, Speech and Understanding', 10: 'Temptation, Desire and Self-Control'})
THEMES_2029 = {1: 'Purpose, Calling and Contribution', 2: 'Leadership, Influence and Responsibility', 3: 'Service, Generosity and Sacrifice', 5: 'Hope, Perseverance and the Future', 6: 'Wisdom, Decision-Making and Discernment', 7: 'Faithfulness, Trust and Spiritual Maturity', 8: 'Spiritual Gifts, Service and the Body of Christ', 9: 'The Kingdom of God and the Way of Christ', 4: 'Suffering, Compassion and the Human Condition', 10: 'The Life and Teachings of Jesus', 11: 'The Church, Mission and the Witness of the Gospel', 12: 'Eternity, Legacy and the Completion of the Journey'}
THEMES = {2: 'The Human Condition', 3: 'Identity and Self-Discovery', 4: 'The Architecture of Wisdom', 5: 'Purpose and Existence', 6: 'The Power of the Mind', 7: 'Faith and Spiritual Consciousness',
          8: 'Truth and Discernment', 9: 'The Mystery of Creation', 10: 'Time, Mortality and Eternity', 11: 'The Human Heart', 12: 'Renewal and New Beginnings'}
MONTHS = {m: i + 1 for i, m in enumerate('january february march april may june july august september october november december'.split())}
SMALL = {'of', 'the', 'and', 'to', 'in', 'on', 'for', 'with', 'a', 'an', 'at', 'by', 'from', 'than', 'is', 'as', 'or', 'not', 'but'}
LABELS = {'BIBLICAL CONTEXT': 'context', 'REFLECTION': 'reflection', 'HUMAN CONNECTION': 'connection', 'PRACTICE': 'practice', 'PRACTICAL RESPONSE': 'practice',
          'SOUL QUESTION': 'examination', 'CROSS-REFERENCES': 'study', 'PRAYER': 'prayer'}
REVIEW = re.compile(r'^(?:#{1,3}\s+|\*\*)?(?:[A-Z]+:\s+)?(?:MONTH-END|YEAR-END|A MONTH-END|LOOKING AHEAD|A CLOSING|THE FIRST YEAR|NEXT VOLUME|THE FINAL EXAMINATION)')
REVIEW2 = re.compile(r'(?i)^#{1,3}\s+(?:MONTH-END EXAMINATION|THE FINAL EXAMINATION|CLOSING REFLECTION|LOOKING AHEAD.*)\s*$')
INLINE = re.compile(r'^\*\*\s*([A-Za-z][A-Za-z\- ]*?)\s*:?\s*\*\*\s*:?\s+(\S.*)$')
def split_inline(blk):
    # some volumes put a label and its text on one line ("**Reflection:** text"): give the label its own line
    out = []
    for l in blk:
        if out and out[-1].startswith('\x00'):       # label and text split across a line break inside one bold run: "**REFLECTION\\" / "**text"
            out.append(l.strip()[2:] if l.strip().startswith('**') else l); continue
        _lm = re.match(r'^\*\*\s*([A-Za-z][A-Za-z\- ]*?)\s*\\$', l.strip())
        if _lm and _lm.group(1).upper() in LABELS: out.append('\x00**%s**' % _lm.group(1).upper()); continue
        m = INLINE.match(l.strip())
        if m and m.group(1).upper() in LABELS: out += ['**%s**' % m.group(1).upper(), m.group(2)]
        else: out.append(l)
    return [x.lstrip('\x00') for x in out]
def clean(t):
    t = re.sub(r'\\([\'"!.#*_\[\]()<>|-])', r'\1', t)
    t = t.replace('\\\n', ' ').replace('\u00a0', ' ').replace('---', '\u2014').replace('--', '\u2013')
    t = re.sub(r'\*\*(.+?)\*\*', r'\1', t); t = re.sub(r'(?<!\*)\*(?!\*)(.+?)(?<!\*)\*(?!\*)', r'\1', t)
    return re.sub(r'[ \t]+', ' ', t).strip()
def titlecase(t):
    if not t.isupper(): return t
    w = t.lower().split(' ')
    out = []
    for i, x in enumerate(w):
        out.append(x if (i and x in SMALL and not out[-1].endswith(':')) else x[:1].upper() + x[1:])
    return ' '.join(out)
def label_of(line):
    s = re.sub(r'^#{1,4}\s+', '', line.strip()); s = clean(s).rstrip(':').strip()
    return LABELS.get(s.upper()) if s and s.upper() == s else None
def paras(lines):
    out, cur = [], []
    for l in lines + ['']:
        if l.strip(): cur.append(re.sub(r'^\s*>\s?', '', l).strip())
        elif cur: out.append(clean(' '.join(cur))); cur = []
    return [p for p in out if p]
def parse_date(txt):
    txt = clean(txt)
    m = re.search(r'(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})', txt)
    if m: d, mo, y = int(m.group(1)), m.group(2), int(m.group(3))
    else:
        m = re.search(r'([A-Za-z]+)\s+(\d{1,2}),?\s+(\d{4})', txt)
        mo, d, y = m.group(1), int(m.group(2)), int(m.group(3))
    return datetime.date(y, MONTHS[mo.lower()], d)
def main(src):
    ym = re.search(r'-(\d{4})-(\d\d)\.docx$', src); year, mon = int(ym.group(1)), int(ym.group(2))
    YEAR1 = datetime.date(2027, 1, 1)
    md = subprocess.run(['pandoc', src, '-t', 'markdown', '--wrap=none'], capture_output=True, text=True, check=True).stdout
    lines = md.split('\n')
    day_re = re.compile(r'^(?:#{1,3}\s+|\*\*)DAY\s+(\d+)\s*(?:\\?\||---|\u2014)\s*(.+?)\**\s*$')
    starts = [i for i, l in enumerate(lines) if day_re.match(l)]
    head, body = lines[:starts[0]], lines[starts[0]:]
    # ---- front matter
    def section(name_re, stop_re):
        out, on = [], False
        for l in head:
            s = clean(re.sub(r'^#{1,3}\s+', '', l)).upper()
            if on and (re.match(stop_re, s) or l.startswith('#')): break
            if on: out.append(l)
            if re.match(name_re, s) and (l.startswith('#') or l.startswith('**') or s == s): on = on or bool(re.match(name_re, s)) and not on
        return out
    def block(name_re):
        for i, l in enumerate(head):
            if len(clean(l)) < 70 and re.match(name_re, clean(re.sub(r'^#{1,3}\s+', '', l)).upper()):
                j = i + 1
                while j < len(head) and not (head[j].startswith('#') and j > i): j += 1
                return head[i + 1:j]
        return []
    about = ' '.join(paras(block(r'^ABOUT THIS VOLUME')))
    _nh = next((clean(re.sub(r'^#{1,3}\s+', '', l)) for l in head if re.match(r'^#{1,3}\s+A NOTE ON ', l.strip().upper())), None)
    note = {'title': _nh.capitalize().replace('gospels', 'Gospels') if _nh else '', 'text': ' '.join(paras(block(r'^A NOTE ON '))) } if _nh else None
    pil_lines = block(r'^THE SIX (SOUL AND REASON )?PILLARS')
    pillars = []
    _pl = [l for l in pil_lines if l.strip().startswith('-')] or [l for l in pil_lines if re.match(r'^\*\*[^*]+\s(?:\u2014|---)\s*\*\*', l.strip())]
    for b in [clean(re.sub(r'^\s*-\s+', '', l)) for l in _pl]:
        n, sep, d = b.partition(' \u2014 ')
        pillars.append({'name': n.strip(), 'about': d.strip()})
    if not pillars:
        for l in pil_lines:
            if '\u2022' in clean(l): pillars = [{'name': x.strip(), 'about': ''} for x in clean(l).split('\u2022')]; break
    mov_lines = block(r"^THE FOUR (MONTHLY )?MOVEMENTS|^(THE )?MONTH.?S? (FOUR )?MOVEMENTS?|^THE MONTHLY MOVEMENT|^MONTHLY MOVEMENT")
    movements = []
    for l in mov_lines:
        c = clean(re.sub(r'^\s*-\s+', '', l))
        _w = re.match(r'^WEEK (\d)\s*\u2014\s*([A-Za-z]+)\s*\u2014\s*(.+)$', c)
        if _w:
            _first = (datetime.date(year, mon, 1) - datetime.date(2027, 1, 1)).days + 1; _len = (datetime.date(year + (mon == 12), mon % 12 + 1, 1) - datetime.date(year, mon, 1)).days
            _k = int(_w.group(1)); _a = _first + 7 * (_k - 1); _b = _first + _len - 1 if _k == 4 else _a + 6
            movements.append({'name': _w.group(2).capitalize(), 'text': _w.group(3).strip().rstrip('.') + ' (Days %d\u2013%d).' % (_a, _b)}); continue
        if c and (' \u2014 ' in c): n, _, d = c.partition(' \u2014 '); movements.append({'name': n.strip(), 'text': d.strip()})
        elif re.match(r'^\w+ \(Days', c):
            n, _, d = c.partition(': '); _r = re.match(r'^(\w+) (\(Days[^)]*\))$', n.strip()); movements.append({'name': _r.group(1), 'text': d.strip().rstrip('.') + ' ' + _r.group(2) + '.'})
    _first = (datetime.date(year, mon, 1) - datetime.date(2027, 1, 1)).days + 1
    if _first > 1 and movements and re.search(r'\(Days 1\u2013', movements[0]['text']):     # source gives days of the month; the site numbers days from the start of the project
        movements = [dict(m_, text=re.sub(r'\(Days (\d+)\u2013(\d+)\)', lambda g: '(Days %d\u2013%d)' % (int(g.group(1)) + _first - 1, int(g.group(2)) + _first - 1), m_['text'])) for m_ in movements]
    vm = re.search(r'VOLUME\s+(\d+)', md); volume = int(vm.group(1)) if vm else mon
    # ---- days
    days = []
    for si, st in enumerate(starts):
        en = starts[si + 1] if si + 1 < len(starts) else len(lines)
        blk = lines[st:en]
        blk = None if False else blk
        if si == len(starts) - 1:
            for k, l in enumerate(blk):
                if k > 0 and (REVIEW.match(l.strip()) or REVIEW2.match(l.strip())): blk = blk[:k]; break
        blk = split_inline(blk)
        hm = day_re.match(blk[0]); dayno = int(hm.group(1))
        try: date = parse_date(hm.group(2)); title = None; k = 1
        except Exception:      # year-two layout: the heading carries the title, and the date follows from the day number
            date = YEAR1 + datetime.timedelta(days=dayno - 1); title = titlecase(clean(hm.group(2))); k = len(blk)
        # title = first non-empty, non-label, non-PRIMARY line after the heading
        while k < len(blk):
            t = blk[k].strip()
            if t and 'PRIMARY SCRIPTURE' not in t.upper(): title = titlecase(clean(re.sub(r'^#{1,3}\s+', '', t))); k += 1; break
            if 'PRIMARY SCRIPTURE' in t.upper(): break
            k += 1
        pm = next((i for i, l in enumerate(blk) if 'PRIMARY SCRIPTURE' in l.upper() or 'KJV READING:' in l.upper()), None)
        if title is None or pm is None: raise SystemExit('%s: cannot read title or primary scripture' % date)
        ptxt = clean(blk[pm]); ref = re.sub(r'(?i)^.*KJV READING:\s*', '', ptxt) if re.search(r'(?i)KJV READING:', ptxt) else re.sub(r'(?i)^PRIMARY SCRIPTURE\s*(?:\(KJV\)|[\u2014\u2013-]+\s*KJV)?\s*:?\s*', '', ptxt); ref = re.sub(r'\s*\(KJV\)\s*$', '', ref).strip()
        secs, cur, verse_lines = {}, None, []
        for l in blk[pm + 1:]:
            lb = label_of(l)
            if lb: cur = lb; secs[cur] = []; continue
            if cur is None:
                if l.strip().startswith('>'): verse_lines.append(l)
                continue
            secs[cur].append(l)
        miss = [k for k in ('context', 'reflection', 'connection', 'practice', 'examination', 'prayer') if not paras(secs.get(k, []))]
        if miss: raise SystemExit('%s is missing: %s' % (date, ', '.join(miss)))
        verse = ' '.join(paras(verse_lines)).strip('\u201c\u201d"" ')
        study = [x.strip() for x in re.split(r';\s*', ' '.join(paras(secs.get('study', []))))] if secs.get('study') else []
        doy = dayno if year != 2027 else date.timetuple().tm_yday
        assert doy == (date - YEAR1).days + 1, '%s: day number %d does not match the date' % (date, dayno)
        ref = REF_FIXES.get(ref, ref)
        days.append({'day': doy, 'date': date.isoformat(), 'weekday': date.strftime('%A'), 'title': title, 'ref': ref, 'verse': verse, 'supporting': [], 'pillars': [],
                     'context': paras(secs['context']), 'reflection': paras(secs['reflection']), 'connection': paras(secs['connection']), 'practice': paras(secs['practice']),
                     'examination': ' '.join(paras(secs['examination'])).strip('\u201c\u201d"" '), 'study': [s for s in study if s], 'meditation': '', 'declaration': '',
                     'prayer': ' '.join(paras(secs['prayer']))})
    exp = [datetime.date(year, mon, 1) + datetime.timedelta(i) for i in range(31)]
    exp = [d.isoformat() for d in exp if d.month == mon]
    got = [d['date'] for d in days]
    assert got == exp, '%s: days do not match the month (%d vs %d)' % (src, len(got), len(exp))
    # ---- review (month-end)
    rev_start = next((i for i in range(starts[-1], len(lines)) if i > starts[-1] and (REVIEW.match(lines[i].strip()) or REVIEW2.match(lines[i].strip()))), None)
    review = {'summary': '', 'questions': [], 'next': '', 'closing': '', 'prayer': ''}
    if rev_start:
        segs, cur, name = [], [], 'summary'
        for l in lines[rev_start:]:
            h = clean(re.sub(r'^#{1,3}\s+', '', l)).upper()
            if (l.startswith('#') or (h == h and re.match(r'^(MONTH-END|YEAR-END|A MONTH-END|LOOKING AHEAD|A CLOSING|THE FIRST YEAR|[A-Z]+: MONTH-END|NEXT VOLUME)', h) and len(h) < 90 and not re.match(r'^\d+\.', h))) and h:
                segs.append((name, cur)); cur = []
                name = 'end' if h.startswith('THE WORD') else 'prayer' if 'PRAYER' in h else 'next' if ('LOOKING AHEAD' in h or h.startswith('NEXT VOLUME')) else 'closing' if 'CLOSING' in h else 'summary'
                if h.startswith('NEXT VOLUME'): cur.append(l)
                continue
            cur.append(l)
        segs.append((name, cur))
        for name, ls in segs:
            qs = [clean(re.sub(r'^\s*\d+\.\s+', '', x)) for x in ls if re.match(r'^\s*\d+\.\s+', x)]
            if qs: review['questions'] += qs
            txt = [p for p in paras([x for x in ls if not re.match(r'^\s*\d+\.\s+', x)]) if p]
            if name == 'summary' and not qs and txt:      # year-two layout: the questions sit inside the paragraph; keep the lead-in as the summary and each question on its own
                sents = re.split(r'(?<=[.?!])\s+', ' '.join(txt)); lead = [x for x in sents if not x.endswith('?')]; ques = [x for x in sents if x.endswith('?')]
                if len(ques) >= 3: review['questions'] += ques; txt = [' '.join(lead)] if lead else []
            if name == 'next': txt = [x for x in (re.sub(r'^VOLUME \d+.*?\|\s*[\d\u2013\- ]+[A-Za-z]+ \d{4}\s*', '', t) for t in txt) if x]     # drop a running-head line such as 'VOLUME 022 \u2014 OCTOBER 2028: ... Days 640\u2013670 | 1\u201331 October 2028'
            if name in ('summary', 'closing', 'next', 'prayer', 'end') and txt: review[name] = (review.get(name, '') + ' ' + ' '.join(txt)).strip()
    review['next'] = re.sub(r'^VOLUME \d+\s*[\u2014-]\s*[A-Z ,\-]+?\s+(?=The |Next )', '', review['next'])
    review['next'] = re.sub(r'^VOLUME \d+:\s*[A-Z ,\-]+?\s+(?=Central question)', '', review['next'])
    if review.get('end'): review['end'] = re.sub(r'\s*\\\s*', '. ', review['end']).replace('2029.. ', '2029. ')
    review['next'] = re.sub(r'^VOLUME \d+.*?\|\s*[\d\u2013\- ]+[A-Za-z]+ \d{4}\s*', '', review['next'])
    out = {'month': mon, 'volume': volume, 'year': year, 'period': datetime.date(year, mon, 1).strftime('%B %Y'), 'theme': {2027: THEMES, 2028: THEMES_2028, 2029: THEMES_2029}[year][mon], 'translation': 'KJV', 'about': about,
           'movements': movements, 'pillars': pillars, 'days': days, 'review': review}
    if note: out['note'] = note
    json.dump(out, open(os.path.join(HERE, 'src', 'word', ('vol-%02d.json' % mon) if year == 2027 else ('vol-%d-%02d.json' % (year, mon))), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    with_v = sum(1 for d in days if d['verse'])
    print('%s: %d days (%s to %s), %d pillars, %d movements, verse text on %d days, %d review questions' % (out['period'], len(days), days[0]['date'], days[-1]['date'], len(pillars), len(movements), with_v, len(review['questions'])))
if __name__ == '__main__': main(sys.argv[1])
