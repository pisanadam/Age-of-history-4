/* AI: economy, recruitment, war declaration, offensives, diplomacy */
AOH.AI = (function () {
  const U = AOH.util, D = AOH.D;
  const Gm = () => AOH.Game;

  function per(c) { return D.PERSONALITY.find(p => p.id === c.personality) || D.PERSONALITY[2]; }

  /* One pass over the relation table per turn instead of one per country:
     with hundreds of states an all-pairs scan inside runOne is quadratic. */
  function buildIndex(g) {
    const rels = new Map(), wars = new Map();
    const push = (m, k, v) => { const l = m.get(k); if (l) l.push(v); else m.set(k, [v]); };
    for (const k in g.REL) {
      const r = g.REL[k];
      const i = k.indexOf(':');
      const a = +k.slice(0, i), b = +k.slice(i + 1);
      push(rels, a, { id: b, r }); push(rels, b, { id: a, r });
      if (r.war) { push(wars, a, b); push(wars, b, a); }
    }
    return { rels, wars };
  }

  function runAll() {
    const g = Gm(), G = g.G;
    if (G.cheats.aiPassive) return;
    const live = g.alive();
    const idx = buildIndex(g);
    for (const c of live) {
      if (!c.alive || !c.ai) continue;
      try { runOne(c, live, idx); } catch (e) { /* keep the turn alive */ }
    }
  }

  function runOne(c, live, idx) {
    const g = Gm(), G = g.G, P = g.P, C = g.C, rng = G.rng;
    const pr = per(c);
    if (!live) live = g.alive();
    if (!idx) idx = buildIndex(g);
    const myRels = idx.rels.get(c.id) || [];
    const myWars = (idx.wars.get(c.id) || []).filter(id => C(id) && C(id).alive);
    g.computeCountry(c);

    /* ── 1. frontier analysis ── */
    const frontier = [];        // own provinces touching a foreign/neutral land province
    const threats = new Map();  // enemy country -> their troops on our border
    for (const pid of c.provinces) {
      const p = P(pid);
      let border = false;
      for (const n of p.neighbors) {
        const nb = P(n);
        if (nb.sea || nb.waste) continue;
        if (nb.owner !== c.id) {
          border = true;
          if (nb.owner >= 0) threats.set(nb.owner, (threats.get(nb.owner) || 0) + nb.troops);
        }
      }
      if (border) frontier.push(pid);
    }

    /* ── 2. spending: recruit on the frontier, then build, then bank ── */
    let budget = c.gold * (0.45 + pr.war * 0.26);
    if (c.warExh > 40) budget *= 0.7;
    const atWarNow = myWars.length > 0;
    if (atWarNow) budget = c.gold * 0.8;

    const recruitTargets = (frontier.length ? frontier : c.provinces).slice()
      .sort((a, b) => P(b).dev - P(a).dev).slice(0, 22);
    for (const pid of recruitTargets) {
      if (budget < 40) break;
      const p = P(pid);
      const cap = g.maxRecruit(p);
      if (cap <= 0) continue;
      const cost = g.recruitCost(p);
      const n = Math.min(cap, Math.floor(budget / cost / Math.max(1, recruitTargets.length / 3)));
      if (n > 0 && g.recruit(pid, n)) budget -= n * cost;
    }

    // buildings — economic personalities build more
    if (c.gold > 500 && rng.chance(0.42 * pr.eco)) {
      const pool = c.provinces.slice().sort((a, b) => P(b).pop - P(a).pop).slice(0, 8);
      const pid = rng.pick(pool);
      if (pid != null) {
        const p = P(pid);
        const opts = D.BUILDING.filter(b => p.buildings.indexOf(b.id) < 0 &&
          (b.id !== 'harbor' || p.coastal) && c.gold > b.cost * 2.2);
        if (opts.length) g.build(pid, rng.weighted(opts, b => (b.inc || 0) * 3 + (b.mp || 0) * 2 + (b.def || 0) + 0.4).id);
      }
    }

    /* ── 3. peace / war decisions ── */
    for (const oid of myWars) {
      const o = C(oid);
      {
        const mine = c.armySize + c.provinces.length * 3;
        const theirs = o.armySize + o.provinces.length * 3;
        const losing = mine < theirs * 0.62;
        if ((losing && rng.chance(0.35)) || c.warExh > 62 || rng.chance(0.04)) {
          if (o.id === G.playerId) {
            if (rng.chance(0.5)) AOH.UI && AOH.UI.aiPeaceOffer(c.id);
          } else if (g.evalOffer(c.id, o.id, 'peace', 0)) g.makePeace(c.id, o.id);
        }
      }
    }

    if (!atWarNow && c.stability > 28 && c.warExh < 45) {
      const cands = [];
      for (const [oid, force] of threats) {
        const o = C(oid);
        if (!o || !o.alive) continue;
        const r = g.rel(c.id, oid);
        if (r.ally || r.truce > 0 || r.nap > 0) continue;
        if (oid === G.playerId && G.cheats.noWarDec) continue;
        const ratio = (c.armySize + 6) / (o.armySize + 6);
        let score = (ratio - 1) * 60 + (-r.op) * 0.35 + (c.religion !== o.religion ? 12 : 0)
          + (o.provinces.length < c.provinces.length ? 15 : -10);
        score *= pr.war;
        if (o.stability < 30) score += 18;
        cands.push({ oid, score });
      }
      cands.sort((a, b) => b.score - a.score);
      if (cands.length && cands[0].score > 26 && rng.chance(0.72 * pr.war)) {
        g.declareWar(c.id, cands[0].oid);
      }
    }

    /* ── 4. offensive & defensive movement ── */
    const enemies = new Set(myWars);

    const moves = [];
    for (const pid of c.provinces) {
      const p = P(pid);
      const free = p.troops - p.moved;
      if (free <= 1) continue;
      for (const n of p.neighbors) {
        const nb = P(n);
        if (nb.sea || nb.waste) continue;
        if (nb.owner === c.id) continue;
        const neutral = nb.owner < 0;
        if (!neutral && !enemies.has(nb.owner)) continue;
        const defPow = nb.troops * g.provDefense(nb);
        const gain = neutral ? 26 + nb.dev * 3 : 34 + nb.dev * 3 + (nb.id === (C(nb.owner) || {}).capital ? 45 : 0);
        const need = defPow * 1.12 + 1;
        if (free >= need) moves.push({ from: pid, to: n, amount: Math.min(free, Math.ceil(need * 1.15)), score: gain * pr.exp - need * 0.4 });
      }
    }
    moves.sort((a, b) => b.score - a.score);
    let acted = 0;
    for (const m of moves) {
      if (acted >= 60) break;
      const p = P(m.from);
      const free = p.troops - p.moved;
      if (free < m.amount) continue;
      const tgt = P(m.to);
      if (tgt.owner === c.id) continue;
      g.moveTroops(m.from, m.to, m.amount);
      acted++;
    }

    // shuffle reserves from the interior to the frontier
    if (frontier.length) {
      for (const pid of c.provinces) {
        const p = P(pid);
        const free = p.troops - p.moved;
        if (free < 4) continue;
        let isFront = frontier.indexOf(pid) >= 0;
        if (isFront) continue;
        const dest = p.neighbors.filter(n => P(n).owner === c.id && frontier.indexOf(n) >= 0);
        const step = dest.length ? rng.pick(dest)
          : rng.pick(p.neighbors.filter(n => P(n).owner === c.id));
        if (step != null && rng.chance(0.9)) g.moveTroops(pid, step, Math.floor(free * 0.85));
      }
    }

    /* ── 5. diplomacy: only over states we already have a relation with, plus our
           immediate neighbours — keeps the relation table sparse on huge maps. */
    const seen = new Set();
    const consider = [];
    for (const e of myRels) { if (!seen.has(e.id) && C(e.id) && C(e.id).alive) { seen.add(e.id); consider.push(e.id); } }
    for (const [oid] of threats) if (!seen.has(oid) && C(oid) && C(oid).alive) { seen.add(oid); consider.push(oid); }
    for (const oid of consider) {
      if (oid === c.id) continue;
      const r = g.rel(c.id, oid);
      if (!r.war) r.op = U.clamp(r.op + (r.op < 0 ? 1.2 : r.op > 0 ? -0.4 : 0.6), -200, 200);
      if (!r.war && !r.ally && r.op > 55 && rng.chance(0.05 * pr.dip)) {
        if (oid === G.playerId) { AOH.UI && AOH.UI.aiAllianceOffer(c.id); }
        else if (g.evalOffer(c.id, oid, 'alliance', 0)) { g.setAlly(c.id, oid, true); }
      }
    }

    /* ── 6. formables ── */
    if (G.formables) {
      for (const f of G.formables) if (g.canForm(c, f)) { g.form(c.id, f.id); break; }
    }
  }

  return { runAll, runOne };
})();
