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

  /* `cmd` set means this is the player's own army run by the AI commander: it only
     recruits (within the budget the player allowed) and moves troops. It never declares
     war, makes peace, develops, builds or forms anything — those stay the player's. */
  function runOne(c, live, idx, cmd) {
    const g = Gm(), G = g.G, P = g.P, C = g.C, rng = G.rng;
    const pr = cmd ? { war: 1, exp: 1, eco: 1, dip: 1 } : per(c);
    const st = cmd ? cmd.stats : null;
    const move = (a, b, n) => {
      const before = P(b).owner;
      const res = g.moveTroops(a, b, n);
      if (cmd && res && res.ok) {
        if (res.type === 'battle') { st.battles++; if (res.win) st.won++; else st.lost++; }
        else if (res.type === 'occupy') { st.battles++; st.won++; }
        else st.moves++;
        if (cmd.onMove && res.type !== 'move') cmd.onMove(a, b, before >= 0 && before !== c.id);
      }
      return res;
    };
    if (!live) live = g.alive();
    if (!idx) idx = buildIndex(g);
    const myRels = idx.rels.get(c.id) || [];
    const myWars = (idx.wars.get(c.id) || []).filter(id => C(id) && C(id).alive);
    const enemies = new Set(myWars);
    const atWarNow = myWars.length > 0;
    g.computeCountry(c);

    /* ── 1. read the map ──
       Which of our provinces touch someone else, and how much enemy force is actually
       leaning on each one. `pressure` is what tells recruitment, garrisons and reserve
       marching where the war is, instead of treating every border the same. */
    const frontier = [];             // ours, touching foreign or neutral land
    const pressure = new Map();      // ours -> enemy troops standing next to it
    const threats = new Map();       // country -> their troops on our border
    for (const pid of c.provinces) {
      const p = P(pid);
      if (p.sea) continue;
      let border = false, heat = 0;
      for (const n of p.neighbors) {
        const nb = P(n);
        if (nb.waste || nb.sea || nb.owner === c.id) continue;
        border = true;
        if (nb.owner >= 0) {
          threats.set(nb.owner, (threats.get(nb.owner) || 0) + nb.troops);
          if (enemies.has(nb.owner)) heat += nb.troops;
        }
      }
      if (border) frontier.push(pid);
      if (heat > 0) pressure.set(pid, heat);
    }

    /* ── 2. how far is each province from the fighting ──
       A breadth-first walk over our own land only, starting at the provinces under
       pressure (or at the border when there is no war). Reserves then walk downhill
       instead of drifting at random, which is how armies used to end up stranded in
       the interior while a front collapsed. */
    const dist = new Map();
    const queue = [];
    for (const pid of pressure.keys()) { dist.set(pid, 0); queue.push(pid); }
    // quiet borders are a fallback destination, a few steps worse than a hot one, so
    // troops with no route to the war still guard something instead of standing still
    for (const pid of frontier) if (!dist.has(pid)) { dist.set(pid, pressure.size ? 3 : 0); queue.push(pid); }
    for (let qi = 0; qi < queue.length; qi++) {
      const pid = queue[qi], d = dist.get(pid);
      for (const n of P(pid).neighbors) {
        const nb = P(n);
        if (nb.owner !== c.id || nb.waste || dist.has(n)) continue;
        dist.set(n, d + 1); queue.push(n);
      }
    }

    /* ── 3. spending ──
       Soldiers first, and where the fighting is; then development, which is what a
       treasury is for once manpower — not gold — is the thing running out. */
    let budget = c.gold * (atWarNow ? 0.8 : 0.45 + pr.war * 0.26);
    if (c.warExh > 40 && !atWarNow) budget *= 0.7;
    if (cmd) budget = cmd.recruit ? c.gold * cmd.budget : 0;

    const recruitTargets = (frontier.length ? frontier : c.provinces).slice()
      .sort((a, b) => (pressure.get(b) || 0) - (pressure.get(a) || 0) || P(b).dev - P(a).dev)
      .slice(0, 24);
    for (const pid of recruitTargets) {
      if (budget < 40) break;
      const p = P(pid);
      const cap = g.maxRecruit(p);
      if (cap <= 0) continue;
      const cost = g.recruitCost(p);
      // the hottest province gets a full share, the quiet ones a slice
      const share = pressure.has(pid) ? budget * 0.5 : budget / Math.max(3, recruitTargets.length);
      const n = Math.min(cap, Math.floor(share / cost));
      if (n > 0 && g.recruit(pid, n)) { budget -= n * cost; if (st) { st.recruited += n; st.spent += n * cost; } }
    }

    /* Gold left over buys development: more population means more manpower next war,
       and a treasury sitting at six figures is a treasury doing nothing. */
    let spare = cmd ? 0 : c.gold - (atWarNow ? 400 : 150);
    if (spare > 0) {
      const devPool = c.provinces.map(pid => P(pid))
        .filter(p => !p.sea && g.canDevelop(p))
        .sort((a, b) => (b.pop * (10 - b.dev)) - (a.pop * (10 - a.dev)))
        .slice(0, 12);
      for (const p of devPool) {
        const cost = g.developCost(p);
        if (spare < cost * 3) break;                  // never spend down to nothing
        if (g.develop(p.id)) spare -= cost;
      }
    }

    /* Buildings — a rich state used to put up one a turn at best and sat on the rest of
       its treasury for the whole game. Barracks and farms are also what lifts the
       manpower ceiling, which is the thing that actually limits its armies. */
    if (!cmd && c.gold > 400) {
      // a couple of sites a turn, more when the treasury is deep; picked by sampling
      // rather than sorting, since a big empire has hundreds of provinces
      const rounds = Math.min(3, 1 + Math.floor(c.gold / 20000) + (rng.chance(pr.eco * 0.5) ? 1 : 0));
      for (let i = 0; i < rounds; i++) {
        let p = null;
        for (let k = 0; k < 3; k++) {              // best of three samples
          const q = P(rng.pick(c.provinces));
          if (!q || q.sea) continue;
          if (!p || q.pop * (pressure.has(q.id) ? 1.5 : 1) > p.pop * (pressure.has(p.id) ? 1.5 : 1)) p = q;
        }
        if (!p) continue;
        const opts = D.BUILDING.filter(b => p.buildings.indexOf(b.id) < 0 &&
          (b.id !== 'harbor' || p.coastal) && c.gold > b.cost * 2.2);
        if (!opts.length) continue;
        const want = atWarNow ? (b => (b.mp || 0) * 3 + (b.def || 0) * 2 + (b.inc || 0) + 0.4)
                              : (b => (b.inc || 0) * 3 + (b.mp || 0) * 2 + (b.def || 0) + 0.4);
        g.build(p.id, rng.weighted(opts, want).id);
      }
    }

    /* ── 4. peace and war ── */
    if (!cmd) for (const oid of myWars) {
      const o = C(oid);
      const mine = c.armySize + c.provinces.length * 3;
      const theirs = o.armySize + o.provinces.length * 3;
      const losing = mine < theirs * 0.62;
      if ((losing && rng.chance(0.35)) || c.warExh > 62 || rng.chance(0.04)) {
        if (o.id === G.playerId) {
          if (rng.chance(0.5)) AOH.UI && AOH.UI.aiPeaceOffer(c.id);
        } else if (g.evalOffer(c.id, o.id, 'peace', 0)) g.makePeace(c.id, o.id);
      }
    }

    if (!cmd && !atWarNow && c.stability > 28 && c.warExh < 45) {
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
        // their friends are our problem too, and a state already at war is easier prey
        let allyPow = 0, theirWars = 0;
        for (const e of (idx.rels.get(oid) || [])) {
          if (e.r.ally && C(e.id) && C(e.id).alive) allyPow += C(e.id).armySize;
          if (e.r.war) theirWars++;
        }
        score -= Math.min(45, allyPow / Math.max(60, c.armySize) * 30);
        score += Math.min(24, theirWars * 12);
        // the force they already have on our border is the force we have to beat
        score -= Math.min(30, force / Math.max(40, c.armySize) * 45);
        score *= pr.war;
        if (o.stability < 30) score += 18;
        cands.push({ oid, score });
      }
      cands.sort((a, b) => b.score - a.score);
      if (cands.length && cands[0].score > 26 && rng.chance(0.72 * pr.war)) {
        g.declareWar(c.id, cands[0].oid);
        enemies.add(cands[0].oid);
        myWars.push(cands[0].oid);
      }
    }

    /* ── 5. offensives ──
       Every province used to attack on its own, so a target that no single neighbour
       could beat was never attacked at all, however many neighbours we had around it.
       Now the neighbours are pooled per target and go in together, biggest stack first,
       until the province falls. A province under pressure keeps a garrison back. */
    const spent = new Map();                       // ours -> troops already committed
    const usable = pid => {
      const p = P(pid);
      const free = p.troops - p.moved - (spent.get(pid) || 0);
      if (free <= 1) return 0;
      const hold = p.sea ? 0 : Math.round(Math.min(free * 0.5, (pressure.get(pid) || 0) * 0.45));
      return Math.max(0, free - hold);
    };

    if (cmd && !cmd.move) return;

    const targets = new Map();                     // target pid -> [our neighbours]
    for (const pid of c.provinces) {
      if (usable(pid) <= 0) continue;
      for (const n of P(pid).neighbors) {
        const nb = P(n);
        if (nb.waste || nb.owner === c.id) continue;
        if (nb.sea) continue;                      // sea moves are their own pass
        if (nb.owner >= 0 && !enemies.has(nb.owner)) continue;
        if (cmd && nb.owner < 0 && !cmd.neutral) continue;
        const l = targets.get(n); if (l) l.push(pid); else targets.set(n, [pid]);
      }
    }

    const plans = [];
    for (const [tid, sources] of targets) {
      const t = P(tid);
      const need = t.troops * g.provDefense(t) * 1.15 + 1;
      let pool = 0;
      for (const s of sources) pool += usable(s);
      if (pool < need) continue;
      const owner = t.owner >= 0 ? C(t.owner) : null;
      let score = (t.owner < 0 ? 20 : 32) + t.dev * 3;
      if (owner && tid === owner.capital) score += 45;
      if (owner && owner.provinces.length <= 2) score += 25;      // finish them off
      score = score * pr.exp - need * 0.35;
      plans.push({ tid, sources, need, score });
    }
    plans.sort((a, b) => b.score - a.score);

    let acted = 0;
    for (const plan of plans) {
      if (acted >= 60) break;
      const t = P(plan.tid);
      if (t.owner === c.id) continue;
      const order = plan.sources.slice().sort((a, b) => usable(b) - usable(a));
      let sent = 0;
      for (const src of order) {
        if (t.owner === c.id) break;               // taken — the rest stay home
        const have = usable(src);
        if (have <= 1) continue;
        // send what is still needed, not the whole province, so one target does not
        // swallow an army that three others could have used
        const want = Math.max(2, Math.ceil(plan.need - sent));
        const amount = Math.min(have, want);
        const res = move(src, plan.tid, amount);
        spent.set(src, (spent.get(src) || 0) + amount);
        sent += amount;
        acted++;
        if (!res || !res.ok) break;
        if (res.type === 'battle' && !res.win) sent = 0;          // wave lost, start again
      }
    }

    /* ── 6. reserves march toward the fighting ──
       One step downhill on the distance map, and the steps prefer the neighbour that is
       itself closest to a hot front. */
    for (const pid of c.provinces) {
      const d = dist.get(pid);
      if (d === undefined || d === 0) continue;
      const p = P(pid);
      const free = p.troops - p.moved - (spent.get(pid) || 0);
      if (free < 4) continue;
      let best = -1, bestD = d;
      for (const n of p.neighbors) {
        const nd = dist.get(n);
        if (nd === undefined || nd >= bestD) continue;
        if (P(n).owner !== c.id) continue;
        bestD = nd; best = n;
      }
      if (best >= 0) move(pid, best, Math.floor(free * 0.85));
    }

    /* ── 7. over the water ──
       An island used to be a dead end: the AI never stepped onto a sea province, so
       Britain and Japan sat out every war they declared. With naval tech it will ferry
       a stack onto an adjacent sea tile when there is enemy land on the far side; the
       landing itself happens next turn from that tile, exactly as a player would do it. */
    if (c.tech.naval >= 1 && enemies.size) {
      let landings = 0;
      for (const pid of c.provinces) {
        if (landings >= 3) break;
        const p = P(pid);
        if (p.sea || !p.coastal) continue;
        const have = usable(pid);
        if (have < 12) continue;
        for (const n of p.neighbors) {
          const sea = P(n);
          if (!sea.sea || sea.owner === c.id) continue;
          // is there anything worth reaching on the other side?
          let worth = 0;
          for (const m of sea.neighbors) {
            const land = P(m);
            if (land.sea || land.waste || land.owner === c.id) continue;
            if (land.owner >= 0 && !enemies.has(land.owner)) continue;
            const need = land.troops * g.provDefense(land) * 1.2 + 1;
            if (have * 0.9 >= need) worth = Math.max(worth, 1);
          }
          if (!worth) continue;
          const amount = Math.floor(have * 0.9);
          const r = move(pid, n, amount);
          if (r && r.ok) {
            spent.set(pid, (spent.get(pid) || 0) + amount);
            landings++;
          }
          break;
        }
      }
    }

    if (cmd) return;

    /* ── 8. diplomacy: only over states we already have a relation with, plus our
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

    /* ── 9. formables ── */
    if (G.formables) {
      for (const f of G.formables) if (g.canForm(c, f)) { g.form(c.id, f.id); break; }
    }
  }

  /* The player's AI commander. Returns what it did, for the report. */
  function command(c, opt, onMove) {
    const g = Gm();
    if (!c || !c.alive) return null;
    const stats = { recruited: 0, spent: 0, battles: 0, won: 0, lost: 0, moves: 0 };
    const startProv = c.provinces.length;
    runOne(c, g.alive(), null, {
      recruit: opt.recruit, move: opt.move, neutral: opt.neutral,
      budget: U.clamp(opt.budget, 0, 1), stats, onMove
    });
    g.computeCountry(c);
    stats.gained = c.provinces.length - startProv;
    return stats;
  }

  return { runAll, runOne, command };
})();
