/* Canvas renderer: camera, map modes, country outlines, labels, army badges */
AOH.Render = (function () {
  const U = AOH.util, D = AOH.D;
  let cv, ctx, dpr = 1, cw = 0, ch = 0;
  const cam = { x: 0, y: 0, z: 1, minZ: .2, maxZ: 9 };
  let needsDraw = true, ownerDirty = true, lastOutline = 0, gen = 0, camMoved = 0;
  const dirtyCountries = new Set();  // countries whose border outline needs re-tracing
  let buf = null, bctx = null, bufScale = 0, bufGen = -1, bufMode = '', bufPlayer = -2, bufDpr = 0;
  let bufRect = null;
  let dirtyAll = true;                   // does the whole raster have to be redrawn?
  const dirtyRects = [];                 // bboxes that changed since the last raster
  const DIRTY_CAP = 512;                 // past this many, redraw rather than test each
  let base = null, basectx = null, baseKey = '', baseLand = null;   // ocean + landmass shadow
  let bord = null, bordctx = null, bordOn = false;                 // province borders, over the fills
  const colCache = new Map(); let colGen = -1, colMode = '';
  const outlines = new Map();          // countryId -> Path2D
  let highlight = null;                // {provs:Set, col}
  let arrows = [];                     // transient move arrows
  const g = () => AOH.Game;
  const now = () => performance.now();

  function init(canvas) {
    cv = canvas; ctx = cv.getContext('2d', { alpha: false });
    resize();
    window.addEventListener('resize', resize);
    requestAnimationFrame(loop);
  }
  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    cw = cv.clientWidth; ch = cv.clientHeight;
    cv.width = Math.max(1, Math.round(cw * dpr));
    cv.height = Math.max(1, Math.round(ch * dpr));
    bufGen = -1; bufRect = null; needsDraw = true;
  }
  /* markDirty()            -> re-trace every border, rebuild the raster
     markDirty(pid, [a, b])  -> the raster still redraws, but only these two states
                                need their border outline re-traced.
     Patching just the changed part of the raster was tried and dropped: it never
     reproduced a full redraw exactly, and a map that quietly drifts is worse than
     a slower one. */
  function markDirty(pid, cids) {
    gen++;
    needsDraw = true;
    if (pid === undefined) { ownerDirty = true; dirtyAll = true; dirtyCountries.clear(); return; }
    colCache.delete(pid);
    /* Remember each changed province's rect. A war on the far side of the world should
       not cost a raster rebuild while you are looking at your own border — and one
       union box would not do, since a world war's changes span the globe. */
    const p = g().P(pid);
    if (!p || dirtyRects.length >= DIRTY_CAP) dirtyAll = true;
    else dirtyRects.push(p.bbox);
    if (cids) for (const c of cids) if (c >= 0) dirtyCountries.add(c);
  }

  /* Diplomatic colouring only exists in one map mode. */
  function markDirtyDiplo() {
    if (g().G.mapMode === 'diplomacy') markDirty(); else needsDraw = true;
  }

  /* Per-turn stat churn only matters in the map modes that colour by those stats. */
  function markDirtyStats() {
    const mode = g().G.mapMode;
    if (mode === 'political' || mode === 'diplomacy' || mode === 'terrain' ||
        mode === 'culture' || mode === 'resource') { needsDraw = true; return; }
    markDirty();
  }
  function redraw() { needsDraw = true; }

  function fit() {
    const m = g().G.map; if (!m) return;
    cam.minZ = Math.min(cw / m.W, ch / m.H) * 0.85;
    cam.z = Math.min(cw / m.W, ch / m.H) * 0.98;
    cam.x = m.W / 2; cam.y = m.H / 2;
    needsDraw = true;
  }
  const w2s = (wx, wy) => [(wx - cam.x) * cam.z + cw / 2, (wy - cam.y) * cam.z + ch / 2];
  const s2w = (sx, sy) => [(sx - cw / 2) / cam.z + cam.x, (sy - ch / 2) / cam.z + cam.y];

  /* Clicks have to land on what is drawn. The grid still answers first — it is one array
     lookup and it is right nearly everywhere — but on the real map the drawn shape is the
     province's own polygon, so the answer is confirmed against it and, when the point sits
     in the couple of kilometres between the two, handed to the neighbour that really
     contains it. */
  let hitCtx = null;
  function inPoly(p, x, y) {
    if (!p || p.sea || !p.path) return false;
    if (x < p.bbox[0] || x > p.bbox[2] || y < p.bbox[1] || y > p.bbox[3]) return false;
    if (!hitCtx) { const cv = document.createElement('canvas'); cv.width = cv.height = 4; hitCtx = cv.getContext('2d'); }
    return hitCtx.isPointInPath(p.path, x, y);
  }
  function provinceAt(sx, sy) {
    const m = g().G.map; if (!m) return -1;
    const [wx, wy] = s2w(sx, sy);
    const cx = Math.floor(wx / m.cs), cy = Math.floor(wy / m.cs);
    if (cx < 0 || cy < 0 || cx >= m.gw || cy >= m.gh) return -1;
    const pid = m.cellProv[cy * m.gw + cx];
    if (!m.arcs || pid < 0) return pid;
    const G = g().G, p = G.provinces[pid];
    if (!p || inPoly(p, wx, wy)) return pid;
    for (const n of p.neighbors) if (inPoly(G.provinces[n], wx, wy)) return n;
    return pid;
  }

  function pan(dx, dy) {
    const m = g().G.map; if (!m) return;
    cam.x = U.clamp(cam.x - dx / cam.z, -m.W * .15, m.W * 1.15);
    cam.y = U.clamp(cam.y - dy / cam.z, -m.H * .15, m.H * 1.15);
    camMoved = performance.now(); needsDraw = true;
  }
  function zoomAt(sx, sy, factor) {
    const before = s2w(sx, sy);
    cam.z = U.clamp(cam.z * factor, cam.minZ, cam.maxZ);
    const after = s2w(sx, sy);
    cam.x += before[0] - after[0]; cam.y += before[1] - after[1];
    camMoved = performance.now(); needsDraw = true;
  }
  /* Pan just enough to get a province out from behind the panels — on a phone the
     province sheet covers the lower half, and the neighbour you are meant to tap next
     is often under it. */
  function ensureVisible(pid, inset) {
    const p = g().P(pid); if (!p) return;
    const i = inset || {}, m = 46;
    const s = w2s(p.cx, p.cy);
    const x0 = (i.left || 0) + m, x1 = cw - (i.right || 0) - m;
    const y0 = (i.top || 0) + m, y1 = ch - (i.bottom || 0) - m;
    if (x1 <= x0 || y1 <= y0) return;
    let dx = 0, dy = 0;
    if (s[0] < x0) dx = x0 - s[0]; else if (s[0] > x1) dx = x1 - s[0];
    if (s[1] < y0) dy = y0 - s[1]; else if (s[1] > y1) dy = y1 - s[1];
    if (dx || dy) pan(dx, dy);
  }

  function centerOn(pid) {
    const p = g().P(pid); if (!p) return;
    cam.x = p.cx; cam.y = p.cy;
    cam.z = Math.max(cam.z, cam.minZ * 2.6);
    needsDraw = true;
  }

  /* ── map-mode colours ── */
  const NEUTRAL = '#59656d', SEA = '#132433', SEA2 = '#0f1d2a';
  function provColor(p) {
    const G = g().G, mode = G.mapMode;
    if (p.sea) return mode === 'terrain' ? '#1b3247' : SEA;
    if (p.waste) return '#2f3338';
    switch (mode) {
      case 'terrain': return D.TERRAIN[p.terrain].col;
      case 'religion': return D.RELIGION[p.religion] ? D.RELIGION[p.religion].col : NEUTRAL;
      case 'culture': return p.region >= 0 && G.regions[p.region] ? G.regions[p.region].col : NEUTRAL;
      case 'population': return heat(Math.min(1, p.pop / 60000), '#20313f', '#ffd479');
      case 'develop': return heat(Math.min(1, p.dev / 10), '#20313f', '#7ee0a0');
      case 'army': return p.troops > 0 ? heat(Math.min(1, p.troops / 160), '#2b1f22', '#ff7a6b') : '#26313c';
      case 'resource': return p.resource >= 0 ? U.hsl(p.resource * 37, 62, 52) : '#2b3540';
      case 'diplomacy': {
        const me = G.playerId;
        if (p.owner < 0) return NEUTRAL;
        if (p.owner === me) return '#e0b657';
        if (g().atWar(me, p.owner)) return '#c4453f';
        if (g().allied(me, p.owner)) return '#4fbf83';
        const o = g().opinion(me, p.owner);
        return heat(U.clamp((o + 100) / 200, 0, 1), '#a05050', '#5f8fb5');
      }
      default: return p.owner >= 0 ? g().C(p.owner).col : NEUTRAL;
    }
  }
  function colorOf(p) {
    if (colGen !== gen) { colCache.clear(); colGen = gen; }
    if (colMode !== g().G.mapMode) { colCache.clear(); colMode = g().G.mapMode; }
    let c = colCache.get(p.id);
    if (c === undefined) { c = provColor(p); colCache.set(p.id, c); }
    return c;
  }

  function heat(t, a, b) {
    const A = U.hexToRgb(a), B = U.hexToRgb(b);
    return U.rgbToHex(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t);
  }

  /* ── country outline cache ── */
  const outlineModes = { political: 1, diplomacy: 1, army: 1 };

  /* With the real borders the country outline is not traced at all: an arc whose two
     sides fall to different owners *is* the border. Walk each province's arcs, keep the
     ones the neighbour disagrees on, and the outline lands exactly on the drawn shapes —
     no second, cell-shaped copy of the world drifting a few kilometres off the fills. */
  function traceCountryArcs(c, T, G) {
    // 1. which arcs are on this country's edge
    const use = [], seen = new Set();
    for (const pid of c.provinces) {
      const rings = T.rings[pid];
      if (!rings) continue;
      for (const ring of rings) for (let r = 0; r < ring.length; r++) {
        const a = Math.abs(ring[r]) - 1;
        if (seen.has(a)) continue;
        const o = T.sideA[a] === pid ? T.sideB[a] : T.sideA[a];
        if (o >= 0) { const q = G.provinces[o]; if (q && q.owner === c.id) continue; }
        if (T.off[a + 1] - T.off[a] < 2) continue;
        seen.add(a); use.push(a);
      }
    }
    if (!use.length) { outlines.delete(c.id); return; }

    /* 2. chain them end to end. Stroked one by one they are thousands of separate
       subpaths — slow to rasterise and dotted with round caps at every join — while
       chained they come out as the handful of closed loops a border actually is. */
    const at = new Map();
    const push = (n, a) => { const l = at.get(n); if (l) l.push(a); else at.set(n, [a]); };
    for (const a of use) { push(T.n0[a], a); push(T.n1[a], a); }
    const used = new Set();
    const path = new Path2D();
    /* The outline is a 2-3 px band drawn over the fills, so it does not need the
       coastline's full 2 km detail — at world zoom that is thousands of sub-pixel
       segments to stroke three times over. Points closer together than about half a
       screen pixel are dropped, and the whole thing is rebuilt when the zoom changes
       enough to matter. */
    const tol = Math.max(0.08, 0.55 / cam.z), tol2 = tol * tol;
    let lx = 0, ly = 0;
    const put = (a, fwd, first) => {
      const s = T.off[a], e = T.off[a + 1], n = e - s;
      for (let k = 0; k < n; k++) {
        const i = fwd ? s + k : e - 1 - k;
        const x = T.xs[i], y = T.ys[i];
        if (first && k === 0) { path.moveTo(x, y); lx = x; ly = y; continue; }
        if (k === 0) continue;                       // shared with the previous arc's end
        if (k < n - 1) {
          const dx = x - lx, dy = y - ly;
          if (dx * dx + dy * dy < tol2) continue;
        }
        path.lineTo(x, y); lx = x; ly = y;
      }
    };
    const next = (node) => {
      const l = at.get(node);
      if (l) for (const a of l) if (!used.has(a)) return a;
      return -1;
    };
    for (const start of use) {
      if (used.has(start)) continue;
      used.add(start);
      put(start, true, true);
      let end = T.n1[start];
      for (;;) {
        const a = next(end);
        if (a < 0) break;
        used.add(a);
        const fwd = T.n0[a] === end;
        put(a, fwd, false);
        end = fwd ? T.n1[a] : T.n0[a];
      }
    }
    outlines.set(c.id, path);
  }

  function traceCountry(c) {
    const G = g().G, m = G.map;
    if (m.arcs) return traceCountryArcs(c, m.arcs, G);
    let total = 0;
    for (const pid of c.provinces) { const p = G.provinces[pid]; if (p) total += p.cells.length; }
    if (!total) { outlines.delete(c.id); return; }
    const cells = new Int32Array(total);
    let at = 0;
    for (const pid of c.provinces) { const p = G.provinces[pid]; if (p) { cells.set(p.cells, at); at += p.cells.length; } }
    const loops = AOH.MapGen.traceLoops(cells, m.gw, m.gh,
      i => { const pv = m.cellProv[i]; return pv >= 0 && G.provinces[pv].owner === c.id; });
    outlines.set(c.id, AOH.MapGen.loopsToPath(loops, m.cs, true).path);
  }

  let outlineZoom = 0;
  function rebuildOutlines() {
    const G = g().G;
    outlines.clear();
    outlineZoom = cam.z;
    if (!outlineModes[G.mapMode]) return;
    for (const c of g().alive()) if (c.provinces.length) traceCountry(c);
  }

  /* Only the states that gained or lost land get re-traced; the rest keep their path. */
  function rebuildOutlinesFor(ids) {
    const G = g().G;
    if (!outlineModes[G.mapMode]) { outlines.clear(); return; }
    for (const id of ids) {
      const c = g().C(id);
      if (!c || !c.alive || !c.provinces.length) outlines.delete(id);
      else traceCountry(c);
    }
  }

  function setHighlight(h) { highlight = h; needsDraw = true; }
  function pushArrow(from, to, col) {
    const a = g().P(from), b = g().P(to);
    if (!a || !b) return;
    arrows.push({ x1: a.cx, y1: a.cy, x2: b.cx, y2: b.cy, col: col || '#e0b657', t: performance.now() });
    needsDraw = true;
  }

  /* ── main draw ── */
  function loop(now) {
    if (arrows.length) { arrows = arrows.filter(a => now - a.t < 1100); needsDraw = true; }
    if (needsDraw) { needsDraw = false; draw(now); }
    requestAnimationFrame(loop);
  }

  /* Draws the whole world (ocean, provinces, borders, outlines) in WORLD coordinates.
     `list` is the province set to draw; `z` is the effective scale used for line widths. */
  const PROF = { on: false, t: {} };
  const _pm = (k, f) => { if (!PROF.on) return f(); const a = performance.now(); f(); PROF.t[k] = (PROF.t[k] || 0) + performance.now() - a; };

  function drawWorld(c, list, z, withShadow, layered) {
    const G = g().G, m = G.map;
    if (layered) {
      // the ocean and the landmass shadow are already sitting in the cached layer
      _pm('base', () => { c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(base, 0, 0); c.restore(); });
    } else {
      _pm('ocean', () => { c.fillStyle = SEA; c.fillRect(-m.W * .25, -m.H * .25, m.W * 1.5, m.H * 1.5); });
      // one shadow pass for the whole landmass instead of one per province
      if (m.landPath && withShadow) _pm('shadow', () => {
        c.save();
        c.shadowColor = 'rgba(0,0,0,.6)'; c.shadowBlur = 16 / z; c.shadowOffsetY = 6 / z;
        c.fillStyle = '#0c1a24';
        c.fill(m.landPath);
        c.restore();
      });
    }

    /* Sea provinces are still grid-shaped while land is a real polygon, so the sea goes
       down first — otherwise its square cells paint over the coastline. */
    _pm('fills', () => {
      for (let i = 0; i < list.length; i++) { const p = list[i]; if (!p.sea) continue; c.fillStyle = colorOf(p); c.fill(p.path); }
      for (let i = 0; i < list.length; i++) { const p = list[i]; if (p.sea) continue; c.fillStyle = colorOf(p); c.fill(p.path); }
    });

    // wasteland gets a diagonal hatch so it never reads as someone's territory
    _pm('waste', () => {
    c.save();
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      if (!p.waste) continue;
      c.save(); c.clip(p.path);
      c.strokeStyle = 'rgba(0,0,0,.42)'; c.lineWidth = Math.max(0.6, 1.4 / z);
      const step = Math.max(4, 9 / z);
      c.beginPath();
      for (let x = p.bbox[0] - (p.bbox[3] - p.bbox[1]); x < p.bbox[2]; x += step) {
        c.moveTo(x, p.bbox[1]); c.lineTo(x + (p.bbox[3] - p.bbox[1]), p.bbox[3]);
      }
      c.stroke(); c.restore();
    }
    c.restore();
    });

    _pm('unrest', () => {
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      if (p.sea || p.unrest < 3) continue;
      c.save(); c.clip(p.path);
      c.globalAlpha = Math.min(.45, p.unrest * 0.055);
      c.fillStyle = '#000';
      c.fillRect(p.bbox[0], p.bbox[1], p.bbox[2] - p.bbox[0], p.bbox[3] - p.bbox[1]);
      c.restore();
    }
    });

    c.lineJoin = 'round';
    c.strokeStyle = 'rgba(8,14,20,.52)';
    c.lineWidth = Math.max(0.35, 0.9 / z);
    // one stroke over the cached union beats ~3.7k individual stroke() calls
    _pm('provBorders', () => {
      if (layered && bordOn) { c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(bord, 0, 0); c.restore(); }
      else if (m.borderPath && list.length > G.provinces.length * 0.6) c.stroke(m.borderPath);
      else for (let i = 0; i < list.length; i++) { const p = list[i]; if (!p.sea) c.stroke(p.path); }
    });

    if (outlines.size) _pm('countryOutlines', () => {
      c.lineCap = 'round';
      for (const [cid, path] of outlines) {
        const co = g().C(cid); if (!co) continue;
        c.strokeStyle = 'rgba(6,10,15,.85)';
        c.lineWidth = Math.max(1.1, 2.6 / z);
        c.stroke(path);
        c.strokeStyle = U.shade(co.col, U.lum(co.col) > .55 ? -0.45 : 0.42);
        c.lineWidth = Math.max(0.5, 1.1 / z);
        c.stroke(path);
      }
      const me = g().C(G.playerId);
      if (me && outlines.has(me.id)) {
        c.strokeStyle = 'rgba(255,240,200,.92)';
        c.lineWidth = Math.max(1.4, 3.2 / z);
        c.stroke(outlines.get(me.id));
      }
    });
  }

  /* The ocean and the drop shadow under the landmass depend on the coastline alone —
     never on who owns what — yet the blur was the single most expensive thing in a
     rebuild (145 ms of 355 ms on a software rasterizer). Keep it as its own opaque
     layer and blit it 1:1 when only ownership changed. An opaque source-over copy at
     an identity transform is a byte copy, so the frame stays identical to a full draw.
     Province borders are cached the same way in a second, transparent layer that goes
     back on top of the fills; both were checked pixel for pixel against a full draw. */
  function ensureBase(rx0, ry0, bs, z, withShadow, borders, w, h) {
    const m = g().G.map;
    const key = w + 'x' + h + '|' + rx0.toFixed(4) + ',' + ry0.toFixed(4) + '|' + bs +
                '|' + (withShadow ? 1 : 0) + (borders ? 'b' : '');
    if (base && baseKey === key && baseLand === m.landPath) return true;
    if (!base) {
      base = document.createElement('canvas'); basectx = base.getContext('2d');
      bord = document.createElement('canvas'); bordctx = bord.getContext('2d');
    }
    base.width = w; base.height = h;
    const c = basectx;
    c.setTransform(bs, 0, 0, bs, -rx0 * bs, -ry0 * bs);
    c.fillStyle = SEA; c.fillRect(-m.W * .25, -m.H * .25, m.W * 1.5, m.H * 1.5);
    if (m.landPath && withShadow) {
      c.save();
      c.shadowColor = 'rgba(0,0,0,.6)'; c.shadowBlur = 16 / z; c.shadowOffsetY = 6 / z;
      c.fillStyle = '#0c1a24';
      c.fill(m.landPath);
      c.restore();
    }
    bordOn = !!borders;
    bord.width = borders ? w : 1; bord.height = borders ? h : 1;
    if (borders) {
      const b = bordctx;
      b.setTransform(bs, 0, 0, bs, -rx0 * bs, -ry0 * bs);
      b.lineJoin = 'round';
      b.strokeStyle = 'rgba(8,14,20,.52)';
      b.lineWidth = Math.max(0.35, 0.9 / z);
      b.stroke(m.borderPath);
    }
    baseKey = key; baseLand = m.landPath;
    PROF.t.baseRebuilds = (PROF.t.baseRebuilds || 0) + 1;
    return true;
  }

  /* Frames are blitted from a cached raster covering the view plus a margin, so panning
     and zooming cost one drawImage instead of re-stroking thousands of province paths. */
  function ensureBuffer(v0, v1) {
    const G = g().G, m = G.map;
    /* The raster is drawn at the display's own resolution: anything less and the blit
       has to stretch it, which is what made province borders look soft. */
    const bdpr = dpr;
    const vw = v1[0] - v0[0], vh = v1[1] - v0[1];
    let bs = cam.z * bdpr;
    const MAXPIX = 18e6;

    /* Pixel budget goes to sharpness first: when the raster would be too big, give up
       pan margin (a rebuild) before giving up resolution (a blurry map). */
    const cvw = Math.min(m.W, v1[0]) - Math.max(0, v0[0]);
    const cvh = Math.min(m.H, v1[1]) - Math.max(0, v0[1]);
    const vpix = Math.max(1, cvw * cvh * bs * bs);
    const M = Math.min(cw <= 860 ? 0.22 : 0.45, Math.max(0, Math.sqrt(MAXPIX / vpix) - 1) / 2);

    let rx0 = Math.max(0, v0[0] - vw * M), ry0 = Math.max(0, v0[1] - vh * M);
    let rx1 = Math.min(m.W, v1[0] + vw * M), ry1 = Math.min(m.H, v1[1] + vh * M);
    if (rx1 <= rx0 || ry1 <= ry0) return false;
    const pix = (rx1 - rx0) * (ry1 - ry0) * bs * bs;
    if (pix > MAXPIX) bs *= Math.sqrt(MAXPIX / pix);

    // compare against the view clipped to the world, or a zoomed-out view (which spills
    // past the map edge) would miss the cache on every single frame
    const cx0 = Math.max(v0[0], 0), cy0 = Math.max(v0[1], 0);
    const cx1 = Math.min(v1[0], m.W), cy1 = Math.min(v1[1], m.H);
    const covers = bufRect && cx0 >= bufRect[0] - 1e-6 && cy0 >= bufRect[1] - 1e-6 &&
                              cx1 <= bufRect[2] + 1e-6 && cy1 <= bufRect[3] + 1e-6;
    const scaleOff = Math.abs(bs - bufScale) / (bufScale || 1);
    const other = !buf || bufMode !== G.mapMode || bufPlayer !== G.playerId ||
      bufDpr !== dpr || !covers || scaleOff > 0.25;
    // a bumped generation only matters if what changed is inside the raster's rect
    const genStale = bufGen !== gen && (dirtyAll ||
      dirtyRects.some(bb => bb[2] >= rx0 && bb[0] <= rx1 && bb[3] >= ry0 && bb[1] <= ry1));
    /* A raster whose scale no longer matches the camera has to be stretched to fit, and
       a stretched map is a soft map. Mid-gesture that is the right trade — rebuilding
       every frame of a pinch would stutter — so the sharp rebuild waits for the camera
       to settle, and the frame keeps being redrawn until it does. */
    const offScale = scaleOff > 0.004;
    if (!other && !genStale && !(offScale && now() - camMoved > 150)) {
      bufGen = gen;
      if (offScale) needsDraw = true;
      return true;
    }

    PROF.t.fullRebuilds = (PROF.t.fullRebuilds || 0) + 1;
    PROF.t[other ? 'rebuildOther' : 'rebuildGen'] = (PROF.t[other ? 'rebuildOther' : 'rebuildGen'] || 0) + 1;
    if (!buf) { buf = document.createElement('canvas'); bctx = buf.getContext('2d'); }
    buf.width = Math.max(1, Math.round((rx1 - rx0) * bs));
    buf.height = Math.max(1, Math.round((ry1 - ry0) * bs));
    bctx.setTransform(bs, 0, 0, bs, -rx0 * bs, -ry0 * bs);
    bctx.clearRect(rx0, ry0, rx1 - rx0, ry1 - ry0);
    const list = [];
    const provs = G.provinces;
    for (let i = 0; i < provs.length; i++) {
      const p = provs[i];
      if (p.bbox[2] >= rx0 && p.bbox[0] <= rx1 && p.bbox[3] >= ry0 && p.bbox[1] <= ry1) list.push(p);
    }
    const whole = rx0 <= 0 && ry0 <= 0 && rx1 >= m.W && ry1 >= m.H;
    ensureBase(rx0, ry0, bs, bs / bdpr, whole, list.length > provs.length * 0.6, buf.width, buf.height);
    bctx.setTransform(bs, 0, 0, bs, -rx0 * bs, -ry0 * bs);
    drawWorld(bctx, list, bs / bdpr, whole, true);
    PROF.t.bufferPixels = buf.width * buf.height;
    PROF.t.bufferList = list.length;
    bufRect = [rx0, ry0, rx1, ry1];
    bufScale = bs; bufMode = G.mapMode; bufPlayer = G.playerId; bufDpr = dpr;
    bufGen = ownerDirty ? -1 : gen;
    dirtyAll = false; dirtyRects.length = 0;
    return true;
  }

  function draw(now) {
    const G = g().G, m = G.map;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#08111a';
    ctx.fillRect(0, 0, cw, ch);
    if (!m) return;

    // zoomed far enough that the outline's detail level no longer fits: redo it, but
    // only once the camera has settled, never mid-gesture
    if (!ownerDirty && m.arcs && outlineZoom > 0 && outlines.size &&
        Math.abs(Math.log(cam.z / outlineZoom)) > 0.5 && performance.now() - camMoved > 150) ownerDirty = true;

    if (ownerDirty) {
      _pm('rebuildOutlines', rebuildOutlines);
      ownerDirty = false; dirtyCountries.clear();
    } else if (dirtyCountries.size) {
      _pm('rebuildOutlines', () => rebuildOutlinesFor(dirtyCountries));
      dirtyCountries.clear();
    }

    ctx.save();
    ctx.translate(cw / 2, ch / 2);
    ctx.scale(cam.z, cam.z);
    ctx.translate(-cam.x, -cam.y);

    const v0 = s2w(-40, -40), v1 = s2w(cw + 40, ch + 40);

    // ocean fills the whole viewport so the cached raster has no visible seam at the world edge
    ctx.fillStyle = SEA;
    ctx.fillRect(v0[0], v0[1], v1[0] - v0[0], v1[1] - v0[1]);

    const visible = [];
    const provs = G.provinces;
    for (let i = 0; i < provs.length; i++) {
      const p = provs[i];
      if (p.bbox[2] >= v0[0] && p.bbox[0] <= v1[0] && p.bbox[3] >= v0[1] && p.bbox[1] <= v1[1]) visible.push(p);
    }

    if (ensureBuffer(v0, v1) && bufRect) {
      const R = bufRect, k = buf.width / (R[2] - R[0]);
      const sx0 = U.clamp(v0[0], R[0], R[2]), sy0 = U.clamp(v0[1], R[1], R[3]);
      const sx1 = U.clamp(v1[0], R[0], R[2]), sy1 = U.clamp(v1[1], R[1], R[3]);
      if (sx1 > sx0 && sy1 > sy0) {
        /* When the raster is at display resolution the copy is 1:1, so snap it to whole
           device pixels: no resampling, and border lines stay as crisp as they were drawn.
           (Snapping moves the map by up to half a device pixel — invisible.) */
        const oneToOne = Math.abs(k - cam.z * dpr) < 1e-6;
        if (oneToOne) {
          const px = Math.round((sx0 - R[0]) * k), py = Math.round((sy0 - R[1]) * k);
          const pw = Math.min(buf.width - px, Math.round((sx1 - sx0) * k));
          const ph = Math.min(buf.height - py, Math.round((sy1 - sy0) * k));
          if (pw > 0 && ph > 0) {
            const s0 = w2s(sx0, sy0);
            ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
            ctx.drawImage(buf, px, py, pw, ph, Math.round(s0[0] * dpr), Math.round(s0[1] * dpr), pw, ph);
            ctx.restore();
          }
        } else {
          // mid-gesture only, and it is thrown away as soon as the camera settles:
          // 'high' resampling of a multi-megapixel raster costs more than the frame is worth
          ctx.imageSmoothingQuality = 'low';
          ctx.drawImage(buf, (sx0 - R[0]) * k, (sy0 - R[1]) * k, (sx1 - sx0) * k, (sy1 - sy0) * k,
            sx0, sy0, sx1 - sx0, sy1 - sy0);
        }
      }
    } else {
      drawWorld(ctx, visible, cam.z, false);
    }

    const z = cam.z;

    // highlight set (movement targets, sandbox brush, formable preview)
    if (highlight && highlight.provs) {
      ctx.save();
      ctx.globalAlpha = .55;
      ctx.fillStyle = highlight.col || '#e0b657';
      for (const pid of highlight.provs) { const p = provs[pid]; if (p) ctx.fill(p.path); }
      ctx.globalAlpha = 1;
      ctx.strokeStyle = highlight.col || '#e0b657';
      ctx.lineWidth = Math.max(1, 2 / z);
      for (const pid of highlight.provs) { const p = provs[pid]; if (p) ctx.stroke(p.path); }
      ctx.restore();
    }

    if (G.hovered >= 0 && provs[G.hovered]) {
      ctx.strokeStyle = 'rgba(255,255,255,.55)';
      ctx.lineWidth = Math.max(1, 1.8 / z);
      ctx.stroke(provs[G.hovered].path);
    }
    if (G.selected >= 0 && provs[G.selected]) {
      ctx.save();
      ctx.strokeStyle = '#fff3cf';
      ctx.lineWidth = Math.max(1.6, 3.4 / z);
      ctx.shadowColor = 'rgba(255,225,150,.9)'; ctx.shadowBlur = 16 / z;
      ctx.stroke(provs[G.selected].path);
      ctx.restore();
    }

    // capitals
    if (z > cam.minZ * 1.15) {
      for (const c of g().alive()) {
        const cp = provs[c.capital]; if (!cp) continue;
        if (cp.cx < v0[0] || cp.cx > v1[0] || cp.cy < v0[1] || cp.cy > v1[1]) continue;
        const r = Math.max(2.2, 5 / z);
        ctx.beginPath(); ctx.arc(cp.cx, cp.cy, r, 0, 7);
        ctx.fillStyle = '#1a1206'; ctx.fill();
        ctx.beginPath(); ctx.arc(cp.cx, cp.cy, r * .62, 0, 7);
        ctx.fillStyle = '#f0d68f'; ctx.fill();
      }
    }

    for (const a of arrows) {
      const t = U.clamp((now - a.t) / 1100, 0, 1);
      ctx.globalAlpha = 1 - t;
      ctx.strokeStyle = a.col; ctx.lineWidth = Math.max(1.5, 3.4 / z);
      ctx.beginPath(); ctx.moveTo(a.x1, a.y1);
      ctx.lineTo(a.x1 + (a.x2 - a.x1) * (0.2 + 0.8 * t), a.y1 + (a.y2 - a.y1) * (0.2 + 0.8 * t));
      ctx.stroke(); ctx.globalAlpha = 1;
    }

    ctx.restore();
    drawLabels(visible);
  }

  const BADGE_CAP = 420;
  const widthCache = new Map(); let widthFont = '';
  function textW(t) {
    let w = widthCache.get(t);
    if (w === undefined) { w = ctx.measureText(t).width; widthCache.set(t, w); }
    return w;
  }
  function pill(path, x, y, w, h, r) {
    path.moveTo(x + r, y);
    path.arcTo(x + w, y, x + w, y + h, r);
    path.arcTo(x + w, y + h, x, y + h, r);
    path.arcTo(x, y + h, x, y, r);
    path.arcTo(x, y, x + w, y, r);
    path.closePath();
  }

  /* coarse occupancy grid so badges and names never stack on each other: whatever is
     drawn first claims its cells, anything later that would overlap it is skipped */
  const OCC_W = 26, OCC_H = 12;
  function occTake(occ, sx, sy, w, h) {
    h = h || OCC_H;
    const x0 = Math.floor((sx - w / 2) / OCC_W), x1 = Math.floor((sx + w / 2) / OCC_W);
    const y0 = Math.floor((sy - h / 2) / OCC_H), y1 = Math.floor((sy + h / 2) / OCC_H);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (occ.has(x * 4096 + y)) return false;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) occ.add(x * 4096 + y);
    return true;
  }

  /* A country's name goes on its own connected landmasses, not on the area-weighted
     centre of everything it owns: that put "France" in the Sahara and "United Kingdom"
     over India. Each sizeable landmass gets its label (the one holding the capital
     first). Cached per country until its province list changes. */
  const anchorCache = new Map();
  function countryParts(c, G) {
    let sig = c.provinces.length;
    for (const pid of c.provinces) sig = (sig * 31 + pid) | 0;
    const hit = anchorCache.get(c.id);
    if (hit && hit.sig === sig) return hit.parts;
    const seen = new Set();
    const parts = [];
    for (const start of c.provinces) {
      if (seen.has(start) || G.provinces[start].sea) continue;
      let sx = 0, sy = 0, tot = 0, cap = false;
      const ids = new Set();
      const stack = [start]; seen.add(start);
      while (stack.length) {
        const id = stack.pop(), p = G.provinces[id];
        if (id === c.capital) cap = true;
        ids.add(id);
        sx += p.cx * p.area; sy += p.cy * p.area; tot += p.area;
        for (const n of p.neighbors) {
          if (seen.has(n)) continue;
          const q = G.provinces[n];
          if (q.owner === c.id && !q.sea) { seen.add(n); stack.push(n); }
        }
      }
      if (tot) parts.push({ x: sx / tot, y: sy / tot, area: tot, cap, ids });
    }
    parts.sort((a, b) => b.cap - a.cap || b.area - a.area);
    anchorCache.set(c.id, { sig, parts });
    return parts;
  }
  /* "Osmanlı İmparatorluğu" → "Osmanlı" when the full title will not fit */
  const TITLE_RX = /\s+\S*(İmparatorluğu|Krallığı|Cumhuriyeti|Devleti|Sultanlığı|Hanlığı|Halifeliği|Prensliği|Dükalığı|Beyliği|Konfederasyonu|Federasyonu|Birliği|Hanedanı|Imperium|Empire|Kingdom)$/i;

  function drawLabels(visible) {
    const G = g().G, z = cam.z;
    const occ = new Set();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';

    /* country names — drawn first and they claim their space, so nothing sits on them */
    if (G.mapMode === 'political' || G.mapMode === 'diplomacy') {
      const names = [];
      const cs = G.map.cs || 1;                   // province area is counted in grid cells
      const vx0 = (0 - cw / 2) / z + cam.x, vx1 = (cw - cw / 2) / z + cam.x;
      const vy0 = (0 - ch / 2) / z + cam.y, vy1 = (ch - ch / 2) / z + cam.y;
      for (const c of g().alive()) {
        if (!c.provinces.length) continue;
        const parts = countryParts(c, G);
        for (let i = 0; i < parts.length && i < 4; i++) {
          const pt = parts[i];
          const span = Math.sqrt(pt.area) * cs * z;
          if (span < 36) continue;
          let wx = pt.x, wy = pt.y;
          // a landmass bigger than the screen whose centre is out of view: label the part you can see
          if (wx < vx0 || wx > vx1 || wy < vy0 || wy > vy1) {
            let sx = 0, sy = 0, tot = 0;
            for (const p of visible) {
              if (!pt.ids.has(p.id) || p.cx < vx0 || p.cx > vx1 || p.cy < vy0 || p.cy > vy1) continue;
              sx += p.cx * p.area; sy += p.cy * p.area; tot += p.area;
            }
            if (tot * cs * cs * z * z < 4000) continue;
            wx = sx / tot; wy = sy / tot;
          }
          const x = (wx - cam.x) * z + cw / 2, y = (wy - cam.y) * z + ch / 2;
          if (x < -80 || y < -24 || x > cw + 80 || y > ch + 24) continue;
          names.push({ c, x, y, span: Math.min(span, Math.min(cw, ch) * 0.7), first: i === 0 });
        }
      }
      names.sort((a, b) => (b.c.id === G.playerId) - (a.c.id === G.playerId) || b.first - a.first || b.span - a.span);
      const placed = new Map();                   // country id → screen points already labelled
      for (const n of names) {
        // a second label for the same country only where the first one is far out of sight
        const prev = placed.get(n.c.id);
        if (prev && (prev.length >= 3 || prev.some(q => Math.hypot(q[0] - n.x, q[1] - n.y) < 420))) continue;
        const fs = U.clamp(n.span * 0.16, 10, 22);
        ctx.font = '700 ' + fs.toFixed(1) + 'px Cinzel, serif';
        let txt = n.c.name.toLocaleUpperCase('tr-TR');
        let w = ctx.measureText(txt).width;
        if (w > n.span * 1.5 && TITLE_RX.test(n.c.name)) {
          txt = n.c.name.replace(TITLE_RX, '').toLocaleUpperCase('tr-TR');
          w = ctx.measureText(txt).width;
        }
        if (w > n.span * 2.2) continue;                      // far wider than the country itself
        if (!occTake(occ, n.x, n.y, w + 6, fs + 4)) continue;
        ctx.lineWidth = Math.max(2.5, fs * .3); ctx.strokeStyle = 'rgba(0,0,0,.75)';
        ctx.strokeText(txt, n.x, n.y);
        ctx.fillStyle = n.c.id === G.playerId ? '#fff3cf' : 'rgba(255,255,255,.92)';
        ctx.fillText(txt, n.x, n.y);
        if (prev) prev.push([n.x, n.y]); else placed.set(n.c.id, [[n.x, n.y]]);
      }
    }

    /* army badges — batched: one fill for every pill, one stroke per owner colour */
    if (z > cam.minZ * 1.6) {
      const size = U.clamp(9 * Math.sqrt(z / cam.minZ) * 0.62, 8.5, 15);
      const font = '700 ' + size.toFixed(1) + 'px Inter, sans-serif';
      if (font !== widthFont) { widthCache.clear(); widthFont = font; }
      ctx.font = font;
      const h = size * 1.55;
      const body = new Path2D();
      const byCol = new Map();
      const texts = [];
      let cand = [];
      for (let i = 0; i < visible.length; i++) {
        const p = visible[i];
        if (p.sea || p.troops <= 0) continue;
        // a badge wider than the province it labels just buries the map
        if ((p.bbox[2] - p.bbox[0]) * z < 30 || (p.bbox[3] - p.bbox[1]) * z < 17) continue;
        const sx = (p.cx - cam.x) * z + cw / 2, sy = (p.cy - cam.y) * z + ch / 2;
        if (sx < -40 || sy < -24 || sx > cw + 40 || sy > ch + 24) continue;
        cand.push(p);
      }
      // your own armies first, then the biggest: when two badges would collide the
      // smaller one is the one left out
      const me = G.playerId;
      cand.sort((a, b) => (b.owner === me) - (a.owner === me) || b.troops - a.troops);
      if (cand.length > BADGE_CAP) cand.length = BADGE_CAP;
      for (let i = 0; i < cand.length; i++) {
        const p = cand[i];
        const sx = (p.cx - cam.x) * z + cw / 2, sy = (p.cy - cam.y) * z + ch / 2;
        const label = U.fmtShort(p.troops);
        const w = textW(label) + size * 1.5;
        if (!occTake(occ, sx, sy, w + 2, h)) continue;
        pill(body, sx - w / 2, sy - h / 2, w, h, h / 2);
        const col = p.owner >= 0 ? g().C(p.owner).col : '#7b8794';
        let grp = byCol.get(col);
        if (!grp) { grp = new Path2D(); byCol.set(col, grp); }
        pill(grp, sx - w / 2, sy - h / 2, w, h, h / 2);
        texts.push(label, sx, sy + 0.5);
      }
      if (texts.length) {
        ctx.fillStyle = 'rgba(10,15,22,.86)';
        ctx.fill(body);
        ctx.lineWidth = 1.4;
        for (const [col, path] of byCol) { ctx.strokeStyle = col; ctx.stroke(path); }
        ctx.fillStyle = '#fff';
        for (let i = 0; i < texts.length; i += 3) ctx.fillText(texts[i], texts[i + 1], texts[i + 2]);
      }
    }

    /* province names at high zoom */
    if (z > cam.minZ * 3.6) {
      const nf = '600 10.5px Inter, sans-serif';
      if (nf !== widthFont) { widthCache.clear(); widthFont = nf; }
      ctx.font = nf;
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.72)';
      const shown = [];
      for (let i = 0; i < visible.length; i++) {
        const p = visible[i];
        if (p.sea || p.area < 12) continue;
        if ((p.bbox[2] - p.bbox[0]) * z < 46) continue;
        const sx = (p.cx - cam.x) * z + cw / 2, sy = (p.cy - cam.y) * z + ch / 2 + (p.troops > 0 ? 16 : 0);
        if (sx < 0 || sy < 0 || sx > cw || sy > ch) continue;
        if (!occTake(occ, sx, sy, textW(p.name))) continue;
        ctx.strokeText(p.name, sx, sy);
        shown.push(p.name, sx, sy);
      }
      ctx.fillStyle = 'rgba(255,255,255,.9)';
      for (let i = 0; i < shown.length; i += 3) ctx.fillText(shown[i], shown[i + 1], shown[i + 2]);
    }

    /* region names in culture mode */
    if (G.mapMode === 'culture') {
      ctx.font = '700 13px Cinzel, serif';
      for (const r of G.regions) {
        const x = (r.cx - cam.x) * z + cw / 2, y = (r.cy - cam.y) * z + ch / 2;
        if (x < 0 || y < 0 || x > cw || y > ch) continue;
        ctx.lineWidth = 3.5; ctx.strokeStyle = 'rgba(0,0,0,.7)';
        ctx.strokeText(r.name, x, y); ctx.fillStyle = '#fff'; ctx.fillText(r.name, x, y);
      }
    }
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  return { PROF, init, resize, fit, markDirty, markDirtyStats, markDirtyDiplo, redraw, provinceAt, pan, zoomAt, centerOn,
           setHighlight, pushArrow, cam, w2s, s2w, provColor, ensureVisible };
})();
