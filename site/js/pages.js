/* Wanderlust Mission: the Mission numbers and the hut rankings.
   Data: js/huts.js (every hut on the list), js/rankings.js (scores), and the logbooks via window.WMApp. */
(function () {
  'use strict';
  var A = window.WMApp, R = window.WM_RANKINGS || { scale: 10, categories: [], huts: {} };
  var HUTS = A.HUTS, LOGS = A.LOGS, fmt = A.fmt, esc = A.esc, svg = A.svg;
  var $ = function (id) { return document.getElementById(id); };
  var TOTAL = A.meta.total, DONE = A.meta.visited;
  var RED = '#DA291C', INK = '#1B242C', GRANITE = '#5C6770', LINE = '#DCE1E5', SCREE = '#9AA6AE';
  var CANTON = { VS: 'Valais', GR: 'Graubünden', BE: 'Bern', UR: 'Uri', TI: 'Ticino', GL: 'Glarus', SG: 'St. Gallen', OW: 'Obwalden', SZ: 'Schwyz', VD: 'Vaud', AI: 'Appenzell Innerrhoden', NW: 'Nidwalden', FR: 'Fribourg', LU: 'Lucerne' };
  var visited = HUTS.filter(function (h) { return h.log; }).sort(function (a, b) { return a.no - b.no; });
  var day = function (iso) { var p = A.parts(iso); return p.d + ' ' + A.MON[p.m] + ' ' + p.y; };
  var time = function (iso) { var p = iso.split('-').map(Number); return Date.UTC(p[0], p[1] - 1, p[2]); };

  // =====================================================================
  // Mission: the numbers so far, and when the last hut might fall
  // =====================================================================
  function pace() {
    var now = Date.now(), first = time(visited[0].date), yearMs = 365.25 * 86400000;
    var all = visited.length / Math.max(0.5, (now - first) / yearMs);
    var recent = visited.filter(function (h) { return time(h.date) >= now - yearMs; }).length;
    var left = TOTAL - visited.length;
    return { now: now, first: first, all: all, recent: recent, left: left,
      endAll: now + (left / all) * yearMs, endRecent: recent ? now + (left / recent) * yearMs : null };
  }
  function mission() {
    var km = 0, gain = 0, days = 0, trips = 0, longest = null, steepest = null;
    LOGS.forEach(function (l) {
      if (!l.huts.length) return;
      trips++; km += l.km || 0; gain += l.gain || 0; days += l.dates.length;
      if (l.km && (!longest || l.km > longest.km)) longest = l;
      if (l.gain && (!steepest || l.gain > steepest.gain)) steepest = l;
    });
    var left = TOTAL - DONE, P = pace();
    var high = visited.slice().sort(function (a, b) { return b.ele - a.ele; })[0];
    var cantons = {}; visited.forEach(function (h) { cantons[h.c] = 1; });
    var yAll = new Date(P.endAll).getUTCFullYear(), yRec = P.endRecent ? new Date(P.endRecent).getUTCFullYear() : null;
    return '<div class="sheet" style="padding-top:34px"><h1>' + DONE + ' huts down, ' + left + ' to go</h1>' +
      '<p class="lede">Every one of the ' + TOTAL + ' Swiss Alpine Club huts, touched in person. No deadline.</p>' +
      '<div class="actions"><button type="button" class="btn" data-do="replay"><svg viewBox="0 0 20 20" width="15" height="15" aria-hidden="true"><path d="M6 4.5v11l9-5.5z" fill="currentColor"/></svg>Replay the mission</button>' +
      '<button type="button" class="btn is-quiet" data-do="rankings">Hut rankings</button></div>' +
      '<dl class="stats"><div><dt>Trips logged</dt><dd>' + trips + '</dd></div><div><dt>Days out</dt><dd>' + days + '</dd></div>' +
      '<div><dt>On foot</dt><dd>' + fmt(km) + '<small>km</small></dd></div><div><dt>Climbed</dt><dd>' + fmt(gain) + '<small>m</small></dd></div></dl>' +
      '<p class="note" style="margin-top:14px">That climbing is ' + fmt(gain / 8849, 1) + ' times the height of Everest from sea level.</p>' +

      '<section class="block"><h2>When the last hut falls</h2>' +
      '<p class="note">' + (yRec ? 'At the pace of the last twelve months, ' + P.recent + ' huts a year, the last one falls in <b>' + yRec + '</b>. ' : '') +
      'At the pace since the first hut, ' + fmt(P.all, 1) + ' a year, it falls in <b>' + yAll + '</b>.</p><div class="chart" id="m-proj"></div></section>' +

      '<section class="block"><h2>Records so far</h2><ul class="huts is-facts">' +
      '<li><b>Highest hut</b><span>' + esc(high.n) + ', ' + fmt(high.ele) + ' m</span></li>' +
      (longest ? '<li><b>Longest trip</b><span>' + esc(longest.title) + ', ' + fmt(longest.km, 1) + ' km</span></li>' : '') +
      (steepest ? '<li><b>Most climbing</b><span>' + esc(steepest.title) + ', ' + fmt(steepest.gain) + ' m</span></li>' : '') +
      '<li><b>Cantons</b><span>' + Object.keys(cantons).length + ' of ' + Object.keys(byCanton()).length + ' with huts on the list</span></li></ul></section>' +

      '<section class="block"><h2>Hut by hut, year by year</h2><div class="chart" id="m-years"></div></section>' +
      '<section class="block"><h2>By canton</h2><p class="note">Huts reached, out of those on my list in each canton.</p><div class="bars" id="m-cantons"></div></section>' +
      '<section class="block"><h2>By season</h2><div class="chart" id="m-seasons"></div></section>' +
      '<section class="block"><h2>The height ladder</h2><p class="note">Every hut on the list by altitude. Red marks are the ones I have reached.</p><div class="chart" id="m-ladder"></div></section>' +
      '<section class="block"><h2>Against the whole mission</h2><p class="note">The full list was estimated at about 750 km on foot and 125,000 m of climbing.</p><div class="bars">' +
      '<div><p><span>Huts</span><b>' + DONE + ' of ' + TOTAL + '</b></p><i style="--v:' + (DONE / TOTAL * 100).toFixed(1) + '%"></i></div>' +
      '<div><p><span>Distance</span><b>' + fmt(km) + ' of 750 km</b></p><i style="--v:' + Math.min(100, km / 750 * 100).toFixed(1) + '%"></i></div>' +
      '<div><p><span>Climbing</span><b>' + fmt(gain) + ' of 125,000 m</b></p><i style="--v:' + Math.min(100, gain / 125000 * 100).toFixed(1) + '%"></i></div></div></section></div>';
  }
  function byCanton() {
    var c = {};
    HUTS.forEach(function (h) { var o = c[h.c] || (c[h.c] = { all: 0, done: 0 }); o.all++; if (h.log) o.done++; });
    return c;
  }
  function tipOn(node, html) {
    node.addEventListener('pointerenter', function (e) { A.showTip(html, e.clientX, e.clientY - 4); });
    node.addEventListener('pointermove', function (e) { A.showTip(html, e.clientX, e.clientY - 4); });
    node.addEventListener('pointerleave', A.hideTip);
  }
  // a small column chart: one red bar per label, value written on top
  function columns(host, rows, unit) {
    var W = 400, H = 150, m = { t: 22, r: 4, b: 26, l: 4 }, max = Math.max.apply(null, rows.map(function (r) { return r.v; })) || 1;
    var s = svg('svg', { viewBox: '0 0 ' + W + ' ' + H, role: 'img', 'aria-label': rows.map(function (r) { return r.k + ': ' + r.v + ' ' + unit; }).join(', ') });
    var bw = Math.min(64, (W - m.l - m.r) / rows.length - 14), gap = (W - m.l - m.r - bw * rows.length) / rows.length;
    s.appendChild(svg('line', { x1: m.l, x2: W - m.r, y1: H - m.b, y2: H - m.b, stroke: LINE, 'stroke-width': 1 }));
    rows.forEach(function (r, i) {
      var x = m.l + gap / 2 + i * (bw + gap), h = (r.v / max) * (H - m.t - m.b), y = H - m.b - h;
      if (r.v > 0) {
        var rr = Math.min(4, h), bar = svg('path', { d: 'M' + x + ' ' + (H - m.b) + 'V' + (y + rr) + 'q0 -' + rr + ' ' + rr + ' -' + rr + 'h' + (bw - 2 * rr) + 'q' + rr + ' 0 ' + rr + ' ' + rr + 'V' + (H - m.b) + 'Z', fill: RED });
        s.appendChild(bar); tipOn(bar, '<b>' + r.k + '</b><br>' + r.v + ' ' + unit + (r.note ? '<br>' + r.note : ''));
      }
      s.appendChild(svg('text', { x: x + bw / 2, y: y - 6, 'text-anchor': 'middle', 'class': 'hutlabel' }, String(r.v)));
      s.appendChild(svg('text', { x: x + bw / 2, y: H - 8, 'text-anchor': 'middle' }, r.k));
    });
    host.appendChild(s);
  }
  function missionWire(root) {
    root.querySelectorAll('[data-do]').forEach(function (b) {
      b.addEventListener('click', function () {
        var d = b.dataset.do;
        if (d === 'replay') A.startReplay(); else openPage(d);
      });
    });
    // by year
    var years = {}, y0 = +visited[0].date.slice(0, 4), y1 = new Date().getFullYear(), y;
    for (y = y0; y <= y1; y++) years[y] = 0;
    visited.forEach(function (h) { years[+h.date.slice(0, 4)]++; });
    columns($('m-years'), Object.keys(years).map(function (k) { return { k: k, v: years[k] }; }), 'huts');
    // by season
    var S = [{ k: 'Winter', v: 0, note: 'December to February' }, { k: 'Spring', v: 0, note: 'March to May' }, { k: 'Summer', v: 0, note: 'June to August' }, { k: 'Autumn', v: 0, note: 'September to November' }];
    visited.forEach(function (h) { var mo = +h.date.slice(5, 7); S[mo === 12 || mo <= 2 ? 0 : mo <= 5 ? 1 : mo <= 8 ? 2 : 3].v++; });
    columns($('m-seasons'), S, 'huts');
    // by canton
    var C = byCanton(), host = $('m-cantons');
    Object.keys(C).sort(function (a, b) { return C[b].done - C[a].done || C[b].all - C[a].all; }).forEach(function (k) {
      var d = document.createElement('div');
      d.innerHTML = '<p><span>' + (CANTON[k] || k) + '</span><b>' + C[k].done + ' of ' + C[k].all + '</b></p><i style="--v:' + (C[k].done / C[k].all * 100).toFixed(1) + '%"></i>';
      host.appendChild(d);
    });
    ladder($('m-ladder'));
    projection($('m-proj'));
  }
  function ladder(host) {
    var W = 400, H = 96, m = { l: 6, r: 6 }, lo = 1400, hi = 3900;
    var X = function (e) { return m.l + ((e - lo) / (hi - lo)) * (W - m.l - m.r); };
    var s = svg('svg', { viewBox: '0 0 ' + W + ' ' + H, role: 'img', 'aria-label': 'All huts by altitude from 1,400 to 3,900 metres, with the ' + DONE + ' reached marked' });
    for (var e = 1500; e <= 3500; e += 500) {
      s.appendChild(svg('line', { x1: X(e), x2: X(e), y1: 26, y2: 70, stroke: LINE, 'stroke-width': 1 }));
      s.appendChild(svg('text', { x: X(e), y: 88, 'text-anchor': 'middle' }, fmt(e) + ' m'));
    }
    HUTS.forEach(function (h) { if (!h.log) s.appendChild(svg('line', { x1: X(h.ele), x2: X(h.ele), y1: 38, y2: 62, stroke: SCREE, 'stroke-width': 1.2 })); });
    visited.forEach(function (h) {
      var t = svg('line', { x1: X(h.ele), x2: X(h.ele), y1: 30, y2: 70, stroke: RED, 'stroke-width': 2.4, 'stroke-linecap': 'round' });
      s.appendChild(t);
      var hit = svg('rect', { x: X(h.ele) - 5, y: 26, width: 10, height: 48, fill: 'transparent' });
      s.appendChild(hit); tipOn(hit, '<b>' + esc(h.n) + '</b><br>' + fmt(h.ele) + ' m');
    });
    var top = visited.slice().sort(function (a, b) { return b.ele - a.ele; })[0];
    s.appendChild(svg('text', { x: X(top.ele), y: 20, 'text-anchor': 'middle', 'class': 'hutlabel' }, top.n + ', ' + fmt(top.ele) + ' m'));
    host.appendChild(s);
  }
  function projection(host) {
    var P = pace(), W = 400, H = 190, m = { t: 14, r: 44, b: 26, l: 34 };
    var end = Math.max(P.endAll, P.endRecent || 0), t0 = Date.UTC(new Date(P.first).getUTCFullYear(), 0, 1), t1 = Date.UTC(new Date(end).getUTCFullYear() + 1, 0, 1);
    var X = function (t) { return m.l + ((t - t0) / (t1 - t0)) * (W - m.l - m.r); }, Y = function (n) { return H - m.b - (n / TOTAL) * (H - m.t - m.b); };
    var s = svg('svg', { viewBox: '0 0 ' + W + ' ' + H, role: 'img', 'aria-label': 'Huts reached over time, with two projections to ' + TOTAL });
    [0, 50, 100, TOTAL].forEach(function (n) {
      s.appendChild(svg('line', { x1: m.l, x2: W - m.r, y1: Y(n), y2: Y(n), stroke: n === TOTAL ? GRANITE : LINE, 'stroke-width': 1, 'stroke-dasharray': n === TOTAL ? '3 3' : '' }));
      s.appendChild(svg('text', { x: m.l - 6, y: Y(n) + 4, 'text-anchor': 'end' }, String(n)));
    });
    var yA = new Date(t0).getUTCFullYear(), yB = new Date(t1).getUTCFullYear(), stepY = Math.max(1, Math.ceil((yB - yA) / 5));
    for (var y = yA; y < yB; y += stepY) s.appendChild(svg('text', { x: X(Date.UTC(y, 0, 1)), y: H - 8, 'text-anchor': y === yA ? 'start' : 'middle' }, String(y)));
    var lines = [[P.endAll, 'since the start']];
    if (P.endRecent) lines.push([P.endRecent, 'last 12 months']);
    lines.forEach(function (ln, i) {
      s.appendChild(svg('line', { x1: X(P.now), y1: Y(visited.length), x2: X(ln[0]), y2: Y(TOTAL), stroke: i ? RED : GRANITE, 'stroke-width': 2, 'stroke-dasharray': '2 5', 'stroke-linecap': 'round' }));
      var dot = svg('circle', { cx: X(ln[0]), cy: Y(TOTAL), r: 4.5, fill: '#fff', stroke: i ? RED : GRANITE, 'stroke-width': 2 });
      s.appendChild(dot);
      s.appendChild(svg('text', { x: X(ln[0]), y: Y(TOTAL) + (i ? 17 : -9), 'text-anchor': X(ln[0]) > W - 70 ? 'end' : 'middle', 'class': 'hutlabel' }, String(new Date(ln[0]).getUTCFullYear())));
      tipOn(dot, '<b>' + new Date(ln[0]).getUTCFullYear() + '</b><br>At the pace of ' + (i ? 'the last twelve months' : 'the whole mission so far'));
    });
    var d = 'M' + X(time(visited[0].date)).toFixed(1) + ' ' + Y(0).toFixed(1);
    visited.forEach(function (h, i) { d += 'H' + X(time(h.date)).toFixed(1) + 'V' + Y(i + 1).toFixed(1); });
    d += 'H' + X(P.now).toFixed(1);
    s.appendChild(svg('path', { d: d, fill: 'none', stroke: RED, 'stroke-width': 2.5, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
    s.appendChild(svg('circle', { cx: X(P.now), cy: Y(visited.length), r: 5, fill: RED, stroke: '#fff', 'stroke-width': 2 }));
    s.appendChild(svg('text', { x: X(P.now) + 9, y: Y(visited.length) + 13, 'class': 'hutlabel' }, visited.length + ' today'));
    host.appendChild(s);
  }

  // =====================================================================
  // The rankings page: one full-width sheet
  // =====================================================================
  var pageName = null;
  function openPage(name) {
    A.closeGallery(true);
    pageName = name;
    $('page-in').innerHTML = render();
    wireRankings();
    $('page').hidden = false; $('page').scrollTop = 0;
    $('nav-rankings').setAttribute('aria-pressed', 'true');
    if (location.hash !== '#' + name) history.replaceState(null, '', '#' + name);
    $('page-in').focus({ preventScroll: true });
  }
  function closePage(keepHash) {
    if ($('page').hidden) return;
    $('page').hidden = true; pageName = null;
    $('nav-rankings').removeAttribute('aria-pressed');
    if (!keepHash && /^#(rankings|effort)$/.test(location.hash)) history.replaceState(null, '', location.pathname + location.search);
  }

  // ---------- hut rankings ----------
  var sortBy = 'overall', sortDir = -1; // -1: best first, 1: lowest first
  function scoreOf(h) {
    var r = R.huts[h.n] || {}, sum = 0, n = 0;
    R.categories.forEach(function (c) { var v = r[c.id]; if (typeof v === 'number') { sum += v; n++; } });
    return { r: r, overall: n ? sum / n : null, rated: n };
  }
  // A grid: huts down the side, the things I score across the top. Any column sorts, high to low or low to high.
  function rankings() {
    var rows = visited.map(function (h) { var s = scoreOf(h); s.h = h; return s; });
    var any = rows.some(function (r) { return r.rated; });
    var val = function (r) { var v = sortBy === 'overall' ? r.overall : sortBy === 'hut' ? null : r.r[sortBy]; return typeof v === 'number' ? v : null; };
    rows.sort(function (a, b) {
      if (sortBy === 'hut') return sortDir * -1 * a.h.n.localeCompare(b.h.n, 'de');
      var x = val(a), y = val(b);
      if (x == null || y == null) return (x == null) - (y == null) || a.h.no - b.h.no; // unrated huts always sit at the bottom
      return sortDir * (x - y) || a.h.no - b.h.no;
    });
    var head = function (id, label, note, cls) {
      var on = sortBy === id, dir = on ? (sortDir < 0 ? 'descending' : 'ascending') : 'none';
      var next = on ? (sortDir < 0 ? 'lowest first' : 'highest first') : 'highest first';
      if (id === 'hut') { dir = on ? (sortDir < 0 ? 'ascending' : 'descending') : 'none'; next = on && sortDir < 0 ? 'Z to A' : 'A to Z'; }
      return '<th scope="col" class="' + (cls || '') + '" aria-sort="' + dir + '"><button type="button" data-sort="' + id + '" title="' + esc((note ? note + '. ' : '') + 'Sort ' + next) + '">' +
        '<span>' + esc(label) + '</span><i aria-hidden="true">' + (on ? (dir === 'descending' ? '▼' : '▲') : '↕') + '</i></button></th>';
    };
    var cell = function (v, cls, dp) {
      if (v === 'none') return '<td class="rk-c is-none ' + cls + '"><span>n/a</span></td>';
      if (typeof v !== 'number') return '<td class="rk-c is-empty ' + cls + '"><span aria-label="Not rated yet">–</span></td>';
      return '<td class="rk-c ' + cls + '" style="--s:' + clampN(v / R.scale).toFixed(2) + '"><b>' + (dp ? v.toFixed(1) : fmt(v, v % 1 ? 1 : 0)) + '</b></td>';
    };
    var h = tabs() + '<h1>Hut rankings</h1><p class="lede">Every hut I have reached, scored out of ' + R.scale + '. Select a column heading to rank the huts by it, and again to flip the order.</p>';
    if (!any) h += '<p class="rk-empty">No scores yet. The grid fills in as I rate each hut.</p>';
    h += '<div class="rk-wrap"><table class="rk"><thead><tr>' + head('hut', 'Hut', '', 'rk-h');
    R.categories.forEach(function (c) { h += head(c.id, c.label, c.note); });
    h += head('overall', 'Overall', 'Average of the scores given', 'rk-o') + '</tr></thead><tbody>';
    var rank = 0, ranked = sortBy !== 'hut';
    rows.forEach(function (r) {
      var has = ranked && val(r) != null; if (has) rank++;
      h += '<tr><th scope="row" class="rk-h" lang="de"><em>' + (has ? rank : '') + '</em><button type="button" data-log="' + r.h.log + '">' + esc(r.h.n) + '</button>' +
        '<span>' + (CANTON[r.h.c] || r.h.c) + ', ' + fmt(r.h.ele) + ' m</span>' + (r.r.note ? '<small>' + esc(r.r.note) + '</small>' : '') + '</th>';
      R.categories.forEach(function (c) { h += cell(r.r[c.id], sortBy === c.id ? 'is-sorted' : ''); });
      h += cell(r.overall == null ? null : Math.round(r.overall * 10) / 10, 'rk-o' + (sortBy === 'overall' ? ' is-sorted' : ''), true) + '</tr>';
    });
    h += '</tbody></table></div><div class="rk-key"><h2>What each score means</h2><dl>' + R.categories.map(function (c) { return '<div><dt>' + esc(c.label) + '</dt><dd>' + esc(c.note || '') + '</dd></div>'; }).join('') +
      '<div><dt>Overall</dt><dd>The average of the scores a hut has. “n/a” means it could not be judged, such as food at an unstaffed hut.</dd></div></dl></div>';
    return h;
  }
  function clampN(x) { return Math.max(0, Math.min(1, x)); }
  function render() { return pageName === 'effort' ? effort() : rankings(); }
  function tabs() {
    var b = function (id, label) { return '<button type="button" data-page="' + id + '" aria-pressed="' + (pageName === id) + '">' + label + '</button>'; };
    return '<div class="rk-tabs" role="group" aria-label="Tables">' + b('rankings', 'Hut ratings') + b('effort', 'Effort to reach') + '</div>';
  }

  // ---------- effort to reach each hut ----------
  // One row per SAC hut reached with the watch running. The leg is from the start of that day's recording
  // (or from the hut before it, if that was reached the same day) to the first arrival at the hut.
  var WATCH = window.WM_WATCH || {}, effRows = null, effBy = 'score', effDir = -1;
  var EFF = [
    { id: 'time', label: 'Time to hut', note: 'Clock time from setting off to arriving, stops included. Longer scores higher' },
    { id: 'gain', label: 'Climb', note: 'Metres climbed on the way to the hut. More scores higher' },
    { id: 'pace', label: 'Pace', note: 'Average speed over the leg, stops included. Faster scores higher' },
    { id: 'hr', label: 'Heart rate', note: 'Average heart rate on the way up. Higher scores higher' },
    { id: 'ele', label: 'Hut height', note: 'Height of the hut above sea level. Higher scores higher' },
    { id: 'wx', label: 'Weather', note: 'How rough it was at the hour I arrived: cold, gusts, rain or snow. Rougher scores higher' }
  ];
  function hav(a, b) {
    var r = Math.PI / 180, dl = (b[1] - a[1]) * r, dn = (b[0] - a[0]) * r;
    var x = Math.sin(dl / 2) * Math.sin(dl / 2) + Math.cos(a[1] * r) * Math.cos(b[1] * r) * Math.sin(dn / 2) * Math.sin(dn / 2);
    return 12742000 * Math.asin(Math.sqrt(x));
  }
  function weatherAt(l, T) { // the model's weather at the hut for clock time T (hours from midnight of day one)
    var d = Math.max(0, Math.min(l.weather.length - 1, Math.floor(T / 24))), day = l.weather[d];
    if (!day) return null;
    var x = Math.max(0, Math.min(16, T - 24 * d - 5)), i = Math.floor(x), j = Math.min(16, i + 1), t = x - i;
    var v = function (a) { return a[i] + (a[j] - a[i]) * t; };
    var temp = v(day.temp), rain = v(day.rain), gust = v(day.gusts);
    var snow = rain > 0.04 && (temp <= 0.8 || (day.snow > 0 && temp <= 2.5));
    // rough weather out of 10: up to 3.5 for cold (12° down to -10°), 3 for gusts (15 to 65 km/h), 3.5 for rain or snow (to 3 mm an hour)
    var rough = 3.5 * clampN((12 - temp) / 22) + 3 * clampN((gust - 15) / 50) + 3.5 * clampN(rain / 3);
    return { temp: temp, gust: gust, rain: rain, snow: snow, rough: rough };
  }
  function effortRows() {
    if (effRows) return effRows;
    var rows = [];
    LOGS.forEach(function (l) {
      var w = WATCH[l.id];
      if (!w || !l.track || !l.huts.length) return;
      var tr = l.track, cum = [0], i, prev = 0;
      for (i = 1; i < tr.length; i++) cum.push(cum[i - 1] + hav(tr[i - 1], tr[i]));
      var dayEnd = function (k) { return w.days[k].end + 24 * k + 0.02; }, dayStart = function (k) { return w.days[k].start + 24 * k - 0.02; };
      l.huts.forEach(function (h) {
        var bi = prev, bd = 1e9, ai, d;
        for (i = prev; i < tr.length; i++) { d = hav(tr[i], h.at); if (d < bd - 25) { bd = d; bi = i; } }
        ai = bi; for (i = prev; i <= bi; i++) if (hav(tr[i], h.at) < Math.max(bd + 40, 120)) { ai = i; break; }
        var s1 = Math.min(w.t.length - 1, Math.round(cum[ai] / w.step)), day = -1;
        w.days.forEach(function (x, k) { if (w.t[s1] >= dayStart(k) && w.t[s1] <= dayEnd(k)) day = k; });
        if (day < 0) { // the sample falls in the night between two recordings: it belongs to the end of the day before
          day = 0; w.days.forEach(function (x, k) { if (w.t[s1] > dayEnd(k)) day = k; });
          while (s1 > 0 && w.t[s1] > dayEnd(day)) s1--;
        }
        var s0 = Math.round(cum[prev] / w.step); while (s0 < s1 && w.t[s0] < dayStart(day)) s0++;
        var i0 = prev; while (i0 < ai && cum[i0] < s0 * w.step) i0++;
        var up = 0, ref = tr[i0][2];
        for (i = i0 + 1; i <= ai; i++) { if (tr[i][2] > ref + 4) { up += tr[i][2] - ref; ref = tr[i][2]; } else if (tr[i][2] < ref - 4) ref = tr[i][2]; }
        var hrs = w.t[s1] - w.t[s0], km = (cum[ai] - cum[i0]) / 1000, hs = 0, n = 0;
        for (i = s0; i <= s1; i++) if (w.hr && w.hr[i]) { hs += w.hr[i]; n++; }
        prev = ai;
        var m = null; HUTS.forEach(function (x) { if (x.log === l.id && hav(x.at, h.at) < 250) m = x; });
        if (!m || !h.sac || hrs <= 0 || !n) return;
        var wx = weatherAt(l, w.t[s1]);
        rows.push({ h: m, l: l, km: km, date: l.dates[Math.min(day, l.dates.length - 1)], wxAt: wx,
          v: { time: hrs, gain: up, pace: km / hrs, hr: hs / n, ele: m.ele, wx: wx ? wx.rough : null } });
      });
    });
    // each measure becomes a score from 0 (the lowest in the table) to 10 (the highest); the effort score is their average, out of 100
    EFF.forEach(function (c) {
      var vals = rows.map(function (r) { return r.v[c.id]; }).filter(function (x) { return x != null; });
      var lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals);
      rows.forEach(function (r) { r.s = r.s || {}; r.s[c.id] = r.v[c.id] == null ? null : hi > lo ? 10 * (r.v[c.id] - lo) / (hi - lo) : 5; });
    });
    rows.forEach(function (r) {
      var sum = 0, n = 0; EFF.forEach(function (c) { if (r.s[c.id] != null) { sum += r.s[c.id]; n++; } });
      r.s.score = n ? 10 * sum / n : null;
    });
    return (effRows = rows);
  }
  var hmin = function (h) { var m = Math.round(h * 60); return Math.floor(m / 60) + ':' + ('0' + m % 60).slice(-2); };
  function effort() {
    var rows = effortRows().slice();
    rows.sort(function (a, b) {
      if (effBy === 'hut') return effDir * -1 * a.h.n.localeCompare(b.h.n, 'de');
      var x = a.s[effBy], y = b.s[effBy];
      if (x == null || y == null) return (x == null) - (y == null);
      return effDir * (x - y) || a.h.no - b.h.no;
    });
    var head = function (id, label, note, cls) {
      var on = effBy === id, dir = on ? (effDir < 0 ? 'descending' : 'ascending') : 'none';
      var next = on ? (effDir < 0 ? 'lowest first' : 'highest first') : 'highest first';
      if (id === 'hut') { dir = on ? (effDir < 0 ? 'ascending' : 'descending') : 'none'; next = on && effDir < 0 ? 'Z to A' : 'A to Z'; }
      return '<th scope="col" class="' + (cls || '') + '" aria-sort="' + dir + '"><button type="button" data-sort="' + id + '" title="' + esc((note ? note + '. ' : '') + 'Sort ' + next) + '">' +
        '<span>' + esc(label) + '</span><i aria-hidden="true">' + (on ? (dir === 'descending' ? '▼' : '▲') : '↕') + '</i></button></th>';
    };
    var show = {
      time: function (r) { return ['<b>' + hmin(r.v.time) + '</b>', fmt(r.km, 1) + ' km']; },
      gain: function (r) { return ['<b>' + fmt(r.v.gain) + '</b>', 'm up']; },
      pace: function (r) { return ['<b>' + fmt(r.v.pace, 1) + '</b>', 'km/h']; },
      hr: function (r) { return ['<b>' + fmt(r.v.hr) + '</b>', 'bpm']; },
      ele: function (r) { return ['<b>' + fmt(r.v.ele) + '</b>', 'm']; },
      wx: function (r) {
        var w = r.wxAt; if (!w) return ['<span>–</span>', ''];
        return ['<b>' + Math.round(w.temp) + '°</b>', (w.rain >= 0.1 ? (w.snow ? 'snow, ' : 'rain, ') : 'dry, ') + 'gusts ' + Math.round(w.gust)];
      }
    };
    var h = tabs() + '<h1>Effort to reach</h1><p class="lede">How hard each hut was to get to, from my watch and the weather on the day. Select a column heading to rank the huts by it, and again to flip the order.</p>';
    h += '<div class="rk-wrap"><table class="rk rk-eff"><thead><tr>' + head('hut', 'Hut', '', 'rk-h');
    EFF.forEach(function (c) { h += head(c.id, c.label, c.note); });
    h += head('score', 'Effort score', 'Average of the six, out of 100', 'rk-o') + '</tr></thead><tbody>';
    var rank = 0;
    rows.forEach(function (r) {
      if (effBy !== 'hut') rank++;
      h += '<tr><th scope="row" class="rk-h" lang="de"><em>' + (effBy !== 'hut' ? rank : '') + '</em><button type="button" data-log="' + r.l.id + '">' + esc(r.h.n) + '</button>' +
        '<span>' + day(r.date) + ', ' + esc(r.l.kind.toLowerCase()) + '</span></th>';
      EFF.forEach(function (c) {
        var p = show[c.id](r);
        h += '<td class="rk-c ' + (effBy === c.id ? 'is-sorted' : '') + '" style="--s:' + clampN((r.s[c.id] || 0) / 10).toFixed(2) + '">' + p[0] + (p[1] ? '<small>' + p[1] + '</small>' : '') + '</td>';
      });
      h += '<td class="rk-c rk-o ' + (effBy === 'score' ? 'is-sorted' : '') + '" style="--s:' + clampN(r.s.score / 100).toFixed(2) + '"><b>' + Math.round(r.s.score) + '</b></td></tr>';
    });
    var have = {}; rows.forEach(function (r) { have[r.h.n] = 1; });
    var missing = visited.filter(function (x) { return !have[x.n]; }).map(function (x) { return x.n; });
    h += '</tbody></table></div><div class="rk-key"><h2>How the effort score works</h2>' +
      '<p>Each row is the leg to one hut: from setting off that day, or from the hut before it if I reached two in a day, to the moment I arrived. ' +
      'Each of the six measures is turned into a score from 0 for the lowest in the table to 10 for the highest. The effort score is the average of the six, out of 100, with every measure counting the same. ' +
      'The deeper the red, the higher that measure scored.</p><dl>' +
      EFF.map(function (c) { return '<div><dt>' + esc(c.label) + '</dt><dd>' + esc(c.note) + '.</dd></div>'; }).join('') + '</dl>' +
      '<p>Weather is the model’s hour at the hut, not a measurement: cold counts from 12° down to -10°, gusts from 15 to 65 km/h, rain or snow up to 3 mm an hour.' +
      (missing.length ? ' Not in the table, because the watch was not running: ' + esc(missing.join(', ')) + '.' : '') + '</p></div>';
    return h;
  }
  function wireRankings() {
    $('page-in').onclick = function (e) {
      var s = e.target.closest('[data-sort]'), l = e.target.closest('[data-log]'), t = e.target.closest('[data-page]');
      if (t) { if (t.dataset.page !== pageName) openPage(t.dataset.page); return; }
      if (s) {
        var key = s.dataset.sort;
        if (pageName === 'effort') { if (effBy === key) effDir = -effDir; else { effBy = key; effDir = -1; } }
        else if (sortBy === key) sortDir = -sortDir; else { sortBy = key; sortDir = -1; }
        var wrap = $('page-in').querySelector('.rk-wrap'), x = wrap ? wrap.scrollLeft : 0, y = $('page').scrollTop;
        $('page-in').innerHTML = render();
        $('page').scrollTop = y; wrap = $('page-in').querySelector('.rk-wrap'); if (wrap) wrap.scrollLeft = x;
        var again = $('page-in').querySelector('[data-sort="' + key + '"]'); if (again) again.focus({ preventScroll: true });
      } else if (l) { closePage(true); A.openLog(l.dataset.log); }
    };
  }

  // ---------- wiring ----------
  $('nav-rankings').addEventListener('click', function () { if (pageName === 'rankings') closePage(); else openPage('rankings'); });
  ['nav-logbook', 'nav-mission', 'nav-about', 'nav-photos', 'brand'].forEach(function (id) { $(id).addEventListener('click', function () { closePage(id === 'nav-photos'); }, true); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !$('page').hidden && $('lightbox').hidden) closePage(); });
  window.addEventListener('hashchange', function () {
    var id = location.hash.replace('#', '');
    if (id === 'rankings' || id === 'effort') openPage(id); else closePage(true);
  });
  if (/^#(rankings|effort)$/.test(location.hash)) openPage(location.hash.slice(1));

  // The effort score at the top of a logbook: one line per hut on that trip that is in the effort table.
  function fillEffort() {
    var slot = document.querySelector('#panel-body .effort-slot');
    if (!slot || slot.firstChild) return;
    var all = effortRows().slice().sort(function (a, b) { return b.s.score - a.s.score; });
    var mine = all.filter(function (r) { return r.l.id === slot.dataset.log; }).sort(function (a, b) { return a.h.no - b.h.no; });
    if (!mine.length) return;
    var nth = function (n) { return n === 1 ? 'The hardest' : n === all.length ? 'The easiest' : n + (n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th') + ' hardest'; };
    slot.innerHTML = '<div class="effort"><h2>Effort to reach</h2><ul>' + mine.map(function (r) {
      return '<li>' + (mine.length > 1 ? '<span lang="de">' + esc(r.h.n) + '</span>' : '') + '<b>' + Math.round(r.s.score) + '<small> / 100</small></b>' +
        '<i>' + nth(all.indexOf(r) + 1) + ' of ' + all.length + ' huts</i></li>';
    }).join('') + '</ul><p class="note">From time, climb, pace, heart rate, hut height and weather. <a href="#effort">See the full table</a></p></div>';
  }
  fillEffort();

  window.WMPages = { mission: mission, missionWire: missionWire, openPage: openPage, closePage: closePage, fillEffort: fillEffort };
})();
