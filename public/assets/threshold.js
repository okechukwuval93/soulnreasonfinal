/* Soul and Reason — "The Threshold": hero scene (hand-written WebGL, no libraries, ~4 KB).
   Reason = receding architectural arches drawn as precise gold lines. Soul = warm light and slow organic ribbons
   rising from the far end of the passage. Where they meet is the convergence. Loaded lazily by depth.js only when safe.
   If WebGL is missing this file never runs and the CSS arches in the hero remain. */
(function () {
  'use strict';
  var host = document.getElementById('threshold'); if (!host) return;
  var canvas = host.querySelector('canvas'); if (!canvas) return;
  var small = window.innerWidth < 760;
  var gl = canvas.getContext('webgl', { alpha: false, antialias: false, powerPreference: 'low-power' });
  if (!gl) return;
  var N = small ? 5 : 8;

  var VS = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';
  var FS = 'precision mediump float;uniform vec2 uR;uniform float uT;uniform vec2 uM;uniform float uS;uniform float uX;uniform float uK;\n' +
    '#define N ' + N + '\n' +
    'float arch(vec2 p){return p.y>0.?length(p)-.5:abs(p.x)-.5;}\n' +
    'void main(){\n' +
    ' vec2 uv=(gl_FragCoord.xy-.5*uR)/uR.y*2.;\n' +
    ' vec2 vp=vec2(uX,.08)+uM*vec2(.05,.03);\n' +
    ' vec3 navy=vec3(.043,.075,.169),deep=vec3(.027,.051,.118),gold=vec3(.824,.71,.439),crim=vec3(.698,.133,.133),ivory=vec3(.973,.965,.949);\n' +
    ' vec2 r=uv-vp; float rr=dot(r,r);\n' +
    ' vec3 col=mix(deep,navy,smoothstep(1.6,0.,rr));\n' +
    /* Soul: warm light at the far end of the passage */
    ' col+=vec3(.95,.62,.30)*.34*exp(-rr*6.)+ivory*.16*exp(-rr*30.);\n' +
    /* Soul: slow organic ribbons, additive */
    ' for(int j=0;j<3;j++){float fj=float(j);float x=r.x;\n' +
    '  float y=sin(x*(2.2+fj*.7)+uT*.18*uS+fj*2.1)*.10*(1.-fj*.2)+sin(x*5.1-uT*.12*uS+fj)*.02+ (fj-1.)*.07;\n' +
    '  float d=abs(r.y-y*(.35+abs(x)*.9));\n' +
    '  float g=.0045/(d+.0045)*exp(-x*x*1.6)*(.5+.5*sin(uT*.2*uS+fj));\n' +
    '  col+=mix(crim,gold,.45+.2*fj)*g*.55;}\n' +
    /* Reason: receding arches, far to near */
    ' float f=fract(uT*.018*uS);\n' +
    ' for(int k=0;k<N;k++){\n' +
    '  float z=(float(k)+f)/float(N);\n' +
    '  float s=mix(.07,1.45,z*z);\n' +
    '  float fade=smoothstep(0.,.14,z)*(1.-smoothstep(.78,1.,z));\n' +
    '  vec2 p=(uv-vp-uM*z*.10)/s;\n' +
    '  float d=arch(p)*s;\n' +
    '  float ok=step(-.9,p.y);\n' +
    '  col=mix(col,deep,smoothstep(0.,.012,d)*.34*fade);\n' +
    '  float line=smoothstep(.0042+.0012*z,0.,abs(d))*ok;\n' +
    '  col+=gold*line*fade*(.30+.30*z)*uK;\n' +
    ' }\n' +
    ' col*=1.-.55*smoothstep(.5,2.4,rr);\n' +
    ' gl_FragColor=vec4(col,1.);}';

  function sh(t, s) { var o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; }
  var p;
  try {
    p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return;
  } catch (e) { return; }
  gl.useProgram(p);
  var b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
  var a = gl.getAttribLocation(p, 'a'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
  var uR = gl.getUniformLocation(p, 'uR'), uT = gl.getUniformLocation(p, 'uT'), uM = gl.getUniformLocation(p, 'uM'), uS = gl.getUniformLocation(p, 'uS'), uX = gl.getUniformLocation(p, 'uX'), uK = gl.getUniformLocation(p, 'uK');

  var scale = small ? 0.6 : 0.8, W = 0, H = 0, mx = 0, my = 0, cx = 0, cy = 0, raf = 0, running = false, visible = true, t0 = performance.now(), live = false;
  function size() {
    var dpr = Math.min(window.devicePixelRatio || 1, small ? 1 : 1.5) * scale;
    var w = Math.max(2, Math.round(host.clientWidth * dpr)), h = Math.max(2, Math.round(host.clientHeight * dpr));
    if (w !== W || h !== H) { W = canvas.width = w; H = canvas.height = h; gl.viewport(0, 0, w, h); }
  }
  function frame(now) {
    raf = 0; if (!visible || document.hidden) { running = false; return; }
    size(); cx += (mx - cx) * 0.05; cy += (my - cy) * 0.05;
    gl.uniform2f(uR, W, H); gl.uniform1f(uT, (now - t0) / 1000 + 6); gl.uniform2f(uM, cx, cy); gl.uniform1f(uS, 1); var split = false;  // the hero is one centred column at every width gl.uniform1f(uX, split ? (W / H) * 0.52 : 0); gl.uniform1f(uK, split ? 1 : 0.55);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    if (!live) { live = true; host.classList.add('is-live'); }
    raf = requestAnimationFrame(frame);
  }
  function start() { if (!running && visible && !document.hidden) { running = true; raf = requestAnimationFrame(frame); } }
  if (window.matchMedia && matchMedia('(hover: hover) and (pointer: fine)').matches) {
    host.parentNode.addEventListener('pointermove', function (e) { var r = host.getBoundingClientRect(); mx = ((e.clientX - r.left) / r.width - 0.5) * 2; my = -((e.clientY - r.top) / r.height - 0.5) * 2; host.style.setProperty('--mx', mx.toFixed(3)); host.style.setProperty('--my', my.toFixed(3)); }, { passive: true });
  }
  if ('IntersectionObserver' in window) new IntersectionObserver(function (es) { visible = es[0].isIntersecting; if (visible) start(); }, { rootMargin: '40px' }).observe(host);
  document.addEventListener('visibilitychange', start);
  canvas.addEventListener('webglcontextlost', function (e) { e.preventDefault(); host.classList.remove('is-live'); running = false; cancelAnimationFrame(raf); });
  start();
})();
