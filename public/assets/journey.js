/* The Journey map: marks where today falls on the 36-month road and fills each station from the days sealed on this device. No network, no tracking. */
(function () {
  'use strict';
  function pday(y, m, d) { return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(2026, 11, 31)) / 86400000); }
  var n = new Date(), TODAY = pday(n.getFullYear(), n.getMonth() + 1, n.getDate()), TOTAL = 1096;
  var MON = ['', 'January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var RM = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var sealed = {}, count = 0; try { var a = JSON.parse(localStorage.getItem('sr-sealed') || '[]'); if (Array.isArray(a)) a.forEach(function (x) { if (isFinite(x)) { sealed[x] = 1; count++; } }); } catch (e) {}
  var sts = [].slice.call(document.querySelectorAll('.jy-st')), nowSt = null;
  var C = 2 * Math.PI * 22;
  document.documentElement.classList.add('jy-js');
  sts.forEach(function (li) {
    var f = +li.getAttribute('data-f'), l = +li.getAttribute('data-l'), k = 0;
    for (var d = f; d <= l; d++) if (sealed[d]) k++;
    var fg = li.querySelector('.jy-fg'); fg.style.strokeDasharray = C.toFixed(1); fg.style.strokeDashoffset = (C * (1 - k / (l - f + 1))).toFixed(1);
    var sl = li.querySelector('.jy-sealed'); if (k) sl.textContent = ' · ' + k + ' sealed';
    if (TODAY < f) li.classList.add('is-ahead'); else if (TODAY > l) li.classList.add('is-past'); else { li.classList.add('is-now'); nowSt = li; var t = document.createElement('span'); t.className = 'jy-here'; t.textContent = 'You are here'; li.querySelector('.jy-txt').appendChild(t); }
  });
  [].slice.call(document.querySelectorAll('.jy-year')).forEach(function (y) {
    var f = +y.querySelector('.jy-st:first-of-type, .jy-st').getAttribute('data-f'), all = y.querySelectorAll('.jy-st'), l = +all[all.length - 1].getAttribute('data-l'), k = 0;
    for (var d = f; d <= l; d++) if (sealed[d]) k++;
    y.querySelector('.jy-ys').textContent = k ? k + ' of ' + (l - f + 1) + ' days sealed on this device.' : (l - f + 1) + ' days.';
  });
  var now = document.getElementById('jyNow'), nm = now.querySelector('.jy-nowp'), na = now.querySelector('a');
  if (TODAY < 1) { nm.innerHTML = 'The road opens on <strong>1 January 2027</strong> · ' + (1 - TODAY) + (1 - TODAY === 1 ? ' day' : ' days') + ' to go.'; na.textContent = 'Read the Day 1 preview'; na.setAttribute('href', 'the-word-january.html#day-1'); }
  else if (TODAY > TOTAL) { nm.innerHTML = 'The road is complete: <strong>' + count + '</strong> of 1,096 days sealed on this device.'; na.textContent = 'Revisit the volumes'; na.setAttribute('href', 'the-word.html?stay'); }
  else {
    var lab = nowSt ? nowSt.querySelector('.jy-name').textContent + ' ' + nowSt.getAttribute('data-y') + ': ' + nowSt.querySelector('.jy-theme').textContent : '';
    nm.innerHTML = 'You are on <strong>Day ' + TODAY + '</strong> of 1,096' + (lab ? ' · ' + lab : '') + '. ' + count + ' sealed on this device.';
    if (nowSt) na.setAttribute('href', nowSt.querySelector('a').getAttribute('href').split('#')[0] + '#day-' + TODAY);
  }
  // the gold line draws itself down each year as you scroll
  var yrs = [].slice.call(document.querySelectorAll('.jy-path'));
  function draw() {
    var h = innerHeight;
    yrs.forEach(function (p) { var r = p.getBoundingClientRect(), v = Math.max(0, Math.min(1, (h * 0.65 - r.top) / r.height)); p.style.setProperty('--draw', (RM ? 1 : v).toFixed(3)); });
  }
  draw(); if (!RM) { var t = 0; addEventListener('scroll', function () { if (!t) t = requestAnimationFrame(function () { t = 0; draw(); }); }, { passive: true }); addEventListener('resize', draw); }
})();
