/* Edifying Room page extras: "who would you like to message?" chooser, and testimony submissions. Plain DOM, text only. */
(function () {
  'use strict';
  var page = document.getElementById('tr-page'); if (!page) return;
  function el(t, c, x) { var e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; }

  /* ---- chooser (without JavaScript every contact stays visible) ---- */
  var btns = [].slice.call(document.querySelectorAll('[data-choose]'));
  if (btns.length) {
    page.classList.add('tr-js'); page.setAttribute('data-choice', '');
    btns.forEach(function (b) {
      b.hidden = false;
      b.addEventListener('click', function () {
        var v = b.getAttribute('data-choose'); page.setAttribute('data-choice', v);
        btns.forEach(function (x) { var on = x === b; x.setAttribute('aria-pressed', String(on)); x.classList.toggle('is-on', on); });
        var target = document.getElementById(v === 'direct' ? 'tr-direct' : 'tr-counsellor-pane'); if (target) { target.setAttribute('tabindex', '-1'); target.focus({ preventScroll: true }); }
        if (v === 'counsellor') { var t = document.getElementById('tr-team'); if (t) t.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }); }
      });
    });
  }

  // Arriving from a "Talk to a person" link: show the direct contacts at once. Arriving at a folded section: open it.
  function arrive() {
    var id = location.hash.slice(1), t = id && document.getElementById(id);
    if (id === 'talk-to-a-person') { var d = document.querySelector('[data-choose="direct"]'); if (d && page.getAttribute('data-choice') === '') d.click(); }
    if (t && t.tagName === 'DETAILS') t.open = true;
  }
  window.addEventListener('hashchange', arrive); arrive();

  /* ---- anyone under 18 goes through Soul and Reason, not to a counsellor privately ---- */
  // Asked once per visit and never stored or sent. Without JavaScript the written notice above the team still applies.
  var adult = false, ORG = 'mailto:soulandreason2026@gmail.com?subject=' + encodeURIComponent('Soul and Reason Edifying Room');
  page.addEventListener('click', function (e) {
    var link = e.target.closest && e.target.closest('.tr-member .tr-contact a');
    if (!link || adult || !window.HTMLDialogElement) return;
    e.preventDefault();
    var d = el('dialog', 'tr-ask'); d.setAttribute('aria-labelledby', 'trAskH');
    var h = el('h2', '', 'Are you 18 or older?'); h.id = 'trAskH'; d.appendChild(h);
    d.appendChild(el('p', '', 'Counsellors’ private numbers and emails are for adults. Your answer is not saved.'));
    var yes = el('a', 'btn btn-primary', 'Yes, I am 18 or older'); yes.href = link.href; yes.target = link.target; yes.rel = 'noopener';
    yes.addEventListener('click', function () { adult = true; setTimeout(function () { d.close(); }, 0); });
    var no = el('button', 'btn btn-ghost', 'No, I am under 18'); no.type = 'button';
    var cancel = el('button', 'btn btn-ghost', 'Cancel'); cancel.type = 'button'; cancel.addEventListener('click', function () { d.close(); });
    no.addEventListener('click', function () {
      d.textContent = ''; var t = el('h2', '', 'Please write to Soul and Reason'); t.id = 'trAskH'; d.appendChild(t);
      d.appendChild(el('p', '', 'Email the team rather than one counsellor, and tell an adult you trust. If you are in danger now, contact your local emergency services.'));
      var m = el('a', 'btn btn-primary', 'Email Soul and Reason'); m.href = ORG; d.appendChild(m); d.appendChild(cancel); cancel.textContent = 'Close'; m.focus();
    });
    d.appendChild(yes); d.appendChild(no); d.appendChild(cancel);
    d.addEventListener('close', function () { d.remove(); });
    document.body.appendChild(d); d.showModal();
  });

  /* ---- testimonies ---- */
  var mount = document.getElementById('tmMount'); if (!mount) return;
  var emailLink = mount.querySelector('a');
  function api(body) {
    return fetch('/api/testimony', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Clarity-Client': '1' }, body: JSON.stringify(body), cache: 'no-store' })
      .then(function (r) { return r.json().catch(function () { return { ok: false, error: { message: 'Something went wrong.' } }; }); });
  }
  function uuid() { var a = new Uint8Array(16); (window.crypto || {}).getRandomValues ? crypto.getRandomValues(a) : a.forEach(function (_, i) { a[i] = Math.random() * 256; }); return [].map.call(a, function (b) { return ('0' + b.toString(16)).slice(2 - 2).slice(-2); }).join('').replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5'); }
  function field(id, label, ctrl, hint) { var d = el('div', 'tm-f'); var l = el('label', '', label); l.setAttribute('for', id); d.appendChild(l); if (hint) { var h = el('span', 'tr-hint', hint); h.id = id + 'H'; ctrl.setAttribute('aria-describedby', h.id); d.appendChild(h); } ctrl.id = id; d.appendChild(ctrl); return d; }
  function inp(type, max) { var i = document.createElement('input'); i.type = type; i.maxLength = max; i.autocomplete = 'off'; return i; }

  function openForm() {
    mount.textContent = '';
    var f = el('form', 'tm-form'); f.noValidate = true; var idem = uuid();
    f.appendChild(el('h3', 'tm-h', 'Share your testimony'));
    f.appendChild(el('p', 'ch-fine', 'Only the testimony and your agreement below are needed. Everything else is optional. Please do not include other people’s names or details that could identify them. Nothing is published until a member of the team has reviewed it.'));
    var err = el('p', 'ch-err'); err.setAttribute('role', 'alert'); f.appendChild(err);
    var story = document.createElement('textarea'); story.rows = 7; story.maxLength = 1500; f.appendChild(field('tmStory', 'Your testimony', story, 'What you came with, how you were helped, and what has changed. Up to 1500 characters.'));
    var issue = inp('text', 100); f.appendChild(field('tmIssue', 'Nature of the issue handled (optional)', issue, 'A few words, for example grief, anxiety or a family conflict. Share only what you are comfortable having published.'));
    var name = inp('text', 80); f.appendChild(field('tmName', 'Your name (optional)', name));
    var country = inp('text', 60); country.autocomplete = 'country-name'; f.appendChild(field('tmCountry', 'Country (optional)', country));
    var fs = el('fieldset', 'tm-fs'); fs.appendChild(el('legend', '', 'How should your name appear?'));
    [['anonymous', 'Anonymous (no name shown)'], ['first', 'First name only'], ['full', 'The name I entered above']].forEach(function (o, i) { var l = el('label', 'ch-opt'); var r = document.createElement('input'); r.type = 'radio'; r.name = 'tmShow'; r.value = o[0]; if (i === 0) r.checked = true; l.appendChild(r); l.appendChild(document.createTextNode(' ' + o[1])); fs.appendChild(l); });
    f.appendChild(fs);
    var em = inp('email', 254); em.autocomplete = 'email'; f.appendChild(field('tmEmail', 'Your email (optional, never published)', em, 'Only so we can check with you before publishing, or remove it if you ask.'));
    var hp = el('div', 'ch-hp'); hp.setAttribute('aria-hidden', 'true'); var hi = inp('text', 50); hi.tabIndex = -1; hi.name = 'website'; hp.appendChild(hi); f.appendChild(hp);
    var cl = el('label', 'ch-opt ch-consent'); var ci = document.createElement('input'); ci.type = 'checkbox'; ci.id = 'tmConsent'; cl.appendChild(ci);
    cl.appendChild(document.createTextNode(' I agree that this may be reviewed and, if approved, published on the Soul and Reason website in the way I chose above. I understand I can ask for it to be removed by emailing the team, and that anything I write may be seen by visitors once published.'));
    f.appendChild(cl);
    var go = el('button', 'btn btn-primary', 'Send my testimony'); go.type = 'submit'; f.appendChild(go);
    var cancel = el('button', 'btn btn-ghost', 'Cancel'); cancel.type = 'button'; cancel.addEventListener('click', start); f.appendChild(document.createTextNode(' ')); f.appendChild(cancel);
    var sending = false;
    f.addEventListener('submit', function (e) {
      e.preventDefault(); if (sending) return; err.textContent = '';
      if (story.value.trim().length < 20) { err.textContent = 'Please write a little more. A few sentences is enough.'; story.focus(); return; }
      if (!ci.checked) { err.textContent = 'Please agree to the testimony being reviewed and, if approved, published.'; return; }
      sending = true; go.disabled = true; go.textContent = 'Sending…';
      api({ story: story.value, issue: issue.value, name: name.value, country: country.value, showAs: (f.querySelector('input[name=tmShow]:checked') || {}).value, email: em.value, consent: true, idem: idem, website: hi.value }).then(function (j) {
        sending = false;
        if (j.ok && j.ref) { mount.textContent = ''; var d = el('div', 'tm-done'); d.setAttribute('role', 'status'); d.appendChild(el('p', '', 'Thank you. Your testimony has been received and is waiting for review. It has NOT been published, and nothing will appear on the site without our review and the agreement you gave.')); d.appendChild(el('p', 'ch-fine', 'Your reference: ' + j.ref + '. Keep it if you later want to ask for it to be changed or removed.')); mount.appendChild(d); return; }
        go.disabled = false; go.textContent = 'Send my testimony'; err.textContent = ((j.error && j.error.message) || 'Your testimony was NOT received.') + ' Your text is still here.';
      }).catch(function () { sending = false; go.disabled = false; go.textContent = 'Send my testimony'; err.textContent = 'We could not reach the service, so your testimony was NOT received. Your text is still here. Check your connection and try again.'; });
    });
    mount.appendChild(f); story.focus();
  }
  var open = false;
  function start() {
    mount.textContent = '';
    if (open) { var b = el('button', 'btn btn-primary', 'Share your testimony'); b.type = 'button'; b.addEventListener('click', openForm); mount.appendChild(b); mount.appendChild(el('p', 'ch-fine', 'Reviewed by the team before anything is published.')); }
    else { mount.appendChild(el('p', 'ch-fine', 'Online testimonies are not open yet. You can email yours to the team instead, and it will be reviewed before anything is published.')); if (emailLink) mount.appendChild(emailLink); }
  }
  fetch('/api/testimony', { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (j) { open = !!(j && j.open); start(); }).catch(function () { open = false; });
})();
