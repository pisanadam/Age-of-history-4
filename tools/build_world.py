import sys, os, json, base64, collections
D = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, D)
import numpy as np, raster
from raster import W, H

P = lambda n: os.path.join(D, n)
prov = np.load(P('prov_grid.npy'))
keep = json.load(open(P('prov_keep.json')))[0]
adm1 = json.load(open(P('ne_10m_admin_1_states_provinces.json')))['features']
adm0 = json.load(open(P('ne_50m_admin_0_countries.json')))['features']
NP = len(keep)

# ── province cells, centroids ─────────────────────────────────────────────
flat = prov.ravel()
cellcount = np.bincount(flat[flat >= 0], minlength=NP)
ys, xs = np.nonzero(prov >= 0)
pid = prov[ys, xs]
sx = np.bincount(pid, weights=xs, minlength=NP); sy = np.bincount(pid, weights=ys, minlength=NP)
cx = sx / np.maximum(1, cellcount); cy = sy / np.maximum(1, cellcount)
plat = np.array([raster.cell_lat(v) for v in cy]); plon = np.array([raster.cell_lon(v) for v in cx])

# ── country table ─────────────────────────────────────────────────────────
a0 = {}
for f in adm0:
    p = f['properties']
    for k in (p.get('ADMIN'), p.get('NAME'), p.get('NAME_EN')):
        if k: a0.setdefault(k, p)
SUBS = sorted({(f['properties'].get('SUBREGION') or 'Other') for f in adm0} | {'Other'})
countries, cidx = [], {}
prov_country = np.zeros(NP, dtype=np.int32)
for i, orig in enumerate(keep):
    p = adm1[orig]['properties']
    admin = p.get('admin') or 'Unknown'
    if admin not in cidx:
        m = a0.get(admin, {})
        cidx[admin] = len(countries)
        countries.append({'n': m.get('NAME_TR') or admin, 'en': admin,
                          'a3': p.get('adm0_a3') or m.get('ADM0_A3') or '???',
                          'sub': SUBS.index(m.get('SUBREGION') or 'Other'),
                          'pop': int(m.get('POP_EST') or 0)})
    prov_country[i] = cidx[admin]

prov_names = []
for orig in keep:
    p = adm1[orig]['properties']
    nm = p.get('name_tr') or p.get('name') or p.get('name_en') or p.get('woe_name') or 'Bilinmeyen'
    prov_names.append(str(nm).strip())

# ── terrain: real mountains/deserts/tundra from Natural Earth, then biome boxes ──
TCODE = {'mountain': 'm', 'hills': 'h', 'desert': 'd', 'tundra': 't', 'marsh': 'w',
         'plains': 'p', 'steppe': 's', 'forest': 'f', 'jungle': 'j', 'coast': 'c'}
FC = {'Range/mtn': 'mountain', 'Foothills': 'hills', 'Plateau': 'hills', 'Desert': 'desert',
      'Tundra': 'tundra', 'Wetlands': 'marsh', 'Delta': 'marsh', 'Plain': 'plains',
      'Lowland': 'plains', 'Valley': 'plains', 'Basin': 'basin'}
geo = json.load(open(P('ne_50m_geography_regions_polys.json')))['features']
tg = np.full((H, W), -1, dtype=np.int32)
TKEYS = ['mountain', 'hills', 'desert', 'tundra', 'marsh', 'plains', 'basin']
for f in sorted(geo, key=lambda f: -abs(raster.bbox_of(f['geometry'])[2] - raster.bbox_of(f['geometry'])[0])):
    t = FC.get(f['properties'].get('FEATURECLA'))
    if t: raster.fill_feature(tg, f['geometry'], TKEYS.index(t))
tflat = tg.ravel()[np.flatnonzero(flat >= 0)]
pflat = flat[flat >= 0]
maj = {}
sel = tflat >= 0
pairs = pflat[sel].astype(np.int64) * len(TKEYS) + tflat[sel]
u, c = np.unique(pairs, return_counts=True)
for a, b in zip(u.tolist(), c.tolist()):
    q, t = divmod(a, len(TKEYS))
    if maj.get(q, (0, 0))[0] < b: maj[q] = (b, t)

JUNGLE = [(-76,-12,-45,6),(9,-7,31,6),(95,-11,142,13),(129,-11,151,0),(-93,6,-76,18),(-14,3,11,9),(72,7,80,15)]
STEPPE = [(28,44,90,55),(-18,11,42,17),(-105,29,-95,50),(-66,-39,-56,-29),(94,41,122,51),(60,36,72,42)]
def inbox(lon, lat, boxes):
    return any(a <= lon <= c and b <= lat <= d for a, b, c, d in boxes)

is_coastal = np.zeros(NP, dtype=bool)
for dy, dx in ((1,0),(-1,0),(0,1),(0,-1)):
    sh = np.roll(np.roll(prov, dy, 0), dx, 1)
    edge = (prov >= 0) & (sh < 0)
    is_coastal[np.unique(prov[edge])] = True

terrain = []
for i in range(NP):
    lat, lon = plat[i], plon[i]
    t = None
    if i in maj:
        t = TKEYS[maj[i][1]]
        if t == 'basin': t = 'jungle' if abs(lat) < 25 else 'plains'
    if t is None:
        if abs(lat) >= 64: t = 'tundra'
        elif inbox(lon, lat, JUNGLE): t = 'jungle'
        elif inbox(lon, lat, STEPPE): t = 'steppe'
        elif abs(lat) >= 49: t = 'forest'
        elif abs(lat) >= 24: t = 'plains'
        else: t = 'plains'
    if t == 'plains' and is_coastal[i] and (i * 7 % 10) < 4: t = 'coast'
    terrain.append(TCODE[t])
print("terrain mix:", collections.Counter(terrain))

# ── population: country estimate spread over its provinces by cell count ──
pop = np.zeros(NP, dtype=np.int64)
for ci, c in enumerate(countries):
    idx = np.flatnonzero(prov_country == ci)
    tot = cellcount[idx].sum()
    if tot == 0: continue
    base = c['pop'] or 200000
    pop[idx] = np.maximum(3000, (base * cellcount[idx] / tot)).astype(np.int64)

# ── encoding helpers ──────────────────────────────────────────────────────
def varint(out, v):
    while True:
        b = v & 0x7f; v >>= 7
        out.append(b | (0x80 if v else 0))
        if not v: break
def rle_b64(arr):
    out = bytearray(); prev = None; run = 0
    for v in arr:
        if v == prev: run += 1
        else:
            if prev is not None: varint(out, run); varint(out, prev + 1)
            prev = int(v); run = 1
    varint(out, run); varint(out, prev + 1)
    return base64.b64encode(bytes(out)).decode()
def varints_b64(arr):
    out = bytearray()
    for v in arr: varint(out, int(v))
    return base64.b64encode(bytes(out)).decode()

cells_b64 = rle_b64(flat.tolist())
print("cells rle b64: %d KB" % (len(cells_b64) / 1024))

# ── eras ──────────────────────────────────────────────────────────────────
ERA_META = [
 ('bc2000', -2000, 'Tunç Çağı',              27),  ('bc1000', -1000, 'Demir Çağı',            50),
 ('bc500',   -500, 'Pers İmparatorluğu',    100),  ('bc323',   -323, "İskender'in Fetihleri",120),
 ('100',      100, "Roma'nın Zirvesi",      190),  ('500',      500, 'Kavimler Göçü',        190),
 ('1000',    1000, 'Orta Çağ',              275),  ('1279',    1279, 'Moğol İmparatorluğu',  370),
 ('1492',    1492, 'Keşifler Çağı',         440),  ('1600',    1600, 'Barut İmparatorlukları',560),
 ('1715',    1715, 'Mutlakiyet Çağı',       640),  ('1815',    1815, 'Napolyon Sonrası',    1030),
 ('1880',    1880, 'Sömürge Çağı',         1450),  ('1914',    1914, 'Büyük Savaş',         1800),
 ('1938',    1938, 'İkinci Dünya Savaşı Öncesi',2250), ('1945', 1945, 'Soğuk Savaşın Şafağı',2350),
 ('1960',    1960, 'Dekolonizasyon',       3030),  ('1994',    1994, 'Yeni Dünya Düzeni',   5600),
 ('2010',    2010, 'Günümüz Dünyası',      6900),
]
eras_raw = json.load(open(P('eras.json')))
eras = []
for eid, year, label, wpop in ERA_META:
    e = eras_raw[eid]
    names = e['names']; owners = list(e['owners'])
    bad = {i for i, n in enumerate(names) if not n or n.strip().isdigit() or len(n.strip()) < 2}
    if bad: owners = [-1 if o in bad else o for o in owners]
    used = sorted({o for o in owners if o >= 0})
    remap = {o: i for i, o in enumerate(used)}
    owners = [remap.get(o, -1) for o in owners]
    eras.append({'id': eid, 'year': year, 'label': label,
                 'popf': round(wpop / 6900.0, 4),
                 'names': [names[o] for o in used],
                 'owners': rle_b64(owners)})
    print("%-7s %-26s states=%-4d owned=%d" % (eid, label, len(used), sum(1 for o in owners if o >= 0)))

world = {
  'gw': W, 'gh': H, 'cs': 4, 'latTop': raster.LAT_TOP, 'step': raster.STEP,
  'cells': cells_b64,
  'provNames': prov_names,
  'provCountry': rle_b64(prov_country.tolist()),
  'pop': varints_b64((pop // 100).tolist()),
  'terrain': ''.join(terrain),
  'countries': countries,
  'subregions': SUBS,
  'eras': eras,
}
raw = json.dumps(world, ensure_ascii=False, separators=(',', ':'))
open(P('world.json'), 'w', encoding='utf-8').write(raw)
print("world.json: %.0f KB | provinces %d | countries %d | eras %d"
      % (len(raw.encode()) / 1024, NP, len(countries), len(eras)))
