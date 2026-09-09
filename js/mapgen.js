/* Procedural world: heightmap -> land cells -> provinces -> outlines -> regions */
AOH.MapGen = (function () {
  const U = AOH.util;

  /* ── value-noise fBm ── */
  function noiseField(rng, size) {
    const g = new Float32Array(size * size);
    for (let i = 0; i < g.length; i++) g[i] = rng.next();
    return function (x, y) {
      const fx = x * size, fy = y * size;
      const ix = Math.floor(fx), iy = Math.floor(fy);
      const x0 = ((ix % size) + size) % size, y0 = ((iy % size) + size) % size;
      const x1 = (x0 + 1) % size, y1 = (y0 + 1) % size;
      const tx = U.smooth(fx - ix), ty = U.smooth(fy - iy);
      const a = U.lerp(g[y0 * size + x0], g[y0 * size + x1], tx);
      const b = U.lerp(g[y1 * size + x0], g[y1 * size + x1], tx);
      return U.lerp(a, b, ty);
    };
  }
  function fbm(rng, octaves, base) {
    const fs = [];
    for (let o = 0; o < octaves; o++) fs.push(noiseField(rng, base << o));
    return function (x, y) {
      let v = 0, amp = 1, tot = 0;
      for (let o = 0; o < fs.length; o++) { v += fs[o](x, y) * amp; tot += amp; amp *= 0.5; }
      return v / tot;
    };
  }

  /* ── binary min-heap for region growth ── */
  function Heap() {
    const a = [];
    return {
      size: () => a.length,
      push(k, v) {
        a.push([k, v]); let i = a.length - 1;
        while (i > 0) { const p = (i - 1) >> 1; if (a[p][0] <= a[i][0]) break; const t = a[p]; a[p] = a[i]; a[i] = t; i = p; }
      },
      pop() {
        const top = a[0], last = a.pop();
        if (a.length) {
          a[0] = last; let i = 0;
          for (;;) {
            const l = 2 * i + 1, r = l + 1; let m = i;
            if (l < a.length && a[l][0] < a[m][0]) m = l;
            if (r < a.length && a[r][0] < a[m][0]) m = r;
            if (m === i) break; const t = a[m]; a[m] = a[i]; a[i] = t; i = m;
          }
        }
        return top;
      }
    };
  }

  /* ── directed boundary-edge loop tracing (handles holes & islands) ── */
  // dirs: 0=+x, 1=+y, 2=-x, 3=-y  (screen coords, y down)
  const DX = [1, 0, -1, 0], DY = [0, 1, 0, -1];

  function traceLoops(cells, gw, gh, inside) {
    // collect directed boundary edges with the region on the RIGHT of travel
    const edges = new Map();          // key(startLattice, dir) ; startKey -> [dir,...]
    const starts = new Map();
    const add = (x, y, d) => {
      const k = x * 100000 + y;
      let l = starts.get(k); if (!l) { l = []; starts.set(k, l); }
      l.push(d); edges.set(k * 4 + d, false);
    };
    for (let n = 0; n < cells.length; n++) {
      const idx = cells[n], cx = idx % gw, cy = (idx / gw) | 0;
      if (cy === 0 || !inside((cy - 1) * gw + cx)) add(cx, cy, 0);            // top: ->
      if (cy === gh - 1 || !inside((cy + 1) * gw + cx)) add(cx + 1, cy + 1, 2); // bottom: <-
      if (cx === 0 || !inside(cy * gw + cx - 1)) add(cx, cy + 1, 3);          // left: up
      if (cx === gw - 1 || !inside(cy * gw + cx + 1)) add(cx + 1, cy, 1);     // right: down
    }
    const loops = [];
    for (const [ek, done] of edges) {
      if (done) continue;
      let d = ek & 3, k = (ek - d) / 4;
      let x = Math.floor(k / 100000), y = k % 100000;
      const pts = [];
      let guard = 0;
      for (;;) {
        if (++guard > 400000) break;
        const key = x * 100000 + y;
        const ekey = key * 4 + d;
        if (edges.get(ekey) !== false) break;   // already used or not an edge
        edges.set(ekey, true);
        pts.push(x, y);
        x += DX[d]; y += DY[d];
        const nk = x * 100000 + y;
        const cand = starts.get(nk);
        if (!cand) break;
        // prefer turning right (clockwise) first to keep loops simple
        let nd = -1;
        for (const off of [3, 0, 1, 2]) {
          const t = (d + off) & 3;
          if (cand.indexOf(t) >= 0 && edges.get(nk * 4 + t) === false) { nd = t; break; }
        }
        if (nd < 0) break;
        d = nd;
      }
      if (pts.length >= 8) loops.push(pts);
    }
    return loops;
  }

  function collapse(pts) {                       // drop collinear lattice points
    const n = pts.length / 2; if (n < 4) return pts;
    const out = [];
    for (let i = 0; i < n; i++) {
      const p = (i - 1 + n) % n, q = (i + 1) % n;
      const ax = pts[i * 2] - pts[p * 2], ay = pts[i * 2 + 1] - pts[p * 2 + 1];
      const bx = pts[q * 2] - pts[i * 2], by = pts[q * 2 + 1] - pts[i * 2 + 1];
      if (ax * by - ay * bx !== 0) out.push(pts[i * 2], pts[i * 2 + 1]);
    }
    return out.length >= 6 ? out : pts;
  }

  function chaikin(pts, iters) {                 // closed-polygon corner cutting
    let p = pts;
    for (let it = 0; it < iters; it++) {
      const n = p.length / 2; if (n < 4) break;
      const o = new Array(n * 4);
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        const x0 = p[i * 2], y0 = p[i * 2 + 1], x1 = p[j * 2], y1 = p[j * 2 + 1];
        o[i * 4] = x0 * 0.75 + x1 * 0.25; o[i * 4 + 1] = y0 * 0.75 + y1 * 0.25;
        o[i * 4 + 2] = x0 * 0.25 + x1 * 0.75; o[i * 4 + 3] = y0 * 0.25 + y1 * 0.75;
      }
      p = o;
    }
    return p;
  }

  /* Only the Path2D is ever drawn, so the point arrays are not kept: at ~326k points
     across a real-world map that was 2.6 MB of Float32Array nobody read. */
  function loopsToPath(loops, cs, smooth) {
    const path = new Path2D();
    let pts = 0;
    for (const raw of loops) {
      let p = collapse(raw);
      if (smooth) p = chaikin(p, 2);
      const n = p.length / 2; if (n < 3) continue;
      pts += n;
      path.moveTo(p[0] * cs, p[1] * cs);
      for (let i = 1; i < n; i++) path.lineTo(p[i * 2] * cs, p[i * 2 + 1] * cs);
      path.closePath();
    }
    return { path, pts };
  }

  /* ── main generator ── */
  function generate(opt, onProgress) {
    const rng = AOH.RNG(opt.seed);
    const gw = opt.gridW || 480, gh = opt.gridH || 268, cs = opt.cellSize || 5;
    const N = gw * gh;
    const W = gw * cs, H = gh * cs;
    const prog = p => { if (onProgress) onProgress(p); };

    /* 1. height + moisture */
    prog(0.04);
    const hN = fbm(rng, 6, 4), mN = fbm(rng, 5, 3), wN = fbm(rng, 4, 6);
    const nCont = opt.continents || rng.int(4, 7);
    const conts = [];
    for (let i = 0; i < nCont; i++) {
      conts.push({ x: rng.range(.12, .88), y: rng.range(.16, .84),
                   rx: rng.range(.13, .30), ry: rng.range(.11, .26) });
    }
    const height = new Float32Array(N), moist = new Float32Array(N);
    for (let y = 0; y < gh; y++) {
      const v = y / gh;
      for (let x = 0; x < gw; x++) {
        const u = x / gw, i = y * gw + x;
        let mask = 0;
        for (const c of conts) {
          const dx = (u - c.x) / c.rx, dy = (v - c.y) / c.ry;
          const d = Math.sqrt(dx * dx + dy * dy);
          const warp = wN(u * 1.7, v * 1.7) * 0.55;
          mask = Math.max(mask, U.clamp(1.18 - d + warp - 0.28, 0, 1));
        }
        const edge = U.clamp(Math.min(u, 1 - u) / 0.07, 0, 1) * U.clamp(Math.min(v, 1 - v) / 0.06, 0, 1);
        height[i] = (hN(u, v) * 0.48 + mask * 0.86) * (0.25 + 0.75 * edge);
        moist[i] = mN(u * 1.3 + 0.3, v * 1.3 + 0.7);
      }
    }
    /* threshold for target land fraction */
    const landFrac = opt.landFrac || 0.33;
    const sample = [];
    for (let i = 0; i < N; i += 7) sample.push(height[i]);
    sample.sort((a, b) => a - b);
    const seaLevel = sample[Math.floor(sample.length * (1 - landFrac))];

    const isLand = new Uint8Array(N);
    const landCells = [], seaCells = [];
    for (let i = 0; i < N; i++) {
      if (height[i] > seaLevel) { isLand[i] = 1; landCells.push(i); } else seaCells.push(i);
    }
    prog(0.18);

    /* 2. remove tiny islands / lakes for a cleaner map */
    const comp = new Int32Array(N).fill(-1);
    let compId = 0; const compSize = [];
    const stack = [];
    for (let s = 0; s < N; s++) {
      if (comp[s] >= 0) continue;
      const v = isLand[s]; let sz = 0;
      comp[s] = compId; stack.push(s);
      while (stack.length) {
        const c = stack.pop(); sz++;
        const cx = c % gw, cy = (c / gw) | 0;
        for (let k = 0; k < 4; k++) {
          const nx = cx + DX[k], ny = cy + DY[k];
          if (nx < 0 || ny < 0 || nx >= gw || ny >= gh) continue;
          const ni = ny * gw + nx;
          if (comp[ni] < 0 && isLand[ni] === v) { comp[ni] = compId; stack.push(ni); }
        }
      }
      compSize.push(sz); compId++;
    }
    const minIsle = Math.max(14, Math.round(N * 0.00035));
    for (let i = 0; i < N; i++) if (compSize[comp[i]] < minIsle) isLand[i] = isLand[i] ? 0 : 1;
    landCells.length = 0; seaCells.length = 0;
    for (let i = 0; i < N; i++) (isLand[i] ? landCells : seaCells).push(i);
    prog(0.26);

    /* 3. province seeds + weighted growth */
    const target = Math.max(24, Math.min(opt.provinces || 900, Math.floor(landCells.length / 10)));
    function placeSeeds(cellList, count) {
      const sp = Math.max(1.5, Math.sqrt(cellList.length / Math.max(1, count)) * 0.74);
      const bw = Math.ceil(gw / sp) + 1, bh = Math.ceil(gh / sp) + 1;
      const bucket = new Int32Array(bw * bh).fill(-1);
      const out = [];
      for (const c of rng.shuffle(cellList.slice())) {
        if (out.length >= count) break;
        const cx = c % gw, cy = (c / gw) | 0;
        const bx = (cx / sp) | 0, by = (cy / sp) | 0;
        let ok = true;
        for (let dy = -1; dy <= 1 && ok; dy++) for (let dx = -1; dx <= 1; dx++) {
          const nx = bx + dx, ny = by + dy;
          if (nx < 0 || ny < 0 || nx >= bw || ny >= bh) continue;
          const o = bucket[ny * bw + nx];
          if (o < 0) continue;
          const ox = o % gw, oy = (o / gw) | 0;
          if ((ox - cx) * (ox - cx) + (oy - cy) * (oy - cy) < sp * sp) { ok = false; break; }
        }
        if (ok) { bucket[by * bw + bx] = c; out.push(c); }
      }
      return out;
    }
    const seeds = placeSeeds(landCells, target);
    const seaSeeds = placeSeeds(seaCells, Math.max(6, Math.round(seeds.length * 0.14)));
    prog(0.36);

    const cellProv = new Int32Array(N).fill(-1);
    const heap = Heap();
    const allSeeds = seeds.concat(seaSeeds);
    allSeeds.forEach((c, pid) => { cellProv[c] = pid; heap.push(0, c | 0); });
    const provCells = allSeeds.map(c => [c]);
    while (heap.size()) {
      const [d, c] = heap.pop();
      const pid = cellProv[c];
      const cx = c % gw, cy = (c / gw) | 0;
      for (let k = 0; k < 4; k++) {
        const nx = cx + DX[k], ny = cy + DY[k];
        if (nx < 0 || ny < 0 || nx >= gw || ny >= gh) continue;
        const ni = ny * gw + nx;
        if (cellProv[ni] >= 0) continue;
        if (isLand[ni] !== isLand[c]) continue;                 // never cross the shoreline
        cellProv[ni] = pid; provCells[pid].push(ni);
        heap.push(d + 1 + rng.next() * 0.85, ni);
      }
    }
    /* stray cells (islands that never received a seed) become their own provinces */
    for (let i = 0; i < N; i++) {
      if (cellProv[i] >= 0) continue;
      const pid = provCells.length, list = [];
      cellProv[i] = pid;
      const st = [i];
      while (st.length) {
        const c = st.pop(); list.push(c);
        const cx = c % gw, cy = (c / gw) | 0;
        for (let k = 0; k < 4; k++) {
          const nx = cx + DX[k], ny = cy + DY[k];
          if (nx < 0 || ny < 0 || nx >= gw || ny >= gh) continue;
          const ni = ny * gw + nx;
          if (cellProv[ni] < 0 && isLand[ni] === isLand[c]) { cellProv[ni] = pid; st.push(ni); }
        }
      }
      provCells.push(list); allSeeds.push(i);
    }
    prog(0.52);

    /* 4. province objects */
    const namer = AOH.D.makeNamer(rng);
    const provinces = [];
    for (let pid = 0; pid < allSeeds.length; pid++) {
      const cells = provCells[pid];
      if (!cells.length) continue;
      let sx = 0, sy = 0, hSum = 0, mSum = 0, minx = 1e9, miny = 1e9, maxx = -1e9, maxy = -1e9;
      for (const c of cells) {
        const cx = c % gw, cy = (c / gw) | 0;
        sx += cx; sy += cy; hSum += height[c]; mSum += moist[c];
        if (cx < minx) minx = cx; if (cx > maxx) maxx = cx;
        if (cy < miny) miny = cy; if (cy > maxy) maxy = cy;
      }
      const n = cells.length;
      provinces.push({
        id: provinces.length, cells: Int32Array.from(cells), area: n,
        cx: (sx / n + 0.5) * cs, cy: (sy / n + 0.5) * cs,
        bbox: [minx * cs, miny * cs, (maxx + 1) * cs, (maxy + 1) * cs],
        sea: isLand[cells[0]] === 0,
        h: hSum / n, moist: mSum / n,
        name: '', terrain: 'plains', owner: -1, region: -1, continent: -1,
        pop: 0, dev: 1, troops: 0, moved: 0, fort: 0, unrest: 0,
        religion: 0, buildings: [], resource: -1, coastal: false, neighbors: [],
        capitalOf: -1
      });
    }
    // re-map cellProv to new ids (ids kept identical: provinces pushed in pid order)
    prog(0.62);

    /* 5. adjacency + coastal flag */
    for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
      const i = y * gw + x, a = cellProv[i];
      if (a < 0) continue;
      if (x + 1 < gw) { const b = cellProv[i + 1]; if (b >= 0 && b !== a) link(a, b); }
      if (y + 1 < gh) { const b = cellProv[i + gw]; if (b >= 0 && b !== a) link(a, b); }
    }
    function link(a, b) {
      const A = provinces[a], B = provinces[b];
      if (A.neighbors.indexOf(b) < 0) A.neighbors.push(b);
      if (B.neighbors.indexOf(a) < 0) B.neighbors.push(a);
    }
    for (const p of provinces) {
      if (p.sea) continue;
      p.coastal = p.neighbors.some(n => provinces[n].sea);
    }
    prog(0.70);

    /* 6. terrain, resources, population, names */
    const T = AOH.D.TERRAIN;
    for (const p of provinces) {
      p.name = namer.city();
      if (p.sea) { p.terrain = 'coast'; continue; }
      const lat = Math.abs((p.cy / H) - 0.5) * 2;
      const elev = (p.h - seaLevel) / Math.max(0.001, 1 - seaLevel);
      const m = p.moist;
      let t;
      if (elev > 0.62) t = 'mountain';
      else if (elev > 0.42) t = 'hills';
      else if (lat > 0.84) t = 'tundra';
      else if (lat > 0.68) t = m > 0.45 ? 'forest' : 'tundra';
      else if (lat > 0.26 && lat < 0.48 && m < 0.38) t = 'desert';
      else if (lat < 0.2 && m > 0.56) t = 'jungle';
      else if (m > 0.62) t = 'forest';
      else if (m < 0.3) t = 'steppe';
      else if (elev < 0.1 && m > 0.5) t = 'marsh';
      else t = p.coastal && rng.chance(0.5) ? 'coast' : 'plains';
      p.terrain = t;
      const base = T[t].pop;
      p.pop = Math.round(rng.range(9000, 52000) * base * (0.55 + p.area / 70) * (p.coastal ? 1.25 : 1));
      p.dev = U.clamp(Math.round(rng.range(1, 4) * base), 1, 6);
      if (rng.chance(0.24)) p.resource = rng.int(0, AOH.D.RESOURCE.length - 1);
    }
    prog(0.78);

    /* 7. continents + regions (k-means over land provinces) */
    const land = provinces.filter(p => !p.sea);
    // continents from land-cell connectivity
    const contOf = new Map(); let cId = 0;
    const contNames = [];
    for (const p of land) {
      if (p.continent >= 0) continue;
      const q = [p]; p.continent = cId;
      while (q.length) {
        const c = q.pop();
        for (const n of c.neighbors) {
          const nb = provinces[n];
          if (!nb.sea && nb.continent < 0) { nb.continent = cId; q.push(nb); }
        }
      }
      contNames.push(namer.continent()); cId++;
    }
    // merge tiny continents into "islands"
    const contCount = new Array(cId).fill(0);
    for (const p of land) contCount[p.continent]++;

    const K = Math.max(2, Math.round(land.length / 42));
    let cents = rng.shuffle(land.slice()).slice(0, K).map(p => [p.cx, p.cy]);
    const assign = new Int32Array(land.length);
    for (let it = 0; it < 14; it++) {
      for (let i = 0; i < land.length; i++) {
        const p = land[i]; let best = 0, bd = 1e18;
        for (let k = 0; k < cents.length; k++) {
          const dx = p.cx - cents[k][0], dy = p.cy - cents[k][1];
          const d = dx * dx + dy * dy;
          if (d < bd) { bd = d; best = k; }
        }
        assign[i] = best;
      }
      const sx = new Float64Array(cents.length), sy = new Float64Array(cents.length), sn = new Float64Array(cents.length);
      for (let i = 0; i < land.length; i++) { sx[assign[i]] += land[i].cx; sy[assign[i]] += land[i].cy; sn[assign[i]]++; }
      for (let k = 0; k < cents.length; k++) if (sn[k]) cents[k] = [sx[k] / sn[k], sy[k] / sn[k]];
    }
    const regions = [];
    for (let k = 0; k < cents.length; k++)
      regions.push({ id: k, name: namer.region(), cx: cents[k][0], cy: cents[k][1], provinces: [],
                     col: U.hsl(k * 47 + 20, 55, 55) });
    for (let i = 0; i < land.length; i++) { land[i].region = assign[i]; regions[assign[i]].provinces.push(land[i].id); }
    // religion clusters follow regions
    for (const r of regions) r.religion = rng.int(0, AOH.D.RELIGION.length - 2);
    for (const p of land) p.religion = rng.chance(0.86) ? regions[p.region].religion
                                                        : rng.int(0, AOH.D.RELIGION.length - 2);
    prog(0.86);

    /* 8. outlines */
    for (const p of provinces) {
      const loops = traceLoops(p.cells, gw, gh, i => cellProv[i] === p.id);
      const r = loopsToPath(loops, cs, true);
      p.path = r.path;
    }
    // union of every land province: one cheap shadow pass, and one stroke for all borders
    const landPath = new Path2D(), borderPath = new Path2D();
    for (const p of provinces) if (!p.sea) { landPath.addPath(p.path); borderPath.addPath(p.path); }
    prog(0.98);

    return {
      landPath, borderPath,
      seed: opt.seed, gw, gh, cs, W, H, seaLevel,
      cellProv,                      // height/moist/isLand are generation scratch, not kept
      provinces, regions, contNames, namer, rng,
      landCount: land.length, seaCount: provinces.length - land.length,
      traceLoops, loopsToPath
    };
  }

  return { generate, traceLoops, loopsToPath, fbm };
})();
