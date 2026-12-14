/* Soul and Reason: translate the page in place (French, Spanish, Portuguese, Arabic, Russian, German, Dutch, Danish, Yoruba, Swahili, Afrikaans, Greek).
   - Only the page's own public text is sent to /api/translate. Nothing a visitor types is ever sent.
   - No cookies. The chosen language and the translations are kept in this browser's localStorage only.
   - English is always the original: "English" restores it instantly, and any failure leaves the page in English. */
(function () {
  'use strict';
  var LANGS = { en: { n: 'English' }, fr: { n: 'Français' }, es: { n: 'Español' }, pt: { n: 'Português' }, ar: { n: 'العربية', rtl: 1 }, ru: { n: 'Русский' }, de: { n: 'Deutsch' }, nl: { n: 'Nederlands' }, da: { n: 'Dansk' }, yo: { n: 'Yorùbá', low: 1 }, sw: { n: 'Kiswahili', low: 1 }, af: { n: 'Afrikaans' }, el: { n: 'Ελληνικά' } };
  var CODES = ['en', 'fr', 'es', 'pt', 'ar', 'ru', 'de', 'nl', 'da', 'yo', 'sw', 'af', 'el'];
  var SKIP = 'script,style,noscript,textarea,code,pre,svg,canvas,[translate="no"],.notranslate,.brand,.footer-credit em,.hero-quote,.hero-support,.td-quote,#tdRef,.scripture,#langOffer,#langStatus,#cd-log,#chatMount,.tr-thread,.nav-search-input,[data-no-translate]';
  var ATTRS = ['placeholder', 'aria-label', 'title', 'alt'];
  var cur = 'en', epoch = 0, busy = 0, records = new WeakMap(), live = [], map = null, saveT = 0, obs = null, queued = [], qT = 0, titleOrig = null, failed = false;
  var $ = function (id) { return document.getElementById(id); };
  function get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* storage may be blocked */ } }

  function hash(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36) + s.length.toString(36); }
  function loadMap(l) { try { var o = JSON.parse(get('sr_tl_' + l) || 'null'); return o && o.v === 1 && o.m ? o.m : {}; } catch (e) { return {}; } }
  function saveNow() { if (!saveT || cur === 'en' || !map) return; clearTimeout(saveT); saveT = 0; var s = JSON.stringify({ v: 1, m: map }); if (s.length > 2200000) { map = {}; s = '{"v":1,"m":{}}'; } set('sr_tl_' + cur, s); }
  function saveMapSoon() { clearTimeout(saveT); saveT = setTimeout(saveNow, 600); }

  function skipped(el) { return !el || !!(el.closest && el.closest(SKIP)); }
  function wantText(s) { return s.length > 1 && /[A-Za-zÀ-ɏ]/.test(s) && !/^(https?:\/\/|www\.)\S+$/.test(s) && !/^\S+@\S+\.\S+$/.test(s); }
  function norm(s) { return s.replace(/\s+/g, ' ').trim(); }

  /* Gather translatable text nodes and attributes under root. */
  function gather(root, out) {
    if (!root || skipped(root.nodeType === 1 ? root : root.parentElement)) return out;
    if (root.nodeType === 3) { addText(root, out); return out; }
    if (root.nodeType !== 1) return out;
    var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, { acceptNode: function (n) {
      if (n.nodeType === 1) return n.matches(SKIP) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_SKIP;
      return NodeFilter.FILTER_ACCEPT; } });
    var n;
    addAttrs(root, out);
    while ((n = w.nextNode())) addText(n, out);
    root.querySelectorAll('[placeholder],[aria-label],[title],img[alt]').forEach(function (e) { if (!skipped(e)) addAttrs(e, out); });
    return out;
  }
  function addText(node, out) {
    if (records.has(node)) return;
    var raw = node.nodeValue || ''; var t = norm(raw); if (!wantText(t)) return;
    var rec = { k: 't', node: node, orig: raw, text: t, lead: raw.match(/^\s*/)[0], trail: raw.match(/\s*$/)[0] };
    records.set(node, rec); out.push(rec); live.push(rec);
  }
  function addAttrs(el, out) {
    if (!el.getAttribute) return;
    ATTRS.forEach(function (a) {
      var v = el.getAttribute(a); if (!v) return; var t = norm(v); if (!wantText(t)) return;
      var m = records.get(el) || {}; if (m[a]) return;
      var rec = { k: 'a', el: el, attr: a, orig: v, text: t }; m[a] = rec; records.set(el, m); out.push(rec); live.push(rec);
    });
  }
  function put(rec, tr) {
    if (rec.k === 't') { if (rec.node.isConnected !== false) rec.node.nodeValue = rec.lead + tr + rec.trail; rec.done = tr; }
    else { rec.el.setAttribute(rec.attr, tr); rec.done = tr; }
  }
  function restoreAll() {
    live.forEach(function (r) { try { if (r.k === 't') r.node.nodeValue = r.orig; else r.el.setAttribute(r.attr, r.orig); } catch (e) { /* node gone */ } });
    live = []; records = new WeakMap();
    if (titleOrig !== null) { document.title = titleOrig; titleOrig = null; }
  }

  /* Long strings are split on sentence boundaries so each request item stays small. */
  function pieces(s) {
    if (s.length <= 780) return [s];
    var out = [], cur2 = '';
    (s.match(/[^.!?؟。]+[.!?؟。]*\s*/g) || [s]).forEach(function (p) {
      if ((cur2 + p).length > 700 && cur2) { out.push(cur2.trim()); cur2 = ''; }
      while (p.length > 780) { out.push(p.slice(0, 700)); p = p.slice(700); }
      cur2 += p;
    });
    if (cur2.trim()) out.push(cur2.trim());
    return out;
  }

  function status(msg, kind) {
    var el = $('langStatus'); if (el) { el.textContent = msg || ''; el.setAttribute('data-kind', kind || ''); el.hidden = !msg; }
  }

  function translateRecords(recs, myEpoch, done) {
    var need = {}, items = [];
    recs.forEach(function (r) {
      var parts = pieces(r.text), allCached = true;
      r.parts = parts;
      parts.forEach(function (p) { var h = hash(p); if (map[h] == null && !need[h]) { need[h] = 1; items.push({ h: h, p: p }); } if (map[h] == null) allCached = false; });
      if (allCached) put(r, r.parts.map(function (p) { return map[hash(p)]; }).join(' '));
    });
    var pending = recs.filter(function (r) { return r.done == null; });
    if (!items.length) { done(true); return; }
    var y = window.innerHeight;
    var pos = {}; pending.forEach(function (r) { var el = r.k === 't' ? r.node.parentElement : r.el; var t = el && el.getBoundingClientRect ? el.getBoundingClientRect().top : 1e6; r.pos = Math.abs(t < 0 ? -t * 2 : t - y * 0.2); r.parts.forEach(function (p) { var h = hash(p); if (pos[h] == null || r.pos < pos[h]) pos[h] = r.pos; }); });
    items.sort(function (a, b) { return (pos[a.h] || 0) - (pos[b.h] || 0); });
    var batches = [], b = [], chars = 0;
    items.forEach(function (it) { if (b.length >= 40 || chars + it.p.length > 8000) { batches.push(b); b = []; chars = 0; } b.push(it); chars += it.p.length; });
    if (b.length) batches.push(b);
    var next = 0, active = 0, ok = true, stop = false;
    function applyReady() { pending.forEach(function (r) { if (r.done == null && r.parts.every(function (p) { return map[hash(p)] != null; })) put(r, r.parts.map(function (p) { return map[hash(p)]; }).join(' ')); }); }
    function pump() {
      if (myEpoch !== epoch) return;
      while (!stop && active < 3 && next < batches.length) { run(batches[next++]); }
      if (active === 0 && (stop || next >= batches.length)) { applyReady(); done(ok && !stop); }
    }
    function run(batch) {
      active++;
      fetch('/api/translate', { method: 'POST', headers: { 'content-type': 'application/json', 'x-clarity-client': '1' }, body: JSON.stringify({ lang: cur, texts: batch.map(function (x) { return x.p; }) }) })
        .then(function (r) { return r.json().catch(function () { return null; }).then(function (j) { return { s: r.status, j: j }; }); })
        .then(function (res) {
          if (myEpoch !== epoch) return;
          if (res.j && res.j.ok && res.j.translations && res.j.translations.length === batch.length) {
            batch.forEach(function (x, i) { map[x.h] = res.j.translations[i]; }); saveMapSoon(); applyReady();
          } else { ok = false; stop = true; failed = (res.j && res.j.error && res.j.error.message) || true; }
        })
        .catch(function () { ok = false; stop = true; failed = true; })
        .then(function () { active--; pump(); });
    }
    pump();
  }

  function applyDir(l) {
    var h = document.documentElement;
    h.setAttribute('lang', l); h.setAttribute('dir', LANGS[l].rtl ? 'rtl' : 'ltr'); h.setAttribute('data-lang', l);
  }

  function setLang(l, o) {
    o = o || {};
    if (CODES.indexOf(l) < 0) l = 'en';
    epoch++; var my = epoch; failed = false;
    closeMenu(); hideOffer();
    if (l === 'en') {
      cur = 'en'; stopObs(); restoreAll(); applyDir('en'); set('sr_lang', 'en'); status(''); ui(); toast(''); return;
    }
    restoreAll(); cur = l; map = loadMap(l); set('sr_lang', l); applyDir(l); ui();
    document.documentElement.classList.add('i18n-busy'); status(LANGS[l].n + '…', 'busy');
    startObs();
    var recs = gather(document.body, []);
    if (titleOrig === null) titleOrig = document.title;
    translateRecords(recs, my, function (okAll) {
      if (my !== epoch) return;
      document.documentElement.classList.remove('i18n-busy');
      if (okAll) { status(''); if (!o.quiet) toast('ok'); titleNow(my); }
      else { var msg = typeof failed === 'string' ? failed : 'Translation is not available right now, so some of the page stays in English.'; status(msg, 'err'); toast('err'); }
    });
  }
  function titleNow(my) {
    if (cur === 'en' || my !== epoch || !titleOrig) return;
    var t = norm(titleOrig), h = hash(t);
    if (map[h] != null) { document.title = map[h]; return; }
    fetch('/api/translate', { method: 'POST', headers: { 'content-type': 'application/json', 'x-clarity-client': '1' }, body: JSON.stringify({ lang: cur, texts: [t.slice(0, 780)] }) })
      .then(function (r) { return r.json(); }).then(function (j) { if (my === epoch && j && j.ok) { map[h] = j.translations[0]; saveMapSoon(); document.title = j.translations[0]; } }).catch(function () {});
  }

  /* Text that appears later (search results, scripture of the day, expanded panels) is translated too. */
  function startObs() {
    if (obs || !window.MutationObserver) return;
    obs = new MutationObserver(function (ms) {
      ms.forEach(function (m) { m.addedNodes.forEach(function (n) { if (n.nodeType === 1 || n.nodeType === 3) queued.push(n); }); });
      if (queued.length) { clearTimeout(qT); qT = setTimeout(flush, 250); }
    });
    obs.observe(document.body, { childList: true, subtree: true });
  }
  function stopObs() { if (obs) { obs.disconnect(); obs = null; } queued = []; }
  function flush() {
    if (cur === 'en') return;
    var nodes = queued; queued = []; var recs = [];
    nodes.forEach(function (n) { if (n.isConnected) gather(n, recs); });
    if (recs.length) translateRecords(recs, epoch, function () {});
  }

  /* ---------- interface ---------- */
  function ui() {
    var code = $('langCode'); if (code) code.textContent = cur.toUpperCase();
    var m = $('langCurrentM'); if (m) m.textContent = LANGS[cur].n;
    [].forEach.call(document.querySelectorAll('#langMenu [data-lang]'), function (b) { b.setAttribute('aria-checked', b.getAttribute('data-lang') === cur ? 'true' : 'false'); });
    var f = $('langFooter'); if (f) f.hidden = cur === 'en';
  }
  var lastFocus = null;
  function openMenu(from) {
    var m = $('langMenu'); if (!m) return; lastFocus = from || document.activeElement;
    m.hidden = false; [].forEach.call(document.querySelectorAll('[data-lang-toggle]'), function (b) { b.setAttribute('aria-expanded', 'true'); });
    var sel = m.querySelector('[aria-checked="true"]') || m.querySelector('[data-lang]'); if (sel) sel.focus();
  }
  function closeMenu(restore) {
    var m = $('langMenu'); if (!m || m.hidden) return; m.hidden = true;
    [].forEach.call(document.querySelectorAll('[data-lang-toggle]'), function (b) { b.setAttribute('aria-expanded', 'false'); });
    if (restore && lastFocus && lastFocus.focus) lastFocus.focus();
  }
  var toastT = 0;
  function toast(kind) {
    var t = $('langToast'); if (!t) return; clearTimeout(toastT);
    if (!kind) { t.hidden = true; return; }
    t.querySelector('.lt-msg').textContent = kind === 'ok' ? (LANGS[cur] && LANGS[cur].low ? 'Translated automatically from English by AI. This language is less reliable, so please expect mistakes.' : 'Translated automatically from English. It may contain mistakes.') : 'Some of this page could not be translated, so it stays in English.';
    t.hidden = false; toastT = setTimeout(function () { t.hidden = true; }, 7000);
  }
  var OFFER = {
    fr: ['Lire ce site en français ?', 'Oui', 'Non merci'], es: ['¿Leer este sitio en español?', 'Sí', 'No, gracias'],
    pt: ['Ler este site em português?', 'Sim', 'Não, obrigado'], ar: ['هل تريد قراءة هذا الموقع بالعربية؟', 'نعم', 'لا شكراً'],
    ru: ['Читать этот сайт на русском?', 'Да', 'Нет, спасибо'], de: ['Diese Website auf Deutsch lesen?', 'Ja', 'Nein, danke'],
    nl: ['Deze site in het Nederlands lezen?', 'Ja', 'Nee, bedankt'], da: ['Læse dette websted på dansk?', 'Ja', 'Nej tak'],
    yo: ['Ka ojú-òpó yìí ní èdè Yorùbá?', 'Bẹ́ẹ̀ ni', 'Rárá, ẹ ṣé'], sw: ['Soma tovuti hii kwa Kiswahili?', 'Ndiyo', 'Hapana, asante'],
    af: ['Hierdie webwerf in Afrikaans lees?', 'Ja', 'Nee, dankie'],
    el: ['Να διαβάσετε αυτόν τον ιστότοπο στα ελληνικά;', 'Ναι', 'Όχι, ευχαριστώ']
  };
  function hideOffer() { var o = $('langOffer'); if (o) o.hidden = true; }
  function maybeOffer() {
    if (get('sr_lang') || get('sr_lang_offer') === '0') return;
    var prefs = (navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || 'en']);
    var pick = null; for (var i = 0; i < prefs.length && !pick; i++) { var c = String(prefs[i]).slice(0, 2).toLowerCase(); if (c === 'en') return; if (OFFER[c]) pick = c; }
    var o = $('langOffer'); if (!pick || !o) return;
    o.setAttribute('lang', pick); o.setAttribute('dir', LANGS[pick].rtl ? 'rtl' : 'ltr');
    o.querySelector('.lo-q').textContent = OFFER[pick][0]; var y = o.querySelector('.lo-yes'), n = o.querySelector('.lo-no');
    y.textContent = OFFER[pick][1]; n.textContent = OFFER[pick][2];
    y.onclick = function () { setLang(pick); }; n.onclick = function () { set('sr_lang_offer', '0'); o.hidden = true; };
    o.hidden = false;
  }

  function init() {
    [].forEach.call(document.querySelectorAll('[data-lang-toggle]'), function (b) { b.addEventListener('click', function () { var m = $('langMenu'); if (m && !m.hidden) closeMenu(true); else openMenu(b); }); });
    [].forEach.call(document.querySelectorAll('#langMenu [data-lang]'), function (b) { b.addEventListener('click', function () { setLang(b.getAttribute('data-lang')); }); });
    var x = $('langClose'); if (x) x.addEventListener('click', function () { closeMenu(true); });
    var fe = $('langShowEn'); if (fe) fe.addEventListener('click', function () { setLang('en'); });
    var te = $('langToastEn'); if (te) te.addEventListener('click', function () { setLang('en'); });
    var tc = $('langToastClose'); if (tc) tc.addEventListener('click', function () { toast(''); });
    var rt = $('langRetry'); if (rt) rt.addEventListener('click', function () { setLang(cur); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeMenu(true); });
    document.addEventListener('click', function (e) { var m = $('langMenu'); if (m && !m.hidden && !e.target.closest('#langMenu,[data-lang-toggle]')) closeMenu(); });
    var q = null; try { q = new URLSearchParams(location.search).get('lang'); } catch (e) { /* old browser */ }
    var want = (q && CODES.indexOf(q) >= 0) ? q : get('sr_lang');
    ui();
    if (want && want !== 'en' && CODES.indexOf(want) >= 0) setLang(want, { quiet: true }); else maybeOffer();
  }
  window.addEventListener('pagehide', saveNow); document.addEventListener('visibilitychange', function () { if (document.hidden) saveNow(); });
  window.SRLang = { set: setLang, current: function () { return cur; } };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
