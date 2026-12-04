#!/usr/bin/env python3
"""Hut-to-hut links: walking routes between neighbouring SAC huts, for the main map.

For every hut it asks a trail router for the way on foot to its nearest neighbours, keeps the ones that fit in a
day, and leaves each hut with its one or two quickest links. Routing is BRouter (brouter.de) on OpenStreetMap
trail data, which carries the Swiss hiking network and its SAC grades. Run by .github/workflows/hut-links.yml,
because the routing service has to be reached from the open internet.

Writes source/hut_links.json (every route tried, without geometry) and site/js/links.js (what the map draws)."""
import json, math, os, re, sys, time, urllib.request, urllib.error

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
NEAR_KM, NEAR_N = 11.0, 4        # candidates: the 4 nearest huts within 11 km as the crow flies
PAUSE = 4.0                      # seconds between requests: the router is a free public service
DAY_H, PER_HUT = 8.0, 2          # keep routes up to 8 h walking; each hut keeps its 2 quickest
PROFILES = ['hiking-mountain', 'hiking-beta', 'trekking']
BASE = 'https://brouter.de/brouter'
SAC = {'hiking': 1, 'mountain_hiking': 2, 'demanding_mountain_hiking': 3, 'alpine_hiking': 4,
       'demanding_alpine_hiking': 5, 'difficult_alpine_hiking': 6}

def hav(a, b):
    r = math.pi / 180
    x = math.sin((b[1] - a[1]) * r / 2) ** 2 + math.cos(a[1] * r) * math.cos(b[1] * r) * math.sin((b[0] - a[0]) * r / 2) ** 2
    return 12742 * math.asin(math.sqrt(x))

def fetch(a, b, profile):
    url = '%s?lonlats=%.5f,%.5f|%.5f,%.5f&profile=%s&alternativeidx=0&format=geojson' % (BASE, a[0], a[1], b[0], b[1], profile)
    req = urllib.request.Request(url, headers={'User-Agent': 'wanderlustmission.com hut links (one-off build job)'})
    last = 'no answer'
    for attempt in range(5):
        try:
            with urllib.request.urlopen(req, timeout=90) as r:
                return json.loads(r.read().decode('utf-8'))
        except urllib.error.HTTPError as e:
            last = 'HTTP %s %s' % (e.code, e.read().decode('utf-8', 'replace')[:200].strip())
            if e.code in (403, 429) or 'watchdog' in last: time.sleep(40 + 20 * attempt); continue   # busy: wait and ask again
            if 'timeout' in last and attempt < 1: time.sleep(15); continue
            return {'error': last}  # the router said no: asking again will not help
        except Exception as e:
            last = '%s: %s' % (type(e).__name__, e)
            time.sleep(10)
    return {'error': last}

def simplify(pts, tol_m):  # Douglas-Peucker on lon/lat, tolerance in metres
    if len(pts) < 3: return pts
    k = math.cos(pts[0][1] * math.pi / 180)
    xy = [(p[0] * 111320 * k, p[1] * 110540) for p in pts]
    keep = [False] * len(pts); keep[0] = keep[-1] = True
    stack = [(0, len(pts) - 1)]
    while stack:
        i, j = stack.pop()
        ax, ay = xy[i]; bx, by = xy[j]; dx, dy = bx - ax, by - ay; L = dx * dx + dy * dy
        best, bi = 0, -1
        for m in range(i + 1, j):
            px, py = xy[m]
            t = max(0, min(1, ((px - ax) * dx + (py - ay) * dy) / L)) if L else 0
            d = math.hypot(px - ax - t * dx, py - ay - t * dy)
            if d > best: best, bi = d, m
        if best > tol_m: keep[bi] = True; stack += [(i, bi), (bi, j)]
    return [p for p, k2 in zip(pts, keep) if k2]

def encode(pts):  # Google polyline, 5 decimals, lat then lon
    out, plat, plon = [], 0, 0
    for lon, lat in pts:
        for v, pv in ((round(lat * 1e5), plat), (round(lon * 1e5), plon)):
            d = v - pv; d = ~(d << 1) if d < 0 else d << 1
            while d >= 0x20: out.append(chr((0x20 | (d & 0x1f)) + 63)); d >>= 5
            out.append(chr(d + 63))
        plat, plon = round(lat * 1e5), round(lon * 1e5)
    return ''.join(out)

def measure(gj):
    f = gj['features'][0]; pr = f['properties']; co = f['geometry']['coordinates']
    km = float(pr.get('track-length', 0)) / 1000
    # climb and descent from the route's own heights, ignoring wobble under 5 m
    up = down = 0.0; ref = None
    for c in co:
        if len(c) < 3: continue
        if ref is None: ref = c[2]
        elif c[2] > ref + 5: up += c[2] - ref; ref = c[2]
        elif c[2] < ref - 5: down += ref - c[2]; ref = c[2]
    # walking time the usual way (DIN 33466): 4 km/h on the flat, 300 m/h up, 500 m/h down; the larger part plus half the smaller
    flat, vert = km / 4, up / 300 + down / 500
    hours = max(flat, vert) + min(flat, vert) / 2
    grade, graded_m, total_m, ferry = 0, 0.0, 0.0, False
    msgs = pr.get('messages') or []
    if msgs:
        head = msgs[0]; iw = head.index('WayTags') if 'WayTags' in head else -1; idist = head.index('Distance') if 'Distance' in head else -1
        for row in msgs[1:]:
            tags = row[iw] if iw >= 0 else ''; d = float(row[idist]) if idist >= 0 else 0
            total_m += d
            m = re.search(r'sac_scale=(\w+)', tags)
            if m and m.group(1) in SAC: grade = max(grade, SAC[m.group(1)]); graded_m += d
            if 'route=ferry' in tags: ferry = True
    return {'km': round(km, 1), 'up': int(round(up)), 'down': int(round(down)), 'h': round(hours, 2), 't': grade,
            'graded': round(graded_m / total_m, 2) if total_m else 0, 'ferry': ferry,
            'line': [[round(c[0], 5), round(c[1], 5)] for c in co]}

def main():
    raw = open(os.path.join(ROOT, 'site', 'js', 'huts.js'), encoding='utf-8').read()
    huts = json.loads(raw[raw.index('{'):raw.rindex('}') + 1])['huts']
    only = int(os.environ.get('LINKS_LIMIT', '0'))
    pairs = set()
    for i, h in enumerate(huts):
        near = sorted(((hav(h['at'], g['at']), j) for j, g in enumerate(huts) if j != i), key=lambda x: x[0])
        for d, j in near[:NEAR_N]:
            if d <= NEAR_KM: pairs.add((min(i, j), max(i, j)))
    pairs = sorted(pairs)
    if only: pairs = pairs[:only]
    print(len(huts), 'huts,', len(pairs), 'pairs to route')
    cpath = os.path.join(ROOT, 'source', 'hut_links_cache.json')
    cache = json.load(open(cpath, encoding='utf-8')) if os.path.exists(cpath) else {}
    profile, routes, fails = cache.get('_profile'), [], 0
    for n, (i, j) in enumerate(pairs):
        a, b = huts[i], huts[j]
        key = a['n'] + ' | ' + b['n']
        if key in cache:
            m = dict(cache[key]); m.update(i=i, j=j)
            if 'line' not in m: fails += 1
            routes.append(m); continue
        gj = None
        for p in ([profile] if profile else PROFILES):
            gj = fetch(a['at'], b['at'], p)
            if 'features' in gj:
                if not profile: profile = p; print('profile:', p, '| properties:', sorted(gj['features'][0]['properties'].keys()))
                break
            if n < 3: print('probe', p, '->', str(gj)[:200])
        if not gj or 'features' not in gj:
            err = str((gj or {}).get('error'))[:120]
            fails += 1; routes.append({'a': a['n'], 'b': b['n'], 'error': err})
            if not re.search(r'403|429|watchdog|URLError|no answer', err): cache[key] = routes[-1]   # a real no is remembered; a busy server is asked again next run
            print(n, a['n'], '->', b['n'], 'no:', err[:70])
            time.sleep(PAUSE); continue
        m = measure(gj); m.update(a=a['n'], b=b['n'], i=i, j=j, crow=round(hav(a['at'], b['at']), 1))
        # how far the router had to snap from each hut to the nearest path
        m['snap'] = int(round(1000 * max(hav(a['at'], m['line'][0]), hav(b['at'], m['line'][-1]))))
        routes.append(m); cache[key] = {k: v for k, v in m.items() if k not in ('i', 'j')}; cache[key]['line'] = simplify(m['line'], 4); cache['_profile'] = profile
        if n % 15 == 0: json.dump(cache, open(cpath, 'w', encoding='utf-8'), ensure_ascii=False)
        if n % 10 == 0: print(n, a['n'], '->', b['n'], m['km'], 'km', m['h'], 'h T', m['t'])
        time.sleep(PAUSE)
    json.dump(cache, open(cpath, 'w', encoding='utf-8'), ensure_ascii=False)
    ok = [r for r in routes if 'line' in r and r['h'] <= DAY_H and not r['ferry'] and r['snap'] <= 400]
    keep = set()
    for i in range(len(huts)):
        mine = sorted((r for r in ok if i in (r['i'], r['j'])), key=lambda r: r['h'])[:PER_HUT]
        keep.update(id(r) for r in mine)
    chosen = [r for r in ok if id(r) in keep]
    links = [{'a': r['i'], 'b': r['j'], 'km': r['km'], 'up': r['up'], 'down': r['down'], 'h': r['h'], 't': r['t'],
              'line': encode(simplify(r['line'], 9))} for r in chosen]
    json.dump([{k: v for k, v in r.items() if k != 'line'} for r in routes], open(os.path.join(ROOT, 'source', 'hut_links.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
    js = ("/* Hut-to-hut links for the main map: walking routes between neighbouring huts that fit in a day.\n"
          "   Generated by tools/make_links.py (BRouter on OpenStreetMap trail data). Do not edit by hand.\n"
          "   a, b: positions in WM_HUTS.huts. km, up, down: a to b. h: walking hours. t: hardest SAC hiking grade on the way (0 = not graded).\n"
          "   line: polyline, 5 decimals. */\n"
          "window.WM_LINKS = " + json.dumps({'profile': profile, 'links': links}, ensure_ascii=False, separators=(',', ':')) + ";\n")
    open(os.path.join(ROOT, 'site', 'js', 'links.js'), 'w', encoding='utf-8').write(js)
    print('routed', len(routes) - fails, 'failed', fails, '| within a day', len(ok), '| drawn', len(links), '| links.js', len(js) // 1024, 'KB')
    if not links: sys.exit('No links came back; nothing written worth keeping.')

if __name__ == '__main__':
    main()
