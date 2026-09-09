/* Sandbox / world editor: brushes, province & country editors, relations, world ops, scenarios */
AOH.Sandbox = (function () {
  const U = AOH.util, D = AOH.D;
  const g = () => AOH.Game;
  const $ = s => document.querySelector(s);
  let open = false, tab = 'brush';
  let tool = 'paint', brushSize = 0, target = 0, filter = '';
  let undoStack = [], redoStack = [], snapPending = false;

  const S = {                     // live editor state
    lastProv: -1, editCountry: 0, relA: 0, relB: 1, paintSea: false,
    sel: new Set(), search: ''
  };

  /* ══════════ undo ══════════ */
  function snapshot() {
    const G = g().G;
    return {
      prov: G.provinces.map(p => [p.owner, p.troops, p.fort, p.dev, p.pop, p.religion, p.unrest,
        p.terrain, p.resource, p.name, p.buildings.join('|'), p.waste ? 1 : 0]),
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
      p.waste = !!d[11];          // must land before setOwner: wasteland refuses owners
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
  const painting = () => open && (tab === 'brush' || tab === 'sel') &&
    ['paint', 'erase', 'terrain', 'troops', 'religion', 'waste', 'select'].includes(tool);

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
        case 'waste':
          if (p.sea) break;
          p.waste = true; p.troops = 0; p.buildings = []; g().setOwner(id, -1);
          break;
        case 'select': if (!p.sea || S.paintSea) S.sel.add(id); break;
      }
    }
    // dead countries revive / die
    for (const c of G.countries) {
      if (c.provinces.length && !c.alive) c.alive = true;
      if (!c.provinces.length && c.alive) { c.alive = false; c.capital = -1; }
      if (c.alive && (c.capital < 0 || g().P(c.capital).owner !== c.id)) c.capital = c.provinces[0];
    }
    if (tool === 'select') showSel();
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
    if (tool === 'select') {
      if (S.sel.has(pid)) S.sel.delete(pid); else S.sel.add(pid);
      showSel(); render(); return true;
    }
    if (tab === 'prov' || tab === 'sel') { g().G.selected = pid; S.lastProv = pid; render(); AOH.UI.refresh(); return true; }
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
    ['brush', '🖌️ Fırça'], ['sel', '🎯 Seçim'], ['prov', '📍 İl'], ['country', '🏛️ Ülke'],
    ['rel', '🤝 İlişki'], ['world', '🌍 Dünya'], ['scen', '💾 Senaryo']
  ];

  /* ══════════ selection ══════════ */
  function showSel() {
    AOH.Render.setHighlight(S.sel.size ? { provs: S.sel, col: 'rgba(90,169,230,.55)' } : null);
  }
  function selAdd(ids) { for (const i of ids) S.sel.add(i); showSel(); }
  function selDel(ids) { for (const i of ids) S.sel.delete(i); showSel(); }
  function selGrow() {
    const add = [];
    for (const id of S.sel) for (const n of g().P(id).neighbors) if (!S.sel.has(n)) add.push(n);
    selAdd(add);
  }
  function selShrink() {
    const drop = [];
    for (const id of S.sel) if (g().P(id).neighbors.some(n => !S.sel.has(n))) drop.push(id);
    selDel(drop);
  }
  function selEdit(fn) {
    if (!S.sel.size) return AOH.UI.toast('Önce il seç', 'bad');
    beginStroke();
    for (const id of S.sel) fn(g().P(id), id);
    endStroke();
    postWorldOp();
  }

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
    body.innerHTML = ({ brush: tabBrush, sel: tabSel, prov: tabProv, country: tabCountry,
      rel: tabRel, world: tabWorld, scen: tabScen }[tab])();
    wire();
    $('#sbFoot').innerHTML = `<div class="row"><span class="muted tiny grow">
      ${undoStack.length} geri · ${redoStack.length} ileri${S.sel.size ? ' · ' + S.sel.size + ' seçili' : ''}</span>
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
      ['terrain', '⛰️', 'Arazi'], ['troops', '⚔️', 'Asker'], ['religion', '🕊️', 'Din'],
      ['waste', '🪨', 'Çorak'], ['select', '🎯', 'Seç']
    ];
    const tgt = g().G.countries[target];
    return `
      <div class="hint">Bir araç seç, haritada sürükleyerek boya. Fırça boyutu komşu halkalarını da kapsar.</div>
      <div class="field"><label>Araç</label>
        <div class="tools-grid">${T.map(t => `<button class="tgb ${tool === t[0] ? 'on' : ''}" data-tool="${t[0]}">${t[1]}<span>${t[2]}</span></button>`).join('')}</div>
      </div>
      ${searchBox()}
      <div class="field"><label>Fırça boyutu (komşu halkası)</label>
        <div class="rng-row"><input type="range" id="sbSize" min="0" max="5" value="${brushSize}"><output>${brushSize}</output></div></div>

      ${['paint', 'fillRegion', 'fillCont', 'fillCountry'].includes(tool) ? `
      <div class="field"><label>Hedef ülke</label>
        ${countrySelect('sbTarget', target)}
        <div class="row" style="margin-top:6px">
          <button class="btn tiny grow" id="sbNewC">➕ Medeniyet oluştur…</button>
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

      ${tool === 'waste' ? `<div class="hint danger">Çorak arazi kimseye ait olamaz ve ordular içinden geçemez.
        Kaldırmak için Seçim sekmesindeki “Çorak kaldır”ı kullan.</div>` : ''}
      ${tool === 'select' ? `<div class="hint">Sürükleyerek il seç, tek tıkla ekle/çıkar.
        Seçtiklerini <b>Seçim</b> sekmesinden topluca düzenle. Şu an <b>${S.sel.size}</b> il seçili.</div>` : ''}

      ${tool === 'religion' ? `<div class="field"><label>Din</label>
        <select class="inp" id="sbRelig">${D.RELIGION.map(r => `<option value="${r.id}" ${S.brushReligion === r.id ? 'selected' : ''}>${r.ic} ${r.name}</option>`).join('')}</select></div>` : ''}
    `;
  }

  function searchBox() {
    const q = (S.search || '').trim().toLocaleLowerCase('tr');
    let rows = '';
    if (q.length >= 2) {
      const hits = [];
      for (const p of g().G.provinces) {
        if (p.sea) continue;
        const n = p.name.toLocaleLowerCase('tr');
        const at = n.indexOf(q);
        if (at < 0) continue;
        hits.push({ p, rank: n === q ? 0 : at === 0 ? 1 : 2, at });
        if (hits.length >= 400) break;
      }
      hits.sort((a, b) => a.rank - b.rank || a.at - b.at || a.p.name.length - b.p.name.length);
      hits.length = Math.min(hits.length, 24);
      rows = hits.length
        ? hits.map(({ p }) => `<div class="list-row" data-find="${p.id}">
            <span class="dot" style="background:${p.owner >= 0 ? g().C(p.owner).col : '#5d6a72'}"></span>
            <span class="nm">${U.esc(p.name)}</span>
            <span class="muted tiny">${p.owner >= 0 ? U.esc(g().C(p.owner).name) : 'sahipsiz'}</span></div>`).join('')
        : '<div class="empty">Sonuç yok</div>';
    }
    return `<div class="field"><label>İl ara</label>
      <input class="inp" id="sbFind" value="${U.esc(S.search || '')}" placeholder="en az 2 harf…" autocomplete="off">
      ${rows ? `<div style="max-height:190px;overflow-y:auto;margin-top:5px">${rows}</div>` : ''}</div>`;
  }

  function tabSel() {
    const n = S.sel.size;
    const list = [...S.sel];
    const owners = new Map();
    let pop = 0, troops = 0;
    for (const id of list) {
      const p = g().P(id);
      owners.set(p.owner, (owners.get(p.owner) || 0) + 1);
      pop += p.pop; troops += p.troops;
    }
    return `
      <div class="hint">Fırça sekmesindeki <b>🎯 Seç</b> aracıyla haritadan il topla, sonra hepsini
        tek seferde düzenle.</div>
      <div class="card" style="margin-bottom:9px">
        <div class="kv"><span>Seçili il</span><b>${n}</b></div>
        <div class="kv"><span>Toplam nüfus</span><b>${U.fmt(pop)}</b></div>
        <div class="kv"><span>Toplam asker</span><b>${U.fmt(troops)}</b></div>
        <div class="kv"><span>Farklı sahip</span><b>${owners.size}</b></div>
      </div>
      <div class="sec-t">Seçimi Değiştir</div>
      <div class="row wrap" style="margin-bottom:10px">
        <button class="btn tiny" id="slAll">Ülkenin tamamı</button>
        <button class="btn tiny" id="slRegion">Bölgenin tamamı</button>
        <button class="btn tiny" id="slCont">Kıtanın tamamı</button>
        <button class="btn tiny" id="slGrow">➕ Genişlet</button>
        <button class="btn tiny" id="slShrink">➖ Daralt</button>
        <button class="btn tiny" id="slInvert">Tersine çevir</button>
        <button class="btn tiny" id="slCenter">🎯 Ortala</button>
        <button class="btn tiny bad" id="slClear">Temizle</button>
      </div>
      ${!n ? '' : `
      <div class="sec-t">Toplu Düzenleme</div>
      <div class="field"><label>Sahip</label>${countrySelect('slOwner', -1)}
        <button class="btn tiny full" id="slSetOwner" style="margin-top:5px">Seçili illeri bu ülkeye ver</button></div>
      <div class="grid2">
        <div class="field"><label>Arazi</label><select class="inp" id="slTerr">
          <option value="">— değiştirme —</option>
          ${D.TERRAIN_KEYS.map(k => `<option value="${k}">${D.TERRAIN[k].ic} ${D.TERRAIN[k].name}</option>`).join('')}</select></div>
        <div class="field"><label>Din</label><select class="inp" id="slRel">
          <option value="">— değiştirme —</option>
          ${D.RELIGION.map(r => `<option value="${r.id}">${r.ic} ${r.name}</option>`).join('')}</select></div>
      </div>
      <button class="btn tiny full" id="slApplyTR" style="margin-bottom:9px">Arazi / dini uygula</button>
      <div class="field"><label>Asker</label><div class="rng-row">
        <input type="range" id="slTroops" min="0" max="2000" step="10" value="0"><output>0</output></div></div>
      <div class="field"><label>Kale</label><div class="rng-row">
        <input type="range" id="slFort" min="0" max="6" value="0"><output>0</output></div></div>
      <div class="field"><label>Gelişmişlik</label><div class="rng-row">
        <input type="range" id="slDev" min="0" max="10" value="5"><output>5</output></div></div>
      <div class="field"><label>Nüfus çarpanı</label><div class="rng-row">
        <input type="range" id="slPop" min="0.1" max="10" step="0.1" value="1"><output>1.0×</output></div></div>
      <div class="row wrap" style="margin-bottom:10px">
        <button class="btn tiny" id="slApplyTroops">Askeri uygula</button>
        <button class="btn tiny" id="slApplyFort">Kaleyi uygula</button>
        <button class="btn tiny" id="slApplyDev">Gelişmişliği uygula</button>
        <button class="btn tiny" id="slApplyPop">Nüfusu çarp</button>
      </div>
      <div class="field"><label>Yapılar</label><div class="grid2">
        ${D.BUILDING.map(b => `<button class="btn tiny" data-slb="${b.id}">${b.ic} ${b.name}</button>`).join('')}
      </div><div class="muted tiny" style="margin-top:4px">Tıklamak seçili illerin hepsine ekler, tekrar tıklamak kaldırır.</div></div>
      <div class="sec-t">Özel</div>
      <div class="row wrap" style="margin-bottom:8px">
        <button class="btn tiny good" id="slAlly">🤝 Sahipleri ittifak yap</button>
        <button class="btn tiny bad" id="slWar">⚔ Sahipleri savaştır</button>
        <button class="btn tiny" id="slPeace">🕊 Sahipleri barıştır</button>
      </div>
      <div class="row wrap">
        <button class="btn tiny warn" id="slWaste">🪨 Çorak yap</button>
        <button class="btn tiny" id="slUnwaste">🌱 Çorak kaldır</button>
        <button class="btn tiny bad" id="slClearOwner">🏳️ Sahipsiz yap</button>
        <button class="btn tiny good" id="slRelease">🏴 Yeni ülke olarak serbest bırak</button>
      </div>`}`;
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
        <button class="btn tiny ${p.waste ? 'warn' : ''}" id="pvWaste">🪨 ${p.waste ? 'Çorak (açık)' : 'Çorak yap'}</button>
        <button class="btn tiny" id="pvSel">🎯 Seçime ekle</button>
        <button class="btn tiny bad" id="pvWipe">🧹 Sıfırla</button>
      </div>`;
  }

  /* ══════════ flag designer ══════════ */
  const FLAG_KINDS = [
    ['bars-h', 'Yatay'], ['bars-v', 'Dikey'], ['triband-h', 'Üç yatay'], ['triband-v', 'Üç dikey'],
    ['cross', 'Haç'], ['nordic', 'İskandinav'], ['saltire', 'Çapraz haç'], ['diag', 'Köşegen'],
    ['canton', 'Köşe'], ['quarters', 'Dörtlü'], ['stripes', 'Şeritli'], ['border', 'Çerçeve'],
    ['triangle', 'Üçgen'], ['circle', 'Daire'], ['sun', 'Güneş'], ['halfmoon', 'Hilal']
  ];
  const DEF_A = '#c0392b', DEF_B = '#ecf0f1', DEF_C = '#f1c40f';
  const swatch = f => ({ kind: f.kind || 'bars-h', a: f.a || DEF_A, b: f.b || DEF_B, c: f.c || DEF_C });

  function flagEditor(f, pre) {
    f = f || {};
    return `
      <div class="row" style="gap:10px;align-items:center;margin-bottom:8px">
        <div id="${pre}Prev" style="width:78px;height:56px;border-radius:4px;flex:none;
          border:1px solid rgba(0,0,0,.55);box-shadow:0 2px 8px rgba(0,0,0,.4);background:${g().flagCSS(f)}"></div>
        <div class="grow"><div class="field" style="margin:0"><label>Hazır gerçek bayrak</label>
          <select class="inp" id="${pre}Real"><option value="">— kendi tasarımın —</option>${flagOptions(f.code)}</select>
        </div></div>
      </div>
      <div class="field"><label>Desen</label>
        <div class="tools-grid" id="${pre}Kinds">${FLAG_KINDS.map(([k, n]) =>
          `<button class="tgb ${!f.code && (f.kind || 'bars-h') === k ? 'on' : ''}" data-kind="${k}" title="${n}"
             style="padding:0;height:42px;overflow:hidden;background:${g().flagCSS(Object.assign(swatch(f), { kind: k }))}"></button>`).join('')}
        </div></div>
      <div class="grid3">
        <div class="field"><label>Ana</label><input type="color" class="inp" id="${pre}A" value="${f.a || DEF_A}"></div>
        <div class="field"><label>İkinci</label><input type="color" class="inp" id="${pre}B" value="${f.b || DEF_B}"></div>
        <div class="field"><label>Vurgu</label><input type="color" class="inp" id="${pre}C" value="${f.c || DEF_C}"></div>
      </div>
      <button class="btn tiny full" id="${pre}Dice">🎲 Rastgele tasarla</button>`;
  }

  /* Repaints in place: a full re-render would steal focus from the colour inputs. */
  function wireFlagEditor(root, pre, get, set, after) {
    const prev = root.querySelector('#' + pre + 'Prev');
    const real = root.querySelector('#' + pre + 'Real');
    const paint = () => {
      const f = get();
      if (prev) prev.style.background = g().flagCSS(f);
      root.querySelectorAll('#' + pre + 'Kinds [data-kind]').forEach(b => {
        b.style.background = g().flagCSS(Object.assign(swatch(f), { kind: b.dataset.kind }));
        b.classList.toggle('on', !f.code && (f.kind || 'bars-h') === b.dataset.kind);
      });
      if (after) after();
    };
    if (real) real.onchange = () => {
      set(real.value ? { code: real.value } : swatch(get()));
      paint();
    };
    root.querySelectorAll('#' + pre + 'Kinds [data-kind]').forEach(b => b.onclick = () => {
      set(Object.assign(swatch(get()), { kind: b.dataset.kind }));
      if (real) real.value = '';
      paint();
    });
    ['A', 'B', 'C'].forEach(k => {
      const e = root.querySelector('#' + pre + k);
      if (!e) return;
      e.oninput = () => {
        const nf = swatch(get());
        nf[k.toLowerCase()] = e.value;
        set(nf);
        if (real) real.value = '';
        paint();
      };
    });
    const dice = root.querySelector('#' + pre + 'Dice');
    if (dice) dice.onclick = () => {
      set(g().makeFlag(g().G.rng || AOH.RNG(Date.now() & 0xffff), U.hsl(Math.random() * 360, 62, 50)));
      if (real) real.value = '';
      paint();
    };
    return paint;
  }

  /* ══════════ country creator ══════════ */
  function openCreator(atProvince) {
    const rng = g().G.rng || AOH.RNG(Date.now() & 0xffff);
    const draft = {
      name: g().G.map && g().G.map.namer ? g().G.map.namer.unique(2) : 'Yeni Devlet',
      col: U.hsl(rng.range(0, 360), rng.range(48, 76), rng.range(42, 60)),
      ideology: 2, religion: 0, personality: 'balanced', tech: 4, gold: 1000, flag: null
    };
    draft.flag = g().makeFlag(rng, draft.col);
    AOH.UI.modal({
      title: '➕ Yeni Medeniyet',
      body: `
        <div class="grid2">
          <div class="field"><label>Ad</label><input class="inp" id="ncName" value="${U.esc(draft.name)}"></div>
          <div class="field"><label>Harita rengi</label><input type="color" class="inp" id="ncCol" value="${draft.col}"></div>
        </div>
        <div class="sec-t">Bayrak</div>
        ${flagEditor(draft.flag, 'nc')}
        <div class="sec-t" style="margin-top:12px">Kimlik</div>
        <div class="grid2">
          <div class="field"><label>Yönetim</label><select class="inp" id="ncIdeo">
            ${D.IDEOLOGY.map((i, n) => `<option value="${n}" ${n === draft.ideology ? 'selected' : ''}>${i.ic} ${i.name}</option>`).join('')}</select></div>
          <div class="field"><label>Din</label><select class="inp" id="ncRel">
            ${D.RELIGION.map(r => `<option value="${r.id}">${r.ic} ${r.name}</option>`).join('')}</select></div>
        </div>
        <div class="field"><label>Yapay zekâ kişiliği</label><select class="inp" id="ncPer">
          ${D.PERSONALITY.map(x => `<option value="${x.id}" ${x.id === draft.personality ? 'selected' : ''}>${x.name}</option>`).join('')}</select></div>
        <div class="grid2">
          <div class="field"><label>Teknoloji <output id="ncTechO">4</output></label>
            <input type="range" id="ncTech" min="0" max="30" value="4"></div>
          <div class="field"><label>Başlangıç altını <output id="ncGoldO">1.000</output></label>
            <input type="range" id="ncGold" min="0" max="50000" step="250" value="1000"></div>
        </div>
        <div class="hint">Kurduktan sonra fırça hedefi otomatik bu ülkeye geçer — haritayı boyamaya başlayabilirsin.</div>`,
      actions: [
        { label: 'Vazgeç', cls: 'btn', fn: () => { } },
        { label: 'Kur', cls: 'gold-btn', fn: () => {
            beginStroke();
            const c = newCountry(atProvince, draft);
            endStroke();
            tab = 'brush'; tool = 'paint';
            render();
            AOH.UI.toast(c.name + ' kuruldu — haritayı boyamaya başla', 'good');
          } }
      ],
      onOpen: () => {
        const box = document.getElementById('modalBox');
        const nm = box.querySelector('#ncName'); nm.oninput = () => draft.name = nm.value;
        const col = box.querySelector('#ncCol');
        col.oninput = () => { draft.col = col.value; };
        box.querySelector('#ncIdeo').onchange = e => draft.ideology = +e.target.value;
        box.querySelector('#ncRel').onchange = e => draft.religion = +e.target.value;
        box.querySelector('#ncPer').onchange = e => draft.personality = e.target.value;
        const t = box.querySelector('#ncTech'), to = box.querySelector('#ncTechO');
        t.oninput = () => { draft.tech = +t.value; to.textContent = t.value; };
        const gd = box.querySelector('#ncGold'), go = box.querySelector('#ncGoldO');
        gd.oninput = () => { draft.gold = +gd.value; go.textContent = U.fmt(+gd.value); };
        wireFlagEditor(box, 'nc', () => draft.flag, f => draft.flag = f);
      }
    });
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
        _flagOpts = Object.keys(F.idx).map(c => [c, label[c] || c.toUpperCase()])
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
        <div class="grow"><b>${U.esc(c.name)}</b><div class="muted tiny">${c.provinces.length} il · ${c.alive ? 'aktif' : 'yıkılmış'}</div></div>
        <button class="btn tiny good" id="ecNew">➕ Yeni medeniyet</button>
      </div>
      <div class="sec-t">Bayrak</div>
      ${flagEditor(c.flag || {}, 'ec')}
      <div class="sec-t" style="margin-top:12px">Kimlik</div>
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
      <div class="row wrap" style="margin-bottom:10px">
        <button class="btn tiny primary" id="ecPlay">🎮 Bu ülkeyi oyna</button>
        <button class="btn tiny" id="ecAI">${c.ai ? '🤖 YZ açık' : '🧍 YZ kapalı'}</button>
        <button class="btn tiny" id="ecGoto">🎯 Başkente git</button>
        <button class="btn tiny" id="ecSel">🎯 İllerini seç</button>
        <button class="btn tiny" id="ecRand">🎲 Kimliği rastgele</button>
        <button class="btn tiny bad" id="ecKill">☠ Yok et</button>
      </div>
      ${regionsOf(c).length > 1 ? `<div class="sec-t">Ulus Serbest Bırak</div>
        <div class="field"><label>Bölge</label><select class="inp" id="ecRegion">
          ${regionsOf(c).map(r => `<option value="${r.id}">${U.esc(r.name)} — ${r.n} il</option>`).join('')}</select></div>
        <button class="btn tiny full warn" id="ecRelease">🏴 Bu bölgeyi bağımsız devlet yap</button>` : ''}`;
  }

  /* sub-regions this country holds, used by the release-nation tool */
  function regionsOf(c) {
    const m = new Map();
    for (const pid of c.provinces) {
      const p = g().P(pid);
      if (p.sea || p.region < 0) continue;
      m.set(p.region, (m.get(p.region) || 0) + 1);
    }
    return [...m.entries()].map(([id, n]) => ({ id, n, name: (g().G.regions[id] || {}).name || ('Bölge ' + id) }))
      .sort((a, b) => b.n - a.n);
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
    const nb = B.querySelector('#sbNewC'); if (nb) nb.onclick = () => openCreator();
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

    /* search box (brush + province tabs) */
    const find = B.querySelector('#sbFind');
    if (find) {
      find.oninput = () => {
        S.search = find.value;
        clearTimeout(find._t);
        find._t = setTimeout(() => { render(); const f = $('#sbFind'); if (f) { f.focus(); f.selectionStart = f.value.length; } }, 220);
      };
      B.querySelectorAll('[data-find]').forEach(b => b.onclick = () => {
        const id = +b.dataset.find;
        g().G.selected = id; S.lastProv = id;
        AOH.Render.centerOn(id); AOH.UI.refresh(); render();
      });
    }

    /* selection tab */
    if (tab === 'sel') {
      const on = (id, fn) => { const e = B.querySelector('#' + id); if (e) e.onclick = fn; };
      const cur = () => g().G.selected >= 0 ? g().P(g().G.selected) : (S.lastProv >= 0 ? g().P(S.lastProv) : null);
      on('slAll', () => { const p = cur(); if (!p || p.owner < 0) return AOH.UI.toast('Önce bir ülkenin ilini seç', 'bad');
        selAdd(g().C(p.owner).provinces); render(); });
      on('slRegion', () => { const p = cur(); if (!p || p.region < 0) return AOH.UI.toast('Bölge yok', 'bad');
        selAdd(g().G.regions[p.region].provinces); render(); });
      on('slCont', () => { const p = cur(); if (!p) return;
        selAdd(g().G.provinces.filter(q => !q.sea && q.continent === p.continent).map(q => q.id)); render(); });
      on('slGrow', () => { selGrow(); render(); });
      on('slShrink', () => { selShrink(); render(); });
      on('slInvert', () => {
        const inv = g().G.provinces.filter(q => !q.sea && !S.sel.has(q.id)).map(q => q.id);
        S.sel = new Set(inv); showSel(); render();
      });
      on('slCenter', () => { const f = [...S.sel][0]; if (f != null) AOH.Render.centerOn(f); });
      on('slClear', () => { S.sel.clear(); showSel(); render(); });

      on('slSetOwner', () => { const v = +B.querySelector('#slOwner').value; selEdit((p, id) => g().setOwner(id, v)); render(); });
      on('slApplyTR', () => {
        const t = B.querySelector('#slTerr').value, r = B.querySelector('#slRel').value;
        selEdit(p => { if (t) p.terrain = t; if (r !== '') p.religion = +r; });
      });
      ['slTroops', 'slFort', 'slDev'].forEach(id => rangeSync(id));
      rangeSync('slPop', v => (+v).toFixed(1) + '×');
      on('slApplyTroops', () => { const v = +B.querySelector('#slTroops').value; selEdit(p => p.troops = v); });
      on('slApplyFort', () => { const v = +B.querySelector('#slFort').value; selEdit(p => p.fort = v); });
      on('slApplyDev', () => { const v = +B.querySelector('#slDev').value; selEdit(p => p.dev = v); });
      on('slApplyPop', () => { const v = +B.querySelector('#slPop').value; selEdit(p => p.pop = Math.round(p.pop * v)); });
      B.querySelectorAll('[data-slb]').forEach(b => b.onclick = () => {
        const id = b.dataset.slb;
        const all = [...S.sel].every(x => g().P(x).buildings.indexOf(id) >= 0);
        selEdit(p => {
          const i = p.buildings.indexOf(id);
          if (all) { if (i >= 0) p.buildings.splice(i, 1); }
          else if (i < 0) p.buildings.push(id);
        });
        AOH.UI.toast(all ? 'Yapı kaldırıldı' : 'Yapı eklendi');
      });
      const ownersOfSel = () => {
        const o = new Set();
        for (const id of S.sel) { const q = g().P(id).owner; if (q >= 0) o.add(q); }
        return [...o];
      };
      const eachPair = fn => {
        const o = ownersOfSel();
        if (o.length < 2) return AOH.UI.toast('En az iki farklı sahip gerekli', 'bad');
        beginStroke();
        for (let i = 0; i < o.length; i++) for (let j = i + 1; j < o.length; j++) fn(o[i], o[j]);
        endStroke(); postWorldOp();
        AOH.UI.toast(o.length + ' devlet');
      };
      on('slAlly', () => eachPair((a, b) => { const r = g().rel(a, b); r.war = false; r.ally = true; r.op = 160; }));
      on('slWar', () => eachPair((a, b) => g().declareWar(a, b, true)));
      on('slPeace', () => eachPair((a, b) => { const r = g().rel(a, b); r.war = false; r.truce = 6; }));
      on('slWaste', () => selEdit((p, id) => { if (p.sea) return; p.waste = true; p.troops = 0; p.buildings = []; g().setOwner(id, -1); }));
      on('slUnwaste', () => selEdit(p => p.waste = false));
      on('slClearOwner', () => selEdit((p, id) => g().setOwner(id, -1)));
      on('slRelease', () => {
        const ids = [...S.sel];
        if (!ids.length) return;
        beginStroke();
        const c = g().releaseNation(ids);
        endStroke();
        if (c) { S.editCountry = c.id; target = c.id; S.sel.clear(); showSel(); AOH.UI.toast(c.name + ' kuruldu', 'good'); }
        postWorldOp();
      });
    }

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
      const pw = B.querySelector('#pvWaste'); if (pw) pw.onclick = () => edit(() => {
        p.waste = !p.waste;
        if (p.waste) { p.troops = 0; p.buildings = []; g().setOwner(pid, -1); }
        render();
      });
      const ps = B.querySelector('#pvSel'); if (ps) ps.onclick = () => { S.sel.add(pid); showSel(); AOH.UI.toast(S.sel.size + ' il seçili'); };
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
        wireFlagEditor(B, 'ec', () => c.flag || {}, f => { c.flag = f; AOH.UI.refresh(); });
        const nw = B.querySelector('#ecNew'); if (nw) nw.onclick = () => openCreator();
        const es = B.querySelector('#ecSel'); if (es) es.onclick = () => {
          if (!c.provinces.length) return AOH.UI.toast('Bu ülkenin hiç ili yok', 'bad');
          selAdd(c.provinces); AOH.UI.toast(S.sel.size + ' il seçili'); tab = 'sel'; render();
        };
        const er = B.querySelector('#ecRand'); if (er) er.onclick = () => edit(() => {
          const rng = g().G.rng;
          c.ideology = rng.int(0, D.IDEOLOGY.length - 1);
          c.religion = rng.int(0, D.RELIGION.length - 1);
          c.personality = rng.pick(D.PERSONALITY).id;
          c.col = U.hsl(rng.range(0, 360), rng.range(45, 78), rng.range(40, 62));
          c.flag = g().makeFlag(rng, c.col);
          render();
        });
        const relBtn = B.querySelector('#ecRelease');
        if (relBtn) relBtn.onclick = () => {
          const rid = +B.querySelector('#ecRegion').value;
          const ids = c.provinces.filter(pid => g().P(pid).region === rid);
          if (!ids.length) return;
          beginStroke();
          const nc = g().releaseNation(ids, { name: (g().G.regions[rid].name || 'Yeni') + ' Devleti' });
          endStroke();
          if (nc) { S.editCountry = nc.id; target = nc.id; AOH.UI.toast(nc.name + ' bağımsız oldu', 'good'); }
          postWorldOp();
        };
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
  function newCountry(atProvince, draft) {
    const G = g().G, rng = G.rng;
    const col = (draft && draft.col) || U.hsl(rng.range(0, 360), rng.range(45, 78), rng.range(40, 62));
    const tv = draft && draft.tech != null ? draft.tech : 3;
    const c = {
      id: G.countries.length,
      name: (draft && draft.name) || G.map.namer.unique(2),
      col, alive: true, ai: true,
      capital: -1,
      gold: draft && draft.gold != null ? draft.gold : 1000,
      ideology: draft && draft.ideology != null ? draft.ideology : rng.int(0, D.IDEOLOGY.length - 1),
      religion: draft && draft.religion != null ? draft.religion : rng.int(0, D.RELIGION.length - 1),
      personality: (draft && draft.personality) || rng.pick(D.PERSONALITY).id,
      tech: { admin: tv, economy: tv, military: tv, naval: Math.max(0, tv - 1) },
      research: { admin: 0, economy: 0, military: 0, naval: 0 },
      stability: 50, warExh: 0, provinces: [], score: 0, formed: [],
      flag: (draft && draft.flag) || g().makeFlag(rng, col), title: 'Devleti'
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

  return { toggle, show, close, isOpen, painting, paintAt, handleClick, render, endStroke, openCreator,
           undo, redo, newCountry, spawnRandom, pushUndo };
})();
