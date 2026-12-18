/* Google Analytics 4, loaded only after the visitor says yes.
   - The build adds this file (with data-ga="G-...") only when GA_MEASUREMENT_ID is set in tools/build_site.py,
     and never on My Space, the admin page or the counsellor desk.
   - The choice is kept in this browser: localStorage 'sr-analytics' = 'yes' | 'no'. Nothing loads before a yes.
   - Browsers that send Global Privacy Control or Do Not Track count as "no" until the visitor opts in from the footer.
   - No ads features, no Google signals, and the page address is sent without its query string. */
(function () {
  var me = document.currentScript, id = me && me.getAttribute('data-ga');
  if (!id || !/^G-[A-Z0-9]{4,16}$/.test(id)) return;
  var KEY = 'sr-analytics', loaded = false, bar = null;

  function get() { try { return localStorage.getItem(KEY); } catch (e) { return null; } }
  function set(v) { try { localStorage.setItem(KEY, v); } catch (e) {} }
  var quiet = navigator.globalPrivacyControl === true || navigator.doNotTrack === '1' || window.doNotTrack === '1';

  function load() {
    window['ga-disable-' + id] = false;
    if (loaded) return; loaded = true;
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };
    window.gtag('js', new Date());
    window.gtag('config', id, {
      page_location: location.origin + location.pathname,
      page_title: document.title,
      allow_google_signals: false,
      allow_ad_personalization_signals: false
    });
    var s = document.createElement('script');
    s.async = true; s.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(id);
    document.head.appendChild(s);
  }

  // After a "no": stop sending and remove the Google Analytics cookies this site set.
  function stop() {
    window['ga-disable-' + id] = true;
    var h = location.hostname, doms = ['', h, '.' + h, '.' + h.replace(/^www\./, '')];
    document.cookie.split(';').forEach(function (c) {
      var n = c.split('=')[0].trim();
      if (/^_ga/.test(n)) doms.forEach(function (d) { document.cookie = n + '=; Max-Age=0; path=/' + (d ? '; domain=' + d : ''); });
    });
  }

  function close() { if (bar) { bar.remove(); bar = null; } }
  function choose(v) { set(v); close(); if (v === 'yes') load(); else stop(); }

  function ask(fromLink) {
    if (bar) { var f = bar.querySelector('button'); if (f) f.focus(); return; }
    bar = document.createElement('div');
    bar.className = 'an-bar'; bar.setAttribute('role', 'region'); bar.setAttribute('aria-label', 'Analytics choice');
    var now = get();
    bar.innerHTML =
      '<p class="an-txt"><strong>May we count your visit?</strong> We use Google Analytics to see which pages help people and how they find us. ' +
      'No ads, and nothing you type is sent. <a href="legal.html#privacy-policy" data-open="privacy-policy">Privacy</a>' +
      (now ? ' <span class="an-now">Your choice now: ' + (now === 'yes' ? 'allowed' : 'not allowed') + '.</span>' : '') + '</p>' +
      '<div class="an-acts"><button type="button" class="an-btn" data-v="no">No thanks</button>' +
      '<button type="button" class="an-btn an-yes" data-v="yes">Allow</button></div>';
    bar.addEventListener('click', function (e) { var b = e.target.closest('button[data-v]'); if (b) choose(b.getAttribute('data-v')); });
    bar.addEventListener('keydown', function (e) { if (e.key === 'Escape' && get()) close(); });
    document.body.appendChild(bar);
    if (fromLink) bar.querySelector('button').focus();
  }

  function start() {
    var links = document.querySelectorAll('[data-analytics-choice]');
    for (var i = 0; i < links.length; i++) {
      links[i].hidden = false;
      links[i].addEventListener('click', function (e) { e.preventDefault(); ask(true); });
    }
    var c = get();
    if (c === 'yes') load();
    else if (!c && !quiet) ask(false);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
