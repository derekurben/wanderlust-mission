/* Winter on the Live view: the SLF avalanche bulletin as coloured regions, and the snow depth at every hut.
   Shown from November to May while Live is on. The bulletin is read straight from the SLF (aws.slf.ch, CAAML);
   snow depth is the MeteoSwiss forecast model's value at each hut, read through Open-Meteo. live.js calls sync(). */
(function () {
  'use strict';
  var A = window.WMApp, $ = function (id) { return document.getElementById(id); };
  var BULLETIN = 'https://aws.slf.ch/api/bulletin/caaml/en/geojson', KEY = 'wm-snow-v1', FRESH = 30 * 60000;
  var LEVEL = { low: 1, moderate: 2, considerable: 3, high: 4, very_high: 5 };
  var WORD = ['', 'Low', 'Moderate', 'Considerable', 'High', 'Very high'];
  var COLOUR = ['', '#CCFF66', '#FFFF00', '#FF9900', '#FF0000', '#8C0019']; // the European avalanche danger colours
  var SUB = { minus: '-', neutral: '=', plus: '+' };
  var live = false, want = true, bul = null, bulAt = 0, snow = null, marks = null, popup = null, wired = false;

  function inSeason() {
    var m = +new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Zurich', month: 'numeric' }).format(new Date());
    return m >= 11 || m <= 5;
  }
  function when(iso) {
    return new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Zurich', weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(iso));
  }

  // ---- the bulletin ----
  function loadBulletin() {
    if (bul && Date.now() - bulAt < FRESH) return Promise.resolve(bul);
    return fetch(BULLETIN).then(function (r) { if (!r.ok) throw new Error('bulletin ' + r.status); return r.json(); }).then(function (g) {
      var until = null, feats = [];
      g.features.forEach(function (f) {
        var p = f.properties, d = p.dangerRatings;
        if (!d || !d.length) return; // regions with no rating are left clear
        var top = d.slice().sort(function (a, b) { return (LEVEL[b.mainValue] || 0) - (LEVEL[a.mainValue] || 0); })[0];
        var lv = LEVEL[top.mainValue] || 0; if (!lv) return;
        var sub = top.customData && top.customData.CH && SUB[top.customData.CH.subdivision] || '';
        var texts = (p.avalancheProblems || []).map(function (q) { return q.customData && q.customData.CH && q.customData.CH.coreZoneText; }).filter(Boolean);
        if (p.validTime && p.validTime.endTime) until = p.validTime.endTime;
        feats.push({ type: 'Feature', geometry: f.geometry, properties: { lv: lv, sub: sub, name: (p.regions || []).map(function (r) { return r.name; }).join(', '),
          texts: JSON.stringify(texts), until: p.validTime ? p.validTime.endTime : '' } });
      });
      bulAt = Date.now();
      return (bul = { data: { type: 'FeatureCollection', features: feats }, until: until, n: feats.length });
    });
  }

  // ---- snow at the huts ----
  function loadSnow() {
    try { var hit = JSON.parse(localStorage.getItem(KEY) || 'null'); if (hit && Date.now() - hit.at < FRESH && hit.v.length === A.HUTS.length) return Promise.resolve(hit.v); } catch (e) { /* fine */ }
    var jobs = [], N = 75;
    for (var i = 0; i < A.HUTS.length; i += N) (function (part) {
      var u = 'https://api.open-meteo.com/v1/forecast?latitude=' + part.map(function (h) { return h.at[1].toFixed(4); }).join(',') +
        '&longitude=' + part.map(function (h) { return h.at[0].toFixed(4); }).join(',') + '&elevation=' + part.map(function (h) { return Math.round(h.ele); }).join(',') +
        '&current=snow_depth&hourly=snowfall&past_days=1&forecast_days=1&models=meteoswiss_icon_ch1&timezone=Europe%2FZurich';
      jobs.push(fetch(u).then(function (r) { if (!r.ok) throw new Error('snow ' + r.status); return r.json(); }).then(function (j) {
        return (Array.isArray(j) ? j : [j]).map(function (p) {
          var now = p.current.time.slice(0, 13), k = 0, fresh = 0, n;
          p.hourly.time.forEach(function (t, i) { if (t.slice(0, 13) <= now) k = i; });
          for (n = Math.max(0, k - 23); n <= k; n++) fresh += p.hourly.snowfall[n] || 0;
          return [p.current.snow_depth == null ? null : Math.round(p.current.snow_depth * 100), Math.round(fresh)]; // cm on the ground, cm of new snow in 24 h
        });
      }));
    })(A.HUTS.slice(i, i + N));
    return Promise.all(jobs).then(function (parts) {
      var v = [].concat.apply([], parts);
      try { localStorage.setItem(KEY, JSON.stringify({ at: Date.now(), v: v })); } catch (e) { /* fine */ }
      return v;
    });
  }
  function snowMarks() {
    if (marks || !snow) return;
    var map = A.map();
    marks = A.HUTS.map(function (h, i) {
      var s = snow[i]; if (!s || s[0] == null) return null;
      var node = A.el('div', 'snowchip' + (s[0] < 1 ? ' is-bare' : ''), (s[0] < 1 ? 'no snow' : s[0] + ' cm') + (s[1] >= 1 ? '<small>+' + s[1] + '</small>' : ''));
      return new maplibregl.Marker({ element: node, anchor: 'top', offset: [0, 9] }).setLngLat(h.at).addTo(map);
    });
  }
  function zoomed() { $('map').classList.toggle('snow-near', A.map().getZoom() >= 8.8); }

  // ---- the map ----
  function addLayers() {
    var map = A.map();
    if (map.getSource('ava')) return;
    map.addSource('ava', { type: 'geojson', data: { type: 'FeatureCollection', features: [] },
      attribution: 'Avalanche bulletin: <a href="https://www.slf.ch" target="_blank" rel="noopener">WSL Institute for Snow and Avalanche Research SLF</a>' });
    var under = map.getLayer('route-case') ? 'route-case' : undefined;
    map.addLayer({ id: 'ava-fill', type: 'fill', source: 'ava', layout: { visibility: 'none' },
      paint: { 'fill-color': ['match', ['get', 'lv'], 1, COLOUR[1], 2, COLOUR[2], 3, COLOUR[3], 4, COLOUR[4], 5, COLOUR[5], '#888'],
        'fill-opacity': ['interpolate', ['linear'], ['zoom'], 7, 0.42, 11, 0.3, 13, 0.2] } }, under);
    map.addLayer({ id: 'ava-line', type: 'line', source: 'ava', layout: { visibility: 'none' },
      paint: { 'line-color': '#1B242C', 'line-opacity': 0.35, 'line-width': 0.8 } }, under);
    if (wired) return; wired = true;
    var busyLayers = ['ghost', 'route-hit', 'links-hit', 'shots'];
    map.on('click', 'ava-fill', function (e) {
      var others = map.queryRenderedFeatures(e.point, { layers: busyLayers.filter(function (id) { return map.getLayer(id); }) });
      if (others.length || !e.features.length) return; // a hut or a route under the finger comes first
      var p = e.features[0].properties, texts = JSON.parse(p.texts || '[]');
      if (popup) popup.remove();
      popup = new maplibregl.Popup({ maxWidth: '320px', className: 'ava-pop' }).setLngLat(e.lngLat).setHTML(
        '<p class="ava-lv"><i style="background:' + COLOUR[p.lv] + '"></i><b>' + p.lv + p.sub + ' ' + WORD[p.lv] + '</b></p>' +
        '<h3>' + A.esc(p.name) + '</h3>' + texts.map(function (t) { return '<p>' + A.esc(t) + '</p>'; }).join('') +
        '<p class="ava-foot">' + (p.until ? 'Valid until ' + when(p.until) + '. ' : '') +
        '<a href="https://whiterisk.ch/en/conditions" target="_blank" rel="noopener">Read the full bulletin</a> from the <a href="https://www.slf.ch" target="_blank" rel="noopener">SLF</a> before any tour.</p>').addTo(map);
    });
    map.on('zoom', zoomed);
  }
  function paint() {
    var map = A.map(), vis = live && want && inSeason();
    if (map.getLayer('ava-fill')) {
      map.setLayoutProperty('ava-fill', 'visibility', vis && bul ? 'visible' : 'none');
      map.setLayoutProperty('ava-line', 'visibility', vis && bul ? 'visible' : 'none');
    }
    if (!vis && popup) { popup.remove(); popup = null; }
    $('map').classList.toggle('snow-on', vis && !!snow); zoomed();
    var box = $('live-winter'); if (!box) return;
    box.hidden = !(live && inSeason());
    $('live-ava').setAttribute('aria-pressed', String(want));
    $('live-ava-key').hidden = !vis;
    $('live-ava-text').innerHTML = !want ? 'Avalanche danger and hut snow depths are switched off.' :
      !bul && !snow ? 'Loading the avalanche bulletin…' :
      (bul ? 'Avalanche danger by region' + (bul.until ? ', valid until ' + when(bul.until) : '') + '. Select a region for its detail. ' : 'The avalanche bulletin could not be read just now. ') +
      (snow ? 'Zoom in for the snow depth at each hut, with new snow in the last 24 hours.' : '');
  }
  function sync(isLive) {
    live = isLive;
    if (!A.mapReady()) return;
    if (live && want && inSeason()) {
      addLayers();
      if (!bul || Date.now() - bulAt >= FRESH) loadBulletin().then(function (b) { A.map().getSource('ava').setData(b.data); paint(); }).catch(function () { bul = null; paint(); });
      if (!snow) loadSnow().then(function (v) { snow = v; snowMarks(); paint(); }).catch(function () { paint(); });
    }
    paint();
  }
  var btn = $('live-ava');
  if (btn) btn.addEventListener('click', function () { want = !want; sync(live); });

  window.WMWinter = { sync: sync, state: function () { return { live: live, want: want, season: inSeason(), regions: bul ? bul.n : 0, huts: snow ? snow.length : 0 }; } };
})();
