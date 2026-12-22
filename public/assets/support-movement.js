/* Support the Movement: donations and sponsorships in cryptocurrency.
   The page never holds money or keys. It shows Soul and Reason's receiving address (from the server, the single source of truth),
   draws its QR code here in the browser, and sends the transaction reference to the server, which checks it on the blockchain.
   Nothing is shown as received until the server says the blockchain confirms it. Text only: no innerHTML except our own QR SVG. */
(function () {
  'use strict';
  var root = document.getElementById('stm'); if (!root) return;
  var API = '/api/contribute', HDR = { 'Content-Type': 'application/json', 'X-Clarity-Client': '1' }, LS = 'sr_contrib';
  var OPEN = { submitted: 1, pending: 1, processing: 1 }, GOOD = { confirmed: 1, underpaid: 1, overpaid: 1 }, BAD = { failed: 1, expired: 1 };
  var cfg = null, poll = null, current = null, sponsor = null;
  var st = { usd: '25', coin: '', mode: 'usd', asset: '' };

  function el(t, c, x) { var e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; }
  function add(p) { for (var i = 1; i < arguments.length; i++) if (arguments[i]) p.appendChild(arguments[i]); return p; }
  function post(body) {
    return fetch(API, { method: 'POST', credentials: 'same-origin', cache: 'no-store', headers: HDR, body: JSON.stringify(body) })
      .then(function (r) { return r.json().catch(function () { return { ok: false }; }).then(function (j) { j.httpStatus = r.status; return j; }); })
      .catch(function () { return { ok: false, error: { message: 'We could not reach the site. Check your connection and try again. Nothing was recorded.' } }; });
  }
  function why(j) { return (j && j.error && j.error.message) || 'Something went wrong. Please try again.'; }
  function saved() { try { return JSON.parse(localStorage.getItem(LS) || '[]').filter(function (x) { return x && /^SRC-[0-9A-F]{10}$/.test(x.ref); }); } catch (e) { return []; } }
  function remember(rec, token) {
    try { var l = saved().filter(function (x) { return x.ref !== rec.ref; }); l.unshift({ ref: rec.ref, t: token, a: rec.asset ? rec.asset.symbol + ' · ' + rec.asset.network : '', at: rec.createdAt }); localStorage.setItem(LS, JSON.stringify(l.slice(0, 12))); } catch (e) {}
  }
  function forget(ref) { try { localStorage.setItem(LS, JSON.stringify(saved().filter(function (x) { return x.ref !== ref; }))); } catch (e) {} }
  function copyBtn(text, label) {
    var b = el('button', 'stm-copy', label || 'Copy'); b.type = 'button';
    b.addEventListener('click', function () {
      var done = function () { b.textContent = 'Copied'; b.classList.add('is-done'); setTimeout(function () { b.textContent = label || 'Copy'; b.classList.remove('is-done'); }, 2200); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, fallback); else fallback();
      function fallback() { var t = el('textarea'); t.value = text; t.setAttribute('readonly', ''); t.style.position = 'fixed'; t.style.opacity = '0'; document.body.appendChild(t); t.select(); try { document.execCommand('copy'); done(); } catch (e) { b.textContent = 'Select and copy it by hand'; } t.remove(); }
    });
    return b;
  }
  function assetById(id) { return (cfg.assets || []).filter(function (a) { return a.id === id; })[0]; }
  function usable() { return (cfg.assets || []).filter(function (a) { return a.on; }); }
  function field(label, input, hint, id) {
    var w = el('div', 'stm-field'), l = el('label', 'stm-label', label); l.htmlFor = id; input.id = id; add(w, l);
    if (hint) { var h = el('p', 'stm-hint', hint); h.id = id + 'H'; input.setAttribute('aria-describedby', h.id); add(w, input, h); } else add(w, input);
    return w;
  }
  function input(type, name, attrs) { var i = el(type === 'textarea' ? 'textarea' : 'input', 'stm-input'); if (type !== 'textarea') i.type = type; i.name = name; for (var k in attrs || {}) i.setAttribute(k, attrs[k]); return i; }
  function errBox() { var e = el('p', 'stm-err'); e.setAttribute('role', 'alert'); return e; }
  function busy(b, on, text) { b.disabled = on; if (on) { b.dataset.label = b.textContent; b.textContent = text || 'Please wait…'; } else if (b.dataset.label) b.textContent = b.dataset.label; }
  function money(n) { return Number(n).toLocaleString(undefined, { maximumFractionDigits: 2 }); }
  function approx(a, usd) {
    if (!a || !usd) return '';
    if (a.stable) return money(usd) + ' ' + a.symbol;
    var p = cfg.prices && cfg.prices.usd ? cfg.prices.usd[{ btc: 'bitcoin', eth: 'ethereum', sol: 'solana' }[a.id]] : null;
    return p ? 'about ' + (usd / p).toFixed(a.show) + ' ' + a.symbol : '';
  }

  /* ---------- the page ---------- */
  function start() {
    fetch(API, { cache: 'no-store', credentials: 'same-origin' }).then(function (r) { return r.json(); }).then(function (j) {
      cfg = j; root.textContent = '';
      if (!j.ok || !(j.assets || []).length) { add(root, el('p', 'stm-note', 'Contributions are paused at the moment. Please come back later.')); return; }
      var m = /ref=(SRC-[0-9A-F]{10})&t=([A-Za-z0-9_-]{10,60})/.exec(location.hash);
      if (m) { showStatus(m[1], m[2]); return; }
      chooser();
    }).catch(function () { root.textContent = ''; add(root, el('p', 'stm-note', 'The payment details could not be loaded right now. Please refresh the page in a moment. We never show an address we cannot confirm is current.')); });
  }
  function chooser(which) {
    stopPoll(); root.textContent = '';
    if (!cfg.open) add(root, el('p', 'stm-note is-warn', 'Contributions cannot be recorded yet, because the site is still being set up. Please do not send anything yet.'));
    var tabs = el('div', 'stm-paths'); tabs.setAttribute('role', 'tablist'); tabs.setAttribute('aria-label', 'How would you like to contribute?');
    var mk = function (id, t, s) {
      var b = el('button', 'stm-path'); b.type = 'button'; b.id = 'stmTab-' + id; b.setAttribute('role', 'tab'); b.setAttribute('aria-controls', 'stmPanel');
      add(b, el('span', 'stm-path-t', t), el('span', 'stm-path-s', s)); b.addEventListener('click', function () { chooser(id); }); return b;
    };
    var d = mk('donate', 'Make a donation', 'A gift, in any amount, named or anonymous'), sp = mk('sponsor', 'Sponsor a programme', 'For individuals, businesses and institutions');
    add(tabs, d, sp); add(root, tabs);
    var panel = el('div', 'stm-panel'); panel.id = 'stmPanel'; panel.setAttribute('role', 'tabpanel'); add(root, panel);
    which = which || 'donate';
    [d, sp].forEach(function (b) { var on = b.id === 'stmTab-' + which; b.setAttribute('aria-selected', on ? 'true' : 'false'); b.classList.toggle('is-on', on); b.tabIndex = on ? 0 : -1; });
    panel.setAttribute('aria-labelledby', 'stmTab-' + which);
    tabs.addEventListener('keydown', function (e) { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); chooser(which === 'donate' ? 'sponsor' : 'donate'); document.getElementById('stmTab-' + (which === 'donate' ? 'sponsor' : 'donate')).focus(); } });
    if (which === 'donate') donateForm(panel); else sponsorForm(panel);
    recent();
  }

  /* ---------- donation ---------- */
  function donateForm(panel, sp) {
    var f = el('form', 'stm-form'); f.noValidate = true;
    if (sp) add(f, el('p', 'stm-note is-ok', 'Paying towards sponsorship ' + sp.ref + '. Thank you.'));
    // 1. amount
    var f1 = el('fieldset', 'stm-step'); add(f1, el('legend', 'stm-legend', '1. Amount'));
    var chips = el('div', 'stm-chips'); chips.setAttribute('role', 'radiogroup'); chips.setAttribute('aria-label', 'Suggested amounts in US dollars');
    var other = input('text', 'usd', { inputmode: 'decimal', autocomplete: 'off', placeholder: 'Other amount' });
    var coin = input('text', 'coin', { inputmode: 'decimal', autocomplete: 'off', placeholder: '0.00' });
    var hint = el('p', 'stm-hint stm-approx'); hint.setAttribute('aria-live', 'polite');
    (cfg.suggested || []).forEach(function (v) {
      var l = el('label', 'stm-chip'), r = input('radio', 'amt', { value: String(v) }); if (String(v) === st.usd && st.mode === 'usd') r.checked = true;
      r.addEventListener('change', function () { st.mode = 'usd'; st.usd = String(v); other.value = ''; sync(); });
      add(l, r, el('span', '', '$' + v)); add(chips, l);
    });
    var anyL = el('label', 'stm-chip'), anyR = input('radio', 'amt', { value: 'any' }); if (st.mode === 'any') anyR.checked = true;
    anyR.addEventListener('change', function () { st.mode = 'any'; sync(); }); add(anyL, anyR, el('span', '', 'Any amount')); add(chips, anyL);
    other.addEventListener('input', function () { st.mode = 'usd'; st.usd = other.value.trim(); f.querySelectorAll('input[name=amt]').forEach(function (r) { r.checked = false; }); sync(); });
    var ow = field('Or another amount, in US dollars', other, null, 'stmUsd'); ow.classList.add('stm-other');
    var coinToggle = input('checkbox', 'incoin'), ct = el('label', 'stm-check'); add(ct, coinToggle, el('span', '', 'I would rather enter the amount in the cryptocurrency itself'));
    var cw = field('Amount in the cryptocurrency', coin, null, 'stmCoin'); cw.hidden = true;
    coinToggle.addEventListener('change', function () { cw.hidden = !coinToggle.checked; ow.hidden = chips.hidden = coinToggle.checked; st.mode = coinToggle.checked ? 'coin' : 'usd'; sync(); if (coinToggle.checked) coin.focus(); });
    coin.addEventListener('input', function () { st.coin = coin.value.trim(); sync(); });
    add(f1, chips, ow, ct, cw, hint); add(f, f1);

    // 2. currency and network
    var f2 = el('fieldset', 'stm-step'); add(f2, el('legend', 'stm-legend', '2. Cryptocurrency and network'));
    add(f2, el('p', 'stm-hint', 'Choose the coin and the network you will send it on. The same coin on another network is a different thing, and only the networks below reach us.'));
    var groups = {};
    usable().forEach(function (a) {
      var g = groups[a.chain]; if (!g) { g = groups[a.chain] = el('div', 'stm-net'); add(g, el('p', 'stm-net-h', a.chain === 'bitcoin' ? 'Bitcoin network' : a.chain === 'ethereum' ? 'Ethereum network' : a.chain === 'bsc' ? 'BNB Smart Chain network' : 'Solana network')); var row = el('div', 'stm-assets'); g.row = row; add(g, row); add(f2, g); }
      var l = el('label', 'stm-asset'), r = input('radio', 'asset', { value: a.id, required: '' }); if (st.asset === a.id) r.checked = true;
      r.addEventListener('change', function () { st.asset = a.id; sync(); });
      var t = el('span', 'stm-asset-t'); add(t, el('strong', '', a.symbol), el('span', '', ' ' + a.name));
      add(l, r, t, el('span', 'stm-asset-s', a.kind === 'native' ? 'Native coin' : a.standard.replace(/ token$/i, '') + ' token'));
      add(g.row, l);
    });
    add(f, f2);
    var coinLabel = cw.querySelector('label');
    function sync() {
      var a = assetById(st.asset);
      coinLabel.textContent = 'Amount in ' + (a ? a.symbol : 'the cryptocurrency');
      hint.textContent = st.mode === 'any' ? 'You choose the amount in your wallet. We record what the blockchain shows.' : st.mode === 'usd' && a && Number(st.usd) > 0 ? 'You will be asked to send ' + approx(a, Number(st.usd)) + (a.stable ? '' : ' at today\u2019s rate') + '.' : '';
    }

    // 3. about you
    var f3 = el('fieldset', 'stm-step'); add(f3, el('legend', 'stm-legend', '3. About you (optional)'));
    var name = input('text', 'name', { autocomplete: 'name', maxlength: '80' }), anon = input('checkbox', 'anon'), email = input('email', 'email', { autocomplete: 'email', maxlength: '200' }), msg = input('textarea', 'message', { maxlength: '600', rows: '3' });
    var al = el('label', 'stm-check'); add(al, anon, el('span', '', 'Give anonymously'));
    anon.addEventListener('change', function () { name.disabled = anon.checked; if (anon.checked) name.value = ''; });
    add(f3, field('Your name', name, null, 'stmName'), al, field('Email', email, 'Only to send you the payment details and the confirmation. Never shown publicly.', 'stmEmail'), field('A message (optional)', msg, null, 'stmMsg'));
    add(f, f3);
    var agree = input('checkbox', 'agree'), ag = el('label', 'stm-check stm-agree'); var terms = el('a', '', 'contribution terms'); terms.href = 'legal.html#contribution-terms';
    var at = el('span'); add(at, document.createTextNode('I have read the '), terms, document.createTextNode('. I understand this is a voluntary gift, that blockchain payments cannot be reversed, and that Soul and Reason makes no claim that it is tax-deductible.'));
    add(ag, agree, at); add(f, ag);
    var err = errBox(), go = el('button', 'btn btn-primary stm-go', 'Show payment details'); go.type = 'submit';
    add(f, err, go);
    f.addEventListener('submit', function (e) {
      e.preventDefault(); err.textContent = '';
      var a = assetById(st.asset);
      if (!a) { err.textContent = 'Choose a cryptocurrency and network.'; (f.querySelector('input[name=asset]') || go).focus(); return; }
      if (st.mode === 'usd' && !(Number(st.usd) >= 1)) { err.textContent = 'Choose an amount, or pick "Any amount".'; other.focus(); return; }
      if (st.mode === 'coin' && !/^\d+(\.\d+)?$/.test(st.coin)) { err.textContent = 'Enter the amount in ' + a.symbol + ', for example 0.01.'; coin.focus(); return; }
      if (email.value.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.value.trim())) { err.textContent = 'That email address does not look right.'; email.focus(); return; }
      if (!agree.checked) { err.textContent = 'Please read and accept the contribution terms.'; agree.focus(); return; }
      busy(go, true, 'Preparing…');
      var body = { action: 'start', kind: sp ? 'sponsorship' : 'donation', asset: a.id, name: name.value, anonymous: anon.checked, email: email.value.trim(), message: msg.value };
      if (sp) { body.sponsorRef = sp.ref; body.sponsorToken = sp.token; }
      if (st.mode === 'usd') body.usd = st.usd; else if (st.mode === 'coin') body.amount = st.coin;
      post(body).then(function (j) {
        busy(go, false);
        if (!j.ok) { err.textContent = why(j); return; }
        remember(j.record, j.token); pay(j.record, j.token);
      });
    });
    sync(); add(panel, f);
    // Sent already, without starting here
    var later = el('details', 'stm-later'); add(later, el('summary', '', 'Already sent something without starting here?'));
    var lf = el('form', 'stm-form stm-mini'); lf.noValidate = true;
    var ls = el('select', 'stm-input'); ls.name = 'asset'; add(ls, new Option('Choose the coin and network', ''));
    usable().forEach(function (a) { add(ls, new Option(a.symbol + ' on ' + a.network, a.id)); });
    var ltx = input('text', 'tx', { autocomplete: 'off', spellcheck: 'false' }), lem = input('email', 'email', { autocomplete: 'email' }), lerr = errBox(), lgo = el('button', 'btn btn-ghost', 'Check my transaction'); lgo.type = 'submit';
    var lag = input('checkbox', 'agree'), lagl = el('label', 'stm-check'); add(lagl, lag, el('span', '', 'I accept the contribution terms.'));
    add(lf, field('Coin and network', ls, null, 'stmLA'), field('Transaction hash or signature', ltx, null, 'stmLT'), field('Email (optional, for the confirmation)', lem, null, 'stmLE'), lagl, lerr, lgo);
    lf.addEventListener('submit', function (e) {
      e.preventDefault(); lerr.textContent = '';
      if (!ls.value) { lerr.textContent = 'Choose the coin and network you used.'; ls.focus(); return; }
      if (!ltx.value.trim()) { lerr.textContent = 'Paste the transaction hash or signature.'; ltx.focus(); return; }
      if (!lag.checked) { lerr.textContent = 'Please accept the contribution terms.'; lag.focus(); return; }
      busy(lgo, true, 'Checking…');
      post({ action: 'submit_direct', asset: ls.value, tx: ltx.value.trim(), email: lem.value.trim(), anonymous: true }).then(function (j) {
        busy(lgo, false); if (!j.ok) { lerr.textContent = why(j); return; }
        remember(j.record, j.token); status(j.record, j.token, true);
      });
    });
    add(later, lf); add(panel, later);
  }

  /* ---------- payment details ---------- */
  function pay(rec, token) {
    stopPoll(); current = { ref: rec.ref, token: token }; root.textContent = '';
    history.replaceState(null, '', '#ref=' + rec.ref + '&t=' + token);
    var a = assetById(rec.asset.id) || { symbol: rec.asset.symbol, network: rec.asset.network, chain: '', warning: '' };
    var box = el('section', 'stm-pay'); box.setAttribute('aria-labelledby', 'stmPayH');
    var h = el('h2', 'stm-h', 'Send your contribution'); h.id = 'stmPayH'; h.tabIndex = -1; add(box, h);
    add(box, el('p', 'stm-ref', 'Reference ' + rec.ref + '. This page stays open for 72 hours.'));
    var grid = el('div', 'stm-pay-grid'), left = el('div', 'stm-pay-main'), right = el('div', 'stm-qr');
    var amt = el('div', 'stm-amount');
    if (rec.expected) {
      add(amt, el('span', 'stm-k', 'Send'), el('strong', 'stm-big', rec.expected + ' ' + a.symbol), copyBtn(rec.expected, 'Copy amount'));
      if (rec.expectedUsd && !a.stable) add(amt, el('span', 'stm-hint', 'About US$' + rec.expectedUsd + ' at the rate when you started. Wallet network fees come on top.'));
    } else add(amt, el('span', 'stm-k', 'Send'), el('strong', 'stm-big', 'any amount of ' + a.symbol));
    var net = el('div', 'stm-network'); net.setAttribute('role', 'note');
    add(net, el('span', 'stm-k', 'Network'), el('strong', '', a.network), el('p', 'stm-warn', (a.warning || '') + ' Sending on another network can lose the funds for good.'));
    if (a.kind === 'token') add(net, el('p', 'stm-hint', a.symbol + ' token ' + (a.chain === 'solana' ? 'mint' : 'contract') + ': ' + a.token + '. Your wallet already knows it; check it matches if you are unsure.'));
    var adr = el('div', 'stm-address'); add(adr, el('span', 'stm-k', 'To this Soul and Reason address'));
    var code = el('code', 'stm-addr', rec.address); code.setAttribute('translate', 'no');
    var ex = el('a', 'stm-link', 'Check this address on the public blockchain'); ex.href = a.explorer || '#'; ex.target = '_blank'; ex.rel = 'noopener';
    add(adr, code, copyBtn(rec.address, 'Copy address'), ex);
    add(left, amt, net, adr);
    var svg = el('div', 'stm-qr-img'); try { svg.innerHTML = window.SRQR.svg(rec.address, { label: 'QR code of the ' + a.network + ' address ' + rec.address }); } catch (e) { svg.textContent = 'The QR code could not be drawn. Copy the address instead.'; }
    add(right, svg, el('p', 'stm-hint', 'Scan with your wallet app. The code holds only the address; enter the amount yourself.'));
    add(grid, left, right); add(box, grid);
    var how = el('ol', 'stm-how');
    ['Open your wallet (for example Trust Wallet) and choose Send.', 'Pick ' + a.symbol + ' on ' + a.network + '.', 'Scan the QR code or paste the address. Check the first and last few characters match.', rec.expected ? 'Enter ' + rec.expected + ' ' + a.symbol + ' and send.' : 'Enter your amount and send.', 'Copy the transaction ' + (a.chain === 'solana' ? 'signature' : 'hash') + ' from your wallet\u2019s history and paste it below.']
      .forEach(function (t) { add(how, el('li', '', t)); });
    add(box, el('h3', 'stm-h3', 'How to send'), how);
    var f = el('form', 'stm-form stm-submit'); f.noValidate = true;
    var tx = input('text', 'tx', { autocomplete: 'off', spellcheck: 'false', placeholder: a.chain === 'ethereum' || a.chain === 'bsc' ? '0x…' : '' }), err = errBox(), go = el('button', 'btn btn-primary', 'Submit for verification'); go.type = 'submit';
    add(f, el('h3', 'stm-h3', '4. Submit your transaction'), field('Transaction ' + (a.chain === 'solana' ? 'signature' : 'hash'), tx, 'In Trust Wallet: open the transaction in your history, then More details, then copy the transaction ID. We check it on the blockchain; a screenshot is not proof of payment.', 'stmTx'), err, go);
    f.addEventListener('submit', function (e) {
      e.preventDefault(); err.textContent = '';
      if (!tx.value.trim()) { err.textContent = 'Paste the transaction ' + (a.chain === 'solana' ? 'signature' : 'hash') + '.'; tx.focus(); return; }
      busy(go, true, 'Checking the blockchain…');
      post({ action: 'submit', ref: rec.ref, token: token, tx: tx.value.trim() }).then(function (j) { busy(go, false); if (!j.ok) { err.textContent = why(j); return; } status(j.record, token, true); });
    });
    add(box, f);
    var back = el('button', 'stm-link stm-back', 'Start a different contribution'); back.type = 'button';
    back.addEventListener('click', function () { history.replaceState(null, '', location.pathname); chooser(); });
    add(box, back); add(root, box);
    h.focus({ preventScroll: true }); box.scrollIntoView({ block: 'start' });
  }

  /* ---------- status ---------- */
  function showStatus(ref, token) {
    root.textContent = ''; add(root, el('p', 'stm-note', 'Checking…'));
    post({ action: 'status', ref: ref, token: token }).then(function (j) {
      if (!j.ok) { root.textContent = ''; add(root, el('p', 'stm-note is-warn', why(j))); var b = el('button', 'btn btn-ghost', 'Back'); b.type = 'button'; b.addEventListener('click', function () { history.replaceState(null, '', location.pathname); chooser(); }); add(root, b); return; }
      remember(j.record, token);
      if (j.record.status === 'awaiting_payment') pay(j.record, token); else status(j.record, token, true);
    });
  }
  function status(rec, token, focus) {
    stopPoll(); current = { ref: rec.ref, token: token }; root.textContent = '';
    history.replaceState(null, '', '#ref=' + rec.ref + '&t=' + token);
    var box = el('section', 'stm-status'); box.setAttribute('aria-labelledby', 'stmStH');
    var tone = GOOD[rec.status] ? 'ok' : BAD[rec.status] ? 'bad' : rec.status === 'refunded' ? 'muted' : 'wait';
    var h = el('h2', 'stm-h', GOOD[rec.status] ? 'Thank you. It is confirmed.' : OPEN[rec.status] ? 'We are checking the blockchain' : rec.label); h.id = 'stmStH'; h.tabIndex = -1;
    var badge = el('span', 'stm-badge is-' + tone, rec.label);
    var live = el('div', 'stm-live'); live.setAttribute('aria-live', 'polite');
    add(live, badge, el('p', 'stm-detail', rec.detail || ''));
    var dl = el('dl', 'stm-facts');
    var row = function (k, v, node) { if (!v && !node) return; add(dl, el('dt', '', k)); var d = el('dd'); if (node) add(d, node); else d.textContent = v; add(dl, d); };
    row('Reference', rec.ref);
    row('Asset', rec.asset ? rec.asset.symbol + ' on ' + rec.asset.network : '');
    row('You chose', rec.expected ? rec.expected + ' ' + rec.asset.symbol : '');
    row('Received, as the blockchain shows it', rec.received ? rec.received + ' ' + rec.asset.symbol : '');
    row('Estimated value', rec.usdValue ? 'about US$' + rec.usdValue + ' when confirmed' : '');
    if (rec.tx) { var tl = el('a', 'stm-link', rec.tx); tl.href = rec.txLink; tl.target = '_blank'; tl.rel = 'noopener'; tl.translate = false; row('Transaction', '', tl); }
    if (OPEN[rec.status]) row('Needs', rec.needs + (rec.confirmations ? ' (now ' + rec.confirmations + ')' : ''));
    add(box, h, live, dl);
    if (OPEN[rec.status]) { add(box, el('p', 'stm-hint', 'This page checks again every 30 seconds. You can close it: the confirmation also comes by email if you gave one, and the check runs again each day.')); poll = setTimeout(function () { refresh(rec.ref, token); }, 30000); }
    if (GOOD[rec.status]) add(box, el('p', 'stm-note is-ok', 'Your contribution is recorded. This acknowledgement is not a tax receipt.'));
    if (BAD[rec.status]) add(box, el('p', 'stm-hint', 'Nothing was recorded as received. If you believe this is wrong, email hello@soulandreason.org with the reference.'));
    var again = el('button', 'btn btn-ghost', 'Make another contribution'); again.type = 'button'; again.addEventListener('click', function () { history.replaceState(null, '', location.pathname); chooser(); });
    add(box, again); add(root, box);
    if (focus) { h.focus({ preventScroll: true }); box.scrollIntoView({ block: 'start' }); }
  }
  function refresh(ref, token) {
    if (document.hidden) { poll = setTimeout(function () { refresh(ref, token); }, 30000); return; }
    post({ action: 'status', ref: ref, token: token }).then(function (j) { if (j.ok && current && current.ref === ref) status(j.record, token, false); else poll = setTimeout(function () { refresh(ref, token); }, 60000); });
  }
  function stopPoll() { clearTimeout(poll); poll = null; }
  function recent() {
    var l = saved(); if (!l.length) return;
    var box = el('section', 'stm-recent'); add(box, el('h2', 'stm-h3', 'Your contributions on this device'));
    var ul = el('ul', 'stm-recent-list');
    l.forEach(function (x) {
      var li = el('li'), b = el('button', 'stm-link', x.ref + (x.a ? ' · ' + x.a : '')); b.type = 'button'; b.addEventListener('click', function () { showStatus(x.ref, x.t); });
      var f = el('button', 'stm-forget', 'Forget'); f.type = 'button'; f.setAttribute('aria-label', 'Forget ' + x.ref + ' on this device'); f.addEventListener('click', function () { forget(x.ref); li.remove(); if (!ul.children.length) box.remove(); });
      add(li, b, f); add(ul, li);
    });
    add(box, ul, el('p', 'stm-hint', 'Kept only in this browser, so you can check a status later.')); add(root, box);
  }

  /* ---------- sponsorship ---------- */
  function sponsorForm(panel) {
    var f = el('form', 'stm-form'); f.noValidate = true;
    add(f, el('p', 'stm-hint', 'Tell us what you would like to support. An enquiry starts a conversation; a commitment records an amount you intend to give. Neither is counted as received until a payment is confirmed on the blockchain.'));
    var type = 'enquiry', tg = el('fieldset', 'stm-step'); add(tg, el('legend', 'stm-legend', 'What would you like to do?'));
    var tw = el('div', 'stm-chips');
    [['enquiry', 'Make an enquiry'], ['pledge', 'Record a commitment']].forEach(function (o, i) { var l = el('label', 'stm-chip'), r = input('radio', 'type', { value: o[0] }); if (!i) r.checked = true; r.addEventListener('change', function () { type = o[0]; amountF.querySelector('label').textContent = type === 'pledge' ? 'Amount you commit to, in US dollars' : 'Proposed amount, in US dollars (optional)'; }); add(l, r, el('span', '', o[1])); add(tw, l); });
    add(tg, tw); add(f, tg);
    var name = input('text', 'name', { autocomplete: 'name', maxlength: '100' }), org = input('text', 'organisation', { autocomplete: 'organization', maxlength: '140' }), email = input('email', 'email', { autocomplete: 'email', maxlength: '200' });
    var cat = el('select', 'stm-input'); cat.name = 'category'; add(cat, new Option('Choose an area', ''));
    Object.keys(cfg.categories || {}).forEach(function (k) { add(cat, new Option(cfg.categories[k], k)); });
    var amount = input('text', 'amountUsd', { inputmode: 'decimal', autocomplete: 'off' }), cur = el('select', 'stm-input'); cur.name = 'currency'; add(cur, new Option('Not sure yet', ''));
    usable().forEach(function (a) { add(cur, new Option(a.symbol + ' on ' + a.network, a.id)); });
    var msg = input('textarea', 'message', { rows: '4', maxlength: '1200' });
    var amountF = field('Proposed amount, in US dollars (optional)', amount, null, 'stmSpAmt');
    add(f, field('Your name', name, null, 'stmSpName'), field('Organisation (if any)', org, null, 'stmSpOrg'), field('Email', email, 'So we can reply. Never shown publicly.', 'stmSpEmail'),
      field('What would you like to sponsor?', cat, null, 'stmSpCat'), amountF, field('Preferred cryptocurrency', cur, null, 'stmSpCur'), field('Anything else we should know', msg, null, 'stmSpMsg'));
    var agree = input('checkbox', 'agree'), ag = el('label', 'stm-check stm-agree'), terms = el('a', '', 'contribution terms'); terms.href = 'legal.html#contribution-terms';
    var at = el('span'); add(at, document.createTextNode('I have read the '), terms, document.createTextNode('. A sponsorship is support for Soul and Reason\u2019s work, not a purchase of services or advertising.')); add(ag, agree, at); add(f, ag);
    var err = errBox(), go = el('button', 'btn btn-primary stm-go', 'Send'); go.type = 'submit'; add(f, err, go);
    f.addEventListener('submit', function (e) {
      e.preventDefault(); err.textContent = '';
      busy(go, true, 'Sending…');
      post({ action: 'sponsor', type: type, name: name.value, organisation: org.value, email: email.value.trim(), category: cat.value, amountUsd: amount.value.trim(), currency: cur.value, message: msg.value, agree: agree.checked }).then(function (j) {
        busy(go, false);
        if (!j.ok) {
          err.textContent = why(j);
          var first = j.fields && Object.keys(j.fields)[0], map = { name: name, email: email, category: cat, amountUsd: amount, agree: agree };
          if (first && map[first]) map[first].focus(); return;
        }
        sponsor = { ref: j.ref, token: j.token };
        panel.textContent = '';
        var ok = el('div', 'stm-done'), h = el('h2', 'stm-h', type === 'pledge' ? 'Thank you. Your commitment is recorded.' : 'Thank you. We received your enquiry.'); h.tabIndex = -1;
        add(ok, h, el('p', 'stm-sub', 'Your reference is ' + j.ref + '. ' + (j.mailed ? 'We have sent a copy to your email, and someone' : 'Please keep it. Someone') + ' from Soul and Reason will reply by email.'),
          el('p', 'stm-hint', type === 'pledge' ? 'A commitment is a promise, not a payment. It shows as paid only when payments are confirmed on the blockchain.' : 'There is nothing to pay now.'));
        var payB = el('button', 'btn btn-primary', 'Pay now in cryptocurrency'); payB.type = 'button';
        payB.addEventListener('click', function () { panel.textContent = ''; donateForm(panel, sponsor); });
        add(ok, payB); add(panel, ok); h.focus();
      });
    });
    add(panel, f);
  }

  start();
})();
