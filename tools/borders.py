# -*- coding: utf-8 -*-
"""Gerçek il sınırları: Natural Earth poligonlarından paylaşımlı yay (arc) topolojisi.

Raster ızgara illerin *oynanışını* taşır (komşuluk, deniz illeri, fırça), ama çizimi
artık gerçek poligonlar yapar. İki il arasındaki sınır iki kez saklanmaz: kenar bir
kez "yay" olarak tutulur, iki il de ona referans verir. Böylece
  * sadeleştirme iki tarafta birebir aynı olur, aralarında boşluk açılmaz,
  * ülke sınırı = iki yakası farklı sahibe ait olan yaylar, ayrıca çizim gerekmez,
  * dosya boyutu yarıya iner (1,19M nokta -> 806 bin).

Çıktı: borders.json  (build_world.py bunu world.json'a gömer)
"""
import json, os, sys, time, base64, collections

D = os.path.dirname(os.path.abspath(__file__))
STEP = 0.375          # ızgara adımı (derece) — raster.py ile aynı olmalı
LAT_TOP = 83.6
CS = 4                # dünya birimi / hücre (world.json'daki cs ile aynı olmalı)
Q = 16                # dünya birimi başına kuantalama adımı (~1,7 km)
TOL_COAST = 0.02      # kıyı sadeleştirme toleransı (~2,2 km) — siluet buradan tanınıyor
TOL_INNER = 0.05      # iç il sınırları (~5,5 km); ince çizgi olarak çiziliyorlar

def lon_x(lon): return (lon + 180.0) / STEP * CS
def lat_y(lat): return (LAT_TOP - lat) / STEP * CS

def rings_of(g):
    t = g['type']; c = g['coordinates']
    if t == 'Polygon': return c
    if t == 'MultiPolygon': return [r for poly in c for r in poly]
    return []

def zig(v): return (v << 1) ^ (v >> 63) if v < 0 else (v << 1)

def varint(v, out):
    v = zig(v)
    while True:
        b = v & 0x7f; v >>= 7
        out.append(b | 0x80 if v else b)
        if not v: break

def dp(pts, tol2):
    """Douglas-Peucker; uçlar korunur, yay iki tarafta da aynı sadeleşir."""
    n = len(pts)
    if n < 3: return pts
    keep = [False] * n; keep[0] = keep[-1] = True
    stack = [(0, n - 1)]
    while stack:
        i, j = stack.pop()
        if j <= i + 1: continue
        ax, ay = pts[i]; bx, by = pts[j]
        dx, dy = bx - ax, by - ay; dd = dx * dx + dy * dy
        best = -1.0; bi = -1
        for k in range(i + 1, j):
            px, py = pts[k]
            if dd == 0: d = (px - ax) ** 2 + (py - ay) ** 2
            else:
                t = ((px - ax) * dx + (py - ay) * dy) / dd
                t = 0.0 if t < 0 else (1.0 if t > 1 else t)
                d = (px - ax - t * dx) ** 2 + (py - ay - t * dy) ** 2
            if d > best: best = d; bi = k
        if best > tol2:
            keep[bi] = True; stack.append((i, bi)); stack.append((bi, j))
    return [pts[k] for k in range(n) if keep[k]]

def main():
    t0 = time.time()
    keep = json.load(open(os.path.join(D, 'prov_keep.json')))[0]
    adm = json.load(open(os.path.join(D, 'ne_10m_admin_1_states_provinces.json')))['features']
    W = int(round(360.0 / STEP)) * CS
    H = None  # ızgara yüksekliği build_world tarafında; y'yi yalnızca alttan kırpıyoruz
    print('il %d / öğe %d  (%.1fs)' % (len(keep), len(adm), time.time() - t0))

    # 1. kuantalanmış halkalar
    qrings = []          # (il, [(x,y)...])
    wrapped = 0
    for pi, fi in enumerate(keep):
        for r in rings_of(adm[fi]['geometry']):
            lons = [p[0] for p in r]
            if max(lons) - min(lons) > 180:      # 180° meridyenini geçen halka
                wrapped += 1; continue
            pts = []
            for lon, lat in r:
                p = (int(round(lon_x(lon) * Q)), int(round(lat_y(lat) * Q)))
                if not pts or pts[-1] != p: pts.append(p)
            if len(pts) > 1 and pts[0] == pts[-1]: pts.pop()
            if len(pts) >= 3: qrings.append((pi, pts))
    print('halka %d, nokta %d, atlanan (meridyen) %d  (%.1fs)'
          % (len(qrings), sum(len(p) for _, p in qrings), wrapped, time.time() - t0))

    # 2. her kenarı paylaşan il çifti
    edge = collections.defaultdict(list)
    for pi, pts in qrings:
        n = len(pts)
        for k in range(n):
            a, b = pts[k], pts[(k + 1) % n]
            edge[(a, b) if a < b else (b, a)].append(pi)

    # 3. karşı taraf değiştiği yerden kes -> yaylar
    def other(pi, a, b):
        for o in edge[(a, b) if a < b else (b, a)]:
            if o != pi: return o
        return -1
    arcs = {}            # anahtar (nokta demeti) -> [noktalar, ilA, ilB]
    provrings = collections.defaultdict(list)     # il -> [[(anahtar, yön)...], ...]
    for pi, pts in qrings:
        n = len(pts)
        lab = [other(pi, pts[k], pts[(k + 1) % n]) for k in range(n)]
        start = 0
        for k in range(n):
            if lab[k] != lab[k - 1]: start = k; break
        cur = [pts[start]]; curlab = lab[start]; out = []
        for s in range(n):
            k = (start + s) % n
            if lab[k] != curlab and len(cur) > 1:
                out.append((cur, curlab)); cur = [cur[-1]]; curlab = lab[k]
            cur.append(pts[(k + 1) % n])
        if len(cur) > 1: out.append((cur, curlab))
        ring = []
        for apts, al in out:
            key = tuple(apts); rkey = tuple(reversed(apts))
            if key in arcs: ring.append((key, 1))
            elif rkey in arcs: ring.append((rkey, -1))
            else: arcs[key] = [list(apts), pi, al]; ring.append((key, 1))
        provrings[pi].append(ring)
    print('yay %d, yay noktası %d  (%.1fs)' % (len(arcs), sum(len(v[0]) for v in arcs.values()), time.time() - t0))

    # 4. sadeleştir — kıyılar daha ince, iç sınırlar daha kaba
    tc = (TOL_COAST / STEP * CS * Q) ** 2
    ti = (TOL_INNER / STEP * CS * Q) ** 2
    order = list(arcs.keys())
    idx = {k: i for i, k in enumerate(order)}
    simp = [dp(arcs[k][0], tc if arcs[k][2] < 0 else ti) for k in order]
    print('sadeleştirme sonrası nokta %d  (%.1fs)' % (sum(len(a) for a in simp), time.time() - t0))

    # 5. paketle
    ab = bytearray()
    varint(len(simp), ab)
    for a in simp:
        varint(len(a), ab)
        px = py = 0
        for x, y in a:
            varint(x - px, ab); varint(y - py, ab); px, py = x, y
    sb = bytearray()
    for k in order:
        varint(arcs[k][1] + 1, sb); varint(arcs[k][2] + 1, sb)
    rb = bytearray()
    for pi in range(len(keep)):
        rl = provrings.get(pi, [])
        varint(len(rl), rb)
        for ring in rl:
            varint(len(ring), rb)
            prev = 0
            for key, dirn in ring:           # ardışık yaylar komşu numaralı: fark yaz
                v = (idx[key] + 1) * dirn
                varint(v - prev, rb); prev = v

    out = {
        'q': Q, 'step': STEP, 'cs': CS, 'latTop': LAT_TOP,
        'arcs': base64.b64encode(bytes(ab)).decode(),
        'arcSides': base64.b64encode(bytes(sb)).decode(),
        'provRings': base64.b64encode(bytes(rb)).decode()
    }
    json.dump(out, open(os.path.join(D, 'borders.json'), 'w'))
    kb = lambda n: '%.0f KB' % (n / 1024)
    print('paket: yay %s, yakalar %s, halkalar %s  -> borders.json %s  (%.1fs)'
          % (kb(len(out['arcs'])), kb(len(out['arcSides'])), kb(len(out['provRings'])),
             kb(os.path.getsize(os.path.join(D, 'borders.json'))), time.time() - t0))

if __name__ == '__main__':
    main()
