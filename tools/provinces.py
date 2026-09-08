import sys, json, time, collections
sys.path.insert(0, __import__('os').path.dirname(__file__))
import numpy as np, raster
from raster import W, H

t0 = time.time()
adm1 = json.load(open(raster.__file__.replace('raster.py', 'ne_10m_admin_1_states_provinces.json')))['features']
print("loaded admin1 %d in %.1fs" % (len(adm1), time.time() - t0))

def area_key(f):
    a = f['properties'].get('area_sqkm')
    try: return float(a)
    except (TypeError, ValueError): return 0.0

# big units first so that small, finely-cut units win the border cells they need
order = sorted(range(len(adm1)), key=lambda i: -area_key(adm1[i]))
grid = np.full((H, W), -1, dtype=np.int32)
for i in order:
    raster.fill_feature(grid, adm1[i]['geometry'], i)
print("filled in %.1fs" % (time.time() - t0))

counts = collections.Counter(grid[grid >= 0].tolist())
print("units with cells:", len(counts), "of", len(adm1))

# every sovereign state must survive: give empty countries their largest unit's centre cell
by_country = collections.defaultdict(list)
for i, f in enumerate(adm1): by_country[f['properties'].get('admin')].append(i)
rescued = 0
for admin, idxs in by_country.items():
    if any(counts.get(i, 0) for i in idxs): continue
    best = max(idxs, key=lambda i: area_key(adm1[i]))
    p = adm1[best]['properties']
    try: x, y = int(round(raster.lon_to_x(float(p['longitude'])))), int(round(raster.lat_to_y(float(p['latitude']))))
    except (TypeError, ValueError, KeyError): continue
    if 0 <= x < W and 0 <= y < H:
        grid[y, x] = best; counts[best] = counts.get(best, 0) + 1; rescued += 1
print("rescued micro-states:", rescued)

counts = collections.Counter(grid[grid >= 0].tolist())
keep = sorted(counts)
remap = {old: new for new, old in enumerate(keep)}
out = np.full((H, W), -1, dtype=np.int32)
for old, new in remap.items(): out[grid == old] = new
print("provinces:", len(keep), "| land cells:", int((out >= 0).sum()))
cc = collections.Counter(adm1[i]['properties'].get('admin') for i in keep)
print("countries represented:", len(cc))
print("largest:", cc.most_common(8))
print("Turkey provinces:", cc.get('Turkey'), "| Japan:", cc.get('Japan'), "| Egypt:", cc.get('Egypt'))
np.save(raster.__file__.replace('raster.py', 'prov_grid.npy'), out)
json.dump([keep], open(raster.__file__.replace('raster.py', 'prov_keep.json'), 'w'))

from PIL import Image
img = np.zeros((H, W, 3), dtype=np.uint8); img[..., 2] = 28
m = out >= 0; v = out[m]
img[m] = np.stack([(v * 97) % 190 + 55, (v * 61) % 190 + 55, (v * 173) % 190 + 55], axis=-1)
Image.fromarray(img).save(raster.__file__.replace('raster.py', 'preview-prov.png'))
print("done %.1fs" % (time.time() - t0))
