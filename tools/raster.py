"""Scanline rasteriser for GeoJSON polygons onto an equirectangular cell grid."""
import numpy as np

W = 960
LAT_TOP, LAT_BOT = 83.6, -56.0
STEP = 360.0 / W
H = int(round((LAT_TOP - LAT_BOT) / STEP))

def cell_lon(x): return -180.0 + (x + 0.5) * STEP
def cell_lat(y): return LAT_TOP - (y + 0.5) * STEP
def lon_to_x(lon): return (lon + 180.0) / STEP - 0.5
def lat_to_y(lat): return (LAT_TOP - lat) / STEP - 0.5

def rings_of(geom):
    """Yield lists of rings; each item is one polygon (exterior + holes)."""
    if geom is None: return
    t = geom['type']
    if t == 'Polygon':
        yield geom['coordinates']
    elif t == 'MultiPolygon':
        for poly in geom['coordinates']:
            yield poly

def fill_polygon(grid, poly, value, mode='set'):
    """Even-odd scanline fill of one polygon (exterior + holes) into `grid`.
    Returns the number of cells written."""
    xs_all, ys_all = [], []
    edges = []                       # (y0, y1, x0, x1) in cell space
    for ring in poly:
        n = len(ring)
        if n < 3: continue
        px = [lon_to_x(c[0]) for c in ring]
        py = [lat_to_y(c[1]) for c in ring]
        xs_all += px; ys_all += py
        for i in range(n):
            j = (i + 1) % n
            if py[i] != py[j]:
                edges.append((py[i], py[j], px[i], px[j]))
    if not edges: return 0
    y0 = max(0, int(np.floor(min(ys_all))))
    y1 = min(H - 1, int(np.ceil(max(ys_all))))
    if y1 < y0: return 0
    E = np.array(edges, dtype=np.float64)
    ey0, ey1, ex0, ex1 = E[:, 0], E[:, 1], E[:, 2], E[:, 3]
    lo = np.minimum(ey0, ey1); hi = np.maximum(ey0, ey1)
    written = 0
    for y in range(y0, y1 + 1):
        sel = (lo <= y) & (hi > y)
        if not sel.any(): continue
        a0, a1, b0, b1 = ey0[sel], ey1[sel], ex0[sel], ex1[sel]
        t = (y - a0) / (a1 - a0)
        xs = np.sort(b0 + t * (b1 - b0))
        row = grid[y]
        for k in range(0, len(xs) - 1, 2):
            xa = int(np.ceil(xs[k] - 1e-9)); xb = int(np.floor(xs[k + 1] + 1e-9))
            if xb < xa: continue
            xa = max(0, xa); xb = min(W - 1, xb)
            if xb < xa: continue
            if mode == 'set':
                row[xa:xb + 1] = value
            else:                                  # only fill empty cells
                seg = row[xa:xb + 1]
                seg[seg < 0] = value
            written += xb - xa + 1
    return written

def fill_feature(grid, geom, value, mode='set'):
    return sum(fill_polygon(grid, poly, value, mode) for poly in rings_of(geom))

def bbox_of(geom):
    lo_x = lo_y = 1e9; hi_x = hi_y = -1e9
    for poly in rings_of(geom):
        for c in poly[0]:
            lo_x = min(lo_x, c[0]); hi_x = max(hi_x, c[0])
            lo_y = min(lo_y, c[1]); hi_y = max(hi_y, c[1])
    return lo_x, lo_y, hi_x, hi_y
