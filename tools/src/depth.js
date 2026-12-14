/* Soul and Reason — depth layer: pointer tilt + parallax on cards (fine pointers only), and lazy load of the WebGL stage when it is safe. */
(function () {
  'use strict';
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var fine = window.matchMedia && matchMedia('(hover: hover) and (pointer: fine)').matches;

  if (fine && !reduce) {
    var sel = '.td-card,.belong-card,.trm-stage,.book-cover,.td-frame';
    document.querySelectorAll(sel).forEach(function (el) {
      var max = el.classList.contains('td-frame') ? 2.2 : 6.5, raf = 0, rect = null, nx = 0, ny = 0;
      el.classList.add('tilt');
      function paint() { raf = 0; el.style.setProperty('--ry', (nx * max).toFixed(2) + 'deg'); el.style.setProperty('--rx', (-ny * max).toFixed(2) + 'deg'); el.style.setProperty('--mx', nx.toFixed(3)); el.style.setProperty('--my', ny.toFixed(3)); }
      el.addEventListener('pointerenter', function () { rect = el.getBoundingClientRect(); el.classList.add('tilting'); });
      el.addEventListener('pointermove', function (e) { if (!rect) rect = el.getBoundingClientRect(); nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2; ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2; if (!raf) raf = requestAnimationFrame(paint); }, { passive: true });
      el.addEventListener('pointerleave', function () { nx = 0; ny = 0; rect = null; el.classList.remove('tilting'); if (!raf) raf = requestAnimationFrame(paint); });
    });
  }

  var th = document.getElementById('threshold');
  if (th && !reduce && window.WebGLRenderingContext) {
    var cn = navigator.connection || {};
    if (!(cn.saveData || /(^|-)2g$/.test(cn.effectiveType || ''))) {
      var ls = function () { var s = document.createElement('script'); s.src = 'assets/threshold.js'; s.async = true; document.body.appendChild(s); };
      (window.requestIdleCallback || function (f) { setTimeout(f, 300); })(ls);
    }
  }
  var stage = document.getElementById('stage3d');
  if (stage) {
    var c = navigator.connection || {}, slow = c.saveData || /(^|-)2g$/.test(c.effectiveType || '');
    if (!reduce && !slow && window.WebGLRenderingContext) {
      var load = function () { var s = document.createElement('script'); if (window.__SR_STAGE) s.text = window.__SR_STAGE; else { s.src = 'assets/stage3d.js'; s.async = true; } document.body.appendChild(s); };
      var go = function () { (window.requestIdleCallback || function (f) { setTimeout(f, 600); })(load); };
      if (document.readyState === 'complete') go(); else window.addEventListener('load', go);
    }
  }
})();
