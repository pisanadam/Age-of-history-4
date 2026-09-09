/* Real Earth map: decodes the packed Natural Earth raster into the engine's map shape */
AOH.WorldMap = (function () {
  const U = AOH.util, D = AOH.D;
  const DX = [1, 0, -1, 0], DY = [0, 1, 0, -1];
  let cache = null;

  /* ── decoding ── */
  function bytes(b64) {
    const bin = atob(b64), a = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i);
    return a;
  }
  function rleInto(b64, out) {
    const b = bytes(b64); let i = 0, o = 0, c, v, sh;
    while (i < b.length) {
      let run = 0; sh = 0;
      do { c = b[i++]; run += (c & 127) * Math.pow(2, sh); sh += 7; } while (c & 128);
      v = 0; sh = 0;
      do { c = b[i++]; v += (c & 127) * Math.pow(2, sh); sh += 7; } while (c & 128);
      v -= 1;
      for (let k = 0; k < run; k++) out[o++] = v;
    }
    return o;
  }
  function varints(b64, n) {
    const b = bytes(b64), out = new Float64Array(n);
    let i = 0, o = 0, c, sh;
    while (i < b.length && o < n) {
      let v = 0; sh = 0;
      do { c = b[i++]; v += (c & 127) * Math.pow(2, sh); sh += 7; } while (c & 128);
      out[o++] = v;
    }
    return out;
  }

  function base() {
    if (cache) return cache;
    const Wd = AOH.WORLD;
    const gw = Wd.gw, gh = Wd.gh, N = gw * gh, NP = Wd.provNames.length;
    const cellProv = new Int32Array(N); rleInto(Wd.cells, cellProv);
    const provCountry = new Int32Array(NP); rleInto(Wd.provCountry, provCountry);
    const pop = varints(Wd.pop, NP);
    cache = { gw, gh, N, NP, cellProv, provCountry, pop };
    return cache;
  }

  const eras = () => AOH.WORLD.eras;
  const era = id => AOH.WORLD.eras.find(e => e.id === id) || AOH.WORLD.eras[0];
  const trName = n => AOH.WORLD.tr[n] || n;

  /* UN sub-regions drive the Bölge map mode and formables; the raw data is English */
  const SUB_TR = {
    'Antarctica': 'Antarktika', 'Australia and New Zealand': 'Avustralya ve Yeni Zelanda',
    'Caribbean': 'Karayipler', 'Central America': 'Orta Amerika', 'Central Asia': 'Orta Asya',
    'Eastern Africa': 'Doğu Afrika', 'Eastern Asia': 'Doğu Asya', 'Eastern Europe': 'Doğu Avrupa',
    'Melanesia': 'Melanezya', 'Micronesia': 'Mikronezya', 'Middle Africa': 'Orta Afrika',
    'Northern Africa': 'Kuzey Afrika', 'Northern America': 'Kuzey Amerika',
    'Northern Europe': 'Kuzey Avrupa', 'Polynesia': 'Polinezya',
    'Seven seas (open ocean)': 'Açık Okyanus', 'South America': 'Güney Amerika',
    'South-Eastern Asia': 'Güneydoğu Asya', 'Southern Africa': 'Güney Afrika',
    'Southern Asia': 'Güney Asya', 'Southern Europe': 'Güney Avrupa',
    'Western Africa': 'Batı Afrika', 'Western Asia': 'Batı Asya', 'Western Europe': 'Batı Avrupa',
    'Other': 'Diğer'
  };

  /* ── geography helpers ── */
  const TMAP = { p: 'plains', s: 'steppe', f: 'forest', j: 'jungle', h: 'hills',
                 m: 'mountain', d: 'desert', t: 'tundra', w: 'marsh', c: 'coast' };

  function lonlat(Wd, cx, cy) {
    return [-180 + cx * Wd.step, Wd.latTop - cy * Wd.step];
  }

  /* religion is approximated from sub-region and date, not shipped per province */
  function religionFor(sub, lat, lon, year) {
    const PAGAN = 0, SHAMAN = 1, SUN = 2, MONO = 3, CRESCENT = 4, DHARMA = 5, SKY = 6, ANC = 7, SEC = 8;
    if (/Europe/.test(sub)) {
      if (year < 350) return PAGAN;
      if (year >= 1960 && /Northern|Western/.test(sub)) return SEC;
      return MONO;
    }
    if (sub === 'Western Asia' || sub === 'Northern Africa') {
      if (year < 340) return lon < 36 && lat > 30 ? PAGAN : SUN;
      if (year < 640) return MONO;
      return CRESCENT;
    }
    if (sub === 'Central Asia') return year < 950 ? SKY : CRESCENT;
    if (sub === 'Southern Asia') {
      if (year > 1200 && (lon < 76 || lat > 31)) return CRESCENT;
      return DHARMA;
    }
    if (sub === 'Eastern Asia') return year > 1949 && lon > 100 && lon < 125 ? SEC : ANC;
    if (sub === 'South-Eastern Asia') {
      if (year > 1400 && lat < 8 && lon > 95) return CRESCENT;
      return year < 200 ? SHAMAN : DHARMA;
    }
    if (/Africa/.test(sub)) {
      if (lat > 9 && lat < 19 && year > 1100) return CRESCENT;
      if (lon > 35 && lon < 43 && lat > 4 && lat < 16 && year > 350) return MONO;
      if (year > 1900 && lat < 5) return MONO;
      return SHAMAN;
    }
    if (/America|Caribbean/.test(sub)) {
      const andes = lat > -25 && lat < 25 && lon > -110 && lon < -60;
      if (year > 1600) return MONO;
      return andes ? SUN : SHAMAN;
    }
    if (/Australia|Melanesia|Micronesia|Polynesia/.test(sub)) return year > 1850 ? MONO : SHAMAN;
    return PAGAN;
  }

  /* a handful of real resource regions; everything else is deterministic flavour */
  const RES_BOX = [
    [9, 24, 48, 32, 'Petrol'], [46, 36, 56, 48, 'Petrol'], [-104, 26, -94, 36, 'Petrol'],
    [60, 55, 90, 70, 'Petrol'], [2, 4, 9, 8, 'Petrol'], [-72, 7, -60, 11, 'Petrol'],
    [24, -30, 30, -24, 'Altın'], [-124, 34, -118, 42, 'Altın'], [138, -34, 150, -20, 'Altın'],
    [95, -8, 132, 6, 'Baharat'], [72, 8, 80, 20, 'Baharat'],
    [40, 44, 100, 52, 'At'], [95, 42, 118, 50, 'At'],
    [-6, 40, 14, 47, 'Mermer'], [20, 36, 30, 42, 'Mermer'],
    [-4, 50, 8, 55, 'Kömür'], [110, 30, 122, 42, 'Kömür'], [-84, 36, -78, 42, 'Kömür'],
    [4, 44, 16, 48, 'Demir'], [55, 50, 70, 60, 'Demir'], [-52, -22, -40, -14, 'Demir']
  ];
  function resourceFor(lon, lat, terrain, id) {
    for (const [a, b, c, d, nm] of RES_BOX)
      if (lon >= a && lon <= c && lat >= b && lat <= d)
        return D.RESOURCE.findIndex(r => r.name === nm);
    const h = (id * 2654435761) >>> 0;
    if (h % 100 > 26) return -1;
    if (terrain === 'mountain' || terrain === 'hills') return D.RESOURCE.findIndex(r => r.name === 'Demir');
    if (terrain === 'coast') return D.RESOURCE.findIndex(r => r.name === 'Balık');
    if (terrain === 'forest' || terrain === 'jungle') return D.RESOURCE.findIndex(r => r.name === 'Kereste');
    if (terrain === 'steppe') return D.RESOURCE.findIndex(r => r.name === 'At');
    if (terrain === 'desert') return -1;
    return D.RESOURCE.findIndex(r => r.name === 'Tahıl');
  }

  /* ── build the engine map for one era ── */
  function build(eraId, opt, onProgress) {
    const Wd = AOH.WORLD, B = base(), E = era(eraId);
    const prog = p => onProgress && onProgress(p);
    prog(0.05);

    const gw = B.gw, gh = B.gh, N = B.N, cs = opt && opt.cellSize || Wd.cs;
    const rng = AOH.RNG((opt && opt.seed) || 20260908);
    const cellProv = new Int32Array(B.cellProv);          // sea provinces are appended into this
    const provinces = [];
    // one flat Int32Array carved into per-province views: 3.3k small arrays became 1 buffer
    const counts = new Int32Array(B.NP);
    for (let i = 0; i < N; i++) { const p = cellProv[i]; if (p >= 0) counts[p]++; }
    const offs = new Int32Array(B.NP + 1);
    for (let i = 0; i < B.NP; i++) offs[i + 1] = offs[i] + counts[i];
    const flatCells = new Int32Array(offs[B.NP]);
    const cursor = offs.slice(0, B.NP);
    for (let i = 0; i < N; i++) { const p = cellProv[i]; if (p >= 0) flatCells[cursor[p]++] = i; }
    const cellsOf = new Array(B.NP);
    for (let i = 0; i < B.NP; i++) cellsOf[i] = flatCells.subarray(offs[i], offs[i + 1]);
    prog(0.16);

    /* land provinces */
    for (let id = 0; id < B.NP; id++) {
      const cells = cellsOf[id];
      let sx = 0, sy = 0, minx = 1e9, miny = 1e9, maxx = -1e9, maxy = -1e9;
      for (const c of cells) {
        const x = c % gw, y = (c / gw) | 0;
        sx += x; sy += y;
        if (x < minx) minx = x; if (x > maxx) maxx = x;
        if (y < miny) miny = y; if (y > maxy) maxy = y;
      }
      const n = cells.length || 1;
      const cxc = sx / n + 0.5, cyc = sy / n + 0.5;
      const [lon, lat] = lonlat(Wd, cxc, cyc);
      const terrain = TMAP[Wd.terrain[id]] || 'plains';
      const ci = B.provCountry[id];
      const country = Wd.countries[ci] || { sub: 0, n: '—' };
      const sub = Wd.subregions[country.sub] || 'Other';
      provinces.push({
        id, cells, area: cells.length,
        cx: cxc * cs, cy: cyc * cs,
        bbox: [minx * cs, miny * cs, (maxx + 1) * cs, (maxy + 1) * cs],
        sea: false, lon, lat, terrain,
        name: Wd.provNames[id],
        modern: country.n, modernId: ci,
        region: country.sub, continent: country.sub,
        pop: Math.max(2000, Math.round(B.pop[id] * 100 * E.popf)),
        dev: 1, troops: 0, moved: 0, fort: 0, unrest: 0,
        religion: religionFor(sub, lat, lon, E.year),
        buildings: [], resource: resourceFor(lon, lat, terrain, id),
        coastal: false, neighbors: [], capitalOf: -1, owner: -1
      });
    }
    prog(0.3);

    /* sea provinces grown over the ocean, so fleets have somewhere to sail */
    const oceanCells = [];
    for (let i = 0; i < N; i++) if (cellProv[i] < 0) oceanCells.push(i);
    const seaCount = Math.max(24, Math.round(oceanCells.length / 620));
    const sp = Math.max(3, Math.sqrt(oceanCells.length / seaCount) * 0.78);
    const bw = Math.ceil(gw / sp) + 1, bh = Math.ceil(gh / sp) + 1;
    const bucket = new Int32Array(bw * bh).fill(-1);
    const seeds = [];
    for (const c of rng.shuffle(oceanCells.slice())) {
      if (seeds.length >= seaCount) break;
      const x = c % gw, y = (c / gw) | 0;
      const bx = (x / sp) | 0, by = (y / sp) | 0;
      let ok = true;
      for (let dy = -1; dy <= 1 && ok; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = bx + dx, ny = by + dy;
        if (nx < 0 || ny < 0 || nx >= bw || ny >= bh) continue;
        const o = bucket[ny * bw + nx];
        if (o < 0) continue;
        const ox = o % gw, oy = (o / gw) | 0;
        if ((ox - x) * (ox - x) + (oy - y) * (oy - y) < sp * sp) { ok = false; break; }
      }
      if (ok) { bucket[by * bw + bx] = c; seeds.push(c); }
    }
    // flood the ocean with a preallocated queue rather than a growing JS array
    const queue = new Int32Array(oceanCells.length);
    let qn = 0;
    seeds.forEach((c, k) => { cellProv[c] = B.NP + k; queue[qn++] = c; });
    for (let qi = 0; qi < qn; qi++) {
      const c = queue[qi], pid = cellProv[c], x = c % gw, y = (c / gw) | 0;
      for (let k = 0; k < 4; k++) {
        const nx = x + DX[k], ny = y + DY[k];
        if (nx < 0 || ny < 0 || nx >= gw || ny >= gh) continue;
        const ni = ny * gw + nx;
        if (cellProv[ni] !== -1) continue;
        cellProv[ni] = pid; queue[qn++] = ni;
      }
    }
    const seaCount2 = new Int32Array(seeds.length);
    for (let i = 0; i < qn; i++) seaCount2[cellProv[queue[i]] - B.NP]++;
    const seaOffs = new Int32Array(seeds.length + 1);
    for (let i = 0; i < seeds.length; i++) seaOffs[i + 1] = seaOffs[i] + seaCount2[i];
    const seaFlat = new Int32Array(qn);
    const seaCur = seaOffs.slice(0, seeds.length);
    for (let i = 0; i < qn; i++) { const s2 = cellProv[queue[i]] - B.NP; seaFlat[seaCur[s2]++] = queue[i]; }
    const seaCells = [];
    for (let i = 0; i < seeds.length; i++) seaCells.push(seaFlat.subarray(seaOffs[i], seaOffs[i + 1]));
    for (let k = 0; k < seeds.length; k++) {
      const cells = seaCells[k];
      let sx = 0, sy = 0, minx = 1e9, miny = 1e9, maxx = -1e9, maxy = -1e9;
      for (const c of cells) {
        const x = c % gw, y = (c / gw) | 0;
        sx += x; sy += y;
        if (x < minx) minx = x; if (x > maxx) maxx = x;
        if (y < miny) miny = y; if (y > maxy) maxy = y;
      }
      const n = cells.length;
      provinces.push({
        id: B.NP + k, cells, area: n, sea: true,
        cx: (sx / n + 0.5) * cs, cy: (sy / n + 0.5) * cs,
        bbox: [minx * cs, miny * cs, (maxx + 1) * cs, (maxy + 1) * cs],
        name: 'Açık Deniz', terrain: 'coast', owner: -1, region: -1, continent: -1,
        pop: 0, dev: 0, troops: 0, moved: 0, fort: 0, unrest: 0, religion: 0,
        buildings: [], resource: -1, coastal: false, neighbors: [], capitalOf: -1
      });
    }
    prog(0.5);

    /* adjacency + coastline flag */
    for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
      const i = y * gw + x, a = cellProv[i];
      if (a < 0) continue;
      if (x + 1 < gw) { const b = cellProv[i + 1]; if (b >= 0 && b !== a) link(a, b); }
      if (y + 1 < gh) { const b = cellProv[i + gw]; if (b >= 0 && b !== a) link(a, b); }
    }
    function link(a, b) {
      const A = provinces[a], B2 = provinces[b];
      if (A.neighbors.indexOf(b) < 0) A.neighbors.push(b);
      if (B2.neighbors.indexOf(a) < 0) B2.neighbors.push(a);
    }
    for (const p of provinces) if (!p.sea) p.coastal = p.neighbors.some(n => provinces[n].sea);
    prog(0.6);

    /* development scales with era, population density and coastline */
    for (const p of provinces) {
      if (p.sea) continue;
      const dens = p.pop / Math.max(1, p.area) / 90000;
      p.dev = U.clamp(Math.round(1 + dens * 6 + (p.coastal ? 1 : 0) + E.tech * 0.14), 1, 10);
    }

    /* outlines */
    let done = 0;
    for (const p of provinces) {
      const loops = AOH.MapGen.traceLoops(p.cells, gw, gh, i => cellProv[i] === p.id);
      const r = AOH.MapGen.loopsToPath(loops, cs, true);
      p.path = r.path;
      if ((++done & 255) === 0) prog(0.6 + 0.38 * done / provinces.length);
    }
    prog(0.99);

    /* regions = UN sub-regions, used by the Bölge map mode and by formables */
    const regions = Wd.subregions.map((name, i) => ({
      id: i, name: SUB_TR[name] || name, raw: name, provinces: [],
      col: U.hsl(i * 41 + 15, 52, 55), cx: 0, cy: 0, religion: 0
    }));
    for (const p of provinces) if (!p.sea && p.region >= 0) regions[p.region].provinces.push(p.id);
    for (const r of regions) {
      if (!r.provinces.length) continue;
      let sx = 0, sy = 0;
      for (const pid of r.provinces) { sx += provinces[pid].cx; sy += provinces[pid].cy; }
      r.cx = sx / r.provinces.length; r.cy = sy / r.provinces.length;
    }

    const landPath = new Path2D(), borderPath = new Path2D();
    for (const p of provinces) if (!p.sea) { landPath.addPath(p.path); borderPath.addPath(p.path); }

    return {
      real: true, era: E, seed: (opt && opt.seed) || 0,
      gw, gh, cs, W: gw * cs, H: gh * cs, seaLevel: 0,
      cellProv, provinces, regions, landPath, borderPath,
      contNames: Wd.subregions.map(n => SUB_TR[n] || n), namer: AOH.D.makeNamer(rng), rng,
      landCount: B.NP, seaCount: seeds.length,
      landProvinceCount: B.NP
    };
  }

  /* owners for an era, decoded on demand */
  function ownersOf(eraId) {
    const E = era(eraId), NP = base().NP;
    const out = new Int32Array(NP); rleInto(E.owners, out);
    return out;
  }

  return { base, build, eras, era, ownersOf, trName, religionFor, SUB_TR };
})();
