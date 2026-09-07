/* Cheat menu: toggles, instant actions, sliders and a command console */
AOH.Cheats = (function () {
  const U = AOH.util, D = AOH.D;
  const g = () => AOH.Game;
  const $ = s => document.querySelector(s);
  let open = false, tab = 'eco';
  const hist = [];      // console history
  let histIdx = -1;
  const out = [];       // console output lines

  const TABS = [['eco', '💰 Ekonomi'], ['mil', '⚔️ Askeri'], ['dip', '🤝 Diplomasi'],
  ['world', '🌍 Dünya'], ['time', '⏳ Zaman'], ['meta', '🧬 Meta']];

  const TOGGLES = {
    eco: [
      ['infGold', 'Sonsuz Altın', 'Hazine her tur 1.000.000.000 altına sabitlenir'],
      ['noUpkeep', 'Bakım Yok', 'Ordu ve idare masrafı sıfırlanır'],
      ['freeBuild', 'Bedava İnşaat', 'Tüm yapılar ücretsiz'],
      ['freeTech', 'Anında Teknoloji', 'Araştırma butonları bedava seviye atlatır']
    ],
    mil: [
      ['infTroops', 'Sonsuz Asker', 'İllerindeki asker her tur en az 999 olur'],
      ['godMode', 'Tanrı Modu', 'Saldırılarında hiç kayıp vermezsin, her savaşı kazanırsın'],
      ['unlimitedMoves', 'Sınırsız Hareket', 'Ordular tur içinde defalarca hareket edebilir'],
      ['maxFort', 'Maksimum Kale', 'Tüm illerinde kale 6 ve savunma ×2.5']
    ],
    dip: [
      ['loveMe', 'Herkes Seni Sevsin', 'Tüm görüş değerleri +200’e sabitlenir'],
      ['noWarDec', 'Kimse Savaş Açamaz', 'YZ sana savaş ilan edemez'],
      ['alwaysAccept', 'Her Teklif Kabul', 'Barış, ittifak, tabiyet — hepsi kabul edilir']
    ],
    world: [
      ['noUnrest', 'Huzursuzluk Yok', 'İllerinde huzursuzluk birikmez'],
      ['fastGrowth', 'Nüfus Patlaması', 'İllerinde nüfus 6 kat hızlı büyür'],
      ['autoConvert', 'Anında Din Değişimi', 'İllerin her tur devlet dinine geçer']
    ],
    time: [
      ['freezeAI', 'YZ Donduruldu', 'Yapay zekâ hiçbir şey yapmaz'],
      ['aiPassive', 'Pasif YZ', 'YZ savaş açmaz, sadece ekonomiyle uğraşır']
    ],
    meta: [
      ['instantWin', 'Anında Zafer', 'Tur sonunda oyunu kazanmış sayılırsın']
    ]
  };

  function toggle() { open ? close() : show(); }
  function show() { open = true; $('#cheats').hidden = false; $('#btnCheats').classList.add('on');
    document.body.classList.add('cheats-open'); render(); setTimeout(() => $('#chConsole').focus(), 60); }
  function close() { open = false; $('#cheats').hidden = true; $('#btnCheats').classList.remove('on');
    document.body.classList.remove('cheats-open'); }
  const isOpen = () => open;

  function anyActive() {
    const c = g().G.cheats;
    return Object.keys(c).some(k => (typeof c[k] === 'boolean' && c[k]) ||
      (k === 'incomeMul' && c[k] !== 1) || (k === 'combatMul' && c[k] !== 1));
  }
  function updateWatermark() {
    const w = document.getElementById('cheatWatermark');
    if (w) w.hidden = !g().G.map || !anyActive();
  }

  function render() {
    if (!open) return;
    $('#chTabs').innerHTML = TABS.map(t => `<button class="ed-tab ${tab === t[0] ? 'on' : ''}" data-t="${t[0]}">${t[1]}</button>`).join('');
    $('#chTabs').querySelectorAll('[data-t]').forEach(b => b.onclick = () => { tab = b.dataset.t; render(); });
    $('#chBody').innerHTML = body();
    wire();
    $('#chClose').onclick = close;
    $('#chReset').onclick = () => {
      const c = g().G.cheats;
      for (const k in c) c[k] = typeof c[k] === 'boolean' ? false : 1;
      AOH.UI.toast('Tüm hileler sıfırlandı'); render(); AOH.UI.refresh();
    };
    const inp = $('#chConsole');
    inp.onkeydown = e => {
      if (e.key === 'Enter') { runCmd(inp.value); inp.value = ''; histIdx = -1; }
      else if (e.key === 'ArrowUp') { if (hist.length) { histIdx = Math.min(hist.length - 1, histIdx + 1); inp.value = hist[hist.length - 1 - histIdx] || ''; e.preventDefault(); } }
      else if (e.key === 'ArrowDown') { histIdx = Math.max(-1, histIdx - 1); inp.value = histIdx < 0 ? '' : hist[hist.length - 1 - histIdx]; e.preventDefault(); }
    };
    updateWatermark();
  }

  function togglesHTML(key) {
    const c = g().G.cheats;
    return (TOGGLES[key] || []).map(([k, name, desc]) =>
      `<div class="toggle ${c[k] ? 'on' : ''}" data-tg="${k}"><span class="tg"></span>
        <span class="tl"><b>${name}</b><small>${desc}</small></span></div>`).join('');
  }

  function body() {
    const G = g().G, me = g().player(), c = G.cheats;
    if (!me) return '<div class="empty">Oyun yüklenmedi.</div>';
    switch (tab) {
      case 'eco': return `
        <div class="hint danger">Hileler skoru ve başarıyı anlamsızlaştırır — ama eğlence senin.</div>
        ${togglesHTML('eco')}
        <div class="sec-t" style="margin-top:10px">Anında Altın</div>
        <div class="grid3">
          <button class="btn tiny" data-gold="1000">+1.000</button>
          <button class="btn tiny" data-gold="10000">+10.000</button>
          <button class="btn tiny" data-gold="100000">+100.000</button>
          <button class="btn tiny" data-gold="1000000">+1 Milyon</button>
          <button class="btn tiny" data-gold="-999999999">Sıfırla</button>
          <button class="btn tiny warn" data-gold="1000000000">+1 Milyar</button>
        </div>
        <div class="field" style="margin-top:10px"><label>Gelir çarpanı</label>
          <div class="rng-row"><input type="range" id="chInc" min="0" max="50" step="0.5" value="${c.incomeMul}"><output>${c.incomeMul}×</output></div></div>
        <div class="row wrap">
          <button class="btn tiny" data-act="allBuild">🏗️ Tüm illerime her yapıyı kur</button>
          <button class="btn tiny" data-act="maxDev">📈 İllerimi maks gelişmişlik yap</button>
          <button class="btn tiny" data-act="popBoom">👥 Nüfusu 5× yap</button>
        </div>`;

      case 'mil': return `
        ${togglesHTML('mil')}
        <div class="sec-t" style="margin-top:10px">Asker Ver</div>
        <div class="field"><label>Seçili ile asker ekle</label>
          <div class="rng-row"><input type="range" id="chAdd" min="10" max="5000" step="10" value="500"><output>500</output></div>
          <div class="row" style="margin-top:5px">
            <button class="btn tiny grow" data-act="addSel">📍 Seçili ile</button>
            <button class="btn tiny grow" data-act="addCap">👑 Başkente</button>
            <button class="btn tiny grow" data-act="addAll">🌐 Tüm illerime</button>
          </div></div>
        <div class="field"><label>Savaş gücü çarpanı</label>
          <div class="rng-row"><input type="range" id="chCombat" min="0.1" max="20" step="0.1" value="${c.combatMul}"><output>${(+c.combatMul).toFixed(1)}×</output></div></div>
        <div class="row wrap">
          <button class="btn tiny" data-act="resetMoves">♻️ Hareket haklarını yenile</button>
          <button class="btn tiny" data-act="maxFortNow">🏰 Tüm illerime kale 6</button>
          <button class="btn tiny bad" data-act="killArmies">💀 Düşman ordularını yok et</button>
          <button class="btn tiny bad" data-act="autoWin">⚡ Savaştığım herkesi yen</button>
        </div>`;

      case 'dip': return `
        ${togglesHTML('dip')}
        <div class="sec-t" style="margin-top:10px">Anında Diplomasi</div>
        <div class="row wrap">
          <button class="btn tiny good" data-act="peaceAll">🕊 Tüm savaşları bitir</button>
          <button class="btn tiny" data-act="allyAll">🤝 Herkesle ittifak</button>
          <button class="btn tiny bad" data-act="warAll">⚔ Herkese savaş aç</button>
          <button class="btn tiny warn" data-act="vassalAll">👑 Komşularımı tabi kıl</button>
          <button class="btn tiny" data-act="opMax">💖 Görüşleri +200 yap</button>
          <button class="btn tiny" data-act="opMin">💔 Görüşleri −200 yap</button>
        </div>
        <div class="sec-t" style="margin-top:12px">Hedefli İşlem</div>
        <select class="inp" id="chTargetC">${g().alive().filter(x => x.id !== g().G.playerId)
          .map(x => `<option value="${x.id}">${U.esc(x.name)} (${x.provinces.length} il)</option>`).join('')}</select>
        <div class="row wrap" style="margin-top:6px">
          <button class="btn tiny bad" data-act="annex">🏴 İlhak et</button>
          <button class="btn tiny" data-act="vassal1">👑 Tabi kıl</button>
          <button class="btn tiny bad" data-act="destroy">☠ Yok et</button>
          <button class="btn tiny" data-act="steal">🪙 Altınını al</button>
        </div>`;

      case 'world': return `
        ${togglesHTML('world')}
        <div class="sec-t" style="margin-top:10px">Fetih</div>
        <div class="row wrap">
          <button class="btn tiny warn" data-act="annexAll">🌍 Tüm dünyayı ilhak et</button>
          <button class="btn tiny" data-act="annexCont">🌏 Kıtamı ilhak et</button>
          <button class="btn tiny" data-act="annexRegion">🗺️ Bölgemi ilhak et</button>
          <button class="btn tiny" data-act="annexNeighbors">🧭 Komşu illeri al</button>
          <button class="btn tiny" data-act="annexNeutral">🏳️ Sahipsizleri al</button>
        </div>
        <div class="sec-t" style="margin-top:12px">İl Manipülasyonu</div>
        <div class="row wrap">
          <button class="btn tiny" data-act="calm">🕊️ Huzursuzluğu sıfırla</button>
          <button class="btn tiny" data-act="convert">⛪ İllerimi devlet dinine çevir</button>
          <button class="btn tiny" data-act="rich">💎 İllerime kaynak dağıt</button>
          <button class="btn tiny bad" data-act="rebel">🔥 Rakiplerde isyan çıkar</button>
        </div>
        <div class="sec-t" style="margin-top:12px">Kazanma</div>
        <button class="btn full warn" data-act="win">🏆 Oyunu şimdi kazan</button>`;

      case 'time': return `
        ${togglesHTML('time')}
        <div class="sec-t" style="margin-top:10px">Tur Atla</div>
        <div class="grid3">
          <button class="btn tiny" data-skip="1">1 tur</button>
          <button class="btn tiny" data-skip="5">5 tur</button>
          <button class="btn tiny" data-skip="10">10 tur</button>
          <button class="btn tiny" data-skip="25">25 tur</button>
          <button class="btn tiny" data-skip="50">50 tur</button>
          <button class="btn tiny warn" data-skip="100">100 tur</button>
        </div>
        <div class="grid2" style="margin-top:10px">
          <div class="field"><label>Yıl</label><input class="inp" type="number" id="chYear" value="${G.year}"></div>
          <div class="field"><label>Tur başına yıl</label><input class="inp" type="number" id="chYpt" min="1" value="${G.ypt}"></div>
        </div>
        <button class="btn tiny full" data-act="setTime">Zamanı uygula</button>
        <div class="hint" style="margin-top:9px">Tur atlarken YZ de oynar; “YZ Donduruldu” açıksa dünya sadece ekonomik olarak ilerler.</div>`;

      case 'meta': return `
        ${togglesHTML('meta')}
        <div class="sec-t" style="margin-top:10px">Teknoloji</div>
        <div class="row wrap">
          <button class="btn tiny" data-tech="1">+1 tüm dallara</button>
          <button class="btn tiny" data-tech="5">+5</button>
          <button class="btn tiny" data-tech="10">+10</button>
          <button class="btn tiny warn" data-tech="40">Maksimuma çek</button>
        </div>
        <div class="sec-t" style="margin-top:12px">Medeniyet</div>
        <div class="row wrap">
          <button class="btn tiny" data-act="unlockForm">👑 Tüm formable'ları aç</button>
          <button class="btn tiny" data-act="stab">⚖️ İstikrar 100</button>
          <button class="btn tiny" data-act="noExh">😌 Savaş yorgunluğu 0</button>
          <button class="btn tiny" data-act="rename">✏️ Ülkemi yeniden adlandır</button>
        </div>
        <div class="sec-t" style="margin-top:12px">İstatistik</div>
        <div class="card">
          <div class="kv"><span>Savaşlar</span><b>${G.stats.battles}</b></div>
          <div class="kv"><span>Fethedilen il</span><b>${G.stats.conquered}</b></div>
          <div class="kv"><span>İlan edilen savaş</span><b>${G.stats.warsDeclared}</b></div>
          <div class="kv"><span>Aktif hile</span><b class="${anyActive() ? 'neg' : 'pos'}">${anyActive() ? 'evet' : 'hayır'}</b></div>
        </div>
        <div class="sec-t" style="margin-top:12px">Konsol Çıktısı</div>
        <div class="log-out" id="chOut">${out.slice(-40).map(l => `<div class="${l.k || ''}">${U.esc(l.t)}</div>`).join('') || '<div class="muted">— boş —</div>'}</div>`;
    }
    return '';
  }

  /* ══════════ actions ══════════ */
  function wire() {
    const B = $('#chBody'), G = g().G, me = g().player();
    B.querySelectorAll('[data-tg]').forEach(b => b.onclick = () => {
      const k = b.dataset.tg;
      G.cheats[k] = !G.cheats[k];
      applyImmediate(k);
      render(); AOH.UI.refresh();
      AOH.UI.toast((G.cheats[k] ? '✔ ' : '✖ ') + b.querySelector('b').textContent, G.cheats[k] ? 'warn' : '');
    });
    B.querySelectorAll('[data-gold]').forEach(b => b.onclick = () => {
      me.gold = Math.max(0, me.gold + (+b.dataset.gold));
      AOH.UI.refresh(); AOH.UI.toast('Hazine: ' + U.fmt(me.gold) + '🪙', 'warn');
    });
    B.querySelectorAll('[data-skip]').forEach(b => b.onclick = () => skipTurns(+b.dataset.skip));
    B.querySelectorAll('[data-tech]').forEach(b => b.onclick = () => {
      const v = +b.dataset.tech;
      for (const t of D.TECH) me.tech[t.id] = v >= 40 ? 40 : me.tech[t.id] + v;
      g().computeAll(); AOH.UI.refresh(); AOH.UI.toast('Teknoloji yükseltildi', 'warn');
    });
    const inc = B.querySelector('#chInc');
    if (inc) { const o = inc.parentElement.querySelector('output'); inc.oninput = () => { G.cheats.incomeMul = +inc.value; o.textContent = inc.value + '×'; g().computeAll(); AOH.UI.refresh(); updateWatermark(); }; }
    const cbt = B.querySelector('#chCombat');
    if (cbt) { const o = cbt.parentElement.querySelector('output'); cbt.oninput = () => { G.cheats.combatMul = +cbt.value; o.textContent = (+cbt.value).toFixed(1) + '×'; updateWatermark(); }; }
    const add = B.querySelector('#chAdd');
    if (add) { const o = add.parentElement.querySelector('output'); add.oninput = () => o.textContent = add.value; }

    B.querySelectorAll('[data-act]').forEach(b => b.onclick = () => act(b.dataset.act, B));
  }

  function applyImmediate(k) {
    const G = g().G, me = g().player();
    if (!me) return;
    if (k === 'infGold' && G.cheats.infGold) me.gold = 1e9;
    if (k === 'infTroops' && G.cheats.infTroops) for (const pid of me.provinces) g().P(pid).troops = Math.max(g().P(pid).troops, 999);
    if (k === 'maxFort' && G.cheats.maxFort) for (const pid of me.provinces) g().P(pid).fort = 6;
    if (k === 'loveMe' && G.cheats.loveMe) for (const c of g().alive()) if (c.id !== me.id) g().rel(me.id, c.id).op = 200;
    if (k === 'noUnrest' && G.cheats.noUnrest) for (const pid of me.provinces) g().P(pid).unrest = 0;
    g().computeAll(); AOH.Render.markDirty();
  }

  function act(a, B) {
    const G = g().G, me = g().player();
    const sel = G.selected;
    const amt = B && B.querySelector('#chAdd') ? +B.querySelector('#chAdd').value : 500;
    const tgt = B && B.querySelector('#chTargetC') ? +B.querySelector('#chTargetC').value : -1;
    const R = () => { g().computeAll(); AOH.Render.markDirty(); AOH.UI.refresh(); render(); };
    switch (a) {
      case 'allBuild': for (const pid of me.provinces) { const p = g().P(pid); for (const b of D.BUILDING) if ((b.id !== 'harbor' || p.coastal) && p.buildings.indexOf(b.id) < 0) p.buildings.push(b.id); } AOH.UI.toast('Tüm yapılar kuruldu', 'warn'); break;
      case 'maxDev': for (const pid of me.provinces) g().P(pid).dev = 10; break;
      case 'popBoom': for (const pid of me.provinces) g().P(pid).pop *= 5; break;
      case 'addSel': if (sel >= 0 && g().P(sel).owner === me.id) { g().P(sel).troops += amt; AOH.UI.toast('+' + amt + ' asker', 'warn'); } else AOH.UI.toast('Kendi ilini seç', 'bad'); break;
      case 'addCap': if (me.capital >= 0) { g().P(me.capital).troops += amt; AOH.UI.toast('+' + amt + ' asker (başkent)', 'warn'); } break;
      case 'addAll': for (const pid of me.provinces) g().P(pid).troops += amt; AOH.UI.toast('Tüm illere +' + amt, 'warn'); break;
      case 'resetMoves': for (const p of G.provinces) p.moved = 0; AOH.UI.toast('Hareket hakları yenilendi', 'warn'); break;
      case 'maxFortNow': for (const pid of me.provinces) g().P(pid).fort = 6; break;
      case 'killArmies': for (const c of g().alive()) if (c.id !== me.id && g().atWar(me.id, c.id)) for (const pid of c.provinces) g().P(pid).troops = 0; AOH.UI.toast('Düşman orduları yok edildi', 'warn'); break;
      case 'autoWin': for (const c of g().alive().slice()) if (c.id !== me.id && g().atWar(me.id, c.id)) g().annexAll(me.id, c.id); AOH.UI.toast('Savaştığın herkes ilhak edildi', 'warn'); break;
      case 'peaceAll': for (const k in g().REL) g().REL[k].war = false; AOH.UI.toast('Dünya barışı', 'good'); break;
      case 'allyAll': for (const c of g().alive()) if (c.id !== me.id) { const r = g().rel(me.id, c.id); r.war = false; r.ally = true; r.op = 200; } break;
      case 'warAll': for (const c of g().alive()) if (c.id !== me.id) g().declareWar(me.id, c.id, true); AOH.UI.toast('Dünyaya savaş açtın', 'bad'); break;
      case 'vassalAll': {
        const set = new Set();
        for (const pid of me.provinces) for (const n of g().P(pid).neighbors) { const o = g().P(n).owner; if (o >= 0 && o !== me.id) set.add(o); }
        for (const o of set) g().vassalize(me.id, o);
        AOH.UI.toast(set.size + ' komşu tabi oldu', 'warn'); break;
      }
      case 'opMax': for (const c of g().alive()) if (c.id !== me.id) g().rel(me.id, c.id).op = 200; break;
      case 'opMin': for (const c of g().alive()) if (c.id !== me.id) g().rel(me.id, c.id).op = -200; break;
      case 'annex': if (tgt >= 0) { g().annexAll(me.id, tgt); AOH.UI.toast('İlhak edildi', 'warn'); } break;
      case 'vassal1': if (tgt >= 0) g().vassalize(me.id, tgt); break;
      case 'destroy': if (tgt >= 0) { for (const p of g().C(tgt).provinces.slice()) g().setOwner(p, -1); g().killCountry(tgt); } break;
      case 'steal': if (tgt >= 0) { me.gold += g().C(tgt).gold; g().C(tgt).gold = 0; AOH.UI.toast('Hazine ele geçirildi', 'warn'); } break;
      case 'annexAll': for (const p of G.provinces) if (!p.sea) g().setOwner(p.id, me.id); for (const c of g().alive()) if (c.id !== me.id) g().killCountry(c.id, me.id); AOH.UI.toast('🌍 Dünya senin', 'warn'); break;
      case 'annexCont': { const cid = me.capital >= 0 ? g().P(me.capital).continent : -1; for (const p of G.provinces) if (!p.sea && p.continent === cid) g().setOwner(p.id, me.id); break; }
      case 'annexRegion': { const rid = me.capital >= 0 ? g().P(me.capital).region : -1; if (rid >= 0) for (const pid of G.regions[rid].provinces) g().setOwner(pid, me.id); break; }
      case 'annexNeighbors': { const set = new Set(); for (const pid of me.provinces) for (const n of g().P(pid).neighbors) if (!g().P(n).sea && g().P(n).owner !== me.id) set.add(n); for (const n of set) g().setOwner(n, me.id); AOH.UI.toast(set.size + ' il alındı', 'warn'); break; }
      case 'annexNeutral': { let n = 0; for (const p of G.provinces) if (!p.sea && p.owner < 0) { g().setOwner(p.id, me.id); n++; } AOH.UI.toast(n + ' sahipsiz il alındı', 'warn'); break; }
      case 'calm': for (const p of G.provinces) p.unrest = 0; break;
      case 'convert': for (const pid of me.provinces) g().P(pid).religion = me.religion; break;
      case 'rich': for (const pid of me.provinces) if (g().P(pid).resource < 0) g().P(pid).resource = G.rng.int(0, D.RESOURCE.length - 1); break;
      case 'rebel': for (const c of g().alive()) if (c.id !== me.id) for (const pid of c.provinces) g().P(pid).unrest = 9; AOH.UI.toast('Dünya isyanda', 'bad'); break;
      case 'win': G.over = 'win'; AOH.Main.gameOver(); return;
      case 'unlockForm': for (const f of G.formables) if (me.formed.indexOf(f.id) < 0) me.formed.push(f.id); AOH.UI.toast('Formable listesi açıldı', 'warn'); break;
      case 'stab': me.stability = 100; break;
      case 'noExh': me.warExh = 0; break;
      case 'rename': {
        const n = prompt('Yeni ülke adı:', me.name);
        if (n) me.name = n.slice(0, 40);
        break;
      }
      case 'setTime': {
        const y = B.querySelector('#chYear'), t = B.querySelector('#chYpt');
        G.year = +y.value || 0; G.ypt = Math.max(1, +t.value || 1);
        AOH.UI.toast('Zaman güncellendi'); break;
      }
    }
    // clean up dead countries after mass annexation
    for (const c of G.countries) if (c.alive && !c.provinces.length) { c.alive = false; c.capital = -1; }
    R();
  }

  function skipTurns(n) {
    AOH.UI.loading(true, n + ' tur işleniyor…', 0);
    let i = 0;
    const step = () => {
      const batch = Math.min(3, n - i);
      for (let k = 0; k < batch; k++) { g().endTurn(); i++; }
      AOH.UI.loading(true, n + ' tur işleniyor… (' + i + ')', i / n);
      if (i < n && !g().G.over) setTimeout(step, 0);
      else { AOH.UI.loading(false); AOH.UI.refresh(); render(); if (g().G.over) AOH.Main.gameOver(); }
    };
    setTimeout(step, 30);
  }

  /* ══════════ console ══════════ */
  const HELP = [
    'yardım / help — bu listeyi göster',
    'gold <miktar> — hazineye altın ekle',
    'tech <admin|economy|military|naval|all> <seviye>',
    'troops <miktar> [sel|cap|all]',
    'annex <ülke-adı|all|neutral|neighbors>',
    'war <ülke-adı|all> · peace <ülke-adı|all>',
    'ally <ülke-adı|all> · op <ülke-adı> <-200..200>',
    'skip <tur sayısı> · year <yıl> · ypt <tur başına yıl>',
    'stab <0-100> · dev <0-10> · fort <0-6> · pop <çarpan>',
    'spawn <adet> — rastgele ülke kur',
    'playas <ülke-adı> — o ülkeyi oyna',
    'god / freeze / infgold / inftroops — anahtarlar',
    'win — oyunu kazan · reset — hileleri sıfırla',
    'seed — harita tohumunu göster · clear — konsolu temizle'
  ];

  function say(t, k) { out.push({ t, k }); if (out.length > 200) out.shift(); if (tab === 'meta') render(); }

  function findCountry(q) {
    if (!q) return null;
    const list = g().alive();
    const low = q.toLowerCase();
    return list.find(c => c.name.toLowerCase() === low) ||
      list.find(c => c.name.toLowerCase().startsWith(low)) ||
      list.find(c => c.name.toLowerCase().includes(low)) || null;
  }

  function runCmd(raw) {
    const line = (raw || '').trim();
    if (!line) return;
    hist.push(line);
    say('> ' + line, 'k');
    const parts = line.split(/\s+/);
    const cmd = parts[0].toLowerCase();
    const arg = parts.slice(1);
    const G = g().G, me = g().player();
    const num = v => { const n = parseFloat(v); return isNaN(n) ? null : n; };
    const done = m => { say(m); AOH.UI.toast(m, 'warn'); g().computeAll(); AOH.Render.markDirty(); AOH.UI.refresh(); render(); };

    try {
      switch (cmd) {
        case 'yardım': case 'yardim': case 'help': case '?':
          HELP.forEach(h => say(h)); tab = 'meta'; render(); break;
        case 'clear': out.length = 0; render(); break;
        case 'seed': say('Harita tohumu: ' + G.seed); break;
        case 'gold': { const n = num(arg[0]); if (n == null) return say('kullanım: gold 10000', 'e'); me.gold = Math.max(0, me.gold + n); done('Hazine: ' + U.fmt(me.gold)); break; }
        case 'tech': {
          const k = (arg[0] || 'all').toLowerCase(), n = num(arg[1]);
          if (n == null) return say('kullanım: tech military 12', 'e');
          if (k === 'all') for (const t of D.TECH) me.tech[t.id] = n;
          else if (me.tech[k] != null) me.tech[k] = n;
          else return say('bilinmeyen dal: ' + k, 'e');
          done('Teknoloji ayarlandı'); break;
        }
        case 'troops': {
          const n = num(arg[0]); const where = (arg[1] || 'all').toLowerCase();
          if (n == null) return say('kullanım: troops 500 all', 'e');
          if (where === 'sel') { if (G.selected >= 0) g().P(G.selected).troops += n; }
          else if (where === 'cap') { if (me.capital >= 0) g().P(me.capital).troops += n; }
          else for (const pid of me.provinces) g().P(pid).troops += n;
          done('Asker eklendi'); break;
        }
        case 'annex': {
          const q = arg.join(' ');
          if (!q || q === 'all') { for (const p of G.provinces) if (!p.sea) g().setOwner(p.id, me.id); for (const c of g().alive()) if (c.id !== me.id) g().killCountry(c.id, me.id); return done('Dünya ilhak edildi'); }
          if (q === 'neutral') { for (const p of G.provinces) if (!p.sea && p.owner < 0) g().setOwner(p.id, me.id); return done('Sahipsiz iller alındı'); }
          if (q === 'neighbors') { const s = new Set(); for (const pid of me.provinces) for (const n of g().P(pid).neighbors) if (!g().P(n).sea && g().P(n).owner !== me.id) s.add(n); for (const n of s) g().setOwner(n, me.id); return done(s.size + ' komşu il alındı'); }
          const c = findCountry(q); if (!c) return say('ülke bulunamadı: ' + q, 'e');
          g().annexAll(me.id, c.id); done(c.name + ' ilhak edildi'); break;
        }
        case 'war': case 'peace': case 'ally': {
          const q = arg.join(' ');
          const apply = c => {
            if (cmd === 'war') g().declareWar(me.id, c.id, true);
            else if (cmd === 'peace') { const r = g().rel(me.id, c.id); r.war = false; r.truce = 0; }
            else { const r = g().rel(me.id, c.id); r.war = false; r.ally = true; r.op = 200; }
          };
          if (!q || q === 'all') { for (const c of g().alive()) if (c.id !== me.id) apply(c); return done('Tümüne uygulandı: ' + cmd); }
          const c = findCountry(q); if (!c) return say('ülke bulunamadı: ' + q, 'e');
          apply(c); done(c.name + ' → ' + cmd); break;
        }
        case 'op': {
          const n = num(arg[arg.length - 1]); const q = arg.slice(0, -1).join(' ');
          const c = findCountry(q); if (!c || n == null) return say('kullanım: op Ülke 150', 'e');
          g().rel(me.id, c.id).op = U.clamp(n, -200, 200); done('Görüş ayarlandı'); break;
        }
        case 'skip': { const n = num(arg[0]) || 1; skipTurns(Math.min(500, n)); break; }
        case 'year': { const n = num(arg[0]); if (n == null) return say('kullanım: year 1453', 'e'); G.year = n; done('Yıl: ' + U.year(n)); break; }
        case 'ypt': { const n = num(arg[0]); if (n == null) return say('kullanım: ypt 5', 'e'); G.ypt = Math.max(1, n); done('Tur başına yıl: ' + G.ypt); break; }
        case 'stab': { const n = num(arg[0]); me.stability = U.clamp(n == null ? 100 : n, 0, 100); done('İstikrar: ' + me.stability); break; }
        case 'dev': { const n = num(arg[0]) ?? 10; for (const pid of me.provinces) g().P(pid).dev = U.clamp(n, 0, 10); done('Gelişmişlik ayarlandı'); break; }
        case 'fort': { const n = num(arg[0]) ?? 6; for (const pid of me.provinces) g().P(pid).fort = U.clamp(n, 0, 6); done('Kaleler ayarlandı'); break; }
        case 'pop': { const n = num(arg[0]) ?? 2; for (const pid of me.provinces) g().P(pid).pop = Math.round(g().P(pid).pop * n); done('Nüfus ×' + n); break; }
        case 'spawn': { const n = Math.max(1, Math.min(80, num(arg[0]) || 5)); AOH.Sandbox.spawnRandom(n); done(n + ' ülke kuruldu'); break; }
        case 'playas': {
          const c = findCountry(arg.join(' ')); if (!c) return say('ülke bulunamadı', 'e');
          G.countries.forEach(x => x.ai = true); G.playerId = c.id; c.ai = false;
          done('Artık ' + c.name + ' oynuyorsun'); break;
        }
        case 'god': G.cheats.godMode = !G.cheats.godMode; done('Tanrı modu: ' + (G.cheats.godMode ? 'açık' : 'kapalı')); break;
        case 'freeze': G.cheats.freezeAI = !G.cheats.freezeAI; done('YZ donduruldu: ' + (G.cheats.freezeAI ? 'açık' : 'kapalı')); break;
        case 'infgold': G.cheats.infGold = !G.cheats.infGold; applyImmediate('infGold'); done('Sonsuz altın: ' + (G.cheats.infGold ? 'açık' : 'kapalı')); break;
        case 'inftroops': G.cheats.infTroops = !G.cheats.infTroops; applyImmediate('infTroops'); done('Sonsuz asker: ' + (G.cheats.infTroops ? 'açık' : 'kapalı')); break;
        case 'win': G.over = 'win'; AOH.Main.gameOver(); break;
        case 'reset': { for (const k in G.cheats) G.cheats[k] = typeof G.cheats[k] === 'boolean' ? false : 1; done('Hileler sıfırlandı'); break; }
        default: say('bilinmeyen komut: ' + cmd + " — 'yardım' yaz", 'e');
      }
    } catch (e) { say('hata: ' + e.message, 'e'); }
    updateWatermark();
  }

  return { toggle, show, close, isOpen, render, updateWatermark, runCmd, skipTurns };
})();
