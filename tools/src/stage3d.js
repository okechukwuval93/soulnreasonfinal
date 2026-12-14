/* Soul and Reason — "The open Word": a small hand-written WebGL scene (no libraries, ~9 KB).
   Procedural open Bible, rising light rays, drifting gold dust. Loaded lazily by depth.js only when it is safe to run. */
(function () {
  'use strict';
  var host = document.getElementById('stage3d'); if (!host) return;
  var canvas = host.querySelector('canvas'); if (!canvas) return;
  var low = (navigator.hardwareConcurrency || 4) <= 4 || (navigator.deviceMemory || 4) <= 2;
  var gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: !low, powerPreference: 'low-power' });
  if (!gl) return;

  /* ---------- tiny matrix helpers (column-major) ---------- */
  function persp(f, a, n, r) { var t = 1 / Math.tan(f / 2), q = 1 / (n - r); return new Float32Array([t / a, 0, 0, 0, 0, t, 0, 0, 0, 0, (n + r) * q, -1, 0, 0, 2 * n * r * q, 0]); }
  function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  function nrm(v) { var l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function look(e, c, u) { var z = nrm(sub(e, c)), x = nrm(cross(u, z)), y = cross(z, x); return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, e), -dot(y, e), -dot(z, e), 1]); }
  function mul(a, b) { var o = new Float32Array(16); for (var i = 0; i < 4; i++) for (var j = 0; j < 4; j++) { var s = 0; for (var k = 0; k < 4; k++) s += a[k * 4 + j] * b[i * 4 + k]; o[i * 4 + j] = s; } return o; }
  function rotY(a) { var c = Math.cos(a), s = Math.sin(a); return new Float32Array([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]); }
  function rotZ(a) { var c = Math.cos(a), s = Math.sin(a); return new Float32Array([c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]); }
  function trans(x, y, z) { return new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]); }

  /* ---------- shader plumbing ---------- */
  function prog(vs, fs) {
    function sh(t, s) { var o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; }
    var p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('link'); p.u = {}; return p;
  }
  function U(p, n) { return p.u[n] || (p.u[n] = gl.getUniformLocation(p, n)); }
  function buf(data, isIndex) { var b = gl.createBuffer(), t = isIndex ? gl.ELEMENT_ARRAY_BUFFER : gl.ARRAY_BUFFER; gl.bindBuffer(t, b); gl.bufferData(t, data, gl.STATIC_DRAW); return b; }

  /* ---------- geometry: pages, walls, covers ---------- */
  function h(u) { return 0.50 + 0.30 * Math.sin(u * Math.PI * 0.8) - 0.10 * u; }
  function dh(u) { return 0.30 * Math.PI * 0.8 * Math.cos(u * Math.PI * 0.8) - 0.10; }
  var NX = 28, NZ = 14, W = 1.95, ZH = 1.35;
  var pos = [], nor = [], uv = [], idx = [];
  function pushPage(side) {
    var base = pos.length / 3;
    for (var i = 0; i <= NX; i++) {
      var u = i / NX, x = side * (0.03 + u * W), y = h(u), slope = dh(u) / W * side, n = nrm([-slope, 1, 0]);
      for (var k = 0; k <= NZ; k++) { var v = k / NZ; pos.push(x, y, -ZH + v * 2 * ZH); nor.push(n[0], n[1], n[2]); uv.push(side > 0 ? u : 1 - u, v); }
    }
    for (var i2 = 0; i2 < NX; i2++) for (var k2 = 0; k2 < NZ; k2++) {
      var a = base + i2 * (NZ + 1) + k2, b = a + 1, c = a + NZ + 1, d = c + 1;
      if (side > 0) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c);
    }
  }
  pushPage(1); pushPage(-1);
  var pageCount = idx.length;

  var wp = [], wn = [], wu = [], wi = [];
  function quad(p0, p1, p2, p3, n) { var b = wp.length / 3; [p0, p1, p2, p3].forEach(function (p) { wp.push(p[0], p[1], p[2]); wn.push(n[0], n[1], n[2]); wu.push(0, 0); }); wi.push(b, b + 1, b + 2, b, b + 2, b + 3); }
  var FLOOR = 0.30;
  [1, -1].forEach(function (side) {
    for (var i = 0; i < NX; i++) {
      var u0 = i / NX, u1 = (i + 1) / NX, x0 = side * (0.03 + u0 * W), x1 = side * (0.03 + u1 * W), y0 = h(u0), y1 = h(u1);
      quad([x0, FLOOR, ZH], [x1, FLOOR, ZH], [x1, y1, ZH], [x0, y0, ZH], [0, 0, 1]);
      quad([x1, FLOOR, -ZH], [x0, FLOOR, -ZH], [x0, y0, -ZH], [x1, y1, -ZH], [0, 0, -1]);
    }
    var xe = side * (0.03 + W), ye = h(1);
    quad([xe, FLOOR, ZH], [xe, FLOOR, -ZH], [xe, ye, -ZH], [xe, ye, ZH], [side, 0, 0]);
  });
  function box(x0, x1, y0, y1, z0, z1) {
    var f = [[[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1]], [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1]],
      [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0]], [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0]],
      [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0]], [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0]]];
    var cp = [], cn = [], ci = [];
    f.forEach(function (q) { var b = cp.length / 3; for (var i = 0; i < 4; i++) { cp.push(q[i][0], q[i][1], q[i][2]); cn.push(q[4][0], q[4][1], q[4][2]); } ci.push(b, b + 1, b + 2, b, b + 2, b + 3); });
    return { p: cp, n: cn, i: ci };
  }
  var covL = box(-2.16, -0.0, 0.10, 0.30, -1.52, 1.52), covR = box(0.0, 2.16, 0.10, 0.30, -1.52, 1.52);
  var cp = covL.p.concat(covR.p), cn = covL.n.concat(covR.n), ci = covL.i.concat(covR.i.map(function (x) { return x + covL.p.length / 3; }));

  /* ---------- paper texture drawn procedurally ---------- */
  function paper(seed0) {
    var c = document.createElement('canvas'); c.width = 512; c.height = 1024; var x = c.getContext('2d');
    var g = x.createLinearGradient(0, 0, 512, 1024); g.addColorStop(0, '#F2E7CB'); g.addColorStop(1, '#FBF3DE'); x.fillStyle = g; x.fillRect(0, 0, 512, 1024);
    var seed = seed0 || 7; function r() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
    x.fillStyle = 'rgba(70,52,28,.75)'; x.fillRect(150, 70, 212, 7);
    x.fillStyle = 'rgba(70,52,28,.5)';
    [[48, 236], [276, 464]].forEach(function (col, ci) {
      var y = 130;
      for (var l = 0; l < 33; l++) {
        var indent = (l % 9 === 0) ? 14 : 0, len = (col[1] - col[0]) - indent - (r() < .25 ? r() * 60 : 0);
        x.fillRect(col[0] + indent, y, len, 5); if (l % 9 === 0) { x.fillStyle = 'rgba(150,40,40,.7)'; x.fillRect(col[0], y - 3, 10, 12); x.fillStyle = 'rgba(70,52,28,.5)'; }
        y += 27;
      }
    });
    x.fillStyle = 'rgba(70,52,28,.45)'; x.fillRect(236, 985, 40, 4);
    var t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
    gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t;
  }

  /* ---------- programs ---------- */
  var solidVS = 'attribute vec3 aPos;attribute vec3 aNor;attribute vec2 aUv;uniform mat4 uVP;uniform float uTime;uniform float uOpen;varying vec3 vN;varying vec2 vUv;varying vec3 vW;void main(){vec3 p=aPos;vec3 n=aNor;float d=abs(p.x);p.y+=0.010*sin(uTime*1.3+p.z*2.0+d*3.0)*smoothstep(0.3,1.8,d)*step(0.45,p.y)*uOpen;float A=(1.0-uOpen)*1.05*(p.x>=0.0?1.0:-1.0);float cA=cos(A),sA=sin(A);vec2 q=vec2(p.x,p.y-0.30);p.x=q.x*cA-q.y*sA;p.y=q.x*sA+q.y*cA+0.30;n.xy=vec2(n.x*cA-n.y*sA,n.x*sA+n.y*cA);vW=p;vN=n;vUv=aUv;gl_Position=uVP*vec4(p,1.);}';
  var pageFS = 'precision mediump float;uniform sampler2D uTex;varying vec3 vN;varying vec2 vUv;varying vec3 vW;void main(){vec3 L=normalize(vec3(-0.25,1.0,0.55));vec3 base=texture2D(uTex,vUv).rgb;float lam=max(dot(normalize(vN),L),0.);float sp=exp(-abs(vW.x)*1.5);vec3 warm=vec3(1.0,0.76,0.36);vec3 col=base*(0.50+0.62*lam)+warm*sp*0.30*base+warm*0.05;col*=mix(0.52,1.0,smoothstep(0.0,0.5,abs(vW.x)));col+=warm*0.10*pow(1.0-abs(vN.z),2.0)*0.0;gl_FragColor=vec4(col,1.);}';
  var wallFS = 'precision mediump float;varying vec3 vN;varying vec3 vW;void main(){float s=0.5+0.5*sin(vW.y*210.0);vec3 c=mix(vec3(0.62,0.46,0.18),vec3(0.98,0.86,0.5),s);float lam=0.55+0.45*max(dot(normalize(vN),normalize(vec3(-0.25,1.,0.55))),0.);gl_FragColor=vec4(c*lam*0.92,1.);}';
  var coverFS = 'precision mediump float;varying vec3 vN;varying vec3 vW;void main(){float lam=0.35+0.65*max(dot(normalize(vN),normalize(vec3(-0.25,1.,0.55))),0.);vec3 c=vec3(0.20,0.11,0.07)*lam;float edge=smoothstep(0.27,0.30,vW.y)*step(0.5,vN.y);c+=vec3(0.78,0.62,0.30)*0.0;gl_FragColor=vec4(c+vec3(0.10,0.07,0.03)*pow(max(vN.x*vN.x+vN.z*vN.z,0.),1.),1.);}';
  var colFS = 'precision mediump float;uniform vec3 uCol;varying vec3 vN;void main(){float l=0.55+0.45*max(dot(normalize(vN),normalize(vec3(-0.25,1.,0.55))),0.);gl_FragColor=vec4(uCol*l,1.);}';
  var pPage = prog(solidVS, pageFS), pWall = prog(solidVS, wallFS), pCov = prog(solidVS, coverFS), pCol = prog(solidVS, colFS);
  var turnVS = 'attribute vec2 aUv;uniform mat4 uVP;uniform float uTurn;varying vec3 vN;varying vec2 vUv;varying vec3 vW;void main(){float u=aUv.x,v=aUv.y;float r=0.03+u*1.95;float h=0.50+0.30*sin(u*2.5133)-0.10*u;float s=sin(uTurn);float phi=uTurn+0.55*u*s;float y=mix(h,0.52,s)+r*sin(phi)*1.0-r*sin(0.0)+0.006;float x=r*cos(phi);if(uTurn<0.0001){x=r;y=h+0.006;}vec3 p=vec3(x,y,-1.35+v*2.7);vN=vec3(-sin(phi),cos(phi),0.0);vUv=aUv;vW=p;gl_Position=uVP*vec4(p,1.);}';
  var turnFS = 'precision mediump float;uniform sampler2D uFront;uniform sampler2D uBack;varying vec3 vN;varying vec2 vUv;varying vec3 vW;void main(){vec3 L=normalize(vec3(-0.25,1.0,0.55));bool f=gl_FrontFacing;vec2 uv=f?vUv:vec2(1.0-vUv.x,vUv.y);vec3 base=f?texture2D(uFront,uv).rgb:texture2D(uBack,uv).rgb;float lam=abs(dot(normalize(vN),L));vec3 warm=vec3(1.0,0.76,0.36);vec3 col=base*(0.52+0.55*lam)+warm*0.05;col*=mix(0.6,1.0,smoothstep(0.0,0.4,vUv.x));gl_FragColor=vec4(col,1.);}';
  var pTurn = prog(turnVS, turnFS);
  var shVS = 'attribute vec2 aP;varying vec2 vP;void main(){vP=aP;gl_Position=vec4(aP,0.,1.);}';
  var shFS = 'precision mediump float;varying vec2 vP;void main(){float d=length((vP-vec2(0.0,-0.52))*vec2(0.62,1.9));float a=smoothstep(1.0,0.0,d)*0.55;gl_FragColor=vec4(vec3(0.0),a);}';
  var pSh = prog(shVS, shFS);

  var glowVS = 'attribute vec2 aP;varying vec2 vP;void main(){vP=aP;gl_Position=vec4(aP,0.,1.);}';
  var glowFS = 'precision mediump float;varying vec2 vP;uniform float uAsp;uniform float uT;void main(){vec2 q=(vP-vec2(0.0,-0.05))*vec2(uAsp,1.);float d=length(q*vec2(0.8,1.25));float g=exp(-d*2.2)*(0.80+0.08*sin(uT*0.7));vec3 c=vec3(1.0,0.74,0.34)*g+vec3(1.,0.9,0.6)*exp(-d*7.0)*0.55;gl_FragColor=vec4(c,g*0.85);}';
  var pGlow = prog(glowVS, glowFS);

  var rayVS = 'attribute vec3 aPos;attribute vec2 aUv;uniform mat4 uMVP;varying vec2 vUv;void main(){vUv=aUv;gl_Position=uMVP*vec4(aPos,1.);}';
  var rayFS = 'precision mediump float;varying vec2 vUv;uniform float uT;uniform float uS;uniform float uA;void main(){float e=smoothstep(0.0,0.5,0.5-abs(vUv.x-0.5));float f=pow(1.0-vUv.y,1.5)*smoothstep(0.0,0.05,vUv.y);float fl=0.72+0.28*sin(uT*0.8+uS*6.28+vUv.y*3.0);float a=e*f*fl*uA;gl_FragColor=vec4(vec3(1.0,0.84,0.52)*a,a*0.22);}';
  var pRay = prog(rayVS, rayFS);
  var rayQ = buf(new Float32Array([-0.12, 0, 0, 0, 0, 0.12, 0, 0, 1, 0, 1.15, 4.6, 0, 1, 1, -1.15, 4.6, 0, 0, 1]));
  var rayI = buf(new Uint16Array([0, 1, 2, 0, 2, 3]), true);
  var rays = []; var RN = low ? 6 : 9; for (var q = 0; q < RN; q++) rays.push({ a: q / RN * Math.PI, z: (q % 3 - 1) * 0.26 + (Math.random() - 0.5) * 0.12, s: Math.random(), o: 0.8 + Math.random() * 0.5 });

  var dustVS = 'attribute vec4 aS;uniform mat4 uVP;uniform float uT;uniform float uPx;varying float vA;void main(){float t=fract(uT*aS.w*0.045+aS.x*7.3);vec3 p=vec3((aS.x-0.5)*3.4+sin(uT*0.5+aS.y*20.)*0.18,0.7+t*3.4,(aS.z-0.5)*2.2);vA=smoothstep(0.0,0.1,t)*(1.0-smoothstep(0.65,1.0,t))*(0.55+0.45*sin(uT*2.0+aS.y*40.));vec4 c=uVP*vec4(p,1.);gl_Position=c;gl_PointSize=uPx*(1.0+aS.y*2.2)*(1.0-t*0.4)/max(c.w,0.5)*3.0;}';
  var dustFS = 'precision mediump float;varying float vA;void main(){float d=length(gl_PointCoord-0.5);float a=smoothstep(0.5,0.0,d)*vA;gl_FragColor=vec4(vec3(1.0,0.86,0.55)*a,a*0.45);}';
  var pDust = prog(dustVS, dustFS), DN = low ? 70 : 150, dd = new Float32Array(DN * 4);
  for (var m = 0; m < DN * 4; m++) dd[m] = Math.random(); var dustB = buf(dd);

  var bPos = buf(new Float32Array(pos)), bNor = buf(new Float32Array(nor)), bUv = buf(new Float32Array(uv)), bIdx = buf(new Uint16Array(idx), true);
  var wPos = buf(new Float32Array(wp)), wNor = buf(new Float32Array(wn)), wUv = buf(new Float32Array(wu)), wIdx = buf(new Uint16Array(wi), true);
  var cPos = buf(new Float32Array(cp)), cNor = buf(new Float32Array(cn)), cUv = buf(new Float32Array(cp.length / 3 * 2)), cIdx = buf(new Uint16Array(ci), true);
  var glowB = buf(new Float32Array([-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1]));
  var tuv = [], tidx = []; for (var ti = 0; ti <= NX; ti++) for (var tk = 0; tk <= NZ; tk++) tuv.push(ti / NX, tk / NZ);
  for (var ti2 = 0; ti2 < NX; ti2++) for (var tk2 = 0; tk2 < NZ; tk2++) { var ta = ti2 * (NZ + 1) + tk2, tc = ta + NZ + 1; tidx.push(ta, tc, ta + 1, ta + 1, tc, tc + 1); }
  var tUvB = buf(new Float32Array(tuv)), tIdx = buf(new Uint16Array(tidx), true);
  var rib = box(0.07, 0.17, 0.46, 0.50, -0.2, 1.75); var rbP = buf(new Float32Array(rib.p)), rbN = buf(new Float32Array(rib.n)), rbU = buf(new Float32Array(rib.p.length / 3 * 2)), rbI = buf(new Uint16Array(rib.i), true);
  var texs = [11, 23, 37, 41, 59, 73].map(paper), tex = texs[0];

  function bindMesh(p, P, N, T) {
    gl.useProgram(p);
    [['aPos', P, 3], ['aNor', N, 3], ['aUv', T, 2]].forEach(function (a) { var l = gl.getAttribLocation(p, a[0]); if (l < 0) return; gl.bindBuffer(gl.ARRAY_BUFFER, a[1]); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, a[2], gl.FLOAT, false, 0, 0); });
  }


  /* ---------- today's verse, rising from the pages word by word as you scroll ---------- */
  var vq = document.getElementById('tdQuote'), vr = document.getElementById('tdRef'), vWords = [], vTex = null, vN = 0, pVerse = null, vB = null, vI = null, vAtlasH = 512;
  function verseSetup() {
    if (!vq) return; var raw = (vq.textContent || '').replace(/[“”"]/g, '').replace(/\s+/g, ' ').trim(); if (!raw) return;
    var ws = raw.split(' '); if (ws.length > 20) { ws = ws.slice(0, 20); var lw = ws[19].replace(/[,;:.…]+$/, ''); ws[19] = lw + '…'; }
    var ref = vr ? (vr.textContent || '').replace(/\s+/g, ' ').split('\u00B7')[0].trim() : '';
    var c = document.createElement('canvas'); c.width = 1024; c.height = 640; var x = c.getContext('2d'), FS = 56, LH = 82, MAXW = 900;
    x.font = '600 ' + FS + 'px "Source Serif 4", Georgia, "Times New Roman", serif'; x.textBaseline = 'alphabetic';
    var lines = [], cur = [], curW = 0, sp = x.measureText(' ').width;
    ws.forEach(function (w) { var wd = x.measureText(w).width; if (cur.length && curW + sp + wd > MAXW) { lines.push({ ws: cur, w: curW }); cur = []; curW = 0; } curW += (cur.length ? sp : 0) + wd; cur.push({ t: w, w: wd }); });
    if (cur.length) lines.push({ ws: cur, w: curW });
    var totalH = lines.length * LH + (ref ? 70 : 0), top = (640 - totalH) / 2 + 10, idx = 0;
    var all = []; lines.forEach(function (ln, li) { var xx = (1024 - ln.w) / 2, yy = top + li * LH + FS; ln.ws.forEach(function (w) { all.push({ t: w.t, w: w.w, x: xx, y: yy, ref: false }); xx += w.w + sp; }); });
    if (ref) { x.font = '600 34px Inter, system-ui, sans-serif'; var rw = x.measureText(ref).width; all.push({ t: ref, w: rw, x: (1024 - rw) / 2, y: top + lines.length * LH + 40, ref: true }); }
    all.forEach(function (w, i) {
      x.font = w.ref ? '600 34px Inter, system-ui, sans-serif' : '600 ' + FS + 'px "Source Serif 4", Georgia, "Times New Roman", serif';
      x.shadowColor = 'rgba(4,8,30,.95)'; x.shadowBlur = 14; x.fillStyle = w.ref ? '#EBD596' : '#FFFFFF'; x.fillText(w.t, w.x, w.y); x.shadowBlur = 6; x.fillText(w.t, w.x, w.y);
      w.delay = i / all.length * 0.62; w.jx = Math.random() - 0.5; w.jy = Math.random() - 0.5;
    });
    vWords = all; vN = all.length;
    vTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, vTex); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    var vd = [], vi = [], PAD = 14;
    all.forEach(function (w, i) {
      var cxp = w.x + w.w / 2 - 512, cyp = 320 - (w.y - (w.ref ? 12 : FS * 0.34)), wp = w.w + PAD * 2, hp = (w.ref ? 52 : 96);
      var u0 = (w.x - PAD) / 1024, u1 = (w.x + w.w + PAD) / 1024, yc = w.y - (w.ref ? 12 : FS * 0.34), v0 = (yc - hp / 2) / 640, v1 = (yc + hp / 2) / 640;
      [[-.5, -.5, u0, v1], [.5, -.5, u1, v1], [.5, .5, u1, v0], [-.5, .5, u0, v0]].forEach(function (q) { vd.push(q[0], q[1], q[2], q[3], cxp, cyp, wp, hp, w.delay, w.jx, w.jy, w.ref ? 1 : 0); });
      var b = i * 4; vi.push(b, b + 1, b + 2, b, b + 2, b + 3);
    });
    vB = buf(new Float32Array(vd)); vI = buf(new Uint16Array(vi), true);
    pVerse = prog('attribute vec4 aA;attribute vec4 aB;attribute vec4 aC;uniform mat4 uVP;uniform float uP;uniform float uSc;uniform float uT;uniform vec3 uBase;varying vec2 vUv;varying float vK;void main(){float k=clamp((uP-aC.x*0.55)/0.42,0.0,1.0);float e=k*k*(3.0-2.0*k);vec3 st=vec3(aC.y*0.7,0.78,aC.z*0.4);vec3 en=uBase+vec3(aB.x,aB.y,0.0)*uSc;en.y+=sin(uT*0.9+aC.x*12.0)*0.018*e;vec3 p=mix(st,en,e);p.y+=sin(e*3.14159)*0.45;vec2 corner=aA.xy*aB.zw*uSc*(0.35+0.65*e);vUv=aA.zw;vK=e;gl_Position=uVP*vec4(p+vec3(corner,0.0),1.0);}',
      'precision mediump float;uniform sampler2D uTex;varying vec2 vUv;varying float vK;void main(){vec4 t=texture2D(uTex,vUv);float a=smoothstep(0.0,0.35,vK);gl_FragColor=t*a;}');
  }
  try { verseSetup(); } catch (e) { pVerse = null; }

  /* ---------- state, sizing, input ---------- */
  var DPR = Math.min(window.devicePixelRatio || 1, low ? 1 : 1.75), W0 = 0, H0 = 0;
  function size() { var r = host.getBoundingClientRect(), w = Math.max(2, Math.round(r.width * DPR)), hh = Math.max(2, Math.round(r.height * DPR)); if (w !== W0 || hh !== H0) { W0 = canvas.width = w; H0 = canvas.height = hh; gl.viewport(0, 0, w, hh); } }
  var tx = 0, ty = 0, cx = 0, cy = 0, scrollP = 0, visible = true, running = false, raf = 0, t0 = performance.now();
  var open = 0, openStart = -1, turnT = -1, turnDur = 1.5, spread = 0, L = 0, Rr = 1, backIdx = 2, drag = 0, dragOn = false, dx0 = 0, dMove = 0, dTime = 0, lastTurnAuto = 0;
  function T(i) { return texs[((i % texs.length) + texs.length) % texs.length]; }
  var frontTex = T(1), staticRTex = T(1), staticLTex = T(0), backTex = T(2);
  function startTurn(t) { if (open < 1 || turnT >= 0) return; staticRTex = T(spread * 2 + 3); frontTex = T(spread * 2 + 1); backTex = T(spread * 2 + 2); turnT = t; }
  host.addEventListener('pointerdown', function (e) { dragOn = true; dx0 = e.clientX; dMove = 0; dTime = performance.now(); }, { passive: true });
  window.addEventListener('pointermove', function (e) { if (!dragOn) return; var d = e.clientX - dx0; dMove = Math.max(dMove, Math.abs(d)); drag = Math.max(-1.0, Math.min(1.0, drag + (e.movementX || 0) * 0.006)); }, { passive: true });
  window.addEventListener('pointerup', function () { if (!dragOn) return; dragOn = false; if (dMove < 8 && performance.now() - dTime < 450) startTurn((performance.now() - t0) / 1000); }, { passive: true });
  host.addEventListener('pointermove', function (e) { var r = host.getBoundingClientRect(); tx = ((e.clientX - r.left) / r.width - .5) * 2; ty = ((e.clientY - r.top) / r.height - .5) * 2; }, { passive: true });
  host.addEventListener('pointerleave', function () { tx = 0; ty = 0; });
  var vP = 0;
  function onScroll() { var r = host.getBoundingClientRect(); scrollP = Math.max(-1, Math.min(1, (r.top + r.height / 2 - innerHeight / 2) / innerHeight)); vP = Math.max(0, Math.min(1, (innerHeight * 0.95 - r.top) / (innerHeight * 0.8 + r.height * 0.25))); }
  window.addEventListener('scroll', onScroll, { passive: true }); onScroll();

  function frame(now) {
    raf = 0; if (!visible || document.hidden) { running = false; return; }
    var t = (now - t0) / 1000; size();
    cx += (tx - cx) * 0.06; cy += (ty - cy) * 0.06;
    if (openStart < 0) openStart = t; var ot = Math.min(1, (t - openStart) / 2.6); open = 1 - Math.pow(1 - ot, 3);
    if (!dragOn) drag *= 0.985;
    if (open >= 1 && turnT < 0 && t - lastTurnAuto > 9 && visible) { lastTurnAuto = t; startTurn(t); }
    var uTurn = 0; if (turnT >= 0) { var k = (t - turnT) / turnDur; if (k >= 1) { spread++; staticLTex = backTex; frontTex = staticRTex; turnT = -1; lastTurnAuto = t; } else { var e2 = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; uTurn = e2 * Math.PI; } }
    var vs = vP * vP * (3 - 2 * vP), asp = W0 / H0, yaw = cx * 0.30 + drag * 0.9 + Math.sin(t * 0.25) * 0.07, pitch = 2.0 + cy * 0.4 + scrollP * 0.9 - vs * 0.5, R0 = asp < 0.9 ? 11.5 : 6.2, R = R0 * (1 - 0.14 * vs);
    var eye = [Math.sin(yaw) * R, pitch + 0.4, Math.cos(yaw) * R], P = persp(0.62, asp, 0.1, 40), V = look(eye, [0, 0.35, 0], [0, 1, 0]), VP = mul(P, V);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(pGlow); var gl_ = gl.getAttribLocation(pGlow, 'aP'); gl.bindBuffer(gl.ARRAY_BUFFER, glowB); gl.enableVertexAttribArray(gl_); gl.vertexAttribPointer(gl_, 2, gl.FLOAT, false, 0, 0);
    gl.uniform1f(U(pGlow, 'uAsp'), asp); gl.uniform1f(U(pGlow, 'uT'), t); gl.drawArrays(gl.TRIANGLES, 0, 6);
    gl.enable(gl.BLEND); gl.useProgram(pSh); var sl = gl.getAttribLocation(pSh, 'aP'); gl.bindBuffer(gl.ARRAY_BUFFER, glowB); gl.enableVertexAttribArray(sl); gl.vertexAttribPointer(sl, 2, gl.FLOAT, false, 0, 0); gl.drawArrays(gl.TRIANGLES, 0, 6);
    gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);
    var bob = Math.sin(t * 0.8) * 0.03;
    var VPb = mul(VP, trans(0, bob, 0));
    bindMesh(pCov, cPos, cNor, cUv); gl.uniformMatrix4fv(U(pCov, 'uVP'), false, VPb); gl.uniform1f(U(pCov, 'uTime'), t); gl.uniform1f(U(pCov, 'uOpen'), open); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, cIdx); gl.drawElements(gl.TRIANGLES, ci.length, gl.UNSIGNED_SHORT, 0);
    bindMesh(pWall, wPos, wNor, wUv); gl.uniformMatrix4fv(U(pWall, 'uVP'), false, VPb); gl.uniform1f(U(pWall, 'uTime'), t); gl.uniform1f(U(pWall, 'uOpen'), open); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, wIdx); gl.drawElements(gl.TRIANGLES, wi.length, gl.UNSIGNED_SHORT, 0);
    bindMesh(pPage, bPos, bNor, bUv); gl.uniformMatrix4fv(U(pPage, 'uVP'), false, VPb); gl.uniform1f(U(pPage, 'uTime'), t);
    gl.uniform1f(U(pPage, 'uOpen'), open); gl.activeTexture(gl.TEXTURE0); gl.uniform1i(U(pPage, 'uTex'), 0); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, bIdx);
    var half = pageCount / 2; gl.bindTexture(gl.TEXTURE_2D, turnT >= 0 ? staticRTex : frontTex); gl.drawElements(gl.TRIANGLES, half, gl.UNSIGNED_SHORT, 0);
    gl.bindTexture(gl.TEXTURE_2D, staticLTex); gl.drawElements(gl.TRIANGLES, half, gl.UNSIGNED_SHORT, half * 2);
    bindMesh(pCol, rbP, rbN, rbU); gl.uniformMatrix4fv(U(pCol, 'uVP'), false, VPb); gl.uniform1f(U(pCol, 'uTime'), t); gl.uniform1f(U(pCol, 'uOpen'), open); gl.uniform3f(U(pCol, 'uCol'), 0.62, 0.10, 0.14); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, rbI); gl.drawElements(gl.TRIANGLES, rib.i.length, gl.UNSIGNED_SHORT, 0);
    if (open >= 1) {
      gl.useProgram(pTurn); var ta2 = gl.getAttribLocation(pTurn, 'aUv'); gl.bindBuffer(gl.ARRAY_BUFFER, tUvB); gl.enableVertexAttribArray(ta2); gl.vertexAttribPointer(ta2, 2, gl.FLOAT, false, 0, 0);
      gl.uniformMatrix4fv(U(pTurn, 'uVP'), false, VPb); gl.uniform1f(U(pTurn, 'uTurn'), uTurn);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, frontTex); gl.uniform1i(U(pTurn, 'uFront'), 0);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, backTex); gl.uniform1i(U(pTurn, 'uBack'), 1); gl.activeTexture(gl.TEXTURE0);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, tIdx); gl.drawElements(gl.TRIANGLES, tidx.length, gl.UNSIGNED_SHORT, 0);
    }
    gl.enable(gl.BLEND); gl.depthMask(false);
    gl.useProgram(pRay); var ap = gl.getAttribLocation(pRay, 'aPos'), au = gl.getAttribLocation(pRay, 'aUv'); gl.bindBuffer(gl.ARRAY_BUFFER, rayQ);
    gl.enableVertexAttribArray(ap); gl.vertexAttribPointer(ap, 3, gl.FLOAT, false, 20, 0); gl.enableVertexAttribArray(au); gl.vertexAttribPointer(au, 2, gl.FLOAT, false, 20, 12); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, rayI);
    rays.forEach(function (r) {
      var M = mul(trans(0, 0.62 + bob, 0), mul(rotY(r.a + Math.sin(t * 0.15 + r.s * 6) * 0.05), rotZ(r.z)));
      gl.uniformMatrix4fv(U(pRay, 'uMVP'), false, mul(VP, M)); gl.uniform1f(U(pRay, 'uT'), t); gl.uniform1f(U(pRay, 'uS'), r.s); gl.uniform1f(U(pRay, 'uA'), r.o * open); gl.drawElements(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, 0);
    });
    gl.useProgram(pDust); var as = gl.getAttribLocation(pDust, 'aS'); gl.bindBuffer(gl.ARRAY_BUFFER, dustB); gl.enableVertexAttribArray(as); gl.vertexAttribPointer(as, 4, gl.FLOAT, false, 0, 0);
    gl.uniformMatrix4fv(U(pDust, 'uVP'), false, VP); gl.uniform1f(U(pDust, 'uT'), t); gl.uniform1f(U(pDust, 'uPx'), DPR * (low ? 5 : 7)); gl.drawArrays(gl.POINTS, 0, DN);
    gl.disable(gl.DEPTH_TEST);
    if (pVerse && open >= 1) {
      var visH = 2 * R * Math.tan(0.31), visW = visH * asp, PW = Math.min(visW * 0.88, 4.4), sc = PW / 1024;
      gl.useProgram(pVerse); var aA = gl.getAttribLocation(pVerse, 'aA'), aB = gl.getAttribLocation(pVerse, 'aB'), aC = gl.getAttribLocation(pVerse, 'aC');
      gl.bindBuffer(gl.ARRAY_BUFFER, vB); [[aA, 0], [aB, 16], [aC, 32]].forEach(function (a) { gl.enableVertexAttribArray(a[0]); gl.vertexAttribPointer(a[0], 4, gl.FLOAT, false, 48, a[1]); });
      gl.uniformMatrix4fv(U(pVerse, 'uVP'), false, VP); gl.uniform1f(U(pVerse, 'uP'), Math.min(1, vP * 1.25)); gl.uniform1f(U(pVerse, 'uSc'), sc); gl.uniform1f(U(pVerse, 'uT'), t);
      gl.uniform3f(U(pVerse, 'uBase'), 0, (asp < 0.9 ? 1.95 : 1.5) + bob, 0.3);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, vTex); gl.uniform1i(U(pVerse, 'uTex'), 0); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, vI); gl.drawElements(gl.TRIANGLES, vN * 6, gl.UNSIGNED_SHORT, 0);
    }
    gl.depthMask(true);
    raf = requestAnimationFrame(frame);
  }
  function start() { if (!running && visible && !document.hidden) { running = true; raf = requestAnimationFrame(frame); } }
  if ('IntersectionObserver' in window) new IntersectionObserver(function (es) { visible = es[0].isIntersecting; if (visible) start(); }, { rootMargin: '80px' }).observe(host);
  document.addEventListener('visibilitychange', start);
  canvas.addEventListener('webglcontextlost', function (e) { e.preventDefault(); host.classList.remove('is-live'); running = false; cancelAnimationFrame(raf); });
  size(); start(); host.classList.add('is-live');
})();
