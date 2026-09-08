import sys, os, json, time, collections
D = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, D)
import numpy as np, raster
from raster import W, H

prov = np.load(os.path.join(D, 'prov_grid.npy'))
NP = int(prov.max()) + 1
flat = prov.ravel()
land_idx = np.flatnonzero(flat >= 0)
land_prov = flat[land_idx]

YEARS = ['bc2000','bc1000','bc500','bc323','100','500','1000','1279','1492',
         '1600','1715','1815','1880','1914','1938','1945','1960','1994','2010']

result = {}
for y in YEARS:
    path = os.path.join(D, 'eras', 'world_%s.geojson' % y)
    feats = json.load(open(path))['features']
    names, idx_of = [], {}
    g = np.full((H, W), -1, dtype=np.int32)
    # smaller polygons last so enclaves and vassals keep their cells
    def area(f):
        lo_x, lo_y, hi_x, hi_y = raster.bbox_of(f['geometry'])
        return (hi_x - lo_x) * (hi_y - lo_y)
    for f in sorted(feats, key=lambda f: -area(f)):
        p = f['properties']
        nm = p.get('SUBJECTO') or p.get('NAME')
        if not nm: continue
        nm = nm.strip()
        if nm not in idx_of: idx_of[nm] = len(names); names.append(nm)
        raster.fill_feature(g, f['geometry'], idx_of[nm])
    owner_cells = g.ravel()[land_idx]
    # majority vote per province
    valid = owner_cells >= 0
    pairs = land_prov[valid].astype(np.int64) * (len(names) + 1) + owner_cells[valid]
    uniq, cnt = np.unique(pairs, return_counts=True)
    best = {}
    for u, c in zip(uniq.tolist(), cnt.tolist()):
        pid, oid = divmod(u, len(names) + 1)
        if best.get(pid, (0, -1))[0] < c: best[pid] = (c, oid)
    owners = np.full(NP, -1, dtype=np.int32)
    for pid, (c, oid) in best.items(): owners[pid] = oid
    used = sorted(set(owners[owners >= 0].tolist()))
    remap = {o: i for i, o in enumerate(used)}
    owners = np.array([remap.get(int(o), -1) for o in owners], dtype=np.int32)
    result[y] = {'names': [names[o] for o in used], 'owners': owners.tolist()}
    held = int((owners >= 0).sum())
    print("%-8s polys=%-4d states=%-4d provinces owned=%-5d (%.0f%%)  top=%s" % (
        y, len(feats), len(used), held, 100 * held / NP,
        ', '.join(n for n, _ in collections.Counter(
            result[y]['names'][o] for o in owners.tolist() if o >= 0).most_common(3))))

json.dump(result, open(os.path.join(D, 'eras.json'), 'w'))
print("wrote eras.json")
