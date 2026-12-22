"""The 100 Scriptures (101 passages): one data source (tools/src/hundred.json) for
the home carousel, the permanent foundational scripture, and the library page.
Imported by build_site.py; nothing here writes files."""
import json, os, html as _h

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = json.load(open(os.path.join(HERE, 'src', 'hundred.json'), encoding='utf-8'))
CATS = DATA['categories']
ITEMS = DATA['items']
CAT = {c['id']: c for c in CATS}
ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X']
PAGE = 'the-100-scriptures.html'
FOUNDATION = next(i for i in ITEMS if i['ref'] == 'Romans 12:2')

assert len(ITEMS) == 101 and [i['n'] for i in ITEMS] == list(range(1, 102)), 'hundred.json: expected entries 1 to 101 in order'
assert FOUNDATION['n'] == 11, 'Romans 12:2 must be entry 11'
assert all(i.get('text') for i in ITEMS), 'hundred.json: every entry needs its full KJV text'

esc = lambda x: _h.escape(str(x), quote=True)


def cat_label(item):
    c = CAT[item['cat']]
    return '%s &middot; %s' % (ROMAN[c['n'] - 1], esc(c['title']))


def _q(t):
    return '&ldquo;%s&rdquo;' % esc(t)


def _len_class(t):
    n = len(t)
    return 's' if n <= 170 else 'm' if n <= 360 else 'l' if n <= 640 else 'xl'


ICON_PREV = '&#8249;'
ICON_NEXT = '&#8250;'
ICON_PAUSE = ('<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" focusable="false"><rect x="3" y="2" width="3.4" height="12" rx="1" fill="currentColor"/>'
              '<rect x="9.6" y="2" width="3.4" height="12" rx="1" fill="currentColor"/></svg>')


def hero_verse():
    """The rotating scripture in the home hero: all 101 in order, each for a time set by its length, two minutes at most (tools/src/hundred.js)."""
    first = ITEMS[0]
    data = {'c': ['%s &middot; %s' % (ROMAN[c['n'] - 1], c['title']) for c in CATS],
            'v': [[i['n'], i['ref'], i['text'], CAT[i['cat']]['n'] - 1] for i in ITEMS]}
    js = json.dumps(data, ensure_ascii=False).replace('</', '<\\/').replace('&middot;', '\u00b7')
    return f'''<figure class="hero-verse hv-100" id="heroVerse" role="group" aria-roledescription="carousel" aria-label="The 100 Scriptures, King James Version">
      <span class="hv-k" id="hvCat">{cat_label(first)}</span>
      <div class="hv-stage" id="hvStage"><blockquote class="hero-quote" id="hvText" translate="no" lang="en" data-len="{_len_class(first['text'])}">{_q(first['text'])}</blockquote></div>
      <figcaption class="hv-ref"><cite id="hvRef">{esc(first['ref'])}</cite> <span class="hv-kjv">KJV</span><span class="sr-only" id="hvPos">, scripture 1 of {len(ITEMS)}</span></figcaption>
      <div class="hv-ctl" hidden><button type="button" class="hv-btn" id="hvPrev" aria-label="Previous scripture">{ICON_PREV}</button><button type="button" class="hv-btn" id="hvPause" aria-label="Pause the scriptures" aria-pressed="false">{ICON_PAUSE}</button><button type="button" class="hv-btn" id="hvNext" aria-label="Next scripture">{ICON_NEXT}</button><span class="hv-bar" aria-hidden="true"><i id="hvBar"></i></span></div>
      <div class="hv-act" hidden><button type="button" class="hv-link" id="hvCopy">Copy</button><span class="hv-dot" aria-hidden="true">&middot;</span><button type="button" class="hv-link" id="hvShare">Share</button><span class="hv-dot" aria-hidden="true">&middot;</span><a class="hv-link" id="hvAll" href="{PAGE}#s-1">Explore the collection</a><span class="hv-say" id="hvSay" role="status" aria-live="polite"></span></div>
      <script type="application/json" id="hvData">{js}</script>
    </figure>'''


def foundation(level='h2', extra=''):
    """Romans 12:2, permanent and never rotating. The same entry is number 11 in the collection."""
    f = FOUNDATION
    return f'''<section class="foundation{extra}" id="foundation" aria-labelledby="fd-h">
  <div class="wrap fd-wrap">
    <{level} class="fd-h" id="fd-h">The Foundational Scripture of Soul &amp; Reason</{level}>
    <p class="fd-ref"><span>Romans 12:2</span> <span class="fd-sep" aria-hidden="true">&mdash;</span> <span>KJV</span></p>
    <blockquote class="fd-text" translate="no" lang="en">{_q(f['text'])}</blockquote>
    <p class="fd-more"><a href="{PAGE}#s-{f['n']}">Its place in the 100 Scriptures</a></p>
  </div>
</section>
'''


def build_library(page_head, DIV):
    chips = None   # no theme buttons at the top: each theme heads its own section
    out = [page_head('hundred', 'THE 100 SCRIPTURES', 'Scripture for the <span class="accent">soul and the mind</span>.',
                     'Passages in ten themes, from the nature of the human soul to eternity, each quoted in full from the King James Version. Search for a word, a book, a reference or a theme.', chips)]
    out.append(foundation('h2', ' fd-compact'))
    out.append('<section class="belong tight" id="hd-tools"><div class="wrap sc-tools"><label class="sc-find"><span class="sr-only">Search the 100 Scriptures</span>'
               '<input type="search" id="hdFind" placeholder="Search a word, a book, a reference or a theme (for example: wisdom, Proverbs, 12:2)" autocomplete="off" aria-controls="hdList" aria-describedby="hdCount"></label>'
               '<p class="sp-fine" id="hdCount" role="status" aria-live="polite">%d passages</p>'
               '<p class="sp-fine">Text: %s. Verse numbers are left out so each passage reads as it flows. Looking for more? <a href="scriptures.html">The 300 Scriptures</a> gathers three hundred passages by theme.</p></div></section>' % (len(ITEMS), esc(DATA['label'])))
    lists = []
    for c in CATS:
        cards = []
        for i in (x for x in ITEMS if x['cat'] == c['id']):
            hay = esc(' '.join([i['ref'], i['ref'].replace('\u2013', '-'), i['book'], c['title'], i['text']]).lower())
            cards.append('<article class="sc-card hd-card%s" id="s-%d" data-n="%d" data-h="%s"><header><span class="sc-n">%d</span><h3>%s</h3></header>'
                         '<p class="hd-cat">%s</p><blockquote class="sc-text" translate="no" lang="en">%s</blockquote>'
                         '<div class="hd-act"><button type="button" class="hd-btn" data-hd-copy aria-label="Copy %s">Copy</button><button type="button" class="hd-btn" data-hd-share aria-label="Share %s">Share</button><span class="hd-say" role="status" aria-live="polite"></span></div></article>'
                         % (' sc-long' if len(i['text']) > 420 else '', i['n'], i['n'], hay, i['n'], esc(i['ref']), cat_label(i), esc(i['text']), esc(i['ref']), esc(i['ref'])))
        lists.append('<section class="belong tight sc-sec hd-sec" id="%s" aria-labelledby="%s-h"><div class="wrap"><div class="eyebrow">Theme %s</div><h2 id="%s-h">%s</h2><div class="sc-list">%s</div></div></section>'
                     % (c['id'], c['id'], ROMAN[c['n'] - 1], c['id'], esc(c['title']), ''.join(cards)))
    out.append('<div id="hdList">' + DIV.join(lists) + '</div>')
    out.append('<section class="belong tight"><div class="wrap"><p class="sp-fine" id="hdNone" hidden>Nothing matches that search. Try a shorter word, or a book name such as Psalm.</p></div></section>')
    return '<main id="main">' + DIV.join(out) + '</main>\n'
