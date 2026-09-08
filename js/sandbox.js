/* Sandbox / world editor: brushes, province & country editors, relations, world ops, scenarios */
AOH.Sandbox = (function () {
  const U = AOH.util, D = AOH.D;
  const g = () => AOH.Game;
  const $ = s => document.querySelector(s);
  let open = false, tab = 'brush';
  let tool = 'paint', brushSize = 0, target = 0, filter = '';
  let undoStack = [], redoStack = [], snapPending = false;

  const S = {                     // live editor state
    lastProv: -1, editCountry: 0, relA: 0, relB: 1, paintSea: false
  };

  /* ══════════ undo ══════════ */
  function snapshot() {
    const G = g().G;
    return {
      prov: G.provinces.map(p => [p.owner, p.troops, p.fort, p.dev, p.pop, p.religion, p.unrest,
        p.terrain, p.resource, p.name, p.buildings.join('|')]),
      countries: JSON.stringify(G.countries.map(c => ({
        id: c.id, name: c.name, col: c.col, alive: c.alive, ai: c.ai, gold: c.gold, ideology: c.ideology,
        religion: c.religion, personality: c.personality, tech: c.tech, stability: c.stability,
        capital: c.capital, flag: c.flag, formed: c.formed, title: c.title, warExh: c.warExh,
        research: c.research
      }))),
      rel: JSON.stringify(g().REL),
      playerId: G.playerId, year: G.year, turn: G.turn
    };
  }
  function restore(s) {
    const G = g().G;
    const cs = JSON.parse(s.countries);
    G.countries.forEach((c, i) => { if (cs[i]) Object.assign(c, cs[i], { provinces: [] }); });
    G.provinces.forEach((p, i) => {
      const d = s.prov[i]; if (!d) return;
      p.owner = -1; p.troops = d[1]; p.fort = d[2]; p.dev = d[3]; p.pop = d[4];
      p.religion = d[5]; p.unrest = d[6]; p.terrain = d[7]; p.resource = d[8]; p.name = d[9];
      p.buildings = d[10] ? d[10].split('|') : [];
    });
    s.prov.forEach((d, i) => { if (d[0] >= 0) g().setOwner(i, d[0]); });
    const R = g().REL; for (const k in R) delete R[k];
    Object.assign(R, JSON.parse(s.rel));
    G.playerId = s.playerId; G.year = s.year; G.turn = s.turn;
    g().computeAll(); AOH.Render.markDirty(); AOH.UI.refresh(); render();
  }
  function pushUndo() {
    undoStack.push(snapshot());
    if (undoStack.length > 40) undoStack.shift();
    redoStack.length = 0;
  }
  function beginStroke() { if (!snapPending) { pushUndo(); snapPending = true; } }
  function endStroke() { snapPending = false; }
  function undo() {
    if (!undoStack.length) return AOH.UI.toast('Geri alınacak işlem yok', 'bad');
    redoStack.push(snapshot()); restore(undoStack.pop()); AOH.UI.toast('↶ Geri alındı');
  }
  function redo() {
    if (!redoStack.length) return AOH.UI.toast('İleri alınacak işlem yok', 'bad');
    undoStack.push(snapshot()); restore(redoStack.pop()); AOH.UI.toast('↷ İleri alındı');
  }

  /* ══════════ open/close ══════════ */
  function toggle() { open ? close() : show(); }
  function show() {
    open = true;
    $('#sandbox').hidden = false;
    $('#btnSandbox').classList.add('on');
    document.body.classList.add('sandbox-open');
    document.getElementById('map').classList.toggle('painting', tool !== 'none');
    render();
  }
  function close() {
    open = false;
    $('#sandbox').hidden = true;
    $('#btnSandbox').classList.remove('on');
    document.body.classList.remove('sandbox-open');
    document.getElementById('map').classList.remove('painting');
    AOH.Render.setHighlight(null);
  }
  const isOpen = () => open;
  const painting = () => open && tab === 'brush' && ['paint', 'erase', 'terrain', 'troops', 'religion'].includes(tool);

  /* ══════════ brush application ══════════ */
  function ring(pid, size) {
    const out = new Set([pid]);
    let frontier = [pid];
    for (let i = 0; i < size; i++) {
      const next = [];
      for (const p of frontier) for (const n of g().P(p).neighbors) if (!out.has(n)) { out.add(n); next.push(n); }
      frontier = next;
    }
    return out;
  }

  function paintAt(cx, cy) {
    const pid = AOH.Render.provinceAt(cx, cy);
    if (pid < 0) return;
    beginStroke();
    apply(pid);
  }

  function apply(pid) {
    const G = g().G;
    const set = ring(pid, brushSize);
    for (const id of set) {
      const p = g().P(id);
      switch (tool) {
        case 'paint':
          if (p.sea && !S.paintSea) break;
          g().setOwner(id, target);
          break;
        case 'erase': g().setOwner(id, -1); break;
        case 'terrain': if (!p.sea) p.terrain = S.brushTerrain || 'plains'; break;
        case 'troops': p.troops = Math.max(0, S.brushTroops != null ? S.brushTroops : 50); break;
        case 'religion': if (!p.sea) p.religion = S.brushReligion || 0; break;
      }
    }
    // dead countries revive / die
    for (const c of G.countries) {
      if (c.provinces.length && !c.alive) c.alive = true;
      if (!c.provinces.length && c.alive) { c.alive = false; c.capital = -1; }
      if (c.alive && (c.capital < 0 || g().P(c.capital).owner !== c.id)) c.capital = c.provinces[0];
    }
    g().computeAll();
    AOH.Render.markDirty();
    AOH.UI.refresh();
  }

  function handleClick(pid) {
    if (!open) return false;
    if (tab === 'brush' && tool === 'pick') {
      const p = g().P(pid);
      if (p.owner >= 0) { target = p.owner; AOH.UI.toast('Seçildi: ' + g().C(p.owner).name); render(); }
      return true;
    }
    if (tab === 'brush' && tool === 'fillRegion') {
      beginStroke();
      const p = g().P(pid);
      if (p.region >= 0) for (const id of g().G.regions[p.region].provinces) g().setOwner(id, target);
      endStroke(); postWorldOp(); return true;
    }
    if (tab === 'brush' && tool === 'fillCont') {
      beginStroke();
      const cid = g().P(pid).continent;
      for (const p of g().G.provinces) if (!p.sea && p.continent === cid) g().setOwner(p.id, target);
      endStroke(); postWorldOp(); return true;
    }
    if (tab === 'brush' && tool === 'fillCountry') {
      beginStroke();
      const o = g().P(pid).owner;
      if (o >= 0) for (const id of g().C(o).provinces.slice()) g().setOwner(id, target);
      endStroke(); postWorldOp(); return true;
    }
    if (tab === 'prov') { g().G.selected = pid; S.lastProv = pid; render(); AOH.UI.refresh(); return true; }
    if (painting()) { paintAt(0, 0); return false; }
    return false;
  }

  function postWorldOp() {
    const G = g().G;
    for (const c of G.countries) {
      c.alive = c.provinces.length > 0;
      if (c.alive && (c.capital < 0 || g().P(c.capital).owner !== c.id)) c.capital = c.provinces[0];
    }
    g().computeAll(); AOH.Render.markDirty(); AOH.UI.refresh(); render();
  }

  /* ══════════ UI ══════════ */
  const TABS = [
    ['brush', '🖌️ Fırça'], ['prov', '📍 İl'], ['country', '🏛️ Ülke'],
    ['rel', '🤝 İlişki'], ['world', '🌍 Dünya'], ['scen', '💾 Senaryo']
  ];

  function render() {
    if (!open) return;
    $('#sbTabs').innerHTML = TABS.map(t =>
      `<button class="ed-tab ${tab === t[0] ? 'on' : ''}" data-tab="${t[0]}">${t[1]}</button>`).join('');
    $('#sbTabs').querySelectorAll('[data-tab]').forEach(b => b.onclick = () => {
      tab = b.dataset.tab;
      document.getElementById('map').classList.toggle('painting', painting());
      render();
    });
    const body = $('#sbBody');
    body.innerHTML = ({ brush: tabBrush, prov: tabProv, country: tabCountry,
      rel: tabRel, world: tabWorld, scen: tabScen }[tab])();
    wire();
    $('#sbFoot').innerHTML = `<div class="row"><span class="muted tiny grow">
      ${undoStack.length} geri · ${redoStack.length} ileri</span>
      <span class="muted tiny">Sol tık: uygula · Sağ tık: iptal</span></div>`;
    $('#sbUndo').onclick = undo; $('#sbRedo').onclick = redo; $('#sbClose').onclick = close;
    document.getElementById('map').classList.toggle('painting', painting());
  }

  function countrySelect(id, sel, extra) {
    const list = g().G.countries;
    return `<select class="inp" id="${id}" ${extra || ''}>
      <option value="-1" ${sel === -1 ? 'selected' : ''}>— Sahipsiz —</option>` +
      list.map(c => `<option value="${c.id}" ${sel === c.id ? 'selected' : ''}>
        ${c.alive ? '' : '† '}${U.esc(c.name)} (${c.provinces.length})</option>`).join('') + `</select>`;
  }

  function tabBrush() {
    const T = [
      ['paint', '🎨', 'Boya'], ['erase', '🧽', 'Sil'], ['pick', '💧', 'Damlalık'],
      ['fillRegion', '🗺️', 'Bölge'], ['fillCont', '🌏', 'Kıta'], ['fillCountry', '🏴', 'Ülke'],
      ['terrain', '⛰️', 'Arazi'], ['troops', '⚔️', 'Asker'], ['religion', '🕊️', 'Din']
    ];
    const tgt = g().G.countries[target];
    return `
      <div class="hint">Bir araç seç, haritada sürükleyerek boya. Fırça boyutu komşu halkalarını da kapsar.</div>
      <div class="field"><label>Araç</label>
        <div class="tools-grid">${T.map(t => `<button class="tgb ${tool === t[0] ? 'on' : ''}" data-tool="${t[0]}">${t[1]}<span>${t[2]}</span></button>`).join('')}</div>
      </div>
      <div class="field"><label>Fırça boyutu (komşu halkası)</label>
        <div class="rng-row"><input type="range" id="sbSize" min="0" max="5" value="${brushSize}"><output>${brushSize}</output></div></div>

      ${['paint', 'fillRegion', 'fillCont', 'fillCountry'].includes(tool) ? `
      <div class="field"><label>Hedef ülke</label>
        ${countrySelect('sbTarget', target)}
        <div class="row" style="margin-top:6px">
          <button class="btn tiny grow" id="sbNewC">➕ Yeni ülke oluştur</button>
          <button class="btn tiny" id="sbPlayAs">🎮 Bu ülkeyi oyna</button>
        </div>
        ${tgt ? `<div class="row" style="margin-top:6px;gap:8px;align-items:center">
          <div class="flag-chip" style="width:30px;height:21px;background:${g().flagCSS(tgt.flag)}"></div>
          <span class="dot" style="background:${tgt.col};width:14px;height:14px"></span>
          <b class="grow">${U.esc(tgt.name)}</b><span class="muted tiny">${tgt.provinces.length} il</span></div>` : ''}
        <div class="toggle ${S.paintSea ? 'on' : ''}" id="sbSea" style="margin-top:7px">
          <span class="tg"></span><span class="tl"><b>Deniz illerini de boya</b><small>Kapalıysa sadece kara boyanır</small></span></div>
      </div>` : ''}

      ${tool === 'terrain' ? `<div class="field"><label>Arazi tipi</label>
        <select class="inp" id="sbTerr">${D.TERRAIN_KEYS.map(k => `<option value="${k}" ${S.brushTerrain === k ? 'selected' : ''}>${D.TERRAIN[k].ic} ${D.TERRAIN[k].name}</option>`).join('')}</select></div>` : ''}

      ${tool === 'troops' ? `<div class="field"><label>Asker sayısı</label>
        <div class="rng-row"><input type="range" id="sbTroops" min="0" max="2000" step="10" value="${S.brushTroops || 50}"><output>${S.brushTroops || 50}</output></div></div>` : ''}

      ${tool === 'religion' ? `<div class="field"><label>Din</label>
        <select class="inp" id="sbRelig">${D.RELIGION.map(r => `<option value="${r.id}" ${S.brushReligion === r.id ? 'selected' : ''}>${r.ic} ${r.name}</option>`).join('')}</select></div>` : ''}
    `;
  }

  function tabProv() {
    const pid = g().G.selected >= 0 ? g().G.selected : S.lastProv;
    if (pid < 0 || !g().P(pid)) return `<div class="empty">Düzenlemek için haritadan bir il seç.</div>`;
    const p = g().P(pid);
    return `
      <div class="hint">Seçili il: <b>${U.esc(p.name)}</b> (#${p.id})${p.sea ? ' · deniz' : ''}</div>
      <div class="field"><label>İl adı</label><input class="inp" id="pvName" value="${U.esc(p.name)}"></div>
      <div class="field"><label>Sahip</label>${countrySelect('pvOwner', p.owner)}</div>
      <div class="grid2">
        <div class="field"><label>Arazi</label><select class="inp" id="pvTerr">
          ${D.TERRAIN_KEYS.map(k => `<option value="${k}" ${p.terrain === k ? 'selected' : ''}>${D.TERRAIN[k].ic} ${D.TERRAIN[k].name}</option>`).join('')}</select></div>
        <div class="field"><label>Din</label><select class="inp" id="pvRel">
          ${D.RELIGION.map(r => `<option value="${r.id}" ${p.religion === r.id ? 'selected' : ''}>${r.ic} ${r.name}</option>`).join('')}</select></div>
      </div>
      <div class="field"><label>Nüfus</label><div class="rng-row">
        <input type="range" id="pvPop" min="0" max="500000" step="500" value="${p.pop}"><output>${U.fmt(p.pop)}</output></div></div>
      <div class="field"><label>Gelişmişlik</label><div class="rng-row">
        <input type="range" id="pvDev" min="0" max="10" value="${p.dev}"><output>${p.dev}</output></div></div>
      <div class="field"><label>Asker</label><div class="rng-row">
        <input type="range" id="pvTr" min="0" max="5000" step="5" value="${Math.min(5000, p.troops)}"><output>${p.troops}</output></div></div>
      <div class="field"><label>Kale seviyesi</label><div class="rng-row">
        <input type="range" id="pvFort" min="0" max="6" value="${p.fort}"><output>${p.fort}</output></div></div>
      <div class="field"><label>Huzursuzluk</label><div class="rng-row">
        <input type="range" id="pvUnr" min="0" max="9" step="0.5" value="${p.unrest}"><output>${p.unrest}</output></div></div>
      <div class="field"><label>Kaynak</label><select class="inp" id="pvRes">
        <option value="-1">— yok —</option>
        ${D.RESOURCE.map((r, i) => `<option value="${i}" ${p.resource === i ? 'selected' : ''}>${r.ic} ${r.name}</option>`).join('')}</select></div>
      <div class="field"><label>Yapılar</label><div class="grid2">
        ${D.BUILDING.map(b => `<button class="btn tiny ${p.buildings.indexOf(b.id) >= 0 ? 'warn' : ''}" data-pb="${b.id}">${b.ic} ${b.name}</button>`).join('')}
      </div></div>
      <div class="row wrap">
        <button class="btn tiny" id="pvCap">👑 Başkent yap</button>
        <button class="btn tiny" id="pvCenter">🎯 Ortala</button>
        <button class="btn tiny bad" id="pvWipe">🧹 Sıfırla</button>
      </div>`;
  }

  /* every real flag we ship, labelled with its country where we know one */
  let _flagOpts = null;
  function flagOptions(sel) {
    if (!_flagOpts) {
      const F = AOH.FLAGS;
      if (!F) { _flagOpts = []; }
      else {
        const label = {};
        const W = AOH.WORLD;
        if (W) for (const c of W.countries) { const a = F.a3[(c.a3 || '').toUpperCase()]; if (a) label[a] = c.n; }
        for (const n in F.byName) { const c = F.byName[n]; if (!label[c]) label[c] = n; }
        for (const n in F.era) { const c = F.era[n][0]; if (!label[c]) label[c] = n; }
        _flagOpts = Object.keys(F.svg).map(c => [c, label[c] || c.toUpperCase()])
          .sort((a, b) => a[1].localeCompare(b[1], 'tr'));
      }
    }
    return _flagOpts.map(([c, n]) =>
      `<option value="${c}" ${sel === c ? 'selected' : ''}>${U.esc(n)} (${c})</option>`).join('');
  }

  function tabCountry() {
    const list = g().G.countries;
    const c = list[S.editCountry] || list[0];
    if (!c) return `<div class="empty">Hiç ülke yok. Dünya sekmesinden ülke oluştur.</div>`;
    return `
      <div class="field"><label>Düzenlenen ülke</label>${countrySelect('ecSel', c.id)}</div>
      <div class="row" style="gap:9px;align-items:center;margin-bottom:9px">
        <div class="flag-chip" style="width:44px;height:30px;background:${g().flagCSS(c.flag)}"></div>
        <div class="grow"><b>${U.esc(c.name)}</b><div class="muted tiny">${c.provinces.length} il · ${c.alive ? 'aktif' : 'yıkılmış'}</div></div>
        <button class="btn tiny" id="ecFlag">🎲 Bayrak</button>
      </div>
      <div class="field"><label>Gerçek bayrak</label>
        <select class="inp" id="ecFlagPick">
          <option value="">— üretilmiş bayrak —</option>
          ${flagOptions(c.flag && c.flag.code)}
        </select></div>
      <div class="grid2">
        <div class="field"><label>Ad</label><input class="inp" id="ecName" value="${U.esc(c.name)}"></div>
        <div class="field"><label>Renk</label><input type="color" class="inp" id="ecCol" value="${c.col}"></div>
      </div>
      <div class="grid2">
        <div class="field"><label>Yönetim</label><select class="inp" id="ecIdeo">
          ${D.IDEOLOGY.map((i, n) => `<option value="${n}" ${c.ideology === n ? 'selected' : ''}>${i.ic} ${i.name}</option>`).join('')}</select></div>
        <div class="field"><label>Din</label><select class="inp" id="ecRel">
          ${D.RELIGION.map(r => `<option value="${r.id}" ${c.religion === r.id ? 'selected' : ''}>${r.ic} ${r.name}</option>`).join('')}</select></div>
      </div>
      <div class="field"><label>Yapay zekâ kişiliği</label><select class="inp" id="ecPer">
        ${D.PERSONALITY.map(p => `<option value="${p.id}" ${c.personality === p.id ? 'selected' : ''}>${p.name}</option>`).join('')}</select></div>
      <div class="field"><label>Altın</label><div class="rng-row">
        <input type="range" id="ecGold" min="0" max="200000" step="100" value="${Math.min(200000, Math.round(c.gold))}"><output>${U.fmt(c.gold)}</output></div></div>
      <div class="field"><label>İstikrar</label><div class="rng-row">
        <input type="range" id="ecStab" min="0" max="100" value="${Math.round(c.stability)}"><output>${Math.round(c.stability)}</output></div></div>
      <div class="field"><label>Teknoloji seviyeleri</label>
        ${D.TECH.map(t => `<div class="rng-row" style="margin-bottom:4px"><span style="width:74px" class="tiny">${t.ic} ${t.name}</span>
          <input type="range" data-tech="${t.id}" min="0" max="40" value="${c.tech[t.id]}"><output>${c.tech[t.id]}</output></div>`).join('')}
      </div>
      <div class="row wrap">
        <button class="btn tiny primary" id="ecPlay">🎮 Bu ülkeyi oyna</button>
        <button class="btn tiny" id="ecAI">${c.ai ? '🤖 YZ açık' : '🧍 YZ kapalı'}</button>
        <button class="btn tiny" id="ecGoto">🎯 Başkente git</button>
        <button class="btn tiny bad" id="ecKill">☠ Yok et</button>
      </div>`;
  }

  function tabRel() {
    const list = g().alive();
    if (list.length < 2) return `<div class="empty">En az iki ülke gerekli.</div>`;
    const a = S.relA, b = S.relB;
    const r = g().rel(a, b);
    return `
      <div class="grid2">
        <div class="field"><label>Ülke A</label>${countrySelect('rlA', a)}</div>
        <div class="field"><label>Ülke B</label>${countrySelect('rlB', b)}</div>
      </div>
      ${a === b ? '<div class="hint">Farklı iki ülke seç.</div>' : `
      <div class="card" style="margin-bottom:9px">
        <div class="kv"><span>Durum</span><b>${r.war ? '⚔ Savaş' : r.ally ? '🤝 İttifak' : '🕊 Barış'}</b></div>
        <div class="kv"><span>Ateşkes</span><b>${r.truce} tur</b></div>
      </div>
      <div class="field"><label>Görüş (${r.op.toFixed(0)})</label>
        <div class="rng-row"><input type="range" id="rlOp" min="-200" max="200" value="${Math.round(r.op)}"><output>${Math.round(r.op)}</output></div></div>
      <div class="row wrap" style="margin-bottom:10px">
        <button class="btn tiny bad" id="rlWar">⚔ Savaş başlat</button>
        <button class="btn tiny good" id="rlPeace">🕊 Barış yap</button>
        <button class="btn tiny" id="rlAlly">${r.ally ? '💔 İttifakı boz' : '🤝 İttifak kur'}</button>
        <button class="btn tiny warn" id="rlVassal">👑 B'yi A'ya tabi kıl</button>
        <button class="btn tiny bad" id="rlAnnex">🏴 A, B'yi ilhak etsin</button>
      </div>`}
      <div class="sec-t">Küresel</div>
      <div class="row wrap">
        <button class="btn tiny good" id="rlAllPeace">Herkes barışsın</button>
        <button class="btn tiny bad" id="rlAllWar">Herkes savaşsın</button>
        <button class="btn tiny" id="rlNoAlly">Tüm ittifakları boz</button>
        <button class="btn tiny" id="rlRandom">🎲 İlişkileri rastgele</button>
      </div>`;
  }

  function tabWorld() {
    const G = g().G;
    const land = G.provinces.filter(p => !p.sea).length;
    return `
      <div class="card" style="margin-bottom:10px">
        <div class="kv"><span>Toplam il</span><b>${G.provinces.length} (${land} kara)</b></div>
        <div class="kv"><span>Bölge</span><b>${G.regions.length}</b></div>
        <div class="kv"><span>Yaşayan devlet</span><b>${g().alive().length}</b></div>
        <div class="kv"><span>Harita tohumu</span><b>${G.seed}</b></div>
      </div>
      <div class="sec-t">Ülkeler</div>
      <div class="field"><label>Kaç yeni ülke oluşturulsun?</label>
        <div class="rng-row"><input type="range" id="wdN" min="1" max="80" value="12"><output>12</output></div></div>
      <div class="row wrap" style="margin-bottom:10px">
        <button class="btn tiny" id="wdSpawn">➕ Rastgele ülkeler kur</button>
        <button class="btn tiny" id="wdIndep">💥 Her il bağımsız</button>
        <button class="btn tiny bad" id="wdWipe">🧹 Tüm ülkeleri sil</button>
        <button class="btn tiny" id="wdShuffle">🔀 İlleri karıştır</button>
      </div>
      <div class="sec-t">Toplu Değerler</div>
      <div class="field"><label>Tüm illere asker</label>
        <div class="rng-row"><input type="range" id="wdTroops" min="0" max="500" step="5" value="0"><output>0</output></div>
        <button class="btn tiny full" id="wdSetTroops" style="margin-top:5px">Uygula</button></div>
      <div class="field"><label>Tüm illere kale seviyesi</label>
        <div class="rng-row"><input type="range" id="wdFort" min="0" max="6" value="0"><output>0</output></div>
        <button class="btn tiny full" id="wdSetFort" style="margin-top:5px">Uygula</button></div>
      <div class="field"><label>Nüfus çarpanı</label>
        <div class="rng-row"><input type="range" id="wdPop" min="0.1" max="10" step="0.1" value="1"><output>1.0×</output></div>
        <button class="btn tiny full" id="wdSetPop" style="margin-top:5px">Uygula</button></div>
      <div class="row wrap" style="margin-bottom:10px">
        <button class="btn tiny" id="wdMaxDev">🏗️ Tüm iller maks gelişmişlik</button>
        <button class="btn tiny" id="wdCalm">🕊️ Huzursuzluğu sıfırla</button>
        <button class="btn tiny" id="wdSameRel">🕊️ Dinleri devletle eşitle</button>
      </div>
      <div class="sec-t">Zaman</div>
      <div class="grid2">
        <div class="field"><label>Yıl</label><input class="inp" type="number" id="wdYear" value="${G.year}"></div>
        <div class="field"><label>Tur başına yıl</label><input class="inp" type="number" id="wdYpt" min="1" max="200" value="${G.ypt}"></div>
      </div>
      <button class="btn tiny full" id="wdTime">Zamanı uygula</button>
      <div class="sec-t" style="margin-top:12px">Yeni Dünya</div>
      <div class="hint">Yeni harita üretmek mevcut oyunu sıfırlar.</div>
      <button class="btn tiny full warn" id="wdRegen">🌍 Yeni harita üret…</button>`;
  }

  function tabScen() {
    const slots = [1, 2, 3, 4, 5].map(i => {
      const raw = localStorage.getItem('aoh_slot' + i);
      let info = 'boş';
      if (raw) { try { const d = JSON.parse(raw); info = (d.name || 'Kayıt') + ' · ' + U.year(d.year) + ' · tur ' + d.turn; } catch (e) { } }
      return `<div class="card" style="margin-bottom:6px"><div class="row">
        <b class="grow">Yuva ${i}</b><span class="muted tiny">${U.esc(info)}</span></div>
        <div class="row" style="margin-top:5px">
          <button class="btn tiny grow" data-save="${i}">💾 Kaydet</button>
          <button class="btn tiny grow" data-load="${i}" ${raw ? '' : 'disabled'}>📂 Yükle</button>
          <button class="btn tiny bad" data-del="${i}" ${raw ? '' : 'disabled'}>✕</button>
        </div></div>`;
    }).join('');
    return `
      <div class="field"><label>Senaryo adı</label><input class="inp" id="scName" value="${U.esc(g().G.scenName || 'Özel Senaryo')}"></div>
      ${slots}
      <div class="sec-t">Dışa / İçe Aktar</div>
      <div class="row wrap">
        <button class="btn tiny" id="scExport">📤 JSON kopyala</button>
        <button class="btn tiny" id="scDownload">⬇️ Dosya indir</button>
        <button class="btn tiny" id="scImport">📥 JSON yapıştır</button>
      </div>
      <textarea class="inp" id="scBox" rows="5" style="margin-top:8px;font-family:ui-monospace,monospace;font-size:10.5px" placeholder="Buraya senaryo JSON'u yapıştırıp 'JSON yapıştır' butonuna bas."></textarea>`;
  }

  /* ══════════ wiring ══════════ */
  function rangeSync(id, fmt) {
    const r = document.getElementById(id); if (!r) return;
    const o = r.parentElement.querySelector('output');
    const sync = () => { if (o) o.textContent = fmt ? fmt(r.value) : r.value; };
    r.addEventListener('input', sync); sync();
  }

  function wire() {
    const B = $('#sbBody');
    B.querySelectorAll('[data-tool]').forEach(b => b.onclick = () => { tool = b.dataset.tool; render(); });
    const sz = B.querySelector('#sbSize');
    if (sz) { rangeSync('sbSize'); sz.onchange = () => { brushSize = +sz.value; }; sz.oninput = () => { brushSize = +sz.value; sz.parentElement.querySelector('output').textContent = brushSize; }; }
    const tg = B.querySelector('#sbTarget'); if (tg) tg.onchange = () => { target = +tg.value; render(); };
    const nb = B.querySelector('#sbNewC'); if (nb) nb.onclick = newCountry;
    const pa = B.querySelector('#sbPlayAs'); if (pa) pa.onclick = () => {
      if (!g().G.countries[target]) return;
      g().G.countries.forEach(c => c.ai = true);
      g().G.playerId = target; g().G.countries[target].ai = false;
      AOH.UI.toast('Artık ' + g().G.countries[target].name + ' oynuyorsun', 'good'); AOH.UI.refresh();
    };
    const st = B.querySelector('#sbTerr'); if (st) st.onchange = () => S.brushTerrain = st.value;
    const str = B.querySelector('#sbTroops'); if (str) { rangeSync('sbTroops'); str.oninput = () => { S.brushTroops = +str.value; str.parentElement.querySelector('output').textContent = str.value; }; }
    const srl = B.querySelector('#sbRelig'); if (srl) srl.onchange = () => S.brushReligion = +srl.value;
    const seaT = B.querySelector('#sbSea');
    if (seaT) seaT.onclick = () => { S.paintSea = !S.paintSea; seaT.classList.toggle('on', S.paintSea); };

    /* province tab */
    const pid = g().G.selected >= 0 ? g().G.selected : S.lastProv;
    if (tab === 'prov' && pid >= 0 && g().P(pid)) {
      const p = g().P(pid);
      const edit = (fn) => { beginStroke(); fn(); endStroke(); g().computeAll(); AOH.Render.markDirty(); AOH.UI.refresh(); };
      const nameI = B.querySelector('#pvName'); if (nameI) nameI.onchange = () => edit(() => p.name = nameI.value);
      const ow = B.querySelector('#pvOwner'); if (ow) ow.onchange = () => edit(() => { g().setOwner(pid, +ow.value); postWorldOp(); });
      const te = B.querySelector('#pvTerr'); if (te) te.onchange = () => edit(() => p.terrain = te.value);
      const re = B.querySelector('#pvRel'); if (re) re.onchange = () => edit(() => p.religion = +re.value);
      const rs = B.querySelector('#pvRes'); if (rs) rs.onchange = () => edit(() => p.resource = +rs.value);
      [['pvPop', 'pop', v => U.fmt(v)], ['pvDev', 'dev'], ['pvTr', 'troops'], ['pvFort', 'fort'], ['pvUnr', 'unrest']]
        .forEach(([id, key, f]) => {
          const r = B.querySelector('#' + id); if (!r) return;
          const o = r.parentElement.querySelector('output');
          r.oninput = () => { p[key] = +r.value; o.textContent = f ? f(r.value) : r.value; AOH.Render.markDirty(); };
          r.onchange = () => edit(() => p[key] = +r.value);
        });
      B.querySelectorAll('[data-pb]').forEach(b => b.onclick = () => edit(() => {
        const i = p.buildings.indexOf(b.dataset.pb);
        if (i >= 0) p.buildings.splice(i, 1); else p.buildings.push(b.dataset.pb);
        render();
      }));
      const cap = B.querySelector('#pvCap'); if (cap) cap.onclick = () => edit(() => {
        if (p.owner >= 0) { g().C(p.owner).capital = pid; AOH.UI.toast('Başkent taşındı', 'good'); }
      });
      const ce = B.querySelector('#pvCenter'); if (ce) ce.onclick = () => AOH.Render.centerOn(pid);
      const wp = B.querySelector('#pvWipe'); if (wp) wp.onclick = () => edit(() => {
        p.troops = 0; p.fort = 0; p.unrest = 0; p.buildings = []; g().setOwner(pid, -1); render();
      });
    }

    /* country tab */
    if (tab === 'country') {
      const sel = B.querySelector('#ecSel');
      if (sel) sel.onchange = () => { S.editCountry = Math.max(0, +sel.value); render(); };
      const c = g().G.countries[S.editCountry];
      if (c) {
        const edit = fn => { beginStroke(); fn(); endStroke(); g().computeAll(); AOH.Render.markDirty(); AOH.UI.refresh(); };
        const n = B.querySelector('#ecName'); if (n) n.onchange = () => edit(() => { c.name = n.value; render(); });
        const col = B.querySelector('#ecCol'); if (col) col.oninput = () => { c.col = col.value; AOH.Render.markDirty(); };
        const id2 = B.querySelector('#ecIdeo'); if (id2) id2.onchange = () => edit(() => c.ideology = +id2.value);
        const rl = B.querySelector('#ecRel'); if (rl) rl.onchange = () => edit(() => c.religion = +rl.value);
        const pe = B.querySelector('#ecPer'); if (pe) pe.onchange = () => c.personality = pe.value;
        const gd = B.querySelector('#ecGold'); if (gd) { const o = gd.parentElement.querySelector('output'); gd.oninput = () => { c.gold = +gd.value; o.textContent = U.fmt(c.gold); AOH.UI.refresh(); }; }
        const sb = B.querySelector('#ecStab'); if (sb) { const o = sb.parentElement.querySelector('output'); sb.oninput = () => { c.stability = +sb.value; o.textContent = sb.value; AOH.UI.refresh(); }; }
        B.querySelectorAll('[data-tech]').forEach(r => {
          const o = r.parentElement.querySelector('output');
          r.oninput = () => { c.tech[r.dataset.tech] = +r.value; o.textContent = r.value; g().computeAll(); AOH.UI.refresh(); };
        });
        const fl = B.querySelector('#ecFlag'); if (fl) fl.onclick = () => edit(() => { c.flag = g().makeFlag(g().G.rng, c.col); render(); });
        const fp = B.querySelector('#ecFlagPick');
        if (fp) fp.onchange = () => edit(() => {
          c.flag = fp.value ? { code: fp.value } : g().makeFlag(g().G.rng, c.col);
          render();
        });
        const pl = B.querySelector('#ecPlay'); if (pl) pl.onclick = () => {
          g().G.countries.forEach(x => x.ai = true);
          g().G.playerId = c.id; c.ai = false; AOH.UI.toast('Artık ' + c.name + ' oynuyorsun', 'good'); AOH.UI.refresh(); render();
        };
        const ai = B.querySelector('#ecAI'); if (ai) ai.onclick = () => { c.ai = !c.ai; render(); };
        const go = B.querySelector('#ecGoto'); if (go) go.onclick = () => { if (c.capital >= 0) AOH.Render.centerOn(c.capital); };
        const kl = B.querySelector('#ecKill'); if (kl) kl.onclick = () => edit(() => {
          for (const p of c.provinces.slice()) g().setOwner(p, -1);
          c.alive = false; c.capital = -1; postWorldOp();
        });
      }
    }

    /* relations tab */
    if (tab === 'rel') {
      const A = B.querySelector('#rlA'), Bs = B.querySelector('#rlB');
      if (A) A.onchange = () => { S.relA = +A.value; render(); };
      if (Bs) Bs.onchange = () => { S.relB = +Bs.value; render(); };
      const a = S.relA, b = S.relB;
      const op = B.querySelector('#rlOp');
      if (op) { const o = op.parentElement.querySelector('output'); op.oninput = () => { g().rel(a, b).op = +op.value; o.textContent = op.value; }; }
      const act = (id, fn) => { const e = B.querySelector('#' + id); if (e) e.onclick = () => { beginStroke(); fn(); endStroke(); postWorldOp(); }; };
      act('rlWar', () => g().declareWar(a, b, true));
      act('rlPeace', () => { g().rel(a, b).war = false; g().rel(a, b).truce = 0; });
      act('rlAlly', () => g().setAlly(a, b, !g().rel(a, b).ally));
      act('rlVassal', () => g().vassalize(a, b));
      act('rlAnnex', () => g().annexAll(a, b));
      act('rlAllPeace', () => { for (const k in g().REL) { g().REL[k].war = false; } AOH.UI.toast('Dünya barışı', 'good'); });
      act('rlAllWar', () => {
        const L = g().alive();
        for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) g().rel(L[i].id, L[j].id).war = true;
        AOH.UI.toast('Herkes herkese savaş açtı', 'bad');
      });
      act('rlNoAlly', () => { for (const k in g().REL) g().REL[k].ally = false; });
      act('rlRandom', () => { for (const k in g().REL) g().REL[k].op = g().G.rng.int(-150, 150); });
    }

    /* world tab */
    if (tab === 'world') {
      ['wdN', 'wdTroops', 'wdFort'].forEach(id => rangeSync(id));
      rangeSync('wdPop', v => (+v).toFixed(1) + '×');
      const on = (id, fn) => { const e = B.querySelector('#' + id); if (e) e.onclick = fn; };
      on('wdSpawn', () => { beginStroke(); spawnRandom(+B.querySelector('#wdN').value); endStroke(); });
      on('wdIndep', () => { beginStroke(); makeAllIndependent(); endStroke(); });
      on('wdWipe', () => {
        beginStroke();
        for (const c of g().G.countries) { for (const p of c.provinces.slice()) g().setOwner(p, -1); c.alive = false; }
        endStroke(); postWorldOp(); AOH.UI.toast('Tüm ülkeler silindi', 'bad');
      });
      on('wdShuffle', () => {
        beginStroke();
        const live = g().alive(); if (!live.length) return;
        for (const p of g().G.provinces) if (!p.sea && p.owner >= 0) g().setOwner(p.id, g().G.rng.pick(live).id);
        endStroke(); postWorldOp();
      });
      on('wdSetTroops', () => {
        beginStroke(); const v = +B.querySelector('#wdTroops').value;
        for (const p of g().G.provinces) if (!p.sea) p.troops = v;
        endStroke(); postWorldOp();
      });
      on('wdSetFort', () => {
        beginStroke(); const v = +B.querySelector('#wdFort').value;
        for (const p of g().G.provinces) if (!p.sea) p.fort = v;
        endStroke(); postWorldOp();
      });
      on('wdSetPop', () => {
        beginStroke(); const v = +B.querySelector('#wdPop').value;
        for (const p of g().G.provinces) p.pop = Math.round(p.pop * v);
        endStroke(); postWorldOp();
      });
      on('wdMaxDev', () => { beginStroke(); for (const p of g().G.provinces) if (!p.sea) p.dev = 10; endStroke(); postWorldOp(); });
      on('wdCalm', () => { beginStroke(); for (const p of g().G.provinces) p.unrest = 0; endStroke(); postWorldOp(); });
      on('wdSameRel', () => {
        beginStroke();
        for (const p of g().G.provinces) if (p.owner >= 0) p.religion = g().C(p.owner).religion;
        endStroke(); postWorldOp();
      });
      on('wdTime', () => {
        g().G.year = +B.querySelector('#wdYear').value || 0;
        g().G.ypt = Math.max(1, +B.querySelector('#wdYpt').value || 1);
        AOH.UI.refresh(); AOH.UI.toast('Zaman güncellendi');
      });
      on('wdRegen', () => AOH.Main.openMenu(true, 'new'));
    }

    /* scenario tab */
    if (tab === 'scen') {
      const nm = B.querySelector('#scName');
      if (nm) nm.onchange = () => g().G.scenName = nm.value;
      B.querySelectorAll('[data-save]').forEach(b => b.onclick = () => {
        const data = JSON.parse(g().serialize());
        data.name = (B.querySelector('#scName') || {}).value || 'Özel Senaryo';
        try { localStorage.setItem('aoh_slot' + b.dataset.save, JSON.stringify(data)); AOH.UI.toast('Kaydedildi', 'good'); }
        catch (e) { AOH.UI.toast('Kayıt başarısız (depolama dolu)', 'bad'); }
        render();
      });
      B.querySelectorAll('[data-load]').forEach(b => b.onclick = () => {
        const raw = localStorage.getItem('aoh_slot' + b.dataset.load);
        if (raw) AOH.Main.loadSave(raw);
      });
      B.querySelectorAll('[data-del]').forEach(b => b.onclick = () => {
        localStorage.removeItem('aoh_slot' + b.dataset.del); render();
      });
      const ex = B.querySelector('#scExport');
      if (ex) ex.onclick = () => {
        const s = g().serialize();
        B.querySelector('#scBox').value = s;
        if (navigator.clipboard) navigator.clipboard.writeText(s).then(
          () => AOH.UI.toast('Panoya kopyalandı', 'good'), () => AOH.UI.toast('Metin kutusuna yazıldı'));
        else AOH.UI.toast('Metin kutusuna yazıldı');
      };
      const dl = B.querySelector('#scDownload');
      if (dl) dl.onclick = () => {
        const blob = new Blob([g().serialize()], { type: 'application/json' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'aoh-senaryo-' + Date.now() + '.json';
        a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      };
      const im = B.querySelector('#scImport');
      if (im) im.onclick = () => {
        const v = B.querySelector('#scBox').value.trim();
        if (!v) return AOH.UI.toast('Metin kutusu boş', 'bad');
        AOH.Main.loadSave(v);
      };
    }
  }

  /* ══════════ world operations ══════════ */
  function newCountry(atProvince) {
    const G = g().G, rng = G.rng;
    const col = U.hsl(rng.range(0, 360), rng.range(45, 78), rng.range(40, 62));
    const c = {
      id: G.countries.length, name: G.map.namer.unique(2), col, alive: true, ai: true,
      capital: -1, gold: 1000, ideology: rng.int(0, D.IDEOLOGY.length - 1),
      religion: rng.int(0, D.RELIGION.length - 1), personality: rng.pick(D.PERSONALITY).id,
      tech: { admin: 3, economy: 3, military: 3, naval: 2 },
      research: { admin: 0, economy: 0, military: 0, naval: 0 },
      stability: 50, warExh: 0, provinces: [], score: 0, formed: [],
      flag: g().makeFlag(rng, col), title: 'Devleti'
    };
    G.countries.push(c);
    if (typeof atProvince === 'number' && atProvince >= 0) g().setOwner(atProvince, c.id);
    target = c.id; S.editCountry = c.id;
    g().computeAll(); AOH.UI.refresh(); render();
    AOH.UI.toast('Yeni ülke: ' + c.name, 'good');
    return c;
  }

  function spawnRandom(n) {
    const G = g().G, rng = G.rng;
    const free = G.provinces.filter(p => !p.sea && p.owner < 0);
    const pool = free.length >= n ? free : G.provinces.filter(p => !p.sea);
    if (!pool.length) return;
    rng.shuffle(pool);
    const created = [];
    for (let i = 0; i < n && i < pool.length; i++) created.push(newCountry(pool[i].id));
    // grow them a bit
    const frontier = created.map(c => c.provinces.slice());
    for (let step = 0; step < 8; step++) {
      created.forEach((c, i) => {
        const f = frontier[i]; if (!f.length) return;
        const from = f[Math.floor(rng.next() * f.length)];
        for (const nb of g().P(from).neighbors) {
          const p = g().P(nb);
          if (!p.sea && p.owner < 0) { g().setOwner(nb, c.id); f.push(nb); break; }
        }
      });
    }
    postWorldOp();
    AOH.UI.toast(n + ' ülke kuruldu', 'good');
  }

  function makeAllIndependent() {
    const G = g().G;
    for (const c of G.countries) { c.provinces = []; c.alive = false; c.capital = -1; }
    for (const p of G.provinces) p.owner = -1;
    const land = G.provinces.filter(p => !p.sea);
    for (const p of land) { const c = newCountry(); g().setOwner(p.id, c.id); c.capital = p.id; }
    postWorldOp();
    AOH.UI.toast(land.length + ' bağımsız devlet', 'good');
  }

  return { toggle, show, close, isOpen, painting, paintAt, handleClick, render, endStroke,
           undo, redo, newCountry, spawnRandom, pushUndo };
})();
