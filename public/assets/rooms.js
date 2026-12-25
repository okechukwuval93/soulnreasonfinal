/* The Edifying Room (library) and the Clarity Desk (workspace): small helpers for each, nothing shared between them.
   Library: the discipline filter, and old private-room links (#tr-..., #edifying-room) forwarded to edifying-room.html.
   Desk: "Ways to begin" questions and "New conversation", shown only while the AI thinking partner is really switched on. */
(function () {
  'use strict';
  var room = document.body.getAttribute('data-room'), page = document.body.getAttribute('data-page');

  if (page === 'edifying') {
    var forward = function () {
      var h = location.hash;
      if (!/^#(tr-[a-z-]+|edifying-room|tearing-room|talk-to-a-person)$/.test(h)) return false;
      location.replace('edifying-room.html' + (h === '#tearing-room' ? '#edifying-room' : h)); return true;
    };
    if (forward()) return;
    window.addEventListener('hashchange', forward);
    var chipsBox = document.querySelector('.er-chips'), list = document.getElementById('erList'), count = document.getElementById('erCount');
    if (!chipsBox || !list) return;
    var chips = [].slice.call(chipsBox.querySelectorAll('.er-chip')), items = [].slice.call(list.children);
    chipsBox.hidden = false;
    chips.forEach(function (c) {
      c.addEventListener('click', function () {
        var f = c.getAttribute('data-f'), n = 0;
        chips.forEach(function (x) { x.setAttribute('aria-pressed', String(x === c)); });
        items.forEach(function (it) { var on = !f || (' ' + it.getAttribute('data-s') + ' ').indexOf(' ' + f + ' ') !== -1; it.hidden = !on; if (on) n++; });
        count.textContent = n + (n === 1 ? ' piece' : ' pieces') + (f ? ' in ' + c.firstChild.textContent.trim() : ' in the library');
      });
    });
    return;
  }

  if (page === 'desk') {
    var root = document.getElementById('clarity-desk'); if (!root) return;
    var app = document.getElementById('cd-app'), aiBox = document.getElementById('cd-ai'), input = document.getElementById('cd-input');
    var reset = document.getElementById('cd-reset'), newBtn = document.getElementById('dkNew'), pending = '';
    var shown = function (el) { return el && !el.hidden && (!aiBox || !aiBox.hidden); };
    function aiState(on) { [].slice.call(document.querySelectorAll('[data-dk-ai]')).forEach(function (el) { el.hidden = !on; }); sync(); }
    function sync() {
      if (newBtn) newBtn.hidden = !shown(app);
      if (pending && shown(app) && input) { input.value = pending; pending = ''; try { input.dispatchEvent(new Event('input', { bubbles: true })); } catch (e) {} input.focus(); }
    }
    root.addEventListener('cd:ai', function (e) { aiState(!!(e && e.detail && e.detail.enabled)); });
    if (root.getAttribute('data-ai') === 'on') aiState(true);
    if (window.MutationObserver) new MutationObserver(sync).observe(root, { subtree: true, attributes: true, attributeFilter: ['hidden'] });
    [].slice.call(document.querySelectorAll('.dk-ask')).forEach(function (b) {
      b.addEventListener('click', function () {
        pending = b.getAttribute('data-ask') || '';
        try { root.dispatchEvent(new CustomEvent('cd:open-ai')); } catch (e) {}
        root.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
        if (shown(app)) sync();
        else { var ack = document.getElementById('cd-ack'); if (ack) ack.focus({ preventScroll: true }); }
      });
    });
    if (newBtn && reset) newBtn.addEventListener('click', function () { reset.click(); });
  }
})();
