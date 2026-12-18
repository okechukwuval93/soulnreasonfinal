/* Account page: sign in, create an account, forgot and reset password, email links, and account settings.
   The session is an HttpOnly cookie set by the server; nothing secret is ever kept in this browser's storage.
   Text from the server is always set with textContent, never innerHTML. */
(function () {
  'use strict';
  var root = document.getElementById('acct'); if (!root) return;
  var API = '/api/member';
  var DEST = { space: 'space.html', desk: 'counsellor-desk.html', admin: 'admin.html' };
  var params = new URLSearchParams(location.search), next = DEST[params.get('next')] ? params.get('next') : '';
  var me = null;

  /* ---------- helpers ---------- */
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function call(body) {
    return fetch(API, { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json', 'x-clarity-client': '1' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json().catch(function () { return null; }).then(function (j) { return { status: r.status, json: j || { ok: false, error: { message: 'Something went wrong. Please try again.' } } }; }); })
      .catch(function () { return { status: 0, json: { ok: false, error: { code: 'offline', message: 'You appear to be offline. Please check your connection and try again.' } } }; });
  }
  function msgOf(x) { return (x.json && x.json.error && x.json.error.message) || 'Something went wrong. Please try again.'; }
  function when(t) { try { return new Date(t).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }); } catch (e) { return ''; } }
  function day(t) { try { return new Date(t).toLocaleDateString(undefined, { dateStyle: 'long' }); } catch (e) { return ''; } }
  function hint(u) { try { if (u) localStorage.setItem('sr_acct_hint', JSON.stringify({ n: u.name.split(' ')[0], d: u.dashboard })); else localStorage.removeItem('sr_acct_hint'); } catch (e) {} }
  function go(u, to) { hint(u); location.replace(to ? (DEST[to] || to) : (next ? DEST[next] : (u && u.dashboard) || 'space.html')); }
  function clearHash() { try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {} }

  function card(title, lede) {
    root.textContent = '';
    var c = el('section', 'sp-card acct-card'); c.setAttribute('aria-labelledby', 'acctH');
    var h = el('h2', null, title); h.id = 'acctH'; h.tabIndex = -1; c.appendChild(h);
    if (lede) c.appendChild(el('p', 'sp-sub', lede));
    root.appendChild(c); setTimeout(function () { h.focus({ preventScroll: true }); }, 0);
    return c;
  }
  function status(parent) { var s = el('p', 'sp-status acct-msg'); s.setAttribute('role', 'status'); s.setAttribute('aria-live', 'polite'); parent.appendChild(s); return s; }
  function field(form, o) {
    var id = 'f_' + o.name, wrap = el('div', 'acct-field');
    var l = el('label', null, o.label); l.htmlFor = id; wrap.appendChild(l);
    var row = el('div', 'acct-input');
    var i = el('input'); i.id = id; i.name = o.name; i.type = o.type || 'text'; if (o.auto) i.autocomplete = o.auto; if (o.max) i.maxLength = o.max;
    if (o.mode) i.inputMode = o.mode; if (o.value) i.value = o.value; i.spellcheck = false; if (o.cap === false) i.autocapitalize = 'none';
    row.appendChild(i);
    if (o.type === 'password') {
      var t = el('button', 'acct-show', 'Show'); t.type = 'button'; t.setAttribute('aria-controls', id); t.setAttribute('aria-pressed', 'false');
      t.addEventListener('click', function () { var show = i.type === 'password'; i.type = show ? 'text' : 'password'; t.textContent = show ? 'Hide' : 'Show'; t.setAttribute('aria-pressed', String(show)); i.focus(); });
      row.appendChild(t);
    }
    wrap.appendChild(row);
    var help = el('p', 'acct-help'); help.id = id + '_h'; if (o.help) help.textContent = o.help; wrap.appendChild(help);
    var e = el('p', 'acct-err'); e.id = id + '_e'; wrap.appendChild(e);
    i.setAttribute('aria-describedby', help.id + ' ' + e.id);
    form.appendChild(wrap);
    return { input: i, help: help, err: function (m) { e.textContent = m || ''; i.setAttribute('aria-invalid', m ? 'true' : 'false'); } };
  }
  function button(parent, text, primary, type) { var b = el('button', 'btn ' + (primary ? 'btn-primary' : 'btn-ghost'), text); b.type = type || 'button'; parent.appendChild(b); return b; }
  function linkBtn(parent, text, fn) { var b = el('button', 'acct-link', text); b.type = 'button'; b.addEventListener('click', fn); parent.appendChild(b); return b; }
  function fieldErrors(map, x) { var f = (x.json && x.json.fields) || {}; Object.keys(map).forEach(function (k) { map[k].err(f[k] || ''); }); var first = Object.keys(map).find(function (k) { return f[k]; }); if (first) map[first].input.focus(); }
  function busy(b, on, label) { b.disabled = on; if (on && label) { b._t = b.textContent; b.textContent = label; } else if (!on && b._t) { b.textContent = b._t; b._t = null; } }

  // A rough strength guide for the person typing. The server makes the real decision.
  function strength(pw, ctx) {
    if (!pw) return { s: 0, t: '' };
    if (pw.length < 10) return { s: 1, t: 'Too short: use at least 10 characters.' };
    var kinds = [/[a-z]/, /[A-Z]/, /[0-9]/, /[^A-Za-z0-9]/].filter(function (r) { return r.test(pw); }).length;
    var words = pw.trim().split(/\s+/).length, uniq = new Set(pw).size;
    var low = pw.toLowerCase();
    if (uniq < 5 || /^(password|qwerty|123456|iloveyou|welcome|letmein)/.test(low)) return { s: 1, t: 'Too easy to guess.' };
    var local = String(ctx.email || '').split('@')[0].toLowerCase(), un = String(ctx.username || '').replace(/^@/, '').toLowerCase();
    if ((un.length >= 4 && low.indexOf(un) >= 0) || (local.length >= 4 && low.indexOf(local) >= 0)) return { s: 1, t: 'Leave your username and email out of your password.' };
    var score = (pw.length >= 14 ? 2 : 1) + (kinds >= 3 ? 1 : 0) + (words >= 3 ? 1 : 0) + (pw.length >= 20 ? 1 : 0);
    return score >= 4 ? { s: 4, t: 'Strong.' } : score >= 3 ? { s: 3, t: 'Good.' } : { s: 2, t: 'Fair. A longer phrase would be stronger.' };
  }
  function meter(f, ctx) {
    var bar = el('div', 'acct-meter'); bar.setAttribute('aria-hidden', 'true'); var fill = el('span'); bar.appendChild(fill);
    f.input.parentNode.parentNode.insertBefore(bar, f.help);
    f.input.addEventListener('input', function () { var r = strength(f.input.value, ctx()); fill.style.width = (r.s * 25) + '%'; bar.setAttribute('data-s', r.s); f.help.textContent = r.t || 'At least 10 characters. A short phrase is easy to remember and hard to guess.'; });
  }

  /* ---------- sign in ---------- */
  function signIn(note) {
    var c = card('Sign in', 'Welcome back. Use your username or your email address.');
    var form = el('form', 'sp-form acct-form'); form.noValidate = true; c.appendChild(form);
    var id = field(form, { name: 'id', label: 'Username or email', auto: 'username', max: 254, cap: false });
    var pw = field(form, { name: 'password', label: 'Password', type: 'password', auto: 'current-password', max: 200 });
    var row = el('div', 'sp-row'); form.appendChild(row); var b = button(row, 'Sign in', true, 'submit');
    var msg = status(form); if (note) msg.textContent = note;
    var more = el('p', 'acct-more'); c.appendChild(more);
    linkBtn(more, 'Forgot password?', function () { forgot(id.input.value); });
    more.appendChild(document.createTextNode(' · '));
    linkBtn(more, 'Email me a sign-in link instead', function () { linkSignIn(id.input.value); });
    var alt = el('p', 'acct-switch'); alt.appendChild(document.createTextNode('New to Soul and Reason? ')); linkBtn(alt, 'Create an account', function () { register(); }); c.appendChild(alt);
    form.addEventListener('submit', function (e) {
      e.preventDefault(); id.err(''); pw.err('');
      if (!id.input.value.trim()) { id.err('Enter your username or email.'); id.input.focus(); return; }
      if (!pw.input.value) { pw.err('Enter your password.'); pw.input.focus(); return; }
      busy(b, true, 'Signing in…'); msg.textContent = '';
      call({ action: 'login', id: id.input.value.trim(), password: pw.input.value }).then(function (x) {
        busy(b, false);
        if (x.json.ok) { msg.textContent = 'Signed in. Taking you on…'; go(x.json.user); return; }
        msg.textContent = msgOf(x);
        if (x.json.error && x.json.error.code === 'unverified') {
          var r = linkBtn(msg, ' Send the link again', function () { r.disabled = true; call({ action: 'resend_verify', id: id.input.value.trim() }).then(function (y) { msg.textContent = y.json.ok ? 'Sent. Check your inbox (and spam) for the confirmation link.' : msgOf(y); }); });
        } else { pw.input.value = ''; pw.input.focus(); }
      });
    });
    id.input.focus();
  }

  function linkSignIn(prefill) {
    var c = card('Email me a sign-in link', 'We will send a one-time link to the email on your account. It lasts 15 minutes.');
    var form = el('form', 'sp-form acct-form'); form.noValidate = true; c.appendChild(form);
    var em = field(form, { name: 'email', label: 'Email address', type: 'email', auto: 'email', mode: 'email', max: 254, value: /@/.test(prefill || '') ? prefill : '' });
    var row = el('div', 'sp-row'); form.appendChild(row); var b = button(row, 'Send the link', true, 'submit'); var msg = status(form);
    var back = el('p', 'acct-more'); linkBtn(back, 'Back to sign in', function () { signIn(); }); c.appendChild(back);
    form.addEventListener('submit', function (e) {
      e.preventDefault(); em.err('');
      if (!/^[^\s@]+@[^\s@]+\.[^\s@.]{2,}$/.test(em.input.value.trim())) { em.err('Please enter a valid email address.'); em.input.focus(); return; }
      busy(b, true, 'Sending…');
      call({ action: 'link', email: em.input.value.trim(), next: next }).then(function (x) { busy(b, false); msg.textContent = x.json.ok ? 'If that email belongs to an account, a link is on its way. Check your inbox (and spam).' : msgOf(x); });
    });
    em.input.focus();
  }

  /* ---------- create an account ---------- */
  function register() {
    var c = card('Create your account', 'One account for My Space, The Word and the Edifying Room. You will stay signed in on this device until you sign out.');
    var form = el('form', 'sp-form acct-form'); form.noValidate = true; c.appendChild(form);
    var f = {
      name: field(form, { name: 'name', label: 'Full name', auto: 'name', max: 80 }),
      username: field(form, { name: 'username', label: 'Username', auto: 'username', max: 30, cap: false, help: '3 to 30 letters, numbers, dots or underscores. Others never see your email.' }),
      email: field(form, { name: 'email', label: 'Email address', type: 'email', auto: 'email', mode: 'email', max: 254, help: 'We will send a link to confirm it.' }),
      whatsapp: field(form, { name: 'whatsapp', label: 'WhatsApp number (optional)', type: 'tel', auto: 'tel', mode: 'tel', max: 24, help: 'With your country code, for example +234 803 123 4567. Only the Soul and Reason team can see it.' }),
      password: field(form, { name: 'password', label: 'Password', type: 'password', auto: 'new-password', max: 200, help: 'At least 10 characters. A short phrase is easy to remember and hard to guess.' }),
      confirm: field(form, { name: 'confirm', label: 'Confirm password', type: 'password', auto: 'new-password', max: 200 }),
    };
    meter(f.password, function () { return { username: f.username.input.value, email: f.email.input.value }; });
    var hp = el('div', 'news-hp'); hp.setAttribute('aria-hidden', 'true'); var hpi = el('input'); hpi.tabIndex = -1; hpi.autocomplete = 'off'; hp.appendChild(hpi); form.appendChild(hp);
    var terms = el('div', 'acct-terms'), cb = el('input'); cb.type = 'checkbox'; cb.id = 'f_terms';
    var tl = el('label'); tl.htmlFor = 'f_terms'; tl.appendChild(document.createTextNode('I accept the '));
    var a1 = el('a', null, 'terms of use'); a1.href = 'legal.html#terms'; a1.target = '_blank'; tl.appendChild(a1); tl.appendChild(document.createTextNode(' and the '));
    var a2 = el('a', null, 'privacy notice'); a2.href = 'legal.html#privacy-policy'; a2.target = '_blank'; tl.appendChild(a2); tl.appendChild(document.createTextNode('.'));
    terms.appendChild(cb); terms.appendChild(tl); form.appendChild(terms);
    var termsErr = el('p', 'acct-err'); termsErr.id = 'f_terms_e'; cb.setAttribute('aria-describedby', termsErr.id); form.appendChild(termsErr);
    f.terms = { input: cb, err: function (m) { termsErr.textContent = m || ''; } };
    var row = el('div', 'sp-row'); form.appendChild(row); var b = button(row, 'Create account', true, 'submit'); var msg = status(form);
    var alt = el('p', 'acct-switch'); alt.appendChild(document.createTextNode('Already have an account? ')); linkBtn(alt, 'Sign in', function () { signIn(); }); c.appendChild(alt);

    // live checks
    var t = 0, last = '';
    f.username.input.addEventListener('input', function () {
      var v = f.username.input.value.trim().replace(/^@/, '').toLowerCase(); f.username.err('');
      clearTimeout(t); if (!v || v === last) return;
      t = setTimeout(function () { last = v; f.username.help.textContent = 'Checking…'; call({ action: 'check', username: v }).then(function (x) {
        if (f.username.input.value.trim().replace(/^@/, '').toLowerCase() !== v) return;
        if (!x.json.ok) { f.username.help.textContent = ''; return; }
        f.username.help.textContent = x.json.available ? '@' + x.json.username + ' is available.' : ''; f.username.err(x.json.available ? '' : x.json.message);
      }); }, 450);
    });
    f.email.input.addEventListener('blur', function () { var v = f.email.input.value.trim(); f.email.err(v && !/^[^\s@]+@[^\s@]+\.[^\s@.]{2,}$/.test(v) ? 'Please enter a valid email address.' : ''); });
    f.confirm.input.addEventListener('input', function () { f.confirm.err(f.confirm.input.value && f.confirm.input.value !== f.password.input.value ? 'The passwords do not match yet.' : ''); });

    form.addEventListener('submit', function (e) {
      e.preventDefault(); Object.keys(f).forEach(function (k) { f[k].err(''); }); msg.textContent = '';
      var local = {};
      if (f.name.input.value.trim().length < 2) local.name = 'Please enter your full name.';
      if (f.username.input.value.trim().length < 3) local.username = 'Usernames need at least 3 characters.';
      if (!/^[^\s@]+@[^\s@]+\.[^\s@.]{2,}$/.test(f.email.input.value.trim())) local.email = 'Please enter a valid email address.';
      if (f.password.input.value.length < 10) local.password = 'Use at least 10 characters.';
      if (f.confirm.input.value !== f.password.input.value) local.confirm = 'The passwords do not match.';
      var wa = f.whatsapp.input.value.trim(); if (wa && !/^\+?[\d\s().-]{7,24}$/.test(wa)) local.whatsapp = 'Please use digits only, with your country code, or leave it empty.';
      if (!cb.checked) local.terms = 'Please accept the terms and privacy notice.';
      if (Object.keys(local).length) { fieldErrors(f, { json: { fields: local } }); msg.textContent = 'Please check the highlighted fields.'; return; }
      busy(b, true, 'Creating your account…');
      call({ action: 'register', name: f.name.input.value.trim(), username: f.username.input.value.trim(), email: f.email.input.value.trim(), whatsapp: f.whatsapp.input.value.trim(), password: f.password.input.value, confirm: f.confirm.input.value, terms: cb.checked, website: hpi.value }).then(function (x) {
        busy(b, false);
        if (x.json.ok) { checkInbox(x.json.email); return; }
        msg.textContent = msgOf(x); fieldErrors(f, x);
      });
    });
    f.name.input.focus();
  }

  function checkInbox(email) {
    var c = card('Check your inbox', 'If ' + email + ' can be used, we have sent a link to confirm it. If you already have an account with that address, we have emailed you about that instead.');
    c.appendChild(el('p', 'sp-sub', 'The link lasts 48 hours. Open it on any device to finish. Nothing arrived after a few minutes? Check spam, or ask for another.'));
    var row = el('div', 'sp-row'); c.appendChild(row); var b = button(row, 'Send the link again'); var msg = status(c);
    b.addEventListener('click', function () { busy(b, true); call({ action: 'resend_verify', email: email }).then(function (x) { setTimeout(function () { busy(b, false); }, 20000); msg.textContent = x.json.ok ? 'Sent again.' : msgOf(x); }); });
    var back = el('p', 'acct-more'); linkBtn(back, 'Back to sign in', function () { signIn(); }); c.appendChild(back);
  }

  /* ---------- forgot and reset ---------- */
  function forgot(prefill) {
    var c = card('Forgot your password?', 'Enter your email or username. If there is an account, we will email a link to choose a new password. It lasts 30 minutes.');
    var form = el('form', 'sp-form acct-form'); form.noValidate = true; c.appendChild(form);
    var id = field(form, { name: 'fid', label: 'Email or username', auto: 'username', max: 254, cap: false, value: prefill || '' });
    var row = el('div', 'sp-row'); form.appendChild(row); var b = button(row, 'Email me a reset link', true, 'submit'); var msg = status(form);
    var back = el('p', 'acct-more'); linkBtn(back, 'Back to sign in', function () { signIn(); }); c.appendChild(back);
    form.addEventListener('submit', function (e) {
      e.preventDefault(); id.err('');
      if (!id.input.value.trim()) { id.err('Enter your email or username.'); id.input.focus(); return; }
      busy(b, true, 'Sending…');
      call({ action: 'forgot', id: id.input.value.trim() }).then(function (x) { busy(b, false); msg.textContent = x.json.ok ? 'If that matches an account, a reset link is on its way. Check your inbox (and spam).' : msgOf(x); });
    });
    id.input.focus();
  }

  function reset(token) {
    card('Choose a new password', 'Checking your link…');
    call({ action: 'reset_check', token: token }).then(function (x) {
      if (!x.json.ok || !x.json.valid) { var c = card('That link has expired', 'Reset links last 30 minutes and work once. Ask for a new one.'); var row = el('div', 'sp-row'); c.appendChild(row); button(row, 'Ask for a new link', true).addEventListener('click', function () { forgot(); }); return; }
      var c2 = card('Choose a new password', 'For @' + x.json.username + '. Every device signed in to your account will be signed out.');
      var form = el('form', 'sp-form acct-form'); form.noValidate = true; c2.appendChild(form);
      var pw = field(form, { name: 'npw', label: 'New password', type: 'password', auto: 'new-password', max: 200, help: 'At least 10 characters.' });
      var cf = field(form, { name: 'ncf', label: 'Confirm new password', type: 'password', auto: 'new-password', max: 200 });
      meter(pw, function () { return { username: x.json.username }; });
      var row2 = el('div', 'sp-row'); form.appendChild(row2); var b = button(row2, 'Save new password', true, 'submit'); var msg = status(form);
      form.addEventListener('submit', function (e) {
        e.preventDefault(); pw.err(''); cf.err('');
        if (pw.input.value.length < 10) { pw.err('Use at least 10 characters.'); pw.input.focus(); return; }
        if (cf.input.value !== pw.input.value) { cf.err('The passwords do not match.'); cf.input.focus(); return; }
        busy(b, true, 'Saving…');
        call({ action: 'reset', token: token, password: pw.input.value }).then(function (y) {
          busy(b, false);
          if (y.json.ok) { msg.textContent = 'Saved. You are signed in.'; go(y.json.user); return; }
          msg.textContent = msgOf(y); fieldErrors({ password: pw }, y);
        });
      });
      pw.input.focus();
    });
  }

  /* ---------- links from emails ---------- */
  function fromEmail(kind, token) {
    clearHash();
    card(kind === 'verify' ? 'Confirming your email' : kind === 'email' ? 'Confirming your new email' : 'Signing you in', 'One moment…');
    var action = kind === 'verify' ? 'verify_email' : kind === 'email' ? 'confirm_email' : 'login_link';
    call({ action: action, token: token }).then(function (x) {
      if (kind === 'email') {
        if (x.json.ok) { var c = card('Email changed', 'Your account now uses ' + x.json.email + '.'); var r = el('div', 'sp-row'); c.appendChild(r); var a = el('a', 'btn btn-primary', 'Back to my account'); a.href = 'account.html'; r.appendChild(a); }
        else signIn(msgOf(x));
        return;
      }
      if (x.json.ok) { if (kind === 'verify') welcome(x.json.user); else go(x.json.user, x.json.next); return; }
      signIn(msgOf(x));
    });
  }
  function welcome(u) {
    hint(u);
    var c = card('Welcome, ' + u.name.split(' ')[0] + '.', 'Your email is confirmed and you are signed in. You will stay signed in on this device until you sign out.');
    var row = el('div', 'sp-row'); c.appendChild(row);
    var a = el('a', 'btn btn-primary', 'Go to ' + (u.dashboard === 'admin.html' ? 'the admin' : u.dashboard === 'counsellor-desk.html' ? 'the counsellor desk' : 'My Space')); a.href = next ? DEST[next] : u.dashboard; row.appendChild(a);
    var s = el('a', 'btn btn-ghost', 'Account settings'); s.href = 'account.html'; row.appendChild(s);
  }

  /* ---------- account settings (signed in) ---------- */
  function settings(u) {
    me = u; hint(u);
    root.textContent = '';
    var roleName = { member: 'Member', counsellor: 'Counsellor', admin: 'Administrator' }[u.role] || 'Member';
    var top = el('section', 'sp-card acct-card'); top.setAttribute('aria-labelledby', 'acctH');
    var h = el('h2', null, u.name); h.id = 'acctH'; top.appendChild(h);
    var who = el('p', 'sp-sub'); who.textContent = '@' + u.username + ' · ' + roleName + ' · member since ' + day(u.created); top.appendChild(who);
    var row = el('div', 'sp-row'); top.appendChild(row);
    var dash = el('a', 'btn btn-primary', u.dashboard === 'admin.html' ? 'Open the admin' : u.dashboard === 'counsellor-desk.html' ? 'Open the counsellor desk' : 'Open My Space'); dash.href = u.dashboard; row.appendChild(dash);
    if (u.dashboard !== 'space.html') { var sp = el('a', 'btn btn-ghost', 'My Space'); sp.href = 'space.html'; row.appendChild(sp); }
    var out = button(row, 'Sign out'); out.addEventListener('click', function () { signOut(false); });
    root.appendChild(top);

    section('Profile', function (c) {
      var form = el('form', 'sp-form acct-form'); form.noValidate = true; c.appendChild(form);
      var n = field(form, { name: 'pname', label: 'Full name', auto: 'name', max: 80, value: u.name, help: u.role === 'member' ? '' : 'This is the name visitors see on the desk.' });
      var wa = field(form, { name: 'pwhatsapp', label: 'WhatsApp number (optional)', type: 'tel', auto: 'tel', mode: 'tel', max: 24, value: u.whatsapp, help: 'With your country code. Only the Soul and Reason team can see it. Clear it to remove it.' });
      var t = null, bio = null, av = null;
      if (u.role !== 'member') {
        t = field(form, { name: 'ptitle', label: 'Professional title', max: 80, value: u.title, help: 'For example: Licensed counsellor, Pastoral care.' });
        av = field(form, { name: 'pavail', label: 'Availability', max: 200, value: u.avail, help: 'For example: Weekday evenings, West Africa Time.' });
        var bl = el('label', null, 'Short bio'); bl.htmlFor = 'f_pbio'; form.appendChild(bl);
        bio = el('textarea'); bio.id = 'f_pbio'; bio.rows = 4; bio.maxLength = 600; bio.value = u.bio || ''; form.appendChild(bio);
      }
      var r = el('div', 'sp-row'); form.appendChild(r); var b = button(r, 'Save profile', true, 'submit'); var msg = status(form);
      form.addEventListener('submit', function (e) {
        e.preventDefault(); n.err(''); wa.err(''); busy(b, true, 'Saving…');
        var body = { action: 'profile', name: n.input.value, whatsapp: wa.input.value.trim() }; if (t) { body.title = t.input.value; body.avail = av.input.value; body.bio = bio.value; }
        call(body).then(function (x) { busy(b, false); if (x.json.ok) { me = x.json.user; hint(me); h.textContent = me.name; if (me.whatsapp) wa.input.value = me.whatsapp; msg.textContent = 'Saved.'; } else { msg.textContent = msgOf(x); fieldErrors({ name: n, whatsapp: wa }, x); } });
      });
    });

    section('Email address', function (c) {
      c.appendChild(el('p', 'sp-sub', 'Your account uses ' + u.email + '. To change it, we send a link to the new address; nothing changes until you open it.'));
      var form = el('form', 'sp-form acct-form'); form.noValidate = true; c.appendChild(form);
      var em = field(form, { name: 'nemail', label: 'New email address', type: 'email', auto: 'email', mode: 'email', max: 254 });
      var pw = field(form, { name: 'epw', label: 'Your password', type: 'password', auto: 'current-password', max: 200 });
      var r = el('div', 'sp-row'); form.appendChild(r); var b = button(r, 'Send confirmation link', false, 'submit'); var msg = status(form);
      form.addEventListener('submit', function (e) {
        e.preventDefault(); em.err(''); pw.err(''); busy(b, true, 'Sending…');
        call({ action: 'email', email: em.input.value.trim(), password: pw.input.value }).then(function (x) {
          busy(b, false); pw.input.value = '';
          if (x.json.ok) { msg.textContent = 'Check ' + x.json.pending + ' for a confirmation link. It lasts one hour.'; em.input.value = ''; }
          else { msg.textContent = msgOf(x); fieldErrors({ email: em, password: pw }, x); }
        });
      });
    });

    section('Password', function (c) {
      var form = el('form', 'sp-form acct-form'); form.noValidate = true; c.appendChild(form);
      var cur = field(form, { name: 'cpw', label: 'Current password', type: 'password', auto: 'current-password', max: 200 });
      var pw = field(form, { name: 'npw2', label: 'New password', type: 'password', auto: 'new-password', max: 200, help: 'At least 10 characters.' });
      meter(pw, function () { return { username: u.username, email: u.email }; });
      var r = el('div', 'sp-row'); form.appendChild(r); var b = button(r, 'Change password', false, 'submit'); var msg = status(form);
      form.addEventListener('submit', function (e) {
        e.preventDefault(); cur.err(''); pw.err(''); busy(b, true, 'Saving…');
        call({ action: 'password', current: cur.input.value, password: pw.input.value }).then(function (x) {
          busy(b, false);
          if (x.json.ok) { cur.input.value = ''; pw.input.value = ''; msg.textContent = 'Password changed.' + (x.json.signedOutOthers ? ' Your other devices were signed out.' : ''); loadDevices(); }
          else { msg.textContent = msgOf(x); fieldErrors({ current: cur, password: pw }, x); }
        });
      });
    });

    var devList, devMsg;
    section('Signed-in devices', function (c) {
      c.appendChild(el('p', 'sp-sub', 'You stay signed in on each device until you sign out there, or for 60 days without a visit.'));
      devList = el('ul', 'acct-devices'); c.appendChild(devList);
      var r = el('div', 'sp-row'); c.appendChild(r);
      var b = button(r, 'Sign out all other devices'); devMsg = status(c);
      b.addEventListener('click', function () { busy(b, true); call({ action: 'revoke', others: true }).then(function (x) { busy(b, false); devMsg.textContent = x.json.ok ? (x.json.ended ? 'Signed out ' + x.json.ended + ' other device' + (x.json.ended === 1 ? '' : 's') + '.' : 'No other devices were signed in.') : msgOf(x); loadDevices(); }); });
    });
    function loadDevices() {
      call({ action: 'sessions' }).then(function (x) {
        devList.textContent = ''; if (!x.json.ok) { devMsg.textContent = msgOf(x); return; }
        x.json.sessions.forEach(function (s) {
          var li = el('li'); var d = el('div'); d.appendChild(el('strong', null, s.dev + (s.current ? ' (this device)' : '')));
          d.appendChild(el('span', 'acct-dim', 'Signed in ' + when(s.created) + ' · last active ' + when(s.seen))); li.appendChild(d);
          if (!s.current) { var b = button(li, 'Sign out'); b.setAttribute('aria-label', 'Sign out ' + s.dev); b.addEventListener('click', function () { busy(b, true); call({ action: 'revoke', sid: s.sid }).then(function (y) { devMsg.textContent = y.json.ok ? 'Signed out ' + s.dev + '.' : msgOf(y); loadDevices(); }); }); }
          devList.appendChild(li);
        });
      });
    }
    loadDevices();

    if (u.role === 'member') section('Join the care team', function (c) {
      if (u.applied) {
        c.appendChild(el('p', 'sp-sub', 'You asked to join the care team on ' + day(u.applied) + '. The team will be in touch. Until an administrator approves it, your account works as a member account.'));
        var r = el('div', 'sp-row'); c.appendChild(r); var w = button(r, 'Withdraw my request'); var m = status(c);
        w.addEventListener('click', function () { call({ action: 'apply', withdraw: true }).then(function (x) { if (x.json.ok) settings(x.json.user); else m.textContent = msgOf(x); }); });
        return;
      }
      c.appendChild(el('p', 'sp-sub', 'Counsellors on the Soul and Reason team use their account to work at the counsellor desk. Only an administrator can approve this.'));
      var form = el('form', 'sp-form acct-form'); form.noValidate = true; c.appendChild(form);
      var l = el('label', null, 'Your training and how you serve'); l.htmlFor = 'f_apply'; form.appendChild(l);
      var t = el('textarea'); t.id = 'f_apply'; t.rows = 4; t.maxLength = 1000; form.appendChild(t);
      var r2 = el('div', 'sp-row'); form.appendChild(r2); var b = button(r2, 'Ask to join', false, 'submit'); var msg = status(form);
      form.addEventListener('submit', function (e) { e.preventDefault(); busy(b, true); call({ action: 'apply', note: t.value }).then(function (x) { busy(b, false); if (x.json.ok) settings(x.json.user); else msg.textContent = msgOf(x); }); });
    });

    section('Sign out and delete', function (c) {
      var r = el('div', 'sp-row'); c.appendChild(r);
      button(r, 'Sign out').addEventListener('click', function () { signOut(false); });
      button(r, 'Sign out everywhere').addEventListener('click', function () { if (window.confirm('Sign out on every device, including this one?')) signOut(true); });
      var del = el('details', 'acct-danger'); var sm = el('summary', null, 'Delete my account'); del.appendChild(sm); c.appendChild(del);
      del.appendChild(el('p', 'sp-sub', 'This deletes your account and everything stored in it: your synced My Space and The Word progress. It cannot be undone. What is on this device stays until you erase it in My Space.'));
      var form = el('form', 'sp-form acct-form'); form.noValidate = true; del.appendChild(form);
      var pw = field(form, { name: 'dpw', label: 'Your password', type: 'password', auto: 'current-password', max: 200 });
      var rr = el('div', 'sp-row'); form.appendChild(rr); var b = button(rr, 'Delete my account for good', false, 'submit'); b.classList.add('sp-danger'); var msg = status(form);
      form.addEventListener('submit', function (e) {
        e.preventDefault(); pw.err('');
        if (!window.confirm('Delete your account now? This cannot be undone.')) return;
        busy(b, true, 'Deleting…');
        call({ action: 'delete', confirm: true, password: pw.input.value }).then(function (x) {
          busy(b, false);
          if (x.json.ok) { hint(null); var cc = card('Your account was deleted', 'Everything stored in it has been removed.'); var a = el('a', 'btn btn-primary', 'Back to the site'); a.href = 'index.html'; cc.appendChild(a); }
          else { msg.textContent = msgOf(x); fieldErrors({ password: pw }, x); }
        });
      });
    });
  }
  function section(title, fill) {
    var c = el('section', 'sp-card acct-card'); var id = 'acct-' + title.toLowerCase().replace(/[^a-z]+/g, '-');
    var h = el('h2', null, title); h.id = id + '-h'; c.setAttribute('aria-labelledby', h.id); c.id = id; c.appendChild(h); fill(c); root.appendChild(c);
  }
  function signOut(everywhere) {
    call({ action: 'logout', everywhere: everywhere }).then(function () { hint(null); try { localStorage.removeItem('sr_member_snap_v1'); } catch (e) {} signIn(everywhere ? 'You are signed out on every device.' : 'You are signed out.'); });
  }

  /* ---------- start ---------- */
  var m = /^#(verify|reset|link|email)=([A-Za-z0-9_-]{30,80})$/.exec(location.hash || '');
  if (m) { if (m[1] === 'reset') { clearHash(); reset(m[2]); } else fromEmail(m[1], m[2]); return; }
  var wantRegister = location.hash === '#register', wantForgot = location.hash === '#forgot';
  var maybeIn = /(?:^|;\s*)sr_in=1/.test(document.cookie);
  if (!maybeIn) { if (wantRegister) register(); else if (wantForgot) forgot(); else signIn(); return; }
  card('One moment', 'Checking whether you are signed in…');
  call({ action: 'me' }).then(function (x) {
    if (x.json.ok) { if (next) go(x.json.user); else settings(x.json.user); return; }    // already signed in: never show the sign-in form
    hint(null);
    if (x.status === 0) { signIn('You appear to be offline. You may still be signed in: try again when you are connected.'); return; }
    if (wantRegister) register(); else signIn();
  });
})();
