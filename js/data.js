/* Static game data: terrains, religions, ideologies, buildings, tech, scenarios, name gen */
AOH.D = (function () {

  const TERRAIN = {
    plains:   { name: 'Ova',       col: '#8fa95e', def: 1.00, inc: 1.00, mv: 1, pop: 1.00, ic: '🌾' },
    steppe:   { name: 'Bozkır',    col: '#b7ab6a', def: 0.92, inc: 0.85, mv: 1, pop: 0.75, ic: '🐎' },
    forest:   { name: 'Orman',     col: '#4f7a48', def: 1.22, inc: 0.92, mv: 2, pop: 0.85, ic: '🌲' },
    jungle:   { name: 'Balta Girmemiş Orman', col: '#2f6b3f', def: 1.32, inc: 0.72, mv: 2, pop: 0.65, ic: '🌴' },
    hills:    { name: 'Tepeler',   col: '#9a8455', def: 1.40, inc: 0.90, mv: 2, pop: 0.72, ic: '⛰️' },
    mountain: { name: 'Dağlar',    col: '#7d7168', def: 1.85, inc: 0.60, mv: 3, pop: 0.42, ic: '🏔️' },
    desert:   { name: 'Çöl',       col: '#d3bb7c', def: 0.88, inc: 0.52, mv: 2, pop: 0.30, ic: '🏜️' },
    tundra:   { name: 'Tundra',    col: '#a9b6bd', def: 1.10, inc: 0.48, mv: 2, pop: 0.28, ic: '❄️' },
    marsh:    { name: 'Bataklık',  col: '#5f7a63', def: 1.30, inc: 0.66, mv: 3, pop: 0.55, ic: '🪷' },
    coast:    { name: 'Kıyı Ovası',col: '#9db97a', def: 0.95, inc: 1.18, mv: 1, pop: 1.15, ic: '🏖️' }
  };
  const TERRAIN_KEYS = Object.keys(TERRAIN);

  /* Gerçek dinler, gerçek adlarıyla. Sıra kabaca tarihseldir ve son sıradaki
     laiklik prosedürel haritalarda dağıtılmaz (bkz. mapgen.js). */
  const RELIGION = [
    { id: 0,  name: 'Paganizm',                 col: '#8d6e63', ic: '🗿' },
    { id: 1,  name: 'Animizm',                  col: '#86b58f', ic: '🌿' },
    { id: 2,  name: 'Şamanizm',                 col: '#6d8f5e', ic: '🪶' },
    { id: 3,  name: 'Antik Yakın Doğu',         col: '#b08028', ic: '🌅' },
    { id: 4,  name: 'Yahudilik',                col: '#4a76c9', ic: '✡️' },
    { id: 5,  name: 'Zerdüştlük',               col: '#c0392b', ic: '🔥' },
    { id: 6,  name: 'Hristiyanlık',             col: '#e8e2d0', ic: '✝️' },
    { id: 7,  name: 'İslam',                    col: '#2f9e6b', ic: '☪️' },
    { id: 8,  name: 'Hinduizm',                 col: '#f0862a', ic: '🕉️' },
    { id: 9,  name: 'Budizm',                   col: '#f2d05a', ic: '☸️' },
    { id: 10, name: 'Konfüçyanizm',             col: '#a8506e', ic: '🏮' },
    { id: 11, name: 'Şintoizm',                 col: '#e0728f', ic: '⛩️' },
    { id: 12, name: 'Tengricilik',              col: '#5aa9e6', ic: '🌌' },
    { id: 13, name: 'Afrika Gelenekleri',       col: '#9a5fbf', ic: '🥁' },
    { id: 14, name: 'Yerli Amerikan İnançları', col: '#b0524a', ic: '🌞' },
    { id: 15, name: 'Laiklik',                  col: '#9aa7b8', ic: '⚛️' }
  ];

  const IDEOLOGY = [
    { name: 'Kabile Konfederasyonu', ic: '🪓', inc: 0.85, mil: 1.15, stab: 0.9,  era: 0 },
    { name: 'Şehir Devleti',         ic: '🏛️', inc: 1.20, mil: 0.85, stab: 1.0,  era: 0 },
    { name: 'Krallık',               ic: '👑', inc: 1.00, mil: 1.00, stab: 1.05, era: 1 },
    { name: 'İmparatorluk',          ic: '🦅', inc: 1.10, mil: 1.12, stab: 0.92, era: 1 },
    { name: 'Teokrasi',              ic: '⛪', inc: 0.95, mil: 1.02, stab: 1.15, era: 1 },
    { name: 'Cumhuriyet',            ic: '🏦', inc: 1.22, mil: 0.92, stab: 1.02, era: 2 },
    { name: 'Mutlak Monarşi',        ic: '💎', inc: 1.05, mil: 1.08, stab: 1.0,  era: 2 },
    { name: 'Demokrasi',             ic: '🗳️', inc: 1.30, mil: 0.85, stab: 1.12, era: 3 },
    { name: 'Komünizm',              ic: '☭',  inc: 0.95, mil: 1.30, stab: 0.95, era: 3 },
    { name: 'Faşizm',                ic: '⚡', inc: 1.02, mil: 1.42, stab: 0.82, era: 3 },
    { name: 'Federasyon',            ic: '🕊️', inc: 1.25, mil: 0.95, stab: 1.2,  era: 3 },
    { name: 'Teknokrasi',            ic: '🛰️', inc: 1.40, mil: 1.10, stab: 1.05, era: 4 }
  ];

  const RESOURCE = [
    { name: 'Tahıl',   ic: '🌾', inc: 1.10, mp: 1.20 },
    { name: 'Demir',   ic: '⛏️', inc: 1.12, mp: 1.05, mil: 1.10 },
    { name: 'Altın',   ic: '💰', inc: 1.55, mp: 0.95 },
    { name: 'At',      ic: '🐎', inc: 1.05, mp: 1.10, mil: 1.08 },
    { name: 'Baharat', ic: '🌶️', inc: 1.35, mp: 1.00 },
    { name: 'Kereste', ic: '🪵', inc: 1.10, mp: 1.02 },
    { name: 'Balık',   ic: '🐟', inc: 1.08, mp: 1.15 },
    { name: 'Mermer',  ic: '🏛️', inc: 1.22, mp: 0.98 },
    { name: 'Kömür',   ic: '🪨', inc: 1.25, mp: 1.02 },
    { name: 'Petrol',  ic: '🛢️', inc: 1.70, mp: 0.95, mil: 1.12 }
  ];

  const BUILDING = [
    { id: 'farm',    name: 'Çiftlik',      ic: '🌾', cost: 140,  inc: 0.18, mp: 0.20 },
    { id: 'market',  name: 'Pazar',        ic: '🏪', cost: 240,  inc: 0.35 },
    { id: 'road',    name: 'Yol Ağı',      ic: '🛣️', cost: 190,  inc: 0.12, mv: 1 },
    { id: 'barrack', name: 'Kışla',        ic: '🛡️', cost: 300,  mp: 0.45, rec: 0.15 },
    { id: 'fort',    name: 'Kale',         ic: '🏰', cost: 380,  def: 0.35 },
    { id: 'temple',  name: 'Mabet',        ic: '⛪', cost: 260,  stab: 0.6, conv: 0.35 },
    { id: 'harbor',  name: 'Liman',        ic: '⚓', cost: 320,  inc: 0.30, naval: 1 },
    { id: 'mine',    name: 'Maden',        ic: '⛏️', cost: 350,  inc: 0.42 },
    { id: 'univ',    name: 'Üniversite',   ic: '🎓', cost: 520,  research: 0.5, stab: 0.3 },
    { id: 'work',    name: 'İmalathane',   ic: '⚙️', cost: 460,  inc: 0.5, mil: 0.08 }
  ];

  const TECH = [
    { id: 'admin',    name: 'İdare',      ic: '📜', col: '#c9a227', desc: 'İl bakım maliyeti düşer, istikrar artar' },
    { id: 'economy',  name: 'Ekonomi',    ic: '💰', col: '#4fbf83', desc: 'Vergi geliri ve inşaat indirimi' },
    { id: 'military', name: 'Askeri',     ic: '⚔️', col: '#e05c5c', desc: 'Savaş gücü ve asker kalitesi' },
    { id: 'naval',    name: 'Denizcilik', ic: '⚓', col: '#5aa9e6', desc: 'Deniz geçişi ve liman geliri' }
  ];

  const PERSONALITY = [
    { id: 'aggressive', name: 'Saldırgan',  war: 1.55, exp: 1.3,  dip: 0.7,  eco: 0.9 },
    { id: 'expansive',  name: 'Yayılmacı',  war: 1.25, exp: 1.5,  dip: 0.95, eco: 1.0 },
    { id: 'balanced',   name: 'Dengeli',    war: 1.0,  exp: 1.0,  dip: 1.0,  eco: 1.0 },
    { id: 'defensive',  name: 'Savunmacı',  war: 0.65, exp: 0.7,  dip: 1.15, eco: 1.1 },
    { id: 'merchant',   name: 'Tüccar',     war: 0.55, exp: 0.75, dip: 1.35, eco: 1.45 },
    { id: 'isolation',  name: 'İzolasyoncu',war: 0.4,  exp: 0.45, dip: 0.6,  eco: 1.2 },
    { id: 'zealot',     name: 'Fanatik',    war: 1.4,  exp: 1.15, dip: 0.75, eco: 0.95 }
  ];

  const SCENARIOS = [
    { id: 'dawn',    name: 'Medeniyetin Şafağı', ic: '🔥', year: -3000, ypt: 25, countries: 46, tech: 0,
      unclaimed: 0.34, ideoEra: 0, desc: 'Kabileler dünyaya yayılıyor. Boş topraklar ve ilkel ordular.' },
    { id: 'empires', name: 'İmparatorluklar Çağı', ic: '🏛️', year: 300, ypt: 10, countries: 30, tech: 3,
      unclaimed: 0.16, ideoEra: 1, desc: 'Büyük imparatorluklar yükseliyor, sınırlar keskinleşiyor.' },
    { id: 'medieval',name: 'Orta Çağ',         ic: '🏰', year: 1100, ypt: 5, countries: 38, tech: 5,
      unclaimed: 0.10, ideoEra: 1, desc: 'Feodal krallıklar, din savaşları ve kaleler.' },
    { id: 'colony',  name: 'Sömürge Çağı',     ic: '⛵', year: 1500, ypt: 4, countries: 26, tech: 8,
      unclaimed: 0.14, ideoEra: 2, desc: 'Denizaşırı keşifler ve büyük ticaret imparatorlukları.' },
    { id: 'greatwar',name: 'Büyük Savaş',      ic: '💣', year: 1914, ypt: 1, countries: 16, tech: 13,
      unclaimed: 0.02, ideoEra: 3, desc: 'Az sayıda süper güç, ittifak blokları, topyekûn savaş.' },
    { id: 'modern',  name: 'Modern Dünya',     ic: '🌍', year: 2026, ypt: 1, countries: 42, tech: 17,
      unclaimed: 0.01, ideoEra: 3, desc: 'Bugünün dünyası: yoğun diplomasi, güçlü ekonomiler.' },
    { id: 'future',  name: 'Gelecek',          ic: '🛰️', year: 2200, ypt: 2, countries: 12, tech: 24,
      unclaimed: 0.03, ideoEra: 4, desc: 'Teknokratik bloklar gezegeni paylaşıyor.' },
    { id: 'chaos',   name: 'Kaos: Her İl Bağımsız', ic: '💥', year: 1000, ypt: 3, countries: -1, tech: 4,
      unclaimed: 0, ideoEra: 1, desc: 'Her il ayrı bir devlet. Tam anarşi.' },
    { id: 'duel',    name: 'Düello: İki Süper Güç', ic: '⚔️', year: 1950, ypt: 1, countries: 2, tech: 15,
      unclaimed: 0.05, ideoEra: 3, desc: 'Dünya ikiye bölünmüş. Soğuk savaş kızışıyor.' },
    { id: 'blank',   name: 'Boş Harita (Sandbox)', ic: '🧪', year: 1, ypt: 5, countries: 0, tech: 2,
      unclaimed: 1, ideoEra: 1, desc: 'Hiç ülke yok. Dünyayı sıfırdan sen kur.' }
  ];

  /* ── procedural name generation ── */
  const NM = {
    pre: ['Al', 'Ar', 'As', 'Bar', 'Bel', 'Bor', 'Cal', 'Car', 'Dan', 'Dor', 'El', 'Er', 'Fal', 'Gar', 'Gor',
      'Hal', 'Har', 'Il', 'Ir', 'Kar', 'Kal', 'Kor', 'Lem', 'Lor', 'Mar', 'Mor', 'Nar', 'Nor', 'Or', 'Par',
      'Qua', 'Ral', 'Ras', 'Sar', 'Ser', 'Tal', 'Tar', 'Thor', 'Ul', 'Val', 'Ver', 'Vor', 'Yar', 'Zan', 'Zor',
      'Ak', 'Ay', 'Baş', 'Cey', 'Dem', 'Er', 'Gök', 'Kay', 'Öz', 'Sel', 'Tun', 'Yıl'],
    mid: ['a', 'e', 'i', 'o', 'u', 'an', 'en', 'in', 'ar', 'er', 'or', 'am', 'im', 'as', 'is', 'ad', 'ed', 'al', 'ul'],
    suf: ['ia', 'ea', 'ya', 'and', 'land', 'mark', 'stan', 'gard', 'burg', 'dor', 'nia', 'ria', 'sia', 'tia',
      'via', 'ova', 'esh', 'ath', 'oth', 'ium', 'us', 'os', 'ar', 'or', 'ka', 'na', 'ta', 'sa'],
    titles: ['Krallığı', 'İmparatorluğu', 'Cumhuriyeti', 'Beyliği', 'Dukalığı', 'Konfederasyonu',
      'Hanlığı', 'Devleti', 'Birliği', 'Prensliği', 'Sultanlığı'],
    regionSuf: ['Ovası', 'Yaylası', 'Bölgesi', 'Kıyısı', 'Toprakları', 'Havzası', 'Diyarı', 'Vadisi', 'Marşı'],
    contPre: ['Aurel', 'Bran', 'Cyth', 'Dral', 'Eryn', 'Fend', 'Gala', 'Hesp', 'Ith', 'Jor', 'Kryn',
      'Lyra', 'Meri', 'Nyx', 'Ost', 'Pyr', 'Quen', 'Rhod', 'Syl', 'Tam', 'Ulth', 'Vald', 'Wyr', 'Xan', 'Zeph'],
    contSuf: ['ia', 'oria', 'aria', 'enia', 'ura', 'esia', 'anda', 'omia', 'alia', 'ythia']
  };

  function makeNamer(rng) {
    const used = new Set();
    function raw(minSyl) {
      let n = rng.pick(NM.pre);
      const syl = minSyl || (rng.chance(0.45) ? 2 : 1);
      for (let i = 0; i < syl; i++) if (rng.chance(0.62)) n += rng.pick(NM.mid);
      n += rng.pick(NM.suf);
      return n[0].toUpperCase() + n.slice(1).toLowerCase();
    }
    return {
      unique(minSyl) {
        for (let i = 0; i < 60; i++) { const n = raw(minSyl); if (!used.has(n)) { used.add(n); return n; } }
        let n = raw(minSyl) + ' ' + rng.int(2, 9); used.add(n); return n;
      },
      city() { return this.unique(); },
      region() { return raw() + ' ' + rng.pick(NM.regionSuf); },
      continent() { return rng.pick(NM.contPre) + rng.pick(NM.contSuf); },
      title() { return rng.pick(NM.titles); }
    };
  }

  /* colour palette: visually separable country colours */
  function palette(rng, n) {
    const out = [];
    const golden = 137.508;
    let h = rng.range(0, 360);
    for (let i = 0; i < n; i++) {
      h = (h + golden + rng.range(-14, 14)) % 360;
      const band = i % 3;
      const s = band === 0 ? rng.range(52, 72) : band === 1 ? rng.range(36, 54) : rng.range(62, 84);
      const l = band === 0 ? rng.range(44, 58) : band === 1 ? rng.range(58, 70) : rng.range(34, 46);
      out.push(AOH.util.hsl(h, s, l));
    }
    return rng.shuffle(out);
  }

  const MAPMODES = [
    { id: 'political',  name: 'Siyasi',       ic: '🏳️' },
    { id: 'terrain',    name: 'Arazi',        ic: '⛰️' },
    { id: 'religion',   name: 'Din',          ic: '🕊️' },
    { id: 'culture',    name: 'Bölge',        ic: '🎭' },
    { id: 'population', name: 'Nüfus',        ic: '👥' },
    { id: 'develop',    name: 'Gelişmişlik',  ic: '🏗️' },
    { id: 'army',       name: 'Ordular',      ic: '⚔️' },
    { id: 'diplomacy',  name: 'Diplomasi',    ic: '🤝' },
    { id: 'resource',   name: 'Kaynak',       ic: '💎' }
  ];

  return { TERRAIN, TERRAIN_KEYS, RELIGION, IDEOLOGY, RESOURCE, BUILDING, TECH,
           PERSONALITY, SCENARIOS, MAPMODES, makeNamer, palette };
})();
