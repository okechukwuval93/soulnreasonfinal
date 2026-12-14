(function () {
  var inp = document.getElementById('scFind'); if (!inp) return;
  var cards = [].slice.call(document.querySelectorAll('.sc-card')), secs = [].slice.call(document.querySelectorAll('.sc-sec'));
  var count = document.getElementById('scCount'), none = document.getElementById('scNone');
  function run() {
    var q = inp.value.trim().toLowerCase(), words = q ? q.split(/\s+/) : [], shown = 0;
    cards.forEach(function (c) {
      var h = c.getAttribute('data-h') || '', ok = words.every(function (w) { return h.indexOf(w) !== -1; });
      c.hidden = !ok; if (ok) shown++;
    });
    secs.forEach(function (s) { s.hidden = !s.querySelector('.sc-card:not([hidden])'); });
    count.textContent = q ? shown + ' of ' + cards.length + ' passages' : cards.length + ' passages';
    none.hidden = shown !== 0;
  }
  inp.addEventListener('input', run);
  if (location.hash && /^#sc-\d+$/.test(location.hash)) { var t = document.querySelector(location.hash); if (t) t.classList.add('sc-hit'); }
})();
