/* Core game state, rules, economy, combat, diplomacy, formables */
AOH.Game = (function () {
  const U = AOH.util, D = AOH.D;

  const G = {
    map: null, provinces: [], countries: [], regions: [], realWorld: false, era: null,
    /* People per "economic person". The real map carries real head counts (a 1914
       province averages ~630K, a 2010 one ~2.4M) while every price, upkeep and
       manpower rate is tuned for procedural provinces of ~26K, so the economy reads
       population through this factor: 1 on procedural maps, set per era on the real one. */
    econScale: 1,
    playerId: -1, year: 0, turn: 1, ypt: 5, scenario: null,
    log: [], selected: -1, hovered: -1, mapMode: 'political',
    over: false, seed: 0, rng: null,
    cheats: {
      infGold: false, infTroops: false, godMode: false, instantWin: false,
      noUpkeep: false, freeBuild: false, freeTech: false, noWarDec: false,
      loveMe: false, alwaysAccept: false, unlimitedMoves: false, revealAll: false,
      freezeAI: false, maxFort: false, incomeMul: 1, combatMul: 1, aiPassive: false,
      noUnrest: false, fastGrowth: false, autoConvert: false
    },
    stats: { battles: 0, conquered: 0, warsDeclared: 0 },
    /* AI commander for the player's own armies: recruits with up to `budget` of the
       treasury and moves/attacks every turn. Diplomacy stays with the player. */
    autoCmd: { on: false, recruit: true, move: true, neutral: true, budget: 0.5, last: null }
  };

  /* ══════════ helpers ══════════ */
  const P = i => G.provinces[i];
  const C = i => G.countries[i];
  const player = () => G.countries[G.playerId];
  const alive = () => G.countries.filter(c => c.alive);

  function log(text, kind) {
    G.log.unshift({ t: text, k: kind || '', turn: G.turn, year: G.year });
    if (G.log.length > 400) G.log.length = 400;
  }

  function relKey(a, b) { return a < b ? a + ':' + b : b + ':' + a; }
  const REL = {};                      // relKey -> {op, war, ally, truce, nap, vassal}
  function rel(a, b) {
    const k = relKey(a, b);
    if (!REL[k]) REL[k] = { op: 0, war: false, ally: false, truce: 0, nap: 0, vassal: -1 };
    return REL[k];
  }
  function atWar(a, b) { return a !== b && rel(a, b).war; }
  function allied(a, b) { return a !== b && rel(a, b).ally; }
  function opinion(a, b) { return a === b ? 100 : U.clamp(rel(a, b).op, -200, 200); }

  /* ══════════ world setup ══════════ */
  function newGame(opt, onProgress) {
    const scen = D.SCENARIOS.find(s => s.id === opt.scenario) || D.SCENARIOS[2];
    const seed = opt.seed >>> 0 || (Math.random() * 4294967295) >>> 0;
    G.seed = seed;
    const map = AOH.MapGen.generate({
      seed, provinces: opt.provinces, gridW: opt.gridW, gridH: opt.gridH,
      cellSize: opt.cellSize, landFrac: opt.landFrac, continents: opt.continents
    }, onProgress);

    G.map = map; G.provinces = map.provinces; G.regions = map.regions;
    G.rng = AOH.RNG(seed ^ 0x9e3779b9);
    G.scenario = scen; G.year = scen.year; G.ypt = scen.ypt; G.turn = 1;
    G.countries = []; G.log = []; G.over = false; G.selected = -1; G.realWorld = false;
    G.econScale = 1;
    for (const k in REL) delete REL[k];
    G.stats = { battles: 0, conquered: 0, warsDeclared: 0 };

    const rng = G.rng;
    const land = G.provinces.filter(p => !p.sea);
    let want = opt.countries != null ? opt.countries : scen.countries;
    if (scen.id === 'chaos') want = land.length;
    want = Math.max(0, Math.min(want, land.length));

    if (want > 0) spawnCountries(rng, land, want, scen, opt);
    buildFormables(rng);
    computeAll();

    log('『' + scen.name + '』 senaryosu başladı — ' + U.year(G.year), 'k');
    return map;
  }

  function spawnCountries(rng, land, want, scen, opt) {
    const cols = D.palette(rng, want + 4);
    const namer = G.map.namer;
    const pool = rng.shuffle(land.slice());
    // spread capitals apart
    const caps = [];
    const minD = Math.sqrt((G.map.W * G.map.H) / Math.max(1, want)) * 0.42;
    for (const p of pool) {
      if (caps.length >= want) break;
      if (caps.every(q => (q.cx - p.cx) ** 2 + (q.cy - p.cy) ** 2 > minD * minD)) caps.push(p);
    }
    for (const p of pool) { if (caps.length >= want) break; if (caps.indexOf(p) < 0) caps.push(p); }

    const eraIdeo = D.IDEOLOGY.filter(i => Math.abs(i.era - scen.ideoEra) <= 1);
    for (let i = 0; i < caps.length; i++) {
      const cap = caps[i];
      const ideo = rng.pick(eraIdeo.length ? eraIdeo : D.IDEOLOGY);
      const c = {
        id: i, name: namer.unique(2), col: cols[i], alive: true, ai: true,
        capital: cap.id, gold: Math.round(rng.range(280, 1400) * (1 + scen.tech * 0.1)),
        ideology: D.IDEOLOGY.indexOf(ideo),
        religion: cap.religion,
        personality: rng.pick(D.PERSONALITY).id,
        tech: { admin: scen.tech, economy: scen.tech, military: scen.tech, naval: Math.max(0, scen.tech - 2) },
        research: { admin: 0, economy: 0, military: 0, naval: 0 },
        stability: 50, warExh: 0, provinces: [], score: 0,
        income: 0, upkeep: 0, manpower: 0, formed: [],
        flag: makeFlag(rng, cols[i])
      };
      c.title = namer.title();
      G.countries.push(c);
      setOwner(cap.id, i);
    }

    // grow countries over land by random BFS
    const unclaimed = Math.max(0, Math.min(0.95, opt.unclaimed != null ? opt.unclaimed : scen.unclaimed));
    const claimTarget = Math.round(land.length * (1 - unclaimed));
    const frontiers = G.countries.map(c => [c.capital]);
    let claimed = G.countries.length;
    let guard = land.length * 12;
    while (claimed < claimTarget && guard-- > 0) {
      let any = false;
      for (let i = 0; i < G.countries.length; i++) {
        if (claimed >= claimTarget) break;
        const f = frontiers[i];
        if (!f.length) continue;
        any = true;
        const pick = f.splice(Math.floor(rng.next() * f.length), 1)[0];
        for (const n of P(pick).neighbors) {
          const nb = P(n);
          if (nb.sea || nb.owner >= 0) continue;
          if (!rng.chance(0.82)) { f.push(pick); continue; }
          setOwner(n, i); claimed++; f.push(n);
          break;
        }
      }
      if (!any) break;
    }

    // starting troops / dev / forts
    for (const c of G.countries) {
      for (const pid of c.provinces) {
        const p = P(pid);
        p.troops = Math.round(rng.range(2, 10) * (1 + scen.tech * 0.35) * (p.dev / 2));
        if (pid === c.capital) { p.troops = Math.round(p.troops * 3 + 12); p.fort = Math.min(4, 1 + Math.floor(scen.tech / 5)); p.dev = Math.min(8, p.dev + 3); }
        else if (rng.chance(0.18)) p.fort = 1;
        p.religion = rng.chance(0.72) ? c.religion : p.religion;
      }
    }
    // preset alliances / rivalries (skipped for huge country counts — 500 states = 125k pairs)
    if (G.countries.length <= 120)
    for (let a = 0; a < G.countries.length; a++) for (let b = a + 1; b < G.countries.length; b++) {
      const r = rel(a, b);
      r.op = Math.round(rng.gauss(0, 26));
      if (scen.id === 'greatwar' && rng.chance(0.22)) { r.ally = true; r.op = 80; }
      else if (rng.chance(0.05)) { r.ally = true; r.op = 70; }
      if (rng.chance(0.04)) { r.op = -80; }
    }
    if (scen.id === 'duel' && G.countries.length >= 2) { rel(0, 1).op = -160; }
  }

  function makeFlag(rng, col) {
    const kinds = ['bars-h', 'bars-v', 'cross', 'triband-h', 'triband-v', 'diag', 'canton', 'circle'];
    const sec = rng.chance(0.5) ? U.shade(col, 0.55) : U.shade(col, -0.5);
    const acc = rng.chance(0.5) ? '#f2e6c8' : U.hsl(rng.range(0, 360), 60, 50);
    return { kind: rng.pick(kinds), a: col, b: sec, c: acc };
  }

  /* Flags live in one lossless-WebP sprite: a single decode instead of ~270 SVG
     rasterisations, and the CSS var keeps the image data out of every style attribute. */
  const _flagURL = {};
  function flagURL(code) {
    if (_flagURL[code] !== undefined) return _flagURL[code];
    const F = AOH.FLAGS;
    const i = F && F.idx ? F.idx[code] : undefined;
    if (i === undefined) return _flagURL[code] = null;
    const col = i % F.cols, row = (i / F.cols) | 0;
    const px = F.cols > 1 ? (col / (F.cols - 1)) * 100 : 0;
    const py = F.rows > 1 ? (row / (F.rows - 1)) * 100 : 0;
    return _flagURL[code] = px.toFixed(3) + '% ' + py.toFixed(3) + '%/' +
      (F.cols * 100) + '% ' + (F.rows * 100) + '% no-repeat var(--flagspr)';
  }
  /* Resolve a real flag for a state: period standards first, then the default. */
  function flagFor(name, year) {
    const F = AOH.FLAGS; if (!F || !name) return null;
    const e = F.era[name];
    if (e && year >= e[1] && year <= e[2] && F.idx[e[0]] !== undefined) return { code: e[0] };
    const c = F.byName[name];
    return c && F.idx[c] !== undefined ? { code: c } : null;
  }
  function flagByA3(a3) {
    const F = AOH.FLAGS; if (!F || !a3) return null;
    const c = F.a3[String(a3).toUpperCase()];
    return c && F.idx[c] !== undefined ? { code: c } : null;
  }

  function flagCSS(f) {
    if (!f) return '#4a5666';
    if (f.code) { const u = flagURL(f.code); if (u) return u; }
    const { a, b, c } = f;
    switch (f.kind) {
      case 'bars-h': return `linear-gradient(180deg,${a} 50%,${b} 50%)`;
      case 'bars-v': return `linear-gradient(90deg,${a} 50%,${b} 50%)`;
      case 'triband-h': return `linear-gradient(180deg,${a} 33%,${c} 33%,${c} 66%,${b} 66%)`;
      case 'triband-v': return `linear-gradient(90deg,${a} 33%,${c} 33%,${c} 66%,${b} 66%)`;
      case 'cross': return `linear-gradient(90deg,transparent 38%,${c} 38%,${c} 58%,transparent 58%),linear-gradient(180deg,transparent 36%,${c} 36%,${c} 62%,transparent 62%),${a}`;
      case 'diag': return `linear-gradient(135deg,${a} 50%,${b} 50%)`;
      case 'canton': return `linear-gradient(135deg,${b} 0 42%,transparent 42%),${a}`;
      case 'saltire': return `linear-gradient(45deg,transparent 43%,${c} 43%,${c} 57%,transparent 57%),`
        + `linear-gradient(-45deg,transparent 43%,${c} 43%,${c} 57%,transparent 57%),${a}`;
      case 'nordic': return `linear-gradient(90deg,transparent 26%,${c} 26%,${c} 44%,transparent 44%),`
        + `linear-gradient(180deg,transparent 40%,${c} 40%,${c} 60%,transparent 60%),${a}`;
      case 'quarters': return `conic-gradient(${a} 0 25%,${b} 0 50%,${a} 0 75%,${b} 0)`;
      case 'stripes': return `repeating-linear-gradient(180deg,${a} 0 14%,${b} 14% 28%)`;
      case 'border': return `linear-gradient(90deg,${c} 9%,transparent 9% 91%,${c} 91%),`
        + `linear-gradient(180deg,${c} 13%,transparent 13% 87%,${c} 87%),${a}`;
      case 'triangle': return `linear-gradient(135deg,${b} 0 34%,transparent 34%),${a}`;
      case 'sun': return `radial-gradient(circle at 50% 50%,${c} 20%,transparent 21%),`
        + `radial-gradient(circle at 50% 50%,transparent 31%,${c} 32%,${c} 38%,transparent 39%),${a}`;
      case 'halfmoon': return `radial-gradient(circle at 55% 50%,${a} 25%,transparent 26%),`
        + `radial-gradient(circle at 45% 50%,${c} 30%,transparent 31%),${a}`;
      default: return `radial-gradient(circle at 50% 50%,${c} 26%,${a} 27%)`;
    }
  }

  /* ══════════ ownership ══════════ */
  function setOwner(pid, cid) {
    const p = P(pid);
    if (p.waste && cid >= 0) return;          // wasteland cannot be owned
    if (p.owner === cid) return;
    const prevOwner = p.owner;
    if (p.owner >= 0) {
      const old = C(p.owner);
      const i = old.provinces.indexOf(pid);
      if (i >= 0) old.provinces.splice(i, 1);
      if (old.capital === pid) old.capital = old.provinces.length ? old.provinces[0] : -1;
    }
    p.owner = cid;
    if (cid >= 0) {
      const c = C(cid);
      if (c.provinces.indexOf(pid) < 0) c.provinces.push(pid);
      if (c.capital < 0) c.capital = pid;
      c.alive = true;
    }
    AOH.Render && AOH.Render.markDirty(pid, [prevOwner, cid]);
  }

  function killCountry(cid, byWhom) {
    const c = C(cid); if (!c || !c.alive) return;
    c.alive = false; c.provinces = []; c.capital = -1;
    for (const k in REL) { const [a, b] = k.split(':').map(Number); if (a === cid || b === cid) REL[k].war = false; }
    log('☠ ' + c.name + ' tarih sahnesinden silindi' + (byWhom != null ? ' — ' + C(byWhom).name : ''), 'e');
    if (cid === G.playerId) { G.over = true; }
  }

  /* ══════════ derived numbers ══════════ */
  function terrainOf(p) { return D.TERRAIN[p.terrain] || D.TERRAIN.plains; }

  function provIncome(p) {
    if (p.owner < 0 || p.sea || p.waste) return 0;
    const c = C(p.owner), t = terrainOf(p);
    // development carries more of the income than it used to, so paying to develop a
    // province is worth something; the base is trimmed to keep world income about level
    let v = (p.pop * G.econScale / 10000) * 1.45 * t.inc * (1 + p.dev * 0.18);
    for (const b of p.buildings) { const B = D.BUILDING.find(x => x.id === b); if (B && B.inc) v *= 1 + B.inc; }
    if (p.resource >= 0) v *= D.RESOURCE[p.resource].inc;
    v *= 1 + c.tech.economy * 0.055;
    v *= D.IDEOLOGY[c.ideology].inc;
    if (p.coastal) v *= 1 + c.tech.naval * 0.012;
    v *= U.clamp(1 - p.unrest * 0.06, 0.25, 1);
    if (p.religion !== c.religion) v *= 0.88;
    return v;
  }
  function provManpower(p) {
    if (p.owner < 0 || p.sea || p.waste) return 0;
    let v = (p.pop * G.econScale / 10000) * 8;
    for (const b of p.buildings) { const B = D.BUILDING.find(x => x.id === b); if (B && B.mp) v *= 1 + B.mp; }
    if (p.resource >= 0 && D.RESOURCE[p.resource].mp) v *= D.RESOURCE[p.resource].mp;
    return v;
  }
  function provDefense(p) {
    const t = terrainOf(p);
    let d = t.def * (1 + p.fort * 0.28);
    for (const b of p.buildings) { const B = D.BUILDING.find(x => x.id === b); if (B && B.def) d *= 1 + B.def; }
    if (p.owner >= 0) d *= 1 + C(p.owner).tech.military * 0.035;
    if (G.cheats.maxFort && p.owner === G.playerId) d *= 2.5;
    return d;
  }
  /* Paying to develop a province: the only way, besides waiting on the random tick,
     to raise a province's development — it lifts both its income and its population
     growth. Cost climbs with the level so late upgrades stay a real decision. */
  function developCost(p) { return Math.round(55 * (1 + p.dev * 0.6)); }
  function canDevelop(p) {
    if (!p || p.sea || p.waste || p.owner < 0 || p.dev >= 10) return false;
    const c = C(p.owner);
    return !!c && (c.gold >= developCost(p) || (p.owner === G.playerId && G.cheats.infGold));
  }
  function develop(pid) {
    const p = P(pid);
    if (!canDevelop(p)) return false;
    const c = C(p.owner);
    if (!(p.owner === G.playerId && G.cheats.infGold)) c.gold -= developCost(p);
    p.dev++;
    computeCountry(c);
    AOH.Render && AOH.Render.markDirtyStats();
    return true;
  }

  function recruitCost(p) {
    const c = C(p.owner);
    let base = 9 - c.tech.economy * 0.12;
    for (const b of p.buildings) { const B = D.BUILDING.find(x => x.id === b); if (B && B.rec) base *= 1 - B.rec; }
    return Math.max(2, base);
  }
  function maxRecruit(p) {
    return Math.max(0, Math.floor(provManpower(p) * 1.6) - p.troops);
  }

  function computeCountry(c) {
    c.income = 0; c.upkeep = 0; c.manpower = 0; c.armySize = 0; c.pop = 0;
    for (const pid of c.provinces) {
      const p = P(pid);
      c.income += provIncome(p);
      c.manpower += provManpower(p);
      c.armySize += p.troops;
      c.pop += p.pop;
    }
    const upRate = 0.16 / (1 + c.tech.admin * 0.05);
    c.upkeep = c.armySize * upRate + c.provinces.length * 0.5 / (1 + c.tech.admin * 0.08);
    if (c.id === G.playerId) {
      if (G.cheats.noUpkeep) c.upkeep = 0;
      c.income *= G.cheats.incomeMul;
    }
    c.net = c.income - c.upkeep;
    c.techAvg = (c.tech.admin + c.tech.economy + c.tech.military + c.tech.naval) / 4;
    c.score = Math.round(c.provinces.length * 10 + c.pop * G.econScale / 20000 + c.armySize * 1.2 + c.techAvg * 22 + c.gold / 120);
    return c;
  }
  function computeAll() { for (const c of G.countries) if (c.alive) computeCountry(c); }

  /* ══════════ actions ══════════ */
  function canMove(from, to, cid) {
    const a = P(from), b = P(to);
    if (a.owner !== cid) return 'Bu il size ait değil';
    if (a.neighbors.indexOf(to) < 0) return 'İller komşu değil';
    if (b.waste) return 'Burası geçilmez çorak arazi';
    const free = freeTroops(a);
    if (free <= 0) return 'Bu ilde hareket edebilecek asker yok';
    if (b.sea && C(cid).tech.naval < 1) return 'Denize açılmak için Denizcilik 1 gerekir';
    if (b.owner >= 0 && b.owner !== cid && !atWar(cid, b.owner)) return 'Önce savaş ilan etmelisiniz';
    return null;
  }

  function freeTroops(p) {
    if (p.owner === G.playerId && G.cheats.unlimitedMoves) return p.troops;
    return p.troops - p.moved;
  }

  function moveTroops(from, to, amount) {
    const a = P(from), b = P(to);
    const cid = a.owner;
    amount = Math.min(amount, freeTroops(a));
    if (amount <= 0) return { ok: false };
    const hostile = b.owner >= 0 && b.owner !== cid && atWar(cid, b.owner);
    const emptyEnemy = b.owner >= 0 && b.owner !== cid && b.troops <= 0;
    const neutral = b.owner < 0;

    if (b.owner === cid) {                       // reinforce
      a.troops -= amount; b.troops += amount; b.moved += amount;
      return { ok: true, type: 'move' };
    }
    if ((neutral || emptyEnemy) && (neutral || atWar(cid, b.owner))) {
      a.troops -= amount;
      const prev = b.owner;
      setOwner(to, cid); b.troops += amount; b.moved += amount; b.unrest = Math.min(9, b.unrest + 2);
      G.stats.conquered++;
      if (prev >= 0 && C(prev).provinces.length === 0) killCountry(prev, cid);
      return { ok: true, type: 'occupy', prev };
    }
    if (hostile || (b.owner >= 0 && b.owner !== cid)) return battle(from, to, amount);
    return { ok: false };
  }

  function battle(from, to, amount) {
    const a = P(from), b = P(to);
    const atkC = C(a.owner), defC = b.owner >= 0 ? C(b.owner) : null;
    const rng = G.rng;
    G.stats.battles++;

    const cheatAtk = a.owner === G.playerId;
    let atk = amount * (1 + atkC.tech.military * 0.075) * D.IDEOLOGY[atkC.ideology].mil
      * (1 + (atkC.stability - 50) * 0.0018) * rng.range(0.86, 1.16);
    let def = b.troops * provDefense(b) * (defC ? D.IDEOLOGY[defC.ideology].mil : 0.8)
      * (defC ? 1 + (defC.stability - 50) * 0.0018 : 1) * rng.range(0.86, 1.16);
    if (cheatAtk) atk *= G.cheats.combatMul;
    if (b.owner === G.playerId) def *= G.cheats.combatMul;
    if (cheatAtk && G.cheats.godMode) atk *= 1e6;
    if (b.owner === G.playerId && G.cheats.godMode) def *= 1e6;

    const res = { ok: true, type: 'battle', atkStart: amount, defStart: b.troops, from, to };
    if (atk > def) {
      let lost = Math.round(amount * U.clamp(def / atk, 0, 0.95) * 0.85);
      if (cheatAtk && G.cheats.godMode) lost = 0;
      const surv = Math.max(1, amount - lost);
      a.troops -= amount;
      const prev = b.owner;
      b.troops = surv;
      setOwner(to, a.owner);
      b.moved += surv;
      b.fort = Math.max(0, b.fort - 1);
      b.unrest = Math.min(9, b.unrest + 3);
      res.win = true; res.atkLost = lost; res.defLost = res.defStart; res.prev = prev;
      G.stats.conquered++;
      if (defC) { defC.warExh = Math.min(100, defC.warExh + 3); }
      atkC.warExh = Math.min(100, atkC.warExh + 1);
      if (prev >= 0 && C(prev).provinces.length === 0) killCountry(prev, a.owner);
    } else {
      const defLost = Math.round(b.troops * U.clamp(atk / def, 0, 0.95) * 0.8);
      a.troops -= amount;
      b.troops = Math.max(0, b.troops - defLost);
      res.win = false; res.atkLost = amount; res.defLost = defLost;
      atkC.warExh = Math.min(100, atkC.warExh + 2);
    }
    // only the two sides changed; recomputing every country in the world per battle
    // cost more than the battle itself on a map with a hundred states at war
    computeCountry(atkC);
    if (defC && defC.alive) computeCountry(defC);
    AOH.Render && AOH.Render.markDirtyStats();
    return res;
  }

  function recruit(pid, amount) {
    const p = P(pid), c = C(p.owner);
    amount = Math.max(0, Math.floor(amount));
    if (!amount) return false;
    const cost = amount * recruitCost(p);
    if (!G.cheats.infGold || p.owner !== G.playerId) { if (c.gold < cost) return false; c.gold -= cost; }
    p.troops += amount;
    p.pop = Math.max(200, Math.round(p.pop - amount * 22 / G.econScale));
    computeCountry(c);
    return true;
  }

  function build(pid, bid) {
    const p = P(pid), c = C(p.owner), B = D.BUILDING.find(x => x.id === bid);
    if (!B || p.buildings.indexOf(bid) >= 0) return false;
    const free = p.owner === G.playerId && G.cheats.freeBuild;
    const cost = Math.round(B.cost * (1 - Math.min(0.5, c.tech.economy * 0.02)));
    if (!free) { if (c.gold < cost) return false; c.gold -= cost; }
    p.buildings.push(bid);
    if (bid === 'fort') p.fort = Math.min(6, p.fort + 1);
    computeCountry(c);
    AOH.Render && AOH.Render.markDirtyStats();
    return true;
  }

  function techCost(c, k) {
    const lv = c.tech[k];
    return Math.round(120 * Math.pow(1.28, lv) * (1 - Math.min(0.4, c.tech.admin * 0.015)));
  }
  function investTech(cid, k, gold) {
    const c = C(cid);
    if (cid === G.playerId && G.cheats.freeTech) { c.tech[k]++; return true; }
    gold = Math.min(gold, c.gold);
    if (gold <= 0) return false;
    c.gold -= gold; c.research[k] += gold;
    let up = false;
    while (c.research[k] >= techCost(c, k)) { c.research[k] -= techCost(c, k); c.tech[k]++; up = true; }
    computeCountry(c);
    return up;
  }

  /* ══════════ diplomacy ══════════ */
  function declareWar(a, b, silent) {
    if (a === b || !C(a).alive || !C(b).alive) return false;
    const r = rel(a, b);
    if (r.war) return false;
    if (a === G.playerId && G.cheats.noWarDec) { /* player can always declare */ }
    r.war = true; r.ally = false; r.nap = 0; r.op = Math.min(r.op, -70);
    G.stats.warsDeclared++;
    C(a).stability = Math.max(0, C(a).stability - 4);
    if (!silent) log('⚔ ' + C(a).name + ' → ' + C(b).name + ' savaş ilan etti', 'e');
    AOH.Render && AOH.Render.markDirtyDiplo();
    // allies join
    for (const c of alive()) {
      if (c.id === a || c.id === b) continue;
      if (allied(c.id, b) && !atWar(c.id, a)) { rel(c.id, a).war = true; if (!silent) log('🤝 ' + c.name + ', ' + C(b).name + ' yanında savaşa girdi'); }
    }
    return true;
  }
  function makePeace(a, b, silent) {
    const r = rel(a, b);
    if (!r.war) return false;
    r.war = false; r.truce = 6; r.op = Math.max(r.op, -30);
    C(a).warExh = Math.max(0, C(a).warExh - 25);
    C(b).warExh = Math.max(0, C(b).warExh - 25);
    if (!silent) log('🕊 ' + C(a).name + ' ile ' + C(b).name + ' barış imzaladı');
    AOH.Render && AOH.Render.markDirtyDiplo();
    return true;
  }
  function setAlly(a, b, on) {
    const r = rel(a, b);
    if (on && r.war) return false;
    r.ally = on; if (on) r.op = Math.max(r.op, 60);
    if (!on) r.op -= 20;
    return true;
  }
  function gift(a, b, amount) {
    const A = C(a), B = C(b);
    if (A.gold < amount) return false;
    A.gold -= amount; B.gold += amount;
    rel(a, b).op = U.clamp(rel(a, b).op + amount / 22, -200, 200);
    return true;
  }
  function vassalize(a, b) {              // b becomes vassal of a
    const r = rel(a, b);
    r.vassal = b; r.war = false; r.ally = true; r.op = 70;
    C(b).overlord = a;
    log('👑 ' + C(b).name + ', ' + C(a).name + ' devletine tabi oldu');
    return true;
  }
  function annexAll(a, b) {
    for (const pid of C(b).provinces.slice()) setOwner(pid, a);
    killCountry(b, a);
  }

  /* AI evaluation of a player's diplomatic offer */
  function evalOffer(from, to, kind, bribe) {
    if (to === G.playerId) return true;
    if (G.cheats.alwaysAccept && from === G.playerId) return true;
    const A = C(from), B = C(to), r = rel(from, to);
    const per = D.PERSONALITY.find(p => p.id === B.personality) || D.PERSONALITY[2];
    const power = (A.score + 1) / (B.score + 1);
    let want = r.op * 0.55 + (bribe || 0) / 18;
    if (kind === 'peace') want += B.warExh * 0.9 + (power > 1.4 ? 45 : 0) - (power < 0.7 ? 40 : 0) + 12;
    if (kind === 'alliance') want += per.dip * 22 - (power > 2.4 ? 25 : 0) + (r.op > 40 ? 25 : 0) - 22;
    if (kind === 'nap') want += per.dip * 18 - 6;
    if (kind === 'vassal') want += (power > 3 ? 40 : -70) - B.provinces.length * 2 + B.warExh * 0.5 - 30;
    return want > 0;
  }

  /* Split provinces off their owner into a fresh state. */
  function releaseNation(pids, opt) {
    pids = pids.filter(id => P(id) && !P(id).sea && !P(id).waste);
    if (!pids.length) return null;
    const rng = G.rng || AOH.RNG(1);
    const col = (opt && opt.col) || U.hsl(rng.range(0, 360), rng.range(45, 78), rng.range(40, 60));
    const c = {
      id: G.countries.length, name: (opt && opt.name) || (G.map.namer ? G.map.namer.unique(2) : 'Yeni Devlet'),
      col, alive: true, ai: true, capital: -1,
      gold: (opt && opt.gold) != null ? opt.gold : 400,
      ideology: (opt && opt.ideology) != null ? opt.ideology : 2,
      religion: (opt && opt.religion) != null ? opt.religion : P(pids[0]).religion,
      personality: (opt && opt.personality) || 'balanced',
      tech: Object.assign({ admin: 3, economy: 3, military: 3, naval: 2 }, opt && opt.tech),
      research: { admin: 0, economy: 0, military: 0, naval: 0 },
      stability: 50, warExh: 0, provinces: [], score: 0, formed: [],
      flag: (opt && opt.flag) || makeFlag(rng, col), title: ''
    };
    G.countries.push(c);
    const from = new Set();
    for (const id of pids) { if (P(id).owner >= 0) from.add(P(id).owner); setOwner(id, c.id); }
    c.capital = c.provinces.reduce((a, b) => P(a).area >= P(b).area ? a : b, c.provinces[0]);
    for (const o of from) { const r = rel(o, c.id); r.op = -60; }
    for (const o of G.countries) if (o.alive && !o.provinces.length) { o.alive = false; o.capital = -1; }
    computeAll();
    AOH.Render && AOH.Render.markDirty();
    log('🏳 ' + c.name + ' bağımsızlığını ilan etti (' + c.provinces.length + ' il)', 'k');
    return c;
  }

  /* ══════════ formable civilisations ══════════ */
  function buildFormables(rng) {
    G.formables = [];
    const titles = ['İmparatorluğu', 'Birliği', 'Krallığı', 'Hanlığı', 'Konfederasyonu', 'Hegemonyası'];
    for (const r of G.regions) {
      if (r.provinces.length < 5) continue;
      G.formables.push({
        id: 'reg' + r.id, name: r.name.split(' ')[0] + ' ' + rng.pick(titles),
        need: Math.ceil(r.provinces.length * 0.8), region: r.id,
        provinces: r.provinces.slice(), col: r.col,
        desc: r.name + ' bölgesinin %80\'ine sahip ol',
        bonus: { admin: 1, economy: 1 }
      });
    }
    const all = G.provinces.filter(p => !p.sea).map(p => p.id);
    G.formables.push({
      id: 'world', name: 'Dünya İmparatorluğu', need: Math.ceil(all.length * 0.85),
      provinces: all, col: '#e0b657', desc: 'Dünyanın %85\'ine sahip ol',
      bonus: { admin: 3, economy: 3, military: 3, naval: 3 }
    });
    const conts = {};
    for (const p of G.provinces) if (!p.sea) (conts[p.continent] = conts[p.continent] || []).push(p.id);
    for (const k in conts) {
      if (conts[k].length < 12) continue;
      G.formables.push({
        id: 'cont' + k, name: (G.map.contNames[k] || 'Kıta') + ' Hegemonyası',
        need: Math.ceil(conts[k].length * 0.9), provinces: conts[k],
        col: '#5aa9e6', desc: (G.map.contNames[k] || 'Kıta') + ' kıtasının %90\'ına sahip ol',
        bonus: { admin: 2, military: 2 }
      });
    }
  }
  function formableProgress(c, f) {
    let have = 0;
    for (const pid of f.provinces) if (P(pid).owner === c.id) have++;
    return have;
  }
  function canForm(c, f) {
    if (c.formed.indexOf(f.id) >= 0) return false;
    // a formable has to be a meaningful share of you, not a small province set you happen to hold
    if (f.minShare && f.provinces.length < c.provinces.length * f.minShare) return false;
    return formableProgress(c, f) >= f.need;
  }
  function form(cid, fid) {
    const c = C(cid), f = G.formables.find(x => x.id === fid);
    if (!f || !canForm(c, f)) return false;
    c.formed.push(fid);
    c.name = f.name;
    c.col = f.col;
    c.flag = makeFlag(G.rng, f.col);
    for (const k in f.bonus) c.tech[k] += f.bonus[k];
    c.stability = Math.min(100, c.stability + 15);
    log('👑 ' + c.name + ' kuruldu!', 'k');
    computeCountry(c);
    AOH.Render && AOH.Render.markDirty();
    return true;
  }

  /* ══════════ turn cycle ══════════ */
  function endTurn(onDone) {
    if (G.over) return;
    // the player's AI commander moves first, as the player would have
    const me = player();
    if (G.autoCmd.on && me && me.alive) {
      G.autoCmd.last = AOH.AI.command(me, G.autoCmd,
        (a, b, hostile) => AOH.Render && AOH.Render.pushArrow(a, b, hostile ? '#e05c5c' : '#7fc7ff'));
      const L = G.autoCmd.last;
      if (L && (L.battles || L.recruited || L.won))
        log('🤖 YZ komutan: +' + L.recruited + ' asker, ' + L.battles + ' saldırı (' + L.won + ' zafer, ' +
          L.lost + ' yenilgi)' + (L.gained ? ', ' + (L.gained > 0 ? '+' : '') + L.gained + ' il' : ''), 'k');
    }
    // AI phase
    if (!G.cheats.freezeAI) AOH.AI.runAll();
    // economy phase
    for (const c of alive()) {
      computeCountry(c);
      c.gold += c.net;
      if (c.id === G.playerId && G.cheats.infGold) c.gold = Math.max(c.gold, 1e9);
      if (c.gold < 0) {                                   // bankruptcy: troops desert
        const need = Math.min(1, -c.gold / Math.max(1, c.upkeep * 2));
        for (const pid of c.provinces) P(pid).troops = Math.floor(P(pid).troops * (1 - need * 0.25));
        c.stability = Math.max(0, c.stability - 6);
        c.gold = 0;
      }
      // stability drift
      let target = 50 + D.IDEOLOGY[c.ideology].stab * 8 - c.warExh * 0.35;
      let sameRel = 0;
      for (const pid of c.provinces) if (P(pid).religion === c.religion) sameRel++;
      target += (c.provinces.length ? (sameRel / c.provinces.length - 0.5) * 18 : 0);
      for (const pid of c.provinces) if (P(pid).buildings.indexOf('temple') >= 0) target += 0.4;
      c.stability += U.clamp(target - c.stability, -6, 6) * 0.4;
      c.stability = U.clamp(c.stability, 0, 100);
      c.warExh = Math.max(0, c.warExh - 1.2);
      // auto research for AI
      if (c.ai && c.gold > 260) {
        const per = D.PERSONALITY.find(p => p.id === c.personality) || D.PERSONALITY[2];
        const k = G.rng.weighted(['admin', 'economy', 'military', 'naval'],
          x => x === 'military' ? per.war : x === 'economy' ? per.eco : x === 'naval' ? 0.5 : 0.9);
        investTech(c.id, k, c.gold * 0.28);
      }
    }
    // province tick
    for (const p of G.provinces) {
      p.moved = 0;
      if (p.owner < 0 || p.sea) continue;
      const c = C(p.owner);
      let growth = 0.006 * (1 + c.tech.admin * 0.02) * (1 - p.unrest * 0.07) * (p.dev / 4 + 0.6);
      if (p.owner === G.playerId && G.cheats.fastGrowth) growth *= 6;
      p.pop = Math.round(p.pop * (1 + U.clamp(growth, -0.02, 0.05)));
      if (p.unrest > 0 && !(p.owner === G.playerId && G.cheats.noUnrest)) {
        const hatched = p.unrest >= 3;
        p.unrest = Math.max(0, p.unrest - 0.5);
        if (hatched !== (p.unrest >= 3)) AOH.Render && AOH.Render.markDirty(p.id);
      }
      if (p.religion !== c.religion) {
        if (p.owner === G.playerId && G.cheats.autoConvert) p.religion = c.religion;
        else {
          const ch = 0.02 + (p.buildings.indexOf('temple') >= 0 ? 0.09 : 0) + c.stability * 0.0006;
          if (G.rng.chance(ch)) p.religion = c.religion;
        }
      }
      if (p.dev < 10 && G.rng.chance(0.008 + c.tech.economy * 0.0012)) p.dev++;
      if (p.owner === G.playerId && G.cheats.infTroops) p.troops = Math.max(p.troops, 999);
      if (p.owner === G.playerId && G.cheats.maxFort) p.fort = 6;
    }
    // truces
    for (const k in REL) { const r = REL[k]; if (r.truce > 0) r.truce--; if (r.nap > 0) r.nap--; }
    if (G.cheats.loveMe && G.playerId >= 0) for (const c of alive()) if (c.id !== G.playerId) rel(G.playerId, c.id).op = 200;
    G.turn++; G.year += G.ypt;
    computeAll();
    checkVictory();
    AOH.Render && AOH.Render.markDirtyStats();
    if (onDone) onDone();
  }

  function checkVictory() {
    if (G.playerId < 0) return;                 // observer / editor mode
    const land = G.provinces.filter(p => !p.sea);
    const p = player();
    if (!p || !p.alive) { G.over = 'lose'; return; }
    const share = p.provinces.filter(i => !P(i).sea).length / land.length;
    if (share >= 0.85 || G.cheats.instantWin) G.over = 'win';
  }

  function worldShare(c) {
    const land = G.provinces.filter(p => !p.sea).length || 1;
    return c.provinces.filter(i => !P(i).sea).length / land;
  }

  /* ══════════ save / load ══════════ */
  function serialize() {
    return JSON.stringify({
      v: 3, seed: G.seed, year: G.year, turn: G.turn, ypt: G.ypt,
      scenario: G.scenario.id, playerId: G.playerId, cheats: G.cheats,
      autoCmd: Object.assign({}, G.autoCmd, { last: null }),
      mapOpt: G.mapOpt, real: !!G.realWorld, era: G.realWorld ? G.scenario.id.split(':')[1] : null,
      countries: G.countries.map(c => ({
        id: c.id, name: c.name, col: c.col, alive: c.alive, ai: c.ai, gold: Math.round(c.gold),
        ideology: c.ideology, religion: c.religion, personality: c.personality,
        tech: c.tech, research: c.research, stability: c.stability, warExh: c.warExh,
        capital: c.capital, formed: c.formed, flag: c.flag, title: c.title
      })),
      rel: REL,
      // on the real map names/terrain/resources are rebuilt from the shipped dataset
      prov: G.realWorld
        ? G.provinces.map(p => [p.owner, p.troops, p.fort, p.dev, p.pop, p.religion,
            p.unrest, p.buildings.length ? p.buildings.join('|') : 0, p.waste ? 1 : 0])
        : G.provinces.map(p => [p.owner, p.troops, p.fort, p.dev, p.pop, p.religion,
            p.unrest, p.buildings.join('|'), p.terrain, p.resource, p.name, p.waste ? 1 : 0])
    });
  }
  function deserialize(json, onProgress) {
    const s = JSON.parse(json);
    G.mapOpt = s.mapOpt || {};
    if (s.real) AOH.RealGame.start({ era: s.era, seed: s.seed }, onProgress);
    else newGame(Object.assign({}, G.mapOpt, { seed: s.seed, scenario: s.scenario, countries: 0 }), onProgress);
    G.countries = s.countries.map(c => Object.assign({ provinces: [], score: 0, income: 0, upkeep: 0, manpower: 0 }, c));
    for (const k in REL) delete REL[k];
    Object.assign(REL, s.rel);
    s.prov.forEach((d, i) => {
      const p = G.provinces[i]; if (!p) return;
      p.owner = -1;
      p.troops = d[1]; p.fort = d[2]; p.dev = d[3]; p.pop = d[4]; p.religion = d[5];
      p.unrest = d[6]; p.buildings = d[7] ? String(d[7]).split('|') : [];
      if (!s.real) { p.terrain = d[8]; p.resource = d[9]; p.name = d[10]; p.waste = !!d[11]; }
      else p.waste = !!d[8];
      if (d[0] >= 0) setOwner(i, d[0]);
    });
    G.countries.forEach(c => { if (c.capital >= 0 && G.provinces[c.capital] && G.provinces[c.capital].owner === c.id) {} });
    G.year = s.year; G.turn = s.turn; G.ypt = s.ypt; G.playerId = s.playerId;
    Object.assign(G.cheats, s.cheats || {});
    Object.assign(G.autoCmd, { on: false, last: null }, s.autoCmd || {}, { last: null });
    if (s.real) AOH.RealGame.buildHistoricalFormables(); else buildFormables(G.rng);
    computeAll();
    AOH.Render && AOH.Render.markDirty();
  }

  return {
    G, P, C, player, alive, log, rel, relKey, atWar, allied, opinion, REL,
    newGame, setOwner, killCountry, computeAll, computeCountry,
    provIncome, provManpower, provDefense, recruitCost, maxRecruit, terrainOf,
    developCost, canDevelop, develop,
    canMove, moveTroops, battle, recruit, build, techCost, investTech, freeTroops,
    declareWar, makePeace, setAlly, gift, vassalize, annexAll, evalOffer,
    buildFormables, formableProgress, canForm, form, releaseNation,
    endTurn, checkVictory, worldShare, makeFlag, flagCSS, flagFor, flagByA3, flagURL,
    serialize, deserialize
  };
})();
