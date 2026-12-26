/* ==========================================================================
   Sivi Quant Labs, 3D stage
   A shipping carton: four walls in a row with flaps above and below, folded
   along its creases. Canvas 2D, own perspective projection, no dependencies.

   <div data-fold>         hero: a point cloud that opens and closes as it turns
   <div data-fold="demo">  a slider takes one drawing from flat, through the
                           fold, to a shaded solid

   Creases take the accent colour, cuts the ink colour; both come from the
   page's tokens. Drag, arrow keys or the buttons turn it. Reduced motion gets
   a still box that can still be turned and folded by hand.
   ========================================================================== */

(function () {
  'use strict';

  var root = document.documentElement;
  var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function clamp(x) { return Math.max(0, Math.min(1, x)); }
  function ease(x) { x = clamp(x); return x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; }
  function easeOut(x) { return 1 - Math.pow(1 - x, 3); }

  /* ---- geometry ---------------------------------------------------------
     fold(0) is the flat sheet standing in the y = 0 plane, fold(1) the shut
     carton. Walls turn first, then the short flaps, then the long ones.
     Each face is four corners: bottom left, bottom right, top right, top left
     (for a flap, "bottom" is the edge it hinges on).                        */

  var LW = 1.1, LD = .8, LH = .86, FL = LD / 2, WID = [LW, LD, LW, LD], Q = Math.PI / 2;
  function fold(t) {
    var turn = Q * ease(t / .62), short = Q * ease((t - .46) / .3), long = Q * ease((t - .66) / .34);
    var out = [], x = 0, y = 0, a = 0;
    for (var i = 0; i < 4; i++) {
      var hx = Math.cos(a), hy = Math.sin(a), nx = -hy, ny = hx;    // along the wall, and inwards
      var x2 = x + hx * WID[i], y2 = y + hy * WID[i], f = i % 2 ? short : long;
      var lift = FL * Math.cos(f), inn = FL * Math.sin(f);
      out.push([[x, y, 0], [x2, y2, 0], [x2, y2, LH], [x, y, LH]]);
      out.push([[x, y, LH], [x2, y2, LH], [x2 + nx * inn, y2 + ny * inn, LH + lift], [x + nx * inn, y + ny * inn, LH + lift]]);
      out.push([[x, y, 0], [x2, y2, 0], [x2 + nx * inn, y2 + ny * inn, -lift], [x + nx * inn, y + ny * inn, -lift]]);
      x = x2; y = y2; a += turn;
    }
    return out;
  }
  function onFace(f, u, v) {
    var o = [0, 0, 0];
    for (var i = 0; i < 3; i++) {
      var lo = f[0][i] + (f[1][i] - f[0][i]) * u, hi = f[3][i] + (f[2][i] - f[3][i]) * u;
      o[i] = lo + (hi - lo) * v;
    }
    return o;
  }
  function bounds(fl) {
    var lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], r = 0;
    fl.forEach(function (f) { f.forEach(function (p) { for (var i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], p[i]); hi[i] = Math.max(hi[i], p[i]); } }); });
    var c = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2];
    fl.forEach(function (f) { f.forEach(function (p) { r = Math.max(r, Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2])); }); });
    return { c: c, r: r };
  }

  // every line on the sheet once: [face, corner, corner, is a crease]
  var LINES = [];
  for (var w = 0; w < 4; w++) {
    var F = w * 3;
    LINES.push([F, 0, 3, w > 0], [F, 0, 1, true], [F, 3, 2, true]);
    if (w === 3) LINES.push([F, 1, 2, false]);
    LINES.push([F + 1, 0, 3, false], [F + 1, 3, 2, false], [F + 1, 1, 2, false]);
    LINES.push([F + 2, 0, 3, false], [F + 2, 3, 2, false], [F + 2, 1, 2, false]);
  }
  var UV = [[0, 0], [1, 0], [1, 1], [0, 1]];

  /* ---- sample points once; each rides its own face as it folds ---------- */

  var rand = (function (x) { return function () { x = (x * 16807) % 2147483647; return (x - 1) / 2147483646; }; })(11);
  var pts = [], flat = fold(0);
  LINES.forEach(function (l) {
    var a = flat[l[0]][l[1]], b = flat[l[0]][l[2]];
    var n = Math.round(Math.hypot(a[0] - b[0], a[2] - b[2]) * (l[3] ? 58 : 34));
    for (var i = 0; i < n; i++) {
      var k = (i + rand() * .5) / n, p = UV[l[1]], q = UV[l[2]];
      pts.push({ f: l[0], u: p[0] + (q[0] - p[0]) * k, v: p[1] + (q[1] - p[1]) * k, k: l[3] ? 'crease' : 'cut' });
    }
  });
  flat.forEach(function (f, i) {
    var area = (f[1][0] - f[0][0]) * Math.abs(f[3][2] - f[0][2]);
    for (var j = 0; j < area * 330; j++) pts.push({ f: i, u: rand(), v: rand(), k: 'face' });
  });
  pts.forEach(function (p) {
    p.sx = (rand() - .5) * 6; p.sy = (rand() - .5) * 6; p.sz = (rand() - .5) * 4; p.delay = rand() * .4;
  });

  var FOCAL = 5;
  function projector(az, el, scale, cx, cy, c) {
    var ca = Math.cos(az), sa = Math.sin(az), ce = Math.cos(el), se = Math.sin(el);
    return function (p) {
      var x = p[0] - c[0], y = p[1] - c[1], z = p[2] - c[2];
      var x1 = x * ca - y * sa, y1 = x * sa + y * ca;
      var d = -(y1 * ce + z * se), k = FOCAL / (FOCAL + d);
      return { x: cx + x1 * scale * k, y: cy - (z * ce - y1 * se) * scale * k, d: d, w: k };
    };
  }
  function button(label, glyph, fn) {
    var b = document.createElement('button');
    b.type = 'button'; b.setAttribute('aria-label', label); b.innerHTML = glyph;
    b.addEventListener('click', fn);
    return b;
  }

  function Stage(stage) {
    var demo = stage.getAttribute('data-fold') === 'demo';
    var canvas = document.createElement('canvas');
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', demo
      ? 'A flat carton drawing that folds into a solid box as the slider moves. Drag it, or use the arrow keys, to turn it.'
      : 'A carton drawn in points, opening and closing as it turns. Drag it, or use the arrow keys, to turn it.');
    canvas.tabIndex = 0;
    stage.appendChild(canvas);
    var ctx = canvas.getContext('2d');

    var cs = getComputedStyle(root), dark = !!stage.closest('.band--ink');
    var tok = function (n, fb) { return (cs.getPropertyValue(n) || '').trim() || fb; };
    var accent = tok('--accent', '#FF4F00');
    var ink = dark ? '255 255 255' : tok('--ink-rgb', '20 20 20');
    var rgba = function (a) { return 'rgb(' + ink + ' / ' + a + ')'; };

    var W = 0, H = 0, az = demo ? 0 : -.62, el = demo ? 0 : .5;
    var s = demo && !reduced ? 0 : 1;                 // demo: slider position, 0 to 1
    var clock = 0, last = null, dragging = false, paused = false, visible = false, raf = 0, played = !demo || reduced;
    var ASSEMBLE = 1900, SHUT = 2600, MOVE = 2400, OPEN = 500, CYCLE = SHUT + MOVE + OPEN + MOVE;

    // the hero never opens all the way: it always reads as a box
    function heroFold() {
      if (reduced || clock < ASSEMBLE) return 1;
      var u = (clock - ASSEMBLE) % CYCLE;
      if (u < SHUT) return 1;
      u -= SHUT; if (u < MOVE) return 1 - .58 * ease(u / MOVE);
      u -= MOVE; if (u < OPEN) return .42;
      return .42 + .58 * ease((u - OPEN) / MOVE);
    }

    function lines(P, fl, alpha) {
      ctx.lineCap = 'round';
      LINES.forEach(function (l) {
        var a = P(fl[l[0]][l[1]]), b = P(fl[l[0]][l[2]]);
        ctx.globalAlpha = alpha * (l[3] ? 1 : .75);
        ctx.strokeStyle = l[3] ? accent : rgba(1);
        ctx.lineWidth = l[3] ? 1.6 : 1.2;
        ctx.setLineDash(l[3] ? [6, 5] : []);
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      });
      ctx.setLineDash([]);
    }
    function solid(P, fl, alpha) {
      fl.map(function (f) {
        var q = f.map(P);
        return { f: f, q: q, d: (q[0].d + q[1].d + q[2].d + q[3].d) / 4 };
      }).sort(function (a, b) { return b.d - a.d; }).forEach(function (o) {
        var a = o.f[0], b = o.f[1], c = o.f[3];
        var u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
        var n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
        var L = Math.hypot(n[0], n[1], n[2]) || 1;
        // fixed light on each axis: top brightest, one side mid, the other dark
        var lit = (Math.abs(n[2]) * 1 + Math.abs(n[0]) * .5 + Math.abs(n[1]) * .74) / L;
        ctx.globalAlpha = alpha;
        ctx.fillStyle = 'rgb(' + [255, 112, 44].map(function (k) { return Math.round(k * Math.min(1, .28 + lit * .74)); }).join(' ') + ')';
        ctx.beginPath();
        o.q.forEach(function (p, i) { if (i) ctx.lineTo(p.x, p.y); else ctx.moveTo(p.x, p.y); });
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = 'rgb(20 20 20 / .35)'; ctx.lineWidth = 1; ctx.stroke();
      });
    }
    function dimensions(P, alpha) {
      if (alpha <= 0) return;
      ctx.globalAlpha = alpha; ctx.strokeStyle = rgba(.5); ctx.fillStyle = rgba(.85); ctx.lineWidth = 1;
      ctx.font = '500 ' + (W < 480 ? 11 : 13) + 'px Inter, system-ui, sans-serif'; ctx.textAlign = 'center';
      var z = -FL - .13, x = 0;
      WID.forEach(function (len, i) {
        var a = P([x + .02, 0, z]), b = P([x + len - .02, 0, z]);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y - 4); ctx.lineTo(a.x, a.y + 4); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
        ctx.moveTo(b.x, b.y - 4); ctx.lineTo(b.x, b.y + 4); ctx.stroke();
        ctx.fillText(i % 2 ? '160 mm' : '220 mm', (a.x + b.x) / 2, a.y + 19);
        x += len;
      });
    }

    function draw() {
      if (!W) return;
      ctx.clearRect(0, 0, W, H);
      var t = demo ? s : heroFold(), fl = fold(t), b = bounds(fl), scale, vaz = az, vel = el;
      if (demo) {
        var k = ease(s / .8);
        var s0 = Math.min(W * .88 / 3.8, H * .74 / (LH + LD)), s1 = Math.min(W, H) * .5 / bounds(fold(1)).r;
        scale = s0 + (s1 - s0) * k;
        vaz += -.62 * k; vel += .52 * k;
        // open flaps stand taller than either end state: never let them leave the canvas
        var U = projector(vaz, vel, 1, 0, 0, b.c), mx = 0, my = 0;
        fl.forEach(function (f) { f.forEach(function (p) { var q = U(p); mx = Math.max(mx, Math.abs(q.x)); my = Math.max(my, Math.abs(q.y)); }); });
        scale = Math.min(scale, W * .47 / mx, H * .47 / my);
      } else scale = Math.min(W, H) * .45 / b.r;
      var P = projector(vaz, vel, scale, W / 2, H / 2, b.c);

      if (demo) {
        var full = ease((s - .72) / .24);
        dimensions(P, 1 - s / .12);
        if (full < 1) { cloud(P, fl, Math.min(1, s / .15) * (1 - full), 1); lines(P, fl, (1 - .55 * clamp(s / .3)) * (1 - full)); }
        if (full > 0) solid(P, fl, full);
      } else cloud(P, fl, 1, reduced ? 1 : Math.min(1, clock / ASSEMBLE));
      ctx.globalAlpha = 1;
    }
    function cloud(P, fl, alpha, build) {
      if (alpha <= 0) return;
      for (var i = 0; i < pts.length; i++) {
        var p = pts[i], to = onFace(fl[p.f], p.u, p.v);
        var k = build >= 1 ? 1 : easeOut(clamp((build - p.delay) / (1 - p.delay)));
        var q = P(k >= 1 ? to : [p.sx + (to[0] - p.sx) * k, p.sy + (to[1] - p.sy) * k, p.sz + (to[2] - p.sz) * k]);
        var near = Math.max(.15, Math.min(1, 1 - (q.d + .9) / 2)), z;
        if (p.k === 'crease') { ctx.fillStyle = accent; ctx.globalAlpha = alpha * (.25 + .75 * near); z = 2.4 * q.w; }
        else if (p.k === 'cut') { ctx.fillStyle = rgba(1); ctx.globalAlpha = alpha * (.12 + .5 * near); z = 1.7 * q.w; }
        else { ctx.fillStyle = rgba(1); ctx.globalAlpha = alpha * (.06 + .36 * near) * k; z = 1.5 * q.w; }
        ctx.fillRect(q.x - z / 2, q.y - z / 2, z, z);
      }
    }

    /* ---- run only while there is something to animate ------------------- */

    function moving() { return visible && !reduced && !paused && (demo ? !played : true); }
    function loop(now) {
      var dt = last === null ? 0 : Math.min(now - last, 100);
      last = now; clock += dt;
      if (demo) {                                   // one pass on first view, then it's the visitor's
        s = clamp((clock - 500) / 3800);
        if (s >= 1) played = true;
        show();
      } else if (!dragging) az += .14 * dt / 1000;
      draw();
      raf = moving() ? requestAnimationFrame(loop) : 0;
    }
    function sync() {
      if (moving() && !raf) { last = null; raf = requestAnimationFrame(loop); }
      if (!moving() && raf) { cancelAnimationFrame(raf); raf = 0; }
    }
    function nudge(dx, dy) {
      az += dx * .008;
      el = Math.max(demo ? -.45 : .1, Math.min(demo ? .8 : 1.3, el + dy * .006));
      if (!raf) draw();
    }

    /* ---- controls -------------------------------------------------------- */

    var bar = document.createElement('div'), slider, show = function () {};
    bar.className = 'stage-ctl';
    if (demo) {
      slider = document.createElement('input');
      slider.type = 'range'; slider.min = 0; slider.max = 100; slider.step = 1;
      slider.setAttribute('aria-label', 'Fold the drawing into a box');
      show = function () {
        var v = Math.round(s * 100);
        slider.value = v; slider.style.setProperty('--v', v + '%');
        slider.setAttribute('aria-valuetext', v < 8 ? 'Flat drawing' : v < 92 ? 'Folding, ' + v + '%' : 'Solid box');
      };
      slider.addEventListener('input', function () { played = true; s = slider.value / 100; show(); sync(); draw(); });
      var wrap = document.createElement('div');
      wrap.className = 'stage-range';
      wrap.appendChild(slider);
      wrap.insertAdjacentHTML('beforeend', '<div aria-hidden="true"><span>Flat drawing</span><span>Fold</span><span>Solid box</span></div>');
      bar.appendChild(wrap);
      show();
    } else if (!reduced) {
      var PAUSE = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5 3v10M11 3v10"/></svg>';
      var PLAY = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5 3l8 5-8 5z"/></svg>';
      var pb = button('Pause animation', PAUSE, function () {
        paused = !paused;
        pb.innerHTML = paused ? PLAY : PAUSE;
        pb.setAttribute('aria-label', paused ? 'Play animation' : 'Pause animation');
        sync();
      });
      bar.appendChild(pb);
    }
    bar.appendChild(button('Turn left', '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10 3L5 8l5 5"/></svg>', function () { nudge(-32, 0); }));
    bar.appendChild(button('Turn right', '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6 3l5 5-5 5"/></svg>', function () { nudge(32, 0); }));
    stage.insertAdjacentElement('afterend', bar);

    var px = 0, py = 0;
    canvas.addEventListener('pointerdown', function (e) {
      dragging = true; px = e.clientX; py = e.clientY;
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* not capturable */ }
    });
    canvas.addEventListener('pointermove', function (e) {
      if (!dragging) return;
      e.preventDefault();
      nudge(e.clientX - px, e.clientY - py);
      px = e.clientX; py = e.clientY;
    });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (n) {
      canvas.addEventListener(n, function () { dragging = false; });
    });
    canvas.addEventListener('keydown', function (e) {
      var d = { ArrowLeft: [-15, 0], ArrowRight: [15, 0], ArrowUp: [0, 20], ArrowDown: [0, -20] }[e.key];
      if (d) { nudge(d[0], d[1]); e.preventDefault(); }
    });

    /* ---- boot ------------------------------------------------------------ */

    function resize() {
      var rc = stage.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (!rc.width) return;
      W = rc.width; H = rc.height;
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      draw();                                       // resizing wipes a canvas
    }
    if (window.ResizeObserver) new ResizeObserver(resize).observe(stage);
    else window.addEventListener('resize', resize);
    resize();
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (en) { visible = en[en.length - 1].isIntersecting; sync(); },
        { threshold: demo ? .35 : 0 }).observe(canvas);
    } else { visible = true; sync(); }
  }

  Array.prototype.forEach.call(document.querySelectorAll('[data-fold]'), Stage);
})();
