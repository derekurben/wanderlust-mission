/* Little 3D models of the huts, drawn by hand from my own photos of them. A test with three huts.
   Each model is a handful of boxes, gabled blocks and flat details measured in metres (x east, y north, z up).
   They are drawn on a small canvas pinned to the hut, turned and tilted to match the map's camera, so the
   model sits in the scene like the terrain does. No 3D library: faces are sorted far to near and painted.
   Sizes and which way each hut faces are judged by eye, not surveyed. */
(function () {
  'use strict';
  var A = window.WMApp, RAD = Math.PI / 180;

  // ---------- building blocks ----------
  function face(pts, c, o) { o = o || {}; return { pts: pts, c: c, ds: !!o.ds, decals: [], mid: o.mid || null }; }
  // a flat detail on a face: u metres along its bottom edge from the first corner, v metres up it
  function decal(f, u, v, w, h, c) {
    var p = f.pts, a = p[0], ux = sub(p[1], a), vx = sub(p[p.length - 1], a), ul = len(ux), vl = len(vx);
    ux = mul(ux, 1 / ul); vx = mul(vx, 1 / vl);
    var at = function (uu, vv) { return add(a, add(mul(ux, uu), mul(vx, vv))); };
    f.decals.push({ pts: [at(u, v), at(u + w, v), at(u + w, v + h), at(u, v + h)], c: c });
    return f;
  }
  function win(f, u, v, shutter, w, h) { // glass, with a shutter either side
    w = w || 0.9; h = h || 1.1;
    decal(f, u, v, w, h, '#27323A');
    if (shutter) { decal(f, u - 0.5, v, 0.45, h, shutter); decal(f, u + w + 0.05, v, 0.45, h, shutter); }
  }
  function add(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
  function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  function mul(a, k) { return [a[0] * k, a[1] * k, a[2] * k]; }
  function len(a) { return Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]); }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }

  // a box centred on x, y with its base at z. Returns its faces by name: S N W E top.
  function box(x, y, z, w, d, h, c, top) {
    var x0 = x - w / 2, x1 = x + w / 2, y0 = y - d / 2, y1 = y + d / 2, z1 = z + h, mid = [x, y, z + h / 2];
    return {
      S: face([[x0, y0, z], [x1, y0, z], [x1, y0, z1], [x0, y0, z1]], c, { mid: mid }),
      N: face([[x1, y1, z], [x0, y1, z], [x0, y1, z1], [x1, y1, z1]], c, { mid: mid }),
      W: face([[x0, y1, z], [x0, y0, z], [x0, y0, z1], [x0, y1, z1]], c, { mid: mid }),
      E: face([[x1, y0, z], [x1, y1, z], [x1, y1, z1], [x1, y0, z1]], c, { mid: mid }),
      top: face([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], top || c, { mid: mid })
    };
  }
  // a block with a pitched roof whose ridge runs east-west. wall: height to the eaves; rise: eaves to ridge.
  function gabled(x, y, z, w, d, wall, rise, c, roof, over) {
    over = over == null ? 0.6 : over;
    var x0 = x - w / 2, x1 = x + w / 2, y0 = y - d / 2, y1 = y + d / 2, ze = z + wall, zr = ze + rise, mid = [x, y, z + wall / 2];
    var k = rise / (d / 2), drop = over * k; // the roof carries on past the wall, lower
    return {
      S: face([[x0, y0, z], [x1, y0, z], [x1, y0, ze], [x0, y0, ze]], c, { mid: mid }),
      N: face([[x1, y1, z], [x0, y1, z], [x0, y1, ze], [x1, y1, ze]], c, { mid: mid }),
      W: face([[x0, y1, z], [x0, y0, z], [x0, y0, ze], [x0, y, zr], [x0, y1, ze]], c, { mid: mid }),
      E: face([[x1, y0, z], [x1, y1, z], [x1, y1, ze], [x1, y, zr], [x1, y0, ze]], c, { mid: mid }),
      roofS: face([[x0 - over, y0 - over, ze - drop], [x1 + over, y0 - over, ze - drop], [x1 + over, y, zr], [x0 - over, y, zr]], roof, { ds: true }),
      roofN: face([[x1 + over, y1 + over, ze - drop], [x0 - over, y1 + over, ze - drop], [x0 - over, y, zr], [x1 + over, y, zr]], roof, { ds: true })
    };
  }
  function flag(x, y, z, h, c, c2) {
    var p = box(x, y, z, 0.16, 0.16, h, '#D9DDE0');
    var f = face([[x, y, z + h - 1.5], [x + 2.0, y, z + h - 1.5], [x + 2.0, y, z + h - 0.1], [x, y, z + h - 0.1]], c, { ds: true });
    if (c2) { decal(f, 0.82, 0.25, 0.36, 0.9, c2); decal(f, 0.55, 0.52, 0.9, 0.36, c2); } // a cross
    return [p.S, p.N, p.W, p.E, p.top, f];
  }
  function all() { var out = []; for (var i = 0; i < arguments.length; i++) { var o = arguments[i]; if (Array.isArray(o)) out = out.concat(o); else for (var k in o) out.push(o[k]); } return out; }
  
  // ---------- the huts ----------
  var STONE = '#9A9B97', GRANITE = '#B9B7AE', SLATE = '#3B4046', TIN = '#A9ADAE', TIMBER = '#8A4B32', ROCK = '#8D8E86';
  var MODELS = {
    // Leglerhütte: the old timber hut with a tin roof, a lean-to on its east end, the grey flat-roofed
    // extension behind it and a small stone shelter off to the east.
    legler: { name: 'Leglerhütte', turn: 20, build: function () {
      var old = gabled(0, 0, 0.8, 13, 8, 4.4, 3.4, TIMBER, TIN, 0.7), base = box(0, 0, 0, 13.2, 8.2, 0.8, STONE);
      [1.6, 4.2, 6.8, 9.6].forEach(function (u) { win(old.S, u, 2.6, null); });
      [1.6, 6.8, 9.6].forEach(function (u) { win(old.S, u, 0.5, null); });
      decal(old.S, 4.1, 0, 1.1, 2.1, '#5B2F20'); // door
      win(old.E, 3.5, 2.7, null); win(old.E, 3.5, 5.2, null, 0.8, 0.9);
      var lean = box(8.6, -0.6, 0, 4.2, 6.6, 3.0, TIMBER, TIN);
      var ext = box(-5.5, 7.6, 0, 9.5, 7.5, 8.6, '#7C7F80', '#8E9192');
      [1.2, 3.6, 6.4].forEach(function (u) { win(ext.S, u, 5.6, null, 0.8, 1.2); win(ext.S, u, 2.6, null, 0.8, 1.2); });
      [1.4, 4.4].forEach(function (u) { win(ext.E, u, 5.6, null, 0.8, 1.2); });
      var shed = box(15.5, -3.5, 0, 3.6, 3.0, 2.6, STONE, '#6F7275');
      decal(shed.S, 1.2, 0, 0.9, 1.9, '#5B2F20');
      var ch = box(1.5, 0.6, 7.6, 0.7, 0.7, 1.6, STONE);
      return all(base, ext, old, lean, shed, ch, flag(12.5, -6.5, 0, 6.5, '#DA291C', '#FFFFFF'));
    } },
    // Kröntenhütte: a stone hut under a steep slate roof with skylights, yellow and black Uri shutters,
    // on a stone terrace.
    kroenten: { name: 'Kröntenhütte', turn: -30, build: function () {
      var h = gabled(0, 0, 0, 14, 9.5, 4.6, 4.6, STONE, SLATE, 0.5), Y = '#E8C21C';
      [2.0, 5.2, 8.4, 11.2].forEach(function (u) { win(h.S, u, 2.9, Y, 0.8, 1.0); });
      [2.0, 11.2].forEach(function (u) { win(h.S, u, 0.9, Y, 0.8, 1.0); });
      decal(h.S, 6.2, 0, 1.2, 2.1, '#4A3324');
      win(h.E, 2.2, 1.0, Y, 0.8, 1.0); win(h.E, 6.2, 1.0, Y, 0.8, 1.0); win(h.E, 2.2, 3.2, Y, 0.8, 1.0); win(h.E, 6.2, 3.2, Y, 0.8, 1.0);
      win(h.E, 4.3, 5.6, null, 0.8, 0.9);
      [3.0, 6.0, 9.0].forEach(function (u) { decal(h.roofS, u, 2.6, 1.0, 1.2, '#C9D6DE'); }); // skylights
      var porch = box(-1.0, -5.6, 0, 5.0, 1.8, 2.5, '#6B5846', SLATE);
      var ch = box(-4.0, 1.0, 8.2, 0.8, 0.8, 1.7, STONE);
      return all(h, porch, ch, flag(8.5, -9, 0, 6.5, '#DA291C', '#FFFFFF'));
    } },
    // Salbithütte: a pale granite hut with a dark roof, blue and white shutters, a red balcony on the
    // valley side, and a lower stone terrace building below it with the Uri flag.
    salbit: { name: 'Salbithütte', turn: 35, build: function () {
      var h = gabled(0, 0, 0, 11.5, 8.5, 5.4, 3.6, GRANITE, '#4A3F3C', 0.6), B = '#3F7FB5';
      [2.2, 5.0].forEach(function (u) { win(h.E, u, 3.4, B); });
      decal(h.E, 3.6, 1.4, 0.9, 0.5, '#2B2F33'); // the hut sign
      [1.6, 4.4, 7.4, 9.8].forEach(function (u) { win(h.S, u, 3.3, B, 0.8, 1.0); win(h.S, u, 0.9, B, 0.8, 1.0); });
      var balcony = box(0, -4.9, 2.7, 9.0, 1.2, 0.9, '#B5382C');
      var ch = box(-3.6, 0.4, 7.6, 0.9, 0.9, 1.9, '#77736C');
      var annex = box(-2.5, -11.5, -3.2, 8.0, 5.5, 3.2, GRANITE, '#8B8A84');
      [1.4, 4.2, 6.2].forEach(function (u) { win(annex.S, u, 1.1, null, 0.7, 0.9); });
      return all(annex, h, balcony, ch, flag(-7.5, -11.5, 0, 7.5, '#F2C81A', '#1B242C'));
    } }
  };

  // ---------- drawing ----------
  var built = {};
  function get(id) {
    if (!MODELS[id]) return null;
    if (!built[id]) {
      var m = MODELS[id], faces = m.build(), c = Math.cos(m.turn * RAD), s = Math.sin(m.turn * RAD), R = 0;
      var spin = function (p) { return [p[0] * c + p[1] * s, -p[0] * s + p[1] * c, p[2]]; }; // turn the whole hut to its bearing
      faces.forEach(function (f) {
        f.pts = f.pts.map(spin); f.decals.forEach(function (d) { d.pts = d.pts.map(spin); }); if (f.mid) f.mid = spin(f.mid);
        var n = cross(sub(f.pts[1], f.pts[0]), sub(f.pts[f.pts.length - 1], f.pts[0])); n = mul(n, 1 / (len(n) || 1));
        var ctr = [0, 0, 0]; f.pts.forEach(function (p) { ctr = add(ctr, p); }); ctr = mul(ctr, 1 / f.pts.length);
        if (f.mid && (n[0] * (ctr[0] - f.mid[0]) + n[1] * (ctr[1] - f.mid[1]) + n[2] * (ctr[2] - f.mid[2])) < 0) n = mul(n, -1); // normals point out of the block
        f.n = n; f.ctr = ctr;
        f.pts.forEach(function (p) { R = Math.max(R, Math.sqrt(p[0] * p[0] + p[1] * p[1]), Math.abs(p[2])); });
      });
      built[id] = { faces: faces, R: R, name: m.name };
    }
    return built[id];
  }
  function shade(hex, k) {
    var n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
    return 'rgb(' + Math.round(Math.min(255, r * k)) + ',' + Math.round(Math.min(255, g * k)) + ',' + Math.round(Math.min(255, b * k)) + ')';
  }
  // bearing: the compass direction at the top of the view. pitch: 0 looks straight down, 90 along the ground.
  function draw(cv, id, bearing, pitch, sizePx) {
    var m = get(id); if (!m) return;
    var dpr = Math.min(2, window.devicePixelRatio || 1), W = cv.clientWidth || sizePx, H = cv.clientHeight || sizePx;
    if (cv.width !== W * dpr) { cv.width = W * dpr; cv.height = H * dpr; }
    var g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    var b = bearing * RAD, p = Math.max(0, Math.min(80, pitch)) * RAD, sb = Math.sin(b), cb = Math.cos(b), sp = Math.sin(p), cp = Math.cos(p);
    var s = (Math.min(W, H) / 2 - 4) / m.R, cx = W / 2, cy = H * 0.62;
    var px = function (q) { var r = q[0] * cb - q[1] * sb, f = q[0] * sb + q[1] * cb; return [cx + r * s, cy - (f * cp + q[2] * sp) * s]; };
    var near = function (q) { return q[2] * cp - (q[0] * sb + q[1] * cb) * sp; };
    var view = [-sb * sp, -cb * sp, cp], L = [-0.45, -0.55, 0.7]; // towards the camera; towards the light (from the south-west, high)
    var list = [];
    m.faces.forEach(function (f) {
      var facing = f.n[0] * view[0] + f.n[1] * view[1] + f.n[2] * view[2];
      if (!f.ds && facing <= 0.001) return;
      var n = facing < 0 ? mul(f.n, -1) : f.n, lit = Math.max(0, n[0] * L[0] + n[1] * L[1] + n[2] * L[2]);
      list.push({ f: f, d: near(f.ctr), k: 0.62 + 0.5 * lit });
    });
    list.sort(function (x, y) { return x.d - y.d; });
    // a soft shadow on the ground under the hut, so it sits on the map and does not float
    g.save(); g.translate(cx, cy); g.scale(1, Math.max(0.25, cp));
    var sh = g.createRadialGradient(0, 0, m.R * s * 0.2, 0, 0, m.R * s * 0.95);
    sh.addColorStop(0, 'rgba(27,36,44,.38)'); sh.addColorStop(1, 'rgba(27,36,44,0)');
    g.fillStyle = sh; g.beginPath(); g.arc(0, 0, m.R * s, 0, 7); g.fill(); g.restore();
    var poly = function (pts, fill, line) {
      g.beginPath(); pts.forEach(function (q, i) { var a = px(q); if (i) g.lineTo(a[0], a[1]); else g.moveTo(a[0], a[1]); }); g.closePath();
      g.fillStyle = fill; g.fill(); if (line) { g.strokeStyle = line; g.lineWidth = 0.6; g.stroke(); }
    };
    list.forEach(function (o) {
      poly(o.f.pts, shade(o.f.c, o.k), 'rgba(27,36,44,.28)');
      o.f.decals.forEach(function (d) { poly(d.pts, shade(d.c, o.k)); });
    });
  }

  // ---------- on the map: a model above each of these huts once the map is close ----------
  var NEAR = 12.2, marks = [], lastKey = '';
  function onMap() {
    var map = A.map();
    Object.keys(MODELS).forEach(function (id) {
      var log = A.BY_ID[id]; if (!log || !log.huts.length) return;
      var cv = document.createElement('canvas'); cv.className = 'hutmodel'; cv.setAttribute('aria-hidden', 'true');
      marks.push({ id: id, cv: cv, mk: new maplibregl.Marker({ element: cv, anchor: 'bottom', offset: [0, -14] }).setLngLat(log.huts[log.huts.length - 1].at).addTo(map) });
    });
    var tick = function () {
      var show = map.getZoom() >= NEAR;
      document.getElementById('map').classList.toggle('models-on', show);
      if (!show) { lastKey = ''; return; }
      var key = map.getBearing().toFixed(1) + '/' + map.getPitch().toFixed(1);
      if (key === lastKey) return; lastKey = key;
      marks.forEach(function (m) { draw(m.cv, m.id, map.getBearing(), Math.max(38, map.getPitch()), 132); }); // never quite top-down, or only roofs show
    };
    map.on('move', tick); map.on('zoom', tick); tick();
  }

  // ---------- in a logbook: a model that turns slowly, and can be dragged round ----------
  function viewer(id) {
    if (!get(id)) return null;
    var cv = document.createElement('canvas'); cv.className = 'hutmodel-view'; cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', 'A small 3D model of ' + built[id].name + '. Drag to turn it.');
    var ang = 150, drag = null, still = window.matchMedia('(prefers-reduced-motion: reduce)').matches, last = 0;
    var frame = function (t) {
      if (!document.body.contains(cv)) return; // the logbook closed
      if (!drag && !still && last) ang += (t - last) * 0.012;
      last = t; draw(cv, id, ang, 62, 220);
      requestAnimationFrame(frame);
    };
    cv.addEventListener('pointerdown', function (e) { drag = { x: e.clientX, a: ang }; cv.setPointerCapture(e.pointerId); });
    cv.addEventListener('pointermove', function (e) { if (drag) ang = drag.a - (e.clientX - drag.x) * 0.8; });
    cv.addEventListener('pointerup', function () { drag = null; }); cv.addEventListener('pointercancel', function () { drag = null; });
    setTimeout(function () { requestAnimationFrame(frame); }, 0);
    return cv;
  }
  // app.js leaves a slot in the hut section of a logbook; fill any that have a model
  function fill() {
    [].forEach.call(document.querySelectorAll('#panel-body .model-slot'), function (slot) {
      if (slot.firstChild) return;
      var cv = viewer(slot.dataset.log); if (!cv) return;
      slot.appendChild(cv);
      var cap = document.createElement('p'); cap.className = 'note'; cap.textContent = 'A model of the hut, built by hand from my photos. Drag to turn it.'; slot.appendChild(cap);
    });
  }

  window.WMModels = { fill: fill, draw: draw, has: function (id) { return !!MODELS[id]; } };
  var wait = setInterval(function () { if (A.mapReady()) { clearInterval(wait); onMap(); fill(); } }, 300);
})();
