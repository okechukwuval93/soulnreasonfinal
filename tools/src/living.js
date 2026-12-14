/* Home: the Living Word clock, the time-of-day hero, and the scripture-reactive hero quote.
   Everything runs in the browser on the visitor's own date. No network calls, no tracking. Progress (sealed days) is read from this device only. */
(function () {
  'use strict';
  var RM = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  function pday(y, m, d) { return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(2026, 11, 31)) / 86400000); }
  var n = new Date(), TODAY = pday(n.getFullYear(), n.getMonth() + 1, n.getDate()), H = n.getHours();
  var tod = H >= 5 && H < 8 ? 'dawn' : H >= 8 && H < 17 ? 'day' : H >= 17 && H < 20 ? 'dusk' : 'night';
  var hero = document.getElementById('top'), liv = document.getElementById('living');
  if (hero && hero.classList.contains('hero')) {
    hero.setAttribute('data-tod', tod);
    var g = document.createElement('div'); g.className = 'hero-tod'; g.setAttribute('aria-hidden', 'true');
    var th = document.getElementById('threshold'); if (th && th.parentNode === hero) th.after ? th.after(g) : hero.insertBefore(g, th.nextSibling); else hero.insertBefore(g, hero.firstChild);
  }
  if (liv) liv.setAttribute('data-tod', tod);

  // ---- scripture-reactive hero quote: words arrive one by one, and glow near the pointer or finger
  var q = hero && hero.querySelector('.hero-quote');
  if (q && !RM && !q.querySelector('.hq-w')) {
    var txt = q.textContent, parts = txt.split(/(\s+)/), i = 0; q.textContent = '';
    parts.forEach(function (p) {
      if (!p) return;
      if (/^\s+$/.test(p)) { q.appendChild(document.createTextNode(' ')); return; }
      var s = document.createElement('span'); s.className = 'hq-w'; s.style.setProperty('--i', i++); s.textContent = p; q.appendChild(s);
    });
    q.classList.add('hq-on');
    var words = [].slice.call(q.querySelectorAll('.hq-w')), raf = 0, px = 0, py = 0, on = false;
    var paint = function () {
      raf = 0; var hr = hero.getBoundingClientRect();
      hero.style.setProperty('--mx', (px - hr.left) + 'px'); hero.style.setProperty('--my', (py - hr.top) + 'px');
      words.forEach(function (w) {
        var r = w.getBoundingClientRect(), dx = px - (r.left + r.width / 2), dy = py - (r.top + r.height / 2), d = Math.sqrt(dx * dx + dy * dy);
        w.style.setProperty('--k', d < 150 ? (1 - d / 150).toFixed(2) : 0);
      });
    };
    var move = function (e) { px = e.clientX; py = e.clientY; if (!on) { on = true; hero.classList.add('hq-live'); } if (!raf) raf = requestAnimationFrame(paint); };
    hero.addEventListener('pointermove', move, { passive: true });
    hero.addEventListener('pointerleave', function () { on = false; hero.classList.remove('hq-live'); words.forEach(function (w) { w.style.setProperty('--k', 0); }); });
  }

  // ---- the Living Word clock
  if (!liv) return;
  var months = []; try { months = JSON.parse(liv.getAttribute('data-months') || '[]'); } catch (e) {}
  var TOTAL = 1096, YR = [[1, 365], [366, 731], [732, 1096]], MON = ['', 'January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  function fmt(x) { return String(x).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  var dayEl = document.getElementById('lvDay'), ofEl = document.getElementById('lvOf'), lineEl = document.getElementById('lvLine'), themeEl = document.getElementById('lvTheme'), go = document.getElementById('lvGo'), sealEl = document.getElementById('lvSeal');
  var mode = TODAY < 1 ? 'pre' : TODAY > TOTAL ? 'done' : 'live', cur = null;
  months.forEach(function (m) { if (TODAY >= m[4] && TODAY <= m[5]) cur = m; });
  if (mode === 'pre') {
    dayEl.textContent = fmt(1 - TODAY); ofEl.textContent = (1 - TODAY === 1 ? 'day' : 'days') + ' until The Word opens';
    lineEl.textContent = 'The Word opens on 1 January 2027 and runs for 1,096 days. Day 1 is open now as a preview.';
    go.textContent = 'Read the Day 1 preview'; go.setAttribute('href', 'the-word-january.html#day-1');
  } else if (mode === 'done') {
    dayEl.textContent = fmt(TOTAL); ofEl.textContent = 'days completed';
    lineEl.textContent = 'The three years are complete: 1 January 2027 to 31 December 2029. Every volume stays open to revisit.'; go.textContent = 'Revisit the volumes'; go.setAttribute('href', 'the-word.html?stay');
  } else {
    dayEl.textContent = 'Day ' + fmt(TODAY); ofEl.textContent = 'of ' + fmt(TOTAL);
    var yi = TODAY <= 365 ? 0 : TODAY <= 731 ? 1 : 2;
    lineEl.textContent = ['Year one', 'Year two', 'Year three'][yi] + ' · ' + (cur ? MON[cur[1]] + ' ' + cur[0] : 'today');
    if (cur) { themeEl.textContent = 'This month: ' + cur[3] + '.'; go.setAttribute('href', 'the-word-' + cur[2] + '.html#day-' + TODAY); }
    go.textContent = 'Open today’s reading';
  }
  // the three rings: year one outside, year three inside
  [].slice.call(liv.querySelectorAll('[data-ring]')).forEach(function (c) {
    var i = +c.getAttribute('data-ring') - 1, r = +c.getAttribute('r'), C = 2 * Math.PI * r, a = YR[i][0], b = YR[i][1];
    var p = mode === 'done' ? 1 : mode === 'pre' ? 0 : Math.max(0, Math.min(1, (TODAY - a + 1) / (b - a + 1)));
    c.style.strokeDasharray = C.toFixed(1); c.style.strokeDashoffset = C.toFixed(1);
    var set = function () { c.style.strokeDashoffset = (C * (1 - p)).toFixed(1); };
    if (RM || !('IntersectionObserver' in window)) { c.style.transition = 'none'; set(); }
    else { var io = new IntersectionObserver(function (es) { if (es[0].isIntersecting) { set(); io.disconnect(); } }, { threshold: 0.3 }); io.observe(liv); }
  });
  // sealed days (this device only)
  try {
    var s = JSON.parse(localStorage.getItem('sr-sealed') || '[]'); if (Array.isArray(s) && s.length) {
      var set2 = {}; s.forEach(function (x) { set2[x] = 1; }); var end = set2[TODAY] ? TODAY : TODAY - 1, run = 0; while (set2[end - run]) run++;
      var wk = 0; for (var q2 = TODAY - 6; q2 <= TODAY; q2++) if (set2[q2]) wk++;
      sealEl.textContent = 'You have sealed ' + s.length + (s.length === 1 ? ' day' : ' days') + (run > 1 ? ' · ' + run + ' in a row' : '') + ' · ' + wk + ' of the last 7.'; sealEl.hidden = false;
    }
  } catch (e) {}
  var ib = document.getElementById('lvInstall');
  if (ib && window.srInstall) { var sh = function () { ib.hidden = !window.srInstall.can(); }; sh(); document.addEventListener('sr-install-ready', sh); ib.addEventListener('click', function () { window.srInstall.go(); }); }
})();
