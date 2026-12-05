/* Sets up a game on the real Earth map from one historical era's borders */
AOH.RealGame = (function () {
  const U = AOH.util, D = AOH.D;
  const g = () => AOH.Game;

  /* colours for states players will recognise; everything else is hashed */
  const COL = {
    'Roman Empire': '#8e2b2b', 'Eastern Roman Empire': '#a8395b', 'Byzantine Empire': '#a8395b',
    'Western Roman Empire': '#9b3030', 'Ottoman Empire': '#1f7a4d', 'Holy Roman Empire': '#d4c05a',
    'Mongol Empire': '#7a2f2f', 'Empire of Alexander': '#3f7fbf', 'Achaemenid Empire': '#c8892f',
    'Parthian Empire': '#a06a2c', 'Sassanid Empire': '#b8742c', 'Seleucid Empire': '#5aa9a0',
    'Ptolemaic Kingdom': '#c9b45a', 'Carthaginian Empire': '#6b4fa8', 'Kushan Empire': '#b06a9e',
    'Maurya Empire': '#d08a3a', 'Mughal Empire': '#2e8b6f', 'Gupta Empire': '#c47a3a',
    'Khmer Empire': '#7fa83c', 'Manchu Empire': '#d9c057', 'Qing Dynasty': '#d9c057',
    'Han': '#e0b34a', 'Tang': '#e0b34a', 'Ming Dynasty': '#d4a83f', 'Yuan Dynasty': '#8c3b3b',
    'Russia': '#3d7a3d', 'Russian Empire': '#3d7a3d', 'USSR': '#c0342c', 'Soviet Union': '#c0342c',
    'France': '#3a5fb0', 'Spain': '#c9a227', 'Portugal': '#2f7a5a',
    'United Kingdom': '#b03a3a', 'United Kingdom of Great Britain and Ireland': '#b03a3a',
    'England': '#c04545', 'England and Ireland': '#c04545', 'Great Britain': '#b03a3a',
    'Scotland': '#4a6fa8', 'Austria': '#d8d2c4', 'Austrian Empire': '#d8d2c4',
    'Austro-Hungarian Empire': '#c9b8a0', 'German Empire': '#5a5a5a', 'Germany': '#6a6a6a',
    'Prussia': '#3f3f4a', 'Italy': '#4f9a6a', 'Poland': '#c05a7a', 'Poland-Lithuania': '#b8546f',
    'Sweden': '#3f6fa8', 'Denmark-Norway': '#a83f4f', 'Netherlands': '#d97a2b',
    'Empire of Japan': '#c94a5a', 'Japan': '#c94a5a', 'China': '#d9b23f',
    'United States of America': '#4a70a8', 'Brazil': '#4a9a5a', 'Mexico': '#3f8a6a',
    'Inca Empire': '#c9762b', 'Aztec Empire': '#7a9a3a', 'Persia': '#b8742c',
    'Timurid Empire': '#2f8a7a', 'Safavid Empire': '#c04a7a', 'Mamluke Sultanate': '#c9a83f',
    'Golden Horde': '#a8892f', 'Ilkhanate': '#8a5a2f', 'Chagatai Khanate': '#9a7a3f',
    'Umayyad Caliphate': '#2f7a5a', 'Abbasid Caliphate': '#2a2a2a', 'Fatimid Caliphate': '#3f9a7a',
    'Papal States': '#e8e2d0', 'Venice': '#c9a04a', 'India': '#d98a3a', 'Yugoslavia': '#6a7fa8'
  };
  /* historical seats of power: the nearest owned province becomes the capital */
  const CAPS = {
    'Roman Empire': [12.5, 41.9], 'Eastern Roman Empire': [29.0, 41.0], 'Byzantine Empire': [29.0, 41.0],
    'Ottoman Empire': [29.0, 41.0], 'Russia': [37.6, 55.8], 'Russian Empire': [30.3, 59.9],
    'USSR': [37.6, 55.8], 'France': [2.35, 48.9], 'Spain': [-3.7, 40.4], 'Portugal': [-9.1, 38.7],
    'United Kingdom': [-0.13, 51.5], 'United Kingdom of Great Britain and Ireland': [-0.13, 51.5],
    'England': [-0.13, 51.5], 'England and Ireland': [-0.13, 51.5], 'Great Britain': [-0.13, 51.5],
    'German Empire': [13.4, 52.5], 'Germany': [13.4, 52.5], 'Prussia': [13.4, 52.5],
    'Austrian Empire': [16.4, 48.2], 'Austro-Hungarian Empire': [16.4, 48.2], 'Austria': [16.4, 48.2],
    'Italy': [12.5, 41.9], 'Poland': [21.0, 52.2], 'Poland-Lithuania': [21.0, 52.2],
    'Sweden': [18.1, 59.3], 'Netherlands': [4.9, 52.4], 'Empire of Japan': [139.7, 35.7],
    'Japan': [139.7, 35.7], 'China': [116.4, 39.9], 'Han': [108.9, 34.3], 'Tang': [108.9, 34.3],
    'Ming Dynasty': [116.4, 39.9], 'Qing Dynasty': [116.4, 39.9], 'Manchu Empire': [116.4, 39.9],
    'Mongol Empire': [106.9, 47.9], 'Yuan Dynasty': [116.4, 39.9], 'Golden Horde': [48.0, 46.3],
    'United States of America': [-77.0, 38.9], 'Brazil': [-43.2, -22.9], 'Mexico': [-99.1, 19.4],
    'Inca Empire': [-71.97, -13.5], 'Aztec Empire': [-99.1, 19.4], 'Egypt': [31.2, 30.0],
    'Persia': [51.4, 35.7], 'Achaemenid Empire': [53.0, 30.2], 'Sassanid Empire': [44.4, 33.1],
    'Parthian Empire': [44.4, 33.1], 'Empire of Alexander': [33.8, 31.2],
    'Carthaginian Empire': [10.3, 36.9], 'Mughal Empire': [77.2, 28.6], 'India': [77.2, 28.6],
    'Maurya Empire': [85.1, 25.6], 'Timurid Empire': [66.97, 39.65], 'Safavid Empire': [51.7, 32.65],
    'Mamluke Sultanate': [31.2, 30.0], 'Umayyad Caliphate': [36.3, 33.5],
    'Abbasid Caliphate': [44.4, 33.3], 'Fatimid Caliphate': [31.2, 30.0],
    'Holy Roman Empire': [8.7, 50.1], 'Papal States': [12.45, 41.9], 'Venice': [12.3, 45.4],
    'Yugoslavia': [20.5, 44.8], 'Kushan Empire': [72.9, 33.7], 'Khmer Empire': [103.9, 13.4]
  };

  function hash(str) {
    let h = 2166136261;
    for (let k = 0; k < str.length; k++) { h ^= str.charCodeAt(k); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }

  function colorFor(name, i) {
    if (COL[name]) return COL[name];
    const h = hash(name);
    const band = h % 3;
    return U.hsl(h % 360, band === 0 ? 62 : band === 1 ? 44 : 74,
                 band === 0 ? 50 : band === 1 ? 64 : 38);
  }

  // 'İ'.toLowerCase() yields 'i' + U+0307, which no plain /imparatorluk/ regex matches
  const fold = s => s.toLowerCase().replace(/\u0307/g, '');

  /* a few well-known states get their real government rather than a hashed pick */
  const IDEO_FIX = [
    [/^ussr$|^soviet union$|sscb/i, -1, 9999, 'Komünizm'],
    [/^china$/i, 1949, 9999, 'Komünizm'], [/^yugoslavia$/i, 1945, 1992, 'Komünizm'],
    [/^germany$/i, 1933, 1945, 'Faşizm'], [/^italy$/i, 1922, 1943, 'Faşizm'],
    [/^spain$/i, 1939, 1975, 'Faşizm'],
    [/^united states of america$|^usa$/i, 1789, 9999, 'Demokrasi'],
    [/great britain and ireland|^united kingdom$|^uk$/i, 1900, 9999, 'Demokrasi'],
    [/^france$/i, 1870, 9999, 'Demokrasi'], [/^switzerland$/i, 1291, 9999, 'Federasyon'],
    [/^empire of japan$/i, -1, 1945, 'İmparatorluk'], [/^japan$/i, 1946, 9999, 'Demokrasi'],
    [/^roman empire$|^eastern roman empire$|^western roman empire$|^byzantine empire$/i, -1, 9999, 'İmparatorluk'],
    [/^ottoman empire$/i, -1, 9999, 'İmparatorluk'],
    [/^papal states$/i, -1, 9999, 'Teokrasi'], [/^venice$|^genoa$/i, -1, 1797, 'Cumhuriyet'],
    [/city-states|city states/i, -1, 9999, 'Şehir Devleti']
  ];

  function ideologyFor(name, year, raw) {
    for (const [re, a, b, want] of IDEO_FIX) {
      if (year >= a && year <= b && (re.test(raw || '') || re.test(name))) {
        const i = D.IDEOLOGY.findIndex(x => x.name === want);
        if (i >= 0) return i;
      }
    }
    const n = fold(name);
    const by = t => D.IDEOLOGY.findIndex(i => i.name === t);
    if (/avcı|toplayıcı|hunter|gatherer|nomad|göçebe|çiftçi|farmer|pastoral|kültür|culture|bantu|khoisan/.test(n))
      return by('Kabile Konfederasyonu');
    if (/halifeliği|caliphate|papal|papalık|teokrasi/.test(n)) return by('Teokrasi');
    if (/sscb|ussr|soviet|sovyet|komünist/.test(n)) return by('Komünizm');
    if (/imparatorluğu|empire|hanedanı|dynasty/.test(n)) return by('İmparatorluk');
    if (/cumhuriyeti|republic/.test(n)) return year > 1900 ? by('Demokrasi') : by('Cumhuriyet');
    if (/hanlığı|khanate|kağanlığı/.test(n)) return by('Kabile Konfederasyonu');
    if (/şehir devletleri|city-states|city states/.test(n)) return by('Şehir Devleti');
    if (/sultanlığı|sultanate|krallığı|kingdom/.test(n)) return by('Krallık');
    const P = names => names.map(t => D.IDEOLOGY.findIndex(i => i.name === t)).filter(i => i >= 0);
    let pool;
    if (year < -800) pool = P(['Kabile Konfederasyonu']);
    else if (year < -200) pool = P(['Kabile Konfederasyonu', 'Şehir Devleti', 'Krallık']);
    else if (year < 500) pool = P(['Krallık', 'İmparatorluk', 'Şehir Devleti', 'Cumhuriyet']);
    else if (year < 1500) pool = P(['Krallık', 'İmparatorluk', 'Teokrasi', 'Kabile Konfederasyonu']);
    else if (year < 1789) pool = P(['Mutlak Monarşi', 'Krallık', 'İmparatorluk', 'Cumhuriyet']);
    else if (year < 1900) pool = P(['İmparatorluk', 'Krallık', 'Mutlak Monarşi', 'Cumhuriyet']);
    else if (year < 1946) pool = P(['Demokrasi', 'İmparatorluk', 'Komünizm', 'Faşizm', 'Cumhuriyet']);
    else if (year < 1991) pool = P(['Demokrasi', 'Cumhuriyet', 'Komünizm', 'Federasyon']);
    else pool = P(['Demokrasi', 'Cumhuriyet', 'Federasyon', 'Teknokrasi']);
    if (!pool.length) return 2;
    return pool[hash(name + year) % pool.length];
  }

  function personalityFor(name, size) {
    const n = fold(name);
    if (/imparatorluğu|empire|hanedanı/.test(n)) return 'expansive';
    if (/halifeliği|caliphate/.test(n)) return 'zealot';
    if (/avcı|toplayıcı|hunter|nomad|kültür|culture/.test(n)) return 'isolation';
    if (/venedik|venice|cenova|genoa|hansa|tüccar/.test(n)) return 'merchant';
    return size > 90 ? 'aggressive' : size > 30 ? 'balanced' : 'defensive';
  }

  /* ── main entry ── */
  function start(opt, onProgress) {
    const G = g().G;
    const WM = AOH.WorldMap;
    const E = WM.era(opt.era);
    const map = WM.build(opt.era, opt, onProgress);

    G.map = map; G.provinces = map.provinces; G.regions = map.regions;
    G.rng = AOH.RNG((opt.seed || 20260908) ^ 0x5bf03635);
    G.year = E.year; G.ypt = E.ypt || 5; G.turn = 1;
    G.countries = []; G.log = []; G.over = false; G.selected = -1; G.hovered = -1;
    G.scenario = { id: 'real:' + E.id, name: E.label, year: E.year, ypt: G.ypt, tech: E.tech };
    G.realWorld = true;
    const REL = g().REL;
    for (const k in REL) delete REL[k];
    G.stats = { battles: 0, conquered: 0, warsDeclared: 0 };

    const owners = WM.ownersOf(opt.era);
    const groups = new Map();
    for (let pid = 0; pid < owners.length; pid++) {
      const o = owners[pid];
      if (o < 0) continue;
      const l = groups.get(o); if (l) l.push(pid); else groups.set(o, [pid]);
    }

    /* normalise the economy to procedural-sized provinces (see G.econScale); taken from
       the era's starting populations so a reloaded save lands on the same factor */
    let popSum = 0, popN = 0;
    for (const p of G.provinces) if (!p.sea && p.pop > 0) { popSum += p.pop; popN++; }
    G.econScale = popN ? U.clamp(26000 / (popSum / popN), 0.005, 4) : 1;

    const rng = G.rng;
    let idx = 0;
    for (const [oid, pids] of [...groups.entries()].sort((a, b) => b[1].length - a[1].length)) {
      const raw = E.names[oid];
      const name = WM.trName(raw);
      const col = colorFor(raw, idx);
      const c = {
        id: G.countries.length, name, rawName: raw, col, alive: true, ai: true,
        capital: -1, gold: Math.round(220 + pids.length * rng.range(9, 26)),
        ideology: ideologyFor(name, E.year, raw), religion: 0,
        personality: personalityFor(name, pids.length),
        tech: { admin: E.tech, economy: E.tech, military: E.tech, naval: Math.max(0, E.tech - 3) },
        research: { admin: 0, economy: 0, military: 0, naval: 0 },
        stability: 50, warExh: 0, provinces: [], score: 0,
        income: 0, upkeep: 0, manpower: 0, formed: [],
        flag: g().flagFor(raw, E.year) || g().makeFlag(rng, col), title: ''
      };
      G.countries.push(c);
      for (const pid of pids) g().setOwner(pid, c.id);

      // state religion = the faith of most of its land
      const tally = {};
      for (const pid of pids) { const r = g().P(pid).religion; tally[r] = (tally[r] || 0) + 1; }
      c.religion = +Object.keys(tally).sort((a, b) => tally[b] - tally[a])[0] || 0;

      // capital: the historical seat when we know it, otherwise the biggest province
      const seat = CAPS[raw];
      if (seat) {
        let best = pids[0], bd = 1e18;
        for (const pid of pids) {
          const p = g().P(pid);
          const dx = (p.lon - seat[0]) * Math.cos(seat[1] * Math.PI / 180), dy = p.lat - seat[1];
          const d = dx * dx + dy * dy;
          if (d < bd) { bd = d; best = pid; }
        }
        c.capital = best;
      } else {
        c.capital = pids.reduce((a, b) => g().P(a).area >= g().P(b).area ? a : b, pids[0]);
      }
      idx++;
    }

    /* garrisons scale with population, development and the era's military tech */
    for (const c of G.countries) {
      for (const pid of c.provinces) {
        const p = g().P(pid);
        const base = Math.sqrt(p.pop / 1000) * (0.7 + E.tech * 0.06);
        p.troops = Math.max(1, Math.round(base * rng.range(0.6, 1.4)));
        if (pid === c.capital) {
          p.troops = Math.round(p.troops * 2.6 + 8);
          p.fort = Math.min(5, 1 + Math.floor(E.tech / 6));
          p.dev = Math.min(10, p.dev + 2);
        } else if (rng.chance(0.14)) p.fort = 1;
      }
    }

    /* neighbours start wary of each other; distant states are indifferent */
    const live = G.countries;
    if (live.length <= 220) {
      for (const c of live) {
        const seen = new Set();
        for (const pid of c.provinces) for (const n of g().P(pid).neighbors) {
          const o = g().P(n).owner;
          if (o >= 0 && o !== c.id && !seen.has(o)) {
            seen.add(o);
            const r = g().rel(c.id, o);
            if (!r.__init) { r.__init = 1; r.op = Math.round(rng.gauss(-8, 30)); }
          }
        }
      }
    }

    buildHistoricalFormables();
    // Anything a state already covers on day one is treated as achieved, otherwise
    // the Achaemenids would "found" the Safavid Empire on turn 1.
    for (const c of G.countries) {
      for (const f of G.formables)
        if (g().formableProgress(c, f) >= f.need * 0.6) c.formed.push(f.id);
    }
    g().computeAll();
    g().log('🌍 ' + E.label + ' — ' + U.year(E.year) + ' · gerçek dünya haritası', 'k');
    return map;
  }

  /* Every large historical state becomes a restoration goal on the real map. */
  function buildHistoricalFormables() {
    const G = g().G, WM = AOH.WorldMap;
    const best = new Map();                       // translated name -> {provinces, era}
    for (const E of WM.eras()) {
      const owners = WM.ownersOf(E.id);
      const counts = new Map();
      for (let pid = 0; pid < owners.length; pid++) {
        const o = owners[pid]; if (o < 0) continue;
        const l = counts.get(o); if (l) l.push(pid); else counts.set(o, [pid]);
      }
      for (const [oid, pids] of counts) {
        if (pids.length < 60) continue;
        const raw = E.names[oid], name = WM.trName(raw);
        if (/avcı|toplayıcı|hunter|gatherer|farmer|çiftçi|pastoral|nomad|culture|kültür|peoples|bantu|khoisan/i.test(name)) continue;
        const cur = best.get(name);
        if (!cur || pids.length > cur.provinces.length) best.set(name, { provinces: pids, era: E, raw });
      }
    }
    const list = [...best.entries()].sort((a, b) => b[1].provinces.length - a[1].provinces.length).slice(0, 42);
    G.formables = list.map(([name, d]) => ({
      id: 'hist:' + d.era.id + ':' + name,
      name: name,
      provinces: d.provinces,
      need: Math.ceil(d.provinces.length * 0.85),
      col: colorFor(d.raw, 0),
      desc: U.year(d.era.year) + ' sınırlarının %85\'ini ele geçir (' + d.provinces.length + ' il)',
      minShare: 0.5,
      bonus: { admin: 2, economy: 1, military: 2 }
    }));
    // plus the classic world-conquest goal
    const land = G.provinces.filter(p => !p.sea).map(p => p.id);
    G.formables.unshift({
      id: 'world', name: 'Dünya İmparatorluğu', provinces: land,
      need: Math.ceil(land.length * 0.85), col: '#e0b657',
      desc: 'Dünyanın %85\'ine sahip ol',
      bonus: { admin: 3, economy: 3, military: 3, naval: 3 }
    });
  }

  return { start, colorFor, buildHistoricalFormables, COL, CAPS };
})();
