/* The 100 Scriptures (101 passages, tools/src/hundred.json).
   1. Home: the hero carousel. One scripture at a time, in order, looping from the last back to the first. Each stays up for a time
      set by its length: the longest passage gets two minutes and the rest the same reading pace, never under fifteen seconds.
      Its time counts only while the carousel can be seen: it stops while the tab is hidden or the carousel is scrolled away,
      and carries on from where it stopped. One timer only; Previous, Next and Resume start its time afresh. Pause holds it until Resume.
   2. The library page: search across references, books, words and themes; copy and share each passage.
   No network calls; copying and sharing use the browser's own clipboard and share sheet. */
(function () {
  'use strict';
  var SITE = 'https://www.soulandreason.org/';
  var PAGE = 'the-100-scriptures.html';
  var RM = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  function plain(t) { return String(t).replace(/[\u2018\u2019]/g, "'"); }
  function quoteText(ref, text) { return '\u201C' + text + '\u201D\n' + ref + ' (KJV)'; }
  function linkFor(n) { return SITE + PAGE + '#s-' + n; }
  function copyText(t) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(t).then(function () { return true; }, function () { return legacyCopy(t); });
    return Promise.resolve(legacyCopy(t));
  }
  function legacyCopy(t) {
    var a = document.createElement('textarea'); a.value = t; a.setAttribute('readonly', ''); a.style.cssText = 'position:fixed;top:-1000px;opacity:0';
    document.body.appendChild(a); a.select(); var ok = false; try { ok = document.execCommand('copy'); } catch (e) {} a.remove(); return ok;
  }
  // Share sheet where the device has one; otherwise copy the passage with its link.
  function share(ref, text, n) {
    var url = linkFor(n);
    if (navigator.share) return navigator.share({ title: ref + ' (KJV)', text: quoteText(ref, text), url: url }).then(function () { return 'shared'; }, function (e) { return e && e.name === 'AbortError' ? 'cancelled' : copyText(quoteText(ref, text) + '\n' + url).then(function (ok) { return ok ? 'copied-link' : 'failed'; }); });
    return copyText(quoteText(ref, text) + '\n' + url).then(function (ok) { return ok ? 'copied-link' : 'failed'; });
  }
  function say(el, msg) { if (!el) return; el.textContent = msg; clearTimeout(el._t); el._t = setTimeout(function () { el.textContent = ''; }, 2600); }
  var SAID = { shared: 'Shared.', 'copied-link': 'Copied, with its link.', cancelled: '', failed: 'Could not copy here. Select the text to copy it.' };

  /* ------------------------------------------------------------------ 1. the home carousel */
  var hv = document.getElementById('heroVerse');
  if (hv && hv.classList.contains('hv-100')) (function () {
    var D; try { D = JSON.parse(document.getElementById('hvData').textContent); } catch (e) { return; }
    var V = D.v, C = D.c; if (!V || V.length < 2) return;
    // Time on screen follows the passage's length: the longest gets MAX, every other one the same pace, never less than MIN.
    var MAX = 120000, MIN = 15000, OUT = RM ? 0 : 380, LONGEST = V.reduce(function (m, v) { return Math.max(m, v[2].length); }, 1);
    function dwell(k) { return Math.min(MAX, Math.max(MIN, Math.round(MAX * V[k][2].length / LONGEST))); }
    var q = document.getElementById('hvText'), stage = document.getElementById('hvStage'), ref = document.getElementById('hvRef'), cat = document.getElementById('hvCat');
    var pos = document.getElementById('hvPos'), bar = document.getElementById('hvBar'), all = document.getElementById('hvAll'), sayEl = document.getElementById('hvSay');
    var pauseBtn = document.getElementById('hvPause'), PAUSE = pauseBtn.innerHTML;
    var PLAY = '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" focusable="false"><path d="M4 2.2v11.6a.8.8 0 0 0 1.2.7l9.3-5.8a.8.8 0 0 0 0-1.4L5.2 1.5A.8.8 0 0 0 4 2.2z" fill="currentColor"/></svg>';
    var i = 0, held = false, inView = true, left = dwell(0), startedAt = 0, timer = 0, swap = 0;

    // The signature moment: the site opens on today's scripture, greeted and lit for the visitor's own time of day.
    var now = new Date(), hour = now.getHours();
    var today = Math.floor((now.getTime() - now.getTimezoneOffset() * 60000) / 86400000) % V.length;
    var when = hour >= 5 && hour < 12 ? 'morning' : hour >= 12 && hour < 17 ? 'afternoon' : hour >= 17 && hour < 21 ? 'evening' : 'night';
    var hello = when === 'night' ? 'Peace tonight' : 'Good ' + when;
    var greet = document.createElement('p'); greet.className = 'hv-greet'; greet.id = 'hvGreet'; hv.insertBefore(greet, hv.firstChild); hv.setAttribute('data-time', when);
    function lenClass(t) { var n = t.length; return n <= 170 ? 's' : n <= 360 ? 'm' : n <= 640 ? 'l' : 'xl'; }
    function paint(k) {
      var v = V[k];
      q.textContent = '\u201C' + v[2] + '\u201D'; q.setAttribute('data-len', lenClass(v[2]));
      ref.textContent = v[1]; cat.textContent = C[v[3]]; pos.textContent = ', scripture ' + v[0] + ' of ' + V.length;
      all.href = PAGE + '#s-' + v[0]; stage.scrollTop = 0;
      greet.textContent = hello + (k === today ? '. A word for today.' : '.');
      stage.classList.toggle('hv-scroll', stage.scrollHeight > stage.clientHeight + 2);
      stage.tabIndex = stage.classList.contains('hv-scroll') ? 0 : -1;
    }
    // The timer: one setTimeout at most, re-armed with whatever time is left.
    function running() { return !held && inView && !document.hidden; }
    function stop() { if (timer) { clearTimeout(timer); timer = 0; left = Math.max(0, left - (Date.now() - startedAt)); } }
    function arm() {
      stop();
      var on = running(); hv.classList.toggle('is-paused', !on); bar.style.animationPlayState = on ? 'running' : 'paused';
      if (!on) return;
      startedAt = Date.now(); timer = setTimeout(function () { timer = 0; go(i + 1); }, left);
    }
    function restartBar() { bar.style.animation = 'none'; void bar.offsetWidth; bar.style.animation = ''; bar.style.animationDuration = dwell(i) + 'ms'; }
    function go(k) {
      stop(); i = (k + V.length) % V.length; left = dwell(i);
      clearTimeout(swap);
      if (!OUT) { paint(i); restartBar(); arm(); return; }
      hv.classList.add('hv-leaving');
      swap = setTimeout(function () {
        paint(i); hv.classList.remove('hv-leaving'); hv.classList.add('hv-entering'); void q.offsetWidth; hv.classList.remove('hv-entering');
        restartBar(); arm();
      }, OUT);
    }
    // Keep the stage one steady height (the longest passages scroll inside it), so the page below never moves.
    function reserve() {
      var probe = q.cloneNode(false), max = 0, cap; probe.removeAttribute('id'); probe.style.cssText = 'position:absolute;visibility:hidden;left:0;right:0;top:0';
      stage.appendChild(probe);
      V.forEach(function (v) { probe.setAttribute('data-len', lenClass(v[2])); probe.textContent = '\u201C' + v[2] + '\u201D'; max = Math.max(max, probe.offsetHeight); });
      probe.remove();
      cap = Math.round(window.innerHeight * (window.innerWidth < 700 ? 0.40 : 0.34));
      stage.style.height = Math.min(max, Math.max(cap, 120)) + 'px';
      stage.classList.toggle('hv-scroll', stage.scrollHeight > stage.clientHeight + 2);
      stage.tabIndex = stage.classList.contains('hv-scroll') ? 0 : -1;
    }

    hv.querySelector('.hv-ctl').hidden = false; hv.querySelector('.hv-act').hidden = false;
    q.setAttribute('aria-live', 'off');
    stage.setAttribute('aria-label', 'Scripture text');
    reserve(); i = today; left = dwell(i); paint(i); restartBar(); hv.classList.add('hv-dawn');
    var rz; addEventListener('resize', function () { clearTimeout(rz); rz = setTimeout(function () { reserve(); }, 150); });

    pauseBtn.addEventListener('click', function () {
      held = !held;
      pauseBtn.setAttribute('aria-pressed', String(held));
      pauseBtn.setAttribute('aria-label', held ? 'Resume the scriptures' : 'Pause the scriptures');
      pauseBtn.innerHTML = held ? PLAY : PAUSE;
      q.setAttribute('aria-live', held ? 'polite' : 'off');
      if (!held) { left = dwell(i); restartBar(); }   // Resume gives the scripture in view its full time again
      arm();
    });
    document.getElementById('hvPrev').addEventListener('click', function () { go(i - 1); });
    document.getElementById('hvNext').addEventListener('click', function () { go(i + 1); });
    document.getElementById('hvCopy').addEventListener('click', function () {
      var v = V[i]; copyText(quoteText(v[1], v[2]) + '\n' + linkFor(v[0])).then(function (ok) { say(sayEl, ok ? 'Copied.' : SAID.failed); });
    });
    document.getElementById('hvShare').addEventListener('click', function () {
      var v = V[i]; share(v[1], v[2], v[0]).then(function (r) { say(sayEl, SAID[r] || ''); });
    });
    document.addEventListener('visibilitychange', arm);
    if ('IntersectionObserver' in window) new IntersectionObserver(function (es) { inView = es[es.length - 1].isIntersecting; arm(); }, { threshold: 0.25 }).observe(hv);
    window.addEventListener('pagehide', stop);
    window.addEventListener('pageshow', function (e) { if (e.persisted) arm(); });
    hv._carousel = { index: function () { return i; }, running: running, go: go, dwell: dwell };   // read by the browser tests
    arm();
  })();

  /* ------------------------------------------------------------------ 2. the library page */
  var inp = document.getElementById('hdFind');
  if (inp) (function () {
    var cards = [].slice.call(document.querySelectorAll('.hd-card')), secs = [].slice.call(document.querySelectorAll('.hd-sec'));
    var count = document.getElementById('hdCount'), none = document.getElementById('hdNone');
    function run() {
      var q = plain(inp.value).trim().toLowerCase().replace(/[\u2013\u2014]/g, '-'), words = q ? q.split(/\s+/) : [], shown = 0;
      cards.forEach(function (c) {
        var h = c.getAttribute('data-h') || '', ok = words.every(function (w) { return h.indexOf(w) !== -1; });
        c.hidden = !ok; if (ok) shown++;
      });
      secs.forEach(function (s) { s.hidden = !s.querySelector('.hd-card:not([hidden])'); });
      count.textContent = q ? shown + ' of ' + cards.length + ' passages' : cards.length + ' passages';
      none.hidden = shown !== 0;
    }
    inp.addEventListener('input', run);
    document.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('[data-hd-copy],[data-hd-share]'); if (!b) return;
      var c = b.closest('.hd-card'), refT = c.querySelector('h3').textContent, text = c.querySelector('.sc-text').textContent, n = c.getAttribute('data-n'), out = c.querySelector('.hd-say');
      if (b.hasAttribute('data-hd-copy')) copyText(quoteText(refT, text) + '\n' + linkFor(n)).then(function (ok) { say(out, ok ? 'Copied.' : SAID.failed); });
      else share(refT, text, n).then(function (r) { say(out, SAID[r] || ''); });
    });
    function mark() {
      [].forEach.call(document.querySelectorAll('.hd-card.sc-hit'), function (x) { x.classList.remove('sc-hit'); });
      if (/^#s-\d+$/.test(location.hash)) { var t = document.querySelector(location.hash); if (t) { if (t.hidden) { inp.value = ''; run(); } t.classList.add('sc-hit'); } }
    }
    addEventListener('hashchange', mark); mark();
  })();
})();
