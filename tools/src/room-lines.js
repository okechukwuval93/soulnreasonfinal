/* The Reading Room: a line for today, lines by theme, and a seven-day reading trail. Progress stays on this device. */
(function () {
  var d = document.getElementById('rlData'); if (!d) return;
  var L = JSON.parse(d.textContent), $ = function (s) { return document.querySelector(s); };
  var day = Math.floor((Date.now() - new Date().getTimezoneOffset() * 60000) / 86400000), at = day % L.length;
  var STORE = { 'Y.O.U.': 'you.html', 'The Mind Declutter Codex': 'codex.html', 'The Human Continuum': 'human-continuum.html' };
  function get(k, f) { try { return JSON.parse(localStorage.getItem(k)) || f; } catch (e) { return f; } }
  function set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function source(el, b) {
    el.textContent = '';
    el.appendChild(document.createTextNode(b + ' \u00b7 '));
    if (!STORE[b]) el.appendChild(document.createTextNode('Ready, not yet released \u00b7 '));
    var a = document.createElement('a');
    a.href = STORE[b] || 'mailto:soulandreason2026@gmail.com?subject=' + encodeURIComponent('I would like the book: ' + b);
    a.textContent = STORE[b] ? 'Order your copy' : 'Ask for this book';
    el.appendChild(a);
  }
  function show(i) { at = i; $('#rlQ').textContent = L[i].q; source($('#rlS'), L[i].b); $('#rlSay').textContent = ''; }
  show(at);
  $('#rlNext').addEventListener('click', function () { show((at + 1) % L.length); });
  $('#rlShare').addEventListener('click', function () {
    var text = '\u201c' + L[at].q + '\u201d\n' + L[at].b + ', Okechukwu Valentine\n' + location.origin + location.pathname;
    function said(m) { $('#rlSay').textContent = m; }
    if (navigator.share) navigator.share({ text: text }).catch(function () {});
    else if (navigator.clipboard) navigator.clipboard.writeText(text).then(function () { said('Copied.'); }, function () { said('Could not copy. Press and hold the line to copy it.'); });
    else said('Press and hold the line to copy it.');
  });
  var chips = [].slice.call(document.querySelectorAll('.rl-chip'));
  chips.forEach(function (c) {
    c.addEventListener('click', function () {
      var t = c.getAttribute('data-t');
      chips.forEach(function (x) { x.setAttribute('aria-pressed', String(x === c)); });
      [].forEach.call(document.querySelectorAll('.rl-card'), function (card) { card.hidden = card.getAttribute('data-t') !== t; });
    });
  });
  var done = get('sr_trail', []);
  var days = [].slice.call(document.querySelectorAll('.rl-day'));
  function paint() {
    days.forEach(function (el, i) {
      var was = done.indexOf(i) > -1, b = el.querySelector('button');
      el.classList.toggle('is-done', was); b.textContent = was ? 'Read' : 'Mark as read'; b.setAttribute('aria-pressed', String(was));
    });
    var n = done.length;
    $('#rlCount').textContent = n === 0 ? 'Start with the first. Your place is kept on this device.' : n >= days.length ? 'You have finished all seven.' : n + ' of ' + days.length + ' read. Come back for the next.';
  }
  days.forEach(function (el, i) {
    el.querySelector('button').addEventListener('click', function () {
      var k = done.indexOf(i); if (k > -1) done.splice(k, 1); else done.push(i); set('sr_trail', done); paint();
    });
  });
  paint();
})();
