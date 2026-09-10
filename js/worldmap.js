/* Real Earth map: decodes the packed Natural Earth raster into the engine's map shape */
AOH.WorldMap = (function () {
  const U = AOH.util, D = AOH.D;
  const DX = [1, 0, -1, 0], DY = [0, 1, 0, -1];
  let cache = null, arcCache = null;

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

  /* Gerçek il sınırları paylaşımlı "yay"lar hâlinde geliyor: iki ilin arasındaki kenar
     bir kez saklanır, iki il de aynı noktalara referans verir. Sadeleştirme iki tarafta
     birebir aynı olduğu için aralarında boşluk açılmaz; ülke sınırı da ayrıca çizilmez,
     iki yakası farklı sahibe düşen yaylar zaten ülke sınırıdır. */
  function decodeArcs(Wd) {
    const q = Wd.bq, k = 1 / q;
    const ab = bytes(Wd.arcs);
    let i = 0;
    const rd = () => {                       // zigzag varint
      let v = 0, sh = 0, c;
      do { c = ab[i++]; v += (c & 127) * Math.pow(2, sh); sh += 7; } while (c & 128);
      return (v & 1) ? -(v + 1) / 2 : v / 2;
    };
    const nArcs = rd();
    const off = new Int32Array(nArcs + 1);
    const head = i;
    let total = 0;                            // first pass: how many points in all
    for (let a = 0; a < nArcs; a++) {
      const n = rd();
      off[a + 1] = off[a] + n;
      total += n;
      for (let p = 0; p < n * 2; p++) rd();
    }
    const xs = new Float32Array(total), ys = new Float32Array(total);
    i = head;
    for (let a = 0, o = 0; a < nArcs; a++) {
      const n = rd();
      let x = 0, y = 0;
      for (let p = 0; p < n; p++) {
        x += rd(); y += rd();
        xs[o] = x * k; ys[o] = y * k; o++;
      }
    }
    // which province lies on each side (-1 = open sea / outside)
    const sb = bytes(Wd.arcSides);
    let j = 0;
    const rds = () => { let v = 0, sh = 0, c; do { c = sb[j++]; v += (c & 127) * Math.pow(2, sh); sh += 7; } while (c & 128); return (v & 1) ? -(v + 1) / 2 : v / 2; };
    const sideA = new Int32Array(nArcs), sideB = new Int32Array(nArcs);
    for (let a = 0; a < nArcs; a++) { sideA[a] = rds() - 1; sideB[a] = rds() - 1; }
    // per province: rings of signed arc references
    const rb = bytes(Wd.provRings);
    let m = 0;
    const rdr = () => { let v = 0, sh = 0, c; do { c = rb[m++]; v += (c & 127) * Math.pow(2, sh); sh += 7; } while (c & 128); return (v & 1) ? -(v + 1) / 2 : v / 2; };
    const NP = Wd.provNames.length;
    const rings = new Array(NP);
    for (let p = 0; p < NP; p++) {
      const nr = rdr(), list = [];
      for (let r = 0; r < nr; r++) {
        const na = rdr(), ring = new Int32Array(na);
        let prev = 0;
        for (let a = 0; a < na; a++) { prev += rdr(); ring[a] = prev; }
        list.push(ring);
      }
      rings[p] = list;
    }
    /* Uç noktalara birer düğüm numarası: ülke sınırını çizerken yayları uç uca
       eklemek (binlerce ayrı parça yerine uzun çizgiler) tamsayı işine dönüşsün. */
    const nodeOf = new Map();
    const n0 = new Int32Array(nArcs), n1 = new Int32Array(nArcs);
    const nodeId = (x, y) => {
      const k = Math.round(x * q) * 131072 + Math.round(y * q);
      let v = nodeOf.get(k);
      if (v === undefined) { v = nodeOf.size; nodeOf.set(k, v); }
      return v;
    };
    for (let a = 0; a < nArcs; a++) {
      const s = off[a], e = off[a + 1];
      if (e <= s) { n0[a] = n1[a] = -1; continue; }
      n0[a] = nodeId(xs[s], ys[s]); n1[a] = nodeId(xs[e - 1], ys[e - 1]);
    }
    return { xs, ys, off, sideA, sideB, rings, nArcs, n0, n1, nodes: nodeOf.size };
  }

  /* Bir ilin çizim yolu: halkalarını yaylardan, yönleriyle birlikte diker. */
  function provincePath(T, p) {
    const path = new Path2D();
    const box = [1e18, 1e18, -1e18, -1e18];
    for (const ring of T.rings[p]) {
      let started = false;
      for (let r = 0; r < ring.length; r++) {
        const ref = ring[r], a = Math.abs(ref) - 1, fwd = ref > 0;
        const s = T.off[a], e = T.off[a + 1];
        for (let k = 0; k < e - s; k++) {
          const idx = fwd ? s + k : e - 1 - k;
          const x = T.xs[idx], y = T.ys[idx];
          if (x < box[0]) box[0] = x; if (x > box[2]) box[2] = x;
          if (y < box[1]) box[1] = y; if (y > box[3]) box[3] = y;
          if (!started) { path.moveTo(x, y); started = true; }
          else if (k || r === 0) path.lineTo(x, y);
          else path.lineTo(x, y);
        }
      }
      if (started) path.closePath();
    }
    return { path, box };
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

  /* Din, il başına veri olarak gelmiyor: BM alt bölgesi, koordinat ve yıla göre
     yaklaşık olarak atanıyor. Tarihsel bir yaklaşımdır, kesin bir harita değil —
     dönüşümler gerçekte sınır çizgisiyle değil, onlarca yılda ilerler. */
  /* Natural Earth birkaç oluşuma alt bölge yazmıyor — Batı Şeria, Gazze, Makedonya,
     Cebelitarık, Gine-Bissau, Esvatini, Makao, Kıbrıs'taki üsler… — ve bunlar aşağıdaki
     dallardan hiçbirine düşmediği için haritada pagan kalıyordu. Koordinattan bir
     bölge türetiyoruz. */
  function guessSub(lat, lon) {
    const b = (la0, la1, lo0, lo1) => lat >= la0 && lat <= la1 && lon >= lo0 && lon <= lo1;
    if (b(34.5, 35.8, 32, 34.7)) return 'Southern Europe';            // Kıbrıs
    if (b(12, 43, 25, 63)) return 'Western Asia';
    if (b(34, 72, -25, 45)) return lat > 55 ? 'Northern Europe' : (lon > 20 ? 'Eastern Europe' : 'Western Europe');
    if (b(15, 37, -18, 36)) return 'Northern Africa';
    if (b(-36, 15, -20, 52)) return 'Middle Africa';
    if (b(36, 56, 46, 76)) return 'Central Asia';
    if (b(-10, 40, 60, 92)) return 'Southern Asia';
    if (b(20, 55, 92, 150)) return 'Eastern Asia';
    if (b(-11, 20, 92, 155)) return 'South-Eastern Asia';
    if (lon < -30) return lat > 13 ? 'Northern America' : 'South America';
    if (lat < -10 && lon >= 110) return 'Australia and New Zealand';
    return 'Other';
  }

  function religionFor(sub, lat, lon, year) {
    const PAGAN = 0, ANIMIST = 1, SHAMAN = 2, NEAREAST = 3, JEWISH = 4, ZORO = 5,
          CHRIST = 6, ISLAM = 7, HINDU = 8, BUDDHA = 9, CONFUCIAN = 10, SHINTO = 11,
          TENGRI = 12, AFRICAN = 13, AMERIND = 14, SECULAR = 15;
    const box = (la0, la1, lo0, lo1) => lat >= la0 && lat <= la1 && lon >= lo0 && lon <= lo1;
    if (!sub || sub === 'Other') sub = guessSub(lat, lon);

    if (/Europe/.test(sub)) {
      // Rusya BM şemasında Avrupa sayılıyor, ama Sibirya Rus yayılmasına kadar şamanist
      if (lon > 60) return year > 1600 ? CHRIST : SHAMAN;
      if (year < 380) return PAGAN;                                   // Roma, Kelt, Cermen
      if (/Eastern|Northern/.test(sub) && year < 1000) return PAGAN;  // kuzey geç hristiyanlaştı
      if (year >= 1960 && /Northern|Western/.test(sub)) return SECULAR;
      return CHRIST;
    }
    if (sub === 'Western Asia' || sub === 'Northern Africa') {
      // Yahuda krallığı, sonra 1948'den itibaren İsrail
      if (box(29.5, 33.5, 34, 36.5) && ((year >= -900 && year < 640) || year >= 1948)) return JEWISH;
      if (year < 330) return box(36, 42, 26, 45) ? PAGAN : NEAREAST;  // Anadolu / Mısır-Mezopotamya
      if (year < 640) return box(12, 31, 34, 60) ? PAGAN : CHRIST;    // Arabistan çok tanrıcılığı / Bizans, Kıpti
      return ISLAM;
    }
    if (sub === 'Central Asia') {
      if (year < 550) return ZORO;                                    // Soğd
      if (year < 950) return TENGRI;                                  // Türk kağanlıkları
      return ISLAM;
    }
    if (sub === 'Southern Asia') {
      if (box(25, 40, 44, 64)) return year < 650 ? ZORO : ISLAM;      // İran
      if (box(5.5, 10, 79, 82)) return year < -250 ? ANIMIST : BUDDHA; // Sri Lanka
      if (box(-1, 8, 72, 74)) return year > 1153 ? ISLAM : BUDDHA;    // Maldivler
      if (box(27, 36, 88, 99)) return year > 700 ? BUDDHA : ANIMIST;  // Tibet, Bhutan
      if (year > 1947 && box(22, 33, 74.5, 89)) return HINDU;         // 1947 bölünmesinden sonra Hindistan
      if (year > 1000 && box(24, 40, 60, 78)) return ISLAM;           // Afganistan, İndus, Delhi
      if (year > 1200 && (lon < 76 || lat > 31)) return ISLAM;        // Delhi, Babür kuzeyi
      if (year < -1500) return ANIMIST;
      return HINDU;
    }
    if (sub === 'Eastern Asia') {
      if (box(30, 46, 129, 146)) return SHINTO;                       // Japonya
      if (box(33, 43, 124, 131)) return year > 1400 ? CONFUCIAN : (year > 372 ? BUDDHA : SHAMAN);
      if (box(27, 37, 78, 100)) return year > 700 ? BUDDHA : ANIMIST; // Tibet
      if (box(41, 53, 87, 122)) return year > 1580 ? BUDDHA : TENGRI; // Moğolistan
      if (year > 1949 && box(20, 45, 100, 125)) return SECULAR;
      return year < -500 ? ANIMIST : CONFUCIAN;                       // Çin
    }
    if (sub === 'South-Eastern Asia') {
      if (year > 1565 && box(5, 20, 117, 127)) return CHRIST;         // Filipinler
      if (year > 1400 && lat < 8 && lon > 95) return ISLAM;           // Malaya, Endonezya
      return year < 200 ? ANIMIST : BUDDHA;
    }
    if (/Africa/.test(sub)) {
      if (lat > 9 && lat < 19 && year > 1100) return ISLAM;           // Sahel
      if (box(4, 16, 35, 43) && year > 350) return CHRIST;            // Habeşistan
      if (year > 1900 && lat < 5) return CHRIST;                      // sömürge misyonları
      return AFRICAN;
    }
    if (/America|Caribbean/.test(sub)) {
      if (year > 1550 && lat < 33) return CHRIST;                      // İber sömürgeleri
      return year > 1700 ? CHRIST : AMERIND;
    }
    if (/Australia|Melanesia|Micronesia|Polynesia/.test(sub)) return year > 1850 ? CHRIST : ANIMIST;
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

    /* Çizim yolları. Kara illeri gerçek poligonlarından, deniz illeri ızgaradan.
       Izgara sınırı hâlâ oynanışı taşıyor (komşuluk, fırça, deniz), ama görünen sınır
       artık Natural Earth'ün kendi çizgisi — 41 km'lik hücre merdiveni değil. */
    const T = arcCache || (arcCache = decodeArcs(Wd));   // dönem değişince yeniden çözmeye gerek yok
    let done = 0;
    for (const p of provinces) {
      if (p.sea) {
        const loops = AOH.MapGen.traceLoops(p.cells, gw, gh, i => cellProv[i] === p.id);
        p.path = AOH.MapGen.loopsToPath(loops, cs, true).path;
      } else {
        const r = provincePath(T, p.id);
        p.path = r.path;
        // gerçek poligon ızgara hücrelerinin biraz dışına taşabiliyor
        p.bbox = [Math.min(p.bbox[0], r.box[0]), Math.min(p.bbox[1], r.box[1]),
                  Math.max(p.bbox[2], r.box[2]), Math.max(p.bbox[3], r.box[3])];
      }
      if ((++done & 255) === 0) prog(0.6 + 0.38 * done / provinces.length);
    }

    /* Poligonlardan gelen komşuluk: bir yayı paylaşan iki il gerçekten komşudur.
       Izgaradan gelen komşulukla birleştiriyoruz (deniz illeri yalnızca ızgarada var). */
    for (let a = 0; a < T.nArcs; a++) {
      const x = T.sideA[a], y = T.sideB[a];
      if (x >= 0 && y >= 0 && x !== y) link(x, y);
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

    const landPath = new Path2D();
    for (const p of provinces) if (!p.sea) landPath.addPath(p.path);
    /* İl sınırı çizgisi: her yay bir kez. Eskiden her sınır iki kez çiziliyordu
       (iki ilin de yolunda vardı), yarı saydam çizgi bu yüzden koyulaşıyordu. */
    const borderPath = new Path2D();
    for (let a = 0; a < T.nArcs; a++) {
      const s = T.off[a], e = T.off[a + 1];
      if (e - s < 2) continue;
      borderPath.moveTo(T.xs[s], T.ys[s]);
      for (let k = s + 1; k < e; k++) borderPath.lineTo(T.xs[k], T.ys[k]);
    }

    return {
      real: true, era: E, seed: (opt && opt.seed) || 0,
      gw, gh, cs, W: gw * cs, H: gh * cs, seaLevel: 0,
      cellProv, provinces, regions, landPath, borderPath, arcs: T,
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
