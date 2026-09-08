/* Canvas renderer: camera, map modes, country outlines, labels, army badges */
AOH.Render = (function () {
  const U = AOH.util, D = AOH.D;
  let cv, ctx, dpr = 1, cw = 0, ch = 0;
  const cam = { x: 0, y: 0, z: 1, minZ: .2, maxZ: 9 };
  let needsDraw = true, ownerDirty = true, lastOutline = 0, gen = 0;
  let buf = null, bctx = null, bufScale = 0, bufGen = -1, bufMode = '', bufPlayer = -2, bufDpr = 0;
  let bufRect = null;
  const colCache = new Map(); let colGen = -1;
  const outlines = new Map();          // countryId -> Path2D
  let highlight = null;                // {provs:Set, col}
  let arrows = [];                     // transient move arrows
  const g = () => AOH.Game;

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
  function markDirty() { gen++; ownerDirty = true; needsDraw = true; }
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

  function provinceAt(sx, sy) {
    const m = g().G.map; if (!m) return -1;
    const [wx, wy] = s2w(sx, sy);
    const cx = Math.floor(wx / m.cs), cy = Math.floor(wy / m.cs);
    if (cx < 0 || cy < 0 || cx >= m.gw || cy >= m.gh) return -1;
    return m.cellProv[cy * m.gw + cx];
  }

  function pan(dx, dy) {
    const m = g().G.map; if (!m) return;
    cam.x = U.clamp(cam.x - dx / cam.z, -m.W * .15, m.W * 1.15);
    cam.y = U.clamp(cam.y - dy / cam.z, -m.H * .15, m.H * 1.15);
    needsDraw = true;
  }
  function zoomAt(sx, sy, factor) {
    const before = s2w(sx, sy);
    cam.z = U.clamp(cam.z * factor, cam.minZ, cam.maxZ);
    const after = s2w(sx, sy);
    cam.x += before[0] - after[0]; cam.y += before[1] - after[1];
    needsDraw = true;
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
    let c = colCache.get(p.id);
    if (c === undefined) { c = provColor(p); colCache.set(p.id, c); }
    return c;
  }

  function heat(t, a, b) {
    const A = U.hexToRgb(a), B = U.hexToRgb(b);
    return U.rgbToHex(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t);
  }

  /* ── country outline cache ── */
  function rebuildOutlines() {
    const G = g().G, m = G.map;
    outlines.clear();
    if (G.mapMode !== 'political' && G.mapMode !== 'diplomacy' && G.mapMode !== 'army') return;
    for (const c of g().alive()) {
      if (!c.provinces.length) continue;
      const cells = [];
      for (const pid of c.provinces) { const p = G.provinces[pid]; if (p) for (const cc of p.cells) cells.push(cc); }
      if (!cells.length) continue;
      const loops = AOH.MapGen.traceLoops(cells, m.gw, m.gh,
        i => { const pv = m.cellProv[i]; return pv >= 0 && G.provinces[pv].owner === c.id; });
      outlines.set(c.id, AOH.MapGen.loopsToPath(loops, m.cs, true).path);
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
  function drawWorld(c, list, z, withShadow) {
    const G = g().G, m = G.map;
    c.fillStyle = SEA;
    c.fillRect(-m.W * .25, -m.H * .25, m.W * 1.5, m.H * 1.5);

    // one shadow pass for the whole landmass instead of one per province
    if (m.landPath && withShadow) {
      c.save();
      c.shadowColor = 'rgba(0,0,0,.6)'; c.shadowBlur = 16 / z; c.shadowOffsetY = 6 / z;
      c.fillStyle = '#0c1a24';
      c.fill(m.landPath);
      c.restore();
    }

    for (let i = 0; i < list.length; i++) { const p = list[i]; c.fillStyle = colorOf(p); c.fill(p.path); }

    // wasteland gets a diagonal hatch so it never reads as someone's territory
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

    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      if (p.sea || p.unrest < 3) continue;
      c.save(); c.clip(p.path);
      c.globalAlpha = Math.min(.45, p.unrest * 0.055);
      c.fillStyle = '#000';
      c.fillRect(p.bbox[0], p.bbox[1], p.bbox[2] - p.bbox[0], p.bbox[3] - p.bbox[1]);
      c.restore();
    }

    c.lineJoin = 'round';
    c.strokeStyle = 'rgba(8,14,20,.42)';
    c.lineWidth = Math.max(0.35, 0.9 / z);
    for (let i = 0; i < list.length; i++) { const p = list[i]; if (!p.sea) c.stroke(p.path); }

    if (outlines.size) {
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
    }
  }

  /* Frames are blitted from a cached raster covering the view plus a margin, so panning
     and zooming cost one drawImage instead of re-stroking thousands of province paths. */
  function ensureBuffer(v0, v1) {
    const G = g().G, m = G.map;
    const bdpr = Math.min(dpr, 1.5);
    const vw = v1[0] - v0[0], vh = v1[1] - v0[1];
    const M = 0.45;
    let rx0 = Math.max(0, v0[0] - vw * M), ry0 = Math.max(0, v0[1] - vh * M);
    let rx1 = Math.min(m.W, v1[0] + vw * M), ry1 = Math.min(m.H, v1[1] + vh * M);
    if (rx1 <= rx0 || ry1 <= ry0) return false;
    let bs = cam.z * bdpr;
    const MAXPIX = 18e6;
    const pix = (rx1 - rx0) * (ry1 - ry0) * bs * bs;
    if (pix > MAXPIX) bs *= Math.sqrt(MAXPIX / pix);

    // compare against the view clipped to the world, or a zoomed-out view (which spills
    // past the map edge) would miss the cache on every single frame
    const cx0 = Math.max(v0[0], 0), cy0 = Math.max(v0[1], 0);
    const cx1 = Math.min(v1[0], m.W), cy1 = Math.min(v1[1], m.H);
    const covers = bufRect && cx0 >= bufRect[0] - 1e-6 && cy0 >= bufRect[1] - 1e-6 &&
                              cx1 <= bufRect[2] + 1e-6 && cy1 <= bufRect[3] + 1e-6;
    const stale = !buf || bufGen !== gen || bufMode !== G.mapMode || bufPlayer !== G.playerId ||
      bufDpr !== dpr || !covers || Math.abs(bs - bufScale) / (bufScale || 1) > 0.25;
    if (!stale) return true;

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
    drawWorld(bctx, list, bs / bdpr, whole);
    bufRect = [rx0, ry0, rx1, ry1];
    bufScale = bs; bufMode = G.mapMode; bufPlayer = G.playerId; bufDpr = dpr;
    bufGen = ownerDirty ? -1 : gen;
    return true;
  }

  function draw(now) {
    const G = g().G, m = G.map;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#08111a';
    ctx.fillRect(0, 0, cw, ch);
    if (!m) return;

    if (ownerDirty) {
      if (performance.now() - lastOutline > 120) {
        rebuildOutlines(); ownerDirty = false; lastOutline = performance.now();
      } else needsDraw = true;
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
      ctx.imageSmoothingQuality = 'low';
      const R = bufRect, k = buf.width / (R[2] - R[0]);
      const sx0 = U.clamp(v0[0], R[0], R[2]), sy0 = U.clamp(v0[1], R[1], R[3]);
      const sx1 = U.clamp(v1[0], R[0], R[2]), sy1 = U.clamp(v1[1], R[1], R[3]);
      if (sx1 > sx0 && sy1 > sy0)
        ctx.drawImage(buf, (sx0 - R[0]) * k, (sy0 - R[1]) * k, (sx1 - sx0) * k, (sy1 - sy0) * k,
          sx0, sy0, sx1 - sx0, sy1 - sy0);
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

  /* coarse occupancy grid so badges and province names stop stacking on each other */
  const OCC_W = 52, OCC_H = 13;
  function occTake(occ, sx, sy, w) {
    const x0 = Math.floor((sx - w / 2) / OCC_W), x1 = Math.floor((sx + w / 2) / OCC_W);
    const y = Math.floor(sy / OCC_H);
    for (let x = x0; x <= x1; x++) if (occ.has(x * 4096 + y)) return false;
    for (let x = x0; x <= x1; x++) occ.add(x * 4096 + y);
    return true;
  }

  function drawLabels(visible) {
    const G = g().G, z = cam.z;
    const occ = new Set();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';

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
      if (cand.length > BADGE_CAP) { cand.sort((a, b) => b.troops - a.troops); cand.length = BADGE_CAP; }
      for (let i = 0; i < cand.length; i++) {
        const p = cand[i];
        const sx = (p.cx - cam.x) * z + cw / 2, sy = (p.cy - cam.y) * z + ch / 2;
        const label = U.fmtShort(p.troops);
        const w = textW(label) + size * 1.5;
        occTake(occ, sx, sy, w);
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

    /* country names */
    if (G.mapMode === 'political' || G.mapMode === 'diplomacy') {
      for (const c of g().alive()) {
        if (c.provinces.length < 2) continue;
        let sx = 0, sy = 0, tot = 0;
        for (const pid of c.provinces) { const p = G.provinces[pid]; sx += p.cx * p.area; sy += p.cy * p.area; tot += p.area; }
        if (!tot) continue;
        const x = (sx / tot - cam.x) * z + cw / 2, y = (sy / tot - cam.y) * z + ch / 2;
        if (x < -80 || y < -24 || x > cw + 80 || y > ch + 24) continue;
        const span = Math.sqrt(tot) * z;
        if (span < 34) continue;
        const fs = U.clamp(span * 0.16, 9, 22);
        ctx.font = '700 ' + fs.toFixed(1) + 'px Cinzel, serif';
        const txt = c.name.toUpperCase();
        ctx.lineWidth = Math.max(2.5, fs * .3); ctx.strokeStyle = 'rgba(0,0,0,.75)';
        ctx.strokeText(txt, x, y);
        ctx.fillStyle = c.id === G.playerId ? '#fff3cf' : 'rgba(255,255,255,.92)';
        ctx.fillText(txt, x, y);
      }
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

  return { init, resize, fit, markDirty, redraw, provinceAt, pan, zoomAt, centerOn,
           setHighlight, pushArrow, cam, w2s, s2w, provColor };
})();
