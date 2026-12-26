#!/usr/bin/env python3
"""Builds the multi-page Soul and Reason site into ../public from tools/src.
Run:  python3 tools/build_site.py
"""
import subprocess
import re, os, sys, json, shutil
import hundred as H100   # the 100 Scriptures: one data source for the home carousel, the foundational scripture and the library
CREDIT_HTML = '''<p class="footer-credit" translate="no"><span class="fcr-seal" aria-hidden="true"><svg viewBox="0 0 64 64" focusable="false"><circle class="fcr-circ" cx="32" cy="32" r="30"/><circle class="fcr-circ" cx="32" cy="32" r="17.5"/><g class="fcr-ring"><defs><path id="crArc" d="M32 32m-23.5 0a23.5 23.5 0 1 1 47 0a23.5 23.5 0 1 1 -47 0"/></defs><text><textPath href="#crArc" textLength="145" lengthAdjust="spacing">DESIGNED BY · OKECHUKWU VALENTINE · </textPath></text></g><text class="fcr-mono" x="32" y="38.5">OV</text></svg></span><span class="fcr-txt"><span class="fcr-lab">Designed by</span><em>Okechukwu Valentine</em><svg class="fcr-flo" viewBox="0 0 200 12" aria-hidden="true" focusable="false"><path d="M2 8.5C28 1.5 46 12 78 6.5S138 2 198 7"/></svg></span></p>'''
CREDIT_CSS = ''.join(l.strip() for l in open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'src', 'credit.css'), encoding='utf-8'))

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, 'src')
OUT = os.path.join(HERE, '..', 'public')
ROOT = os.path.join(HERE, '..')
SITE = os.environ.get('SITE_URL', 'https://www.soulandreason.org').rstrip('/')
# Google Analytics 4: paste the Measurement ID (looks like G-ABC123XYZ) between the quotes, or set GA_MEASUREMENT_ID when building.
# Empty = no analytics code on any page. Visitors are asked first; nothing loads until they say yes (tools/src/analytics.js).
GA_ID = (os.environ.get('GA_MEASUREMENT_ID') or '').strip().upper()
assert not GA_ID or re.fullmatch(r'G-[A-Z0-9]{4,16}', GA_ID), 'GA_MEASUREMENT_ID should look like G-ABC123XYZ'
# Google Search Console, only if you verify with the HTML-tag method: paste just the content="..." value. Not needed for DNS verification.
GSC_VERIFY = (os.environ.get('GOOGLE_SITE_VERIFICATION') or '').strip()
assert not GSC_VERIFY or re.fullmatch(r'[A-Za-z0-9_-]{10,100}', GSC_VERIFY), 'GOOGLE_SITE_VERIFICATION should be the content value only'
NO_ANALYTICS = {'space', 'admin', 'counsellor-desk', 'account'}  # private pages never load analytics

mono = open(os.path.join(SRC, 'monolith.ext.html'), encoding='utf-8').read()

# ---------------------------------------------------------------- slicing helpers
def sec(i):
    m = re.search(r'<section[^>]*\bid="%s"[^>]*>' % re.escape(i), mono)
    assert m, 'missing section ' + i
    e = mono.index('</section>', m.end())
    return mono[m.start():e + len('</section>')]

def sub(s, old, new, count=1):
    assert old in s, 'replace target not found: ' + old[:80]
    return s.replace(old, new) if count == 0 else s.replace(old, new, count)

DIV = '\n<div class="divider"></div>\n'

# ---------------------------------------------------------------- CSS / JS assets
base_css = open(os.path.join(SRC, 'site.base.css'), encoding='utf-8').read()
# remove the hero watermark rules + old nav collapse (replaced in new.css)
base_css = re.sub(r'\.emblem-watermark\{[^}]*\}', '', base_css)
base_css = base_css.replace('@media (max-width:1640px){\n    nav.links,.nav-right{display:none;}\n    .menu-toggle{display:block;}\n  }', '')
base_css = re.sub(r'@media print\{body>\*:not\(#clarity-desk\)\{display:none!important\}[^\n]*\}\s*$', '', base_css.rstrip()) + '\n'
new_css = open(os.path.join(SRC, 'new.css'), encoding='utf-8').read()
# drop the PRODUCTION NOTES comment block (obsolete)
base_css = re.sub(r'/\* =+\s*PRODUCTION NOTES.*?=+ \*/', '', base_css, flags=re.S)

# ---------------------------------------------------------------- pages registry
PAGES = {
 'index':       dict(file='index.html',       title='Soul and Reason — Where the Mind Meets the Soul', desc='Where the Mind Meets the Soul: philosophy, psychology and Scripture together, with a private Edifying Room, a reflective Clarity Desk and the book Y.O.U.'),
 'daily':       dict(file='daily.html',       title='Insights, news and carousels — Soul and Reason', desc='Today\'s reading of The Word, what is new, and every swipeable carousel with its reading series and a text version of each slide.'),
 'edifying':    dict(file='library.html', title='The Reading Room — Soul and Reason', desc='The Reading Room of Soul and Reason: reflections and essays across philosophy, psychology, metaphysics, spirituality, ethics and Scripture, with series to follow.'),
 'desk':        dict(file='clarity-desk.html', title='Clarity Desk — Soul and Reason', desc='Clarity Desk: a workspace to interrogate ideas, examine perspectives and think a question through, with guided paths written by Soul and Reason.'),
 'books':       dict(file='books.html',       title='Books — Soul and Reason', desc='Y.O.U., The Mind Declutter Codex and The Human Continuum by Okechukwu Valentine, each with a free sample.'),
 'institution': dict(file='institution.html', title='The Institution — Soul and Reason', desc='What Soul and Reason has open today, and what is planned.'),
 'about':       dict(file='about.html',       title='About — Soul and Reason', desc='The philosophy, mission and founder behind Soul and Reason: where the mind meets the soul.'),
 'join':        dict(file='join.html',         title='Join — Soul and Reason', desc='Get each new carousel in your inbox, find your place, support the work or become a partner.'),
 'space':       dict(file='space.html',       title='My Space — Soul and Reason', desc='Your private corner of Soul and Reason: saved slides, where you left off, and reflections that stay on your own device. No account needed.'),
 'tearing':     dict(file='edifying-room.html', title='The Edifying Room — Soul and Reason', desc='The Edifying Room: write privately to the Soul and Reason receiving team, for listening, reflective guidance and spiritual support.'),
 'hundred':     dict(file='the-100-scriptures.html', title='The 100 Scriptures — Soul and Reason', desc='The foundational scripture of Soul and Reason, Romans 12:2, and the 100 Scriptures: passages in ten themes from the nature of the soul to eternity, quoted in full from the King James Version, with search.'),
 'scriptures':  dict(file='scriptures.html',  title='The 300 Scriptures — Soul and Reason', desc='Three hundred passages for the formation of mind and soul, in ten themes, quoted in full from the King James Version.'),
 'account':     dict(file='account.html',     title='Your account — Soul and Reason', desc='Sign in to Soul and Reason, create an account, or reset your password.'),
 'movement':    dict(file='support-the-movement.html', title='Support the Movement — Soul and Reason', desc='Give to Soul and Reason in Bitcoin, Ether, USDT, USDC or Solana, or sponsor a programme. Every gift is checked on the public blockchain before it is counted.'),
 'legal':       dict(file='legal.html',       title='Privacy, Terms and Accessibility — Soul and Reason', desc='Plain-language privacy policy, terms of use and accessibility statement for Soul and Reason: what we collect, how we use it, and the choices you have.'),
}
NAV = [('index', 'Home'), ('subjects', 'Explore'), ('daily', 'Insights'), ('books', 'Books'), ('institution', 'Institution'), ('about', 'About'), ('join', 'Join')]

# ---------------------------------------------------------------- chrome
ICON_HEART = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 11.5 12 4l9 7.5"/><path d="M5.5 10v10h13V10"/><path d="M12 17v-5.2M9.4 14.2 12 11.6l2.6 2.6"/></svg>'
ICON_CHAT = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/></svg>'
ICON_MAIL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/></svg>'


_IN = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'src', 'intro')
# Home intro = the 2026 logo VIDEO (assets/video/logo-reveal.mp4). The About page has its own film (assets/video/about-film.mp4, December 2026). The older animated-SVG intro (stage.svg, intro.*.html) drew the previous logo and is no longer used.
INTRO_CSS = open(os.path.join(_IN, 'video.css.html'), encoding='utf-8').read()
INTRO_HTML = ('<div id="intro" aria-label="Soul and Reason" role="dialog" hidden>\n<div class="in-wait" aria-hidden="true"><span>Soul<i>and</i>Reason</span></div>\n<video muted playsinline preload="auto" aria-hidden="true"></video>\n'
              '<button type="button" class="in-skip">Skip</button>\n</div>\n' + open(os.path.join(_IN, 'video.js.html'), encoding='utf-8').read())
INTRO_PRELOAD = ("<script>(function(){try{if(sessionStorage.getItem('sr_intro')||location.hash.length>1)return;var c=navigator.connection;"
                 "if(c&&c.saveData)return;"
                 "if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;var l=document.createElement('link');l.rel='preload';l.as='video';l.type='video/mp4';"
                 "l.href='assets/video/logo-reveal.mp4';document.head.appendChild(l)}catch(e){}})();</script>")


def head(key, extra_desc=None):
    p = PAGES[key]
    url = SITE + '/' + ('' if key == 'index' else p['file'])
    t = p['title'].replace('&', '&amp;')
    d = (extra_desc or p['desc']).replace('"', '&quot;')
    ld = {"@context": "https://schema.org", "@type": "Organization", "name": "Soul and Reason", "alternateName": "Soul & Reason",
          "url": SITE + '/', "slogan": "Where the Mind Meets the Soul",
          "description": "A Christian intellectual, educational and spiritual institution concerned with the understanding and formation of the human person.",
          "founder": {"@type": "Person", "name": "Okechukwu Valentine"},
          "@id": SITE + '/#organization', "logo": SITE + '/icon-512.png', "image": SITE + '/assets/img/og-banner.jpg',
          "email": "soulandreason2026@gmail.com",
          "sameAs": ["https://www.facebook.com/theokechukwuvalentine", "https://www.instagram.com/theokechukwuvalentine", "https://www.tiktok.com/@soulandreason2026", "https://www.youtube.com/@SoulandReason2k26"]}
    if key == 'index':  # tells Google the site's name for search results
        ld = {"@context": "https://schema.org", "@graph": [dict((k, v) for k, v in ld.items() if k != '@context'),
              {"@type": "WebSite", "@id": SITE + '/#website', "url": SITE + '/', "name": "Soul and Reason", "alternateName": ["Soul & Reason", "Soul and Reason Institution"],
               "description": "Philosophy, psychology, morality, metaphysics, spirituality and Scripture, read in relation to one another.", "inLanguage": "en", "publisher": {"@id": SITE + '/#organization'}}]}
    return f'''<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<script>(function(d){{d.classList.add('sr-js');setTimeout(function(){{if(!window.SR_REVEAL)d.classList.remove('sr-js');}},4000);}})(document.documentElement)</script>
<meta name="theme-color" content="#0B132B">
<meta name="author" content="Okechukwu Valentine">
{'<meta name="robots" content="noindex">' if key == 'scriptures' else ''}{'<meta name="robots" content="noindex,nofollow"><meta name="referrer" content="no-referrer">' if key == 'account' else ''}{f'<meta name="google-site-verification" content="{GSC_VERIFY}">' if GSC_VERIFY and key == 'index' else ''}
<link rel="manifest" href="manifest.webmanifest">
<link rel="icon" href="favicon-32.png" sizes="32x32" type="image/png">
<link rel="apple-touch-icon" href="apple-touch-icon.png">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="apple-mobile-web-app-title" content="Soul &amp; Reason">
<meta name="mobile-web-app-capable" content="yes">
<title>{t}</title>
<meta name="description" content="{d}">
<link rel="canonical" href="{url}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Soul and Reason">
<meta property="og:title" content="{t}">
<meta property="og:description" content="{d}">
<meta property="og:url" content="{url}">
<meta property="og:image" content="{SITE}/assets/img/og-banner.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="{t}">
<meta name="twitter:description" content="{d}">
<meta name="twitter:image" content="{SITE}/assets/img/og-banner.jpg">
<script type="application/ld+json">{json.dumps(ld)}</script>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,500;0,600;0,700;1,500;1,600&family=JetBrains+Mono:wght@400;500&family=Manrope:wght@400;500;600;700;800&display=swap" rel="stylesheet">
<link rel="stylesheet" href="assets/site.css">
</head>
<body data-page="{key}">
<noscript>
  <div style="background:#B22222;color:#F8F6F2;text-align:center;padding:12px 16px;font-family:system-ui,sans-serif;font-size:14px;">
    JavaScript is disabled. The site still works for reading, but search, the Clarity Desk and sign-up confirmation need JS. <a href="mailto:soulandreason2026@gmail.com" style="color:#F8F6F2;text-decoration:underline;">Email us</a> to stay in touch.
  </div>
</noscript>
<a href="#main" class="skip-link">Skip to content</a>
<div class="scroll-progress" id="scrollProgress" role="progressbar" aria-label="Reading progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><div class="scroll-progress-fill" id="scrollProgressFill"></div></div>
<a href="#top" class="back-to-top" id="backToTop" aria-label="Back to top"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5"></path><path d="M5 12l7-7 7 7"></path></svg></a>
'''

LATEST = '<div class="latest-bar" id="latestBar" role="status" hidden><a class="lb-link" id="latestLink" href="https://www.tiktok.com/@soulandreason2026" target="_blank" rel="noopener"><span class="lb-dot" aria-hidden="true"></span><strong id="latestLabel">New carousel on TikTok</strong><span id="latestText"></span><span class="lb-go">Watch &rarr;</span></a><button type="button" class="lb-x" id="latestClose" aria-label="Dismiss">&times;</button></div>\n'

PAYHIP = 'https://payhip.com/okechukwuvalentine'
SELAR = 'https://selar.com/m/okechukwu-valentine1'
SELAR_BOOK = {'codex': 'https://selar.com/wj7676m793', 'you': 'https://selar.com/7176e63066', 'hc': 'https://selar.com/13l72q622c'}
CHEV = '<svg viewBox="0 0 12 8" width="10" height="7" aria-hidden="true" focusable="false"><path d="M1 1.5l5 5 5-5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>'

def _menus():
    subj = [(f'subject-{x["id"]}.html', x['name']) for x in SUBJECTS]
    return [
        ('about', 'About', 'about.html', ['about', 'institution', 'movement'], [
            ('about.html', 'About Soul and Reason', 'Who we are and why'),
            ('about.html#philosophy', 'Our Philosophy', 'The six pillars'),
            ('about.html#about-founder', 'The Founder', 'Okechukwu Valentine'),
            ('institution.html', 'The Institution', 'What is open and what is planned'),
            ('about.html#faq', 'Questions', 'Plain answers'),
            ('support-the-movement.html', 'Support the Movement', 'Donate or sponsor a programme')]),
        ('philosophy', 'Philosophy', 'subjects.html', ['subjects'] + ['subject-' + x['id'] for x in SUBJECTS], [
            ('subjects.html', 'All six subjects', 'One conversation, six disciplines')] + [(h, n, '') for h, n in subj]),
        ('journal', 'The Journal', 'the-word.html', ['the-word', 'daily'] + ['the-word-' + _mm for _mm in ['january','february','march','april','may','june','july','august','september','october','november','december']] + ['the-word-%s-%d' % (_mm, _y) for _y in (2028, 2029) for _mm in ['january','february','march','april','may','june','july','august','september','october','november','december']] + ['read-' + i for i in ITEMS], [
            ('the-word.html', 'The Word', 'A reading for every day, from 2027 into 2029'),
            ('daily.html', 'Insights and news', 'What is new, and the reading series'),
            ('daily.html#latest-carousel', 'Carousels', 'Every swipeable series'),
            ('space.html', 'My Space', 'Your saved reading')]),
        ('books', 'Books &amp; Publications', 'books.html', ['books', 'codex', 'you', 'human-continuum'], [
            ('human-continuum.html', 'The Human Continuum', 'Understanding the whole person'),
            ('codex.html', 'The Mind Declutter Codex', 'A twelve-month journey'),
            ('you.html', 'Y.O.U.', 'Identity, purpose, potential'),
            ('books.html#in-preparation', 'In preparation', 'Titles not yet released'),
            (PAYHIP, 'The Payhip store', 'Secure checkout, instant delivery'),
            (SELAR, 'The Selar store', 'Pay in naira or by card')]),
    ]

def nav(key):
    def active(keys): return ' aria-current="page"' if key in keys else ''
    def link(h, label, ext=False):
        return f'<a href="{h}"' + (' target="_blank" rel="noopener"' if ext else '') + f'>{label}</a>'
    parts = [f'<a href="index.html"{active(["index"])}>Home</a>']
    mparts = [f'<a href="index.html"{active(["index"])}>Home</a>']
    for mid, label, href, keys, items in _menus():
        cur = active(keys)
        lis = ''.join(
            '<a role="menuitem" href="%s"%s><span class="dd-t">%s%s</span>%s</a>' % (
                h, ' target="_blank" rel="noopener"' if h.startswith('http') else '', t,
                ' <span aria-hidden="true">&#8599;</span><span class="sr-only"> (opens in a new tab)</span>' if h.startswith('http') else '',
                f'<span class="dd-d">{d}</span>' if d else '') for h, t, d in items)
        top = label.replace(' &amp; Publications', '<span class="nav-long"> &amp; Publications</span>')
        parts.append(f'<div class="dd" data-dd><a href="{href}" class="dd-top"{cur}>{top}</a><button type="button" class="dd-btn" aria-expanded="false" aria-controls="dd-{mid}" aria-label="{label.replace("&amp;","and")} menu">{CHEV}</button><div class="dd-panel" id="dd-{mid}" role="menu" aria-label="{label.replace("&amp;","and")}">{lis}</div></div>')
        mlis = ''.join('<a href="%s"%s>%s</a>' % (h, ' target="_blank" rel="noopener"' if h.startswith('http') else '', t + (' &#8599;' if h.startswith('http') else '')) for h, t, d in items)
        mparts.append(f'<details class="mp-group"><summary>{label}</summary><a href="{href}" class="mp-all"{cur}>Overview</a>{mlis}</details>')
    parts.insert(1, f'<a href="edifying-room.html"{active(["tearing"])} class="nav-room">Edifying Room</a>')
    parts.insert(2, f'<a href="clarity-desk.html"{active(["desk"])} class="nav-desk">Clarity Desk</a>')
    parts.insert(3, f'<a href="library.html"{active(["edifying"])} class="nav-read">Reading Room</a>')
    links = '\n    '.join(parts)
    mlinks = '\n    '.join(mparts)
    sup_cur = ' aria-current="page"' if key == 'tearing' else ''
    return f'''<header class="site-nav" id="siteNav">
  <a href="index.html" class="brand" aria-label="Soul and Reason, home"><img src="assets/img/brand-mark.png" alt="" width="34" height="34"><span class="brand-text"><span class="brand-name" translate="no">SOUL <em>and</em> REASON</span><span class="brand-desc">WHERE THE MIND MEETS THE SOUL</span></span></a>
  <nav class="links" aria-label="Main">
    {links}
  </nav>
  <div class="nav-right">
    <button class="nav-icon-btn" id="navSearchToggle" aria-label="Search" aria-expanded="false" aria-controls="navSearchPanel"><svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" d="M11 19a8 8 0 1 1 0-16 8 8 0 0 1 0 16zm9 2l-5.2-5.2"/></svg></button>
    <a href="account.html" class="nav-account" data-account-link{' aria-current="page"' if key == 'account' else ''}>Sign in</a>
    <div class="acct-menu" data-account-menu hidden></div>
    <a href="join.html" class="nav-support nav-explore">Explore the Movement</a>
  </div>
  <button class="menu-toggle" id="menuToggle" aria-label="Open menu" aria-expanded="false" aria-controls="mobilePanel">&#9776;</button>
</header>
<div class="nav-search-panel" id="navSearchPanel" role="search">
  <div class="wrap"><label for="navSearchInput" class="sr-only">Search Soul and Reason</label><input type="search" id="navSearchInput" placeholder="Search books, support, the institution…" autocomplete="off"><button class="nav-search-close" id="navSearchClose" aria-label="Close search">&times;</button></div>
  <div class="wrap" style="padding-top:0;"><ul id="navSearchResults" class="nav-search-results" role="listbox" aria-label="Search results" aria-live="polite"></ul></div>
</div>
<div class="mobile-panel" id="mobilePanel">
  <button class="mobile-close" id="mobileClose" aria-label="Close menu">&times;</button>
  <div class="mobile-panel-links">
    {mlinks}
    <a href="join.html" class="nav-support">Explore the Movement</a>
    <a href="edifying-room.html" class="mp-top mp-sup"{sup_cur}>Edifying Room: get support</a>
    <a href="account.html" class="mp-top mp-account" data-account-link>Sign in</a>
    <div class="mp-acct" data-account-mobile hidden></div>
    <div class="mp-sub">Quick doors</div>
    <a href="library.html" class="mp-small">The Reading Room</a>
    <a href="clarity-desk.html" class="mp-small">Clarity Desk</a>
    <a href="support-the-movement.html" class="mp-small">Support the Movement</a>
    <a href="https://payhip.com/okechukwuvalentine" class="mp-small" target="_blank" rel="noopener">Payhip store &#8599;</a>
    <a href="https://selar.com/m/okechukwu-valentine1" class="mp-small" target="_blank" rel="noopener">Selar store &#8599;</a>
    <a href="legal.html#privacy-policy" class="mp-small">Privacy</a>
  </div>
</div>
'''

ICON_BOOK = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" d="M12 6c-2-1.5-5-2-8-1.5v13c3-.5 6 0 8 1.5 2-1.500 5-2 8-1.500v-13c-3-.5-6 0-8 1.500zm0 0v13"/></svg>'

def bottombar(key):
    # The red highlight (bb-primary) marks where the visitor is. It is set here for the page being built (so it is right before any
    # script runs) and kept in step by site.js: on the support page it follows the section on screen; it also follows taps,
    # back/forward, refreshes, direct links and the account swap of the third button. Anywhere else, the Edifying Room keeps it.
    # data-bb-match: the pages (and page#section) each button stands for; without it, the button's own href decides.
    on = {'edifying': 1, 'desk': 2, 'join': 3, 'space': 3}.get(key, 0)
    def a(i, href, icon, label, match='', extra=''):
        return (f'<a href="{href}" class="{"bb-primary" if i == on else ""}"{" aria-current=\"page\"" if i == on and key in ("join", "space", "edifying", "tearing", "desk") else ""}'
                f'{f" data-bb-match=\"{match}\"" if match else ""}{extra}>{icon}<span>{label}</span></a>')
    return ('<nav class="bottombar" aria-label="Quick actions">'
            + a(0, 'edifying-room.html', ICON_HEART, 'Edifying Room', match='edifying-room')
            + a(1, 'library.html', ICON_BOOK, 'Reading Room', match='library')
            + a(2, 'clarity-desk.html', ICON_CHAT, 'Clarity Desk', match='clarity-desk')
            + a(3, 'join.html#newsletter', ICON_MAIL, 'Get updates', extra=' data-bb-account')   # signed in: My Space, or Desk for the care team (member.js)
            + '</nav>\n')

FOOTER_TPL = '''<footer id="contact" class="site-footer">
  <img class="logo-imprint" src="assets/img/logo-imprint.png" alt="" aria-hidden="true" loading="lazy" decoding="async" width="700" height="700">
  <div class="wrap">
@@NEWS@@
    <div class="ft-main">
      <div class="footer-brand ft-brand">
        <img src="assets/img/emblem.png" alt="Soul and Reason" loading="lazy" decoding="async" width="398" height="400">
        <span class="fb-word">SOUL <em>and</em> REASON</span>
        <p class="fb-state">An institution of thought and formation, Christian in its foundation, concerned with understanding the whole person.</p>
        <div class="ft-social" role="group" aria-label="Social platforms">@@SOCIAL@@</div>
        <nav class="ft-dash" aria-label="Dashboards">
          <a href="space.html" class="fd-space"><span class="fd-ic" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M6 3h12v18l-6-4-6 4z"/></svg></span><span class="fd-txt"><span class="fd-t">My Space</span><span class="fd-s">Your saved reading and reflections</span></span></a>
          <a href="counsellor-desk.html" class="fd-desk"><span class="fd-ic" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4 14v-2a8 8 0 0 1 16 0v2"/><rect x="3" y="14" width="4" height="6" rx="1.5"/><rect x="17" y="14" width="4" height="6" rx="1.5"/><path d="M19 20c0 1.5-2 2-5 2"/></svg></span><span class="fd-txt"><span class="fd-t">Counsellor desk <span class="fd-tag">Care team</span></span><span class="fd-s">For counsellors only &middot; sign in</span></span></a>
        </nav>
      </div>
      <nav class="ft-cols" aria-label="Footer">
      <details class="footer-col" open>
        <summary><h4 role="heading" aria-level="2">Explore</h4></summary>
        <a href="index.html">Home</a>
        <a href="about.html">About Us</a>
        <a href="about.html#philosophy">Our Philosophy</a>
        <a href="the-word.html">The Journal</a>
        <a href="books.html">Books &amp; Publications</a>
      </details>
      <details class="footer-col" open>
        <summary><h4 role="heading" aria-level="2">Discover</h4></summary>
        <a href="subjects.html">The six subjects</a>
        <a href="the-word.html">The Word, daily</a>
        <a href="daily.html#latest-carousel">Carousels</a>
        <a href="https://payhip.com/okechukwuvalentine" target="_blank" rel="noopener">The Payhip store<span class="sr-only"> (opens in a new tab)</span> &#8599;</a>
        <a href="https://selar.com/m/okechukwu-valentine1" target="_blank" rel="noopener">The Selar store<span class="sr-only"> (opens in a new tab)</span> &#8599;</a>
      </details>
      <details class="footer-col" open>
        <summary><h4 role="heading" aria-level="2">Connect</h4></summary>
        <a href="library.html">The Reading Room</a>
        <a href="clarity-desk.html">Clarity Desk</a>
        <a href="edifying-room.html">The Edifying Room: get support</a>
        <a href="join.html">Join the movement</a>
        <a href="support-the-movement.html">Support the Movement</a>
        <a href="mailto:soulandreason2026@gmail.com?subject=Soul%20and%20Reason%20Edifying%20Room&amp;body=Hello%20there%2C%20I%27m%20reaching%20out%20to%20you%20from%20Soul%20and%20Reason%20Edifying%20Room">Email Us</a>
        <a href="https://wa.me/2348039776450?text=Hello%20there%2C%20I%27m%20reaching%20out%20to%20you%20from%20Soul%20and%20Reason%20Edifying%20Room" target="_blank" rel="noopener">WhatsApp</a>
        <a href="https://www.tiktok.com/@soulandreason2026" target="_blank" rel="noopener">Follow on TikTok</a>
        <a href="https://www.youtube.com/@SoulandReason2k26" target="_blank" rel="noopener">Watch on YouTube</a>
      </details>
      <details class="footer-col" open>
        <summary><h4 role="heading" aria-level="2">Legal</h4></summary>
        <a href="legal.html#privacy-policy">Privacy Policy</a>
        <a href="legal.html#terms">Terms of Service</a>
        <a href="legal.html#accessibility-statement">Accessibility Statement</a>
        <a href="legal.html#legal-notice">Legal Notice</a>@@ANCHOICE@@
      </details>
      </nav>
    </div>
    <div class="footer-commit">
      <h4 role="heading" aria-level="2">Our commitments</h4>
      <ul class="fc-tiles">
        <li><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg><span>Private by design</span></li>
        <li><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><circle cx="12" cy="12" r="8"/><path d="M5.5 5.5l13 13"/></svg><span>No ads, no tracking cookies</span></li>
        <li><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><circle cx="12" cy="5" r="2"/><path d="M5 9h14M12 9v6m-3 5l3-5 3 5"/></svg><span>Built for accessibility</span></li>
        <li><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M4 5h6a2 2 0 0 1 2 2v12a2 2 0 0 0-2-2H4zM20 5h-6a2 2 0 0 0-2 2v12a2 2 0 0 1 2-2h6z"/></svg><span>Scripture: KJV, public domain</span></li>
        <li><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.600-7 10-7 10z"/></svg><span>A real person reads every request</span></li>
      </ul>
      <p class="fc-note">We protect your words and keep them private. <a href="legal.html#privacy-policy">How we do it</a></p>
    </div>
    <div class="ft-bottom">
      <p class="ft-copy">&copy; <span data-year>2026</span> Soul and Reason. All Rights Reserved.</p>
      @@CREDIT@@
    </div>
  </div>
</footer>
<script>(function(){try{if(window.matchMedia('(max-width:820px)').matches){document.querySelectorAll('footer details.footer-col').forEach(function(d){d.removeAttribute('open')})}}catch(e){}})();</script>
'''
NEWS = '''<section class="ft-news" id="signup-bar" aria-labelledby="ft-news-h" data-signup-scope data-lists="carousel,letter">
      <div class="ftn-copy"><p class="ftn-eyebrow">THE LETTER</p><h2 id="ft-news-h">Thoughts Worth Keeping.</h2><p>Receive carefully considered ideas on life, the mind, the soul and the human experience.</p></div>
      <div class="ftn-form">
        <form class="news-form" data-signup novalidate>
          <label class="sr-only" for="ftEmail">Email address</label>
          <input id="ftEmail" type="email" name="email" placeholder="Your email address" required autocomplete="email" inputmode="email" maxlength="254">
          <button type="submit">Subscribe</button>
          <div class="news-hp" aria-hidden="true"><label>Leave this empty <input type="text" name="website" tabindex="-1" autocomplete="off"></label></div>
        </form>
        <div class="news-note" role="status" aria-live="polite"></div>
        <p class="news-fine"><strong>No account needed.</strong> New carousels and our letter, now and then. Never shared, and you can stop any time. Want The Word each morning? <a href="join.html#newsletter">Choose it here</a>. <a href="legal.html#privacy-policy" data-open="privacy-policy">Privacy notice</a></p>
      </div>
    </section>'''
FOOTER = FOOTER_TPL.replace('@@NEWS@@', NEWS)
_f = mono[mono.index('<footer id="contact"'):]
_s = _f.index('<div style="display:flex;gap:16px;align-items:center;">') + len('<div style="display:flex;gap:16px;align-items:center;">')
_e = _f.index('</div>', _s)
_soc = _f[_s:_e].strip('\\n').replace('tiktok.com/@soulandreason"','tiktok.com/@soulandreason2026"')
_soc = re.sub(r' style="[^"]*"', '', _soc)
_yt = ('<a href="https://www.youtube.com/@SoulandReason2k26" target="_blank" rel="noopener" aria-label="Soul and Reason on YouTube">'
       '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.6 12 3.6 12 3.6s-7.5 0-9.4.5A3 3 0 0 0 .5 6.2 31 31 0 0 0 0 12a31 31 0 0 0 .5 5.8 3 3 0 0 0 2.1 2.1c1.9.5 9.4.5 9.4.5s7.5 0 9.4-.5a3 3 0 0 0 2.1-2.1A31 31 0 0 0 24 12a31 31 0 0 0-.5-5.8zM9.6 15.6V8.4l6.3 3.6-6.3 3.6z"/></svg></a>')
_i = _soc.index('<a href="https://www.instagram.com')
_soc = _soc[:_i] + _yt + '\n        ' + _soc[_i:]  # after TikTok
FOOTER_TPL = FOOTER_TPL.replace('@@SOCIAL@@', _soc).replace('@@CREDIT@@', CREDIT_HTML).replace('@@ANCHOICE@@', ('\n        <a href="legal.html#privacy-policy" data-analytics-choice hidden>Analytics choice</a>' if GA_ID else ''))
FOOTER = FOOTER_TPL.replace('@@NEWS@@', NEWS)
def footer(k):
    return FOOTER_TPL.replace('@@NEWS@@', '' if (k == 'join' or k.startswith('the-word')) else NEWS)

FAB = '<a href="edifying-room.html" id="trFab" class="tr-fab" aria-haspopup="dialog"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/></svg><span>Talk to someone</span></a>\n'

def tail(key, scripts=()):
    s = FAB + '<script defer src="assets/site.js"></script>\n<script defer src="assets/member.js"></script>\n<script defer src="assets/tearing-room.js"></script>\n<script defer src="assets/depth.js"></script>\n<script defer src="assets/campaign.js"></script>\n'
    for x in scripts:
        s += f'<script defer src="assets/{x}"></script>\n'
    # Cookieless, first-party page-view counts (Vercel Web Analytics). Does nothing off Vercel.
    s += '<script>window.va=window.va||function(){(window.vaq=window.vaq||[]).push(arguments);};</script>\n<script defer src="/_vercel/insights/script.js"></script>\n'
    if GA_ID and key not in NO_ANALYTICS:
        s += f'<script defer src="assets/analytics.js" data-ga="{GA_ID}"></script>\n'
    return '</body>\n</html>\n'.replace('</body>', s + '</body>')

def page_head(key, eyebrow, h1, lede, chips=None):
    c = ''
    if chips:
        c = '<nav class="subnav" aria-label="On this page">' + ''.join(f'<a href="#{i}">{t}</a>' for i, t in chips) + '</nav>'
    return f'''<section class="page-head" id="top" tabindex="-1">
  <div class="wrap">
    <div class="eyebrow">{eyebrow}</div>
    <h1>{h1}</h1>
    <p class="lede">{lede}</p>
    {c}
  </div>
</section>
'''

def signup_bar(lists='carousel', title='Get each new carousel in your inbox.', sub='One email when a new carousel is published. Nothing else unless you ask.'):
    return f'''<section class="signup-bar" id="signup-bar" aria-label="Email updates" data-signup-scope data-lists="{lists}">
  <div class="wrap">
    <div><h2>{title}</h2><p class="sb-sub">{sub}</p></div>
    <div class="sb-form">
      <form class="news-form" data-signup novalidate>
        <input type="email" name="email" placeholder="Your email address" required aria-label="Email address" autocomplete="email" inputmode="email" maxlength="254">
        <button type="submit">Sign me up</button>
        <div class="news-hp" aria-hidden="true"><label>Leave this empty <input type="text" name="website" tabindex="-1" autocomplete="off"></label></div>
      </form>
      <div class="news-note" role="status" aria-live="polite"></div>
      <p class="news-fine"><strong>No account needed.</strong> By subscribing you agree to receive these emails. Unsubscribe any time. <a href="legal.html#privacy-policy" data-open="privacy-policy">Privacy notice</a></p>
    </div>
  </div>
</section>
'''

# ---------------------------------------------------------------- shared section builders
def newsletter_full():
    s = sec('newsletter')
    s = sub(s, '<section class="newsletter" id="newsletter" aria-labelledby="news-title">', '<section class="newsletter" id="newsletter" aria-labelledby="news-title" data-signup-scope>')
    s = sub(s, '<form class="news-form" id="newsForm" novalidate>', '<form class="news-form" id="newsForm" data-signup novalidate>')
    return s

def inprep(title, sub_text, items, sid='in-preparation', eyebrow='IN PREPARATION'):
    cards = ''.join(f'<div class="ip"><h3>{t}</h3>' + (f'<p>{d}</p>' if d else '') + '</div>' for t, d in items)
    return f'''<section class="belong tight" id="{sid}" style="background:var(--navy-raised);">
  <div class="wrap">
    <div class="section-head reveal" style="margin-bottom:28px;">
      <div class="eyebrow">{eyebrow}</div>
      <h2>{title}</h2>
    </div>
    <p class="inprep-sub reveal">{sub_text}</p>
    <div class="inprep reveal">{cards}</div>
  </div>
</section>'''

def latest_card():
    return '''<section class="latest-card" id="latest-card" hidden>
  <div class="wrap"><a class="lc" id="latestCardLink" href="https://www.tiktok.com/@soulandreason2026" target="_blank" rel="noopener">
    <span class="lc-badge">New</span><span class="lc-copy"><strong id="latestCardTitle">New carousel on TikTok</strong><span id="latestCardText">A new Soul and Reason carousel is out now.</span></span><span class="lc-go">Watch on TikTok &rarr;</span>
  </a></div>
</section>
'''


TIKTOK = 'https://www.tiktok.com/@soulandreason2026'
ICON_TT = '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M16.6 2h-3.2v13.2a2.9 2.9 0 1 1-2.9-2.9c.3 0 .6 0 .8.1V9.1a6.1 6.1 0 1 0 5.3 6V8.5a7.6 7.6 0 0 0 4.4 1.4V6.7a4.4 4.4 0 0 1-4.4-4.7z"/></svg>'
CAROUSELS = [
 dict(id='the-plunder-greed', tab='The Plunder: Part 4', ratio='portrait', title='When greed plunders the family.', blurb='The Plunder, part four: inheritance, covetousness and justice. What happens to a family when the fight is over what a loved one left behind? An eight-slide reflection on Luke 12 and Genesis 13.', slides=[
  ('Slide 1: The Plunder, part four. When greed plunders the family.', 'When greed plunders the family. Some families lose their loved ones twice: first to the grave, then to the war over what they left behind.'),
  ('Slide 2: They gathered to divide the property. Then they divided the family.', 'They gathered to divide the property. Then they divided the family. A house becomes a battlefield. Land becomes a reason to stop speaking. An inheritance becomes evidence of who was loved more. People who once shared meals begin consulting lawyers against one another. And suddenly, the question is no longer, “How do we honour what we inherited?” It becomes, “How much can I get before someone else takes it?”'),
  ('Slide 3: A man came to Jesus with an inheritance dispute. Luke 12:13 to 15.', 'A man came to Jesus with an inheritance dispute. “Master, speak to my brother, that he divide the inheritance with me.” Jesus did not allow the conversation to remain merely about who deserved what. He confronted the deeper danger: “Take heed, and beware of covetousness: for a man’s life consisteth not in the abundance of the things which he possesseth.” Luke 12:13–15 (KJV). The dispute concerned an inheritance. Jesus addressed the heart.'),
  ('Slide 4: Not every fight over property is greed.', 'Not every fight over property is greed. Sometimes, people are denied what is rightfully theirs. Sometimes, a relative exploits the vulnerable. Sometimes, an inheritance is distributed unjustly, and legal intervention is necessary. Justice matters. But there is a difference between pursuing what is right and allowing the desire to possess more to consume your conscience. The question is not whether you should stand up for what is yours. It is what you are becoming in the process.'),
  ('Slide 5: When money becomes more valuable than people, every relationship has a price. 1 Timothy 6:10.', 'When money becomes more valuable than people, every relationship has a price. The sibling you once defended becomes your competitor. The parent you should honour becomes a means to an inheritance. The relative you once loved becomes an obstacle. Old grievances are reopened. New accusations are invented. Private weaknesses become weapons. And even when someone finally wins the property dispute, the family may be left with wounds that money cannot settle. “For the love of money is the root of all evil…” 1 Timothy 6:10 (KJV). The warning is not that money itself is evil. It is that disordered love can make money a master.'),
  ('Slide 6: If your loved one could see what their death has done to you, what would they recognise?', 'If your loved one could see what their death has done to you, what would they recognise? Would they see the person they raised? The sibling they shared childhood with? The relative who once offered help without calculating the return? Or would they see a stranger willing to destroy every remaining bond to secure a larger share? Grief can make inheritance disputes even more painful. Not every family can reconcile, and not every dispute should be settled through sentimental compromise. But no possession should exempt us from examining our own conduct.'),
  ('Slide 7: Pursue justice. Refuse covetousness. Protect what is still worth saving. Genesis 13:5 to 12.', 'Pursue justice. Refuse covetousness. Protect what is still worth saving. Document what belongs to whom. Seek fair, lawful resolution. Do not reward exploitation simply to keep the peace. Do not use family loyalty to silence someone who has been cheated. And where reconciliation is possible and safe, do not let pride prevent an honest conversation. Abraham gave Lot the opportunity to choose the land he wanted rather than allow their conflict to consume their relationship. Read Genesis 13:5–12. Sometimes wisdom knows what to defend. Sometimes wisdom knows what not to fight over.'),
  ('Slide 8: An inheritance should not become the funeral of a family. Soul and Reason, where the mind meets the soul.', 'An inheritance should not become the funeral of a family. Property can be divided. Money can be spent. Land can be sold. But the years spent loving one another cannot simply be repurchased. Do what is right. Demand fairness where necessary. Establish boundaries where needed. But examine the price you are willing to pay for possession. Do not inherit a house and lose your humanity trying to own it. Soul and Reason: where the mind meets the soul.'),
 ]),
 dict(id='space', tab='Space', title='Space.', blurb='What does it mean for something to occupy space? Whether space is a container or a relationship, substantivalism and relationalism, Plato to Einstein, how space shapes experience, and what 1 Kings 8:27 and Jeremiah 23:24 say about the Creator. A nine-slide reflection.', slides=[
  ('Slide 1, the hook: Everything you can touch occupies space, but what exactly is space?', 'The hook. The Nature of Reality. Space: what does it mean for something to occupy space? Everything you can touch occupies space. But what exactly is space? You occupy it. Objects exist within it. Planets move through it. Even the universe is described in spatial dimensions. But consider this: is space an actual feature of reality, or is it simply the framework through which we understand the position and relationship of things?'),
  ('Slide 2, the question: does space exist independently of the things within it?', 'The question. Does space exist independently of the things within it? Imagine a universe without planets, stars, matter or living organisms. Would space still exist? Would there still be distance between places if nothing occupied those places? Is space something that exists on its own, or does it exist only because objects have spatial relationships? This is one of metaphysics’ enduring questions.'),
  ('Slide 3, the foundation: what do we mean by space?', 'The foundation. What do we mean by space? Space is commonly understood as the dimension or framework within which objects have position, distance, direction, size and spatial relationships. We use it to distinguish: here from there, near from far, inside from outside, above from below, one location from another. Yet describing how we use space does not fully explain what space actually is. The measurement of space and the nature of space are two different questions.'),
  ('Slide 4, the exploration: is space a container or a relationship?', 'The exploration. Is space a container or a relationship? Two major philosophical positions offer different explanations. Substantivalism: space exists independently of the objects within it. It is something like a framework or container in which physical events occur. Relationalism: space does not exist independently of objects. It emerges from the spatial relationships between things. Consider an empty room. Does the room possess space even when nobody is inside it? The substantivalist may answer yes. The relationalist may question whether space can be separated from the relationships between physical things. The disagreement is not about whether we experience space, but about what makes space real.'),
  ('Slide 5, the perspectives: Plato, Aristotle, Newton, Leibniz and Einstein on space.', 'The perspectives. How have thinkers understood space? Plato: in his philosophical reflections on the cosmos, considered the receptacle or chōra as a difficult concept associated with the coming-to-be of physical things. Aristotle: understood place in relation to the boundaries of surrounding bodies, rather than as an independent empty container. Isaac Newton: defended the idea of absolute space, existing independently of material objects. Gottfried Leibniz: argued that space is relational, expressing the order of coexistence among things. Albert Einstein: through general relativity, showed that space and time are interconnected and that spacetime geometry is influenced by matter and energy. These perspectives reveal that space is more philosophically complex than the distance between two objects.'),
  ('Slide 6, the human connection: space shapes how we experience existence.', 'The human connection. Space shapes how we experience existence. Our lives unfold through spatial relationships. We distinguish personal space from public space, home from unfamiliar territory, closeness from distance and boundaries from openness. Space also influences how we relate to the world. But there is a deeper distinction: physical distance does not always determine emotional distance. Two people can occupy the same room and remain worlds apart. Others can be separated by continents yet maintain profound connections. Space describes where things are. It does not necessarily explain how connected they are.'),
  ('Slide 7, the biblical dimension: 1 Kings 8:27 and Jeremiah 23:24 (KJV), the Creator and the question of space.', 'The biblical dimension. The Creator and the question of space. 1 Kings 8:27 (KJV): “But will God indeed dwell on the earth? behold, the heaven and heaven of heavens cannot contain thee; how much less this house that I have builded?” Jeremiah 23:24 (KJV): “Can any hide himself in secret places that I shall not see him? saith the LORD. Do not I fill heaven and earth? saith the LORD.” These passages present a theological understanding of God’s relationship with space. God is not portrayed as a physical object confined by spatial boundaries or architectural structures. This invites a profound reflection: if the Creator is not contained by creation, can the nature of divine existence be understood through the same spatial categories we use to understand physical objects?'),
  ('Slide 8, the reflection: can there be existence without space?', 'The reflection. Can there be existence without space? Physical objects appear to occupy space, but what about abstract concepts, mathematical truths, consciousness or spiritual existence? Must everything that exists have a physical location? Or are there different ways of existing that cannot be adequately described through spatial dimensions? These questions challenge us to distinguish physical existence from existence in its broader philosophical sense. Not everything that is real must necessarily be a physical object.'),
  ('Slide 9, the closing thought: space may be the framework, but its own existence remains a question worth exploring.', 'The closing thought. Space may be the framework within which physical existence unfolds, but its own existence remains a question worth exploring. We understand the world through position, distance, boundaries and dimensions. Yet the deeper question is not merely where things exist. It is what makes spatial existence possible in the first place. Soul and Reason. Where the mind meets the soul.'),
 ]),
 dict(id='reality', tab='Reality', title='Reality.', blurb='Is everything what it appears to be? Appearance and reality, why perception is not knowledge, Plato, Kant and Descartes, how interpretation shapes judgment, and what 1 Samuel 16:7 says about outward appearance and the heart. A nine-slide reflection.', slides=[
  ('Slide 1, the hook: Reality, is everything what it appears to be? A metaphysical exploration of appearance, perception and truth.', 'The hook. Reality: is everything what it appears to be? A metaphysical exploration of appearance, perception and truth. What if everything you perceive is not exactly what it appears to be? What if your eyes reveal only a fraction of reality, your mind interprets what you see, and your understanding is shaped by things you may not even recognise? Can you trust your perception of reality?'),
  ('Slide 2, the question: appearances can deceive.', 'The question. We often assume that seeing something is enough to establish what it is. But appearances can deceive. A straight stick appears bent when placed in water. The sun appears to move across the sky, yet the Earth’s rotation explains this apparent movement. If appearances can misrepresent reality, how do we distinguish what something seems to be from what it actually is?'),
  ('Slide 3, the foundation: reality and appearance are not necessarily identical.', 'The foundation. Reality and appearance are not necessarily identical. Appearance concerns how something presents itself to an observer. Reality concerns what something actually is, whether or not its true nature is immediately accessible to perception. In metaphysics, this distinction raises a fundamental question: does reality exist independently of how we experience it?'),
  ('Slide 4, the exploration: perception is not the same as knowledge.', 'The exploration. Perception is not the same as knowledge. Your senses receive information from the environment, but your brain processes, organises and interprets that information. Your experiences, expectations, emotions and existing beliefs can influence how you interpret what you encounter. This means that two people can experience the same event yet understand it differently. The experience may be shared, but the interpretation may not be.'),
  ('Slide 5, the perspectives: Plato, Kant and Descartes on appearance and reality.', 'The perspectives. Philosophers have approached the relationship between appearance and reality differently. Plato, through his Allegory of the Cave, illustrated how people may mistake limited appearances for the fullness of reality. Immanuel Kant distinguished between phenomena (things as they appear to us) and noumena (things as they may be in themselves). René Descartes questioned the reliability of sensory experience and explored whether anything could be known with absolute certainty. Their approaches challenge us to examine the relationship between what we perceive and what actually exists.'),
  ('Slide 6, the human connection: how easily human perception influences judgment.', 'The human connection. Consider how easily human perception influences judgment. You may interpret someone’s silence as arrogance when they are simply processing their thoughts. You may mistake confidence for competence, familiarity for truth or popularity for credibility. Sometimes, the problem is not what we encounter but the meaning we assign to it. Learning to distinguish observation from interpretation is an important step towards intellectual maturity.'),
  ('Slide 7, the biblical dimension: 1 Samuel 16:7 (KJV), man looks on the outward appearance, the LORD on the heart.', 'The biblical dimension. 1 Samuel 16:7 (KJV): “For man looketh on the outward appearance, but the LORD looketh on the heart.” The biblical perspective draws attention to the limitations of outward observation. Human beings often evaluate what is visible, while God possesses knowledge beyond external appearances. This reminds us that what is immediately observable does not necessarily reveal the complete nature of a person or situation.'),
  ('Slide 8, the reflection: How much of what you call reality have you genuinely examined?', 'The reflection. If your perception can be influenced, your interpretation can be mistaken, and your understanding can be incomplete: how much of what you call reality have you genuinely examined? Are you responding to what is actually happening, or to what you have assumed is happening? Perhaps intellectual maturity begins when we become willing to question our own interpretations.'),
  ('Slide 9, the closing thought: the pursuit of truth requires the discipline to discern.', 'The closing thought. Not everything that appears real is exactly as it seems. And not everything that is real must immediately appear as we expect. The pursuit of truth requires more than the ability to see; it requires the discipline to discern.'),
 ]),
 dict(id='consciousness', tab='Consciousness', title='Consciousness.', blurb='What makes you aware that you exist? The hard problem of consciousness, phenomenal, access and self-consciousness, Descartes, Nagel and Chalmers, physicalism and idealism, the capacity to examine your own experience, and what 1 Corinthians 2:11 and Proverbs 20:27 say about the inward life. A nine-slide reflection.', slides=[
  ('Slide 1, the hook: Consciousness, what makes you aware that you exist?', 'The hook. Consciousness: what makes you aware that you exist? A metaphysical exploration of awareness, experience and the human mind. You can see, hear, think, remember and feel. But have you ever wondered what makes you aware that you are doing all these things? Your brain processes information, your body responds to stimuli, and your mind engages with the world. Yet there is something remarkably profound about the fact that you experience being you. Why is there something it feels like to be alive?'),
  ('Slide 2, the question: who, or what, is experiencing these things?', 'The question. Consider this: you can observe your body, examine your thoughts and reflect on your emotions. But who, or what, is experiencing these things? Is consciousness simply the activity of the brain? Is it an emergent property of complex biological processes? Or does consciousness reveal something more fundamental about the nature of reality? This remains one of the deepest unresolved questions in philosophy and cognitive science.'),
  ('Slide 3, the foundation: consciousness is the condition of having subjective experience or awareness.', 'The foundation. Consciousness is the condition of having subjective experience or awareness. It includes being aware of your surroundings, experiencing emotions, recognising sensations and having thoughts. Philosophers often distinguish between phenomenal consciousness, the subjective experience of what it feels like to see, hear, feel or think; access consciousness, information being available for reasoning, decision-making, memory and action; and self-consciousness, the capacity to recognise oneself as an individual experiencing the world. Consciousness is not merely the processing of information; it also raises the question of subjective experience.'),
  ('Slide 4, the exploration: the hard problem of consciousness.', 'The exploration. The hard problem of consciousness: why should physical processes in the brain produce subjective experience? Science can investigate neural activity associated with seeing colours, experiencing pain and recognising faces. However, explaining the mechanisms involved does not automatically settle why those processes are accompanied by subjective experience. This philosophical difficulty is famously described as the hard problem of consciousness, a term associated with philosopher David Chalmers. The question is not simply how the brain works, but why its activity is experienced from a first-person perspective.'),
  ('Slide 5, the perspectives: Descartes, Nagel, Chalmers, physicalism and idealism.', 'The perspectives. Different philosophical traditions offer competing explanations of consciousness. René Descartes distinguished between the thinking mind and extended physical matter, advancing a form of mind-body dualism. Thomas Nagel emphasised the subjective character of conscious experience, famously asking what it is like to be a bat. David Chalmers distinguished the hard problem of consciousness from the easier problems of explaining cognitive functions. Physicalism holds that consciousness is ultimately physical or wholly dependent on physical processes. Idealism treats mind or consciousness as fundamental to reality rather than merely a product of matter. These positions demonstrate that consciousness remains an active philosophical and scientific investigation.'),
  ('Slide 6, the human connection: you are capable of examining your own experiences.', 'The human connection. You do not merely experience the world; you are also capable of examining your own experiences. You can question your thoughts. You can recognise your emotions. You can reflect on your decisions. You can become aware of your own patterns of behaviour and deliberately reconsider them. This capacity for self-reflection contributes to human learning, responsibility and personal development. However, being conscious of your thoughts does not mean that you always understand why you think or behave as you do. Self-awareness is the beginning of self-examination, not proof of complete self-knowledge.'),
  ('Slide 7, the biblical dimension: 1 Corinthians 2:11 and Proverbs 20:27 (KJV).', 'The biblical dimension. 1 Corinthians 2:11 (KJV): “For what man knoweth the things of a man, save the spirit of man which is in him? even so the things of God knoweth no man, but the Spirit of God.” The biblical perspective recognises an inward dimension of human existence and distinguishes human understanding from divine knowledge. Proverbs 20:27 (KJV) further declares: “The spirit of man is the candle of the LORD, searching all the inward parts of the belly.” These passages invite reflection on the inward life of the human being, including the relationship between spirit, understanding and self-examination. They provide a theological perspective on human inwardness without independently resolving the scientific mechanisms or philosophical hard problem of consciousness.'),
  ('Slide 8, the reflection: how does physical activity become subjective awareness?', 'The reflection. If your brain is involved in everything you experience, how does physical activity become subjective awareness? Can consciousness be completely explained through biological processes? Is self-awareness simply a sophisticated function of the brain, or does it point towards a deeper dimension of existence? And perhaps the most personal question: how well do you understand the very consciousness through which you experience your life?'),
  ('Slide 9, the closing thought: the experience of being conscious remains one of the most profound mysteries of existence.', 'The closing thought. You can study the brain, examine behaviour and investigate the mechanisms of perception. But the experience of being conscious remains one of the most profound mysteries of existence. You are not merely encountering reality; you are experiencing it. Perhaps one of the greatest journeys of human understanding begins with investigating the awareness through which all other experiences become possible.'),
 ]),
 dict(id='infinity', tab='Infinity', title='Infinity.', blurb='Can something have no end? Is infinity real or merely an idea? Potential and actual infinity, Cantor and the different sizes of the infinite, Aristotle, Leibniz and Kant, the mind that can conceive what it cannot experience, and what Psalm 147:5 and Isaiah 40:28 say about the infinite and God. A nine-slide reflection.', slides=[
  ('Slide 1, the hook: If something has no end, how can the human mind begin to understand it?', 'The hook. The nature of reality, infinity: can something have no end? If something has no end, how can the human mind begin to understand it? The universe may be unimaginably vast. Numbers can continue without a final value. Time may stretch beyond every boundary we can conceive. But infinity presents a strange possibility: can something exist without limits, without an endpoint, or without a final boundary?'),
  ('Slide 2, the question: Is infinity real or merely an idea?', 'The question: is infinity real or merely an idea? We can imagine something continuing forever. We can count numbers without reaching the last number. We can divide a distance into smaller and smaller portions. But does our ability to imagine an endless process mean that an actual infinity exists? Is infinity a property of reality, a mathematical concept, or simply a limitation of human understanding?'),
  ('Slide 3, the foundation: What does infinity mean?', 'The foundation: what does infinity mean? Infinity refers to something without an upper bound, final limit or endpoint within a particular context. It is important to distinguish two ideas. Potential infinity: a process that can continue indefinitely without reaching a final stage. Actual infinity: a completed infinite collection or quantity understood as existing as a whole. For example, counting can continue indefinitely; there is no largest natural number. But the collection of all natural numbers is also treated mathematically as an infinite set. Infinity is not simply an extremely large number. It is the absence of a finite boundary.'),
  ('Slide 4, the exploration: Can the infinite be measured?', 'The exploration: can the infinite be measured? Mathematics has developed powerful ways to reason about infinity. Consider the natural numbers: 1, 2, 3, 4, 5 and so on. No matter how large a number becomes, another can always be added. Mathematician Georg Cantor went further, demonstrating that infinite sets can have different sizes. For instance, the set of real numbers is larger in cardinality than the set of natural numbers. This challenges our ordinary understanding of quantity. Yet mathematical infinity does not automatically establish that physical reality contains actual infinities. Something can be mathematically consistent without necessarily existing as a physical object.'),
  ('Slide 5, the perspectives: Aristotle, Cantor, Leibniz and Kant on infinity.', 'The perspectives: how have thinkers understood infinity? Aristotle distinguished between potential and actual infinity, accepting the possibility of endless continuation while rejecting an actual completed infinite magnitude in his physical framework. Georg Cantor developed set theory and demonstrated that different infinite sets can have different cardinalities. Gottfried Leibniz explored the infinite in relation to the nature of reality, continuity and the structure of existence. Immanuel Kant examined infinity through the antinomies of reason, showing how arguments about whether the world has a beginning or is temporally infinite can generate opposing conclusions. Their contributions reveal that infinity is not merely a mathematical puzzle. It is also a philosophical challenge concerning the limits of reason and reality.'),
  ('Slide 6, the human connection: The human mind can conceive what it cannot fully experience.', 'The human connection: the human mind can conceive what it cannot fully experience. We can think about eternity without living through it. We can imagine endless distance without travelling it. We can understand the idea of an infinite sequence without completing it. This reveals something remarkable about human consciousness: our capacity to conceive an idea is not necessarily limited to what we can physically experience. However, imagination is not proof. The ability to conceive infinity does not, by itself, establish that every form of infinity exists in reality.'),
  ('Slide 7, the biblical dimension: The infinite and the nature of God, Psalm 147:5 and Isaiah 40:28 (KJV).', 'The biblical dimension: the infinite and the nature of God. Psalm 147:5 (KJV): “Great is our Lord, and of great power: his understanding is infinite.” Isaiah 40:28 (KJV): “Hast thou not known? hast thou not heard, that the everlasting God, the LORD, the Creator of the ends of the earth, fainteth not, neither is weary? there is no searching of his understanding.” Scripture presents God as everlasting and unlimited in understanding. This introduces a theological understanding of infinity that goes beyond mathematical quantity. It raises a profound question: if human understanding is finite, can the infinite ever be comprehended completely by the finite? Perhaps we can know something truly without knowing it exhaustively.'),
  ('Slide 8, the reflection: Where does the finite end and the infinite begin?', 'The reflection: where does the finite end and the infinite begin? If the universe is finite, what lies beyond its boundary? If time has no beginning, what does it mean for existence to have always been? If numbers never end, what does that reveal about the nature of mathematical reality? Infinity forces us to confront the difference between what we can define, what we can imagine and what may actually exist. It also reminds us that the limits of human understanding are not necessarily the limits of reality.'),
  ('Slide 9, the closing thought: Infinity is about whether there is any final limit at all.', 'The closing thought: infinity is not merely about how much there is. It is about whether there is any final limit at all. The finite mind can investigate the infinite, describe its properties and explore its implications. But understanding the concept of infinity is not the same as exhausting its meaning. Some questions do not become insignificant because they exceed our immediate comprehension. They become invitations to think more deeply.'),
 ]),
 dict(id='time-and-reality', tab='Time', title='Time.', blurb='Time does not wait for you, but does it exist without you? Is time a fundamental feature of reality or something we experience through change? Objective and subjective time, Aristotle, Newton, Einstein and Bergson, memory and expectation, and what Ecclesiastes 3:1 and Psalm 90:4 say about God and time. A nine-slide reflection.', slides=[
  ('Slide 1, the hook: Time does not wait for you, but does it exist without you? The nature of reality, time and human experience.', 'The hook. Time does not wait for you. But does it exist without you? The clock measures it. The mind experiences it. Science investigates it. Yet one profound question remains: is time a fundamental feature of reality, or does it exist only through the way conscious beings experience change?'),
  ('Slide 2, the question: What exactly is time?', 'The question: what exactly is time? We speak of the past as something that happened, the present as what is happening, and the future as what is yet to happen. But what separates these three? Is the present objectively special, or is it simply the point at which human consciousness encounters reality? If nobody were alive to measure time, would time still exist?'),
  ('Slide 3, the foundation: time and the experience of change.', 'The foundation: time and the experience of change. Time is commonly understood as the dimension through which events occur in sequence, allowing us to distinguish before, during and after. We recognise time through change: a child grows into an adult, seasons follow one another, stars are born and eventually die, memories preserve events that are no longer happening. But there is an important distinction: change is something we observe. Whether time exists independently of observers is a deeper philosophical question.'),
  ('Slide 4, the exploration: Is time objective or subjective?', 'The exploration: is time objective or subjective? An hour spent waiting anxiously may feel endless, while an hour spent enjoying meaningful company may seem to disappear. Our psychological experience of time is therefore not always consistent. However, clocks can measure durations independently of how long or short those durations feel to us. This introduces two dimensions. Objective time: time as measured through physical processes and clocks. Subjective time: time as experienced through consciousness, memory and expectation. The mystery lies in understanding how these dimensions relate.'),
  ('Slide 5, the perspectives: Aristotle, Newton, Einstein and Bergson on time.', 'The perspectives: how have thinkers understood time? Aristotle understood time in relation to movement and change, describing it as the measure of motion with respect to before and after. Isaac Newton proposed an absolute conception of time, flowing uniformly regardless of external events. Albert Einstein, through relativity, demonstrated that measured time is not universal in Newton’s sense; time measurements depend on factors such as relative motion and gravitational fields. Henri Bergson emphasised duration, the continuous, lived experience of time, which cannot be fully captured by clock measurements. These perspectives reveal that time is not merely a clock reading. It is also a profound question about the structure of existence.'),
  ('Slide 6, the human connection: We live in time, but we do not experience it equally.', 'The human connection: we live in time, but we do not experience it equally. Human existence is deeply connected to three temporal dimensions. Memory: our relationship with what has happened. Consciousness: our awareness of what is happening. Expectation: our anticipation of what may happen. Yet memory is not the past itself, and expectation is not the future itself. We experience the present, reconstruct the past and imagine the future. This raises another question: are past, present and future features of reality itself, or categories through which the human mind understands existence?'),
  ('Slide 7, the biblical dimension: God and the question of time, Ecclesiastes 3:1 and Psalm 90:4 (KJV).', 'The biblical dimension: God and the question of time. Ecclesiastes 3:1 (KJV): “To every thing there is a season, and a time to every purpose under the heaven:” Psalm 90:4 (KJV): “For a thousand years in thy sight are but as yesterday when it is past, and as a watch in the night.” Scripture presents human existence within seasons, purposes and temporal limitations, while portraying God’s perspective as exceeding ordinary human measures of time. This invites a theological reflection: could the One who created time relate to it differently from the beings who experience it? The biblical perspective does not replace the scientific investigation of time; it introduces a question about its ultimate relationship with divine existence.'),
  ('Slide 8, the reflection: If time exists without human consciousness, what does that tell us about reality?', 'The reflection: if time exists without human consciousness, what does that tell us about reality? Perhaps time is a fundamental feature of the universe. Perhaps the passage of time is partly a feature of conscious experience. Or perhaps our understanding of time remains incomplete because we are attempting to comprehend something we can never step outside to observe. The question is not simply how long we have lived. It is whether time itself is something that passes, something that exists, or something we experience.'),
  ('Slide 9, the closing thought: Time may be measured by clocks, but its nature remains one of existence’s deepest questions.', 'The closing thought: time may be measured by clocks, but its nature remains one of existence’s deepest questions. We are not merely beings who occupy space. We are beings who experience sequence, change, memory and anticipation. To understand time is to investigate the very framework within which our existence unfolds.'),
 ]),
 dict(id='the-nature-of-reality', tab='Nature of Reality', title='Mind and matter.', blurb='Are mind and matter separate or interconnected? A metaphysical exploration of the mind-body problem and consciousness: Descartes, physicalism, Spinoza, property dualism and idealism, the human connection between thought and body, and the biblical language of spirit, soul and body (1 Thessalonians 5:23). A nine-slide reflection.', slides=[
  ('Slide 1, the hook: Mind and matter, are they separate or interconnected? A metaphysical exploration of the mind-body problem, consciousness and physical existence.', 'Mind and matter: are they separate or interconnected? A metaphysical exploration of the mind-body problem, consciousness and physical existence. Your body occupies physical space. Your mind entertains thoughts, imagines possibilities, recalls experiences and makes decisions. But here is the intriguing question: how does something as seemingly intangible as a thought influence something as physical as the human body? Are the mind and body two separate realities, or different dimensions of one existence?'),
  ('Slide 2, the question: When you decide to raise your hand, your body responds.', 'The question. When you decide to raise your hand, your body responds. When you experience fear, your heart may beat faster. When you recall a painful experience, your body may react emotionally. These experiences reveal a close relationship between mental processes and physical activity. But what exactly connects them? Does the mind arise entirely from the brain, or does consciousness possess a nature that cannot be reduced to physical processes alone?'),
  ('Slide 3, the foundation: the mind-body problem concerns the relationship between mental and physical reality.', 'The foundation. The mind-body problem concerns the relationship between mental and physical reality. The body is a biological organism composed of physical structures and processes. The mind encompasses mental phenomena such as thoughts and reasoning, emotions and feelings, memory and imagination, perception and awareness, intentions and decisions. The central philosophical challenge is understanding how these dimensions relate and whether they are fundamentally distinct.'),
  ('Slide 4, the exploration: how can mental experiences relate to physical processes?', 'The exploration. How can mental experiences relate to physical processes? Consider three observations. Brain injuries can alter memory, personality, perception and behaviour. Emotional experiences can produce measurable physiological responses. Physical conditions, including sleep deprivation and certain medications, can influence mental functioning. These observations establish a significant relationship between brain activity and mental experience. However, explaining the mechanisms of that relationship does not automatically settle the philosophical question of whether mental reality is entirely physical. The relationship remains a subject of philosophical and scientific investigation.'),
  ('Slide 5, the perspectives: Descartes, physicalism, Spinoza, property dualism and idealism.', 'The perspectives. Philosophers have proposed different explanations of the relationship between mind and matter. René Descartes, dualism: argued that mind and body are fundamentally distinct substances. Physicalism: maintains that mental phenomena are ultimately physical or wholly dependent on physical reality. Baruch Spinoza, monism: proposed that mind and body are different attributes of one underlying substance. Property dualism: holds that mental properties are distinct from physical properties, even if they depend on a physical foundation. Idealism: gives mind or consciousness a fundamental role in the nature of reality. These positions offer different answers to one fundamental problem: what is the relationship between what we think and the physical world in which we exist?'),
  ('Slide 6, the human connection: your mental and physical experiences are deeply interconnected.', 'The human connection. Your mental and physical experiences are deeply interconnected. Chronic stress can affect physical health. Physical exhaustion can influence emotional regulation. Fear can produce bodily reactions. A change in physical circumstances can influence the way you think and respond to life. This relationship reminds us that human well-being cannot always be understood by examining the body or mind in isolation. The way you think can influence how you live, while the conditions under which you live can influence how you think.'),
  ('Slide 7, the biblical dimension: 1 Thessalonians 5:23 (KJV) and the language of spirit, soul and body.', 'The biblical dimension. 1 Thessalonians 5:23 (KJV): “And the very God of peace sanctify you wholly; and I pray God your whole spirit and soul and body be preserved blameless unto the coming of our Lord Jesus Christ.” The biblical account presents human existence through the language of spirit, soul and body. It recognises dimensions of human life that cannot be adequately described through physical anatomy alone. This provides a theological framework for examining the relationship between human embodiment and inward existence. However, the precise philosophical relationship between these dimensions remains a subject of theological interpretation.'),
  ('Slide 8, the reflection: where exactly does one end and the other begin?', 'The reflection. If your thoughts influence your physical responses, and your physical condition influences your mental experiences: where exactly does one end and the other begin? Can consciousness be completely explained through brain activity? Is the mind an expression of the body, a distinct reality or something more complex than either description suggests? And what does this relationship reveal about the nature of being human? Understanding yourself requires investigating not only what you are made of, but how the different dimensions of your existence relate.'),
  ('Slide 9, the closing thought: investigate the relationship between mind and body.', 'The closing thought. The human being is neither adequately understood through physical composition alone nor through abstract ideas detached from biological reality. The mind and body present one of philosophy’s most enduring questions: how does subjective experience relate to the physical world? Perhaps understanding human existence requires us to stop treating the mind and body as isolated subjects and begin investigating the relationship between them.'),
 ]),
 dict(id='cognitive-biases', tab='Cognitive Biases', title='Cognitive biases.', blurb='A field guide to the mind: why intelligence does not make you immune to bad thinking, three patterns (confirmation bias, the halo effect, groupthink), the danger of self-deception, and why wisdom begins with humility. A ten-slide reflection with Proverbs 12:15.', slides=[
  ('Slide 1: Cognitive Biases, a field guide to the mind. When the mind deceives itself. Being intelligent does not make you immune to bad thinking.', 'Cognitive Biases: a field guide to the mind. When the mind deceives itself. Being intelligent does not make you immune to bad thinking.'),
  ('Slide 2, the paradox: You can be intelligent and still be wrong.', 'The paradox: you can be intelligent, and still be wrong. Intelligence helps you solve difficult problems. Wisdom teaches you to question whether you’re solving the right one. Your greatest blind spot may not be what you don’t know, but what you’re certain you know.'),
  ('Slide 3, the human mind: Your mind is not a camera.', 'The human mind: your mind is not a camera. You don’t simply observe reality, you interpret it. You filter information, make assumptions, remember selectively, and defend beliefs you already hold. Sometimes the mind doesn’t search for truth. It searches for evidence that it was already right.'),
  ('Slide 4, pattern one, confirmation bias: When you believe it, you start seeing it.', 'Pattern 01, confirmation bias: when you believe it, you start seeing it. You believe someone doesn’t like you. Suddenly you notice every delayed message, every cold response, every disagreement, and overlook every moment that contradicts your conclusion. Your mind is building a case for a verdict it already reached.'),
  ('Slide 5, pattern two, the halo effect: One good quality can create an entire fantasy.', 'Pattern 02, the halo effect: one good quality can create an entire fantasy. Someone is attractive, confident, wealthy, educated, charismatic, and suddenly we assume they must also be wise, honest, competent, good. But one admirable quality does not prove another. Admiration is not evidence.'),
  ('Slide 6, pattern three, groupthink: When everyone agrees, truth isn’t automatically present.', 'Pattern 03, groupthink: when everyone agrees, truth isn’t automatically present. A group believes something. Nobody challenges it. Disagreement begins to feel like betrayal, until the group becomes more committed to agreement than to truth. Wisdom requires the courage to keep asking difficult questions.'),
  ('Slide 7, the deepest danger: Self-deception doesn’t feel like deception.', 'The deepest danger: self-deception doesn’t feel like deception. The fool rarely says, “I am foolish.” He says, “I am right.” You can build brilliant arguments around a conclusion your emotions already chose. A sophisticated mind can become a sophisticated lawyer for its own biases.'),
  ('Slide 8, the turn: Wisdom begins with humility.', 'The turn: wisdom begins with humility. Wisdom does not mean never being wrong. It means becoming increasingly willing to discover when you are. The wise don’t only ask “How can I prove I’m right?” They ask something braver: “What if I’m wrong?” That question can save you years of self-deception.'),
  ('Slide 9, scriptural anchor: Proverbs 12:15.', 'Scriptural anchor, Proverbs 12:15, as quoted on the slide: “The way of a fool is right in his own eyes: but he that hearkeneth unto counsel is wise.” (KJV) The issue isn’t simply whether you have an opinion. The deeper question is: are you humble enough to examine it?'),
  ('Slide 10, closing reflection: Question your certainty.', 'Closing reflection: question your certainty. Before defending your position, examine your assumptions. Before judging another person, examine your perception. Before trusting your conclusion, examine the evidence. And before saying “I know I’m right,” have the courage to ask: what if I am wrong?'),
 ]),
 dict(id='the-crowd-is-not-always-right', tab='The Crowd Is Not Always Right', title='The crowd is not always right.', blurb='Why most people fear being alone more than being wrong, what history shows about majorities, and the courage to stand on conviction and truth. A ten-slide reflection with Romans 12:2.', slides=[
  ('Slide 1: The crowd is not always right. Sometimes the loneliest path is the one that leads closest to the truth. White and crimson type on black, with a crimson corner.', 'The crowd is not always right. Sometimes the loneliest path is the one that leads closest to the truth.'),
  ('Slide 2, the real fear: Most people don’t fear being wrong. They fear being alone. Acceptance is powerful, but truth is priceless.', 'The real fear: most people don’t fear being wrong. They fear being alone. That fear has caused countless people to silence their convictions, just to keep their place in the crowd. Acceptance is powerful. But truth is priceless.'),
  ('Slide 3, the majority myth: The majority has never been the standard for truth. Numbers can create consensus. They can never create truth.', 'The majority myth: the majority has never been the standard for truth. Entire civilizations have celebrated injustice. Crowds have applauded corruption. Nations have mocked righteousness. History proves one uncomfortable reality: numbers can create consensus. They can never create truth.'),
  ('Slide 4, misunderstood truth-tellers: Noah, Joseph, Daniel and Jesus each looked wrong or defeated until God proved otherwise. What looked like failure was faithfulness.', 'Misunderstood truth-tellers: every generation misunderstands its truth-tellers. Noah looked foolish, until the rain came. Joseph looked forgotten, until God elevated him. Daniel looked stubborn, until kings witnessed God’s power. Jesus looked defeated, until the resurrection changed history. What looked like failure was faithfulness.'),
  ('Slide 5, the shelf life of applause: Popularity has a short lifespan. The same crowd that shouts Hosanna can later shout Crucify Him.', 'The shelf life of applause: popularity has a short lifespan. Today’s applause becomes tomorrow’s silence. The same crowd that shouts “Hosanna!” can later shout “Crucify Him!” Never build your identity on voices that change with the wind.'),
  ('Slide 6, ask a better question: Don’t ask, will people accept me? Ask, will my conscience condemn me? The approval of God is eternal.', 'Ask a better question. Don’t ask: “Will people accept me?” Ask: “Will my conscience condemn me?” And beyond that: “Will this honour God?” The approval of people is temporary. The approval of God is eternal.'),
  ('Slide 7, Scripture: Romans 12:2 on a crimson panel, with the line Conviction is the birthplace of courage.', 'Scripture, Romans 12:2, as quoted on the slide: “Do not conform to the pattern of this world, but be transformed by the renewing of your mind.” Transformation begins the moment you stop letting culture decide what you believe. Conviction is the birthplace of courage.'),
  ('Slide 8, the cost of truth: Standing for truth may cost friendships, promotions, popularity and comfort. Compromising truth costs your integrity.', 'The cost of truth: standing for truth has always been costly. It may cost friendships. It may cost promotions. It may cost popularity. It may even cost comfort. But compromising truth costs something far greater: your integrity.'),
  ('Slide 9, what the world needs: not more people who follow crowds, but people who think clearly, love deeply, live honestly and stand courageously.', 'What the world needs: the world doesn’t need more people who follow crowds. It needs people who think clearly, love deeply, live honestly and stand courageously. Truth has never depended on majority vote. It has always depended on those willing to remain faithful.'),
  ('Slide 10, final word: Stand, even if you stand alone. Choose conviction over convenience, integrity over applause, truth over popularity. A question for the comments.', 'Final word: Stand. Even if you stand alone. A lie doesn’t become truth because everyone believes it, and truth doesn’t become a lie because nobody believes it. Choose conviction over convenience. Choose integrity over applause. Choose truth over popularity. That is how history is changed. Have you ever stood alone for what you knew was right? Share your story in the comments.'),
 ]),
 dict(id='when-the-lord-is-your-shepherd', tab='When the LORD is your Shepherd', title='When the LORD is your Shepherd.', blurb='A verse-by-verse journey through Psalm 23: ten promises, one Shepherd, from identity and provision to rest, healing, courage, victory and eternity. A fourteen-slide reflection.', slides=[
  ('Slide 1: When the LORD is your shepherd. A verse-by-verse journey through Psalm 23, NKJV. Gold circles glow on a dark ground.', 'When the LORD is your shepherd: a verse-by-verse journey through Psalm 23 (NKJV).'),
  ('Slide 2, introduction: A psalm for every season of the soul. Ten promises, one Shepherd, listed as ten numbered themes.', 'Introduction: a psalm for every season of the soul. There is a psalm whispered in hospital rooms, sung over graves, and clutched in trembling hands in the darkest nights of the soul. King David wrote it not from a throne of comfort but as a man who had been chased, hunted, betrayed, and broken. “THE LORD IS MY SHEPHERD: present tense. Personal. Permanent.” The one thesis: if you can truly settle in your spirit that the LORD is YOUR Shepherd, you will never walk in lack, fear, confusion, or hopelessness again. Ten promises, one Shepherd, everything your soul has ever needed: I. Identity, II. Provision, III. Rest, IV. Direction, V. Healing, VI. Guidance, VII. Courage, VIII. Victory, IX. Anointing, X. Eternity.'),
  ('Slide 3: Psalm 23:1 to 6 in full, NKJV.', 'Psalm 23:1–6 (NKJV). “The LORD is my shepherd; I shall not want. He makes me to lie down in green pastures; He leads me beside the still waters. He restores my soul; He leads me in the paths of righteousness for His name’s sake. Yea, though I walk through the valley of the shadow of death, I will fear no evil; for You are with me; Your rod and Your staff, they comfort me. You prepare a table before me in the presence of my enemies; You anoint my head with oil; my cup runs over. Surely goodness and mercy shall follow me all the days of my life; and I will dwell in the house of the LORD forever.”'),
  ('Slide 4, part one: “The LORD is my Shepherd.” A cross in a circle above the word MY and a flock of sheep on a green field.', 'I. “The LORD is my Shepherd”: the identity that changes everything. Before green pastures or still waters, David establishes WHO is in charge of his life. Not “a shepherd.” Not just Israel’s shepherd. THE LORD, Yahweh, the covenant-keeping God, is MY Shepherd. You are not managing your life alone. The Almighty God has taken personal responsibility for your journey. “I am the good shepherd. The good shepherd gives His life for the sheep.” John 10:11. “He gathers the lambs in his arms and carries them close to his heart.” Isaiah 40:11. Can somebody say: He is MY Shepherd!'),
  ('Slide 5, part two: “I shall not want.” Gold coins and two stacks of bars above the words WANT NOT.', 'II. “I shall not want”: the promise of complete provision. Four words that have quieted more anxious hearts than any remedy ever prescribed. This is not positive thinking; it is a covenant declaration grounded in the unchanging character of God. Stop measuring your provision by the size of your problem. Start measuring it by the size of your Shepherd. “My God shall supply all your need according to His riches in glory by Christ Jesus.” Philippians 4:19. “Seek first the kingdom of God… and all these things shall be added to you.” Matthew 6:33. He is Jehovah-Jireh, the LORD who provides!'),
  ('Slide 6, part three: “He makes me lie down in green pastures.” Sheep rest on a green hill under a gold sun, above the word REST.', 'III. “He makes me lie down in green pastures”: the gift of rest. A sheep will not lie down unless it is free from fear, friction, torment, and hunger. When a sheep lies down, it is a picture of absolute, total peace. David says: He MAKES me lie down. Sometimes God has to force rest on us. We are a generation addicted to busyness. The Shepherd is not glorified by your burnout. He is glorified when you trust Him enough to rest. “Come to Me, all you who labor and are heavy laden, and I will give you rest.” Matthew 11:28. “Be still, and know that I am God.” Psalm 46:10. He is saying: Come. Rest. Stop performing. I have this.'),
  ('Slide 7, part four: “He leads me beside still waters.” Bands of blue water under a pale moon, above the words STILL WATERS.', 'IV. “He leads me beside still waters”: direction in seasons of confusion. Sheep are afraid of fast-moving, turbulent water. When saturated, their wool can drag them under. The Shepherd seeks out still, calm, quiet waters, places of clarity and spiritual nourishment. His Word is that still water. His presence in prayer. Worship in the middle of the storm. When the world is loud and chaotic, the Shepherd whispers: ‘Come to the still waters. I am here.’ “Out of his heart will flow rivers of living water.” John 7:38. “The LORD will guide you always; you will be like a well-watered garden.” Isaiah 58:11. In the middle of your storm, He leads you to stillness.'),
  ('Slide 8, part five: “He restores my soul.” A broken clock beside a restored one, and a rose, with the words Beauty for ashes.', 'V. “He restores my soul”: healing for the broken. Nephesh in Hebrew is the deepest interior part of a human being, the place where grief lives, where shame hides, where regret builds walls. David knew what it was to have a broken soul. Yet he writes not as a man defeated, but as a man restored. You do not have to stay broken. The Shepherd specialises in putting shattered people back together, more beautiful than before. “The LORD is close to the brokenhearted and saves those who are crushed in spirit.” Psalm 34:18. “To give them beauty for ashes, the oil of joy for mourning.” Isaiah 61:3. Your restoration is not just possible; it is PROMISED!'),
  ('Slide 9, part six: “Paths of righteousness for His name’s sake.” A lit path between trees, with the line For His name’s sake.', 'VI. “Paths of righteousness for His name’s sake”: the Guide who has something to prove. God has put His reputation on the line over your life. His name is attached to your story, which means He has every reason to make sure your story ends in glory. You will make mistakes. You will take wrong turns. But the Shepherd is committed to your path because HIS NAME is on it. God cannot afford to let you stay lost. His name is your Shepherd, and He always brings His sheep home. “Trust in the LORD with all your heart… and He shall direct your paths.” Proverbs 3:5–6. “I will instruct you and teach you in the way you should go.” Psalm 32:8. He will correct your course. He will reroute what is misaligned.'),
  ('Slide 10, part seven: “Yea, though I walk through the valley.” A pale light shines down a dark corridor, above the words I will fear no evil.', 'VII. “Yea, though I walk through the valley”: courage in the darkest places. David does not pretend the valley does not exist. He acknowledges it fully. And then he says: I will fear NO evil, because YOU ARE WITH ME. Not: the valley will not be dark. Not: I will feel no fear. But: I will FEAR NO evil, because of His presence. The valley is not your final destination. It is a corridor, and the Shepherd is with you every step of the way. “When you pass through the waters, I will be with you… when you walk through the fire, you will not be burned.” Isaiah 43:2. “Neither death nor life… shall be able to separate us from the love of God.” Romans 8:38–39. Whatever valley you are in, the Shepherd is WITH you. Walk through!'),
  ('Slide 11, part eight: “He prepares a table before me.” A table set for a feast, ringed by dark figures, above the word VICTORY.', 'VIII. “He prepares a table before me”: victory right in enemy territory. After the valley, the Shepherd prepares a table, not in some safe corner but IN THE PRESENCE OF YOUR ENEMIES. God does not just defeat your enemies in secret. He makes the defeat public. He sets a banquet in the middle of the battlefield and says: sit down. Eat. Let them watch. Your comeback will be so public, the same people who wrote you off will watch God vindicate you at the table He set. “If God is for us, who can be against us?” Romans 8:31. “Yet in all these things we are more than conquerors through Him who loved us.” Romans 8:37. God is not finished with you; He is setting your table!'),
  ('Slide 12, part nine: “He anoints my head with oil.” Oil pours from a vessel into an overflowing cup, with the words My cup runs over.', 'IX. “He anoints my head with oil”: consecration and overflow. In David’s time, shepherds anointed their sheep’s heads with oil to protect them from insects that could drive them to madness. But oil is also the symbol of the Holy Spirit: empowerment, protection, consecration. And then: “My cup runs over.” Not just filled. Not just sufficient. OVERFLOWING. God does not fill you to the brim; He fills you until you spill out onto the world around you. “The anointing which you have received from Him abides in you.” 1 John 2:27. “God anointed Jesus with the Holy Spirit and with power, who went about doing good.” Acts 10:38. You are anointed. Set apart. His oil is on your head and His overflow is in your cup!'),
  ('Slide 13, part ten: “Surely goodness and mercy shall follow me.” Two circles labelled Goodness and Mercy above a house, with the words I will dwell in the house of the LORD forever.', 'X. “Surely goodness and mercy shall follow me”: your eternal escort. David closes with absolute confidence. Not “I hope” but SURELY. Goodness and Mercy are two companions assigned to walk with you every single day of your life. And the final declaration: I will dwell in the house of the LORD forever. This life, with all its green pastures and dark valleys, is not the whole story. The Shepherd is taking you home. “His compassions never fail. They are new every morning; great is Your faithfulness.” Lamentations 3:22–23. “I go to prepare a place for you… that where I am, there you may be also.” John 14:2–3. Surely, SURELY, goodness and mercy are following you all the days of your life!'),
  ('Slide 14, conclusion: Come home to your Shepherd. One question: Is the LORD YOUR Shepherd?', 'Conclusion: come home to your Shepherd. From the opening declaration to the final promise, Psalm 23 traces the entire journey of a soul under the care of the LORD, from daily provision to eternal dwelling. It is the story of the Good Shepherd who provides, leads, restores, guides, protects, blesses, anoints, and escorts His people all the way home. One question: Is the LORD YOUR Shepherd? Not just the Shepherd of your tradition. Not just the Shepherd of your parents. Is He, personally, intimately, presently, YOUR Shepherd? No valley is permanent. No enemy is final. No wound is beyond restoration. No cup too empty for Him to overflow. The Shepherd is calling. Will you answer? Surely, SURELY, goodness and mercy shall follow you. All the days of your life. Amen and Amen.'),
 ]),
 dict(id='what-would-you-have-me-do', tab='What would You have me do?', title='What would You have me do?', blurb='A life-lifting sermon on Acts 9:6: Saul’s interruption, the courage to lay down your own agenda, the clarity that follows the question, the cost of the assignment, and the transformation that follows obedience. A twenty-slide reflection.', slides=[
  ('Slide 1: A life-lifting sermon. What would You have me do? Key text Acts 9:6. A glowing sun rises above the title.', 'A life-lifting sermon: What would You have me do? Key text: Acts 9:6 (NKJV). Surrender, purpose, divine assignment.'),
  ('Slide 2: Acts 9:6. “Lord, what do You want me to do?” A pale moon sits beneath rays of light.', '“So he, trembling and astonished, said, ‘Lord, what do You want me to do?’” Acts 9:6 (NKJV). These five words, uttered by a man trembling on the ground, became the hinge on which an entire destiny swung. They remain the most transformative words a human soul can pray.'),
  ('Slide 3: Who was Saul? Three cards headed Zealous, Misdirected and Powerful, then the line “Then God interrupted everything.”', 'Who was Saul? Zealous: educated under Gamaliel, a Pharisee of Pharisees, fervent and fierce in religious devotion. Misdirected: he hunted and imprisoned believers, utterly convinced he was serving the righteousness of God. Powerful: he had passion, position, and purpose, all aimed in the completely wrong direction. Saul thought he was honoring God while hunting God’s people. He had religion, but not revelation. Passion, but no purpose. Then God interrupted everything.'),
  ('Slide 4, part one: The condition that births the question. A road runs into the night under a faint glow.', 'Part one: The condition that births the question. When God gets our attention.'),
  ('Slide 5, God gets our attention: “Saul fell. He fell hard.” The interruption is the invitation. Psalm 46:10.', 'God gets our attention. Saul fell. He fell hard. He fell to the ground. And in the dust, he finally heard. Before Saul could ask the right question, God had to get his attention. Sometimes God must take us down before He can truly lift us up. The interruption is the invitation. “Be still and know that I am God.” Psalm 46:10.'),
  ('Slide 6, scripture: Jeremiah 29:11 and the question “Lord, now that I am here, what would You have me do?”', 'Scripture: “For I know the plans I have for you,” declares the Lord, “plans to prosper you and not to harm you, plans to give you hope and a future.” Jeremiah 29:11 (NIV). Your interruption is not an accident; it may be a divine appointment. The question is not ‘Why did this happen?’ but rather: “Lord, now that I am here, what would You have me do?”'),
  ('Slide 7, part two: The courage it takes to ask. A figure sits with head bowed in the dark.', 'Part two: The courage it takes to ask. Laying down your own agenda.'),
  ('Slide 8, the most courageous prayer you can pray. Two open hands beneath a beam of light. Luke 22:42.', 'The most courageous prayer you can pray. Asking God ‘What would You have me do?’ is not weakness; it is the highest expression of spiritual maturity and the deepest act of worship. “Not my will, but Yours, be done.” Luke 22:42, Jesus in the Garden of Gethsemane.'),
  ('Slide 9, living sacrifice. Romans 12:1 to 2, with two panels: Your surrender is your worship, and Be transformed, not conformed.', 'Living sacrifice. “Therefore, I urge you, brothers and sisters, in view of God’s mercy, to offer your bodies as a living sacrifice, holy and pleasing to God; this is your true and proper worship.” Romans 12:1–2 (NIV). Your surrender is your worship: laying down your agenda is not desperation; it is the deepest act of devotion known to God. Be transformed, not conformed: God is not asking you to try harder. He is asking you to surrender fully and be renewed from within.'),
  ('Slide 10, part three: The clarity that follows the question. A candle burns at the centre of radiating light.', 'Part three: The clarity that follows the question. God always answers.'),
  ('Slide 11, scripture: Proverbs 3:5 to 6, then God’s pattern of direction in three steps over an open Bible.', '“Trust in the Lord with all your heart, and lean not on your own understanding; in all your ways acknowledge Him, and He shall direct your paths.” Proverbs 3:5–6 (NKJV). God’s pattern of direction: 1. Ask sincerely: when you surrender your heart, God hears and responds to your question. 2. Obey the next step: He lights the next step, not the full staircase. Walk in what you see. 3. Trust the process: each step of obedience unlocks the next step of divine revelation.'),
  ('Slide 12: You are God’s masterpiece. Ephesians 2:10. A small figure stands under a crescent moon and stars.', 'You are God’s masterpiece. “For we are God’s handiwork, created in Christ Jesus to do good works, which God prepared in advance for us to do.” You are not an accident. You are not too late. Your assignment was written before your name. Ephesians 2:10 (NIV).'),
  ('Slide 13, part four: The cost of the assignment. A large cross glows behind the title.', 'Part four: The cost of the assignment. Answering the call is not always comfortable.'),
  ('Slide 14: The call comes with a cross. Philippians 3:7 and the panel Don’t run from the hard assignment.', 'The call comes with a cross. Every great assignment carries a corresponding sacrifice. But what you gain in purpose is infinitely greater than what you give up in comfort. “But whatever were gains to me I now consider loss for the sake of Christ.” Philippians 3:7 (NIV). Don’t run from the hard assignment: the God who calls you is the God who equips you. Moses couldn’t speak; God gave him words. Gideon was the least; God called him mighty. Jeremiah was too young; God knew him before birth.'),
  ('Slide 15, scripture: Isaiah 41:10. The God who calls you into the hard assignment stands in it with you.', '“Fear not, for I am with you; be not dismayed, for I am your God; I will strengthen you, I will help you, I will uphold you with My righteous right hand.” Isaiah 41:10 (ESV). The God who calls you into the hard assignment stands in that assignment WITH you. You will not walk one step alone.'),
  ('Slide 16, part five: The transformation that follows obedience. A golden butterfly sits behind the title.', 'Part five: The transformation that follows obedience. From Saul to Paul, a new creation.'),
  ('Slide 17: The transformation. Saul before and Paul after, in two columns, joined by one question.', 'The transformation. Saul, before: persecuting believers; running his own agenda; passionate but misdirected; religious without revelation; productive, and profoundly lost. Paul, after: apostle to the nations; wrote 13 New Testament letters; planted churches across continents; stood before kings and governors; changed civilization forever. One question: “Lord, what would You have me do?”'),
  ('Slide 18, scripture: 2 Corinthians 5:17. A butterfly rises behind the verse.', '“Therefore, if anyone is in Christ, he is a new creation; old things have passed away; behold, all things have become new.” 2 Corinthians 5:17 (NKJV). You are not defined by who you were before you surrendered. The moment you say ‘Lord, what would You have me do?’, you step into a new identity, a new capacity, and a brand new destiny.'),
  ('Slide 19: Matthew 5:14 to 16. “You are the light of the world.” The church needs your yes.', '“You are the light of the world.” A city set on a hill cannot be hidden. Let your light shine before others, that they may see your good deeds and glorify your Father in heaven. Matthew 5:14–16. The church needs your YES. The world is waiting for your assignment. Your obedience carries a ripple effect greater than you can ever imagine.'),
  ('Slide 20, conclusion: The question that changes everything. “Lord, what would You have me do?”', 'Conclusion: The question that changes everything. Saul did not ask God to make his life easier. Stripped of his confidence and blinded from his self-sufficiency, trembling and astonished, he asked the only question that matters when you encounter the living God: “Lord, what would You have me do?” Heaven is leaning in. Your assignment awaits your surrender.'),
 ]),
 dict(id='salt-and-light', tab='Salt and Light', ratio='landscape', title='Salt and light.', blurb='Living a life that changes the atmosphere: identity before instruction, the power of preservation, the power of illumination, and practical ways to be salt and light today. An eight-slide reflection on Matthew 5:13–16.', slides=[
  ('Slide 1: Salt and light. Living a life that changes the atmosphere. Scripture focus: Matthew 5:13 to 16. A lit candle stands beside crystals of salt.', 'Salt and light: Living a life that changes the atmosphere. Scripture focus: Matthew 5:13–16 (NIV). “You are the salt of the earth… You are the light of the world. A town built on a hill cannot be hidden… Let your light shine before others, that they may see your good deeds and glorify your Father in heaven.”'),
  ('Slide 2, identity before instruction: Before Jesus tells us what to do, He tells us who we are. An illustration of a man standing with his arms folded.', 'Identity before instruction: Before Jesus tells us what to do, He tells us who we are. Not “you should try to be…” but “you ARE the salt” and “you ARE the light.” This isn’t about achieving a status; it’s about embracing a calling. If you’re in Christ, you carry both preserving power and illuminating presence in the world. Let’s unpack these bold metaphors, because they are not just poetic, they are prophetic.'),
  ('Slide 3: “You are the salt of the earth”, the power of preservation and purpose. An illustration of dark and pale salt crystals, with two reflection prompts.', '“You are the salt of the earth”: the power of preservation and purpose. In Jesus’ time, salt wasn’t just a seasoning; it was a preservative. Without refrigeration, salt kept things from spoiling. It was valuable, essential, and purposeful. Likewise, in a morally decaying world, Christians are called to preserve truth, uphold virtue, and live in a way that slows the spread of corruption, whether in families, communities, business, culture, or government. Salt also adds flavour. Imagine a meal without it: bland, lifeless, forgettable. When Christians live authentically and righteously, they bring out the God-flavours of life: justice, compassion, hope, joy, generosity, and humility. Reflect deeply: Is your life making the world taste more like the Kingdom of God? Where are you called to preserve what is holy, healthy, and good? A warning from Jesus: “But if the salt loses its saltiness… it is no longer good for anything.” Salt that loses its impact becomes useless, trampled underfoot. Don’t blend in to fit in. Stand out to call up.'),
  ('Slide 4: “You are the light of the world”, the power of illumination and influence. An illustration of a city on a hill and a lamp bowl, with two questions to search your heart.', '“You are the light of the world”: the power of illumination and influence. Light doesn’t try to shine; it just does. And darkness never debates with light; it flees. To say “you are the light of the world” is to say: you are a visible carrier of truth, clarity, and guidance. In a confused, dark, broken world, your presence should make people see better, feel safer, and walk straighter. But here’s the catch: light is only useful when it’s visible. Jesus says, “A city on a hill cannot be hidden… Neither do people light a lamp and put it under a bowl.” You don’t hide light; you elevate it. You don’t keep Christ’s truth quiet; you live it out loud. You don’t dim down your identity to avoid persecution; you let it shine boldly, humbly, and consistently. Search your heart: Is your faith visible, or have you hidden your light to avoid rejection or discomfort? Are your words, actions, and values illuminating, or blending in with the dark?'),
  ('Slide 5, let your light shine, but why? “So that they may see your good works and glorify your Father in heaven.” An illustration of a man caring for an older woman while a crowd looks on.', 'Let your light shine, but why? “So that they may see your good works and glorify your Father in heaven.” You’re not shining to gain applause. You’re not posting good deeds for likes. You’re not serving just to feel better.'),
  ('Slide 6, practical ways to be salt and light today: two columns, one headed As Salt and one headed As Light.', 'Practical ways to be salt and light today. As salt: Refuse to laugh at ungodly jokes in the office, but with grace, not judgment. Stay sexually pure even when no one’s watching; it preserves your soul and your witness. Be the friend who speaks life, not gossip. Advocate for justice and mercy wherever God has placed you. As light: Speak truth with love in conversations, even when it’s not popular. Share your testimony; someone needs your story to find their way. Mentor someone younger in faith. Serve selflessly in your church or community; let your good works speak louder than your words.'),
  ('Slide 7, real talk: What if I feel dim and tasteless? An illustration of a sad man in front of a pale sun and clouds.', 'Real talk: What if I feel dim and tasteless? Maybe you’ve lost your fire. Maybe your salt has been diluted by compromise or fear. Maybe your light feels covered by shame, hurt, or exhaustion. Here’s the good news: Jesus is the Source. You don’t produce saltiness on your own; you stay connected to the Rock (Jesus). You don’t generate light on your own; you reflect the Light of the World (John 8:12). Spend time in God’s Word. Worship with passion. Surround yourself with other bright believers. Let Him cleanse your heart and relight your flame.'),
  ('Slide 8, finally: The world needs you bright and bold. An illustration of a group of people standing together, with a closing prayer.', 'Finally: the world needs you bright and bold. The world is desperate for preservation and direction. It doesn’t need more celebrities or influencers; it needs more salty saints and shining sons and daughters. You are not called to blend in like sugar. You are not meant to flicker like a candle in the wind. You are called to preserve and illuminate. Jesus didn’t save you to hide you. He saved you to send you. Closing prayer: Lord, thank You for calling me salt and light. Help me to live boldly and purely, preserving what’s holy and shining with Your love and truth. Remove anything that has dulled my influence. I want to live visibly for Your glory. Teach me to season my world with grace, and shine so brightly that others are drawn to You. In Jesus’ Name, Amen.'),
 ]),
 dict(id='where-love-lives', tab='Where Love Lives', title='Where love lives.', blurb='Unpacking the true meaning of Valentine’s Day beyond fleeting romance: seven places love lives, from God, the source, to sacrifice, commitment, truth, service, family and loyalty. A ten-slide reflection.', slides=[
  ('Slide 1: Where love lives. Unpacking the true meaning of Valentine’s Day beyond fleeting romance.', 'Where love lives. Unpacking the true meaning of Valentine’s Day beyond fleeting romance.'),
  ('Slide 2: Introduction, beyond the roses.', 'Introduction: Beyond the roses. The name “Valentine” comes from the Latin “Valentinus,” meaning strong, worthy, powerful. Originally, it represented courageous love — love that chose conviction over convenience. Before the commercial hype, we must ask: Where does love truly live? Feelings are loud, but love has an address. Scripture shows us exactly where.'),
  ('Slide 3: Love lives in God, the source. 1 John 4:8.', '1. Love lives in God (the source). “Whoever does not love does not know God, because God is love.” 1 John 4:8. Love is not self-generated; it is sourced. God doesn’t just show love; He is love. Before any human relationship, love already lived in God. The cross is its loudest evidence. Key truth: love begins where giving begins (John 3:16).'),
  ('Slide 4: Love lives in sacrifice, agape. John 15:13.', '2. Love lives in sacrifice (agape). “Greater love has no one than this: to lay down one’s life for one’s friends.” John 15:13. Valentine’s culture celebrates affection, but the cross defines love. Agape love gives and sacrifices. It’s the parent awake at 2 a.m. with a sick child, or absorbing pressure to protect their family. Key truth: the greatest love story wasn’t written in roses; it was written in blood.'),
  ('Slide 5: Love lives in commitment, not chemistry.', '3. Love lives in commitment, not chemistry. Chemistry says, “I feel you.” Covenant says, “I choose you.” Eros is attraction, but covenant sustains. Real romantic love lives where attraction is guarded by commitment. As seen in the book of Hosea, covenant outlives chaos.'),
  ('Slide 6: Love lives in truth. Ephesians 4:15.', '4. Love lives in truth. “Speak the truth in love.” Ephesians 4:15. Love is not flattery or silent resentment. If it cannot correct you, it cannot protect you. Jesus loved Peter and still rebuked him when necessary. Truth is not the opposite of love; truth is love with a backbone.'),
  ('Slide 7: Love lives in service.', '5. Love lives in service. On the night before His crucifixion, the King knelt and washed feet. While culture asks, “What are you getting me?” Kingdom love asks, “How can I serve you?” Key truth: love lives where ego dies. Service is love in motion.'),
  ('Slide 8: Love lives in family, storge. Proverbs 22:6.', '6. Love lives in family (storge). “Train up a child in the way he should go…” Proverbs 22:6. Family love (storge) is quiet but powerful. It is the mother who forgives before the apology finishes and the father who disciplines to protect destiny. Homes are built where love is practiced daily, not posted annually.'),
  ('Slide 9: Love lives in loyalty, philia. 1 Samuel 18:1. A summary table.', '7. Love lives in loyalty (philia). “The soul of Jonathan was knit to the soul of David.” 1 Samuel 18:1. Philia is covenant friendship. It is the friend who defends your name in rooms you aren’t in. It is not transactional or opportunistic; it is loyal. Summary: in God, the source. In sacrifice, the proof. In commitment, the structure. In truth, the backbone. In service, the posture. In family, the covering. In loyalty, the bond.'),
  ('Slide 10: Conclusion, where love lives.', 'Conclusion: Where love lives. If “Valentine” means strength, then love is proven by endurance, not just gifts. This season, celebrate sacrifice, truth, and loyalty. Love is not a moment; it is a dwelling place. When love truly lives in you, it strengthens homes, restores families, and reflects Christ. That is where love lives.'),
 ]),
 dict(id='spiritual-roles', tab='Spiritual Roles &amp; Responsibilities', title='Spiritual roles and responsibilities.', blurb='Embracing our divine assignments across time: the five pillars of spiritual function (guardians, intercessors, stewards, leaders and prophets), with key Scriptures and Bible examples for each, ending with the question: which role is yours? A ten-slide reflection.', slides=[
  ('Slide 1: Spiritual roles and responsibilities. Embracing our divine assignments across time.', 'Spiritual roles and responsibilities: embracing our divine assignments across time.'),
  ('Slide 2: God is still calling. Watchmen, intercessors, shepherds, stewards and prophets.', 'God is still calling. Every generation marked by voices, roles, and responsibilities that shaped its spiritual pulse. Watchmen: stand on the wall — guard, discern, and alert the Body. Intercessors: carry burdens in secret, stand in the gap through prayer. Shepherds: guide His flock, rebuild spiritual lives, defend truth. Stewards: manage divine mysteries, preserve order, serve faithfully. Prophets: receive divine insight, declare truth, warn and edify.'),
  ('Slide 3: The five pillars of spiritual function.', 'The five pillars: spiritual functions available to every obedient, faithful believer. Spiritual guardians (watchman, gatekeeper, sentinel, trumpeter, porter, standard bearer): watch, discern, alert, guard. Intercessory roles (intercessor, burden bearer, priest, seer, Levite): pray, mediate, bear burdens. Stewardship roles (custodian, steward, scribe, Levite, doorkeeper): manage, preserve, serve faithfully. Leadership roles (shepherd, armor-bearer, wall builder, Nehemiah leader, standard bearer): lead, protect, build, restore. Prophetic roles (seer, trumpeter or herald, scribe, watchman): speak, reveal, warn, edify.'),
  ('Slide 4: Pillar 1, spiritual guardians, sentinels of the sacred.', 'Pillar 1, spiritual guardians: sentinels of the sacred. Watch, discern, alert, guard. Roles: watchman, gatekeeper, sentinel, trumpeter or herald, doorkeeper, porter, standard bearer. Key scriptures: Ezekiel 33:7, “I have made you a watchman for Israel…” Acts 20:28–31, “Be on guard… savage wolves will come in among you.” 2 Timothy 4:5, “Watch thou in all things… endure afflictions.” Bible examples: Ezekiel, watchman; Habakkuk, sentinel or lookout; John the Baptist, herald or trumpeter.'),
  ('Slide 5: Pillar 2, intercessory roles, burden-bearers of the Kingdom.', 'Pillar 2, intercessory roles: burden-bearers of the Kingdom. Pray, mediate, stand in the gap, bear burdens. Roles: intercessor, burden bearer, priest, seer (prophetic), Levite. Key scriptures: Ezekiel 22:30, “I looked for someone to stand in the gap…” Romans 8:26–27, “The Spirit Himself intercedes for us with groanings.” Hebrews 7:25, “He ever lives to make intercession for them.” Bible examples: Abraham, intercessor; Moses, burden bearer; Aaron, high priest.'),
  ('Slide 6: Pillar 3, stewardship roles, custodians of divine mystery.', 'Pillar 3, stewardship roles: custodians of divine mystery. Manage, preserve truth, guard order, serve. Roles: custodian, steward, scribe, Levite, doorkeeper. Key scriptures: 1 Corinthians 4:1–2, “Stewards of the mysteries of God… must be found faithful.” Luke 12:42, “Who then is that faithful and wise steward…?” 2 Timothy 2:2, “Entrust to faithful men who will teach others also.” Bible examples: Joseph, steward; Ezra, scribe; Obed-Edom, custodian.'),
  ('Slide 7: Pillar 4, leadership roles, shepherds and wall builders.', 'Pillar 4, leadership roles: shepherds and wall builders. Lead, protect, build up, restore. Roles: shepherd, armor-bearer, wall builder, Nehemiah-type leader, standard bearer. Key scriptures: John 10:11, “I am the good shepherd… lays down His life for the sheep.” Ephesians 4:11–12, “He gave some… pastors… for the building up of the Body.” Nehemiah 2:17, “Come, let us rebuild the wall of Jerusalem…” Bible examples: David, shepherd-king; Nehemiah, wall builder; Jonathan’s man, armor-bearer.'),
  ('Slide 8: Pillar 5, prophetic roles, voices of divine revelation.', 'Pillar 5, prophetic roles: voices of divine revelation. Speak, reveal mysteries, warn, edify. Roles: seer, trumpeter or herald, scribe, watchman (prophetic). Key scriptures: 1 Corinthians 14:3, “Prophecy speaks edification, exhortation, and comfort.” Habakkuk 2:2, “Write the vision… make it plain on tablets…” Acts 2:17, “Your sons and daughters shall prophesy…” Bible examples: Isaiah, trumpeter or herald; Jeremiah, watchman-prophet; Baruch, prophetic scribe.'),
  ('Slide 9: Hall of the faithful. Nine servants God raised.', 'Hall of the faithful: from ancient scrolls to burning hearts — God always raises His servants. Ezekiel, watchman. Abraham, intercessor. Joseph, steward. David, shepherd-king. Isaiah, herald and prophet. Nehemiah, wall builder. Ezra, scribe. Jeremiah, watchman-prophet. Samuel, seer and judge.'),
  ('Slide 10: Which role is yours? Ephesians 4:1.', 'Which role is yours? God has entrusted specific functions to every generation. Which of these roles has He placed in your hands? What spiritual gate am I called to guard? Whose burdens am I assigned to carry before God? How am I actively building the Body of Christ today? “Walk worthy of the calling to which you have been called.” Ephesians 4:1.'),
 ]),
 dict(id='fourteen-lives', tab='14 Lives That Carried Divine Weight', title='14 lives that carried divine weight.', blurb='A biblical reflection series: David, Joseph, Jabez, Jacob, Paul, Baruch, Ruth, Naomi, Mordecai, Job, Simon of Cyrene, Rahab, Mary Magdalene and Zacchaeus. Each life ends with a question for you. An eighteen-slide reflection.', slides=[
  ('Slide 1: Where are you in God’s plan? Biblical reflection series: 14 lives that carried divine weight.', 'Biblical reflection series. Where are you in God’s plan? 14 lives that carried divine weight.'),
  ('Slide 2: The question. Be honest. Not poetic, not spiritualized. Where are you? Movement is not direction, noise is not purpose, busy is not aligned.', 'The question. Be honest. Not poetic. Not spiritualized. Where are you? Movement is not the same as direction. Noise is not the same as purpose. Busy is not the same as aligned. God’s plan is not random — it is intentional, precise, and often uncomfortable. Let’s walk — slowly — through lives that carried divine weight.'),
  ('Slide 3: David, the anointed shepherd who waited.', 'David, the anointed shepherd who waited. He was anointed in private. Then sent straight back to sheep. No throne. No crown. No palace. Just silence — and what looked like irrelevance. But the field was not a delay. It was a classroom. The lion. The bear. The solitude. The songs — all preparation. God was building a king where no one was watching. Reflect: Are you angry because you’ve been anointed… but not yet announced? Are you faithful in hidden places — or only when someone is watching?'),
  ('Slide 4: Joseph, the dreamer in chains.', 'Joseph, the dreamer in chains. He carried a divine dream while living a complete nightmare. Betrayal by blood. Sold like property. Falsely accused. Forgotten in prison. Years passed — and heaven was silent. But Joseph didn’t break character. In the pit, faithful. In Potiphar’s house, disciplined. In prison, consistent. When the moment came — he wasn’t just available. He was ready. Reflect: Are you letting your current situation corrupt your character? Or are you actively becoming the person your future requires?'),
  ('Slide 5: Jabez, the man who refused his label.', 'Jabez, the man who refused his label. His name literally meant pain. His identity was handed to him as suffering. Born into limitation. Most people in his position would simply wear the label. But Jabez disrupted everything. He didn’t complain. He didn’t settle. He prayed boldly and specifically: “Enlarge my territory… let Your hand be with me.” God answered. Reflect: What labels have you accepted that God never assigned to you? Are you living from your past identity — or praying boldly into your future?'),
  ('Slide 6: Jacob, the wrestler who was renamed.', 'Jacob, the wrestler who was renamed. His life was a cycle of manipulation, survival, and unresolved struggle. Even when blessed… he was still broken. Until one night everything changed. He wrestled with God himself. Not casually. Not politely. He held on through pain, through dislocation, through hours of exhaustion. “I will not let You go unless You bless me.” That night he received a new identity. Reflect: Are you avoiding the wrestle… or embracing the process that transforms you? Transformation is not comfortable. It costs you your old self.'),
  ('Slide 7: Paul, the zealous man redirected.', 'Paul, the zealous man redirected. Passionate. Disciplined. Devoted. And completely misaligned. He persecuted what he later died defending. He was sincere — and sincerely, dangerously wrong. Then one encounter collapsed everything. Blinded physically… so he could finally see spiritually. From that moment: sacrifice, suffering, and relentless purpose — in the right direction. Sincerity alone is not enough. Reflect: You can be sincere… and still be wrong about your direction. Are you operating in divine alignment — or just running fast the wrong way?'),
  ('Slide 8: Baruch, the faithful man who grew tired.', 'Baruch, the faithful man who grew tired. No spotlight. No applause. No recognition. Just faithfulness. He wrote what God spoke through Jeremiah. Day after day. Just obedience. And at some point — he got deeply tired. He complained. He felt overlooked. He questioned his portion. God responded — not with condemnation, but clarity: “Do you seek great things for yourself? Seek them not.” Sometimes frustration reveals misplaced expectations, not injustice. Reflect: Are you truly serving God — or serving your desire to be noticed and affirmed? What is your obedience actually motivated by, underneath it all?'),
  ('Slide 9: Ruth, the woman who stayed when it made no sense.', 'Ruth, the woman who stayed when it made no sense. She had every logical reason to leave. She chose loyalty instead. Widowed. Broken. Foreign. No future in sight. Every sign pointed back to safety and her own people. Yet she made a decision that defied logic: “Where you go, I will go. Your God will be my God.” No guarantees. Just commitment. And that single decision placed her in the lineage of kings — and of Christ himself. Reflect: Are you committed only when it’s convenient and cost-free… or are you anchored and faithful when obedience is genuinely costly?'),
  ('Slide 10: Naomi, the woman who felt forgotten by God.', 'Naomi, the woman who felt forgotten by God. She didn’t just lose things — she lost everything, all at once. Husband. Sons. Stability. She returned empty and renamed herself Mara — bitter. That is how deep the grief went. But while she felt completely abandoned… God was orchestrating full restoration through her very life. Even in her emptiness, she was still woven into a bigger story. Pain can distort perception. It is not the final word. Reflect: Are you defining your entire life by what you have lost… or are you choosing to trust God with what still remains in your hands?'),
  ('Slide 11: Mordecai, the man at the gate: ordinary place, kingdom impact.', 'Mordecai, the man at the gate — ordinary place, kingdom impact. He wasn’t on a throne. He sat at the gate. An ordinary, overlooked place. Yet in that ordinary space, he uncovered a conspiracy, stayed faithful, and refused to bow to corruption. He was not loud about his virtue. He was not chasing a platform. He was simply, consistently positioned. And at the right time — his quiet consistency became national, generational impact. Positioning precedes promotion. Reflect: Are you chasing visibility and recognition you haven’t been given yet… or are you faithfully, excellently occupying the position God has placed you in?'),
  ('Slide 12: Job, the man who lost everything but God.', 'Job, the man who lost everything but God. His life collapsed in layers. Systematically. Completely. Publicly. Wealth gone. Children gone. Health gone. His wife told him to curse God and die. Everything external was stripped away. And still — he held on. Not perfectly. Not silently. But faithfully. He did not let pain become permanent unbelief. In the end — God didn’t just restore him. He doubled him. The stripping was not punishment — it was preparation. Reflect: If everything external was stripped away from your life right now… would God alone still be enough for you? Is He your treasure, or your tool?'),
  ('Slide 13: Simon of Cyrene, the interrupted man.', 'Simon of Cyrene, the interrupted man — sacred assignments don’t announce themselves. He wasn’t planning anything spiritual that day. It was just another day. He was pulled from the crowd — forced to carry a cross he did not volunteer for. Unexpected. Unplanned. Yet that moment tied him forever to the greatest story in human history. His interruption became his assignment. Some of the most significant moments of your life will not be scheduled. Sacred rarely arrives on your calendar. Reflect: Are you resisting divine interruptions in your life as inconveniences… or have you learned to pause and recognize a sacred moment when it finds you?'),
  ('Slide 14: Rahab, the woman who chose faith over reputation.', 'Rahab, the woman who chose faith over reputation. Her past was not clean. But when truth stood at her door — she chose faith. She risked everything for a God she barely knew yet. Her reputation. Her safety. Her life. Everything. And that one decision didn’t just save her — it completely rewrote her lineage. Grace rewrites what shame defines. She appears in the genealogy of Jesus Christ. The woman the world wrote off became part of the greatest story ever told. Reflect: Your past is absolutely real — but is it truly final? What would you dare to do if you genuinely believed grace could rewrite your story?'),
  ('Slide 15: Mary Magdalene, the delivered witness.', 'Mary Magdalene, the delivered witness — freedom positioned her for revelation. She wasn’t just healed. She was deeply, completely delivered. Her life was chaos… until she encountered Jesus. After that encounter, she stayed — through ministry and crucifixion. While others fled on Friday — she remained. Faithful in the darkness. Present through burial. Loyal through silence. And she became one of the first witnesses of resurrection. Her freedom positioned her for revelation no one else received. Reflect: What God delivers you from… He intends to speak powerfully through. Are you hiding your testimony — or letting your deliverance become your witness?'),
  ('Slide 16: Zacchaeus, the man who adjusted his position to encounter God.', 'Zacchaeus, the man who adjusted his position to encounter God. Rich. Successful. Curious. But too distant — and too short — to see clearly. He was empty where it mattered most. Close enough to hear about Jesus — but not close enough to actually encounter him. So he did something simple yet powerful: he climbed. He adjusted his position just to see Jesus clearly. And Jesus noticed him immediately. Not because he was perfect — but because he was intentional and willing to change. Reflect: What are you willing to change — what comfort, which crowd, what position — just to encounter God more fully and see him more clearly?'),
  ('Slide 17: So where are you? Fourteen lives, fourteen seasons.', 'So… where are you? David: hidden but anointed. Joseph: dreaming in chains. Jabez: refusing the label. Jacob: wrestling for change. Paul: redirected by grace. Baruch: tired but faithful. Ruth: anchored in loyalty. Naomi: empty but not finished. Mordecai: positioned, not promoted. Job: stripped to the core. Simon: interrupted by purpose. Rahab: rewritten by faith. Mary: delivered to witness. Zacchaeus: climbing to encounter. Your current season is not random. It is intentional. It is purposeful.'),
  ('Slide 18: Final truth. Alignment is everything.', 'Final truth: Stop trying to skip stages. Stop comparing timelines. Stop abandoning the process. Alignment is everything. It’s not about being ahead. It’s about being exactly where God needs you to be. Where are you in God’s plan?'),
 ]),
 dict(id='gods-plan', tab='Where Are You in God’s Plan?', title='Where are you in God’s plan?', blurb='A message for every seeking heart: created for purpose, the seasons of preparation, waiting, assignment and wandering, and a prayer for realignment. A seventeen-slide reflection with Scripture on every step.', slides=[
  ('Slide 1: Where are you in God’s plan? A message for every seeking heart. Scriptures: Jeremiah 29:11, Jeremiah 1:5, Proverbs 3:5 to 6, Isaiah 40:31, Philippians 3:13 to 14.', 'Where are you in God’s plan? A message for every seeking heart. Scriptures: Jeremiah 29:11, Jeremiah 1:5, Proverbs 3:5–6, Isaiah 40:31, Philippians 3:13–14.'),
  ('Slide 2: Pause for a moment. Where am I in God’s plan?', 'Pause. Reflect. Ask. Pause for a moment. Let the noise of life soften. Let the rush of the day slow down. And ask yourself a question both simple and piercing: Where am I in God’s plan? Not where people assume you are. Not where ambition alone has carried you. But where God Himself sees you.'),
  ('Slide 3: Created for purpose, not to wander. Jeremiah 29:11.', 'Divine design: Created for purpose, not to wander. God did not create man merely to exist, eat, work, and disappear into time. Our lives were meant to fit into a divine narrative — carefully crafted by the Creator. “For I know the thoughts that I think toward you, saith the LORD, thoughts of peace, and not of evil, to give you an expected end.” Jeremiah 29:11. Before your first breath, God had intention in mind.'),
  ('Slide 4: You are a deliberate act of God. Jeremiah 1:5.', 'Ordained before birth: You are a deliberate act of God. “Before I formed thee in the belly I knew thee; and before thou camest forth out of the womb I sanctified thee, and I ordained thee…” Jeremiah 1:5. Your life is not an accident of history. You are not a random event in time. You are a deliberate act of God.'),
  ('Slide 5: The tragedy is not God’s lack of a plan. Proverbs 14:12.', 'The sobering reality: The tragedy is not God’s lack of a plan. Many people never stop long enough to ask where they stand within it. Busy but not aligned. Successful but not fulfilled. Moving but not progressing in God’s direction. “There is a way which seemeth right unto a man, but the end thereof are the ways of death.” Proverbs 14:12.'),
  ('Slide 6: The heart must return to God for direction. Proverbs 3:5 to 6.', 'The way of trust: The heart must return to God for direction. A path can look right, feel right, even be applauded by others, and yet still lead away from God’s intended purpose. That is why the heart must continually return to God. “Trust in the LORD with all thine heart; and lean not unto thine own understanding. In all thy ways acknowledge him, and he shall direct thy paths.” Proverbs 3:5–6. Lean not on what seems right — lean on Who is right.'),
  ('Slide 7: Every season has meaning in God’s design. Preparation, waiting, assignment, wandering.', 'Seasons of life: Every season has meaning in God’s design. Preparation: God shapes character in quiet, hidden places. Waiting: patience is forged and faith is deepened. Assignment: God calls you to rise and act with courage. Wandering: even here, God’s mercy speaks and restores.'),
  ('Slide 8: Anointed king, tending sheep. 1 Samuel 16:7.', 'Season of preparation: Anointed king. Tending sheep. David was anointed king yet spent years in obscurity tending sheep before the crown ever touched his head. God shapes character in quiet places. “The LORD seeth not as man seeth; for man looketh on the outward appearance, but the LORD looketh on the heart.” 1 Samuel 16:7. Your obscurity is not your obstacle. It is God’s classroom.'),
  ('Slide 9: Waiting is not wasted. Isaiah 40:31.', 'Season of waiting: Waiting is not wasted. In the season of waiting, patience is forged and faith is deepened. Waiting on the LORD is an act of trust, not defeat. “But they that wait upon the LORD shall renew their strength; they shall mount up with wings as eagles; they shall run, and not be weary; and they shall walk, and not faint.” Isaiah 40:31. Renewed strength. Soaring on eagle’s wings. Running without weariness.'),
  ('Slide 10: For such a time as this. Esther 4:14.', 'Season of assignment: For such a time as this. Esther realized her life was positioned by God for a critical moment. Your placement in this moment of history is not coincidence — it is appointment. “Who knoweth whether thou art come to the kingdom for such a time as this?” Esther 4:14. God does not place you in a position without purpose. Your voice, your gifts, your story — positioned for now.'),
  ('Slide 11: Distance from God is never the end of the story. Luke 15:17 to 18.', 'Season of wandering, God’s mercy speaks: Distance from God is never the end of the story. Even in the season of wandering — far from clarity — God’s mercy still speaks. One moment of awakening can redirect a lifetime. “When he came to himself, he said… I will arise and go to my father.” Luke 15:17–18. The father ran toward the returning son. God still runs toward you.'),
  ('Slide 12: Forget what is behind. Reach for what is ahead. Philippians 3:13 to 14.', 'Pressing forward: Forget what is behind. Reach for what is ahead. Life is not merely about drifting through years. It is about pressing toward the mark of God’s calling. “…this one thing I do, forgetting those things which are behind, and reaching forth unto those things which are before, I press toward the mark for the prize of the high calling of God…” Philippians 3:13–14. The Apostle Paul didn’t drift. He pressed.'),
  ('Slide 13: Time moves quietly but relentlessly. Psalm 90:12.', 'The gift of time: Time moves quietly but relentlessly. Every day is a page in the story God is writing through your life. No day is disposable. Each one is purpose-filled. “Teach us to number our days, that we may apply our hearts unto wisdom.” Psalm 90:12. The question is not how many days you have. The question is what you will do with each one.'),
  ('Slide 14: The question returns gently but firmly. Three questions for self-examination.', 'Self-examination: The question returns gently but firmly. Are you walking in obedience, or postponing what God has been asking of you? Are you pursuing purpose, or merely chasing survival? Are you growing into who God designed, or slowly settling for less?'),
  ('Slide 15: God’s invitation remains open. Jeremiah 33:3.', 'God’s open invitation: God’s invitation remains open. Perhaps today is not a day for rushing forward. Perhaps it is a day for realignment — a day to sit quietly before God. “Call unto me, and I will answer thee, and show thee great and mighty things, which thou knowest not.” Jeremiah 33:3. A day to sit quietly before God and pray for realignment.'),
  ('Slide 16: Pray this today. A prayer for realignment.', 'A prayer for realignment: Pray this today. “Lord, reveal where I stand in Your plan. Correct my path where I have wandered. Strengthen me where I have grown weak. And lead me into the purpose for which You created me.” Make it personal. Make it yours. Say it aloud. God hears every word of a seeking heart.'),
  ('Slide 17: The beautiful truth. God is still guiding, still speaking, and His purpose is still unfolding.', 'The beautiful truth: God is still guiding. God is still speaking. God’s purpose is still unfolding. And your place in His plan is still waiting to be embraced. The greatest tragedy is not failure — it is living without discovering why God placed you here.'),
 ]),
 dict(id='beginning-of-wisdom', tab='The Beginning of Wisdom', title='The beginning of wisdom is humility.', blurb='The greatest obstacle to learning is not ignorance but the illusion of knowledge. A ten-slide reflection on humility, teachability and asking better questions, ending with a question for you.', slides=[
  ('Slide 1: The beginning of wisdom is humility. The greatest obstacle to learning is not ignorance, it is the illusion of knowledge.', 'The beginning of wisdom is humility. The greatest obstacle to learning is not ignorance — it is the illusion of knowledge.'),
  ('Slide 2: Most people think ignorance is the enemy. It isn’t.', 'Most people think ignorance is the enemy. It isn’t. The greatest enemy of wisdom is the illusion that you already possess it. The moment you stop learning, you stop growing.'),
  ('Slide 3: A closed mind cannot receive new light. Arrogance blinds, humility reveals.', 'A closed mind cannot receive new light. Knowledge without humility becomes arrogance. Arrogance blinds; humility reveals. The wisest people are not those who know the most. They are those who remain teachable.'),
  ('Slide 4: Pride whispers, no one can teach me. Humility responds, there is always more truth to discover.', 'Pride whispers: “No one can teach me.” Humility responds: “There is always more truth to discover.” Every breakthrough begins where certainty is questioned.'),
  ('Slide 5: The Greek philosopher Socrates admitted the limits of his own understanding: I know that I know nothing.', 'The Greek philosopher Socrates became one of history’s greatest thinkers for a surprising reason. He admitted the limits of his own understanding: “I know that I know nothing.” His wisdom did not begin with certainty. It began with humility.'),
  ('Slide 6: Scripture teaches the same principle. Proverbs 11:2: when pride comes, then comes disgrace, but with humility comes wisdom.', 'Scripture teaches the same principle. “When pride comes, then comes disgrace, but with humility comes wisdom.” Proverbs 11:2. God gives wisdom to hearts that are willing to learn — not to minds that believe they have arrived.'),
  ('Slide 7: Some of history’s greatest discoveries began with one courageous sentence: I may be wrong.', 'Some of history’s greatest discoveries, some of science’s greatest breakthroughs, some of humanity’s deepest transformations began with one courageous sentence: “I may be wrong.” That single confession has corrected false beliefs, healed relationships, and opened the door to truth.'),
  ('Slide 8: At Soul and Reason we are building a community that has the courage to ask better questions.', 'At Soul and Reason, we are not building a community that pretends to have all the answers. We are building a community that has the courage to ask better questions. Because wisdom begins where arrogance ends.'),
  ('Slide 9: Reflection. What belief have you changed your mind about in the last five years?', 'Reflection: What belief have you changed your mind about in the last five years? What truth, experience, or person caused you to change? Growth begins the moment pride gives way to humility. Share your answer below.'),
  ('Slide 10: The beginning of wisdom is humility. Follow for more. Save this post and share it with someone who needs it.', 'The beginning of wisdom is humility. Follow for more. Save this post. Share it with someone who needs it.'),
 ]),
 dict(id='information-and-wisdom', tab='Information &amp; Wisdom', title='The world has never had more information.', blurb='A Soul and Reason reflection: why more information has not made us wiser, and what the soul and reason offer together. A ten-slide reflection, ending with a question for you.', slides=[
  ('Slide 1: The world has never had more information, yet never been more confused. A Soul and Reason reflection.', 'A Soul and Reason reflection. The world has never had more information — yet never been more confused.'),
  ('Slide 2: Information fills the brain; wisdom transforms the life.', 'Information fills the brain; wisdom transforms the life.'),
  ('Slide 3: The internet can answer your questions, but it cannot answer your purpose.', 'The internet can answer your questions, but it cannot answer your purpose.'),
  ('Slide 4: Never has humanity been more connected, yet so lonely.', 'Never has humanity been more connected, yet so lonely.'),
  ('Slide 5: We have mastered communication but forgotten communion.', 'We have mastered communication but forgotten communion.'),
  ('Slide 6: The soul gives life meaning. Reason gives life direction.', 'The soul gives life meaning. Reason gives life direction.'),
  ('Slide 7: Character is wisdom made visible.', 'Character is wisdom made visible.'),
  ('Slide 8: Purpose is found when truth shapes both the soul and the mind.', 'Purpose is found when truth shapes both the soul and the mind.'),
  ('Slide 9: Information changes what you know. Wisdom changes who you are.', 'Information changes what you know. Wisdom changes who you are.'),
  ('Slide 10: The world doesn’t need more information. It needs more wisdom. What do you think the world is lacking most today? Information, wisdom, character. Join the conversation.', 'The world doesn’t need more information. It needs more wisdom. What do you think the world is lacking most today? Information, wisdom, or character? Join the conversation.'),
 ]),
 dict(id='the-plunder', tab='The Plunder', ratio='portrait', title='The Plunder.', blurb='Part one: what did it cost you? When effort is real and so is the loss, how do you tell what took the fruit of your labour, and begin again? An eight-slide reflection on Judges 6.', slides=[
  ('Slide 1: The Plunder, part one, what did it cost you? What if you have spent years building a life you have barely had the chance to enjoy?', 'Part one, what did it cost you? The Plunder. What if you have spent years building a life you have barely had the chance to enjoy?'),
  ('Slide 2: They worked. Then everything disappeared. Judges 6:3 to 6.', 'They worked. Then everything disappeared. Israel planted their crops. The Midianites came and destroyed the produce of the land. Their labour was real. Their effort was real. Their loss was real. They were left impoverished. Judges 6:3–6.'),
  ('Slide 3: Some people are not lazy. They are exhausted from rebuilding.', 'Some people are not lazy. They are exhausted from rebuilding. You recover from one setback, and another arrives. You save, and an emergency empties your account. You trust, and someone betrays you. You start again, but you are starting with less strength than before. Not every hardship has the same cause. But repeated loss can leave a person wondering whether their effort will ever amount to anything.'),
  ('Slide 4: The loss is not always just what left your hands. Proverbs 13:12.', 'The loss is not always just what left your hands. Sometimes it is the confidence you lost. The peace you no longer feel. The opportunities you can never revisit. The part of you that struggles to believe things can work out again. Proverbs 13:12: “Hope deferred maketh the heart sick…”'),
  ('Slide 5: But let us ask the harder question. Who or what is taking the fruit of your labour?', 'But let us ask the harder question. Who or what is taking the fruit of your labour? An unjust system? Someone exploiting your trust? A habit you refuse to confront? Poor boundaries? Circumstances beyond your control? You cannot address every loss the same way. Some things require resistance. Some require wisdom. Some require repentance. Others require grieving what cannot be recovered. Discernment begins when we stop giving every problem the same explanation.'),
  ('Slide 6: The place of your loss does not have to become the limit of your future. Judges 6:11 to 16.', 'The place of your loss does not have to become the limit of your future. In Judges 6, God called Gideon while Israel was still living under Midianite oppression. The circumstances had not yet changed, but the story was not finished. Sometimes the first step towards rebuilding is not possessing more strength. It is finding the courage to respond differently to the reality before you. Judges 6:11–16.'),
  ('Slide 7: Be honest with yourself.', 'Be honest with yourself. What have you lost that you are still trying to recover? And what do you need now: justice, healing, wisdom, accountability, help—or the courage to begin again? You do not have to pretend the loss did not hurt. But you deserve the chance to discover what can still be done.'),
  ('Slide 8: What was lost matters. What remains matters too. Soul and Reason, where the mind meets the soul.', 'What was lost matters. What remains matters too. Do not romanticise your suffering. Do not condemn yourself for every misfortune. And do not surrender your future to what happened in your past. There is still work to do. There is still wisdom to gain. There may still be something worth rebuilding. Soul and Reason: where the mind meets the soul.'),
 ]),
 dict(id='temperament-not-destiny', tab='Temperament Is Not Destiny', title='Temperament is not destiny.', blurb='Temperament &amp; Modern Christianity, part one: the person you naturally are, and the person you are becoming. A ten-slide reflection; part two is coming next.', slides=[
  ('Slide 1: Temperament is not destiny. A Soul and Reason series, part one. The person you naturally are, and the person you are becoming.', 'A Soul and Reason series, part one. Temperament is not destiny: the person you naturally are, and the person you are becoming.'),
  ('Slide 2, the foundation: Human beings differ in disposition.', 'The foundation: Human beings differ in disposition. Some react quickly. Some slowly. Some seek stimulation. Some seek quiet. Some confront. Some withdraw. These differences matter.'),
  ('Slide 3, the limit of temperament: But disposition is not destiny. Two lists show what temperament may influence and what it does not determine.', 'The limit of temperament: But disposition is not destiny. Temperament may influence: emotional reactivity, social energy, pace, sensitivity, assertiveness, risk-taking. It does not determine: wisdom, morality, maturity, integrity, self-control.'),
  ('Slide 4, two paths, one tendency: The same tendency can produce different outcomes.', 'Two paths, one tendency: The same tendency can produce different outcomes. Intensity: courage or aggression. Sensitivity: compassion or hypersensitivity. Quietness: depth or avoidance. Confidence: courage or arrogance.'),
  ('Slide 5, a question worth asking: When someone says that’s just how I am, ask whether that is who you are or simply what comes naturally.', 'A question worth asking: So when someone says, “That’s just how I am,” we should sometimes ask: “Is that who you are — or simply what comes naturally to you?”'),
  ('Slide 6, what maturity actually means: Christian maturity does not mean destroying personality.', 'What maturity actually means: Christian maturity does not mean destroying personality. It means becoming capable of directing what you naturally bring into the world.'),
  ('Slide 7, the biblical pattern: Not erased. Reformed. Redirected. Disciplined. Transformed.', 'The biblical pattern: The biblical story is full of people whose natural tendencies were not the end of their story. Not erased. Reformed. Redirected. Disciplined. Transformed.'),
  ('Slide 8, reframing the question: Not “What temperament am I?” but “What is my temperament becoming?”', 'Reframing the question: The question is not “What temperament am I?” but “What is my temperament becoming?”'),
  ('Slide 9, a narrow truth: Temperament may influence your first impulse.', 'A narrow truth: Temperament may influence your first impulse.'),
  ('Slide 10, the closing thought: It does not have the final authority over your response. Part two, coming next.', 'The closing thought: It does not have the final authority over your response. Part two — coming next.'),
 ]),
 dict(id='confirmation-bias', tab='Confirmation Bias', title='Confirmation Bias.', blurb='The Blind Spots Within: when the mind distorts what the heart is willing to believe. An eight-slide reflection with two verses of Scripture and four questions to ask before you decide.', slides=[
  ('Slide 1: Confirmation Bias. You do not always seek the truth. Sometimes, you seek proof that you are already right. A magnifying glass over a grid of dots.', 'The blind spots within: Confirmation Bias. You do not always seek the truth. Sometimes, you seek proof that you are already right. When the mind distorts what the heart is willing to believe.'),
  ('Slide 2, the pattern: The mind becomes a courtroom.', 'The pattern: The mind becomes a courtroom. We notice the messages that support our opinion and dismiss the ones that challenge it. In relationships, church, politics, and everyday disagreements, the mind can turn evidence into a courtroom where we are both lawyer and judge.'),
  ('Slide 3, what is happening in the mind: A mind that filters. A diagram shows all the evidence passing through a filter so the mind keeps only part of it.', 'What is happening in the mind: A mind that filters. Confirmation bias is the tendency to favour information that supports an existing belief while overlooking or discounting conflicting evidence. It can happen without deliberate dishonesty.'),
  ('Slide 4, the scripture connection: Proverbs 18:13 and 1 Thessalonians 5:21 (KJV).', 'The scripture connection: Scripture on judging well. “He that answereth a matter before he heareth it, it is folly and shame unto him.” Proverbs 18:13, KJV. “Prove all things; hold fast that which is good.” 1 Thessalonians 5:21, KJV. Neither verse names confirmation bias. Together, they point toward its remedy: hear first, then test.'),
  ('Slide 5, the blind spot: Fed, not tested. An illustrative chart shows how strong a belief feels rising while how much it has been tested stays flat.', 'The blind spot: Fed, not tested. The danger is not simply being wrong; it is becoming skilled at defending the wrong thing. A belief can feel stronger because you keep feeding it, not because it has been tested. (Illustration: time spent feeding the belief.)'),
  ('Slide 6, practise clearer thinking: Before deciding, ask four questions.', 'Practise clearer thinking: Before deciding, ask: 1. What evidence would change my mind? 2. Read the strongest fair argument against your position. 3. Separate what you know from what you assume. 4. Give the other person’s full explanation a hearing.'),
  ('Slide 7, the heart check: Am I searching for truth, or collecting ammunition for my existing opinion?', 'The heart check: Am I searching for truth—or collecting ammunition for my existing opinion? Humility makes room for correction.'),
  ('Slide 8, closing reflection: Hear before you conclude. Test before you hold.', 'Closing reflection: Hear before you conclude. Test before you hold. The mind will defend what it already believes. Wisdom listens first, then tests honestly. Reflect: What is one belief you have never honestly tested? Where the mind meets the soul.'),
 ]),
 dict(id='the-becoming', tab='The Becoming', title='The Becoming.', blurb='Life is more than arriving. A nine-part reflection on growing, unlearning and the person you are becoming along the way.', slides=[
  ('Cover: Life is more than arriving. Five stick figures, from a child to an older person with a walking stick, walk toward a rising sun. Instalment 1, the art of becoming.', 'Instalment 1, the art of becoming: Life is more than arriving.'),
  ('The hook: The art of becoming.', 'The hook: The art of becoming. You spend so much of your life trying to become somebody that you may forget to pay attention to the person you are becoming.'),
  ('The human experience: Remember who you were ten years ago?', 'The human experience: Remember who you were ten years ago? The things you believed. The dreams you entertained. The fears you couldn’t explain. The people you thought would always remain. The future you imagined for yourself. Some things happened differently. Some people left. Some dreams changed. Some expectations disappointed you. Some experiences introduced you to parts of yourself you never knew existed. And here you are. A little different. Perhaps a little wiser. Still learning.'),
  ('The deeper realisation: There is more to human development than growing older.', 'The deeper realisation: There is more to human development than growing older. A child develops through discovery. A teenager negotiates identity and belonging. A young adult encounters independence and responsibility. A middle-aged person may confront the tension between personal aspirations and accumulated responsibilities. An older person may find themselves reflecting on meaning, relationships, mortality and legacy. Different seasons. Different questions. But one common experience: the continuous formation of a human life.'),
  ('The uncomfortable truth: Growing older does not automatically make you mature.', 'The uncomfortable truth: Growing older does not automatically make you mature. You can accumulate years without accumulating wisdom. You can acquire qualifications without developing discernment. You can gain influence without developing integrity. You can achieve everything you once desired and still struggle to understand yourself. Time changes your age. But growth requires awareness, learning, reflection and intentional participation.'),
  ('The invisible work: Not all progress announces itself.', 'The invisible work: Not all progress announces itself. Sometimes growth looks like: recognising when you are wrong. Learning to listen without becoming defensive. Taking responsibility for your decisions. Walking away from destructive patterns. Apologising without making excuses. Learning to manage your emotions rather than allowing them to manage you. Choosing integrity when compromise would be easier. These may never attract applause, but they are significant developments in a person’s life.'),
  ('The necessity of unbecoming: Becoming also requires unbecoming.', 'The necessity of unbecoming: Becoming also requires unbecoming. There are beliefs you must reconsider. Habits you must confront. Expectations you must release. Wounds you must acknowledge. Patterns you must interrupt. And versions of yourself you must stop defending simply because they are familiar. You cannot deliberately develop into someone different while refusing to examine what needs to change. Growth is not always an addition. Sometimes, it begins with an honest subtraction.'),
  ('The scriptural illumination: Romans 12:2 and Philippians 1:6 (KJV).', 'The scriptural illumination. Romans 12:2 (KJV): “And be not conformed to this world: but be ye transformed by the renewing of your mind, that ye may prove what is that good, and acceptable, and perfect, will of God.” Transformation involves renewal. It challenges us to examine the patterns that shape our thinking, question what we have accepted without reflection and allow God’s truth to influence the way we live. Philippians 1:6 (KJV) further reminds us: “Being confident of this very thing, that he which hath begun a good work in you will perform it until the day of Jesus Christ:” There is divine grace in the journey. There is also a responsibility to respond to that grace.'),
  ('The personal examination: Beyond asking what have I achieved, consider asking seven questions about who you are becoming.', 'The personal examination: Beyond asking, “What have I achieved?” consider asking: What have I learned about myself? What have I had to unlearn? Has my understanding of people become deeper? Am I becoming more responsible with my words and decisions? Have I developed the courage to confront my weaknesses? Is my character keeping pace with my ambitions? Am I becoming someone whose presence contributes meaningfully to the lives of others? Do not merely evaluate the distance you have travelled. Examine the person travelling.'),
  ('The closing thought: You are not a finished story.', 'The closing thought: You are not a finished story. You are a life entrusted with the responsibility of growth. Do not despise your beginnings. Do not glorify your past. Do not become so consumed by your future that you neglect the work required of you today. Learn. Reflect. Unlearn. Rebuild. Mature. Become deliberately. Because life is not merely about what you eventually become known for. It is also about who you become along the way.'),
  ('Series sign-off: The Becoming. The journey of becoming who you were created to be. Soul and Reason, where the mind meets the soul.', 'The Becoming: the journey of becoming who you were created to be. Soul and Reason: where the mind meets the soul.'),
 ]),
 dict(id='cup-runneth-over', tab='My cup runneth over', title='My cup runneth over.', blurb='A ten-slide reflection on Psalm 23:5: can your cup overflow while you still feel empty?', slides=[
 ('Slide 1: My cup runneth over. Can your cup overflow while you still feel empty? Anchor scripture: Psalm 23:5 (KJV).', 'Part 1, the paradox of an overflowing cup: My cup runneth over. Can your cup overflow while you still feel empty? Anchor scripture: Psalm 23:5 (KJV).'),
 ('Slide 2: You got what you prayed for.', 'The paradox: You got what you prayed for. Yet somehow, you are already thinking about what comes next.'),
 ('Slide 3: What once felt extraordinary can become ordinary.', 'The human mind: What once felt extraordinary can become ordinary. The achievement remains. The excitement fades. A new desire takes its place.'),
 ('Slide 4: How much is enough?', 'The deeper question: How much is enough? If every achievement creates another demand, when will you permit yourself to be satisfied?'),
 ('Slide 5: Desire can keep moving the finish line.', 'The psychology: Desire can keep moving the finish line. We often adapt to positive changes and begin treating yesterday’s blessings as today’s expectations.'),
 ('Slide 6: David saw more than an empty table.', 'The scripture: David saw more than an empty table. “Thou anointest my head with oil; my cup runneth over.” Psalm 23:5 (KJV).'),
 ('Slide 7: Gratitude is not denial.', 'The distinction: Gratitude is not denial. You can acknowledge what is missing without becoming blind to what is present.'),
 ('Slide 8: Recognise. Appreciate. Steward. Share.', 'The application: Recognise. Appreciate. Steward. Share. See what you have. Address what you need. Use what you possess wisely.'),
 ('Slide 9: Have you postponed gratitude until everything is perfect?', 'Reflection: Have you postponed gratitude until everything is perfect? What blessing have you become too familiar with to appreciate?'),
 ('Slide 10: My cup runneth over. Soul and Reason, where the mind meets the soul.', 'My cup runneth over. Not a denial of what is missing, but an awakening to what is present. Soul and Reason: where the mind meets the soul.'),
 ]),
]

def _series():
    import json as _j
    ser = _j.load(open(os.path.join(SRC, 'series.json'), encoding='utf-8'))
    ids = [c['id'] for c in CAROUSELS]; seen = [i for g in ser for i in g['items']]
    missing = [i for i in ids if i not in seen]; dup = sorted({i for i in seen if seen.count(i) > 1}); unknown = [i for i in seen if i not in ids]
    if missing or dup or unknown:
        raise SystemExit('series.json must list every carousel exactly once. missing=%s duplicated=%s unknown=%s' % (missing, dup, unknown))
    info = {}
    for gi, g in enumerate(ser):
        for pi, cid in enumerate(g['items']):
            if pi + 1 < len(g['items']): nxt = (g['items'][pi + 1], 'Read next in this series')
            elif gi + 1 < len(ser): nxt = (ser[gi + 1]['items'][0], 'Start the next series: ' + ser[gi + 1]['title'])
            else: nxt = None
            info[cid] = dict(series=g['title'], pos=pi + 1, total=len(g['items']), next=nxt)
    return ser, info

def _title_of(cid):
    import html as _h
    c = next(c for c in CAROUSELS if c['id'] == cid)
    return c['tab']

def _panel(c, first):
    n = len(c['slides']); cid = c['id']
    _info = _series()[1].get(cid)
    series_tag = ''
    next_btn = ''
    if _info:
        series_tag = '<p class="cs-series-tag">%s &middot; Part %d of %d</p>' % (_info['series'], _info['pos'], _info['total'])
        if _info['next']:
            next_btn = '<button type="button" class="btn btn-ghost cs-readnext" data-open="%s" hidden>%s &rarr;</button>' % (_info['next'][0], _info['next'][1])
    figs = ''.join(
        f'<figure class="cs-slide" role="group" aria-roledescription="slide" aria-label="{i} of {n}"><img src="assets/carousel/{cid}/slide-{i:02d}.jpg" alt="{alt}" width="{1440 if c.get('ratio')=='landscape' else 1080}" height="{1350 if c.get('ratio')=='portrait' else 1080}" loading="lazy" decoding="async"></figure>'
        for i, (alt, _) in enumerate(c['slides'], 1))
    texts = ''.join(f'<li>{t}</li>' for _, t in c['slides'])
    video_html = ('<details class="cs-video"><summary>Watch this carousel as a video</summary><video controls playsinline preload="none" poster="assets/carousel/%s/poster.webp" width="720" height="900"><source src="assets/carousel/%s/%s" type="video/mp4">Your browser cannot play this video. The slides above carry the same words.</video></details>' % (cid, cid, c['video'])) if c.get('video') else ''
    h = 'h2' if first else 'h2'
    return f"""<div class="cs-panel{' is-active' if first else ''}{' cs-portrait' if c.get('ratio')=='portrait' else ''}{' cs-landscape' if c.get('ratio')=='landscape' else ''}" id="panel-{cid}" role="tabpanel" aria-labelledby="tab-{cid}" data-count="{n}">
  <div class="cs-grid">
    <div class="cs-copy">
      {series_tag}
      <{h} class="cs-title">{c['title']}</{h}>
      <p class="lede">{c['blurb']}</p>
      <div class="cs-actions">
        <a class="btn btn-primary cs-follow" href="{TIKTOK}" target="_blank" rel="noopener">{ICON_TT}<span>Follow Soul and Reason on TikTok for more</span></a>
        <a class="btn btn-ghost" href="#signup-bar">Get the next one by email</a>
        <button type="button" class="btn btn-ghost cs-save" aria-pressed="false" hidden>Save this slide to My Space</button>
        {next_btn}
      </div>
      <p class="cs-savemsg" role="status" aria-live="polite"></p>
      {video_html}
      <details class="cs-text"><summary>Read this carousel as text</summary><ol>{texts}</ol></details>
    </div>
    <div class="cs-viewer" aria-label="Carousel: {c['title']}">
      <div class="cs-track" tabindex="0" role="region" aria-roledescription="carousel" aria-label="{c['title']} slides. Swipe or use the arrow keys.">{figs}</div>
      <div class="cs-bar">
        <button type="button" class="cs-btn cs-prev" aria-label="Previous slide" disabled>&larr;</button>
        <span class="cs-count" aria-live="polite">01 / {n:02d}</span>
        <button type="button" class="cs-btn cs-next" aria-label="Next slide">&rarr;</button>
      </div>
    </div>
  </div>
</div>"""

def carousel_section():
    tabs = ''.join(
        f'<button type="button" class="cs-tab{" is-active" if i == 0 else ""}" role="tab" id="tab-{c["id"]}" aria-controls="panel-{c["id"]}" aria-selected="{"true" if i == 0 else "false"}" data-panel="panel-{c["id"]}">{c["tab"]}{"<em>Newest</em>" if i == 0 else ""}</button>'
        for i, c in enumerate(CAROUSELS))
    panels = ''.join(_panel(c, i == 0) for i, c in enumerate(CAROUSELS))
    import json as _j, html as _h
    ser, _ = _series()
    day = (_j.load(open(os.path.join(SRC, 'rhythm.json'), encoding='utf-8')).get('publishDay') or '').strip()
    rhythm = ('New carousel every %s.' % _h.escape(day)) if day else 'New carousels are posted on TikTok first.'
    cards = ''.join(
        '<div class="cs-ser" data-series="%s"><h3>%s</h3><p>%s</p><ol>%s</ol><p class="cs-ser-prog" aria-live="polite"></p></div>' % (
            g['id'], g['title'], g['blurb'],
            ''.join('<li><button type="button" class="cs-ser-item" data-open="%s">%s</button></li>' % (cid, _title_of(cid)) for cid in g['items']))
        for g in ser)
    series_html = '<div class="cs-series" aria-label="Reading series"><div class="cs-series-head"><strong>Reading series</strong><span>Start anywhere, or follow a series in order.</span></div><div class="cs-ser-grid">' + cards + '</div><p class="cs-rhythm">' + rhythm + ' <a href="#signup-bar">Get each one by email</a>.</p></div>'
    return f"""<section class="belong carousel-sec" id="latest-carousel" aria-labelledby="cs-head">
  <div class="wrap">
    <div class="section-head reveal" style="margin-bottom:26px;"><div class="eyebrow" id="cs-head">CAROUSELS</div></div>
    {series_html}
    <div class="cs-tabs reveal" role="tablist" aria-label="Choose a carousel">{tabs}</div>
    <div class="cs-panels reveal">{panels}</div>
  </div>
</section>
"""

def follow_band():
    return f"""<section class="follow-band" aria-label="Follow on TikTok"><div class="wrap"><div><strong>Follow Soul and Reason on TikTok for more.</strong><span>New carousels are posted there first.</span></div><a class="btn btn-ghost" href="{TIKTOK}" target="_blank" rel="noopener">{ICON_TT}<span>@soulandreason2026</span></a></div></section>
"""

# ================================================================= HOME
def today_section(compact=False):
    import json, html as _h, datetime as _dt
    esc = lambda x: _h.escape(str(x), quote=True)
    def load(n, default):
        try: return json.load(open(os.path.join(SRC, n), encoding='utf-8'))
        except Exception: return default
    def jdump(o): return json.dumps(o, ensure_ascii=False).replace('</', '<\\/')
    lagos = _dt.timezone(_dt.timedelta(hours=1))
    now = _dt.datetime.now(lagos)
    # --- thought for today (JS recomputes from the visitor's own date; this is the fallback for the build day)
    # The Word replaces the old daily-scripture pool: today's reading from the twelve monthly volumes (tools/src/word-today.json, built from the .docx files).
    # The page's script picks the reading for the visitor's own date; this markup is the no-script fallback (Day 1).
    WT = load('word-today.json', {'items': []}); wi = WT.get('items', [])
    ART_MAP = load('art-map.json', {})
    def _cut(x, n=330):
        x = x.strip()
        return x if len(x) <= n else x[:n].rsplit(' ', 1)[0].rstrip(',;:') + '…'
    d = {'label': 'KJV', 'launch': '2027-01-01', 'items': [{'n': x['n'], 'd': x['d'], 't': x['t'], 'r': x['r'], 'q': _cut(x['q']), 'k': x['k'], 'a': ART_MAP.get(str(x['n']))} for x in wi]}
    items = d['items']
    print('The Word: %d readings on the home and Daily pages' % len(items))
    if items:
        t = items[0]; thought_art = t.get('a') if t.get('a') is not None else t['n'] % 13; word_day = t['n']
        thought = '<h2 class="ws-title" id="tdTitle">%s</h2><blockquote class="ws-quote" id="tdQuote" translate="no" lang="en">%s</blockquote><p class="ws-ref" id="tdRef" translate="no">%s &middot; %s</p>' % (esc(t['t']), ('&ldquo;%s&rdquo;' % esc(t['q'])) if t['k'] == 'verse' else esc(t['q']), esc(t['r']), esc(d['label']))
    else: thought = '<p class="sp-fine">Check back tomorrow.</p>'; thought_art = 0; word_day = 1
    # --- what's new (newest first, at most three, only https links)
    news = sorted([n for n in load('whats-new.json', []) if n.get('title') and (str(n.get('url', '')).startswith('https://') or re.fullmatch(r'read-[a-z0-9-]+\.html', str(n.get('url', ''))))], key=lambda n: str(n.get('date', '')), reverse=True)[:3]
    def fdate(x):
        try: return _dt.date.fromisoformat(x).strftime('%d %b %Y').lstrip('0')
        except Exception: return ''
    newhtml = ''.join('<li><a href="%s"%s><span class="td-kind">%s</span><strong>%s</strong><span>%s</span><span class="td-date">%s</span></a></li>' % (esc(n['url']), '' if n['url'].startswith('read-') else ' target="_blank" rel="noopener"', esc(n.get('kind', 'New')), esc(n['title']), esc(n.get('text', '')), esc(fdate(str(n.get('date', ''))))) for n in news)
    newcard = ('<div class="td-card" id="td-new"><div class="k">What&rsquo;s new</div><ul class="td-news">%s</ul></div>' % newhtml) if news else ''
    # --- coming up (past events are dropped at build AND hidden by the page itself as time passes)
    ev = []
    for e in load('events.json', []):
        try:
            st = _dt.datetime.fromisoformat(e['start']); en = _dt.datetime.fromisoformat(e['end']) if e.get('end') else st + _dt.timedelta(minutes=90)
            if st.tzinfo is None or not e.get('title'): continue
        except Exception: continue
        link = str(e.get('link', '')); link = link if link.startswith('https://') else ''
        ev.append({'id': re.sub(r'[^a-z0-9-]', '', str(e.get('id') or e['title']).lower().replace(' ', '-'))[:40] or 'event', 'title': str(e['title'])[:120], 'start': st.isoformat(), 'end': en.isoformat(),
                   'where': str(e.get('where', ''))[:80], 'description': str(e.get('description', ''))[:300], 'link': link, 'linkLabel': str(e.get('linkLabel') or 'Join')[:30], '_e': en})
    ev = sorted([e for e in ev if e['_e'] > now], key=lambda e: e['start'])[:6]
    for e in ev: e.pop('_e')
    def fwhen(e):
        st = _dt.datetime.fromisoformat(e['start']); return st.strftime('%a %d %b %Y, %I:%M %p').replace(' 0', ' ').lstrip('0') + ' (UTC%s)' % st.strftime('%z')[:3] + (':' + st.strftime('%z')[3:] if st.strftime('%z')[3:] != '00' else '')
    evhtml = ''.join('<li class="td-ev"><strong>%s</strong><span>%s</span>%s</li>' % (esc(e['title']), esc(fwhen(e)), ('<span>%s</span>' % esc(e['where'])) if e['where'] else '') for e in ev)
    evcard = '<div class="td-card" id="td-events"><div class="k">Coming up</div><ul class="td-evs" id="tdEvs">%s</ul><p class="sp-fine" id="tdEvEmpty"%s>No live sessions are scheduled right now. When one is planned, it will appear here with the time shown in your own time zone.</p></div>' % (evhtml, ' hidden' if ev else '')
    dots = ''.join('<li data-d="%d"></li>' % i for i in range(1, 32))
    frame = ('<figure class="ws-frame" id="tdFrame"><div class="ws-aurora" aria-hidden="true"><i></i><i></i><i></i></div>'
             '<div class="ws-arch" aria-hidden="true"><div class="ws-archin"><img id="tdArt" data-a="%d" src="assets/scripture/art%d.jpg" alt="" width="736" height="1104" decoding="async"><span class="ws-rays"></span></div>'
             '<span class="ws-motes"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></span></div>'
             '<figcaption class="ws-inner"><div class="ws-eyebrow"><span class="ws-kick" id="tdKick">The Word &middot; Opens 1 January 2027</span><span class="ws-date" id="tdDate"></span></div>'
             '%s'
             '<p class="ws-more"><button type="button" class="td-expand" id="tdExpand" hidden aria-expanded="false">Read more</button><button type="button" class="td-share" id="tdShare">Share</button></p>'
             '<p class="ws-cta"><a class="btn btn-primary" id="tdRead" href="the-word-january.html#day-%d">Read today&rsquo;s full reading &rarr;</a><a class="link" href="the-word.html#word-subscribe">Get it by email each morning</a></p>'
             '<ol class="ws-dots" aria-label="Where today falls in the month volume" role="presentation">%s</ol></figcaption></figure>') % (thought_art, thought_art, thought, word_day, dots)
    if compact:
        evcard = ''
        newcard = '<p class="td-moreline"><a class="link" href="daily.html">New on the site, upcoming sessions and every carousel &rarr;</a></p>'
    return '''<section class="belong tight today" id="today" aria-label="Today on Soul and Reason"><div class="wrap">
  %s
  <div class="td-grid">
    %s
    %s
  </div>
  <script type="application/json" id="dailyData">%s</script><script type="application/json" id="eventsData">%s</script>
</div></section>
''' % (frame, newcard, evcard, jdump(d), jdump(ev))

def build_daily():
    st = '''<section class="stage3d" id="stage3d" aria-label="An open Bible with light rising from its pages (decorative)">
  <img class="st-poster" src="assets/scripture/frame-bible.jpg" alt="" width="736" height="920" loading="lazy" decoding="async">
  <canvas aria-hidden="true"></canvas>
  <div class="st-cap"><p>The Word, opened.</p><small class="st-hint">Tap or click the book to turn a page &middot; drag to look around</small><a class="btn btn-ghost" href="#today">Read today&rsquo;s scripture</a></div>
</section>
'''
    ph = page_head('daily', 'INSIGHTS', 'What is <span class="accent">new</span> and worth reading.', 'Today\u2019s reading of The Word, what is new, and every carousel, each with a text version of every slide.', [('today', 'Today'), ('latest-carousel', 'Carousels')])
    return '<main id="main">' + ph + st + DIV.join(['', today_section(), sec_insights(), carousel_section()]) + '</main>\n'

from urllib.parse import quote as _quote
def _q(t): return _quote(t, safe='')
TR_SUBJECT = 'Soul and Reason Edifying Room'
REACH_MSG = "Hello there, I'm reaching out to you from Soul and Reason Edifying Room"
REACH = {'wa': 'https://wa.me/2348039776450?text=' + _q(REACH_MSG), 'em': 'mailto:soulandreason2026@gmail.com?subject=' + _q(TR_SUBJECT) + '&amp;body=' + _q(REACH_MSG + '\n\n')}
REACH_SHEET = '''
<div class="reach-sheet" id="reachSheet" role="dialog" aria-modal="true" aria-labelledby="reachH" hidden>
  <div class="reach-card" tabindex="-1">
    <button type="button" class="reach-x" data-reach-close aria-label="Close">&times;</button>
    <div class="k">THE EDIFYING ROOM</div>
    <h2 id="reachH">Reach out to a counsellor</h2>
    <p>A real person from the Soul and Reason receiving team reads every message. Choose the way that is easiest for you; a short hello is already written.</p>
    <div class="reach-opts">
      <a class="btn btn-primary" href="%(wa)s" target="_blank" rel="noopener">WhatsApp<span class="sr-only"> (opens in a new tab)</span></a>
      <a class="btn btn-ghost" href="%(em)s">Email</a>
      <a class="btn btn-ghost" href="edifying-room.html#tr-team">Meet the counsellors</a>
    </div>
    <p class="reach-fine">Prefer to write privately? <a href="edifying-room.html">Write to a counsellor in the Edifying Room</a>. This is not an emergency service: in danger or crisis, please contact your local emergency services first.</p>
  </div>
</div>
''' % REACH

def sec_paths():
    paths = '''<section class="belong tight" id="paths">
  <div class="wrap">
    <div class="section-head reveal">
      <div class="eyebrow">START HERE</div>
      <h2>Four kinds of people find their way here.</h2>
      <p class="lede">Tell us which one is you, and skip straight to what matters.</p>
    </div>
    <div class="belong-grid reveal pl-list" data-count="4">
      <a class="path-card" href="books.html"><div class="k">Readers</div><h3>New to Soul &amp; Reason</h3><p>Start with Y.O.U. &mdash; the clearest door into everything else.</p><span class="go">Start with the book &rarr;</span></a>
      <a class="path-card" href="about.html#framework"><div class="k">Researchers &amp; Educators</div><h3>Working in this field already</h3><p>Read the framework behind everything we build.</p><span class="go">Read the framework &rarr;</span></a>
      <a class="path-card" href="about.html#philosophy"><div class="k">Churches &amp; Organizations</div><h3>Considering Soul &amp; Reason for your community</h3><p>See the six disciplines and the thinking behind them.</p><span class="go">See the pillars &rarr;</span></a>
      <a class="path-card" href="join.html#support"><div class="k">Partners &amp; Supporters</div><h3>Want to help build this</h3><p>Become a partner, or support the work one copy at a time.</p><span class="go">Ways to support &rarr;</span></a>
    </div>
  </div>
</section>
'''
    return paths

def sec_insights():
    pick = [ITEMS[k] for k in ('when-the-lord-is-your-shepherd', 'information-and-wisdom', 'temperament-not-destiny')]
    def _mins(it):
        words = sum(len(_plain(t).split()) for _, t in it['c']['slides']) if it['kind'] == 'carousel' else sum(len(b.get('p', '').split()) for b in it['a']['body'])
        return max(1, round(words / 220))
    def _in_card(it, lead=False):
        sj = SUBJ[it['subjects'][0]]['name']
        meta = '%s &middot; %d min read' % (sj, _mins(it)) + ((' &middot; %d slides' % it['n']) if it['kind'] == 'carousel' else '')
        return '<a class="in-card%s" href="read-%s.html"><div class="in-k">%s</div><h3>%s</h3><p>%s</p><span class="in-go">Read the reflection &rarr;</span></a>' % (' in-lead' if lead else '', it['id'], meta, it['title'], _clip(it['blurb'], 210 if lead else 130))
    insights = '''<section class="sec-light" id="insights" aria-labelledby="in-h">
  <div class="wrap">
    <div class="section-head reveal"><div class="eyebrow">INSIGHTS</div><h2 id="in-h">Reflections to read slowly.</h2><p class="lede">Verse by verse, idea by idea: selected pieces from across the six subjects, each with its full text.</p></div>
    <div class="in-grid reveal">%s%s%s</div>
    <p class="in-more reveal"><a href="daily.html#latest-carousel">Every carousel and reading series &rarr;</a><a href="subjects.html">Browse by subject &rarr;</a></p>
  </div>
</section>
''' % (_in_card(pick[0], True), _in_card(pick[1]), _in_card(pick[2]))
    return insights

RESUME = '<section class="resume" id="resumeSlot" aria-label="Continue where you left off" hidden><div class="wrap"><p><span class="rs-k">Continue where you left off</span><a class="rs-t-a" href="the-word.html"><span class="rs-t"></span> &rarr;</a><button type="button" class="rs-x" aria-label="Forget my place">&times;</button></p></div></section>'

def build_home():
    hero = '''<main id="main"><section class="xmas" id="christmas" aria-labelledby="xmas-h" hidden>
  <div class="xmas-in">
    <img class="xmas-card" src="assets/img/christmas-2026.jpg" width="1200" height="1200" decoding="async" alt="Merry Christmas from Soul and Reason. &ldquo;Christmas is not merely the celebration of a birth; it is the revelation of divine love, the intersection of eternity and time, and the profound declaration that humanity was worth heaven&rsquo;s pursuit.&rdquo;">
    <div class="xmas-copy">
      <h2 id="xmas-h">A blessed Christmas to you and your household</h2>
      <p>Pass the greeting on to someone who needs to hear that they were worth pursuing.</p>
      <div class="xmas-ctas">
        <button type="button" class="btn btn-primary" id="xmasShare">Share this greeting</button>
        <a class="xmas-save" href="assets/img/christmas-2026.jpg" download="Merry Christmas from Soul and Reason.jpg">Save the picture</a>
      </div>
      <p class="xmas-said" id="xmasSaid" role="status"></p>
    </div>
  </div>
</section>
<script>if(Date.now()<Date.parse(\'2026-12-31T18:00:00+01:00\'))document.getElementById(\'christmas\').hidden=false;</script>
<section class="hero" id="top" tabindex="-1">
  <div class="threshold" id="threshold" aria-hidden="true"><div class="th-light"></div><div class="th-css"><i></i><i></i><i></i><i></i><i></i><i></i></div><canvas></canvas></div>
  <div class="hero-content">
    <h1 class="hero-title">Where the Mind<br>Meets the <span class="accent">Soul</span></h1>
    <p class="hero-sub">A Christian institution of thought and formation. Through philosophy, psychology, morality, metaphysics, spirituality and Scripture, Soul and Reason examines what a person is, how a person is formed, and how a life may be well lived.</p>
    <div class="hero-ctas">
      <a href="join.html#paths" class="btn btn-primary" id="heroPrimary">Find your path</a>
      <a href="edifying-room.html#tr-team" class="btn btn-reach" data-reach id="heroReach"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20.5l1.4-4.6A8 8 0 1 1 21 12z"/></svg>Reach out to a counsellor</a>
    </div>
    <p class="hero-more"><a href="#subjects" id="heroSecondary">Explore the six subjects</a><span class="hm-dot" aria-hidden="true"> · </span><span class="hm-heavy">Carrying something heavy? <a href="edifying-room.html#edifying-room">Enter the Edifying Room</a></span></p>
    @@HV100@@
    <div class="hero-pillars" aria-label="The six subjects">@@PILLARS@@</div>
  </div>
</section>
'''
    books = '''<section class="belong tight" id="books-hint" aria-labelledby="bk-h">
  <div class="wrap">
    <div class="section-head reveal"><div class="eyebrow">BOOKS, AVAILABLE NOW</div><h2 id="bk-h">Three books. Start where you are.</h2></div>
    <div class="bk-duo bk-trio reveal">
      <article class="bk-mini bk-lead">
        <a class="bk-cover" href="codex.html" tabindex="-1" aria-hidden="true"><img src="assets/books/codex-ae9fa6de57.jpg" alt="" width="400" height="600" loading="lazy" decoding="async"></a>
        <div><div class="k">Twelve months of clarity</div><h3><a href="codex.html">The Mind Declutter Codex</a></h3><p>&ldquo;There is a quiet kind of tiredness that sleep does not fix.&rdquo;</p>
        <p class="bk-actions"><a class="btn btn-primary" href="codex.html#preview">Read a free sample</a><a class="btn btn-ghost btn-price" href="https://payhip.com/b/9L1zs" target="_blank" rel="noopener" aria-label="Buy The Mind Declutter Codex now, $12, regular price $15">Buy &mdash; <strong>$12</strong> <s class="price-was" aria-hidden="true">$15</s></a><a class="sel-link" href="https://selar.com/wj7676m793" target="_blank" rel="noopener">or on Selar<span class="sr-only"> (opens in a new tab)</span> &#8599;</a></p></div>
      </article>
      <article class="bk-mini">
        <a class="bk-cover" href="human-continuum.html" tabindex="-1" aria-hidden="true"><img src="assets/books/continuum-aac2739ca0.jpg" alt="" width="480" height="673" loading="lazy" decoding="async"></a>
        <div><div class="k">Understanding the whole person</div><h3><a href="human-continuum.html">The Human Continuum</a></h3><p>&ldquo;Each of these descriptions is true. None is the whole truth.&rdquo;</p>
        <p class="bk-actions"><a class="btn btn-primary" href="human-continuum.html#preview">Read a free sample</a><a class="btn btn-ghost btn-price" href="https://payhip.com/b/5EG2X" target="_blank" rel="noopener" aria-label="Buy The Human Continuum now, $6, regular price $9">Buy &mdash; <strong>$6</strong> <s class="price-was" aria-hidden="true">$9</s></a><a class="sel-link" href="https://selar.com/13l72q622c" target="_blank" rel="noopener">or on Selar<span class="sr-only"> (opens in a new tab)</span> &#8599;</a></p></div>
      </article>
      <article class="bk-mini">
        <a class="bk-cover" href="you.html" tabindex="-1" aria-hidden="true"><img src="assets/img/book-cover.jpg" alt="" width="400" height="560" loading="lazy" decoding="async"></a>
        <div><div class="k">Identity and purpose</div><h3><a href="you.html">Y.O.U.</a></h3><p>&ldquo;The greatest tragedy isn&rsquo;t dying without success. It&rsquo;s living without knowing who you are.&rdquo;</p>
        <p class="bk-actions"><a class="btn btn-primary" href="you.html#preview" id="freeSample">Read a free sample</a><a class="btn btn-ghost btn-price" href="https://payhip.com/b/LA3g1" target="_blank" rel="noopener" aria-label="Buy Y.O.U. now, $5, reduced from $8">Buy &mdash; <strong>$5</strong> <s class="price-was" aria-hidden="true">$8</s></a><a class="sel-link" href="https://selar.com/7176e63066" target="_blank" rel="noopener">or on Selar<span class="sr-only"> (opens in a new tab)</span> &#8599;</a></p></div>
      </article>
    </div>
    <p class="more-link reveal"><a href="books.html">See all three books and what is coming &rarr;</a> <span class="ml-sep" aria-hidden="true">&middot;</span> <a href="https://payhip.com/okechukwuvalentine" target="_blank" rel="noopener">The Payhip store<span class="sr-only"> (opens in a new tab)</span> &#8599;</a> <span class="ml-sep" aria-hidden="true">&middot;</span> <a href="https://selar.com/m/okechukwu-valentine1" target="_blank" rel="noopener">The Selar store<span class="sr-only"> (opens in a new tab)</span> &#8599;</a></p>
  </div>
</section>
'''
    paths = json.load(open(os.path.join(SRC, 'guidance.json'), encoding='utf-8'))['paths']
    first = ['overwhelm', 'hurt', 'weary', 'far-from-god', 'decision', 'relationships', 'purpose', 'meaning']
    assert set(first) <= {x['id'] for x in paths}
    chip = lambda x: '<li><a href="edifying-room.html#carry-%s">%s</a></li>' % (x['id'], _hh.escape(x['title']))
    by_id = {x['id']: x for x in paths}
    chips = ''.join(chip(by_id[i]) for i in first)
    rest = [chip(x) for x in paths if x['id'] not in first]
    hub = '''<section class="belong tight" id="support-hub" style="background:var(--navy-raised);">
  <div class="wrap">
    <div class="section-head reveal">
      <div class="eyebrow">THE EDIFYING ROOM</div>
      <h2>What are you carrying?</h2>
      <p class="lede">Choose the nearest one. You will get a verse to stand on, a question, one step, and a way to reach a person. Choosing sends nothing to anyone.</p>
    </div>
    <ul class="carry-chips reveal">@@CHIPS@@</ul>
    <details class="carry-more reveal"><summary>@@N@@ more</summary><ul class="carry-chips">@@REST@@</ul></details>
    <p class="carry-own reveal">None of these? <a href="edifying-room.html#edifying-room">Say it in your own words to the team</a>, or <a href="clarity-desk.html">search the books and daily readings at the Clarity Desk</a>.</p>
    <div class="reach-strip reveal" id="reach-strip"><div><div class="k">Prefer to message a counsellor directly?</div><p>One message is enough. It opens with a short hello already written for you.</p></div>
      <div class="reach-btns"><a class="btn btn-primary" href="%(wa)s" target="_blank" rel="noopener">WhatsApp a counsellor</a><a class="btn btn-ghost" href="%(em)s">Email a counsellor</a><a class="link" href="edifying-room.html#tr-team">Meet the counsellors</a></div></div>
    <p class="crisis-note reveal"><strong>In danger or crisis right now?</strong> Please contact your local emergency services or a crisis line first. Our inbox is not monitored in real time, and the Clarity Desk offers guided reflection, not emergency help.</p>
  </div>
</section>
'''
    academy = '''<section class="sec-graphite" id="academy-hint" aria-labelledby="ac-h">
  <div class="wrap ac-wrap">
    <div class="reveal"><div class="eyebrow">BECOMING &middot; THE ACADEMY</div><h2 id="ac-h">An institution of learning, being built in the open.</h2>
    <p>The Academy is Phase III on our roadmap, planned as structured study with reading, reflection and mentoring. It is not open yet. Meanwhile, the books, carousels and readings on this site are where the learning begins.</p>
    <p class="ac-links"><a class="btn btn-ghost" href="institution.html#academy">See the shape it is taking</a><a class="link" href="institution.html">The five houses</a></p></div>
    <ul class="ac-ideals reveal" aria-label="What the Academy is for"><li>Think clearly</li><li>Live wisely</li><li>Lead faithfully</li><li>Serve effectively</li></ul>
  </div>
</section>
'''
    ai = '''<section class="belong tight sec-ai" id="ai-entry" aria-labelledby="ai-h">
  <div class="wrap ai-wrap">
    <div class="ai-seal reveal" aria-hidden="true"><svg viewBox="0 0 200 250" focusable="false"><path class="is-arch" d="M14 242V118a86 86 0 0 1 172 0v124"/><path class="is-arch is-arch2" d="M36 242V120a64 64 0 0 1 128 0v122"/><path class="is-base" d="M0 242H200"/></svg><img src="assets/img/emblem.png" alt="" width="307" height="400" loading="lazy" decoding="async"></div>
    <div class="reveal"><div class="eyebrow">THE CLARITY DESK</div><h2 id="ai-h">Guidance, honestly labelled.</h2>
    <p>The Clarity Desk walks with you through one situation at a time: a short explanation, honest questions, Scripture in the King James Version and practical next steps you can keep. Its guided paths are written by Soul and Reason, not generated by AI, and nothing you type into them leaves your device. It is not a therapist, doctor or pastor.</p>
    <p class="ai-links"><a class="btn btn-primary" href="clarity-desk.html">Open the Clarity Desk</a><a class="link" href="edifying-room.html#edifying-room">Or write to a real person</a></p></div>
  </div>
</section>
'''
    hub = (hub % REACH).replace('@@CHIPS@@', chips).replace('@@REST@@', ''.join(rest)).replace('@@N@@', str(len(rest)))
    closing = '''<section class="sec-closing" id="about-strip" aria-labelledby="cl-h">
  <div class="wrap">
    <p class="cl-eyebrow reveal">THE HUMAN EXPERIENCE</p>
    <h2 id="cl-h" class="reveal">The Human Experience Is Too Vast to Be Understood in Fragments.</h2>
    <p class="cl-text reveal">We think, feel, believe, question, choose, struggle, relate and search for meaning. Yet the dimensions that constitute our humanity are often examined in isolation.</p>
    <p class="cl-text reveal">Soul &amp; Reason exists to bring these dimensions into meaningful conversation.</p>
    <p class="cl-text reveal">It is an intellectual and spiritual institution dedicated to the integrated understanding, development and edification of the human person. Through philosophy, psychology, morality, metaphysics, spirituality and biblical thought, we explore the questions that shape human existence, examine the convictions that inform our lives, and pursue the wisdom necessary for meaningful transformation.</p>
    <p class="cl-text reveal">We believe that understanding oneself requires more than information; that spiritual conviction should welcome understanding; that intellectual freedom carries responsibility; and that genuine development must extend beyond what we know to encompass who we become.</p>
    <p class="cl-sign reveal">Where the mind meets the soul.</p>
    <p class="cl-ctas reveal"><a class="btn btn-primary" href="subjects.html">Explore the six subjects</a><a class="btn btn-ghost" href="about.html">About Soul and Reason</a><a class="link" href="institution.html">The institution</a></p>
  </div>
</section>
'''
    more = '''<section class="belong tight also-here" id="also-here" aria-labelledby="ah-h">
  <div class="wrap">
    <div class="section-head reveal"><div class="eyebrow">ALSO HERE</div><h2 id="ah-h">More to explore, each in its own place.</h2></div>
    <div class="ah-grid reveal">
      <a class="ah-card" href="daily.html#insights"><div class="k">Insights</div><h3>Reflections to read slowly</h3><p>Verse by verse, idea by idea, each with its full text.</p><span class="go">Read the reflections &rarr;</span></a>
      <a class="ah-card" href="about.html#the-idea"><div class="k">The idea</div><h3>Reason builds. Soul gives it life.</h3><p>How questions of mind and soul are read together here.</p><span class="go">Read the idea &rarr;</span></a>
      <a class="ah-card" href="clarity-desk.html"><div class="k">The Clarity Desk</div><h3>Guided paths</h3><p>Written guidance for one situation at a time. It is not a therapist, doctor or pastor.</p><span class="go">Open the Clarity Desk &rarr;</span></a>
    </div>
  </div>
</section>
'''
    body = hero + DIV + H100.foundation() + DIV.join(['', hub, living_section(), RESUME, today_section(True), build_subjects_home(), books, more, closing]) + REACH_SHEET + '</main>\n'

    body = body.replace('@@HV100@@', H100.hero_verse())
    return body.replace('@@PILLARS@@', ''.join('<a href="subject-%s.html">%s</a>' % (v, k) for k, v in SUBJ_FOR_NAME.items()))

# ================================================================= SUPPORT
def _wing_parts():
    # From the old support page: the questions people ask, and the reflective lines.
    tr = sec('tearing-room')
    faq_m = re.search(r'<div class="tearing-faq reveal">.*?</div>\s*(?=<p class="line reveal">)', tr, re.S)
    assert faq_m
    faq = faq_m.group(0).strip().replace('tearing-faq reveal', 'tearing-faq')
    faq = faq.replace('<a href="#care-team"', '<a href="#tr-team"')
    lines = re.findall(r'<p class="line reveal">(.*?)</p>', tr, re.S)
    assert len(lines) == 5
    faq = '<details class="tr-faq-all" id="tr-faq">\n      <summary>Questions people ask first (6)</summary>\n      ' + faq + '\n    </details>'
    poem = '<div class="tr-quiet"><p class="tr-quiet-h">Some things are hard to put into words. You may begin wherever you can, and say only as much as you wish.</p></div>'
    return faq, poem


# ================================================================= BOOKS
def codex_section(sid, full=False):
    stats = ''
    if full:
        st = lambda n, l: '<div><strong style="font-family:var(--serif);font-size:26px;color:var(--charcoal);">%s</strong><div style="font-family:var(--mono);font-size:11px;letter-spacing:0.08em;color:#635D52;text-transform:uppercase;">%s</div></div>' % (n, l)
        stats = '<div style="display:flex;gap:28px;margin:22px 0 4px;flex-wrap:wrap;">%s%s%s</div>' % (st('12', 'Months'), st('4', 'Seasons'), st('12', 'Core questions'))
    return '''<section class="book" id="%s">
  <div class="wrap book-grid">
    <div class="book-cover reveal" style="background:none;box-shadow:0 40px 80px -30px rgba(11,19,43,0.35), 0 0 0 1px rgba(210,181,112,0.35);">
      <img src="assets/books/codex-ae9fa6de57.jpg" alt="The Mind Declutter Codex: A Twelve-Month Journey from Inner Noise to Lasting Legacy, book cover" width="400" height="600" loading="lazy" decoding="async" style="width:100%%;height:100%%;object-fit:cover;border-radius:2px;">
    </div>
    <div class="book-copy reveal">
      <div class="eyebrow">NOW AVAILABLE</div>
      <h2>The Mind Declutter Codex</h2>
      <p style="font-family:var(--serif);font-size:17px;color:var(--crimson);margin-top:-6px;margin-bottom:16px;">A Twelve-Month Journey from Inner Noise to Lasting Legacy</p>
      <span class="quote">&ldquo;There is a quiet kind of tiredness that sleep does not fix.&rdquo;</span>
      %s
      <div class="hero-ctas" style="justify-content:flex-start;margin-top:26px;">
        <a href="codex.html#preview" class="btn btn-primary">Read a free sample</a>
        <a href="https://payhip.com/b/9L1zs" target="_blank" rel="noopener" class="btn btn-ghost btn-price" aria-label="Buy The Mind Declutter Codex now, $12, regular price $15">Buy &mdash; <strong>$12</strong> <s class="price-was" aria-hidden="true">$15</s></a>
        <a class="sel-link" href="https://selar.com/wj7676m793" target="_blank" rel="noopener">or on Selar<span class="sr-only"> (opens in a new tab)</span> &#8599;</a>
      </div>
      <p class="tease-note">One theme for every month, anchored in Scripture, with a question and a practice to match. <a href="codex.html">See the full book page &rarr;</a></p>
    </div>
  </div>
</section>
''' % (sid, stats)


def continuum_section(sid):
    st = lambda n, l: '<div><strong style="font-family:var(--serif);font-size:26px;color:var(--charcoal);">%s</strong><div style="font-family:var(--mono);font-size:11px;letter-spacing:0.08em;color:#635D52;text-transform:uppercase;">%s</div></div>' % (n, l)
    stats = '<div style="display:flex;gap:28px;margin:22px 0 4px;flex-wrap:wrap;">%s%s%s</div>' % (st('5', 'Parts'), st('20', 'Chapters'), st('60', 'Questions'))
    return '''<section class="book" id="%s">
  <div class="wrap book-grid">
    <div class="book-cover reveal" style="background:none;box-shadow:0 40px 80px -30px rgba(11,19,43,0.35), 0 0 0 1px rgba(210,181,112,0.35);">
      <img src="assets/books/continuum-aac2739ca0.jpg" alt="The Human Continuum: Understanding Human Existence, Formation and Transformation, book cover" width="480" height="673" loading="lazy" decoding="async" style="width:100%%;height:100%%;object-fit:cover;border-radius:2px;">
    </div>
    <div class="book-copy reveal">
      <div class="eyebrow">NOW AVAILABLE</div>
      <h2>The Human Continuum</h2>
      <p style="font-family:var(--serif);font-size:17px;color:var(--crimson);margin-top:-6px;margin-bottom:16px;">Understanding Human Existence, Formation and Transformation</p>
      <span class="quote">&ldquo;Each of these descriptions is true. None is the whole truth.&rdquo;</span>
      %s
      <div class="hero-ctas" style="justify-content:flex-start;margin-top:26px;">
        <a href="human-continuum.html#preview" class="btn btn-primary">Read a free sample</a>
        <a href="https://payhip.com/b/5EG2X" target="_blank" rel="noopener" class="btn btn-ghost btn-price" aria-label="Buy The Human Continuum now, $6, regular price $9">Buy &mdash; <strong>$6</strong> <s class="price-was" aria-hidden="true">$9</s></a>
        <a class="sel-link" href="https://selar.com/13l72q622c" target="_blank" rel="noopener">or on Selar<span class="sr-only"> (opens in a new tab)</span> &#8599;</a>
      </div>
      <p class="tease-note">A study of the whole person, across the body, mind, conscience, relationships and spirit, and across time. <a href="human-continuum.html">See the full book page &rarr;</a></p>
    </div>
  </div>
</section>
''' % (sid, stats)


def build_books():
    book = sec('book')
    book = sub(book, 'Several more titles by Okechukwu Valentine are print-ready and awaiting a release date — more depth from the same voice, coming soon.',
               'Ten more titles by Okechukwu Valentine are ready, not yet released. <a href="#in-preparation" style="color:#7A1E1E;border-bottom:1px dotted #7A1E1E;">See them &rarr;</a>')
    inside = sec('inside-you')
    inside = sub(inside, ' and in the <a href="#journal" style="color:var(--crimson);border-bottom:1px dotted var(--crimson);">Journal</a>', '')
    inside = sub(inside, 'href="#academy"', 'href="institution.html#academy"')
    reviews = sec('reviews')
    titles = ["God's Plan for Revival", 'The Soul', 'The Essence of Manhood', 'The Dragon Within', 'The Unseen Battle', 'You Are the Poem', 'Dying to Live', 'The Lord Is My Shepherd', 'Bedlam in Adullam', 'The Sling']
    shelf = inprep('Ten more books are ready.',
                   'Written and ready, but not yet released. Join the list and you will hear when each one is released.',
                   [(t.replace("'", '&#39;'), 'Ready, not yet released') for t in titles], eyebrow='NOT YET RELEASED')
    avail = '''<section class="belong tight" id="bibliography" style="background:var(--navy);">
  <div class="wrap">
    <div class="section-head reveal"><div class="eyebrow">THE BIBLIOGRAPHY</div><h2>Books by Okechukwu Valentine.</h2>
      <p class="lede">Writing on identity, formation, faith and what it means to be human.</p></div>
    <div class="reveal">
      <span class="label" style="color:var(--gold);font-family:var(--mono);font-size:11px;letter-spacing:0.12em;text-transform:uppercase;">Now in stores</span>
      <div class="belong-card" style="margin-top:16px;background:var(--navy-raised);border:1px solid var(--line);padding:30px 24px;max-width:640px;">
        <div class="k">Now in stores</div><h3>Y.O.U.</h3>
        <p>A profound guide to identity, purpose, and self-discovery, helping readers understand who they are, why they exist, and how to live intentionally according to God's design.</p>
        <p><strong>You can now get a copy. Order yours today.</strong></p>
        <a class="link" href="you.html">Order your copy &rarr;</a>
      </div>
      <div class="belong-card" style="margin-top:16px;background:var(--navy-raised);border:1px solid var(--line);padding:30px 24px;max-width:640px;">
        <div class="k">Now in stores</div><h3>The Mind Declutter Codex</h3>
        <p>A twelve-month, Scripture-anchored journey from inner noise to lasting legacy: one question, one practice and anchor Scriptures for every month. $12.</p>
        <p><strong>You can now get a copy. Order yours today.</strong></p>
        <a class="link" href="codex.html">Order your copy &rarr;</a>
      </div>
      <div class="belong-card" style="margin-top:16px;background:var(--navy-raised);border:1px solid var(--line);padding:30px 24px;max-width:640px;">
        <div class="k">Now in stores</div><h3>The Human Continuum</h3>
        <p>A clear, honest study of what it means to be human: five parts, twenty chapters and sixty reflective questions on human existence, formation and transformation. $6.</p>
        <p><strong>You can now get a copy. Order yours today.</strong></p>
        <a class="link" href="human-continuum.html">Order your copy &rarr;</a>
      </div>
    </div>
  </div>
</section>'''
    store_html = '''<section class="payhip-band" id="store" aria-labelledby="store-h">
  <div class="wrap">
    <div class="pb-copy"><p class="pb-eyebrow">THE STORE</p><h2 id="store-h">Every title, one secure checkout.</h2>
    <p>Soul and Reason publications are sold and delivered through two independent checkout providers: Payhip and Selar. Choose whichever suits you. You pay on their site, and your download arrives straight after. We never see your card details.</p></div>
    <p class="pb-actions"><a class="btn btn-primary" href="https://payhip.com/okechukwuvalentine" target="_blank" rel="noopener">Visit the Payhip store<span class="sr-only"> (opens in a new tab)</span> &#8599;</a><a class="btn btn-primary" href="https://selar.com/m/okechukwu-valentine1" target="_blank" rel="noopener">Visit the Selar store<span class="sr-only"> (opens in a new tab)</span> &#8599;</a><a class="link" href="legal.html#terms">Purchase terms</a></p>
  </div>
</section>'''
    body = [page_head('books', 'BOOKS', 'Books by Okechukwu <span class="accent">Valentine</span>.',
                      'Y.O.U., The Mind Declutter Codex and The Human Continuum are in stores now: order your copy today. Each has a free sample.',
                      [('book', 'Y.O.U.'), ('codex-book', 'The Codex'), ('continuum-book', 'The Continuum'), ('inside-you', 'Inside the book'), ('reviews', 'Reviews'), ('bibliography', 'All books'), ('in-preparation', 'Not yet released')]),
            book, codex_section('codex-book', True), continuum_section('continuum-book'), inside, reviews, avail, store_html, shelf]
    reviews_removed = ''
    return '<main id="main">' + DIV.join(body) + '</main>\n' 

# ================================================================= INSTITUTION
def build_institution():
    houses = sec('institutions')
    houses = sub(houses, '<a class="inst-row" href="#book">', '<a class="inst-row" href="books.html">')
    houses = sub(houses, '<a class="inst-row" href="#library">', '<a class="inst-row" href="#in-preparation">')
    houses = sub(houses, 'A growing collection of texts, essays, and primary sources.', 'Texts, essays, and primary sources, once there is a collection to catalogue.')
    houses = sub(houses, '<a class="inst-row" href="#belong">', '<a class="inst-row" href="join.html">')
    houses = re.sub(r'<a class="inst-row" href="#(?:academy|research|in-preparation)">.*?</a>\s*', '', houses, flags=re.S)
    houses = sub(houses, '<h2>Five houses, one foundation.</h2>', '<h2>What is open today.</h2>')
    houses = sub(houses, 'Each part is planned to open when it is ready, one at a time.', 'Publishing and a community of readers. Each new part will be added here when it opens.')
    houses = re.sub(r'<span class="codex">05</span>', '<span class="codex">02</span>', houses)
    planned = '''<section class="belong tight" id="roadmap" style="background:var(--navy-raised);">
  <div class="wrap">
    <div class="section-head reveal" style="margin-bottom:0;">
      <div class="eyebrow">LATER</div>
      <h2>What is planned.</h2>
      <p class="lede" id="academy">An Academy for structured study. It is not open yet.</p>
      <p class="lede" id="research">A Research Institute for careful, readable scholarship. It is not open yet.</p>
      <p><a class="link" href="join.html#newsletter">Be told when something opens &rarr;</a></p>
    </div>
  </div>
</section>'''
    body = [page_head('institution', 'THE INSTITUTION', 'What Soul and Reason is <span class="accent">building</span>.',
                      'Open today: The Word, the books, the illustrated series and the support spaces. Soul and Reason began its foundation in 2018.',
                      [('institutions', 'Open today'), ('roadmap', 'Planned')]),
            houses, planned]
    out = DIV.join(body)
    return '<main id="main">' + out + '</main>\n'

# ================================================================= ABOUT
def build_about():
    story = '''<section class="belong" id="where-mind-meets-soul">
  <div class="wrap">
    <div class="section-head reveal"><div class="eyebrow">WHERE THE MIND MEETS THE SOUL</div><h2>One conversation, not six.</h2></div>
    <div class="mark-grid">
    <div class="belong-copy">
    <div class="about-text reveal">
      <p>What is a person? How is character formed? What can be known, and what is taken on trust? What makes an act right? These questions arise in ordinary life, in a decision, a loss or a change of mind. Soul and Reason is an educational and spiritual institution that studies them through philosophy, psychology, morality, metaphysics, spirituality and biblical integration.</p>
      <p>Its foundation is Christian. That foundation does not excuse a claim from examination, and questions from outside it are taken seriously.</p>
    </div>
    <div class="pillar-chips reveal"><span>Philosophy of life</span><span>Human psychology</span><span>Metaphysics</span><span>Spirituality</span><span>Morality</span><span>Biblical integration</span></div>
    </div>
    <figure class="mark-film reveal" data-markfilm>
      <div class="mf-frame">
        <video class="mf-vid" muted playsinline preload="metadata" width="1080" height="1350" poster="assets/img/about-film-poster.jpg" aria-label="The Soul and Reason mark appearing: a red halo is drawn, a column, a face in profile and an open book come together, then the words Soul and Reason"><source src="assets/video/about-film.mp4" type="video/mp4"></video>
        <button type="button" class="mf-btn" aria-label="Replay the mark film"><span aria-hidden="true">&#8635;</span> Replay</button>
      </div>
      <figcaption>The mark: a mind, a column, an open book. Where the mind meets the soul.</figcaption>
    </figure>
    </div>
    <p class="scripture reveal">&ldquo;And be not conformed to this world: but be ye transformed by the renewing of your mind, that ye may prove what is that good, and acceptable, and perfect, will of God.&rdquo;<small>Romans 12:2 (KJV) &mdash; the founding scripture</small></p>
    <p class="scripture scripture-support reveal">&ldquo;Beloved, I wish above all things that thou mayest prosper and be in health, even as thy soul prospereth.&rdquo;<small>3 John 1:2 (KJV) &mdash; the scripture that supports it</small></p>
  </div>
</section>'''
    mission = sec('mission')
    mission = sub(mission, '<h2>An institution built to outlast us.</h2>', '<h2>What we are here to do.</h2>')
    letter = sec('letter')
    philosophy = sec('philosophy')
    framework = sec('framework')
    convictions = sec('convictions')
    founder = sec('about-founder')
    works = sec('works')
    faq = sec('faq')
    faq = sub(faq, 'Yes — the Journal is meant to grow beyond one voice. Reach out through the contact link in the footer with a sample of your work.',
              'Yes. Reach out through the contact link in the footer with a sample of your work and we will tell you honestly whether it fits.')
    faq = sub(faq, 'Primarily through book sales and founding member support. As the Academy and Research Institute launch, course fees and scholarships will follow.',
              'Primarily through book sales, and in part by partners and NGOs worldwide who share the vision. See <a href="join.html#support" style="color:var(--gold);">ways to support</a>.')
    team = '''<section class="roadmap tight" id="care-team">
  <div class="wrap">
    <div class="section-head reveal" style="margin-bottom:26px;"><div class="eyebrow">WHO'S BEHIND SOUL AND REASON</div><h2>The Care Team</h2></div>
    <div class="reveal" style="max-width:680px;">
      <p style="font-size:16px;line-height:1.8;color:#D9D5CC;">What you send through the Edifying Room is read by a member of the Soul and Reason receiving team: a team of counsellors, Valentine among them, introduced by name with their photos on the Edifying Room page. More members are added there as they join, and a member&rsquo;s background is shown only once it has been confirmed. What is open today is also explained on that page. <a href="edifying-room.html#tr-team" style="color:var(--gold);border-bottom:1px dotted var(--gold-soft);">Meet the receiving team &rarr;</a></p>
    </div>
  </div>
</section>'''
    body = [page_head('about', 'ABOUT', 'Where the Mind Meets the <span class="accent">Soul</span>.',
                      'The philosophy, the mission and the man behind Soul and Reason.',
                      [('where-mind-meets-soul', 'Our idea'), ('the-idea', 'The idea in brief'), ('mission', 'Mission'), ('philosophy', 'Pillars'), ('framework', 'Framework'), ('about-founder', 'The founder'), ('faq', 'Questions')]),
            story, build_idea(), mission, letter, philosophy, framework, convictions, founder, works, team, faq]
    return '<main id="main">' + DIV.join(body) + '</main>\n'

# ================================================================= JOIN
def build_join():
    support = sec('support')
    support = sub(support, '<a class="link" href="#book">Get the book', '<a class="link" href="books.html">Get the book')
    support = sub(support, 'Scholarship funding is Phase V on our roadmap. Today, the simplest ways to support Soul &amp; Reason are these.', 'Today, the simplest ways to support Soul &amp; Reason are these. Scholarship funding comes later, in Phase V.')
    support = support.replace('<div class="k">Coming — Phase V</div>', '<div class="k">In preparation</div>')
    memb = '''<section class="belong tight" id="membership" style="background:var(--navy);">
  <div class="wrap">
    <div class="section-head reveal" style="margin-bottom:0;">
      <div class="eyebrow">MY SPACE</div>
      <h2>A place of your own.</h2>
      <p class="lede">A free account keeps your saved slides, your place in each carousel and your reflections. You don't need one to get emails.</p>
      <p><a class="link" href="space.html">Open My Space &rarr;</a></p>
    </div>
  </div>
</section>'''
    body = [page_head('join', 'JOIN', 'Join <span class="accent">Soul and Reason</span>.',
                      'Start with your email. Everything else is here when you are ready.'),
            newsletter_full(), follow_band(), sec_paths(), support, memb]
    return '<main id="main">' + DIV.join(body) + '</main>\n'

# ================================================================= LEGAL
def build_scriptures():
    import json, html as _h
    from urllib.parse import quote as _qq
    esc = lambda x: _h.escape(str(x), quote=True)
    d = json.load(open(os.path.join(SRC, 'scriptures.json'), encoding='utf-8'))
    secs = d['sections']; label = d.get('label', '')
    chips = [(x['id'], '%s. %s' % (x['roman'], esc(x['title']))) for x in secs]
    out = [page_head('scriptures', 'THE 300', 'Scriptures for the formation of <span class="accent">mind and soul</span>.',
                     'Three hundred passages in ten themes, quoted in full. Read one a day, search for a word or a need, or follow a theme from start to finish.', chips)]
    out.append('<section class="belong tight" id="sc-tools"><div class="wrap sc-tools"><label class="sc-find"><span class="sr-only">Search the scriptures</span><input type="search" id="scFind" placeholder="Search a word, a reference or a theme (for example: anxiety, Romans, justice)" autocomplete="off" aria-controls="scList"></label><p class="sp-fine" id="scCount" role="status" aria-live="polite">300 passages</p><p class="sp-fine">Text: %s. Each reference is quoted from the King James Version; verse numbers are left out so the passage reads as it flows. See also <a href="the-100-scriptures.html">the 100 Scriptures</a>, with the foundational scripture of Soul and Reason.</p></div></section>' % esc(label))
    for x in secs:
        cards = []
        for i in x['items']:
            ref = esc(i['ref']); note = esc(i['note'])
            if i.get('text'):
                body = '<blockquote class="sc-text">%s</blockquote>' % esc(i['text'])
            else:
                q = _qq(i['ref'].replace('–', '-'), safe='')
                body = '<p class="sc-text sc-link">Read this passage in full: <a href="https://www.biblegateway.com/passage/?search=%s&amp;version=KJV" target="_blank" rel="noopener">%s (KJV) &rarr;</a></p>' % (q, ref)
            hay = esc((i['ref'] + ' ' + i['note'] + ' ' + (i.get('text') or '')).lower())
            cards.append('<article class="sc-card%s" id="sc-%d" data-h="%s"><header><span class="sc-n">%d</span><h3>%s</h3></header><p class="sc-note">%s</p>%s</article>' % (' sc-long' if len(i.get('text') or '') > 420 else '', i['n'], hay, i['n'], ref, note, body))
        out.append('<section class="belong tight sc-sec" id="%s" aria-labelledby="%s-h"><div class="wrap"><div class="eyebrow">Theme %s</div><h2 id="%s-h">%s</h2><div class="sc-list">%s</div></div></section>' % (x['id'], x['id'], x['roman'], x['id'], esc(x['title']), ''.join(cards)))
    out.append('<section class="belong tight"><div class="wrap"><p class="sp-fine" id="scNone" hidden>Nothing matches that search. Try a shorter word.</p></div></section>')
    return '<main id="main">' + DIV.join(out) + '</main>\n'

CONTRIB_TERMS = ('<details id="contribution-terms" style="padding:24px 0;border-bottom:1px solid var(--line);">'
  '<summary style="cursor:pointer;font-family:var(--serif);font-size:19px;color:var(--ivory);">Contribution Terms</summary>'
  '<div style="margin-top:14px;color:#B9B5AC;font-size:14.5px;display:flex;flex-direction:column;gap:12px;">'
  '<p><strong style="color:var(--ivory);">Voluntary gifts.</strong> A donation is a voluntary gift to support the work of Soul and Reason. You receive nothing in return for it. '
  'A sponsorship supports a particular programme; it is not a purchase of goods, services or advertising unless a separate written agreement says so.</p>'
  '<p><strong style="color:var(--ivory);">Enquiries, commitments and payments are different things.</strong> An enquiry starts a conversation. A commitment records an amount you intend to give. Neither is money: only payments confirmed on the blockchain are counted as received.</p>'
  '<p><strong style="color:var(--ivory);">No tax claims.</strong> Soul and Reason does not claim that contributions are tax-deductible or carry any tax advantage in any country. Our emails are acknowledgements, not tax receipts. Please take your own advice.</p>'
  '<p><strong style="color:var(--ivory);">Blockchain payments are final.</strong> You send from your own wallet, and we cannot reverse a payment. Check the coin, the network and the address before you send. '
  'Funds sent on a network we do not list, or to any other address, may be lost; we will try to help but cannot promise recovery.</p>'
  '<p><strong style="color:var(--ivory);">When a gift counts.</strong> A contribution is counted only when the public blockchain shows a successful, final transfer to our address. A screenshot or a message is not proof of payment. '
  'Amounts are recorded exactly as the blockchain shows them. US dollar values are estimates from a public price service at the time of confirmation.</p>'
  '<p><strong style="color:var(--ivory);">Refunds.</strong> If you made a mistake, write to hello@soulandreason.org within 30 days with your reference. Any refund is at our discretion, goes back on the same network to the sending address (or one you show is yours), and network fees may be deducted.</p>'
  '<p><strong style="color:var(--ivory);">Declining a gift.</strong> We may decline or return a contribution we cannot accept, for example if we have reason to think the funds are unlawful.</p>'
  '<p><strong style="color:var(--ivory);">Your keys stay yours.</strong> We never ask for a recovery phrase, seed phrase or private key, and never will. Anyone who asks is not Soul and Reason.</p>'
  '<p><strong style="color:var(--ivory);">After it arrives.</strong> Soul and Reason may convert some contributions to naira through a regulated exchange, only by a deliberate decision of its administrators. This does not change your gift.</p>'
  '</div></details>')

def build_legal():
    leg = sec('legal-notice')
    # analytics disclosure
    old = re.search(r'<strong[^>]*>What we don\'t collect\.</strong>.*?(?=</p>)', leg, re.S)
    assert old, 'legal: what-we-do-not-collect paragraph not found'
    new = ('<strong style="color:var(--ivory);">What we don\'t collect.</strong> This site sets no cookies unless you choose to sign in (see Member accounts below), and it runs no advertising or cross-site tracking scripts. '
           'Where the hosting provider offers it, we use cookieless, first-party page-view counts (Vercel Web Analytics on Vercel; none if the site is hosted elsewhere) to see which pages are visited and how many people visit. '
           'It does not store a cookie or build a profile of you, and it does not read the text you type into the Clarity Desk or the sign-up form. You can block it with any content blocker and the site works the same.')
    if GA_ID:
        new = new.replace('This site sets no cookies unless you choose to sign in (see Member accounts below), and it runs no advertising',
                          'This site sets no cookies unless you choose to sign in (see Member accounts below) or allow Google Analytics (below), and it runs no advertising')
        new += ('</p><p><strong style="color:var(--ivory);">Google Analytics (only if you allow it).</strong> On your first visit we ask whether we may count your visit. '
                'If you choose Allow, the site loads Google Analytics 4 from Google, which sets first-party cookies (named _ga) to tell one visit from the next. It records the pages you open (without anything after a ? in the address), '
                'roughly where you are (country and city, worked out from your IP address, which Google does not store), your device and browser type, and how you reached the site. '
                'We use this only to see which pages help people and how they find us. We have switched off Google signals and ad personalisation, we never send the text you type anywhere, and Google Analytics never runs on My Space or our private team pages. '
                'Google processes this data on our behalf under its terms; it may be processed outside your country. If you choose No thanks, or your browser sends Global Privacy Control or Do Not Track, nothing from Google loads. '
                'You can change your mind at any time with the Analytics choice link at the bottom of every page; choosing No thanks also deletes the _ga cookies.')
    new += '</p><p><strong style="color:var(--ivory);">My Space.</strong> If you do not sign in, the My Space page keeps your saved slides, reading position and any reflections you write <em>only in your own browser</em> (local storage on your device). None of it is sent to Soul and Reason, to the Clarity Desk or to any server, and clearing your browser data removes it. You can export or erase it at any time from the My Space page.'
    new += '</p><p><strong style="color:var(--ivory);">Member accounts (optional).</strong> If you create an account, we store your name, username, email address, your WhatsApp number if you choose to give one (seen only by the Soul and Reason team, never shown publicly), the date you accepted these terms, and a copy of what you keep on My Space and in The Word: saved slides, how far you got in each carousel, reflections and lines you write, the days you have read in stillness and where you stopped. This is what lets you pick up where you left off on another device. Your password is never stored: we keep only a one-way scrypt hash of it, which cannot be turned back into the password. We email you to confirm your address, to reset a forgotten password, when your password or email changes, and if someone tries to register with your address; those emails are sent through Resend. To keep you signed in we use one private cookie (it cannot be read by scripts on the page) for up to 60 days after your last visit, plus a small flag cookie so pages know whether to sync. For each signed-in device we keep the browser and system name (for example "Chrome on Windows") and when it was last active, so you can see and sign out your devices; we do not keep your IP address with your account. If you send an Edifying Room request while signed in, its reference is linked to your account so you can see where it stands; what you wrote stays encrypted. Your reflections are not read by anyone here and are never used to train a model or shown to counsellors or administrators. Counsellor and administrator accounts are approved by an administrator, and changes to accounts (role, suspension, sign-outs) are recorded in an internal audit log with who made them, never with anything you wrote. Your account data is held in our database provider (Upstash). You can download everything in your account from My Space, change your email or password, sign out any device, or delete the account and its data at any time from your account page. If you do nothing, no account exists.'
    new += '</p><p><strong style="color:var(--ivory);">The Edifying Room.</strong> If the private request form is switched on and you use it, we store reply email, chosen channel, the optional details you add and your consent record. Those details are encrypted before storage, readable only by authorised members of the receiving team, and kept until the receiving team deletes them. You can ask us to delete your request at any time. They are never used for advertising, profiling or AI training. The form does not save drafts on your device. There is no age limit and visitors are not asked their age. Information may be shared only where needed to protect someone from serious harm or where the law requires it. Email sent to the team is handled in the ordinary way by the email provider.'
    new += ('</p><p><strong style="color:var(--ivory);">Contributions in cryptocurrency (optional).</strong> If you give or sponsor through Support the Movement, we store the coin, network, amount, receiving address and the public transaction reference, '
            'and only if you give them, your name, email and message (or, for a sponsorship, your organisation and proposed amount). We use your email only to send the payment details, the verification result and replies. '
            'Blockchain payments are public by nature: anyone can see the sending and receiving addresses and the amounts, but we never publish names with them. '
            'To check a transaction we ask public blockchain services (mempool.space for Bitcoin, PublicNode for Ethereum, the Solana public network service) about the transaction reference or our own address, and a public price service (CoinGecko) for estimated US dollar values. We never send them your name or email. '
            'These records are kept as our financial records. Your browser keeps a short list of your recent contributions so you can check them later; you can remove each one on the page.')
    leg = leg.replace(old.group(0), new)
    leg = leg.replace('<details id="terms"', CONTRIB_TERMS + '<details id="terms"', 1)
    assert 'id="contribution-terms"' in leg, 'legal: contribution terms not inserted'
    body = [page_head('legal', 'LEGAL', 'Privacy, Terms &amp; <span class="accent">Accessibility</span>.', 'Plain-language notices about what we collect and how we use it.',
                      [('privacy-policy', 'Privacy'), ('terms', 'Terms'), ('contribution-terms', 'Contributions'), ('accessibility-statement', 'Accessibility')]), leg]
    return '<main id="main">' + DIV.join(body) + '</main>\n'

def _treasury_assets():
    # The same list the server uses (lib/treasury.js), so the page can never describe an asset the server does not accept.
    import subprocess, json as _j
    out = subprocess.run(['node', '-e', "const T=require('./lib/treasury');console.log(JSON.stringify(T.ASSETS.filter(a=>a.valid).map(a=>({id:a.id,symbol:a.symbol,name:a.name,chain:a.chain,network:a.network,kind:a.kind,standard:a.standard||'',token:a.token||''}))))"],
                         cwd=os.path.join(HERE, '..'), capture_output=True, text=True, check=True)
    return _j.loads(out.stdout)

def build_movement():
    import html as _h
    assets = _treasury_assets()
    head_ = page_head('movement', 'SUPPORT THE MOVEMENT', 'Support <span class="accent">the work.</span>',
                      'Give in cryptocurrency, or sponsor a programme. Every gift goes to Soul and Reason&rsquo;s own wallet, and we count it only once the public blockchain confirms it.',
                      [('give', 'Give or sponsor'), ('how', 'How it works'), ('accept', 'What we accept'), ('safety', 'Your safety'), ('questions', 'Questions')])
    give = """<section class="sp stm-sec" id="give" aria-labelledby="give-h">
  <div class="wrap">
    <h2 id="give-h" class="sr-only">Give or sponsor</h2>
    <div id="stm" class="stm"><noscript><p class="stm-note">Giving here needs JavaScript, because the payment details are checked live. You can also email <a href="mailto:hello@soulandreason.org">hello@soulandreason.org</a>.</p></noscript><p class="stm-note">Loading the payment details&hellip;</p></div>
  </div>
</section>"""
    steps = [('Choose', 'Pick an amount, the cryptocurrency and its network. Give your name, or give anonymously.'),
             ('Send', 'Your wallet sends it straight to Soul and Reason&rsquo;s address. Scan the QR code or copy the address.'),
             ('Submit', 'Paste the transaction hash (on Solana, the signature) from your wallet into this page.'),
             ('Confirmed', 'We check the transaction on the public blockchain. It counts only once it is final: three blocks on Bitcoin, or the network&rsquo;s own finality on Ethereum and Solana.')]
    how = '<section class="belong tight" id="how" aria-labelledby="how-h"><div class="wrap"><div class="eyebrow">HOW IT WORKS</div><h2 id="how-h">Four steps, checked on the blockchain.</h2><ol class="stm-steps">%s</ol>' % ''.join(
        '<li><span class="stm-step-n">%d</span><h3>%s</h3><p>%s</p></li>' % (i + 1, t, d) for i, (t, d) in enumerate(steps)) + \
        '<p class="sp-fine">Blockchain transactions can take from under a minute (Solana) to about an hour (Bitcoin) to be final. Until then your contribution shows as submitted, pending or processing, never as received.</p></div></section>'
    rows = ''.join('<tr><th scope="row">%s <span class="stm-muted">%s</span></th><td>%s</td><td>%s</td></tr>' % (
        _h.escape(a['symbol']), _h.escape(a['name']), _h.escape(a['network']),
        'Native coin' if a['kind'] == 'native' else '%s token, %s <code translate="no">%s</code>' % (_h.escape(re.sub(r' token$', '', a['standard'])), 'mint' if a['chain'] == 'solana' else 'contract', _h.escape(a['token']))) for a in assets)
    accept = '<section class="belong tight" id="accept" aria-labelledby="accept-h"><div class="wrap"><div class="eyebrow">WHAT WE ACCEPT</div><h2 id="accept-h">Only these coins, only on these networks.</h2>' \
        '<div class="stm-table-wrap"><table class="stm-table"><caption class="sr-only">Supported cryptocurrencies and networks</caption><thead><tr><th scope="col">Cryptocurrency</th><th scope="col">Network</th><th scope="col">Type</th></tr></thead><tbody>%s</tbody></table></div>' \
        '<p class="stm-warnline"><strong>Not supported:</strong> Tron (TRC-20), BNB Smart Chain (BEP-20), Polygon, Arbitrum, Optimism, Base, Lightning, and any wrapped or bridged version. USDT or USDC on one network is not the same as on another. Sending on an unsupported network can lose the funds for good.</p></div></section>' % rows
    safety = """<section class="belong tight" id="safety" aria-labelledby="safety-h"><div class="wrap"><div class="eyebrow">YOUR SAFETY</div><h2 id="safety-h">What we will never do.</h2>
<ul class="stm-safe">
<li><strong>We never ask for your recovery phrase, seed phrase or private key.</strong> Nobody from Soul and Reason ever will. Anyone who asks is not us.</li>
<li><strong>We never hold or move your crypto.</strong> You send from your own wallet. This page only shows our address and checks the public record.</li>
<li><strong>The address on this page is the one to use.</strong> It comes from our server each time. Check the first and last characters in your wallet before you send.</li>
<li><strong>A screenshot is not proof.</strong> Only the blockchain is. We confirm every gift there before we count it or thank you for it.</li>
<li><strong>No tax claims.</strong> Soul and Reason does not claim that contributions are tax-deductible in any country. Our emails are acknowledgements, not tax receipts.</li>
</ul><p class="sp-fine">Read the <a href="legal.html#contribution-terms">contribution terms</a> and the <a href="legal.html#privacy-policy">privacy notice</a>.</p></div></section>"""
    faq = [('What is a transaction hash?', 'It is the public reference for your payment, a long code your wallet shows in its history (on Solana it is called the signature). Paste it here so we can find the payment on the blockchain. It reveals nothing private beyond what the blockchain already shows.'),
           ('Can I give anonymously?', 'Yes. Leave your name empty and tick Give anonymously. Payments on a public blockchain are visible to anyone by address, but we never publish names with them.'),
           ('I sent less, or more, than I chose.', 'We record exactly what the blockchain shows. A payment below the amount you chose shows as underpaid, and above it as overpaid. Both are counted as received.'),
           ('I used the wrong network.', 'Email hello@soulandreason.org with the transaction hash straight away. We will look, but funds sent on an unsupported network may not be recoverable.'),
           ('Can I get a refund?', 'Blockchain payments cannot be reversed by us. If you made a mistake, write within 30 days. Any refund is at our discretion and is sent back on the same network, less network fees.'),
           ('What is a sponsorship?', 'Support for a particular part of the work: education, publications, media, outreach or the Academy. You can start with an enquiry, record a commitment, and pay in one or more payments. A commitment is never counted as money until payments are confirmed.')]
    q = '<section class="belong tight" id="questions" aria-labelledby="questions-h"><div class="wrap"><div class="eyebrow">QUESTIONS</div><h2 id="questions-h">Plain answers.</h2><div class="stm-faq">%s</div></div></section>' % ''.join(
        '<details><summary>%s</summary><p>%s</p></details>' % (t, d) for t, d in faq)
    return '<main id="main">' + DIV.join([head_, give, how, accept, safety, q]) + '</main>\n'

# ---------------------------------------------------------------- compose + link rewrite

def build_space():
    import json, html as _h
    cat = [{'id': c['id'], 'title': _h.unescape(re.sub('<[^>]+>', '', c['title'])), 'n': len(c['slides']), 'portrait': c.get('ratio') == 'portrait'} for c in CAROUSELS]
    data = json.dumps(cat, ensure_ascii=False).replace('</', '<\\/')
    head_ = page_head('space', 'MY SPACE', 'Your private corner of <span class="accent">Soul and Reason</span>.',
                      'Save slides, pick up where you left off, and keep private reflections. It stays on this device, or sign in and it follows you to any phone or computer.',
                      [('sp-account', 'Account'), ('sp-continue', 'Continue'), ('sp-word', 'The Word'), ('sp-saved', 'Saved'), ('sp-viewed', 'Recent'), ('sp-reflect', 'Reflections'), ('sp-data', 'Your data')])
    body = f"""<section class="sp" data-space id="sp-main">
  <div class="wrap">
    <noscript><p class="sp-nojs">My Space needs JavaScript, because it keeps your saved items on your own device. You can still read everything else on the site.</p></noscript>
    <div class="sp-notice" id="spNotice" role="note"><strong>How this works.</strong> By default nothing leaves this device: it lives in this browser only, so clearing your browser data or switching phone removes it. If you choose to sign in, your My Space and your place in The Word are saved to your account so they follow you. You can download or delete them at any time.</div>
    <div class="sp-warn" id="spWarn" role="alert" hidden>Your browser is blocking local storage (private mode or strict settings), so nothing here can be kept after you close this page.</div>

    <section class="sp-card sp-account" id="sp-account" aria-labelledby="sp-account-h" data-member-panel>
      <h2 id="sp-account-h">Your account</h2>
      <div id="spOut">
        <p class="sp-sub">Optional. With a free account, everything on this page, plus your place in <a href="the-word.html">The Word</a> and your Edifying Room requests, follows you to any phone or computer. Sign in once and you stay signed in on that device until you sign out.</p>
        <div class="sp-row"><a class="btn btn-primary" href="account.html?next=space">Sign in</a><a class="btn btn-ghost" href="account.html?next=space#register">Create an account</a></div>
        <p class="sp-fine">Without an account, My Space keeps working on this device only. See the <a href="legal.html#privacy-policy">privacy notice</a>.</p>
      </div>
      <div id="spIn" hidden>
        <p class="sp-sub">Signed in as <strong id="spWho"></strong>. <span id="spSyncState">Your place, saved slides, reflections and The Word progress are kept in sync.</span></p>
        <div class="sp-row"><button type="button" class="btn btn-ghost" id="spSyncNow">Sync now</button><a class="btn btn-ghost" href="account.html">Account settings</a><button type="button" class="btn btn-ghost" id="spAcctExport">Download my account data</button><button type="button" class="btn btn-ghost" id="spLogout">Sign out</button></div>
        <div class="sp-row"><button type="button" class="btn btn-ghost" id="spWordMail">Also email me The Word each morning</button></div>
        <p class="sp-status" id="spAcctMsg" role="status" aria-live="polite"></p>
      </div>
    </section>

    <section class="sp-card" id="sp-requests" aria-labelledby="sp-requests-h" hidden><h2 id="sp-requests-h">Your Edifying Room requests</h2>
      <p class="sp-sub">Requests you send while signed in appear here, with where each one stands. What you wrote stays encrypted and is read only by the care team.</p>
      <ul id="spReq" class="sp-list sp-req"></ul><p class="sp-empty" id="spReqEmpty">None yet. <a href="edifying-room.html#edifying-room">The Edifying Room</a> is here whenever you need it.</p>
    </section>

    <section class="sp-card" id="sp-continue" aria-labelledby="sp-continue-h"><h2 id="sp-continue-h">Continue where you left off</h2><div id="spContinue" class="sp-body"></div></section>
    <section class="sp-card" id="sp-word" aria-labelledby="sp-word-h"><h2 id="sp-word-h">The Word</h2><div id="spWord" class="sp-body"></div></section>
    <section class="sp-card" id="sp-saved" aria-labelledby="sp-saved-h"><h2 id="sp-saved-h">Saved slides <span class="sp-count" id="spSavedCount"></span></h2><div id="spSaved" class="sp-grid"></div><p class="sp-empty" id="spSavedEmpty">Nothing saved yet. On any carousel on the <a href="daily.html#latest-carousel">Daily page</a>, choose <em>Save this slide to My Space</em>.</p></section>
    <section class="sp-card" id="sp-viewed" aria-labelledby="sp-viewed-h"><h2 id="sp-viewed-h">Recently viewed carousels</h2><ul id="spViewed" class="sp-list"></ul><p class="sp-empty" id="spViewedEmpty">Carousels you swipe through will appear here, with how far you got.</p></section>

    <section class="sp-card" id="sp-reflect" aria-labelledby="sp-reflect-h"><h2 id="sp-reflect-h">Private reflections</h2>
      <p class="sp-sub">A place to think on paper. Entries are saved on this device. If you are signed in they are also kept in your account so they follow you, and either way they are private: <strong>nobody reads them</strong>. If you want a real person to read what you write, use <a href="edifying-room.html#edifying-room">the Edifying Room</a> instead.</p>
      <form id="spForm" class="sp-form" novalidate>
        <label for="spTitle">Title <span class="sp-opt">(optional)</span></label>
        <input id="spTitle" type="text" maxlength="120" autocomplete="off">
        <label for="spText">What is on your mind?</label>
        <textarea id="spText" rows="6" maxlength="20000"></textarea>
        <div class="sp-row"><button type="submit" class="btn btn-primary" id="spSaveNote">Save reflection</button><button type="button" class="btn btn-ghost" id="spCancel" hidden>Cancel editing</button><span class="sp-status" id="spStatus" role="status" aria-live="polite"></span></div>
      </form>
      <ul id="spNotes" class="sp-notes"></ul><p class="sp-empty" id="spNotesEmpty">No reflections yet.</p>
      <p class="sp-fine">If you are in danger or thinking about harming yourself, please contact your local emergency number or someone you trust now. See <a href="edifying-room.html#talk-to-a-person">how to reach a person</a>.</p>
    </section>

    <section class="sp-card" id="sp-data" aria-labelledby="sp-data-h"><h2 id="sp-data-h">Your data</h2>
      <p class="sp-sub">Everything on this page is yours. Export a copy, or erase it all in one step. If you are signed in, erasing here also removes it from your account. Details are in the <a href="legal.html#privacy-policy">privacy notice</a>.</p>
      <div class="sp-row"><button type="button" class="btn btn-ghost" id="spExport">Export my data (JSON)</button><button type="button" class="btn btn-ghost sp-danger" id="spErase">Erase everything</button><span class="sp-status" id="spDataStatus" role="status" aria-live="polite"></span></div>
    </section>

    <section class="sp-card sp-next" aria-labelledby="sp-next-h"><h2 id="sp-next-h">What is not here yet</h2>
      <p class="sp-sub">Your account keeps your place, saved slides, reflections, The Word progress and your Edifying Room requests. Booking appointments online, and a stored history for the Clarity Desk, are still to come, and we would rather say so than imply them. <a href="institution.html#roadmap">See the roadmap</a>.</p>
    </section>
  </div>
  <script type="application/json" id="spCatalog">{data}</script>
</section>"""
    return '<main id="main">' + DIV.join([head_, body]) + '</main>\n'

def build_account():
    head_ = page_head('account', 'YOUR ACCOUNT', 'One account. <span class="accent">Your place, kept.</span>',
                      'Sign in once and stay signed in on this device. My Space, your place in The Word and your Edifying Room requests follow you to every phone and computer.')
    body = '''<section class="sp acct" id="acct-main">
  <div class="wrap acct-wrap">
    <div id="acct" aria-live="polite"><noscript><p class="sp-sub">Signing in needs JavaScript.</p></noscript></div>
    <p class="sp-fine acct-foot">Your password is stored only as a one-way hash, and your session is a private cookie this site cannot read from a script. Read the <a href="legal.html#privacy-policy">privacy notice</a>.</p>
  </div>
</section>'''
    return '<main id="main">' + DIV.join([head_, body]) + '</main>\n'

def _load_roster():
    # Private roster lives OUTSIDE public/. It is read only for members who explicitly opt in via team.json "showContact".
    try:
        return {r['id']: r for r in json.load(open(os.path.join(HERE, '..', 'internal', 'team-roster.json'), encoding='utf-8'))}
    except Exception:
        return {}

from urllib.parse import quote as _quote
TR_SUBJECT = 'Soul and Reason Edifying Room'
REACH_MSG = "Hello there, I'm reaching out to you from Soul and Reason Edifying Room"   # the one message every counsellor WhatsApp / email link pre-fills
def _q(t): return _quote(t, safe='')

def _wa_link(num):
    d = re.sub(r'\D', '', str(num))
    if d.startswith('0') and len(d) == 11: d = '234' + d[1:]
    return 'https://wa.me/' + d if re.fullmatch(r'\d{10,15}', d) else None

def render_team(team, roster):
    import html as _h
    out = []
    for m in team:
        e = lambda k: _h.escape(m[k], quote=True)
        contact = ''
        want = m.get('showContact') or []
        c = (roster.get(m['id']) or {}).get('contact') or {}
        links = []
        first = m['name'].split()[0]
        hello = REACH_MSG
        if 'whatsapp' in want and _wa_link(c.get('whatsapp')):
            links.append('<a href="%s?text=%s" rel="noopener" target="_blank">WhatsApp</a>' % (_wa_link(c['whatsapp']), _q(hello)))
        if 'email' in want and re.fullmatch(r'[^\s@<>"\']+@[^\s@<>"\']+\.[a-z]{2,}', c.get('email', ''), re.I):
            links.append('<a href="mailto:%s?subject=%s&amp;body=%s">Email</a>' % (_h.escape(c['email'], quote=True), _q(TR_SUBJECT), _q(hello + '\n\n')))
        if links:
            contact = '<span class="tr-contact">' + ''.join(links) + '</span>'
        words = m['name'].split(); longest = max(len(w) for w in words)
        fs = min(11.5, round(50 / (longest * 0.6), 1))   # headline size in container-width units, so long names still fit beside the photo
        mic = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 14a3 3 0 0 0 3-3V7a3 3 0 0 0-6 0v4a3 3 0 0 0 3 3z"/><path d="M6 11a6 6 0 0 0 12 0M12 17v4"/></svg>'
        nm = e('name')
        out.append('<li class="tr-member"><div class="trm-stage">'
                   '<h3 class="trm-hello" style="--fs:%scqw" aria-hidden="true">Hello,<br>I&rsquo;m %s.</h3>'
                   '<span class="trm-pill">%s<span>Soul and Reason<br>Edifying Room</span></span>'
                   '<div class="trm-photo"><img src="%s" alt="%s" width="294" height="364" loading="lazy" decoding="async"></div>'
                   '<div class="trm-chip"><img src="%s" alt="" width="44" height="44" loading="lazy" decoding="async"><div><strong>%s</strong><span>COUNSELLOR</span></div></div>'
                   '</div><div class="trm-foot">%s</div></li>' % (fs, nm, mic, e('photo').replace('assets/team/', 'assets/team/cut/').rsplit('.', 1)[0] + '.webp', e('alt'), e('photo'), nm, contact))
    return ''.join(out)

def render_stories():
    import json, html as _h
    try: items = json.load(open(os.path.join(SRC, 'testimonies.json'), encoding='utf-8'))
    except Exception: items = []
    out = []
    for t in items:
        story = str(t.get('story', '')).strip()
        if len(story) < 20: continue
        who = ', '.join(x for x in [str(t.get('name') or 'Anonymous').strip(), str(t.get('country') or '').strip()] if x)
        issue = str(t.get('issue') or '').strip()
        foot = _h.escape(who) + (' &middot; ' + _h.escape(issue) if issue else '')
        out.append('<li class="tr-story"><blockquote><p>%s</p><footer>&mdash; %s</footer></blockquote></li>' % (_h.escape(story).replace('\n', '<br>'), foot))
    if out: return '<ul class="tr-stories">' + ''.join(out) + '</ul>'
    return '<p class="sp-fine">No testimonies are published yet. They will appear here once people who have been helped choose to share them, and after they have agreed to it being published. We do not write or invent testimonies.</p>'

def _carrying(hello):
    """What are you carrying? Words from the site's own guided paths and King James verses, then a person."""
    g = json.load(open(os.path.join(SRC, 'guidance.json'), encoding='utf-8'))
    kjv = {i['ref']: i['text'] for s_ in json.load(open(os.path.join(SRC, 'scriptures.json'), encoding='utf-8'))['sections'] for i in s_['items']}
    e = lambda t: _hh.escape(t, quote=True)
    items = []
    for p in g['paths']:
        ref, title = p['scriptures'][0], p['title']
        line = hello + '\n\nWhat I am carrying: ' + title
        items.append(
          '<details class="er2-item" name="carry" id="carry-%s"><summary>%s</summary><div class="er2-in"><p class="er2-for">%s</p>'
          '<p class="er2-k">Something to stand on</p><blockquote>&ldquo;%s&rdquo;<cite>%s (KJV)</cite></blockquote>'
          '<p class="er2-k">A question to sit with</p><p>%s</p><p class="er2-k">One step</p><p>%s</p>'
          '<p class="er2-k">You do not have to hold it alone</p><p class="er2-go"><a class="btn btn-primary" href="#" data-tearing-room data-about="%s">Write to the team</a> '
          '<a class="btn btn-ghost" href="https://wa.me/2348039776450?text=%s" target="_blank" rel="noopener">WhatsApp us</a></p>'
          '<p><a class="link" href="clarity-desk.html#path-%s">Walk the whole reflection (about ten minutes)</a></p></div></details>' % (
            p['id'], e(title), e(p['for']), e(kjv[ref]), e(ref), e(p['questions'][0]), e(p['practice'][0]), e(title), _q(line), p['id']))
    return ('<section class="er2" id="start" aria-labelledby="er2-h"><h2 id="er2-h" class="er2-h">What are you carrying?</h2>'
            '<p class="sp-sub">Choose the nearest one. You will get something to stand on, and a way to reach a person. Opening these sends nothing to anyone.</p>'
            '<div class="er2-list">%s</div>'
            '<p class="er2-other">None of these? <a href="#talk-to-a-person">Say it in your own words</a>.</p></section>') % ''.join(items)

def build_tearing():
    import json, html as _h
    # Receiving team is always listed alphabetically by name (first name), so new members slot in automatically.
    _team = render_team(sorted(json.load(open(os.path.join(SRC, 'team.json'), encoding='utf-8')), key=lambda m: m['name'].casefold()), _load_roster())
    head_ = page_head('tearing', 'THE EDIFYING ROOM', 'Come as you are. Leave <span class="accent">built up</span>.',
                      'A private place to be heard, understood and strengthened by real people.',
                      [('start', 'Start here'), ('tr-team', 'The team'), ('tr-faq', 'Common questions'), ('tr-privacy', 'Privacy')])
    body = """<section class="sp tr-page" id="tr-page">
  <div class="wrap">

    <div id="edifying-room">
    <div class="sp-notice"><strong>If you are in immediate danger</strong> or thinking about ending your life, contact your local emergency services or a trusted person now. The Edifying Room is not an emergency service and cannot respond in real time.</div>
    <div class="tr-promise" id="tr-confidential" role="note"><h2>Your confidentiality</h2><p>What you share is confidential. We do not discuss it outside the receiving team, we never use it for advertising or AI training, and we will not share it without your permission unless someone is at risk of serious harm or the law requires it. If that ever happens, we will tell you first wherever we safely can.</p></div>
    __CARRY__
    <div id="talk-to-a-person">
    <h2 class="er2-h">Be received</h2>
    <p class="tr-cta"><a class="btn btn-primary" href="#" data-tearing-room>Write a private request</a></p>
    <p class="sp-fine">If online requests are not open, that button says so and offers email instead. A person reads it; we cannot promise how soon.</p>

    <section class="sp-card" id="tr-message" aria-labelledby="tr-message-h"><h2 id="tr-message-h">Message us</h2>
      <p class="sp-sub">Who would you like to message? Either way, your message opens with a line saying it comes through the Soul and Reason Edifying Room, so we know where it is from. You can edit or delete that line before you send.</p>
      <div class="tr-choose" role="group" aria-label="Who would you like to message?">
        <button type="button" class="btn btn-ghost" data-choose="direct" aria-pressed="false" hidden>Soul and Reason, directly</button>
        <button type="button" class="btn btn-ghost" data-choose="counsellor" aria-pressed="false" hidden>One of the counsellors</button>
      </div>
      <div class="tr-pane" id="tr-direct"><p class="sp-fine"><strong>Soul and Reason, directly.</strong> The team reads these and will pass your message on to the right person.</p>
        <p><a class="btn btn-primary" href="https://wa.me/2348039776450?text=__WAORG__" target="_blank" rel="noopener">WhatsApp Soul and Reason</a> <a class="btn btn-ghost" href="mailto:soulandreason2026@gmail.com?subject=__SUBJ__&amp;body=__BODYORG__">Email Soul and Reason</a></p></div>
      <div class="tr-pane" id="tr-counsellor-pane"><p class="sp-fine"><strong>One of the counsellors.</strong> Choose the person you would like to message from <a href="#tr-team">the receiving team</a>. Their WhatsApp and email links are there.</p></div>
      <p class="sp-fine">You can share whatever you need to, so that the person receiving you can understand. Whatever you send to a counsellor is treated as confidential and is used only to help you. When the private request form is open, it encrypts your request on our side; WhatsApp messages are end-to-end encrypted by WhatsApp, and email is carried by your email provider.</p>
    </section>
    </div>
        __FAQ__
    </div>

    <section class="sp-card" id="tr-team" aria-labelledby="tr-team-h"><h2 id="tr-team-h">The receiving team</h2>
      <p class="sp-sub">The Edifying Room is held by the Soul and Reason receiving team: counsellors who serve as one institution, not as separate practitioners. If you write a request through the Edifying Room, a member of the team is assigned to you, and you can ask for someone else at any time without giving a reason. If you prefer to message a particular counsellor yourself, you can choose that in &ldquo;Message us&rdquo; above.</p>
      <p class="tr-swipe">All the team, in alphabetical order. Swipe sideways to see everyone.</p>
      <p class="tr-u18"><strong>Under 18?</strong> Please do not message a counsellor privately. <a href="mailto:soulandreason2026@gmail.com?subject=Soul%20and%20Reason%20Edifying%20Room">Email Soul and Reason</a> instead, and tell a parent, guardian or another adult you trust. <a href="#tr-safeguard">Our safeguarding rule</a></p>
      <ul class="tr-team" tabindex="0" aria-label="The receiving team">__TEAM__</ul>
      <p class="sp-fine">Members are introduced here as they join the team, and a member&rsquo;s background is added only once it has been confirmed. Some members choose to share an optional direct contact. The WhatsApp links already use the full international form and work from anywhere in the world; if you type a number yourself, add +234 (Nigeria) in place of the leading 0. You are free to share sensitive things privately with the counsellor you message, and it will be kept confidential.</p>
    </section>

    <section class="sp-card" id="tr-what" aria-labelledby="tr-what-h"><h2 id="tr-what-h">What the Edifying Room is</h2>
      <p class="sp-sub">Sometimes what a person carries is hard to explain, and all that is needed first is someone willing to listen. The Edifying Room is a private way to ask a member of the Soul and Reason receiving team to listen to you. It builds people up, not apart. It gives room to put down what you carry, look at what needs attention and move toward clarity.</p>
      <p class="sp-sub">It is worth knowing which kind of help is which:</p>
      <ul class="tr-list">
        <li><strong>Listening and general support.</strong> Being heard, without being rushed to a solution. This is what the Edifying Room is for.</li>
        <li><strong>Counselling and personal guidance.</strong> Reflective conversation to help you think clearly. It is not therapy.</li>
        <li><strong>Pastoral or spiritual guidance.</strong> Offered only where it is welcome. It is never a replacement for medical, psychological or emergency care, and prayer is never presented as a substitute for professional help.</li>
        <li><strong>Clinical mental-health treatment.</strong> Diagnosis, medication and treatment belong to qualified clinicians. We do not diagnose, prescribe or treat, and we do not claim to be a licensed clinical or emergency service.</li>
      </ul>
    </section>

    <section class="sp-card" id="tr-safeguard" aria-labelledby="tr-safeguard-h"><h2 id="tr-safeguard-h">Safeguarding: anyone under 18</h2>
      <ul class="tr-list">
        <li><strong>Write through Soul and Reason.</strong> Use <a href="mailto:soulandreason2026@gmail.com?subject=Soul%20and%20Reason%20Edifying%20Room">the team&rsquo;s email</a> or the private request form when it is open, not a counsellor&rsquo;s own WhatsApp or email.</li>
        <li><strong>Have an adult you trust.</strong> Please tell a parent, guardian, teacher or other trusted adult that you are asking for help. If an adult at home is the problem, choose a different safe adult.</li>
        <li><strong>Counsellors do not carry on privately.</strong> If a counsellor learns that the person writing is under 18, they stop the private conversation and pass it to the Soul and Reason team.</li>
        <li><strong>No secrets, no private meetings.</strong> A counsellor must never ask a child to keep a secret, ask for photos, give gifts or money, move the conversation to another app, or arrange to meet a child alone.</li>
        <li><strong>Safety comes first.</strong> If a child may be at risk, the team may contact a parent, guardian or the authorities. Where it is safe to do so, the child is told first.</li>
        <li><strong>Report a concern.</strong> Anyone can report how a counsellor has behaved by <a href="mailto:soulandreason2026@gmail.com?subject=Safeguarding%20concern">emailing the team</a>. In immediate danger, contact your local emergency services.</li>
      </ul>
    </section>

    <section class="sp-card" id="tr-chat" aria-labelledby="tr-chat-h"><h2 id="tr-chat-h">Live text chat</h2>
      <p class="sp-sub" id="chatStatus" role="status" aria-live="polite">Live chat is not open yet. Please email the team. A person reads it.</p>
      <div id="chatMount" hidden></div>
      <p class="sp-fine">A live chat is a text conversation with a counsellor who is on duty at that moment. It works by checking for new messages every few seconds, so replies are not instant. It is not an emergency service, and we only show it as available when a counsellor has actually signed in to the desk.</p>
    </section>

    <section class="sp-card" id="tr-stories" aria-labelledby="tr-stories-h"><h2 id="tr-stories-h">Testimonies</h2>
      <p class="sp-sub">Words from people who have been listened to and helped. Each one is shared with the person&rsquo;s permission, only after a member of the team has reviewed it, and only in the way they chose to be named.</p>
      __STORIES__
      <div id="tmMount"><p><a class="btn btn-ghost" href="mailto:soulandreason2026@gmail.com?subject=__SUBJT__&amp;body=__BODYT__">Email your testimony</a></p></div>
    </section>

    <details class="sp-card tr-fold" id="tr-today" aria-labelledby="tr-today-h"><summary><h2 id="tr-today-h">What is available today, and what is not</h2></summary>
      <p class="sp-sub">We would rather be exact than impressive.</p>
      <div class="tr-table" role="table" aria-label="Availability of each way to reach us">
        <div role="row" class="tr-tr"><span role="cell"><strong>Email to the team</strong></span><span role="cell">Available. A person reads it. We cannot promise a reply time.</span></div>
        <div role="row" class="tr-tr"><span role="cell"><strong>Private request form</strong></span><span role="cell">Built and tested, but it only opens when the service has switched it on. If it is off, the form tells you so and nothing is sent.</span></div>
        <div role="row" class="tr-tr"><span role="cell"><strong>Live text chat</strong></span><span role="cell" id="chatRow">Not available yet.</span></div>
        <div role="row" class="tr-tr"><span role="cell"><strong>Voice conversations</strong></span><span role="cell">Not available yet. Calls will only ever happen when both of you agree, and they will not be recorded by default.</span></div>
        <div role="row" class="tr-tr"><span role="cell"><strong>Appointments</strong></span><span role="cell">Not available yet. You can ask for one in a request.</span></div>
        <div role="row" class="tr-tr"><span role="cell"><strong>Someone is assigned to you</strong></span><span role="cell">By the team, not by you choosing from a list. You can ask for someone else, discreetly, at any time.</span></div>
      </div>
      <p class="sp-fine">We do not show anyone as &ldquo;available&rdquo; unless they really are, and we do not promise an immediate response.</p>
      <p class="tr-cta"><a class="btn btn-ghost" href="#" data-tearing-room>Open the Edifying Room</a> <a class="btn btn-ghost" href="mailto:soulandreason2026@gmail.com?subject=Soul%20and%20Reason%20Edifying%20Room">Email the team</a></p>
    </details>

    <details class="sp-card tr-fold" id="tr-privacy" aria-labelledby="tr-privacy-h"><summary><h2 id="tr-privacy-h">Privacy, in plain language</h2></summary>
      <ul class="tr-list">
        <li>We ask for as little as possible: an email address to reply to, and your consent. Everything else is optional, including what you write.</li>
        <li>Requests sent through the form are encrypted before they are stored, are readable only by authorised members of the receiving team, and are kept until the receiving team deletes them; you can ask for yours to be deleted at any time.</li>
        <li>Your words are never used for advertising, marketing profiles, behavioural targeting, staff training without your permission, or training AI models. The site&rsquo;s page-view counter does not read what you type.</li>
        <li>The form does not save drafts on your device and does not put anything in the web address.</li>
        <li>Private counselling content never appears in any public profile, activity or badge. Using the Edifying Room is nobody&rsquo;s business but yours.</li>
        <li>You can ask to see, correct or delete what we hold. See the <a href="legal.html#privacy-policy">privacy notice</a>.</li>
      </ul>
    </details>

    <details class="sp-card tr-fold" id="tr-limits" aria-labelledby="tr-limits-h"><summary><h2 id="tr-limits-h">Limits and safety</h2></summary>
      <ul class="tr-list">
        <li><strong>Where confidentiality ends.</strong> We keep what you share confidential, but never at the cost of someone&rsquo;s safety. If someone is at risk of serious harm, or the law requires it, we may need to act or share limited information, and we will tell you first wherever we safely can.</li>
        <li><strong>Emergencies.</strong> If you or someone else is in immediate danger, contact your local emergency services. Emergency numbers differ by country, so we do not list one that may not apply to you.</li>
        <li><strong>Age.</strong> You are not asked your age to write to the team. Anyone under 18 is asked to write through Soul and Reason, not to a counsellor privately: see <a href="#tr-safeguard">our safeguarding rule</a>.</li>
        <li><strong>If something goes wrong.</strong> If a request cannot be saved, we say so plainly and do not let you believe it arrived. You can always email us instead.</li>
        <li><strong>Complaints and reassignment.</strong> You may ask for a different person to receive you, or raise a concern about the service, by email. You will not be pressured or judged for asking.</li>
      </ul>
    </details>

    <details class="sp-card tr-fold" id="tr-principles" aria-labelledby="tr-principles-h"><summary><h2 id="tr-principles-h">The standard we hold ourselves to</h2></summary>
      <ul class="tr-list">
        <li>People are received before they are advised. Listening comes before interpretation, and understanding before recommendation.</li>
        <li>No one is humiliated, judged or pressured into saying more than they want to.</li>
        <li>We stay within the limits of our competence and refer or escalate when something is beyond it.</li>
        <li>We never exploit vulnerability, ask for gifts, money or favours, move conversations to private channels, promise outcomes, or encourage dependence on any one person.</li>
        <li>You are free to end any conversation at any time, without pressure or guilt.</li>
      </ul>
    </details>
  </div>
</section>"""
    body = body.replace("__TEAM__", _team)
    _org = REACH_MSG
    body = (body.replace("__WAORG__", _q(_org)).replace("__SUBJ__", _q(TR_SUBJECT)).replace("__BODYORG__", _q(_org + '\n\n'))
                .replace("__STORIES__", render_stories()).replace("__SUBJT__", _q('Soul and Reason Edifying Room testimony'))
                .replace("__BODYT__", _q('Sent through the Soul and Reason Edifying Room.\n\nMy testimony:\n\n\nName I am happy to be shown as (or Anonymous):\nCountry (optional):\nNature of the issue I was helped with (optional):\n\nI agree that this may be reviewed and, if approved, published on the Soul and Reason website. I understand I can ask for it to be removed.')))
    body = body.replace('__CARRY__', _carrying(_org))
    faq, poem = _wing_parts()
    body = body.replace('__FAQ__', faq).replace('  </div>\n</section>', poem + '\n  </div>\n</section>')
    return "<main id=\"main\">" + DIV.join([head_, body]) + "</main>\n"

# ================================================================= THE EDIFYING ROOM (library) AND THE CLARITY DESK (workspace)
# Two departments of one institution: the Edifying Room is where people read and learn (edifying-room.html, with its private
# room, edifying-room.html, as a wing); the Clarity Desk is where people ask and reason (clarity-desk.html). Neither page carries the other.
def _trail(k):
    if k.startswith('read-') or k.startswith('subject'):
        last = 'The disciplines' if k.startswith('subject') else 'Reading'
        return ('<nav class="er-trail" aria-label="Breadcrumb"><div class="wrap"><a href="index.html">Soul and Reason</a><span aria-hidden="true">/</span>'
                '<a href="library.html">The Reading Room</a><span aria-hidden="true">/</span><span aria-current="page">%s</span></div></nav>' % last)
    return ''

def _put_trail(html, k):
    # The header is fixed over the top of the page, so the trail goes inside the page's own heading block, which already clears it.
    t = _trail(k)
    if not t: return html
    m = re.search(r'<section class="page-head"[^>]*>\s*<div class="wrap">', html)
    if m: return html[:m.end()] + t.replace('class="er-trail"', 'class="er-trail er-trail-in"').replace('<div class="wrap">', '', 1).replace('</div></nav>', '</nav>', 1) + html[m.end():]
    return html.replace('<main id="main">', '<main id="main">' + t, 1)

def room_lines():
    import urllib.parse as _u
    """Short lines from the thirteen books, for the Reading Room."""
    e = lambda t: _hh.escape(t, quote=True)
    L = json.load(open(os.path.join(SRC, 'room-lines.json'), encoding='utf-8'))
    js = open(os.path.join(SRC, 'room-lines.js'), encoding='utf-8').read()
    themes = ['Identity', 'Purpose', 'Wisdom', 'Faith', 'Healing', 'Strength', 'Rest', 'Formation']
    first = L[0]
    stores = {'Y.O.U.': 'you.html', 'The Mind Declutter Codex': 'codex.html', 'The Human Continuum': 'human-continuum.html'}
    def get_book(b):
        if b in stores:
            return '<a href="%s">Order your copy</a>' % stores[b]
        return '<a href="mailto:soulandreason2026@gmail.com?subject=%s">Ask for this book</a>' % _u.quote('I would like the book: ' + b)
    today = ('<section class="rl rl-today" id="er-today" aria-labelledby="rl-t"><div class="wrap"><h2 id="rl-t">A line for today</h2>'
        '<blockquote id="rlQ" aria-live="polite">%s</blockquote><p class="rl-src" id="rlS">%s</p>'
        '<div class="rl-btns"><button type="button" class="btn btn-primary" id="rlNext">Another line</button>'
        '<button type="button" class="btn btn-ghost" id="rlShare">Share this line</button><span id="rlSay" role="status"></span></div></div></section>') % (e(first['q']), e(first['b']) + ' &middot; ' + get_book(first['b']))
    chips = ''.join('<button type="button" class="rl-chip" data-t="%s" aria-pressed="%s">%s</button>' % (t, 'true' if i == 0 else 'false', t) for i, t in enumerate(themes))
    cards = ''.join('<figure class="rl-card" data-t="%s"%s><p>%s</p><cite>%s</cite></figure>' % (x['t'], '' if x['t'] == themes[0] else ' hidden', e(x['q']), e(x['b']) + ' &middot; ' + get_book(x['b'])) for x in L)
    by_theme = ('<section class="rl" id="er-lines" aria-labelledby="rl-l"><div class="wrap"><h2 id="rl-l">From the thirteen books</h2>'
        '<p class="rl-sub">Lines by Okechukwu Valentine. Choose what you are thinking about. If a line stays with you, ask for the book it came from.</p>'
        '<div class="rl-chips" role="group" aria-label="Theme">%s</div><div class="rl-grid">%s</div></div></section>') % (chips, cards)
    picks = [('Identity', 'The Dragon Within'), ('Purpose', 'The Sling'), ('Wisdom', 'The Mind Declutter Codex'), ('Healing', 'The Soul'), ('Formation', 'Bedlam in Adullam'), ('Strength', 'Dying to Live'), ('Rest', 'The Lord Is My Shepherd')]
    days = ''.join('<li class="rl-day"><p>%s<small>%s &middot; %s</small></p><button type="button" aria-pressed="false">Mark as read</button></li>' % (e(x['q']), t, e(b))
                   for t, b in picks for x in [next(y for y in L if y['b'] == b and y['t'] == t)])
    trail = ('<section class="rl" id="er-seven" aria-labelledby="rl-s"><div class="wrap"><h2 id="rl-s">Seven lines, seven days</h2>'
        '<p class="rl-sub">Take one a day. Read it, think about where it touches your life, then mark it.</p>'
        '<ol class="rl-days">%s</ol><p class="rl-sub" id="rlCount" role="status"></p></div></section>') % days
    data = json.dumps(L, ensure_ascii=False).replace('<', '\\u003c')
    return today + by_theme + trail + '<script type="application/json" id="rlData">%s</script><script>%s</script>' % (data, js)

def build_edifying():
    arts = [it for it in ITEMS.values() if it['kind'] == 'article']; cars = [it for it in ITEMS.values() if it['kind'] == 'carousel']
    feat = [ITEMS[k] for k in ('when-the-lord-is-your-shepherd', 'information-and-wisdom', 'temperament-not-destiny') if k in ITEMS]
    def subj_line(it): return ' &middot; '.join(SUBJ[x]['name'] for x in it['subjects'])
    def kind(it): return ('Essay' if it['kind'] == 'article' else 'Illustrated series, %d plates' % it['n']) + ' &middot; %d min read' % _read_mins(it)
    lead, rest = feat[0], feat[1:]
    featured = ('<section class="er-sec" id="er-featured" aria-labelledby="er-f-h"><div class="wrap">'
        '<header class="er-sec-h"><span class="er-num" aria-hidden="true">I</span><div><p class="er-k">Featured</p><h2 id="er-f-h">From the reading desk</h2></div></header>'
        '<div class="er-feat"><a class="er-lead" href="read-%s.html"><p class="er-meta">%s</p><h3>%s</h3><p>%s</p><p class="er-subj">%s</p><span class="er-go">Read the piece</span></a>'
        '<div class="er-side">%s</div></div></div></section>') % (
        lead['id'], kind(lead), lead['title'], _clip(lead['blurb'], 260), subj_line(lead),
        ''.join('<a class="er-hl" href="read-%s.html"><p class="er-meta">%s</p><h3>%s</h3><p>%s</p></a>' % (it['id'], kind(it), it['title'], _clip(it['blurb'], 140)) for it in rest))
    disc = ''.join('<a class="er-disc" href="subject-%s.html"><span class="er-dn">%02d</span><h3>%s</h3><p>%s</p><span class="er-dc">%s</span></a>' % (
        x['id'], n, x['name'], x['question'], ('%d to read' % len(x['items'])) if x['items'] else 'In preparation') for n, x in enumerate(SUBJECTS, 1))
    disciplines = ('<section class="er-sec er-sec-alt" id="er-disciplines" aria-labelledby="er-d-h"><div class="wrap">'
        '<header class="er-sec-h"><span class="er-num" aria-hidden="true">II</span><div><p class="er-k">The disciplines</p><h2 id="er-d-h">Six ways into one question</h2>'
        '<p class="er-intro">Philosophy, psychology, metaphysics, spirituality, ethics and Scripture, read together because the person is one.</p></div></header>'
        '<div class="er-discs">%s</div></div></section>') % disc
    order = sorted(arts, key=lambda it: it.get('published') or '', reverse=True) + cars
    rows = ''.join('<li class="er-item" data-s="%s"><a href="read-%s.html"><p class="er-meta">%s</p><h3>%s</h3><p class="er-blurb">%s</p><p class="er-subj">%s</p></a></li>' % (
        ' '.join(it['subjects']), it['id'], kind(it), it['title'], _clip(it['blurb'], 170), subj_line(it)) for it in order)
    chips = '<button type="button" class="er-chip" aria-pressed="true" data-f="">All <span>%d</span></button>' % len(order) + ''.join(
        '<button type="button" class="er-chip" aria-pressed="false" data-f="%s">%s <span>%d</span></button>' % (x['id'], x['name'], len(x['items'])) for x in SUBJECTS if x['items'])
    library = ('<section class="er-sec" id="er-library" aria-labelledby="er-l-h"><div class="wrap">'
        '<header class="er-sec-h"><span class="er-num" aria-hidden="true">III</span><div><p class="er-k">The library</p><h2 id="er-l-h">Essays, reflections and illustrated series</h2>'
        '<p class="er-intro">%s%d illustrated series, each with its full text. Choose a discipline to narrow the shelf.</p></div></header>'
        '<div class="er-chips" role="group" aria-label="Filter by discipline" hidden>%s</div><p class="er-count sr-only" id="erCount" role="status" aria-live="polite"></p>'
        '<ol class="er-list" id="erList">%s</ol></div></section>') % ('%d essays and ' % len(arts) if arts else '', len(cars), chips, rows)
    ser = __import__('json').load(open(os.path.join(SRC, 'series.json'), encoding='utf-8'))
    series_cards = ''.join('<a class="er-study" href="read-%s.html"><p class="er-meta">Reading series &middot; %d parts</p><h3>%s</h3><p>%s</p><span class="er-go">Begin at part one</span></a>' % (
        g['items'][0], len(g['items']), _hh.escape(g['title']), _clip(g['blurb'], 150)) for g in ser)
    study = ('<section class="er-sec er-sec-alt" id="er-series" aria-labelledby="er-s-h"><div class="wrap">'
        '<header class="er-sec-h"><span class="er-num" aria-hidden="true">IV</span><div><p class="er-k">Series and study</p><h2 id="er-s-h">To follow from beginning to end</h2></div></header>'
        '<div class="er-studies">%s'
        '<a class="er-study" href="the-word.html"><p class="er-meta">Daily study &middot; 1,096 readings</p><h3>The Word</h3><p>A reading for every day from 1 January 2027 to the end of 2029: the passage, a reflection and an examination.</p><span class="er-go">Open The Word</span></a>'
        '<a class="er-study" href="the-100-scriptures.html"><p class="er-meta">Scripture &middot; King James Version</p><h3>The 100 Scriptures</h3><p>Romans 12:2, the foundational scripture of Soul and Reason, and a library of passages in ten themes, quoted in full.</p><span class="er-go">Read the passages</span></a>'
        '<a class="er-study" href="books.html"><p class="er-meta">Publications &middot; 3 books</p><h3>Books by Okechukwu Valentine</h3><p>Y.O.U., The Mind Declutter Codex and The Human Continuum, each with a free sample to read first.</p><span class="er-go">See the books</span></a>'
        '</div><p class="er-note">The Academy&rsquo;s structured courses are <a href="institution.html#academy">in preparation</a>; they will be listed here when they open.</p></div></section>') % series_cards
    wing = ('<section class="er-wing" id="er-wing" aria-labelledby="er-w-h"><div class="wrap er-wing-in">'
        '<div><p class="er-k">When reading is not enough</p><h2 id="er-w-h">The Edifying Room: a place to be heard.</h2>'
        '<p>Not everything is solved by reading. If you are carrying something, a member of the Soul and Reason receiving team will read what you write, personally.</p></div>'
        '<p class="er-wing-cta"><a class="btn btn-primary" href="edifying-room.html">Enter the Edifying Room</a></p>'
        '</div></section>')
    hero = ('<section class="er-hero" id="top" tabindex="-1"><div class="wrap">'
        '<nav class="er-trail er-trail-in" aria-label="Breadcrumb"><a href="index.html">Soul and Reason</a><span aria-hidden="true">/</span><span aria-current="page">The Reading Room</span></nav>'
        '<p class="er-mast">The Reading Room</p>'
        '<h1>Reading for people who want to think a question through.</h1>'
        '<p class="er-lede">Reflections and essays in six subjects, each with its full text, and series to follow from beginning to end.</p>'
        '<dl class="er-facts"><div><dt>Pieces to read</dt><dd>%d</dd></div><div><dt>Disciplines</dt><dd>6</dd></div><div><dt>Daily readings</dt><dd>1,096</dd></div></dl>'
        '</div></section>'
        '<nav class="er-nav" aria-label="The Reading Room"><div class="wrap"><a href="#er-today">Today</a><a href="#er-lines">From the books</a><a href="#er-featured">Featured</a><a href="#er-disciplines">Disciplines</a><a href="#er-library">Library</a><a href="#er-series">Series and study</a><a href="edifying-room.html">The Edifying Room</a></div></nav>') % len(order)
    return '<main id="main" class="er">' + hero + room_lines() + featured + disciplines + library + study + wing + '</main>\n'

MEANING_MB = round(sum(os.path.getsize(os.path.join(ROOT, 'public', 'assets', 'meaning', f)) for f in ('model.onnx', 'ort-wasm-simd-threaded.wasm', 'ort.wasm.min.js', 'vocab.txt')) / 1e6)

def desk_home():
    """The Clarity Desk landing, in three parts: the inquiry, starter questions, and the Clarity Library."""
    e = lambda t: _hh.escape(t, quote=True)
    q = json.load(open(os.path.join(SRC, 'desk-home.json'), encoding='utf-8'))
    modes = [('quick', 'Quick', 'The three closest passages'), ('deep', 'Deep', 'More passages from more of the books')]
    mh = ''.join('<label class="ch-mode"><input type="radio" name="ch-mode" value="%s" data-say="%s"><span>%s</span></label>' % (v, e(d), t) for v, t, d in modes)
    cats = ''.join('<details class="ch-cat"><summary>%s</summary><div>%s</div></details>' % (e(c['name']), ''.join('<button type="button" data-q="%s">%s</button>' % (e(x), e(x)) for x in c['questions'])) for c in q['categories'])
    subs = ''.join('<li><a href="%s">%s</a></li>' % (e(u), e(t)) for t, u in q['subjects'])
    books = ''.join('<article class="ch-book"><a href="%s" tabindex="-1" aria-hidden="true"><img src="%s" alt="" width="400" height="600" loading="lazy" decoding="async"></a><div><h3><a href="%s">%s</a></h3><p class="ch-by">%s</p><p>%s</p></div></article>' % (
        e(b['url']), e(b['cover']), e(b['url']), e(b['title']), e(b['author']), e(b['about'])) for b in q['books'])
    top = (
      '<section class="ch" id="ch-top" aria-labelledby="ch-h"><div class="wrap">'
      '<p class="ch-mast">Clarity Desk</p><h1 id="ch-h">Welcome to the Clarity Desk.</h1>'
      '<p class="ch-lede">Bring what you are trying to understand, and search the books of Soul and Reason, with the daily readings of The Word beside them. Or walk a guided path.</p>'
      '<form id="ch-form" role="search" autocomplete="off"><label for="ch-q">What would you like clarity on today?</label>'
      '<fieldset class="ch-modes"><legend class="sr-only">How would you like to explore? (optional)</legend>%s</fieldset>'
      '<div class="ch-field"><textarea id="ch-q" rows="2" maxlength="600" aria-describedby="ch-say ch-hint"></textarea><button type="submit">Explore</button></div>'
      '<p id="ch-say" aria-live="polite" hidden></p>'
      '<p id="ch-hint">It searches the books and the daily readings. Your question is sent to our server, where it is not saved.</p>'
      '<p class="ch-mrow"><button type="button" id="ch-meaning" aria-pressed="false" hidden>Search by meaning</button> <span>Finds passages about the same thing, even in other words. One download of about %d MB, kept on your device. Use Wi-Fi if data is costly.</span></p>'
      '<p id="ch-mstate" role="status" hidden></p></form>'
      '<div id="ch-results" role="region" aria-label="Results" aria-live="polite" hidden></div>'
      '</div></section>') % (mh, MEANING_MB)
    more = (
      '<section class="ch-sec" aria-labelledby="ch-s"><div class="wrap"><h2 id="ch-s">Questions to begin with</h2><div class="ch-cats">%s</div>'
      '<p class="ch-sub">Or read by subject:</p><ul class="ch-subs">%s</ul></div></section>') % (cats, subs)
    library = (
      '<section class="ch-sec" id="clarity-library" aria-labelledby="ch-l"><div class="wrap"><h2 id="ch-l">The Clarity Library</h2><p class="ch-sub">Free samples and buying options are on each book&rsquo;s page.</p>'
      '<div class="ch-books">%s</div>'
      '<details class="ch-cat ch-all" id="ch-all" hidden><summary>Every book the search covers</summary><ul></ul></details></div></section>') % books
    return top, more, library


def build_desk():
    desk = sec('clarity-desk')
    for a_, b_ in (('href="#edifying-room"', 'href="edifying-room.html#edifying-room"'), ('href="#talk-to-a-person"', 'href="edifying-room.html#talk-to-a-person"'), ('href="#tearing-room"', 'href="edifying-room.html#edifying-room"')):
        desk = desk.replace(a_, b_)
    desk = sub(desk, '<p class="eyebrow reveal">Guided reflection</p>', '<p class="eyebrow">Guided paths</p>')
    desk = sub(desk, '<h2 id="cd-title" class="reveal">The Clarity Desk.</h2>', '<h2 id="cd-title">Work it through</h2>')
    desk = re.sub(r'<p class="cd-lede reveal">.*?</p>', '<p class="cd-lede">Step-by-step reflections written by Soul and Reason, for when a search is not enough.</p>', desk, count=1, flags=re.S)
    desk = desk.replace(' reveal"', '"').replace(' class="reveal"', '')
    head_ = ('<nav class="dk-nav" aria-label="Clarity Desk"><div class="wrap"><a href="#ch-top">Ask</a><a href="#clarity-desk">Guided paths</a><a href="#dk-inquiry" data-dk-ai hidden>Ways to begin</a><a href="#clarity-library">Books</a><a href="#dk-how">How it works</a>'
        '<button type="button" class="dk-new" id="dkNew" hidden>New conversation</button><a href="edifying-room.html#talk-to-a-person" class="dk-human">Talk to a person</a></div></nav>')
    starters = [('Examine an idea', ['What is the strongest argument against the view that suffering has a purpose, and how might a Christian thinker answer it?', 'Is it possible to be certain of anything? Walk me through the main positions.']),
                ('Clarify a concept', ['What is the difference between guilt and shame, psychologically and biblically?', 'Explain the difference between knowledge, understanding and wisdom.']),
                ('Read Scripture carefully', ['What does Romans 12:2 mean by the renewing of the mind, and how have readers understood it?', 'How should I read a hard passage without forcing it to say what I want?']),
                ('Think a decision through', ['I am weighing a decision and keep going round in circles. Help me see what actually matters.', 'How do I tell the difference between a conviction and a fear?'])]
    inq = ''.join('<div class="dk-q"><h3>%s</h3>%s</div>' % (t, ''.join('<button type="button" class="dk-ask" data-ask="%s">%s</button>' % (_hh.escape(q, quote=True), _hh.escape(q)) for q in qs)) for t, qs in starters)
    inquiry = ('<section class="dk-sec" id="dk-inquiry" aria-labelledby="dk-i-h" data-dk-ai hidden><div class="wrap">'
        '<h2 id="dk-i-h" class="dk-h">Ways to begin</h2><p class="dk-sub">Choose a question to place it in the message box. Change it as you like before you send it.</p>'
        '<div class="dk-qs">%s</div></div></section>') % inq
    how = ('<section class="dk-sec" id="dk-how" aria-labelledby="dk-h-h"><div class="wrap">'
        '<h2 id="dk-h-h" class="dk-h">How it works</h2>'
        '<dl class="dk-spec">'
        '<div><dt>Search</dt><dd>Finds passages in the books that use your words or closely related ones (ask about worry and it also looks for anxiety and fear). It searches the books and, as support, all 1,096 daily readings of The Word, shown in full even before their day. It can miss things. Your question is not saved; the number of searches from a connection is counted to limit copying. Where a button offers to answer from the books, an AI writes that answer from the passages shown, and can be wrong.</dd></div>'
        '<div><dt>Search by meaning</dt><dd>Optional. A small language model, downloaded once, runs in your browser and compares what passages are about. Your words are not sent: only a list of numbers made from them goes to our server to search the books and readings. It can still miss, and it writes nothing itself.</dd></div>'
        '<div><dt>Guided paths</dt><dd>Written by Soul and Reason. What you type into them stays on this device unless you choose to save or send it.</dd></div>'
        '<div data-dk-ai hidden><dt>AI thinking partner</dt><dd>An AI, not a person. It asks before it advises, keeps fact, interpretation and speculation apart, and can be wrong. It replies in the language you write in.</dd></div>'
        '<div data-dk-ai hidden><dt>Your conversation</dt><dd>Not saved, by design. It is cleared when you start a new conversation, leave or reload, and after 15 minutes left unattended.</dd></div>'
        '<div><dt>What it is not</dt><dd>Not a pastor, therapist, doctor, lawyer or financial adviser, and not an emergency service. For a human reply, <a href="edifying-room.html">the Edifying Room</a> is read by a real person.</dd></div>'
        '</dl></div></section>')
    top, more, library = desk_home()
    return '<main id="main" class="dk">' + top + head_ + more + desk + inquiry + library + how + '</main>\n'


# ================================================================= DISCOVERY (subjects, reading pages, articles)
import html as _hh
def _plain(s): return _hh.unescape(re.sub(r'<[^>]+>', '', s))
def _clip(s, n):
    s = _plain(s)
    return s if len(s) <= n else s[:n].rsplit(' ', 1)[0].rstrip('.,;:—- ') + '…'

SUBJECTS = json.load(open(os.path.join(SRC, 'subjects.json'), encoding='utf-8'))
_SUBJ_IDS = [s['id'] for s in SUBJECTS]
ITEMS = {}   # id -> dict
for c in CAROUSELS:
    ITEMS[c['id']] = dict(id=c['id'], kind='carousel', title=c['title'], tab=c['tab'], blurb=c['blurb'], n=len(c['slides']), c=c, subjects=[], author=None, published=None)
_adir = os.path.join(SRC, 'articles')
for _fn in sorted(os.listdir(_adir)) if os.path.isdir(_adir) else []:
    if _fn.startswith('_') or not _fn.endswith('.json'): continue
    a = json.load(open(os.path.join(_adir, _fn), encoding='utf-8'))
    for need in ('id', 'title', 'summary', 'subjects', 'body'):
        if not a.get(need): raise SystemExit('article %s is missing "%s"' % (_fn, need))
    if not re.fullmatch(r'[a-z0-9]+(-[a-z0-9]+)*', a['id']): raise SystemExit('article id must be lowercase-words-with-hyphens: ' + a['id'])
    if a['id'] in ITEMS: raise SystemExit('duplicate content id ' + a['id'])
    ITEMS[a['id']] = dict(id=a['id'], kind='article', title=_hh.escape(a['title']), tab=_hh.escape(a['title']), blurb=_hh.escape(a['summary']), n=0, a=a, subjects=list(a['subjects']), author=a.get('author'), published=a.get('published'))
for s in SUBJECTS:
    for cid in s['items']:
        if cid not in ITEMS: raise SystemExit('subjects.json lists unknown content id: ' + cid)
        if s['id'] not in ITEMS[cid]['subjects']: ITEMS[cid]['subjects'].append(s['id'])
for it in ITEMS.values():
    for sid in it['subjects']:
        if sid not in _SUBJ_IDS: raise SystemExit('unknown subject %s in %s' % (sid, it['id']))
        S = next(x for x in SUBJECTS if x['id'] == sid)
        if it['id'] not in S['items']: S['items'].append(it['id'])
    if not it['subjects']: raise SystemExit('content item with no subject: ' + it['id'])
SUBJ = {s['id']: s for s in SUBJECTS}
_ORDER = [c['id'] for c in CAROUSELS] + [i for i in ITEMS if ITEMS[i]['kind'] == 'article']

PAGES['subjects'] = dict(file='subjects.html', title='Explore the six subjects — Soul and Reason', desc='The six subjects Soul and Reason reads across, with every piece to read in each, search, and three reading pathways.')
for s in SUBJECTS:
    PAGES['subject-' + s['id']] = dict(file='subject-%s.html' % s['id'], title='%s — Soul and Reason' % s['name'], desc=_clip('%s %s' % (s['question'], s['blurb']), 155))
for it in ITEMS.values():
    PAGES['read-' + it['id']] = dict(file='read-%s.html' % it['id'], title='%s — Soul and Reason' % _plain(it['title']).rstrip('.'), desc=_clip(it['blurb'], 155))

def _subj_chips(it, cls='rd-chips'):
    return '<ul class="%s" aria-label="Subjects">%s</ul>' % (cls, ''.join('<li><a href="subject-%s.html">%s</a></li>' % (sid, SUBJ[sid]['name']) for sid in it['subjects']))

def _item_card(it):
    meta = ('%d slides' % it['n']) if it['kind'] == 'carousel' else 'Article'
    info = _series()[1].get(it['id'])
    if info: meta += ' &middot; ' + info['series']
    return '<a class="rd-card" href="read-%s.html"><div class="k">%s</div><h3>%s</h3><p>%s</p><span class="go">Read &rarr;</span></a>' % (it['id'], meta, it['title'], _clip(it['blurb'], 150))

SUBJ_FOR_NAME = {'Philosophy of life': 'philosophy-of-life', 'Human psychology': 'human-psychology', 'Metaphysics': 'metaphysics', 'Spirituality': 'spirituality', 'Morality': 'morality-and-ethics', 'Biblical integration': 'biblical-integration'}

def subjects_cards(compact=False, hd='h3'):
    out = ''
    for i, s in enumerate(SUBJECTS, 1):
        n = len(s['items'])
        status = ('<span class="sj-count">%d to read</span>' % n) if n else '<span class="sj-count sj-prep">In preparation</span>'
        out += '<a class="sj-card" href="subject-%s.html"><span class="codex">%02d</span><%s>%s</%s><p class="sj-q">%s</p>%s%s<span class="go">Open the subject &rarr;</span></a>' % (
            s['id'], i, hd, s['name'], hd, s['question'], '' if compact else '<p>%s</p>' % s['blurb'], status)
    return out

def build_idea():
    return '''<section class="belong tight idea" id="the-idea" aria-labelledby="idea-h">
  <div class="wrap">
    <div class="section-head reveal">
      <div class="eyebrow">THE IDEA</div>
      <h2 id="idea-h">Reason builds the structure. Soul gives it a life to hold.</h2>
      <p class="lede">Reason without attention to the inner life can become cold; conviction without examination can become careless. So Soul and Reason reads six disciplines alongside one another, letting each ask its own questions.</p>
    </div>
    <div class="idea-trio reveal" role="list">
      <div class="idea-pane idea-soul" role="listitem"><div class="k">Soul &middot; the human dimension</div><h3>Warmth, conscience, purpose</h3><p>Compassion, depth and meaning: what makes a person more than an argument.</p></div>
      <div class="idea-conv" role="listitem" aria-label="Where they meet">
<div class="idea-seal" aria-hidden="true"><svg viewBox="0 0 200 250" focusable="false"><path class="is-arch" d="M24 242V118a76 76 0 0 1 152 0v124"/><path class="is-arch is-arch2" d="M44 242V120a56 56 0 0 1 112 0v122"/><path class="is-base" d="M8 242H192"/></svg><img src="assets/img/emblem.png" alt="" width="307" height="400" loading="lazy" decoding="async"></div>
        <h3>Where the Mind Meets the Soul</h3>
      </div>
      <div class="idea-pane idea-reason" role="listitem"><div class="k">Reason &middot; the intellectual dimension</div><h3>Clarity, discernment, structure</h3><p>Logic, truth and sound judgement: what keeps conviction honest.</p></div>
    </div>
    <div class="ledger reveal" aria-label="What exists today and what is being built">
      <div><h3>Open today</h3><ul><li><a href="books.html">Three books: Y.O.U., The Mind Declutter Codex and The Human Continuum</a></li><li><a href="subjects.html">The reading library, with a text version of every piece</a></li><li><a href="the-word.html">The Word, a reading for every day</a></li><li><a href="space.html">My Space, private on your device</a></li></ul></div>
      <div><h3>In preparation</h3><ul><li><a href="institution.html#academy">The Academy</a></li><li><a href="institution.html#research">The Research Institute</a></li></ul></div>
      <p class="ledger-note"><a href="institution.html">See what is open and what is planned &rarr;</a></p>
    </div>
  </div>
</section>
'''

def build_subjects_home():
    return '''<section class="belong tight" id="subjects" aria-labelledby="subj-h">
  <div class="wrap">
    <div class="section-head reveal">
      <div class="eyebrow">EXPLORE BY SUBJECT</div>
      <h2 id="subj-h">Six subjects. One conversation.</h2>
      <p class="lede">Every piece we publish is filed under the subjects it speaks to. Follow one subject, or let a series carry you across several.</p>
    </div>
    <div class="sj-grid reveal">%s</div>
    <a class="more-link reveal" href="subjects.html">Browse everything we have published &rarr;</a>
  </div>
</section>
''' % subjects_cards(compact=True)

# ---------------------------------------------------------------- The Human Continuum: editorial section on the Philosophy (subjects) page
# Wording is taken from the manuscript (The Human Continuum by Okechukwu Valentine O.), quoted exactly. Replace HC_* to change the copy.
HC_TITLE = 'The Human Continuum'
HC_SUB = 'Human development is interconnected. Becoming is ongoing.'
HC_PROPOSITION = 'Human development is interconnected, multidimensional, and ongoing.'
HC_MEANINGS = ('The dimensions of a person are distinct and interconnected.', 'A life is continuous through change, without guaranteed progress.')
HC_CAVEAT = 'Its development is real but uneven and never guaranteed.'
HC_PLAIN = 'A change in one part of a person can affect the other parts, and these effects build up over time.'
HC_CLAIM = 'The human continuum is a claim about connection. It leaves room for hope, since a setback need not be the end, and it demands honesty, since growth cannot be presumed.'
HC_PRINCIPLES = ['Every human being has a dignity that precedes achievement.', 'The dimensions of a person are distinct and interconnected.', 'A life is continuous through change, without guaranteed progress.', 'Influence shapes persons without removing all responsibility.', 'Responsibility must be weighed against real circumstances and capacity.', 'Claims of observation, argument and faith should be identified as such.', 'Formation must respect conscience and reject manipulation.', 'Understanding of the human being remains open to correction.']
HC_PILLARS = [('Philosophy of Life', 'What is a life well lived?'), ('Human Psychology', 'Why do we think, feel and choose the way we do?'), ('Morality and Ethics', 'What is right, and what does it cost?'), ('Metaphysics', 'What is real?'), ('Spirituality', 'How does a person live before God?'), ('Biblical Integration', 'What happens when the whole person is read through Scripture?')]
HC_MOVES = [('Awakening', 'Seeing what had gone unnoticed.'), ('Unbecoming', 'Loosening identities and habits that cannot survive honest examination.'), ('Becoming', 'Intentional practice of what one has come to see as true and good.'), ('Beyond Becoming', 'Continuing growth turned toward service and legacy.')]
def human_continuum_section():
    e = esc_
    pill = ''.join('<li><strong>%s</strong><span>%s</span></li>' % (e(a), e(b)) for a, b in HC_PILLARS)
    pr = ''.join('<li>%s</li>' % e(x) for x in HC_PRINCIPLES)
    mv = ''.join('<li><strong>%s</strong><span>%s</span></li>' % (e(a), e(b)) for a, b in HC_MOVES)
    return '''<section class="hc" id="human-continuum" aria-labelledby="hc-h">
  <div class="wrap">
    <header class="hc-head reveal">
      <p class="eyebrow">A FOUNDATIONAL IDEA</p>
      <h2 id="hc-h">%(t)s</h2>
      <p class="hc-sub">%(sub)s</p>
    </header>
    <blockquote class="hc-prop reveal"><p>%(prop)s</p></blockquote>
    <div class="hc-cols reveal">
      <div class="hc-col">
        <h3>Two kinds of continuity</h3>
        <ol class="hc-two"><li><span class="hc-n" aria-hidden="true">I</span><p>%(m1)s</p></li><li><span class="hc-n" aria-hidden="true">II</span><p>%(m2)s</p></li></ol>
        <p class="hc-note">%(cav)s</p>
      </div>
      <div class="hc-col">
        <h3>In plain words</h3>
        <p class="hc-plain">%(plain)s</p>
        <p>%(claim)s</p>
      </div>
    </div>
    <div class="hc-pillars reveal">
      <h3>One idea across the six pillars</h3>
      <p class="hc-lede">Each pillar asks its own question. The Human Continuum is the claim that a person cannot be understood by any one of them alone, and that the six belong together.</p>
      <ul class="hc-ring" aria-label="The six pillars of Soul and Reason, joined by the Human Continuum">%(pill)s</ul>
    </div>
    <div class="hc-cols reveal">
      <div class="hc-col">
        <h3>In The Becoming</h3>
        <p>The Becoming describes how a person changes. The Continuum is the ground it stands on: growth is real, connected, and never guaranteed. It informs the framework and does not replace it. The book names four movements, and says a person can be in more than one at once.</p>
        <ul class="hc-moves">%(mv)s</ul>
        <p class="hc-link"><a href="read-the-becoming.html">Read about The Becoming &rarr;</a></p>
      </div>
    </div>
    <div class="hc-prin reveal">
      <h3>Eight foundational principles</h3>
      <ol>%(pr)s</ol>
    </div>
    <p class="hc-src reveal">Wording drawn from <a href="human-continuum.html"><cite>The Human Continuum: Understanding Human Existence, Formation and Transformation</cite></a> by Okechukwu Valentine O.</p>
  </div>
</section>
''' % dict(t=e(HC_TITLE), sub=e(HC_SUB), prop=e(HC_PROPOSITION), m1=e(HC_MEANINGS[0]), m2=e(HC_MEANINGS[1]), cav=e(HC_CAVEAT), plain=e(HC_PLAIN), claim=e(HC_CLAIM), pill=pill, pr=pr, mv=mv)

def build_subjects_hub():
    ser, _ = _series()
    path_html = ''.join('<div class="rd-path"><h3>%s</h3><p>%s</p><ol>%s</ol></div>' % (g['title'], g['blurb'], ''.join('<li><a href="read-%s.html">%s</a></li>' % (cid, _plain(_title_of(cid)).replace('&', '&amp;')) for cid in g['items'])) for g in ser)
    chips = '<button type="button" class="ex-chip" data-subject="" aria-pressed="true">All</button>' + ''.join('<button type="button" class="ex-chip" data-subject="%s" aria-pressed="false">%s</button>' % (s['id'], s['name']) for s in SUBJECTS)
    rows = ''
    for cid in _ORDER:
        it = ITEMS[cid]
        rows += '<li class="ex-row" data-subjects="%s" data-text="%s"><a href="read-%s.html"><strong>%s</strong><span>%s</span></a>%s</li>' % (
            ' '.join(it['subjects']), _hh.escape((_plain(it['title']) + ' ' + _plain(it['blurb'])).lower()), cid, it['title'], _clip(it['blurb'], 130), _subj_chips(it, 'rd-chips rd-chips-sm'))
    return page_head('subjects', 'EXPLORE', 'Six subjects, <span class="accent">one conversation.</span>', 'Soul and Reason reads across six subject areas. Each page below lists what has actually been published, and says plainly where a subject is still being prepared.', [('human-continuum', 'The Human Continuum'), ('all-reading', 'All reading'), ('pathways', 'Pathways')]) + '''
<section class="belong tight" aria-label="The six subjects"><div class="wrap"><div class="sj-grid reveal">%s</div></div></section>
@@HC@@
<section class="belong tight" id="all-reading" aria-labelledby="ex-h"><div class="wrap">
  <div class="section-head reveal"><div class="eyebrow">ALL READING</div><h2 id="ex-h">Find a piece</h2><p class="lede">Search by word or narrow by subject. Every piece has its own page with the full text.</p></div>
  <div class="ex-bar reveal"><label for="exQ" class="sr-only">Search the reading library</label><input type="search" id="exQ" placeholder="Search, for example: wisdom, rest, love…" autocomplete="off"><div class="ex-chips" role="group" aria-label="Filter by subject">%s</div></div>
  <p class="ex-status" id="exStatus" role="status" aria-live="polite"></p>
  <ul class="ex-list reveal" id="exList">%s</ul>
</div></section>
<section class="belong tight" id="pathways" aria-labelledby="pw-h"><div class="wrap">
  <div class="section-head reveal"><div class="eyebrow">READING PATHWAYS</div><h2 id="pw-h">Follow a series in order</h2><p class="lede">The same pieces arranged as three journeys. Start at the top of any list.</p></div>
  <div class="rd-paths reveal">%s</div>
</div></section>
'''.replace('@@HC@@', human_continuum_section()) % (subjects_cards(hd='h2'), chips, rows, path_html)

# Reading paths: each subject leads into a few months of The Word (month slug, label, theme)
WORD_PATH = {
 'philosophy-of-life': [('may','May 2027','Purpose and Existence'),('april','April 2027','The Architecture of Wisdom'),('october','October 2027','Time, Mortality and Eternity')],
 'human-psychology': [('june','June 2027','The Power of the Mind'),('march-2028','March 2028','Emotional Intelligence and Self-Mastery'),('november','November 2027','The Human Heart')],
 'morality-and-ethics': [('january-2028','January 2028','Character and Integrity'),('may-2028','May 2028','Morality, Justice and Righteousness'),('august','August 2027','Truth and Discernment')],
 'metaphysics': [('september','September 2027','The Mystery of Creation'),('october','October 2027','Time, Mortality and Eternity'),('may','May 2027','Purpose and Existence')],
 'spirituality': [('july','July 2027','Faith and Spiritual Consciousness'),('january','January 2027','The Nature of God'),('december','December 2027','Renewal and New Beginnings')],
 'biblical-integration': [('january','January 2027','The Nature of God'),('february','February 2027','The Human Condition'),('march','March 2027','Identity and Self-Discovery')],
}
def word_path(subject_ids, heading='Go deeper in The Word'):
    seen, cards = set(), ''
    for sid in subject_ids:
        for slug, lab, theme in WORD_PATH.get(sid, []):
            if slug in seen or len(seen) >= 3: continue
            seen.add(slug)
            cards += '<a class="rd-card" href="the-word-%s.html"><div class="k">%s</div><h3>%s</h3><p>A reading every day for the month, from Scripture to prayer.</p><span class="go">Open the month &rarr;</span></a>' % (slug, lab, theme)
    if not cards: return ''
    return '<section class="belong tight" aria-label="%s"><div class="wrap"><div class="section-head reveal"><div class="eyebrow">READING PATH</div><h2>%s</h2></div><div class="rd-grid reveal">%s</div></div></section>' % (heading, heading, cards)

def build_subject_page(s):
    key = 'subject-' + s['id']; n = len(s['items'])
    first = ITEMS[s['items'][0]] if n else None
    if n:
        body = '<section class="belong tight"><div class="wrap"><div class="section-head reveal"><div class="eyebrow">READING PATHWAY</div><h2>%d piece%s in this subject</h2><p class="lede">Start with the first and read down, or choose what draws you.</p></div><div class="rd-grid reveal">%s</div></div></section>' % (n, '' if n == 1 else 's', ''.join(_item_card(ITEMS[c]) for c in s['items']))
    else:
        body = '<section class="belong tight"><div class="wrap"><div class="inprep-note reveal"><h2>In preparation</h2><p>Nothing has been published in this subject yet, and we would rather say so than fill the page. The first pieces will appear here as soon as they are ready. In the meantime, the questions of this subject are close to the ones in <a href="subject-philosophy-of-life.html">Philosophy of Life</a> and <a href="subject-spirituality.html">Spirituality</a>.</p><p><a class="btn btn-ghost" href="join.html#newsletter">Be told when it is published</a></p></div></div></section>'
    extra = ''
    study = ''.join('<div><dt>%s</dt><dd>%s</dd></div>' % (k, v) for k, v in zip(('What it examines', 'Why it matters', 'Questions it asks', 'With the other five'), s['study']))
    body = '<section class="belong tight sj-study" aria-label="About this subject"><div class="wrap"><dl class="reveal">%s</dl></div></section>' % study + body
    others = ''.join('<a class="sj-card sj-mini" href="subject-%s.html"><h3>%s</h3><p class="sj-q">%s</p></a>' % (o['id'], o['name'], o['question']) for o in SUBJECTS if o['id'] != s['id'])
    idx = _SUBJ_IDS.index(s['id']) + 1
    return page_head(key, 'SUBJECT %d OF %d' % (idx, len(SUBJECTS)), s['name'], '<em>%s</em> %s' % (s['question'], s['blurb'])) + body + extra + word_path([s['id']]) + '<section class="belong tight" aria-label="Other subjects"><div class="wrap"><div class="section-head reveal"><div class="eyebrow">OTHER SUBJECTS</div></div><div class="sj-grid sj-grid-mini reveal">%s</div><a class="more-link reveal" href="subjects.html">All subjects and reading pathways &rarr;</a></div></section>' % others

def _jsonld_read(it):
    url = '%s/read-%s.html' % (SITE, it['id'])
    ld = {"@context": "https://schema.org", "@type": "Article" if it['kind'] == 'article' else "CreativeWork", "name": _plain(it['title']), "headline": _plain(it['title']), "description": _plain(it['blurb']), "url": url, "mainEntityOfPage": url, "inLanguage": "en",
          "about": [SUBJ[s]['name'] for s in it['subjects']], "publisher": {"@type": "Organization", "name": "Soul and Reason", "url": SITE + '/'}}
    if it['kind'] == 'carousel':
        ld['image'] = '%s/assets/carousel/%s/slide-01.jpg' % (SITE, it['id'])
        inf = _series()[1].get(it['id'])
        if inf: ld['isPartOf'] = {"@type": "CreativeWorkSeries", "name": inf['series']}
    if it.get('author'): ld['author'] = {"@type": "Person", "name": it['author']}
    if it.get('published'): ld['datePublished'] = it['published']
    return '<script type="application/ld+json">%s</script>\n' % json.dumps(ld)

def _read_mins(it):
    words = sum(len(_plain(t).split()) for _, t in it['c']['slides']) if it['kind'] == 'carousel' else sum(len(b.get('p', '').split()) for b in it['a']['body'])
    return max(1, round(words / 220))

def _rd_tools(it):
    import urllib.parse as _u
    url = '%s/read-%s.html' % (SITE, it['id'])
    wa = 'https://wa.me/?text=' + _u.quote('%s %s' % (_plain(it['title']), url))
    return ('<div class="rd-tools"><span class="rd-time">%d min read</span><span class="rd-share" role="group" aria-label="Share this reading">'
            '<button type="button" class="rd-btn" data-share hidden data-url="%s" data-title="%s">Share</button>'
            '<a class="rd-btn" href="%s" target="_blank" rel="noopener">WhatsApp</a>'
            '<button type="button" class="rd-btn" data-copy data-url="%s">Copy link</button></span>'
            '<span class="rd-copied" role="status" aria-live="polite"></span></div>') % (_read_mins(it), url, _hh.escape(_plain(it['title'])), wa, url)

def _headed(texts):
    """A carousel written as "Label: text" slides reads as headed paragraphs. The words are unchanged."""
    pat = re.compile(r'^([A-Z][^:.?!\u201c"]{2,58}):\s+(.+)$', re.S)
    found = [pat.match(t) for t in texts]
    if sum(bool(m) for m in found) < 3:
        return texts
    return ['<span class="rd-lb">%s</span> %s' % (m.group(1), m.group(2)) if m else t for t, m in zip(texts, found)]

def build_read_page(it):
    key = 'read-' + it['id']
    inf = _series()[1].get(it['id'])
    eyebrow = ('READING &middot; ' + inf['series'].upper() + ' &middot; PART %d OF %d' % (inf['pos'], inf['total'])) if inf else 'READING'
    lede = it['blurb'] + ('' if not (it.get('author') or it.get('published')) else '')
    meta = ''
    if it.get('author') or it.get('published'):
        meta = '<p class="rd-meta">%s%s</p>' % (('By ' + _hh.escape(it['author'])) if it.get('author') else '', (' &middot; ' + _hh.escape(it['published'])) if it.get('published') else '')
    head_html = page_head(key, eyebrow, it['title'], lede)
    meta = _rd_tools(it) + meta
    if it['kind'] == 'carousel':
        c = it['c']; n = it['n']
        w, h = (1440, 1080) if c.get('ratio') == 'landscape' else ((1080, 1350) if c.get('ratio') == 'portrait' else (1080, 1080))
        text = ''.join('<li id="s%d">%s</li>' % (i, t) for i, t in enumerate(_headed([t for _, t in c['slides']]), 1))
        slides = ''.join('<figure class="rd-fig"><img src="assets/carousel/%s/slide-%02d.jpg" alt="%s" width="%d" height="%d" loading="lazy" decoding="async"><figcaption>Slide %d of %d</figcaption></figure>' % (it['id'], i, alt, w, h, i, n) for i, (alt, _) in enumerate(c['slides'], 1))
        main = '''<section class="belong tight rd-body"><div class="wrap rd-wrap">%s%s
  <h2 class="rd-h2">The full text</h2><ol class="rd-text">%s</ol>
  <h2 class="rd-h2">The slides</h2><div class="rd-figs rd-figs-%s">%s</div>
  <div class="cs-actions"><a class="btn btn-ghost" href="daily.html#latest-carousel">Open the swipeable carousel</a><a class="btn btn-ghost" href="%s" target="_blank" rel="noopener">Follow on TikTok</a></div>
</div></section>''' % (meta, _subj_chips(it), text, c.get('ratio') or 'square', slides, TIKTOK)
    else:
        a = it['a']; blocks = ''
        for b in a['body']:
            if 'h' in b: blocks += '<h2 class="rd-h2">%s</h2>' % _hh.escape(b['h'])
            elif 'p' in b: blocks += '<p>%s</p>' % _hh.escape(b['p'])
            elif 'q' in b: blocks += '<blockquote class="rd-q">%s%s</blockquote>' % (_hh.escape(b['q']), ('<cite>%s</cite>' % _hh.escape(b['cite'])) if b.get('cite') else '')
        src = ('<h2 class="rd-h2">Sources</h2><ul class="rd-src">%s</ul>' % ''.join('<li>%s</li>' % _hh.escape(x) for x in a['sources'])) if a.get('sources') else ''
        main = '<section class="belong tight rd-body"><div class="wrap rd-wrap">%s%s<article class="rd-article">%s%s</article></div></section>' % (meta, _subj_chips(it), blocks, src)
    nxt = ''
    if inf and inf['next']:
        nid, lab = inf['next']
        nxt = '<a class="rd-card rd-wide" href="read-%s.html"><div class="k">%s</div><h3>%s</h3><p>%s</p><span class="go">Read &rarr;</span></a>' % (nid, lab, ITEMS[nid]['title'], _clip(ITEMS[nid]['blurb'], 150))
    shared = [o for o in _ORDER if o != it['id'] and set(ITEMS[o]['subjects']) & set(it['subjects']) and not (inf and inf['next'] and o == inf['next'][0])]
    shared.sort(key=lambda o: -len(set(ITEMS[o]['subjects']) & set(it['subjects'])))
    rel = ''.join(_item_card(ITEMS[o]) for o in shared[:3])
    more = '<section class="belong tight" aria-label="Keep reading"><div class="wrap"><div class="section-head reveal"><div class="eyebrow">KEEP READING</div></div>%s<div class="rd-grid reveal">%s</div></div></section>' % (nxt, rel)
    return head_html + main + word_path(it['subjects']) + more

def _all_discovery_pages():
    pages = {'subjects': build_subjects_hub()}
    for s in SUBJECTS: pages['subject-' + s['id']] = build_subject_page(s)
    for it in ITEMS.values(): pages['read-' + it['id']] = build_read_page(it)
    return pages

def write_discovery():
    pages = _all_discovery_pages()
    for k, b in pages.items():
        hd = head(k)
        if k.startswith('read-'): hd = hd.replace('</head>', _jsonld_read(ITEMS[k[5:]]) + '</head>', 1)
        scripts = ('explore.js',) if k == 'subjects' else ()
        html = hd + LATEST + nav(k) + '<main id="main">' + b + '</main>\n' + footer(k) + bottombar(k) + tail(k, scripts)
        html = _put_trail(html, k)
        open(os.path.join(OUT, PAGES[k]['file']), 'w', encoding='utf-8').write(html)
    # search index for the header search (merged lazily by site.js)
    idx = [dict(title='Explore the six subjects', url='subjects.html', desc='Every subject and every piece, with search and reading pathways.', tags='subjects explore reading library pathways series')]
    for s in SUBJECTS: idx.append(dict(title=s['name'], url='subject-%s.html' % s['id'], desc=s['question'] + ' ' + s['blurb'], tags='subject ' + s['name'].lower()))
    for it in ITEMS.values(): idx.append(dict(title=_plain(it['title']), url='read-%s.html' % it['id'], desc=_clip(it['blurb'], 140), tags=('carousel reading ' if it['kind'] == 'carousel' else 'article reading ') + ' '.join(SUBJ[x]['name'].lower() for x in it['subjects'])))
    os.makedirs(os.path.join(OUT, 'assets'), exist_ok=True)
    json.dump(idx, open(os.path.join(OUT, 'assets', 'discover.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    # sitemap: every public page plus discovery pages (never the counsellor desk)
    urls = [SITE + '/'] + [SITE + '/' + PAGES[k]['file'] for k in PAGES if k not in ('index', 'scriptures', 'account')]
    urls.insert(len(urls), SITE + '/scriptures.html') if False else None
    open(os.path.join(OUT, 'sitemap.xml'), 'w', encoding='utf-8').write('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + ''.join('  <url><loc>%s</loc></url>\n' % u for u in urls) + '</urlset>\n')


# ================================================================= BOOK LANDING PAGES (hosted inside the site)
PAGES['you'] = dict(file='you.html', title='Y.O.U. by Okechukwu Valentine', desc='A Scripture-rooted guide to identity and purpose: five chapters, reflective questions and guided exercises.')
PAGES['human-continuum'] = dict(file='human-continuum.html', title='The Human Continuum by Okechukwu Valentine O.', desc='A clear study of human existence, formation and transformation: five parts, twenty chapters, sixty reflective questions.')
PAGES['codex'] = dict(file='codex.html', title='The Mind Declutter Codex by Okechukwu Valentine', desc='A twelve-month, Scripture-anchored journey from inner noise to lasting legacy.')
def write_landing():
    L = os.path.join(SRC, 'landing')
    os.makedirs(os.path.join(OUT, 'assets', 'books'), exist_ok=True)
    for fn in os.listdir(os.path.join(L, 'img')): shutil.copy(os.path.join(L, 'img', fn), os.path.join(OUT, 'assets', 'books', fn))
    for tag, ttl in (('you', 'Y.O.U.'), ('codex', 'The Mind Declutter Codex'), ('human-continuum', 'The Human Continuum')):
        h = open(os.path.join(L, ('continuum' if tag == 'human-continuum' else tag) + '.src.html'), encoding='utf-8').read()
        h = h.replace('<html>', '<html lang="en">', 1)
        if 'name="description"' not in h: h = h.replace('<link rel="canonical"', '<meta name="description" content="%s">\n<link rel="canonical"' % PAGES[tag]['desc'].replace('"', '&quot;'), 1) if False else h
        h = h.replace('content="assets/og.jpg"', 'content="%s/assets/img/og-banner.jpg"' % SITE)
        h = h.replace('<a class="brand" href="#hero">', '<a class="brand" href="index.html" aria-label="Soul and Reason home">', 1)
        extra = ('' if 'name="description"' in h else '<meta name="description" content="%s">\n' % PAGES[tag]['desc']) + '<link rel="canonical" href="%s/%s.html">\n' % (SITE, tag)
        if 'og:url' not in h: extra += '<meta property="og:url" content="%s/%s.html">\n' % (SITE, tag)
        if 'og:title' not in h:
            extra += '<meta property="og:type" content="book"><meta property="og:title" content="%s by Okechukwu Valentine">\n<meta property="og:description" content="%s"><meta property="og:site_name" content="Soul and Reason"><meta property="og:image" content="%s/assets/img/og-banner.jpg"><meta name="twitter:card" content="summary_large_image">\n' % (ttl, PAGES[tag]['desc'], SITE)
        extra += '<style>' + CREDIT_CSS + '.footer-site{display:flex;flex-wrap:wrap;justify-content:center;gap:4px 22px;margin:0 0 14px}.footer-site a{display:inline-flex;align-items:center;min-height:44px;padding:0 4px;color:#B4BCD2;font-size:14px;text-decoration:underline;text-underline-offset:3px}.footer-site a:hover,.footer-site a:focus-visible{color:#EBC872}</style>\n'
        h = h.replace('</head>', extra + '</head>', 1)
        h = h.replace('</footer>', '<div style="margin:30px auto 110px;display:flex;justify-content:center">' + CREDIT_HTML + '</div></footer>', 1)
        h = h.replace('<p class="footer-motto">', '<nav class="footer-site" aria-label="Soul and Reason site"><a href="index.html">Soul and Reason home</a><a href="books.html">All books</a><a href="subjects.html">Explore</a><a href="edifying-room.html">Get support</a><a href="legal.html">Privacy and terms</a></nav>\n      <p class="footer-motto">', 1)
        open(os.path.join(OUT, tag + '.html'), 'w', encoding='utf-8').write(h)
write_landing()



# ---------------------------------------------------------------- The Word
PAGES['the-word'] = dict(file='the-word.html', title='The Word: a reading for every day — Soul and Reason', desc='One reading a day from 1 January 2027 into 2029: a King James passage, reflection, practice and prayer, in monthly volumes with their own themes.')

def load(n, default):
    try: return json.load(open(os.path.join(SRC, n), encoding='utf-8'))
    except Exception: return default

WORD_MONTHS = ['', 'january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december']
WORD_DATA = load('the-word.json', None)
if WORD_DATA is None:  # the zip ships one copy, in lib/ (the email function reads it there)
    try: WORD_DATA = json.load(open(os.path.join(ROOT, 'lib', 'the-word.json'), encoding='utf-8'))
    except Exception: WORD_DATA = {'volumes': []}
WORD_SETTINGS = load('word-settings.json', {'reveal': 'day'})
def vkey(y, m): return WORD_MONTHS[m] + ('' if y == 2027 else '-%d' % y)          # page slug: january (2027), january-2028 ...
WORD_VOLS = {vkey(v.get('year', 2027), v['month']): v for v in WORD_DATA['volumes']}
WORD_ORDER = list(WORD_VOLS)
YEAR_NAME = {2027: 'Year one: The Awakening', 2028: 'Year two: The Refinement', 2029: 'Year three: The Transcendence'}
def word_file(k): return 'the-word-%s.html' % k
def _word_sub(lists_note=''):
    return """<section class="wd-sub" id="word-subscribe" aria-labelledby="wd-sub-h" data-signup-scope data-lists="word"><div class="wrap">
  <div class="wd-sub-copy"><div class="eyebrow">BY EMAIL</div><h2 id="wd-sub-h">The Word, in your inbox every morning.</h2><p>One email a day with the whole reading: the passage, the reflection, the examination and the prayer. Nothing else is sent to this list, and every email has an unsubscribe link.</p></div>
  <div class="wd-sub-form">
    <form class="news-form" data-signup novalidate>
      <label class="sr-only" for="wdEmail">Email address</label>
      <input id="wdEmail" type="email" name="email" placeholder="Your email address" required autocomplete="email" inputmode="email" maxlength="254">
      <button type="submit">Send me The Word</button>
      <div class="news-hp" aria-hidden="true"><label>Leave this empty <input type="text" name="website" tabindex="-1" autocomplete="off"></label></div>
    </form>
    <div class="news-note" role="status" aria-live="polite"></div>
    <p class="news-fine"><strong>No account needed.</strong> By subscribing you agree to receive one email a day. Your address is never shared or sold. <a href="legal.html#privacy-policy" data-open="privacy-policy">Privacy notice</a></p>
  </div>
</div></section>
"""
def word_tabs(cur):
    y = WORD_VOLS[cur].get('year', 2027); out = []
    for m in range(1, 13):
        name = WORD_MONTHS[m].title(); k = vkey(y, m)
        if k in WORD_VOLS:
            out.append('<a class="wd-mo%s" href="%s"%s><b>%s</b><span>%s</span></a>' % (' on' if k == cur else '', word_file(k), ' aria-current="page"' if k == cur else '', name[:3], esc_(WORD_VOLS[k]['theme'])))
        else:
            out.append('<span class="wd-mo soon" aria-disabled="true"><b>%s</b><span>On its way</span></span>' % name[:3])
    return '<nav class="wd-months" aria-label="The monthly volumes of %s">' % YEAR_NAME.get(y, str(y)).split(':')[0].lower() + ''.join(out) + '</nav>'
def esc_(x): return _hh.escape(str(x), quote=True)

def build_word_month(M):
    V = WORD_VOLS[M]; days = V['days']; first, last = days[0]['day'], days[-1]['day']
    esc = esc_
    subj_by_prefix = {x['name'].split(' and ')[0].lower(): x for x in SUBJECTS}
    def pill(name):
        x = subj_by_prefix.get(name.lower())
        return '<a class="wd-chip" href="subject-%s.html">%s</a>' % (x['id'], esc(name)) if x else '<span class="wd-chip">%s</span>' % esc(name)
    def paras(ps): return ''.join('<p>%s</p>' % esc(x) for x in ps)
    def sec(n, t, body): return '<section class="wd-sec"><h3><span class="wd-n" aria-hidden="true">%02d</span>%s</h3>%s</section>' % (n, t, body)
    def fdate(iso):
        d = __import__("datetime").date.fromisoformat(iso); return d.strftime('%A, ') + str(d.day) + d.strftime(' %B %Y')
    study_label = 'Further biblical study' if M == 'january' else 'Cross-references'
    arts = []
    for r in days:
        i = r['day']
        if r['verse']:
            verse = '<figure class="wd-verse%s" translate="no"><span class="wd-q" aria-hidden="true">&ldquo;</span><blockquote translate="no" lang="en">%s</blockquote><figcaption translate="no">%s <span>KJV</span></figcaption></figure>' % (' wd-verse--long' if len(r['verse']) > 450 else '', esc(r['verse']), esc(r['ref']))
        else:
            verse = '<figure class="wd-verse wd-verse--ref" translate="no"><p class="wd-ref-k">Primary scripture</p><p class="wd-ref-big" translate="no"><span class="sr-only">Passage: </span>%s</p><figcaption translate="no">King James Version</figcaption><p class="wd-ref-note">Open your Bible and read the passage before you read on.</p></figure>' % esc(r['ref'])
        meta = ''
        if r['pillars'] or r['supporting']:
            meta = '<div class="wd-meta">' + ('<p class="wd-pillars" aria-label="Pillars">%s</p>' % ''.join(pill(x) for x in r['pillars']) if r['pillars'] else '') + ('<p class="wd-also"><span>Read with it</span> <bdi translate="no">%s</bdi></p>' % esc(' · '.join(r['supporting'])) if r['supporting'] else '') + '</div>'
        study = sec(6, study_label, '<p class="wd-study" translate="no">' + ''.join('<span>%s</span>' % esc(x) for x in r['study']) + '</p>') if r['study'] else ''
        med = '<section class="wd-med" aria-labelledby="wd-m%d"><h3 id="wd-m%d">Closing meditation</h3><p>%s</p></section>' % (i, i, esc(r['meditation'])) if r['meditation'] else ''
        decl = '<section class="wd-decl" aria-labelledby="wd-d%d"><h3 id="wd-d%d">Daily declaration</h3><p>%s</p></section>' % (i, i, esc(r['declaration'])) if r['declaration'] else ''
        endx = ''
        if i == last and V['review'].get('questions'):
            endx = '<section class="wd-end" aria-labelledby="wd-e%d"><h3 id="wd-e%d">%s</h3>%s<ol>%s</ol>%s</section>' % (i, i, 'The final examination' if (V.get('year'), V['month']) == (2029, 12) else 'Month-end examination', ('<p>%s</p>' % esc(V['review']['summary'])) if V['review'].get('summary') else '', ''.join('<li>%s</li>' % esc(q) for q in V['review']['questions']), ((('<p>%s</p>' % esc(V['review']['closing'])) if V['review'].get('closing') else '') + ('<p class="wd-end-next">%s</p>' % esc(V['review']['end'])) if V['review'].get('end') else ('<p class="wd-end-next">%s</p>' % esc(V['review']['next'])) if V['review'].get('next') else ''))
        arts.append(f"""<article class="wd" id="day-{i}" data-day="{i}" data-date="{r['date']}" aria-labelledby="wd-h{i}">
  <header class="wd-head"><p class="wd-kick">DAY {i:03d} <span>&middot; {esc(V['period'].split()[0].upper())}</span></p><h2 id="wd-h{i}">{esc(r['title'])}</h2><p class="wd-date">{esc(fdate(r['date']))}</p><p class="wd-today-tag" hidden>Today&rsquo;s reading</p></header>
  {verse}
  {meta}
  {sec(1, 'Biblical context', paras(r['context']))}
  {sec(2, 'Reflection', paras(r['reflection']))}
  {sec(3, 'Human connection', paras(r['connection']))}
  {sec(4, 'Practical response', paras(r['practice']))}
  <aside class="wd-exam" aria-labelledby="wd-x{i}"><h3 id="wd-x{i}"><span class="wd-n" aria-hidden="true">05</span>Soul examination</h3><p>{esc(r['examination'])}</p></aside>
  {study}
  {med}
  {decl}
  <section class="wd-prayer" aria-labelledby="wd-p{i}"><h3 id="wd-p{i}">Prayer</h3><p>{esc(r['prayer'])}</p></section>
  {endx}
  <footer class="wd-actions"><button type="button" class="rd-btn" data-wd-share>Share</button><button type="button" class="rd-btn" data-wd-copy>Copy link</button><button type="button" class="rd-btn" data-wd-print>Print</button><a class="rd-btn" href="#word-subscribe">Get it by email</a><span class="rd-copied" role="status" aria-live="polite"></span></footer>
</article>""")
    def short(t):
        for pre in ('The God Who ', 'The '):
            if t.startswith(pre): return t[len(pre):]
        return t
    cal = ''.join('<button type="button" class="wd-day" data-go="%d" data-date="%s" aria-label="Day %d: %s"><b>%d</b><span>%s</span></button>' % (r['day'], r['date'], r['day'], esc(r['title']), r['day'], esc(short(r['title']))) for r in days)
    pil = ''.join('<li><strong>%s</strong>%s</li>' % (esc(p['name']), ('<span>%s</span>' % esc(p['about'])) if p['about'] else '') for p in V.get('pillars', []))
    mov = ''.join('<li><strong>%s</strong><span>%s</span></li>' % (esc(m_['name']), esc(m_['text'])) for m_ in V.get('movements', []))
    rv = V['review']; qs = ''.join('<li>%s</li>' % esc(q) for q in rv.get('questions', []))
    _i = WORD_ORDER.index(M); prev_m = WORD_ORDER[_i - 1] if _i > 0 else None; next_m = WORD_ORDER[_i + 1] if _i + 1 < len(WORD_ORDER) else None
    # only link to a neighbouring volume that is the very next/previous calendar month (a month not supplied yet leaves a gap)
    def _ym(k): return (WORD_VOLS[k]['year'], WORD_VOLS[k]['month'])
    def _adj(a, b): return (a[0] * 12 + a[1]) - (b[0] * 12 + b[1])
    if prev_m and _adj(_ym(M), _ym(prev_m)) != 1: prev_m = None
    if next_m and _adj(_ym(next_m), _ym(M)) != 1: next_m = None
    inq = V.get('inquiry')
    ph = page_head('the-word-' + M, 'THE WORD &middot; %s' % esc(V['period'].upper()), esc(V['theme']) + '.', 'One reading a day for %s: scripture, reflection and prayer. %d days, %s to %s.' % (esc(V['period']), len(days), esc(fdate_short(days[0]['date'])), esc(fdate_short(days[-1]['date']))),
                   [('word-today', 'Today'), ('word-days', 'All %d days' % len(days)), ('word-subscribe', 'By email'), ('word-about', 'About this volume')])
    about_head = esc(inq['heading'].title()) + '.' if inq else esc(V['theme']) + '.'
    about_lede = '<p class="wd-lede">%s</p>' % esc(inq['text']) if inq else ''
    return f"""<main id="main">
{ph}
<div class="wd-monthbar"><div class="wrap">{word_tabs(M)}<p class="wd-allv"><a href="the-word.html#volumes">All volumes</a></p></div></div>
<section class="wd-stage" id="word-today" aria-label="Reading">
  <img class="wd-imprint" src="assets/img/logo-imprint.png" alt="" aria-hidden="true" loading="lazy" decoding="async" width="700" height="700">
  <div class="wrap">
    <div class="wd-bar"><button type="button" class="wd-nav" data-wd-prev aria-label="Previous day">&larr; <span>Previous</span></button><p class="wd-status" id="wdStatus" role="status" aria-live="polite">Reading Day {first}.</p><button type="button" class="wd-nav" data-wd-next aria-label="Next day"><span>Next</span> &rarr;</button></div>
    <p class="wd-note" id="wdNote" hidden></p>
    <div class="wd-paper" id="wdPaper" data-reveal="{WORD_SETTINGS.get('reveal', 'day')}" data-month="{V['month']}" data-slug="{M}" data-first="{first}" data-last="{last}" data-prev="{word_file(prev_m) + '#day-' + str(WORD_VOLS[prev_m]['days'][-1]['day']) if prev_m else ''}" data-next="{word_file(next_m) + '#day-' + str(WORD_VOLS[next_m]['days'][0]['day']) if next_m else ''}" data-next-soon="{'1' if next_m is None else ''}">
{''.join(arts)}
    </div>
    <p class="wd-jump"><button type="button" class="wd-nav wd-nav-today" data-wd-today>Go to today&rsquo;s reading</button></p>
  </div>
</section>
<section class="wd-cal" id="word-days" aria-labelledby="wd-cal-h"><div class="wrap">
  <div class="eyebrow">{esc(V['period']).upper()} &middot; {esc(V['theme']).upper()}</div><h2 id="wd-cal-h">All {len(days)} readings.</h2>
  <div class="wd-grid" role="group" aria-label="Choose a day">{cal}</div>
</div></section>
{_word_sub()}
<section class="wd-about" id="word-about" aria-labelledby="wd-ab-h"><div class="wrap">
  <div class="eyebrow">ABOUT THIS VOLUME</div><h2 id="wd-ab-h">{about_head}</h2>
  {about_lede}
  <p>{esc(V['about'])}</p>
  {('<h3>The month in four movements</h3><ul class="wd-pillar-list">%s</ul>' % mov) if mov else ''}
  {('<h3>The six pillars</h3><ul class="wd-pillar-list">%s</ul>' % pil) if pil else ''}
  {('<h3>%s</h3><p>%s</p>' % (esc(V['note']['title']), esc(V['note']['text']))) if V.get('note') else ''}
  {('<h3>At the end of the month</h3>' + (('<p>%s</p>' % esc(rv['summary'])) if rv.get('summary') else '') + '<ol class="wd-review">%s</ol>' % qs) if qs else ''}
  {('<p>%s</p>' % esc(rv['closing'])) if rv.get('closing') else ''}
  {('<p class="wd-fin"><strong>The Word &mdash; 1,096 days of wisdom.</strong> %s</p>' % esc(rv['end'].replace('1,096 DAYS OF WISDOM', '').strip())) if rv.get('end') else ''}
  {('<h3>Looking ahead</h3><p>%s</p>' % esc(rv['next'])) if rv.get('next') else ''}
  <p class="wd-fine">{'Scripture is quoted from the King James Version as supplied with the volume.' if any(r['verse'] for r in days) else 'This volume gives the King James Version reference for each day; read the passage in your own Bible alongside the reading.'} Where the readings draw on psychology or philosophy, they offer careful observations, not clinical advice and not a replacement for Scripture.</p>
</div></section>
</main>
"""

def fdate_short(iso):
    d = __import__("datetime").date.fromisoformat(iso); return str(d.day) + d.strftime(' %B')

def build_word():
    """The hub: a doorway to today's reading, and every volume supplied so far, year by year."""
    esc = esc_
    groups = []
    for y in sorted({v.get('year', 2027) for v in WORD_VOLS.values()}):
        cards, missing = [], 0
        for m in range(1, 13):
            k = vkey(y, m); name = WORD_MONTHS[m].title()
            if k in WORD_VOLS:
                v = WORD_VOLS[k]; vd = v['days']
                cards.append('<a class="wh-card" href="%s"><span class="wh-k">%s &middot; Volume %02d</span><h3>%s</h3><p>%s</p><span class="wh-go">%d readings &middot; Days %d&ndash;%d &rarr;</span></a>' % (word_file(k), name.upper() + ' ' + str(y), v['volume'], esc(v['theme']), esc(_clip(v['about'], 150)), len(vd), vd[0]['day'], vd[-1]['day']))
            else: missing += 1
        have = 12 - missing
        yn = YEAR_NAME.get(y, 'Year %d' % y)
        note = '' if not missing else '<p class="wh-sub wh-more">%s of the 12 volumes are open to read. The remaining %d months of %d have not been added yet; each will appear here when it is.</p>' % (have, missing, y)
        groups.append('<h3 class="wh-year" id="year-%d">%s &middot; %d</h3><div class="wh-grid">%s</div>%s' % (y, esc(yn), y, ''.join(cards), note))
    nread = sum(len(v['days']) for v in WORD_VOLS.values())
    ph = page_head('the-word', 'THE WORD &middot; EVERY DAY', 'A reading for <span class="accent">every day</span>.', 'Scripture, reflection and prayer, one reading each morning, beginning on 1 January 2027 and continuing through 2028 as each volume is added.',
                   [('word-now', 'Today'), ('volumes', 'The volumes'), ('word-subscribe', 'By email')])
    return f"""<main id="main">
{ph}
<section class="wh-now" id="word-now" aria-labelledby="wh-now-h"><div class="wrap">
  <div class="eyebrow">TODAY</div><h2 id="wh-now-h">Open today&rsquo;s reading.</h2>
  <p class="wh-lede" id="whLede">The Word opens on 1 January 2027. Until then you can read any volume that has been added, starting with January.</p>
  <p class="wh-cta"><a class="btn btn-primary" id="whToday" href="{word_file('january')}#day-1">Start with Day 1</a><a class="link" href="#volumes">Browse the volumes</a><a class="link" href="journey.html">See the whole journey</a></p>
</div></section>
<section class="wh-vols" id="volumes" aria-labelledby="wh-v-h"><div class="wrap">
  <div class="eyebrow">THE VOLUMES</div><h2 id="wh-v-h">One theme for every month.</h2>
  <p class="wh-sub">{len(WORD_VOLS)} volumes are open to read, {nread} readings so far.</p>
  {''.join(groups)}
</div></section>
{_word_sub()}
</main>
"""

for _m in WORD_VOLS:
    PAGES['the-word-' + _m] = dict(file=word_file(_m), title=(lambda t: t if len(t) <= 60 else 'The Word, %s: %s' % (WORD_VOLS[_m]['period'], WORD_VOLS[_m]['theme']))('The Word, %s: %s — Soul and Reason' % (WORD_VOLS[_m]['period'], WORD_VOLS[_m]['theme'])), desc='A reading a day for %s: %s. Scripture, reflection, practice and prayer.' % (WORD_VOLS[_m]['period'], WORD_VOLS[_m]['theme']))

# ---------------------------------------------------------------- the journey map + the living clock
import datetime as _jd
def _mrange(y, m):
    a = _jd.date(y, m, 1); b = (_jd.date(y + (m == 12), m % 12 + 1, 1) - _jd.timedelta(days=1)); z = _jd.date(2027, 1, 1)
    return (a - z).days + 1, (b - z).days + 1
def journey_months():
    out = []
    for y in (2027, 2028, 2029):
        for m in range(1, 13):
            k = vkey(y, m); f, l = _mrange(y, m); v = WORD_VOLS.get(k)
            out.append(dict(y=y, m=m, k=k, f=f, l=l, theme=(v['theme'] if v else ''), has=bool(v)))
    return out
def build_journey():
    esc = esc_; ms = journey_months(); yrs = []
    ph = page_head('journey', 'THE JOURNEY &middot; THREE YEARS', 'Thirty-six months, <span class="accent">one road</span>.', 'The Word runs for 1,096 days, from 1 January 2027 to 31 December 2029. This is the whole road: where you are, what you have sealed, and what is still ahead. Your progress stays on this device; nothing is sent anywhere.', [('jy-2027', 'Year one'), ('jy-2028', 'Year two'), ('jy-2029', 'Year three')])
    for y in (2027, 2028, 2029):
        st = []
        for x in [q for q in ms if q['y'] == y]:
            name = WORD_MONTHS[x['m']].title(); inner = '<span class="jy-ring" aria-hidden="true"><svg viewBox="0 0 56 56"><circle class="jy-bg" cx="28" cy="28" r="22"/><circle class="jy-fg" cx="28" cy="28" r="22"/></svg><b>%02d</b></span><span class="jy-txt"><span class="jy-name">%s</span><span class="jy-theme">%s</span><span class="jy-days">Days %d&ndash;%d<span class="jy-sealed"></span></span></span>' % (x['m'], name, esc(x['theme']) or 'On its way', x['f'], x['l'])
            if x['has']: st.append('<li class="jy-st" data-f="%d" data-l="%d" data-y="%d" data-m="%d"><a href="%s">%s</a></li>' % (x['f'], x['l'], y, x['m'], word_file(x['k']), inner))
            else: st.append('<li class="jy-st jy-soon" data-f="%d" data-l="%d" data-y="%d" data-m="%d"><span class="jy-a">%s</span></li>' % (x['f'], x['l'], y, x['m'], inner))
        yrs.append('<section class="jy-year" id="jy-%d" aria-labelledby="jy-h%d" data-y="%d"><div class="wrap"><div class="jy-yh"><p class="eyebrow">%d</p><h2 id="jy-h%d">%s</h2><p class="jy-ys"></p></div><ol class="jy-path"><li class="jy-line" aria-hidden="true"></li>%s</ol></div></section>' % (y, y, y, y, y, esc(YEAR_NAME[y]), ''.join(st)))
    return '<main id="main">' + ph + '<section class="jy-now" id="jyNow" aria-live="polite"><div class="wrap"><p class="jy-nowp">The road opens on <strong>1 January 2027</strong>.</p><p class="jy-nowa"><a class="btn btn-primary" href="the-word.html">Open today&rsquo;s reading</a></p></div></section>' + ''.join(yrs) + '</main>'
PAGES['journey'] = dict(file='journey.html', title='The Journey: three years of The Word — Soul and Reason', desc='The whole road of The Word, 1 January 2027 to 31 December 2029: thirty-six monthly volumes, with your own place and progress on this device.')

LIVING = None
def living_section():
    ms = journey_months()
    data = [[q['y'], q['m'], q['k'], q['theme'], q['f'], q['l']] for q in ms if q['has']]
    js = json.dumps(data, ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/')
    rings = ''.join('<circle class="lv-bg lv-r%d" cx="110" cy="110" r="%d"/><circle class="lv-fg lv-r%d" cx="110" cy="110" r="%d" data-ring="%d"/>' % (i, r, i, r, i) for i, r in ((1, 100), (2, 80), (3, 60)))
    return ('<section class="living" id="living" aria-labelledby="lv-h" data-months=\'%s\'><div class="wrap lv-in">'
            '<div class="lv-clock" role="img" aria-label="Progress through the three years of The Word"><svg viewBox="0 0 220 220" aria-hidden="true">%s</svg><div class="lv-c"><b id="lvDay">1,096</b><span id="lvOf">days of The Word</span></div></div>'
            '<div class="lv-copy"><p class="eyebrow">THE LIVING WORD</p><h2 id="lv-h">Three years. One day at a time.</h2><p class="lv-line" id="lvLine">The Word opens on 1 January 2027 and runs for 1,096 days.</p><p class="lv-theme" id="lvTheme"></p>'
            '<p class="lv-acts"><a class="btn btn-primary" id="lvGo" href="the-word.html">Open today&rsquo;s reading</a> <a class="link" href="journey.html">See the whole journey &rarr;</a> <button type="button" class="link lv-inst" id="lvInstall" hidden>Add to your home screen</button></p><p class="lv-seal" id="lvSeal" hidden></p></div></div></section>') % (js, rings)

BUILDERS = {'hundred': lambda: H100.build_library(page_head, DIV), 'journey': build_journey, 'index': build_home, 'the-word': build_word, **{'the-word-' + k: (lambda k=k: build_word_month(k)) for k in WORD_VOLS}, 'daily': build_daily, 'edifying': build_edifying, 'desk': build_desk, 'movement': build_movement, 'books': build_books, 'institution': build_institution, 'about': build_about, 'join': build_join, 'space': build_space, 'account': build_account, 'tearing': build_tearing, 'scriptures': build_scriptures, 'legal': build_legal}
bodies = {k: f() for k, f in BUILDERS.items()}

def ids_in(html):
    return set(re.findall(r'\bid="([^"]+)"', html))

page_ids = {k: ids_in(b) | ids_in(FOOTER) | ids_in(nav(k)) | {'top', 'main'} for k, b in bodies.items()}
owner = {}
for k in list(BUILDERS):
    for i in page_ids[k]:
        owner.setdefault(i, k)
# pages that own an id outright win over home teasers
OVERRIDE = {'contact': None}
problems = []

def rewrite(key, html):
    # Every way of reaching the team by WhatsApp or email opens with the same short hello.
    html = html.replace('href="mailto:soulandreason2026@gmail.com"', 'href="mailto:soulandreason2026@gmail.com?subject=%s&amp;body=%s"' % (_q(TR_SUBJECT), _q(REACH_MSG + '\n\n')))
    html = html.replace('wa.me/2348039776450?text=I%20came%20from%20the%20Edifying%20Room.', 'wa.me/2348039776450?text=' + _q(REACH_MSG))
    html = html.replace('wa.me/2348039776450?text=Hi%2C%20I%27m%20interested%20in%20Soul%20and%20Reason.', 'wa.me/2348039776450?text=' + _q(REACH_MSG))
    def fix(m):
        q, ident = m.group(1), m.group(2)
        if ident in ('', 'top', 'main') or ident in page_ids[key]:
            return m.group(0)
        o = owner.get(ident)
        if o is None:
            problems.append((key, ident)); return m.group(0)
        return f'href={q}{PAGES[o]["file"]}#{ident}{q}'
    return re.sub(r'href=(["\'])#([^"\']*)\1', fix, html)

os.makedirs(OUT, exist_ok=True)

RELATED = {
 'books': [('institution.html', 'The Institution', 'Where the books fit in the wider plan.'), ('about.html', 'About Soul and Reason', 'The philosophy behind the writing.'), ('library.html', 'The Reading Room', 'Essays, reflections and series to read.')],
 'institution': [('books.html', 'Books', 'Y.O.U. and the titles in preparation.'), ('about.html', 'About Soul and Reason', 'The framework and the pillars.'), ('join.html', 'Join', 'Ways to take part and to support the work.')],
 'about': [('books.html', 'Books', 'Start with Y.O.U.'), ('institution.html', 'The Institution', 'What exists today and what is being built.'), ('edifying-room.html', 'Be heard', 'Share something privately with a counsellor.')],
 'join': [('about.html', 'About Soul and Reason', 'Read the philosophy first.'), ('books.html', 'Books', 'Y.O.U. with a free sample.'), ('library.html', 'The Reading Room', 'Essays, reflections and series to read.'), ('clarity-desk.html', 'Clarity Desk', 'Think a question through.')],
}
def related_block(k):
    if k not in RELATED: return ''
    rows = ''.join('<a class="path-card" href="%s"><div class="k">Keep reading</div><h3>%s</h3><p>%s</p></a>' % r for r in RELATED[k])
    return '<section class="belong tight" aria-label="Keep reading"><div class="wrap"><div class="belong-grid reveal pl-list" data-count="3">%s</div></div></section>' % rows


def add_list_cards(html):
    """Turn the institution rows, roadmap steps and in-preparation tiles into numbered card-lists with a count badge."""
    for cont, child, tag in (('inst-list', 'class="inst-row"', 'ordered'), ('roadmap-line', 'class="road-step', 'ordered'), ('inprep', 'class="ip"', 'tiles')):
        marker = '<div class="%s reveal">' % cont
        pos = 0
        while True:
            i = html.find(marker, pos)
            if i < 0: break
            end = html.find('</section>', i)
            n = html.count(child, i, end)
            new = '<div class="%s reveal pl-list pl-%s" data-count="%d">' % (cont, cont, n)
            html = html[:i] + new + html[i + len(marker):]
            pos = i + len(new)
    return html


for k, b in bodies.items():
    scripts = ('crisis.js', 'speak.js', 'guide.js', 'clarity.js', 'rooms.js', 'book-text.js', 'meaning.js', 'desk-home.js') if k == 'desk' else (('rooms.js',) if k == 'edifying' else (('space.js',) if k == 'space' else (('account.js',) if k == 'account' else (('qr.js', 'support-movement.js') if k == 'movement' else (('live-chat.js', 'tr-extras.js') if k == 'tearing' else (('journey.js',) if k == 'journey' else (('today.js', 'living.js') if k == 'index' else (('today.js',) if k == 'daily' else (('the-word.js',) if k.startswith('the-word') else (('scriptures.js',) if k == 'scriptures' else ()))))))))))
    if k in ('index', 'hundred'): scripts = tuple(scripts) + ('hundred.js',)
    hd = head(k)
    if k == 'index':
        hd = hd.replace('<meta charset="UTF-8">', '<meta charset="UTF-8">\n' + INTRO_PRELOAD, 1).replace('</head>', INTRO_CSS + '</head>', 1).replace('<body data-page="index">', '<body data-page="index">\n' + INTRO_HTML, 1)
    html = hd + LATEST + nav(k) + b + related_block(k) + footer(k) + bottombar(k) + tail(k, scripts)
    html = _put_trail(html, k)
    if k in ('edifying', 'desk', 'tearing'): html = html.replace('<body data-page="%s"' % k, '<body data-page="%s" data-room="%s"' % (k, 'desk' if k == 'desk' else 'edifying'), 1)
    html = rewrite(k, html)
    html = add_list_cards(html)
    open(os.path.join(OUT, PAGES[k]['file']), 'w', encoding='utf-8').write(html)

if problems:
    print('UNRESOLVED ANCHORS:', problems); sys.exit(1)

# ---------------------------------------------------------------- assets
os.makedirs(os.path.join(OUT, 'assets'), exist_ok=True)
open(os.path.join(OUT, 'assets', 'site.css'), 'w', encoding='utf-8').write(base_css + '\n' + new_css + '\n' + open(os.path.join(SRC, 'typography.css'), encoding='utf-8').read() + '\n' + open(os.path.join(SRC, 'hundred.css'), encoding='utf-8').read() + '\n' + open(os.path.join(SRC, 'desk-home.css'), encoding='utf-8').read() + '\n' + open(os.path.join(SRC, 'rooms.css'), encoding='utf-8').read() + '\n' + open(os.path.join(SRC, 'polish.css'), encoding='utf-8').read())
shutil.copy(os.path.join(SRC, 'clarity.js'), os.path.join(OUT, 'assets', 'clarity.js'))
shutil.copy(os.path.join(SRC, 'desk-home.js'), os.path.join(OUT, 'assets', 'desk-home.js'))
shutil.copy(os.path.join(SRC, 'rooms.js'), os.path.join(OUT, 'assets', 'rooms.js'))
# The old shared support page is gone: its address forwards each part to its own place (old links, bookmarks, emails).
open(os.path.join(OUT, 'support.html'), 'w', encoding='utf-8').write('''<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Get support — Soul and Reason</title><meta name="robots" content="noindex"><link rel="canonical" href="''' + SITE + '''/edifying-room.html">
<script>(function(){var h=location.hash||'';location.replace(/^#(clarity-desk|cd-|gd-)/.test(h)?'clarity-desk.html'+(h==='#clarity-desk'?'':h):'edifying-room.html'+(h==='#tearing-room'?'#edifying-room':h));})();</script>
<noscript><meta http-equiv="refresh" content="0;url=edifying-room.html"></noscript></head>
<body><p>This page has moved. <a href="edifying-room.html">The Edifying Room</a> &middot; <a href="clarity-desk.html">Clarity Desk</a> &middot; <a href="library.html">The Reading Room</a></p></body></html>
''')
open(os.path.join(OUT, 'be-heard.html'), 'w', encoding='utf-8').write('''<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>The Edifying Room — Soul and Reason</title><meta name="robots" content="noindex"><link rel="canonical" href="''' + SITE + '''/edifying-room.html">
<script>location.replace('edifying-room.html'+location.search+location.hash);</script>
<noscript><meta http-equiv="refresh" content="0;url=edifying-room.html"></noscript></head>
<body><p>This page has moved. <a href="edifying-room.html">The Edifying Room</a></p></body></html>
''')
shutil.copy(os.path.join(SRC, 'speak.js'), os.path.join(OUT, 'assets', 'speak.js'))
# Clarity Desk guided paths: curated content, checked here so a broken reference can never ship.
# Every scripture must be one of The 300 (KJV); its text is copied in, never written by hand.
def build_guidance():
    g = json.load(open(os.path.join(SRC, 'guidance.json'), encoding='utf-8'))
    kjv = {i['ref']: i['text'] for s_ in json.load(open(os.path.join(SRC, 'scriptures.json'), encoding='utf-8'))['sections'] for i in s_['items']}
    pillar_ids = {p['id'] for p in g['pillars']}
    errs, seen = [], set()
    for p in g['paths']:
        pid = p.get('id')
        if not pid or pid in seen: errs.append('duplicate or missing path id: %r' % pid)
        seen.add(pid)
        if p.get('pillar') not in pillar_ids: errs.append('%s: unknown pillar %r' % (pid, p.get('pillar')))
        for f in ('title', 'for', 'intro', 'explain', 'questions', 'choice', 'scriptures', 'practice'):
            if not p.get(f): errs.append('%s: missing %s' % (pid, f))
        if len(p.get('choice', {}).get('options', [])) < 2: errs.append('%s: needs at least two choices' % pid)
        for r in p.get('scriptures', []):
            if r not in kjv: errs.append('%s: %r is not in The 300 Scriptures' % (pid, r))
        for r in p.get('resources', []):
            h = r['href'].split('#')[0]
            if h and not os.path.exists(os.path.join(OUT, h)): errs.append('%s: link %r has no page' % (pid, r['href']))
    for pl in pillar_ids:
        if not any(p.get('pillar') == pl for p in g['paths']): errs.append('pillar %s has no path' % pl)
    if errs:
        print('GUIDANCE ERRORS:', *errs, sep='\n  '); sys.exit(1)
    out = {'label': g['label'], 'pillars': g['pillars'], 'paths': [dict(p, scriptures=[{'ref': r, 'text': kjv[r]} for r in p['scriptures']]) for p in g['paths']]}
    js = open(os.path.join(SRC, 'guide.js'), encoding='utf-8').read()
    assert '/*@@GUIDANCE@@*/null' in js
    js = js.replace('/*@@GUIDANCE@@*/null', json.dumps(out, ensure_ascii=False).replace('</', '<\\/'))
    open(os.path.join(OUT, 'assets', 'guide.js'), 'w', encoding='utf-8').write(js)
    shutil.copy(os.path.join(ROOT, 'lib', 'crisis.js'), os.path.join(OUT, 'assets', 'crisis.js'))
build_guidance()
shutil.copy(os.path.join(SRC, 'site.js'), os.path.join(OUT, 'assets', 'site.js'))
shutil.copy(os.path.join(SRC, 'campaign.js'), os.path.join(OUT, 'assets', 'campaign.js'))
shutil.copy(os.path.join(SRC, 'analytics.js'), os.path.join(OUT, 'assets', 'analytics.js'))
shutil.copy(os.path.join(SRC, 'member.js'), os.path.join(OUT, 'assets', 'member.js'))
shutil.copy(os.path.join(SRC, 'space.js'), os.path.join(OUT, 'assets', 'space.js'))
shutil.copy(os.path.join(SRC, 'account.js'), os.path.join(OUT, 'assets', 'account.js'))
shutil.copy(os.path.join(SRC, 'qr.js'), os.path.join(OUT, 'assets', 'qr.js'))
shutil.copy(os.path.join(SRC, 'support-movement.js'), os.path.join(OUT, 'assets', 'support-movement.js'))
shutil.copy(os.path.join(SRC, 'tearing-room.js'), os.path.join(OUT, 'assets', 'tearing-room.js'))
shutil.copy(os.path.join(SRC, 'live-chat.js'), os.path.join(OUT, 'assets', 'live-chat.js'))
shutil.copy(os.path.join(SRC, 'tr-extras.js'), os.path.join(OUT, 'assets', 'tr-extras.js'))
shutil.copy(os.path.join(SRC, 'today.js'), os.path.join(OUT, 'assets', 'today.js'))
for _f in ('living.js', 'journey.js'): shutil.copy(os.path.join(SRC, _f), os.path.join(OUT, 'assets', _f))
_av = {}
for _v in WORD_DATA['volumes']: _av.setdefault(str(_v.get('year', 2027)), []).append(_v['month'])
open(os.path.join(OUT, 'assets', 'the-word.js'), 'w', encoding='utf-8').write(open(os.path.join(SRC, 'the-word.js'), encoding='utf-8').read().replace('/*@@AVAIL@@*/{ \'2027\': [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] }', json.dumps(_av)))
shutil.copy(os.path.join(SRC, 'depth.js'), os.path.join(OUT, 'assets', 'depth.js'))
shutil.copy(os.path.join(SRC, 'stage3d.js'), os.path.join(OUT, 'assets', 'stage3d.js'))
shutil.copy(os.path.join(SRC, 'threshold.js'), os.path.join(OUT, 'assets', 'threshold.js'))
shutil.copy(os.path.join(SRC, 'explore.js'), os.path.join(OUT, 'assets', 'explore.js'))
os.makedirs(os.path.join(OUT, 'assets', 'scripture'), exist_ok=True)
os.makedirs(os.path.join(OUT, 'assets', 'team', 'cut'), exist_ok=True)
for _f in sorted(os.listdir(os.path.join(SRC, 'team-cut'))):
    shutil.copy(os.path.join(SRC, 'team-cut', _f), os.path.join(OUT, 'assets', 'team', 'cut', _f))
for _f in (sorted(os.listdir(os.path.join(SRC, 'scripture-img'))) if os.path.isdir(os.path.join(SRC, 'scripture-img')) else []):  # the zip ships these only under public/assets/scripture
    if _f.endswith('.jpg'): shutil.copy(os.path.join(SRC, 'scripture-img', _f), os.path.join(OUT, 'assets', 'scripture', _f))
shutil.copy(os.path.join(SRC, 'scriptures.js'), os.path.join(OUT, 'assets', 'scriptures.js'))
shutil.copy(os.path.join(SRC, 'hundred.js'), os.path.join(OUT, 'assets', 'hundred.js'))
shutil.copy(os.path.join(SRC, 'chat-desk.js'), os.path.join(OUT, 'assets', 'chat-desk.js'))
# Private counsellor desk: not linked from the site, not in the sitemap, noindex, no tracking.
open(os.path.join(OUT, 'counsellor-desk.html'), 'w', encoding='utf-8').write('''<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="author" content="Okechukwu Valentine"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><meta name="referrer" content="no-referrer">
<title>Counsellor desk · Soul and Reason</title>
<link rel="icon" href="favicon-32.png"><link rel="stylesheet" href="assets/site.css">
</head><body data-page="desk" class="dk-body"><main class="wrap dk-wrap" id="main">
<p class="ch-fine"><a href="index.html">Back to the Soul and Reason site</a></p>
<div id="desk"><noscript>This desk needs JavaScript.</noscript></div>
</main><script defer src="assets/chat-desk.js"></script></body></html>
''')

# Private owner's admin: same rules as the desk above (unlinked, noindex, no tracking).
_paths = {p['id']: p['title'] for p in json.load(open(os.path.join(SRC, 'guidance.json'), encoding='utf-8'))['paths']}
shutil.copy(os.path.join(ROOT, 'lib', 'book-text.js'), os.path.join(OUT, 'assets', 'book-text.js'))
shutil.copy(os.path.join(ROOT, 'lib', 'meaning.js'), os.path.join(OUT, 'assets', 'meaning.js'))
shutil.copy(os.path.join(SRC, 'admin-books.js'), os.path.join(OUT, 'assets', 'admin-books.js'))
shutil.copy(os.path.join(SRC, 'admin-books.html'), os.path.join(OUT, 'admin-books.html'))
_adm = open(os.path.join(SRC, 'admin.js'), encoding='utf-8').read()
assert '/*@@PATHS@@*/{}' in _adm
open(os.path.join(OUT, 'assets', 'admin.js'), 'w', encoding='utf-8').write(_adm.replace('/*@@PATHS@@*/{}', json.dumps(_paths, ensure_ascii=False).replace('</', '<\\/')))
open(os.path.join(OUT, 'admin.html'), 'w', encoding='utf-8').write('''<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><meta name="referrer" content="no-referrer">
<title>Admin · Soul and Reason</title>
<link rel="icon" href="favicon-32.png"><link rel="stylesheet" href="assets/site.css">
</head><body data-page="admin" class="adm-body"><main id="main">
<div id="admin"><noscript>The admin needs JavaScript. <a href="index.html">Back to the Soul and Reason site</a></noscript></div>
</main><script defer src="assets/admin.js"></script></body></html>
''')

# Friendly 404 (Vercel serves public/404.html for unknown paths). Absolute URLs so it works at any depth.
open(os.path.join(OUT, '404.html'), 'w', encoding='utf-8').write('''<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><meta name="theme-color" content="#0B132B">
<title>Page not found — Soul and Reason</title>
<link rel="icon" href="/favicon-32.png"><link rel="stylesheet" href="/assets/site.css">
</head><body data-page="404"><main id="main" class="wrap nf-wrap">
<p class="nf-k">404 · Page not found</p>
<h1 class="nf-h">This path is empty. <span class="accent">You are not lost.</span></h1>
<p class="nf-p">The page you were looking for has moved or never existed. Here is where most people go next.</p>
<ul class="nf-links">
<li><a href="/index.html">Home &mdash; today&rsquo;s scripture</a></li>
<li><a href="/books.html">Books &mdash; Y.O.U. and what is coming</a></li>
<li><a href="/library.html">The Reading Room &mdash; the library</a></li>
<li><a href="/clarity-desk.html">Clarity Desk &mdash; think a question through</a></li>
<li><a href="/edifying-room.html">Be heard &mdash; a private place to share</a></li>
<li><a href="/about.html">About Soul and Reason</a></li>
</ul>
</main></body></html>
''')
write_discovery()
print('built', ', '.join(PAGES[k]['file'] for k in PAGES))

# ---------------------------------------------------------------- Clarity Desk search index (built from what the site has published)
def _desk_index():
    out = []
    plain = lambda t: re.sub(r'\s+', ' ', _hh.unescape(re.sub(r'<[^>]+>', ' ', t))).strip()
    for c in CAROUSELS:
        for n, (alt, text) in enumerate(c['slides'], 1):
            out.append({'t': c['title'], 's': 'Slide %d' % n, 'u': 'read-%s.html' % c['id'], 'x': plain(text), 'k': 'Reading'})
    for f in sorted(os.listdir(OUT)):
        if not (f.startswith('subject-') or f in ('philosophy.html', 'human-continuum.html', 'codex.html', 'you.html')): continue
        h = open(os.path.join(OUT, f), encoding='utf-8').read()
        title = plain(re.search(r'<title>(.*?)</title>', h, re.S)[1]).split(' \u2014 ')[0]
        body = re.sub(r'(?s)<(script|style|nav|header|footer)\b.*?</\1>', ' ', (re.search(r'(?s)<main\b.*?</main>', h) or [h])[0])
        for p in re.findall(r'(?s)<p\b[^>]*>(.*?)</p>', body):
            p = plain(p)
            if re.search(r'(?i)payhip|selar|checkout|download|digital (copy|file)|tap (the arrows|a )|straight reading|^explore ', p): continue  # shop wording, not writing
            if len(p) > 90: out.append({'t': title, 's': '', 'u': f, 'x': p, 'k': 'Book page' if f in ('codex.html', 'you.html', 'human-continuum.html') else 'Subject'})
    g = json.load(open(os.path.join(SRC, 'guidance.json'), encoding='utf-8'))
    paths = [{'id': p['id'], 'title': p['title'], 'x': plain(' '.join([p['title'], p['for'], p['intro']] + p['explain']))} for p in g['paths']]
    scr = [{'ref': i['ref'], 'x': i['text'], 'th': s_.get('title') or s_.get('theme') or s_.get('name') or ''} for s_ in json.load(open(os.path.join(SRC, 'scriptures.json'), encoding='utf-8'))['sections'] for i in s_['items']]
    json.dump({'docs': out, 'paths': paths, 'scriptures': scr}, open(os.path.join(OUT, 'assets', 'desk-index.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
_desk_index()
subprocess.run(['node', os.path.join(ROOT, 'tools', 'build_vectors.js')], check=True)  # no-op unless the index changed

# ---------------------------------------------------------------- section labels read as words, not capitals
def _label_case():
    minor = {'a', 'an', 'and', 'at', 'by', 'for', 'from', 'in', 'of', 'on', 'the', 'to'}
    roman = re.compile(r'^[IVXL]+$')
    def words(t):
        out = []
        for i, w in enumerate(t.split(' ')):
            ent = w.startswith('&') and w.endswith(';')
            out.append(w if ent or roman.match(w) else w.lower() if i and w.lower() in minor else w[:1] + w[1:].lower())
        return ' '.join(out)
    pat = re.compile(r'(<(\w+) class="(?:eyebrow|ch-mast)[^"]*"[^>]*>)([^<]+)(</\2>)')
    shout = lambda t: (lambda s: s == s.upper())(re.sub(r'&\w+;', '', t))
    fix = lambda m: m[1] + (words(m[3]) if shout(m[3]) else m[3]) + m[4]
    for f in os.listdir(OUT):
        if f.endswith('.html'):
            path = os.path.join(OUT, f)
            html = open(path, encoding='utf-8').read()
            new = pat.sub(fix, html)
            if new != html:
                open(path, 'w', encoding='utf-8').write(new)
_label_case()

# ---------------------------------------------------------------- phones keep old copies of styles and scripts: name each build's own
def _stamp_assets():
    import hashlib
    stamp = {n: hashlib.sha1(open(os.path.join(OUT, 'assets', n), 'rb').read()).hexdigest()[:8] for n in ('site.css', 'site.js')}
    for f in os.listdir(OUT):
        if not f.endswith('.html'): continue
        path = os.path.join(OUT, f)
        html = open(path, encoding='utf-8').read()
        new = re.sub(r'((?:href|src)="/?assets/(site\.(?:css|js)))(?:\?v=\w+)?"', lambda m: m[1] + '?v=' + stamp[m[2]] + '"', html)
        if new != html:
            open(path, 'w', encoding='utf-8').write(new)
_stamp_assets()
