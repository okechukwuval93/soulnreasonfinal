/* My Space: renders the member's data. Local to this device unless the visitor signs in, when member.js syncs it to their account. */
(function(){
  'use strict';
  var root = document.querySelector('[data-space]'); if (!root || !window.SRStore) return;
  var S = window.SRStore, cat = {}, list = [];
  try { list = JSON.parse(document.getElementById('spCatalog').textContent) || []; } catch (e) {}
  list.forEach(function(c){ cat[c.id] = c; });
  var $ = function(id){ return document.getElementById(id); };
  function el(tag, cls, text){ var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function pad(n){ return String(n).padStart(2, '0'); }
  function when(t){ try { return new Date(t).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }); } catch (e) { return ''; } }
  function href(c, s){ return 'daily.html#cs-' + c + '-' + s; }
  function say(id, msg){ var n = $(id); n.textContent = msg; clearTimeout(n._t); n._t = setTimeout(function(){ n.textContent = ''; }, 4000); }
  var editing = null;

  function renderContinue(){
    var box = $('spContinue'); box.textContent = '';
    var d = S.get(), best = null;
    Object.keys(d.viewed).forEach(function(k){ if (cat[k] && (!best || d.viewed[k].t > d.viewed[best].t)) best = k; });
    if (!best) { box.appendChild(el('p', 'sp-empty', 'Nothing yet. Open a carousel on the Daily page and it will be remembered here.')); box.lastChild.innerHTML = 'Nothing yet. Open a carousel on the <a href="daily.html#latest-carousel">Daily page</a> and your place will be remembered here.'; return; }
    var v = d.viewed[best], c = cat[best];
    box.appendChild(el('p', 'sp-sub', c.title + ' · slide ' + v.s + ' of ' + c.n));
    var a = el('a', 'btn btn-primary', 'Continue reading'); a.href = href(best, v.s); box.appendChild(a);
  }
  function renderSaved(){
    var g = $('spSaved'); g.textContent = ''; var d = S.get(), n = 0;
    d.saved.forEach(function(x){
      var c = cat[x.c]; if (!c || x.s > c.n) return; n++;
      var it = el('div', 'sp-item' + (c.portrait ? ' portrait' : ''));
      var a = el('a', 'thumb'); a.href = href(x.c, x.s); a.setAttribute('aria-label', 'Open ' + c.title + ', slide ' + x.s);
      var im = new Image(); im.src = 'assets/carousel/' + x.c + '/slide-' + pad(x.s) + '.jpg'; im.alt = c.title + ', slide ' + x.s; im.loading = 'lazy'; im.width = 1080; im.height = c.portrait ? 1350 : 1080; a.appendChild(im);
      it.appendChild(a); it.appendChild(el('div', 'cap', c.title + ' · slide ' + x.s));
      var b = el('button', 'sp-link', 'Remove'); b.type = 'button'; b.setAttribute('aria-label', 'Remove ' + c.title + ' slide ' + x.s + ' from saved');
      b.addEventListener('click', function(){ S.toggle(x.c, x.s); renderSaved(); }); it.appendChild(b); g.appendChild(it);
    });
    $('spSavedEmpty').hidden = n > 0; $('spSavedCount').textContent = n ? '(' + n + ')' : '';
  }
  function renderViewed(){
    var ul = $('spViewed'); ul.textContent = ''; var d = S.get();
    var ks = Object.keys(d.viewed).filter(function(k){ return cat[k]; }).sort(function(a, b){ return d.viewed[b].t - d.viewed[a].t; }).slice(0, 8);
    ks.forEach(function(k){
      var v = d.viewed[k], c = cat[k], li = el('li'); var a = el('a', '', c.title); a.href = href(k, v.s); li.appendChild(a);
      li.appendChild(el('span', 'sp-fine', 'slide ' + v.s + ' of ' + c.n + ' · ' + when(v.t)));
      var bar = el('div', 'sp-bar'); var i = el('i'); i.style.width = Math.min(100, Math.round(v.max / c.n * 100)) + '%'; bar.appendChild(i); bar.setAttribute('role', 'img'); bar.setAttribute('aria-label', 'Furthest slide viewed: ' + v.max + ' of ' + c.n); li.appendChild(bar); ul.appendChild(li);
    });
    $('spViewedEmpty').hidden = ks.length > 0;
  }
  function renderNotes(){
    var ul = $('spNotes'); ul.textContent = ''; var d = S.get();
    d.notes.slice().sort(function(a, b){ return (b.u || b.t) - (a.u || a.t); }).forEach(function(n){
      var li = el('li', 'sp-note'); li.appendChild(el('h3', '', n.title || 'Untitled reflection'));
      li.appendChild(el('time', '', when(n.t) + (n.u && n.u !== n.t ? ' (edited ' + when(n.u) + ')' : ''))); li.appendChild(el('p', '', n.txt));
      var acts = el('div', 'acts'), e = el('button', 'sp-link', 'Edit'), x = el('button', 'sp-link', 'Delete'); e.type = x.type = 'button';
      e.setAttribute('aria-label', 'Edit reflection ' + (n.title || '')); x.setAttribute('aria-label', 'Delete reflection ' + (n.title || ''));
      e.addEventListener('click', function(){ editing = n.id; $('spTitle').value = n.title; $('spText').value = n.txt; $('spSaveNote').textContent = 'Update reflection'; $('spCancel').hidden = false; $('spText').focus(); $('spForm').scrollIntoView({ block: 'center' }); });
      x.addEventListener('click', function(){ if (!window.confirm('Delete this reflection permanently? This cannot be undone.')) return; d.notes = d.notes.filter(function(m){ return m.id !== n.id; }); S.put(); if (editing === n.id) resetForm(); renderNotes(); say('spStatus', 'Deleted.'); });
      acts.appendChild(e); acts.appendChild(x); li.appendChild(acts); ul.appendChild(li);
    });
    $('spNotesEmpty').hidden = d.notes.length > 0;
  }
  function resetForm(){ editing = null; $('spTitle').value = ''; $('spText').value = ''; $('spSaveNote').textContent = 'Save reflection'; $('spCancel').hidden = true; }
  $('spForm').addEventListener('submit', function(e){
    e.preventDefault(); var txt = $('spText').value.trim(), title = $('spTitle').value.trim(); if (!txt) { say('spStatus', 'Write something first.'); $('spText').focus(); return; }
    var d = S.get(), now = Date.now();
    if (editing) { d.notes.forEach(function(n){ if (n.id === editing) { n.title = title; n.txt = txt; n.u = now; } }); }
    else d.notes.unshift({ id: now.toString(36) + Math.random().toString(36).slice(2, 7), title: title, txt: txt, t: now, u: now });
    var ok = S.put(); resetForm(); renderNotes(); say('spStatus', ok ? 'Saved on this device.' : 'Could not save: your browser is blocking storage.');
  });
  $('spCancel').addEventListener('click', resetForm);
  $('spExport').addEventListener('click', function(){
    var blob = new Blob([JSON.stringify(Object.assign({ exported: new Date().toISOString(), site: 'Soul and Reason My Space' }, S.get()), null, 2)], { type: 'application/json' });
    var a = el('a'); a.href = URL.createObjectURL(blob); a.download = 'soul-and-reason-my-space.json'; document.body.appendChild(a); a.click(); setTimeout(function(){ URL.revokeObjectURL(a.href); a.remove(); }, 500); say('spDataStatus', 'Exported.');
  });
  $('spErase').addEventListener('click', function(){ if (!window.confirm('Erase all saved slides, reading history and reflections from this device' + (window.SRMember && window.SRMember.status().signedIn ? ' and from your account' : '') + '? This cannot be undone.')) return; S.erase(); resetForm(); renderAll(); say('spDataStatus', window.SRMember && window.SRMember.status().signedIn ? 'Erased from this device. It will be removed from your account on the next sync.' : 'Everything erased from this device.'); });
  /* ---- The Word: place, days read in stillness, lines written ---- */
  function renderWord(){
    var box = $('spWord'); if (!box) return; box.textContent = '';
    function j(k, d){ try { var v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? d : v; } catch (e) { return d; } }
    var last = j('sr-word-last', null), sealed = j('sr-sealed', []), lines = j('sr-journal', {});
    var nS = Array.isArray(sealed) ? sealed.length : 0, nL = lines && typeof lines === 'object' ? Object.keys(lines).length : 0;
    if (last && last.n && /^[a-z]+(-\d{4})?$/.test(last.s || '')) {
      box.appendChild(el('p', 'sp-sub', 'Day ' + last.n + (last.t ? ' · ' + last.t : '')));
      var a = el('a', 'btn btn-primary', 'Continue The Word'); a.href = 'the-word-' + last.s + '.html#day-' + last.n; box.appendChild(a);
    } else {
      var p = el('p', 'sp-empty'); p.innerHTML = 'Nothing yet. Open <a href="the-word.html">The Word</a> and your place is remembered here.'; box.appendChild(p);
    }
    if (nS || nL) box.appendChild(el('p', 'sp-fine', (nS ? nS + (nS === 1 ? ' day' : ' days') + ' read in stillness' : '') + (nS && nL ? ' · ' : '') + (nL ? nL + (nL === 1 ? ' line' : ' lines') + ' written' : '')));
  }

  /* ---- Account panel (optional sign-in; member.js does the syncing) ---- */
  var M = window.SRMember, panel = $('sp-account');
  function acctSay(id, msg){ var n = $(id); if (n) n.textContent = msg; }
  function post(url, body){ return fetch(url, { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json', 'x-clarity-client': '1' }, body: JSON.stringify(body) }).then(function(r){ return r.json().catch(function(){ return null; }).then(function(j){ return { status: r.status, json: j }; }); }); }
  function renderAccount(){
    if (!M || !panel) return; var st = M.status();
    $('spOut').hidden = !!st.signedIn; $('spIn').hidden = !st.signedIn;
    if (st.signedIn) {
      $('spWho').textContent = st.email || 'your account';
      $('spSyncState').textContent = st.error ? st.error : (st.at ? 'Everything is in sync. Last synced ' + when(st.at) + '.' : 'Syncing…');
    }
  }
  if (M && panel) {
    $('spSignIn').addEventListener('submit', function(e){
      e.preventDefault(); var email = $('spEmail').value.trim(), btn = $('spSignBtn');
      if (!/^[^\s@]+@[^\s@]+\.[^\s@.]{2,}$/.test(email)) { acctSay('spSignMsg', 'Please enter a valid email address.'); $('spEmail').focus(); return; }
      btn.disabled = true; acctSay('spSignMsg', 'Sending…');
      M.requestLink(email, $('spHp').value).then(function(x){
        btn.disabled = false;
        if (x.json && x.json.ok) acctSay('spSignMsg', 'Check your email. We sent a one-time link to ' + email + '. It works once and lasts 15 minutes.');
        else acctSay('spSignMsg', (x.json && x.json.error && x.json.error.message) || 'Something went wrong. Please try again.');
      }).catch(function(){ btn.disabled = false; acctSay('spSignMsg', 'You appear to be offline. Please try again when you are connected.'); });
    });
    $('spSyncNow').addEventListener('click', function(){ acctSay('spAcctMsg', 'Syncing…'); M.sync(true).then(function(ok){ acctSay('spAcctMsg', ok ? 'In sync.' : (M.status().error || 'Could not sync just now.')); }); });
    $('spLogout').addEventListener('click', function(){ M.logout(false).then(function(){ renderAccount(); acctSay('spSignMsg', 'You are signed out. What is on this device stays here.'); }); });
    $('spLogoutAll').addEventListener('click', function(){ if (!window.confirm('Sign out on every device where you are signed in?')) return; M.logout(true).then(function(){ renderAccount(); acctSay('spSignMsg', 'Signed out everywhere.'); }); });
    $('spAcctExport').addEventListener('click', function(){
      M.exportData().then(function(x){
        if (!x.json || !x.json.ok) { acctSay('spAcctMsg', 'Could not prepare your data just now.'); return; }
        var blob = new Blob([JSON.stringify(x.json.export, null, 2)], { type: 'application/json' }), a = el('a');
        a.href = URL.createObjectURL(blob); a.download = 'soul-and-reason-account-data.json'; document.body.appendChild(a); a.click(); setTimeout(function(){ URL.revokeObjectURL(a.href); a.remove(); }, 500);
        acctSay('spAcctMsg', 'Downloaded.');
      });
    });
    $('spDelete').addEventListener('click', function(){
      if (!window.confirm('Delete your account and everything stored in it? This cannot be undone. The copy on this device is kept until you erase it.')) return;
      M.remove().then(function(x){ if (x.json && x.json.ok) { renderAccount(); acctSay('spSignMsg', 'Your account and its stored data were deleted.'); } else acctSay('spAcctMsg', 'Could not delete just now. Please try again.'); });
    });
    $('spWordMail').addEventListener('click', function(){
      var st = M.status(); acctSay('spAcctMsg', 'Adding you…');
      post('/api/subscribe', { email: st.email, lists: ['word'], consent: true, website: '' }).then(function(x){ acctSay('spAcctMsg', x.json && x.json.ok ? 'Done. The Word will be emailed to ' + st.email + ' each morning. Every email has an unsubscribe link.' : ((x.json && x.json.error && x.json.error.message) || 'Could not add you just now.')); });
    });
    document.addEventListener('sr:member-verifying', function(){ acctSay('spSignMsg', 'Signing you in…'); });
    document.addEventListener('sr:member-verified', function(){
      var v = M.status().verify; renderAccount(); renderAll();
      if (v && v.json && v.json.ok) acctSay('spAcctMsg', 'You are signed in. Your place now follows you.');
      else acctSay('spSignMsg', (v && v.json && v.json.error && v.json.error.message) || 'That link did not work. Please request a new one.');
    });
    document.addEventListener('sr:member-changed', renderAccount);
  }
  document.addEventListener('sr:member-synced', function(){ renderAll(); });
  function renderAll(){ renderContinue(); renderWord(); renderSaved(); renderViewed(); renderNotes(); }
  if (!S.usable()) $('spWarn').hidden = false;
  renderAll(); renderAccount(); root.setAttribute('data-ready', '1');
})();
