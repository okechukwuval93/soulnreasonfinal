/* The Word. Month pages: one reading at a time (the whole month is in the page for search engines and for people without scripting),
   today's reading picked by the visitor's own date, browse by day, and step across months. The hub page sends people to today's reading.
   No tracking, no network calls. Year one is 2027; all twelve volumes are supplied. */
(function () {
  'use strict';
  var SLUG = ['', 'january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
  var MON = ['', 'January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  // Volumes supplied so far (filled in by the site build): year -> months. Day numbers run on from 1 January 2027 (Day 1); 2028 begins at Day 366.
  var AVAIL = {"2027": [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], "2028": [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], "2029": [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]};
  function pday(y, m, d) { return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(2026, 11, 31)) / 86400000); }
  function slugOf(y, m) { return SLUG[m] + (y === 2027 ? '' : '-' + y); }
  function now() { var n = new Date(); return { y: n.getFullYear(), m: n.getMonth() + 1, d: n.getDate() }; }
  // where "today" points: {slug, day, mode: live | preview | gap}. A date with no volume yet is a gap; nothing is repeated.
  function todayTarget() {
    var n = now();
    if (n.y < 2027) return { mode: 'preview', slug: 'january', day: 1 };
    var has = AVAIL[String(n.y)] && AVAIL[String(n.y)].indexOf(n.m) >= 0;
    if (!has) return { mode: 'gap', slug: null, day: pday(n.y, n.m, n.d), month: n.m, year: n.y };
    return { mode: 'live', slug: slugOf(n.y, n.m), day: pday(n.y, n.m, n.d) };
  }
  var hub = document.getElementById('whToday');
  if (hub) {                                  // ---- the hub page
    var t = todayTarget(), lede = document.getElementById('whLede');
    if (t.mode === 'gap') { if (lede) lede.textContent = 'The ' + MON[t.month] + ' ' + t.year + ' volume has not been added yet. Every volume that has been added is open to read below.'; hub.textContent = 'Browse the volumes'; hub.setAttribute('href', '#volumes'); return; }
    hub.setAttribute('href', 'the-word-' + t.slug + '.html#day-' + t.day);
    if (t.mode === 'live') { hub.textContent = 'Read today’s reading'; if (lede) lede.textContent = 'One reading for each day. Today’s is a click away.'; }
    // arrive at the hub from a link (no hash, no ?all): go straight to the reading
    if (t.mode !== 'preview' && !location.hash && !/[?&]all\b/.test(location.search) && !/[?&]stay\b/.test(location.search)) { try { location.replace('the-word-' + t.slug + '.html#day-' + t.day); } catch (e) {} }
    return;
  }

  var paper = document.getElementById('wdPaper'); if (!paper) return;
  var arts = [].slice.call(paper.querySelectorAll('.wd')), status = document.getElementById('wdStatus'), note = document.getElementById('wdNote');
  var first = +paper.getAttribute('data-first'), last = +paper.getAttribute('data-last'), month = +paper.getAttribute('data-month'), pslug = paper.getAttribute('data-slug') || SLUG[month];
  var T = todayTarget(), TDAY = (T.mode === 'live' && T.slug === pslug) ? T.day : 0;   // today's day number, only when today falls in this month
  var cur = first;
  // ---- what is open: only today's reading ("day"), the current Monday-Sunday week ("week"), or everything ("all").
  // Set in tools/src/word-settings.json. Add ?all=1 to a Word address to open everything for review (?all=0 turns it off again).
  var REVEAL = paper.getAttribute('data-reveal') || 'day', ALL = false;
  try { if (/[?&]all=0\b/.test(location.search)) sessionStorage.removeItem('wd_all'); else if (/[?&]all\b/.test(location.search)) sessionStorage.setItem('wd_all', '1'); ALL = sessionStorage.getItem('wd_all') === '1'; } catch (e) { ALL = /[?&]all\b/.test(location.search) && !/[?&]all=0\b/.test(location.search); }
  function win() {
    if (ALL || REVEAL === 'all') return [1, 99999];
    if (T.mode === 'preview') return [1, 1];
    if (T.mode === 'gap') return null;
    var wd = (new Date().getDay() + 6) % 7;
    return REVEAL === 'week' ? [T.day - wd, T.day + 6 - wd] : [T.day, T.day];
  }
  function tIso() { var n = now(); return n.y + '-' + (n.m < 10 ? '0' : '') + n.m + '-' + (n.d < 10 ? '0' : '') + n.d; }
  var W = win();
  function isOpen(n) { return !!W && n >= W[0] && n <= W[1]; }
  var DOW = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  function fdate(iso, short) { var p = iso.split('-'), d = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2])); return short ? (+p[2]) + ' ' + MON[+p[1]].slice(0, 3) : DOW[d.getUTCDay()] + ' ' + (+p[2]) + ' ' + MON[+p[1]] + ' ' + p[0]; }
  var dateOf = {}; arts.forEach(function (a) { dateOf[+a.getAttribute('data-day')] = a.getAttribute('data-date'); });
  // the calendar: closed days show their date, not their title
  [].slice.call(document.querySelectorAll('.wd-day')).forEach(function (b) {
    var n = +b.getAttribute('data-go'); if (isOpen(n)) return;
    var d = b.getAttribute('data-date') || dateOf[n] || '', sp = b.querySelector('span');
    b.classList.add('locked'); b.setAttribute('aria-label', 'Day ' + n + ': opens ' + (d ? fdate(d) : 'on its day')); if (sp) sp.textContent = d ? fdate(d, true) : 'Opens on its day';
  });
  var lockEl = document.createElement('div'); lockEl.className = 'wd-locked'; lockEl.id = 'wdLocked'; lockEl.hidden = true; lockEl.setAttribute('role', 'status');
  paper.insertBefore(lockEl, paper.firstChild);
  function lockHtml() {
    return '<p class="wd-locked-k"></p><h2></h2><p class="wd-locked-p"></p><p class="wd-locked-a"><button type="button" class="wd-nav wd-nav-today" data-wd-today>' + (T.mode === 'preview' ? 'Read the preview (Day 1)' : 'Go to today’s reading') + '</button> <a class="wd-nav" href="#word-subscribe">Get it by email</a></p>';
  }
  function fromUrl() {
    var m = /(?:^#day-|[?&]day=)(\d{1,4})/.exec(location.hash || '') || /[?&]day=(\d{1,4})/.exec(location.search || '');
    var n = m ? parseInt(m[1], 10) : 0; return n >= first && n <= last ? n : 0;
  }
  function msg() {
    var rule = REVEAL === 'week' ? 'This week’s readings are open; each of the others opens in its own week.' : 'Each reading opens on its own day.';
    if (ALL) return 'Review mode: every reading is open on this device. Visitors see only what has opened.';
    if (T.mode === 'preview') return 'The Word begins on 1 January 2027. Day 1 is open now as a preview. ' + rule;
    if (T.mode === 'gap') return 'The volume for today’s date has not been added yet. Every reading from earlier volumes stays here to read on its own day, or by email. ' + rule;
    return rule;
  }
  function show(n, opts) {
    opts = opts || {}; n = Math.min(last, Math.max(first, n)); cur = n;
    var open = isOpen(n);
    arts.forEach(function (a) { var on = open && +a.getAttribute('data-day') === n; a.classList.toggle('on', on); a.hidden = !on; var tag = a.querySelector('.wd-today-tag'); if (tag) tag.hidden = !(on && n === TDAY); });
    lockEl.hidden = open;
    if (open) { try { var pp = document.getElementById('wdPaper'), ar = arts.filter(function (x) { return +x.getAttribute('data-day') === n; })[0], hh = ar && ar.querySelector('h2,h3'); localStorage.setItem('sr-word-last', JSON.stringify({ n: n, s: pp && pp.getAttribute('data-slug'), t: hh ? hh.textContent.trim().slice(0, 90) : '', at: Date.now() })); } catch (e) {} }
    if (!open) { lockEl.innerHTML = lockHtml(); var ks = lockEl.querySelector('.wd-locked-k'), hs = lockEl.querySelector('h2'), ps = lockEl.querySelector('.wd-locked-p'), fut = W ? n > W[1] : (dateOf[n] || '') > tIso(), dd = dateOf[n] ? fdate(dateOf[n]) : 'its day';
      ks.textContent = fut ? 'Opens ' + dd : 'Day ' + n + ' · ' + dd; hs.textContent = fut ? 'Not open yet' : 'This reading has closed';
      ps.textContent = fut ? 'The Word opens one ' + (REVEAL === 'week' ? 'week' : 'day') + ' at a time. This reading will be here on ' + dd + ', and it arrives by email that morning if you are signed up.' : 'Readings are shown on the site ' + (REVEAL === 'week' ? 'for the week they belong to' : 'on their own day') + '. Today’s reading is open, and you can sign up below to have each one sent by email.'; }
    document.querySelectorAll('.wd-day').forEach(function (b) { var on = +b.getAttribute('data-go') === n; b.classList.toggle('on', on); if (on) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); });
    var art = paper.querySelector('.wd.on'), title = art ? art.querySelector('h2').textContent : '';
    if (status) status.textContent = open ? (n === TDAY ? 'Today’s reading · ' : '') + 'Day ' + n + ' · ' + title : 'Day ' + n + ' · ' + (dateOf[n] ? fdate(dateOf[n]) : '');
    if (note) { var p = msg(); note.textContent = p; note.hidden = !p; }
    var prev = document.querySelector('[data-wd-prev]'), next = document.querySelector('[data-wd-next]');
    var pu = paper.getAttribute('data-prev'), nu = paper.getAttribute('data-next'), soon = paper.getAttribute('data-next-soon');
    var canP = isOpen(n - 1) && !(n <= first && !pu) && open, canN = isOpen(n + 1) && !(n >= last && !nu) && open;
    if (prev) { prev.disabled = !canP; prev.setAttribute('aria-label', n <= first && pu ? 'Previous month' : 'Previous day'); }
    if (next) { next.disabled = !canN; next.setAttribute('aria-label', n >= last && nu ? 'Next month' : 'Next day'); }
        var tb = document.querySelector('[data-wd-today]'); if (tb) tb.hidden = (n === TDAY) || !W;
    if (opts.push !== false) { try { history.replaceState(null, '', '#day-' + n); } catch (e) {} }
    if (opts.scroll) { var s = document.getElementById('word-today'); if (s && s.scrollIntoView) s.scrollIntoView({ behavior: (opts.instant || matchMedia('(prefers-reduced-motion: reduce)').matches) ? 'auto' : 'smooth', block: 'start' }); }
  }
  function step(dir) {
    var n = cur + dir;
    if (n < first) { var pu = paper.getAttribute('data-prev'); if (pu) location.href = pu; return; }
    if (n > last) { var nu = paper.getAttribute('data-next'); if (nu) location.href = nu; return; }
    show(n, { scroll: true });
  }
  document.documentElement.classList.add('wd-js');
  var wl = W && W[0] <= last && W[1] >= first ? Math.max(first, W[0]) : first;
  var start = fromUrl() || TDAY || wl;
  show(start, { push: !!fromUrl(), scroll: !!fromUrl(), instant: true });
  var tb0 = document.querySelector('[data-wd-today]');
  if (tb0) tb0.hidden = !(T.mode === 'live') || TDAY === cur || !W;
  document.addEventListener('click', function (e) {
    var t = e.target.closest ? e.target.closest('[data-go],[data-wd-prev],[data-wd-next],[data-wd-today]') : null; if (!t) return;
    if (t.hasAttribute('data-go')) show(+t.getAttribute('data-go'), { scroll: true });
    else if (t.hasAttribute('data-wd-prev')) step(-1);
    else if (t.hasAttribute('data-wd-next')) step(1);
    else if (T.slug && T.slug !== pslug) location.href = 'the-word-' + T.slug + '.html#day-' + T.day;
    else if (T.slug === pslug && T.day >= first && T.day <= last) show(T.day, { scroll: true });
  });
  window.addEventListener('hashchange', function () { var n = fromUrl(); if (n && n !== cur) show(n, { push: false, scroll: true }); });
  // share, copy, print for the reading on screen
  function link() { return location.origin + location.pathname + '#day-' + cur; }
  function say(m) { var r = paper.querySelector('.wd.on .rd-copied'); if (!r) return; r.textContent = m; setTimeout(function () { r.textContent = ''; }, 2400); }
  var sh = [].slice.call(paper.querySelectorAll('[data-wd-share]')); sh.forEach(function (b) { if (!navigator.share) b.hidden = true; });
  paper.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('[data-wd-share],[data-wd-copy],[data-wd-print]') : null; if (!b) return;
    var a = paper.querySelector('.wd.on'), bq = a.querySelector('blockquote'), ref = (a.querySelector('figcaption') ? a.querySelector('.wd-ref-big,figcaption') : null), t = a.querySelector('h2').textContent;
    var refText = (a.querySelector('.wd-ref-big') || a.querySelector('figcaption')).textContent.replace(/\s*KJV\s*$/, '').replace(/^Passage:\s*/, '').trim();
    if (b.hasAttribute('data-wd-print')) { window.print(); return; }
    var msg = 'The Word, Day ' + cur + ': ' + t + '\n' + (bq ? bq.textContent + ' — ' : '') + refText + ' (KJV)\n' + link();
    if (b.hasAttribute('data-wd-share')) { navigator.share({ title: t, text: msg }).catch(function () {}); return; }
    var ok = function () { say('Link copied.'); }, fail = function () { say('Copy this address: ' + link()); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(link()).then(ok, fail); else fail();
  });
  document.addEventListener('keydown', function (e) {
    if (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === 'ArrowLeft' && e.target === document.body) step(-1);
    if (e.key === 'ArrowRight' && e.target === document.body) step(1);
  });

  // ---- Read in stillness: breathe, read slowly, pray, and seal the day. Sealed days are kept on this device only.
  (function () {
    var KEY = 'sr-sealed', RMo = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    function getSealed() { try { var a = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(a) ? a.filter(function (x) { return typeof x === 'number' && isFinite(x); }) : []; } catch (e) { return []; } }
    function putSealed(a) { try { localStorage.setItem(KEY, JSON.stringify(a)); return true; } catch (e) { return false; } }
    function run(a, d) { var s = {}; a.forEach(function (x) { s[x] = 1; }); var r = 0; while (s[d - r]) r++; return r; }
    function label() { var a = getSealed(); [].slice.call(paper.querySelectorAll('[data-wd-still]')).forEach(function (b) { var d = +b.getAttribute('data-day'); var done = a.indexOf(d) >= 0; b.textContent = done ? 'Read in stillness · sealed ✓' : 'Read in stillness'; }); }
    arts.forEach(function (art) {
      var bar = art.querySelector('.wd-actions'); if (!bar) return;
      var b = document.createElement('button'); b.type = 'button'; b.className = 'rd-btn rd-still'; b.setAttribute('data-wd-still', ''); b.setAttribute('data-day', art.getAttribute('data-day')); b.textContent = 'Read in stillness'; bar.insertBefore(b, bar.firstChild);
    });
    label();
    var ov = null, opener = null, stage = 0, timer = 0;
    function el(t, c, x) { var e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; }
    function close() { if (!ov) return; clearInterval(timer); document.removeEventListener('keydown', onKey, true); ov.remove(); ov = null; document.documentElement.classList.remove('st-lock'); if (opener && opener.focus) opener.focus(); label(); }
    function onKey(e) {
      if (!ov) return;
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); return; }
      if (e.key !== 'Tab') return;
      var f = [].slice.call(ov.querySelectorAll('button:not([hidden]),a[href]')).filter(function (x) { return !x.closest('[hidden]'); }); if (!f.length) return;
      var i = f.indexOf(document.activeElement);
      if (e.shiftKey && (i <= 0)) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && (i === f.length - 1 || i < 0)) { e.preventDefault(); f[0].focus(); }
    }
    function open(btn) {
      var art = btn.closest('.wd'); if (!art || ov) return; opener = btn;
      var day = +art.getAttribute('data-day'), title = art.querySelector('h2').textContent, bq = art.querySelector('.wd-verse blockquote'), refEl = art.querySelector('.wd-ref-big') || art.querySelector('figcaption');
      var ref = refEl ? refEl.textContent.replace(/\s*KJV\s*$/, '').replace(/^Passage:\s*/, '').trim() : '', pr = art.querySelector('.wd-prayer p'), dc = art.querySelector('.wd-decl p'), dt = art.querySelector('.wd-date');
      ov = el('div', 'st'); ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', 'Reading in stillness: Day ' + day);
      var x = el('button', 'st-x', 'Close'); x.type = 'button'; x.setAttribute('data-st-close', '');
      var pg = [];
      // 1 breathe
      var s1 = el('div', 'st-s'); var circ = el('div', 'st-breath'); circ.setAttribute('aria-hidden', 'true');
      var bt = el('p', 'st-bt', RMo ? 'Take three slow breaths.' : 'Breathe in…'); bt.setAttribute('aria-live', 'off');
      s1.appendChild(el('p', 'st-k', 'Day ' + day + (dt ? ' · ' + dt.textContent : ''))); s1.appendChild(circ); s1.appendChild(bt); s1.appendChild(el('p', 'st-h', 'Be still for a moment before you read.'));
      // 2 read
      var s2 = el('div', 'st-s'); s2.appendChild(el('p', 'st-k', 'Day ' + day)); s2.appendChild(el('h2', 'st-t', title));
      if (bq) { var f = el('blockquote', 'st-v', bq.textContent); f.setAttribute('translate', 'no'); s2.appendChild(f); }
      if (ref) s2.appendChild(el('p', 'st-ref', ref + ' (KJV)'));
      if (dc) { s2.appendChild(el('p', 'st-k st-k2', 'Declare')); s2.appendChild(el('p', 'st-p', dc.textContent)); }
      // 3 pray + seal
      var s3 = el('div', 'st-s'); s3.appendChild(el('p', 'st-k', 'Pray')); if (pr) s3.appendChild(el('p', 'st-p', pr.textContent));
      var seal = el('button', 'btn btn-primary st-seal', 'Seal this day'); seal.type = 'button'; seal.setAttribute('data-st-seal', '');
      var fin = el('p', 'st-fin'); fin.setAttribute('role', 'status'); s3.appendChild(seal); s3.appendChild(fin);
      pg = [s1, s2, s3]; var next = el('button', 'btn st-next', 'Continue'); next.type = 'button'; next.setAttribute('data-st-next', '');
      var dots = el('p', 'st-dots'); dots.setAttribute('aria-hidden', 'true'); pg.forEach(function () { dots.appendChild(el('i')); });
      var box = el('div', 'st-box'); pg.forEach(function (p) { p.hidden = true; box.appendChild(p); });
      ov.appendChild(x); ov.appendChild(box); var ft = el('div', 'st-ft'); ft.appendChild(dots); ft.appendChild(next); ov.appendChild(ft);
      function go(i) {
        stage = i; pg.forEach(function (p, j) { p.hidden = j !== i; }); [].slice.call(dots.children).forEach(function (d, j) { d.className = j === i ? 'on' : ''; }); next.hidden = i === 2;
        var h = pg[i].querySelector('h2,p'); next.textContent = i === 0 ? 'Begin reading' : 'Continue to the prayer';
        (i === 2 ? seal : next).focus();
        if (i === 0 && !RMo) { var t0 = Date.now(); clearInterval(timer); timer = setInterval(function () { bt.textContent = ((Date.now() - t0) % 10000) < 4000 ? 'Breathe in…' : 'Breathe out…'; }, 500); } else clearInterval(timer);
      }
      ov.addEventListener('click', function (e) {
        var t = e.target.closest ? e.target.closest('button') : null; if (!t) return;
        if (t.hasAttribute('data-st-close')) close();
        else if (t.hasAttribute('data-st-next')) go(Math.min(2, stage + 1));
        else if (t.hasAttribute('data-st-seal')) {
          var a = getSealed(); if (a.indexOf(day) < 0) a.push(day); var ok = putSealed(a), r = run(a, day);
          var wk = a.filter(function (x) { return x > day - 7 && x <= day; }).length, MS = { 7: 'Seven days sealed. A habit is taking root.', 30: 'Thirty days sealed. A whole month of showing up.', 100: 'One hundred days sealed. Look how far you have come.', 365: 'A full year sealed. Give thanks.', 1096: 'All 1,096 days sealed. The whole road, walked.' };
          fin.textContent = ok ? 'Day ' + day + ' sealed. ' + a.length + (a.length === 1 ? ' day' : ' days') + ' sealed on this device' + (r > 1 ? ', ' + r + ' in a row' : '') + '. ' + wk + ' of the last 7 days.' + (MS[a.length] ? ' ' + MS[a.length] : '') : 'This browser would not keep your seal, but you have finished the reading.';
          seal.hidden = true; var c = el('button', 'btn st-done', 'Close'); c.type = 'button'; c.setAttribute('data-st-close', ''); s3.appendChild(c); var j = el('a', 'link st-j', 'See the journey'); j.href = 'journey.html'; s3.appendChild(j); c.focus();
        }
      });
      document.body.appendChild(ov); document.documentElement.classList.add('st-lock'); document.addEventListener('keydown', onKey, true); go(0);
    }
    paper.addEventListener('click', function (e) { var b = e.target.closest ? e.target.closest('[data-wd-still]') : null; if (b) open(b); });
  })();

  // ---- habit helpers on each reading: listen, share card, daily reminder, private one-line journal, next steps, install
  (function () {
    function el(t, c, x) { var e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; }
    function dl(name, type, text) { var u = URL.createObjectURL(new Blob([text], { type: type })), a = document.createElement('a'); a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 2000); }
    function info(art) {
      var bq = art.querySelector('.wd-verse blockquote'), refEl = art.querySelector('.wd-ref-big') || art.querySelector('figcaption'), pr = art.querySelector('.wd-prayer p');
      return { day: +art.getAttribute('data-day'), title: art.querySelector('h2').textContent, verse: bq ? bq.textContent : '', ref: refEl ? refEl.textContent.replace(/\s*KJV\s*$/, '').replace(/^Passage:\s*/, '').trim() : '', prayer: pr ? pr.textContent : '' };
    }
    // journal storage
    function jget() { try { var o = JSON.parse(localStorage.getItem('sr-journal') || '{}'); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; } }
    function jput(o) { try { localStorage.setItem('sr-journal', JSON.stringify(o)); return true; } catch (e) { return false; } }
    var talk = null;
    function listen(btn, art) {
      var ss = window.speechSynthesis; if (!ss) return;
      if (talk) { ss.cancel(); talk = null; btn.textContent = 'Listen'; return; }
      var i = info(art), u = new SpeechSynthesisUtterance('Day ' + i.day + '. ' + i.title + '. ' + (i.verse ? i.verse + ' ' : '') + i.ref + '. ' + i.prayer);
      u.lang = 'en'; u.rate = 0.92; u.onend = u.onerror = function () { talk = null; btn.textContent = 'Listen'; }; talk = u; btn.textContent = 'Stop listening'; ss.cancel(); ss.speak(u);
    }
    function wrap(ctx, text, x, y, w, lh, maxLines) {
      var words = text.split(/\s+/), line = '', n = 0;
      for (var k = 0; k < words.length; k++) { var t = line ? line + ' ' + words[k] : words[k]; if (ctx.measureText(t).width > w && line) { ctx.fillText(line, x, y); y += lh; line = words[k]; if (++n >= maxLines) return y; } else line = t; }
      if (line) { ctx.fillText(line, x, y); y += lh; } return y;
    }
    function card(art, btn) {
      var i = info(art), c = document.createElement('canvas'); c.width = 1080; c.height = 1350; var x = c.getContext('2d');
      var g = x.createLinearGradient(0, 0, 0, 1350); g.addColorStop(0, '#14214a'); g.addColorStop(1, '#070d1e'); x.fillStyle = g; x.fillRect(0, 0, 1080, 1350);
      x.strokeStyle = '#D2B570'; x.lineWidth = 2; x.strokeRect(48, 48, 984, 1254); x.textAlign = 'center';
      x.fillStyle = '#D2B570'; x.font = '28px monospace'; x.fillText('THE WORD · DAY ' + i.day, 540, 150);
      x.fillStyle = '#F8F6F2'; x.font = 'bold 72px Georgia, serif'; var y = wrap(x, i.title, 540, 290, 840, 86, 3);
      x.fillStyle = '#F8F6F2'; x.font = 'italic 44px Georgia, serif'; y = wrap(x, i.verse ? '“' + i.verse.replace(/^["“]|["”]$/g, '') + '”' : '', 540, y + 60, 820, 64, 9);
      x.fillStyle = '#D2B570'; x.font = '30px monospace'; x.fillText(i.ref + ' (KJV)', 540, y + 40);
      x.font = '26px monospace'; x.fillText('SOUL AND REASON', 540, 1230); x.fillStyle = '#A9A596'; x.font = '22px monospace'; x.fillText(location.host || 'soulandreason', 540, 1268);
      c.toBlob(function (b) {
        if (!b) return; var f = new File([b], 'the-word-day-' + i.day + '.png', { type: 'image/png' });
        if (navigator.canShare && navigator.canShare({ files: [f] })) navigator.share({ files: [f], title: i.title }).catch(function () {}); else { var u = URL.createObjectURL(b), a = document.createElement('a'); a.href = u; a.download = f.name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 2000); }
      }, 'image/png');
    }
    function reminder(art, box) {
      box.hidden = !box.hidden; if (!box.hidden) box.querySelector('input').focus();
    }
    function ics(time) {
      var hm = (time || '06:00').split(':'), h = ('0' + (+hm[0] || 0)).slice(-2), m = ('0' + (+hm[1] || 0)).slice(-2), n = new Date(), start = new Date(Math.max(Date.UTC(2027, 0, 1), Date.UTC(n.getFullYear(), n.getMonth(), n.getDate() + 1)));
      var ymd = start.getUTCFullYear() + ('0' + (start.getUTCMonth() + 1)).slice(-2) + ('0' + start.getUTCDate()).slice(-2), site = location.origin || '';
      return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Soul and Reason//The Word//EN', 'BEGIN:VEVENT', 'UID:the-word-daily@soulandreason', 'DTSTAMP:20260101T000000Z', 'DTSTART:' + ymd + 'T' + h + m + '00', 'DURATION:PT10M', 'RRULE:FREQ=DAILY;UNTIL=20291231T235959', 'SUMMARY:Read today\'s Word', 'DESCRIPTION:Your reading for today: ' + site + '/the-word.html', 'URL:' + site + '/the-word.html', 'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:The Word', 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
    }
    arts.forEach(function (art) {
      var bar = art.querySelector('.wd-actions'); if (!bar) return;
      var anchor = bar.querySelector('.rd-copied');
      function add(label, fn, attr) { var b = el('button', 'rd-btn', label); b.type = 'button'; b.setAttribute(attr, ''); b.addEventListener('click', function () { fn(b); }); bar.insertBefore(b, anchor); return b; }
      if (window.speechSynthesis && window.SpeechSynthesisUtterance) add('Listen', function (b) { listen(b, art); }, 'data-wd-listen');
      add('Picture to share', function () { card(art); }, 'data-wd-card');
      var rem = el('div', 'wd-rem'); rem.hidden = true;
      rem.innerHTML = '<label>Remind me every day at <input type="time" value="06:00"></label> <button type="button" class="rd-btn">Add to my calendar</button> <span class="wd-rem-n">Downloads a calendar file; your phone then reminds you daily until the end of 2029. Nothing is sent to us.</span>';
      rem.querySelector('button').addEventListener('click', function () { dl('the-word-daily-reminder.ics', 'text/calendar', ics(rem.querySelector('input').value)); });
      add('Daily reminder', function () { reminder(art, rem); }, 'data-wd-remind'); bar.parentNode.insertBefore(rem, bar.nextSibling);
      // install to the home screen
      if (window.srInstall) { var ib = add('Add to home screen', function () { window.srInstall.go(); }, 'data-wd-install'); ib.hidden = !window.srInstall.can(); document.addEventListener('sr-install-ready', function () { ib.hidden = !window.srInstall.can(); }); }
      // private journal + next steps
      var d = String(art.getAttribute('data-day')), j = el('section', 'wd-journal'); j.setAttribute('aria-label', 'Your private line');
      var id = 'wdj' + d; j.innerHTML = '<h3>One line for today</h3><label class="sr-only" for="' + id + '">What will you take from today\'s reading?</label><textarea id="' + id + '" maxlength="280" rows="2" placeholder="What will you take with you from today\'s reading?"></textarea><p class="wd-j-n"><span class="wd-j-s" role="status" aria-live="polite">Kept on this device only.</span> <button type="button" class="rd-btn wd-j-x">Download my lines</button></p>';
      var ta = j.querySelector('textarea'), st = j.querySelector('.wd-j-s'), tm = 0; ta.value = jget()[d] || '';
      ta.addEventListener('input', function () { clearTimeout(tm); tm = setTimeout(function () { var o = jget(); if (ta.value.trim()) o[d] = ta.value.trim(); else delete o[d]; st.textContent = jput(o) ? 'Saved on this device only.' : 'This browser would not keep it.'; }, 500); });
      j.querySelector('.wd-j-x').addEventListener('click', function () { var o = jget(), ks = Object.keys(o).sort(function (a, b) { return a - b; }); dl('my-lines-from-the-word.txt', 'text/plain', ks.length ? ks.map(function (k) { return 'Day ' + k + '\r\n' + o[k]; }).join('\r\n\r\n') : 'No lines yet.'); });
      art.appendChild(j);
      var nx = el('section', 'wd-next'); nx.setAttribute('aria-label', 'If this spoke to you'); nx.appendChild(el('h3', null, 'If this spoke to you'));
      var ul = el('ul'); [].slice.call(art.querySelectorAll('.wd-pillars a.wd-chip')).slice(0, 2).forEach(function (a) { var li = el('li'), l = el('a', null, 'Read more on ' + a.textContent.trim().toLowerCase()); l.href = a.getAttribute('href'); li.appendChild(l); ul.appendChild(li); });
      [['journey.html', 'See where you are on the three-year road'], ['edifying-room.html', 'Carrying something heavy? Talk to someone in the Edifying Room'], ['daily.html', 'More insights and carousels']].forEach(function (x) { var li = el('li'), l = el('a', null, x[1]); l.href = x[0]; li.appendChild(l); ul.appendChild(li); });
      nx.appendChild(ul); art.appendChild(nx);
    });
    window.addEventListener('pagehide', function () { if (window.speechSynthesis) window.speechSynthesis.cancel(); });
  })();
})();
