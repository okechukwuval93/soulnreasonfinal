/* Soul and Reason — Explore: filter the reading library by word and subject. Works without JS as a plain list. */
(function () {
  'use strict';
  var q = document.getElementById('exQ'), list = document.getElementById('exList'), st = document.getElementById('exStatus');
  if (!q || !list) return;
  var rows = [].slice.call(list.querySelectorAll('.ex-row')), chips = [].slice.call(document.querySelectorAll('.ex-chip')), subj = '';
  function run() {
    var w = q.value.trim().toLowerCase().split(/\s+/).filter(Boolean), n = 0;
    rows.forEach(function (r) {
      var ok = (!subj || (' ' + r.getAttribute('data-subjects') + ' ').indexOf(' ' + subj + ' ') > -1) && w.every(function (x) { return r.getAttribute('data-text').indexOf(x) > -1; });
      r.hidden = !ok; if (ok) n++;
    });
    st.textContent = n === rows.length ? rows.length + ' pieces' : (n ? n + ' of ' + rows.length + ' pieces' : 'Nothing matches yet. Try a shorter word, or choose All.');
  }
  q.addEventListener('input', run);
  chips.forEach(function (c) { c.addEventListener('click', function () { subj = c.getAttribute('data-subject'); chips.forEach(function (o) { o.setAttribute('aria-pressed', o === c ? 'true' : 'false'); }); run(); }); });
  var m = /[?&]subject=([a-z-]+)/.exec(location.search); if (m) { var c0 = chips.filter(function (c) { return c.getAttribute('data-subject') === m[1]; })[0]; if (c0) c0.click(); } else run();
})();
