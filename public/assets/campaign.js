/* Dated announcements (lib/campaign.js decides; this only shows what the server says is showing).
   Happy New Year 2027: from 1 January 2027, 00:00 in Lagos, until the end of 2027.
   - First visit in that time: the flyer opens once, gently, in a dialog (Esc, the close button or a click outside closes it).
   - After that it stays one click away all year: a "New Year 2027 greeting" link in the footer of every page,
     and a small card on the home page. Nothing here exists in the page before the server says it is live.
   - Off production, ?sr-clock=2027-01-01T00:00:00%2B01:00 in the page address previews another moment (the server ignores it on the live site). */
(function () {
  'use strict';
  if (!window.fetch || !document.querySelector) return;
  var m = /[?&]sr-clock=([^&#]+)/.exec(location.search);
  var url = '/api/send-daily?campaign=status' + (m ? '&clock=' + m[1] : '');
  var dlg = null, lastFocus = null;

  fetch(url, { credentials: 'omit', headers: { accept: 'application/json' } })
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (j) { if (j && j.ok && j.live && j.campaign && /^[a-z0-9]{2,20}$/.test(j.campaign.id)) setup(j.campaign); })
    .catch(function () { /* no announcement is better than a broken one */ });

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function seenKey(c) { return 'sr_seen_' + c.id; }
  function seen(c) { try { return localStorage.getItem(seenKey(c)) === '1'; } catch (_) { return false; } }
  function markSeen(c) { try { localStorage.setItem(seenKey(c), '1'); } catch (_) { /* private mode */ } }

  function picture(c, cls, eager) {
    var img = el('img', cls);
    img.src = c.image; img.alt = c.alt; img.width = c.width; img.height = c.height;
    img.decoding = 'async'; if (!eager) img.loading = 'lazy';
    return img;
  }

  function build(c) {
    dlg = el('dialog', 'ny-dialog');
    dlg.setAttribute('aria-labelledby', 'ny-title');
    var inner = el('div', 'ny-inner');
    var h = el('h2', 'ny-sr', c.title); h.id = 'ny-title';
    var close = el('button', 'ny-close'); close.type = 'button'; close.setAttribute('aria-label', 'Close the New Year greeting');
    close.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
    close.addEventListener('click', function () { shut(c); });
    var fig = el('figure', 'ny-figure'); fig.appendChild(picture(c, 'ny-art', true));
    var foot = el('p', 'ny-foot');
    foot.appendChild(document.createTextNode('Happy New Year from all of us at Soul and Reason. '));
    var again = el('span', 'ny-again', 'You can find this greeting again in the footer, all year.'); foot.appendChild(again);
    inner.appendChild(h); inner.appendChild(close); inner.appendChild(fig); inner.appendChild(foot);
    dlg.appendChild(inner);
    dlg.addEventListener('click', function (e) { if (e.target === dlg) shut(c); });          // a click on the backdrop
    dlg.addEventListener('cancel', function (e) { e.preventDefault(); shut(c); });           // Esc
    document.body.appendChild(dlg);
  }
  function open(c) {
    if (!dlg) build(c);
    if (dlg.open) return;
    lastFocus = document.activeElement;
    if (typeof dlg.showModal === 'function') dlg.showModal(); else dlg.setAttribute('open', '');
    document.documentElement.classList.add('ny-lock');
    var b = dlg.querySelector('.ny-close'); if (b) b.focus();
    markSeen(c);
  }
  function shut(c) {
    if (!dlg) return;
    dlg.classList.add('ny-leaving');
    setTimeout(function () {
      dlg.classList.remove('ny-leaving');
      if (typeof dlg.close === 'function' && dlg.open) dlg.close(); else dlg.removeAttribute('open');
      document.documentElement.classList.remove('ny-lock');
      if (lastFocus && lastFocus.focus) lastFocus.focus();
    }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 180);
    markSeen(c);
  }

  function opener(c, cls, label) {
    var a = el('a', cls, label); a.href = '#new-year-2027';
    a.addEventListener('click', function (e) { e.preventDefault(); open(c); });
    return a;
  }

  function setup(c) {
    // 1. Footer, every page: one link, all year.
    var col = document.querySelector('.site-footer .footer-col');
    if (col) col.appendChild(opener(c, 'ny-foot-link', 'New Year 2027 greeting'));
    // 2. Home page: a quiet card under the opening, all year.
    var before = document.getElementById('today');
    if (before && before.parentNode) {
      var sec = el('section', 'belong tight ny-home'); sec.id = 'new-year-2027'; sec.setAttribute('aria-labelledby', 'ny-home-h');
      var wrap = el('div', 'wrap ny-home-wrap');
      var thumb = el('button', 'ny-thumb'); thumb.type = 'button'; thumb.setAttribute('aria-label', 'Open the New Year greeting');
      thumb.appendChild(picture(c, 'ny-thumb-img', false)); thumb.addEventListener('click', function () { open(c); });
      var txt = el('div', 'ny-home-txt');
      txt.appendChild(el('div', 'eyebrow', 'A NEW YEAR GREETING'));
      var hh = el('h2', null, 'Grace and peace, multiplied.'); hh.id = 'ny-home-h'; txt.appendChild(hh);
      txt.appendChild(el('p', null, '“Grace and peace be multiplied unto you through the knowledge of God, and of Jesus our Lord.” 2 Peter 1:2 (KJV)'));
      var b = el('button', 'btn btn-ghost', 'View the greeting'); b.type = 'button'; b.addEventListener('click', function () { open(c); }); txt.appendChild(b);
      wrap.appendChild(thumb); wrap.appendChild(txt); sec.appendChild(wrap);
      before.parentNode.insertBefore(sec, before);
    }
    // 3. Once per browser, a moment after the page settles (or straight away from a #new-year-2027 link).
    if (location.hash === '#new-year-2027') open(c);
    else if (!seen(c)) setTimeout(function () { whenClear(function () { open(c); }, 0); }, 1400);
  }
  // Never on top of the opening logo film or another open dialog: wait for them (up to 20 seconds), else skip this visit.
  function whenClear(fn, tries) {
    var intro = document.getElementById('intro');
    if ((intro && !intro.hidden) || document.querySelector('dialog[open], [role="dialog"]:not([hidden]):not(.ny-dialog)')) {
      if (tries < 40) setTimeout(function () { whenClear(fn, tries + 1); }, 500);
      return;
    }
    fn();
  }
})();
