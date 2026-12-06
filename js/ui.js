/* Game UI: HUD, panels, input, modals, toasts */
AOH.UI = (function () {
  const U = AOH.util, D = AOH.D;
  const g = () => AOH.Game;
  const $ = s => document.querySelector(s);
  const el = {};
  let sidePanel = null, moveFrom = -1, moveAmount = 0, pendingOffers = [];

  function boot() {
    ['topbar', 'bottombar', 'provPanel', 'sidePanel', 'mapTip', 'toasts', 'modal', 'modalBox',
      'loading', 'loaderText', 'loaderBar', 'cheatWatermark', 'mapModes'].forEach(id => el[id] = document.getElementById(id));
    el.ppName = $('#ppName'); el.ppBody = $('#ppBody');
    el.spTitle = $('#spTitle'); el.spBody = $('#spBody');

    $('#ppClose').onclick = () => deselect();   // also disarms the pending move
    $('#spClose').onclick = () => { sidePanel = null; refresh(); };
    $('#btnEndTurn').onclick = doEndTurn;
    $('#btnMenu').onclick = () => AOH.Main.openMenu(true);
    setupFullscreen();
    $('#btnSandbox').onclick = () => AOH.Sandbox.toggle();
    $('#btnCheats').onclick = () => AOH.Cheats.toggle();
    document.querySelectorAll('#bottombar [data-panel]').forEach(b => {
      b.onclick = () => { sidePanel = sidePanel === b.dataset.panel ? null : b.dataset.panel; refresh(); };
    });

    el.mapModes.innerHTML = D.MAPMODES.map(m =>
      `<button class="tool-btn mm-btn" data-mm="${m.id}" title="${m.name}">${m.ic}<span>${m.name}</span></button>`).join('');
    el.mapModes.querySelectorAll('[data-mm]').forEach(b => {
      b.onclick = () => { g().G.mapMode = b.dataset.mm; AOH.Render.markDirty(); refresh(); };
    });

    bindCanvas();
    bindKeys();
  }

  /* ══════════ canvas input ══════════ */
  function bindCanvas() {
    const cv = document.getElementById('map');
    const pts = new Map();                       // every pointer currently down
    let dragging = false, moved = false, lx = 0, ly = 0, downT = 0;
    let pinchDist = 0, pinchX = 0, pinchY = 0;
    let lastTapT = 0, lastTapX = 0, lastTapY = 0;
    const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
    const touch = e => e.pointerType === 'touch' || e.pointerType === 'pen';

    cv.addEventListener('pointerdown', e => {
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      try { cv.setPointerCapture(e.pointerId); } catch (err) { /* capture is best effort */ }

      if (pts.size === 2) {                      // second finger: start a pinch
        const [a, b] = [...pts.values()];
        pinchDist = gap(a, b);
        pinchX = (a.x + b.x) / 2; pinchY = (a.y + b.y) / 2;
        dragging = false; moved = true;          // a pinch must never end in a tap
        el.mapTip.hidden = true;
        return;
      }
      if (pts.size > 2) return;

      dragging = true; moved = false;
      lx = e.clientX; ly = e.clientY; downT = performance.now();
      cv.classList.add('dragging');
      if (AOH.Sandbox.painting() && e.button === 0) { dragging = false; AOH.Sandbox.paintAt(e.clientX, e.clientY); }
    });

    cv.addEventListener('pointermove', e => {
      if (pts.has(e.pointerId)) pts.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (pts.size >= 2) {                       // pinch to zoom, drag the midpoint to pan
        const [a, b] = [...pts.values()];
        const d = gap(a, b), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
        if (pinchDist > 4 && d > 4) AOH.Render.zoomAt(mx, my, d / pinchDist);
        AOH.Render.pan(mx - pinchX, my - pinchY);
        pinchDist = d; pinchX = mx; pinchY = my;
        moved = true;
        return;
      }
      if (AOH.Sandbox.painting() && pts.has(e.pointerId)) { AOH.Sandbox.paintAt(e.clientX, e.clientY); return; }
      if (dragging && pts.has(e.pointerId)) {
        const dx = e.clientX - lx, dy = e.clientY - ly;
        if (Math.abs(dx) + Math.abs(dy) > 4) moved = true;
        AOH.Render.pan(dx, dy); lx = e.clientX; ly = e.clientY;
      }
      if (!touch(e)) hover(e);
    });

    const release = e => {
      pts.delete(e.pointerId);
      AOH.Sandbox.endStroke();
      if (pts.size < 2) pinchDist = 0;
      if (pts.size === 1) {                      // lifted one finger: carry on panning with the other
        const p0 = [...pts.values()][0];
        lx = p0.x; ly = p0.y; dragging = true; moved = true;
        return;
      }
      if (pts.size) return;
      cv.classList.remove('dragging');
      const wasTap = dragging && !moved && performance.now() - downT < 600;
      dragging = false;
      if (!wasTap) return;
      if (!touch(e) && e.button !== 0) return;   // right/middle button: the context menu handles it
      if (touch(e)) {
        // double tap zooms in, the way every other map does
        const now = performance.now();
        if (now - lastTapT < 320 && Math.hypot(e.clientX - lastTapX, e.clientY - lastTapY) < 32) {
          AOH.Render.zoomAt(e.clientX, e.clientY, 1.9);
          lastTapT = 0;
          return;
        }
        lastTapT = now; lastTapX = e.clientX; lastTapY = e.clientY;
        el.mapTip.hidden = true;
      }
      click(e);
    };
    cv.addEventListener('pointerup', release);
    cv.addEventListener('pointercancel', e => {
      pts.delete(e.pointerId);
      AOH.Sandbox.endStroke();
      if (pts.size < 2) pinchDist = 0;
      if (!pts.size) { dragging = false; cv.classList.remove('dragging'); }
    });
    cv.addEventListener('pointerleave', () => { el.mapTip.hidden = true; g().G.hovered = -1; AOH.Render.redraw(); });
    cv.addEventListener('wheel', e => {
      e.preventDefault();
      AOH.Render.zoomAt(e.clientX, e.clientY, e.deltaY < 0 ? 1.16 : 1 / 1.16);
    }, { passive: false });
    cv.addEventListener('contextmenu', e => { e.preventDefault(); deselect(); });
  }

  /* procedural seas carry a bare name ("Lorarburg"), the real map's open ocean is
     already "Açık Deniz" — only the former needs the suffix */
  function seaName(n) { return /(deniz|denizi|okyanus|okyanusu|körfezi|boğazı)$/i.test(n) ? n : n + ' Denizi'; }

  function hover(e) {
    const G = g().G;
    const pid = AOH.Render.provinceAt(e.clientX, e.clientY);
    if (pid !== G.hovered) { G.hovered = pid; AOH.Render.redraw(); }
    if (pid < 0) { el.mapTip.hidden = true; return; }
    const p = g().P(pid);
    const own = p.owner >= 0 ? g().C(p.owner) : null;
    const t = D.TERRAIN[p.terrain];
    el.mapTip.hidden = false;
    el.mapTip.style.left = e.clientX + 'px';
    el.mapTip.style.top = e.clientY + 'px';
    el.mapTip.innerHTML = p.sea
      ? `<b>${U.esc(seaName(p.name))}</b><div class="mt-sub">Deniz ili</div>`
      : `<b>${U.esc(p.name)}</b>
         <div class="mt-sub">${own ? U.esc(own.name) : 'Sahipsiz'} · ${t.ic} ${t.name}</div>
         <div class="mt-row"><span>👥 ${U.fmtShort(p.pop)}</span><span>⚔️ ${U.fmtShort(p.troops)}</span></div>
         <div class="mt-row"><span>🏗️ Gel. ${p.dev}</span><span>🏰 Kale ${p.fort}</span></div>`;
    // keep inside viewport
    const r = el.mapTip.getBoundingClientRect();
    if (r.right > innerWidth - 8) el.mapTip.style.left = (e.clientX - r.width - 16) + 'px';
    if (r.bottom > innerHeight - 8) el.mapTip.style.top = (e.clientY - r.height - 16) + 'px';
  }

  /* Let go of the selected province (and its armed move) in one step. */
  function deselect() {
    moveFrom = -1;
    AOH.Render.setHighlight(null);
    g().G.selected = -1;
    refresh();
  }

  function click(e) {
    const G = g().G;
    const pid = AOH.Render.provinceAt(e.clientX, e.clientY);
    if (AOH.Main.pickingCountry) { if (pid >= 0) AOH.Main.pickCountryAt(pid); return; }
    if (pid >= 0 && AOH.Sandbox.isOpen() && AOH.Sandbox.handleClick(pid)) return;
    // clicking off the map, or the selected province again, lets it go
    if (pid < 0 || pid === G.selected) { deselect(); return; }

    // an armed province only sends troops to its neighbours; anything else is simply a new selection
    if (moveFrom >= 0 && pid !== moveFrom && g().P(moveFrom).neighbors.indexOf(pid) >= 0) {
      const err = g().canMove(moveFrom, pid, G.playerId);
      if (!err) { sendTroops(moveFrom, pid); return; }
      // the only thing standing between us and an attack is a war declaration: ask once
      const b = g().P(pid);
      if (err === 'Önce savaş ilan etmelisiniz' && b.owner >= 0) { confirmWarAttack(moveFrom, pid, b.owner); return; }
      toast(err, 'bad');
      return;
    }
    // open water has nothing to show — unless our own fleet is sitting on it
    if (g().P(pid).sea && g().P(pid).owner !== G.playerId) { deselect(); return; }
    G.selected = pid;
    moveFrom = -1;
    const p = g().P(pid);
    if (p.owner === G.playerId && g().freeTroops(p) > 0) armMove(pid);
    else AOH.Render.setHighlight(null);
    refresh();
  }

  /* Selecting one of your provinces arms it: the neighbours it can reach light up and
     the panel's slider says how many go. Clicking a lit province sends them — no dialog,
     no confirmation step. */
  function armMove(pid) {
    const G = g().G;
    moveFrom = pid;
    const p = g().P(pid);
    moveAmount = g().freeTroops(p);
    const set = new Set(p.neighbors.filter(n => !g().canMove(pid, n, G.playerId)));
    AOH.Render.setHighlight(set.size ? { provs: set, col: 'rgba(240,214,143,.55)' } : null);
    AOH.Render.ensureVisible(pid, panelInset());
  }

  /* Where the panels currently sit, so the map can dodge them. */
  function panelInset() {
    const pp = el.provPanel, phone = innerWidth <= 860;
    const r = pp && !pp.hidden ? pp.getBoundingClientRect() : null;
    if (phone) return { top: 56, bottom: r ? innerHeight - r.top : Math.round(innerHeight * 0.46) };
    return { top: 60, bottom: 80, left: r ? r.right : 330 };
  }

  function sendTroops(from, to) {
    const a = g().P(from), b = g().P(to), me = g().player();
    const free = g().freeTroops(a);
    const amount = U.clamp(moveAmount || free, 1, free);
    const hostile = b.owner >= 0 && b.owner !== me.id;
    const res = g().moveTroops(from, to, amount);
    if (!res || !res.ok) { toast('Hareket başarısız', 'bad'); return; }
    AOH.Render.pushArrow(from, to, hostile ? '#e05c5c' : '#e0b657');
    if (res.type === 'battle') showBattle(res, a, b);
    else if (res.type === 'occupy') toast('🏳️ ' + b.name + ' ele geçirildi', 'good');
    // keep the province armed while it still has troops to spend, so attacks can chain
    const left = g().freeTroops(a);
    if (left > 0) armMove(from);
    else { moveFrom = -1; AOH.Render.setHighlight(null); }
    refresh();
  }

  function confirmWarAttack(from, to, cid) {
    const c = g().C(cid), me = g().player();
    modal({
      title: '⚔ ' + c.name,
      body: `<p style="margin:0">${U.esc(c.name)} ile savaşta değilsin. Saldırmak için savaş ilan edilmeli.</p>
        <div class="hint" style="margin-top:9px">Görüş ${g().opinion(me.id, cid).toFixed(0)} · İstikrar −4 · müttefikleri savaşa katılabilir.</div>`,
      actions: [
        { label: 'Vazgeç', cls: 'btn', fn: () => { } },
        { label: 'Savaş ilan et ve saldır', cls: 'btn bad', fn: () => {
            g().declareWar(me.id, cid);
            sendTroops(from, to);
          } }
      ]
    });
  }

  /* ══════════ tam ekran ══════════
     iPhone'da Safari sayfayı tam ekrana alamaz (yalnızca video), o yüzden düğme
     desteklenmeyen tarayıcıda hiç görünmüyor. */
  const fsEl = () => document.fullscreenElement || document.webkitFullscreenElement || null;
  function fsSupported() {
    const d = document.documentElement;
    return !!(d.requestFullscreen || d.webkitRequestFullscreen);
  }
  function toggleFullscreen() {
    if (!fsSupported()) return;
    const d = document.documentElement;
    const p = fsEl()
      ? (document.exitFullscreen ? document.exitFullscreen() : document.webkitExitFullscreen())
      : (d.requestFullscreen ? d.requestFullscreen() : d.webkitRequestFullscreen());
    // Chrome reddederse (izin yok, iframe) sessiz kalmasın
    if (p && p.catch) p.catch(() => toast('Tarayıcı tam ekrana izin vermedi', 'warn'));
  }
  function setupFullscreen() {
    if (!fsSupported()) return;                 // düğmeler hidden kalır
    const btns = [$('#btnFull'), $('#btnFullMenu')].filter(Boolean);
    btns.forEach(b => { b.hidden = false; b.onclick = toggleFullscreen; });
    const sync = () => {
      const on = !!fsEl();
      btns.forEach(b => {
        b.classList.toggle('on', on);
        b.title = (on ? 'Tam ekrandan çık' : 'Tam ekran') + ' (T)';
      });
    };
    document.addEventListener('fullscreenchange', sync);
    document.addEventListener('webkitfullscreenchange', sync);
    sync();
  }

  /* ══════════ keyboard ══════════ */
  function bindKeys() {
    document.addEventListener('keydown', e => {
      if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) {
        if (e.key === 'Escape') document.activeElement.blur();
        return;
      }
      const k = e.key.toLowerCase();
      if (k === ' ') { e.preventDefault(); doEndTurn(); }
      else if (k === 'escape') {
        if (!el.modal.hidden) closeModal();
        else if (moveFrom >= 0 || g().G.selected >= 0) deselect();
        else AOH.Main.openMenu(true);
      }
      else if (e.key === 'F2') { e.preventDefault(); AOH.Sandbox.toggle(); }
      else if (e.key === 'F3') { e.preventDefault(); AOH.Cheats.toggle(); }
      else if (k === 'm') { const i = D.MAPMODES.findIndex(m => m.id === g().G.mapMode); g().G.mapMode = D.MAPMODES[(i + 1) % D.MAPMODES.length].id; AOH.Render.markDirty(); refresh(); }
      else if (k >= '1' && k <= '9') { const m = D.MAPMODES[+k - 1]; if (m) { g().G.mapMode = m.id; AOH.Render.markDirty(); refresh(); } }
      else if (k === 'f') { AOH.Render.fit(); }
      else if (k === 't') toggleFullscreen();
      else if (k === 'k') { sidePanel = sidePanel === 'auto' ? null : 'auto'; refresh(); }
      else if (k === 'c') { const p = g().player(); if (p && p.capital >= 0) AOH.Render.centerOn(p.capital); }
      else if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
        const step = 60;
        const dx = (k === 'a' || k === 'arrowleft') ? step : (k === 'd' || k === 'arrowright') ? -step : 0;
        const dy = (k === 'w' || k === 'arrowup') ? step : (k === 's' || k === 'arrowdown') ? -step : 0;
        AOH.Render.pan(dx, dy);
      }
      else if (k === '+' || k === '=') AOH.Render.zoomAt(innerWidth / 2, innerHeight / 2, 1.2);
      else if (k === '-') AOH.Render.zoomAt(innerWidth / 2, innerHeight / 2, 1 / 1.2);
    });
  }

  /* ══════════ turn ══════════ */
  function doEndTurn() {
    const G = g().G;
    if (G.over) { AOH.Main.gameOver(); return; }
    const btn = $('#btnEndTurn');
    btn.disabled = true; btn.textContent = 'İşleniyor…';
    moveFrom = -1; AOH.Render.setHighlight(null);
    setTimeout(() => {
      const before = g().player() ? g().player().provinces.length : 0;
      g().endTurn(() => {
        btn.disabled = false; btn.innerHTML = 'Turu Bitir <kbd>Space</kbd>';
        const p = g().player();
        if (p) {
          const d = p.provinces.length - before;
          if (d !== 0) toast((d > 0 ? '+' : '') + d + ' il', d > 0 ? 'good' : 'bad');
        }
        flushOffers();
        refresh();
        if (G.over) AOH.Main.gameOver();
      });
    }, 16);
  }

  /* ══════════ AI offers ══════════ */
  function aiPeaceOffer(cid) { pendingOffers.push({ kind: 'peace', cid }); }
  function aiAllianceOffer(cid) { pendingOffers.push({ kind: 'alliance', cid }); }
  function flushOffers() {
    if (!pendingOffers.length) return;
    const o = pendingOffers.shift();
    pendingOffers = pendingOffers.filter(x => x.cid !== o.cid);
    const c = g().C(o.cid);
    if (!c || !c.alive) return flushOffers();
    const isPeace = o.kind === 'peace';
    modal({
      title: (isPeace ? '🕊 Barış Teklifi' : '🤝 İttifak Teklifi'),
      body: `<div class="row" style="gap:12px;align-items:center;margin-bottom:10px">
          <div class="flag-chip" style="background:${g().flagCSS(c.flag)}"></div>
          <div><b style="font-size:15px">${U.esc(c.name)}</b>
          <div class="muted tiny">${D.IDEOLOGY[c.ideology].name} · Skor ${U.fmt(c.score)}</div></div></div>
        <p>${U.esc(c.name)} size ${isPeace ? 'barış' : 'ittifak'} teklif ediyor.</p>`,
      actions: [
        { label: 'Reddet', cls: 'btn', fn: () => { g().rel(g().G.playerId, o.cid).op -= 12; flushOffers(); } },
        { label: 'Kabul Et', cls: 'btn good', fn: () => {
            if (isPeace) g().makePeace(g().G.playerId, o.cid); else g().setAlly(g().G.playerId, o.cid, true);
            refresh(); flushOffers();
          } }
      ]
    });
  }

  /* ══════════ refresh ══════════ */
  function refresh() {
    const G = g().G;
    if (!G.map) return;
    const me = g().player();
    el.topbar.hidden = false; el.bottombar.hidden = false;
    if (me) {
      $('#tbFlag').style.background = g().flagCSS(me.flag);
      $('#tbName').textContent = me.name;
      $('#tbIdeo').textContent = D.IDEOLOGY[me.ideology].ic + ' ' + D.IDEOLOGY[me.ideology].name;
      $('#stGold').textContent = U.fmt(me.gold);
      const net = me.net || 0;
      const inc = $('#stIncome'); inc.textContent = (net >= 0 ? '+' : '') + U.fmtShort(net);
      inc.className = net >= 0 ? 'pos' : 'neg';
      $('#stArmy').textContent = U.fmt(me.armySize || 0);
      $('#stManpower').textContent = '↑' + U.fmtShort(me.manpower || 0);
      $('#stProv').textContent = me.provinces.length;
      $('#stProvPct').textContent = (g().worldShare(me) * 100).toFixed(1) + '%';
      $('#stPop').textContent = U.fmt(me.pop || 0);
      $('#stGrowth').textContent = 'nüfus';
      $('#stStab').textContent = Math.round(me.stability);
      $('#stStabT').textContent = me.stability > 65 ? 'sağlam' : me.stability > 35 ? 'normal' : 'kırılgan';
      $('#stTech').textContent = (me.techAvg || 0).toFixed(1);
    }
    $('#tbYear').textContent = U.year(G.year);
    $('#tbTurn').textContent = 'Tur ' + G.turn;

    el.mapModes.querySelectorAll('[data-mm]').forEach(b => b.classList.toggle('on', b.dataset.mm === G.mapMode));
    document.querySelectorAll('#bottombar [data-panel]').forEach(b => b.classList.toggle('on', b.dataset.panel === sidePanel));
    $('#btnAuto').classList.toggle('auto-on', !!G.autoCmd.on);
    $('#tbIdeo').innerHTML = me ? U.esc(D.IDEOLOGY[me.ideology].ic + ' ' + D.IDEOLOGY[me.ideology].name) +
      (G.autoCmd.on ? '<span class="auto-badge">🤖 YZ</span>' : '') : '—';

    renderProvPanel();
    renderSidePanel();
    AOH.Cheats.updateWatermark();
    AOH.Render.redraw();
  }

  /* ══════════ province panel ══════════ */
  function renderProvPanel() {
    const G = g().G, pid = G.selected;
    if (pid < 0 || !g().P(pid)) { el.provPanel.hidden = true; return; }
    el.provPanel.hidden = false;
    const p = g().P(pid), me = g().player();
    const own = p.owner >= 0 ? g().C(p.owner) : null;
    const t = D.TERRAIN[p.terrain];
    const mine = own && me && own.id === me.id;
    el.ppName.textContent = p.sea ? seaName(p.name) : p.name;

    let h = '', army = '';        // the army block is built below but shown first
    h += `<div class="sec"><div class="row" style="gap:9px;align-items:center">
      <div class="flag-chip" style="width:32px;height:23px;background:${own ? g().flagCSS(own.flag) : '#3a4655'}"></div>
      <div class="grow"><b>${own ? U.esc(own.name) : 'Sahipsiz Topraklar'}</b>
      <div class="muted tiny">${t.ic} ${t.name}${p.region >= 0 && G.regions[p.region] ? ' · ' + U.esc(G.regions[p.region].name) : ''}</div></div>
      ${own && me && own.id !== me.id ? `<button class="btn tiny" data-act="inspect" data-c="${own.id}">İncele</button>` : ''}
    </div></div><!--army-->`;

    if (!p.sea) {
      const rel = D.RELIGION[p.religion];
      h += `<div class="sec"><div class="sec-t">Genel</div>
        <div class="kv"><span>Nüfus</span><b>${U.fmt(p.pop)}</b></div>
        <div class="kv"><span>Gelişmişlik</span><b>${p.dev} / 10</b></div>
        ${mine ? '' : `<div class="kv"><span>Ordu</span><b>${U.fmt(p.troops)}</b></div>`}
        <div class="kv"><span>Kale</span><b>${'🏰'.repeat(Math.min(p.fort, 6)) || '—'} (${p.fort})</b></div>
        <div class="kv"><span>Din</span><b><span class="dot" style="background:${rel.col}"></span> ${rel.ic} ${rel.name}</b></div>
        ${p.resource >= 0 ? `<div class="kv"><span>Kaynak</span><b>${D.RESOURCE[p.resource].ic} ${D.RESOURCE[p.resource].name}</b></div>` : ''}
        <div class="kv"><span>Huzursuzluk</span><b class="${p.unrest > 3 ? 'neg' : 'neu'}">${p.unrest.toFixed(1)}</b></div>
        <div class="kv"><span>Savunma çarpanı</span><b>×${g().provDefense(p).toFixed(2)}</b></div>
        ${own ? `<div class="kv"><span>Gelir</span><b class="pos">+${g().provIncome(p).toFixed(1)}</b></div>` : ''}
      </div>`;

      if (p.buildings.length) {
        h += `<div class="sec"><div class="sec-t">Yapılar</div><div class="row wrap">` +
          p.buildings.map(b => { const B = D.BUILDING.find(x => x.id === b); return `<span class="chip">${B.ic} ${B.name}</span>`; }).join('') +
          `</div></div>`;
      }
    }

    if (mine && !p.sea) {
      const free = g().freeTroops(p);
      /* The army block sits first and carries the slider itself: pick a number, click a
         neighbour, they go. That is the whole loop — no send-mode button, no dialog. */
      const amt = U.clamp(moveAmount || free, free ? 1 : 0, free);
      army = `<div class="sec"><div class="sec-t">Ordu ${U.fmt(p.troops)}${p.moved ? ` · ${p.moved} hareket etti` : ''}</div>` +
        (free > 0 ? `<div class="rng-row"><input type="range" id="mvRange" min="1" max="${free}" value="${amt}">
            <output id="mvOut">${amt}</output></div>
          <div class="row" style="margin-top:5px">
            <button class="btn tiny grow" data-mvfrac=".25">%25</button>
            <button class="btn tiny grow" data-mvfrac=".5">%50</button>
            <button class="btn tiny grow" data-mvfrac=".75">%75</button>
            <button class="btn tiny grow" data-mvfrac="1">Tümü</button>
          </div>
          <div class="hint" style="margin-top:6px">Işıklı komşu ile tıkla — askerler oraya gider, düşmansa saldırır.</div>`
        : `<div class="muted tiny">Bu ilde bu tur hareket edebilecek asker yok.</div>`) + `</div>`;

      const cost = g().recruitCost(p), cap = g().maxRecruit(p);
      const canAfford = Math.floor(me.gold / cost);
      const maxN = Math.max(0, Math.min(cap, G.cheats.infGold ? cap : canAfford));
      h += `<div class="sec"><div class="sec-t">Asker Topla</div>
        <div class="rng-row"><input type="range" id="recRange" min="${maxN ? 1 : 0}" max="${maxN}" value="${Math.min(maxN, Math.max(1, Math.floor(maxN / 2)))}" ${maxN <= 0 ? 'disabled' : ''}>
        <output id="recOut">0</output></div>
        <div class="row" style="margin-top:6px">
          <button class="btn grow" id="recBtn" ${maxN <= 0 ? 'disabled' : ''}>Topla</button>
          <button class="btn tiny" id="recMax" ${maxN <= 0 ? 'disabled' : ''}>Maks</button>
        </div>
        <div class="muted tiny" style="margin-top:4px">${cap <= 0 ? 'İnsan gücü dolu — bu il daha fazla asker besleyemez.'
          : `Birim maliyet ${cost.toFixed(1)}🪙 · en fazla ${U.fmt(cap)} asker`}</div>
      </div>`;

      const devCost = g().developCost(p);
      h += `<div class="sec"><div class="sec-t">Gelişmişlik ${p.dev} / 10</div>
        <div class="row"><button class="btn grow" id="devBtn" ${g().canDevelop(p) ? '' : 'disabled'}>
          ⚒ Geliştir · ${devCost}🪙</button></div>
        <div class="muted tiny" style="margin-top:4px">${p.dev >= 10 ? 'Bu il tam gelişmiş.'
          : 'Gelir ve nüfus artışını yükseltir.'}</div></div>`;

      h += `<div class="sec"><div class="sec-t">İnşa Et</div><div class="grid2">` +
        D.BUILDING.filter(b => b.id !== 'harbor' || p.coastal).map(b => {
          const have = p.buildings.indexOf(b.id) >= 0;
          const c2 = Math.round(b.cost * (1 - Math.min(0.5, me.tech.economy * 0.02)));
          return `<button class="btn tiny" data-build="${b.id}" ${have ? 'disabled' : ''} title="${b.name}">
            ${b.ic} ${b.name}<br><span class="muted">${have ? 'mevcut' : c2 + '🪙'}</span></button>`;
        }).join('') + `</div></div>`;

    } else if (own && me && own.id !== me.id && !p.sea) {
      const war = g().atWar(me.id, own.id);
      h += `<div class="sec"><div class="sec-t">İlişki</div>
        <div class="kv"><span>Durum</span><b class="${war ? 'neg' : g().allied(me.id, own.id) ? 'pos' : 'neu'}">
          ${war ? '⚔ Savaşta' : g().allied(me.id, own.id) ? '🤝 Müttefik' : '🕊 Barış'}</b></div>
        <div class="kv"><span>Görüş</span><b>${g().opinion(me.id, own.id).toFixed(0)}</b></div>
        <div class="row" style="margin-top:7px">
          ${war ? `<button class="btn good grow" data-act="peace" data-c="${own.id}">Barış İste</button>`
                : `<button class="btn bad grow" data-act="war" data-c="${own.id}">Savaş İlan Et</button>`}
          <button class="btn tiny" data-act="diplo" data-c="${own.id}">Diplomasi</button>
        </div></div>`;
    }
    // ordering: who owns it, what its army can do, then the numbers
    el.ppBody.innerHTML = h.replace('<!--army-->', army);

    // wire
    const rr = el.ppBody.querySelector('#recRange'), ro = el.ppBody.querySelector('#recOut');
    if (rr) {
      const sync = () => ro.textContent = rr.value + ' (' + U.fmtShort(rr.value * g().recruitCost(p)) + '🪙)';
      rr.oninput = sync; sync();
      el.ppBody.querySelector('#recMax').onclick = () => { rr.value = rr.max; sync(); };
      el.ppBody.querySelector('#recBtn').onclick = () => {
        if (+rr.value <= 0) return;
        if (g().recruit(pid, +rr.value)) { toast('+' + rr.value + ' asker', 'good'); refresh(); }
        else toast('Yetersiz altın', 'bad');
      };
    }
    const db = el.ppBody.querySelector('#devBtn');
    if (db) db.onclick = () => {
      if (g().develop(pid)) { toast('⚒ Gelişmişlik ' + g().P(pid).dev, 'good'); refresh(); }
      else toast('Yetersiz altın', 'bad');
    };
    el.ppBody.querySelectorAll('[data-build]').forEach(b => b.onclick = () => {
      if (g().build(pid, b.dataset.build)) { toast('İnşa edildi', 'good'); refresh(); }
      else toast('Yetersiz altın', 'bad');
    });
    const mv = el.ppBody.querySelector('#mvRange'), mo = el.ppBody.querySelector('#mvOut');
    if (mv) {
      const sync = () => { moveAmount = +mv.value; mo.textContent = mv.value; };
      mv.oninput = sync; sync();
      el.ppBody.querySelectorAll('[data-mvfrac]').forEach(btn => btn.onclick = () => {
        mv.value = Math.max(1, Math.round(+mv.max * parseFloat(btn.dataset.mvfrac))); sync();
      });
    }
    el.ppBody.querySelectorAll('[data-act]').forEach(b => b.onclick = () => {
      const cid = +b.dataset.c;
      if (b.dataset.act === 'war') confirmWar(cid);
      else if (b.dataset.act === 'peace') offerPeace(cid);
      else { sidePanel = 'diplo'; window.__diploFocus = cid; refresh(); }
    });
  }

  /* ══════════ move dialog ══════════ */
  /* One popup per attack made a ten-province turn unplayable; the outcome goes to a
     toast and the full numbers stay in the log. */
  function showBattle(res, a, b) {
    g().log((res.win ? '⚔ Zafer: ' : '🛡 Yenilgi: ') + a.name + ' → ' + b.name +
      ' (kayıp ' + res.atkLost + ' / ' + res.defLost + ')', res.win ? 'k' : 'e');
    toast((res.win ? '⚔ ' + b.name + ' düştü' : '🛡 ' + b.name + ' direndi') +
      ' · kayıp ' + res.atkLost + ' / ' + res.defLost, res.win ? 'good' : 'bad');
  }

  /* ══════════ side panels ══════════ */
  function renderSidePanel() {
    if (!sidePanel) { el.sidePanel.hidden = true; return; }
    el.sidePanel.hidden = false;
    const me = g().player(); if (!me) return;
    const R = {
      country: ['🏛️ Ülke', panelCountry], diplo: ['🤝 Diplomasi', panelDiplo],
      tech: ['🔬 Teknoloji', panelTech], economy: ['💰 Ekonomi', panelEconomy],
      religion: ['🕊️ Din', panelReligion], formable: ['👑 Kurulabilir Medeniyetler', panelFormable],
      ranking: ['📊 Sıralama', panelRanking], log: ['📜 Kayıtlar', panelLog],
      auto: ['🤖 YZ Komutan', panelAuto]
    }[sidePanel];
    if (!R) { el.sidePanel.hidden = true; return; }
    el.spTitle.textContent = R[0];
    el.spBody.innerHTML = R[1](me);
    wireSide(me);
  }

  /* ══════════ AI commander ══════════ */
  function panelAuto(me) {
    const A = g().G.autoCmd, L = A.last;
    const wars = g().alive().filter(c => c.id !== me.id && g().atWar(me.id, c.id));
    return `<div class="sec">
        <div class="hint" style="margin-bottom:9px">Açıkken her tur sonunda yapay zekâ <b>senin ordularını</b> yönetir:
          cepheye asker toplar, yedekleri sıcak cepheye yürütür, düşman illerine birlikte saldırır,
          baskı altındaki illerde garnizon bırakır. <b>Savaş ilanı, barış, diplomasi, yapı ve teknoloji senin elinde kalır.</b></div>
        <button class="${A.on ? 'btn bad' : 'gold-btn'}" id="auToggle" style="width:100%">
          ${A.on ? '⏹ YZ Komutanı Durdur' : '▶ YZ Komutanı Başlat'}</button>
      </div>
      <div class="sec"><div class="sec-t">Görevler</div>
        <label class="switch-row"><span>🪖 Asker topla</span><input type="checkbox" id="auRec" ${A.recruit ? 'checked' : ''}></label>
        <label class="switch-row"><span>⚔️ Ordu hareketleri ve saldırı</span><input type="checkbox" id="auMove" ${A.move ? 'checked' : ''}></label>
        <label class="switch-row"><span>🏳️ Sahipsiz toprakları al</span><input type="checkbox" id="auNeu" ${A.neutral ? 'checked' : ''}></label>
        <div class="field" style="margin-top:6px"><label>Asker bütçesi: hazinenin <output id="auBudO">%${Math.round(A.budget * 100)}</output>'i</label>
          <input type="range" id="auBud" min="0" max="100" step="5" value="${Math.round(A.budget * 100)}"></div>
      </div>
      <div class="sec"><div class="sec-t">Durum</div>
        <div class="kv"><span>Savaşta olduğun devlet</span><b class="${wars.length ? 'neg' : 'neu'}">${wars.length || 'yok'}</b></div>
        ${wars.length ? '' : `<div class="muted tiny" style="margin:2px 0 6px">Savaş yokken komutan yalnızca orduyu sınıra dizer${A.neutral ? ' ve sahipsiz toprakları alır' : ''}. Saldırmak için önce savaş ilan et.</div>`}
        ${L ? `<div class="kv"><span>Son tur toplanan asker</span><b>+${U.fmt(L.recruited)} <span class="muted tiny">(${U.fmtShort(L.spent)}🪙)</span></b></div>
          <div class="kv"><span>Saldırı</span><b>${L.battles} <span class="muted tiny">(${L.won} zafer · ${L.lost} yenilgi)</span></b></div>
          <div class="kv"><span>İl değişimi</span><b class="${L.gained > 0 ? 'pos' : L.gained < 0 ? 'neg' : ''}">${L.gained > 0 ? '+' : ''}${L.gained}</b></div>`
          : '<div class="muted tiny">Henüz bir tur oynamadı.</div>'}
        <button class="btn" id="auNow" style="width:100%;margin-top:8px">⚡ Bu turun hamlelerini şimdi yap</button>
        <div class="muted tiny" style="margin-top:4px">Turu bitirmeden komutanı bir kez çalıştırır; ne yaptığını haritada görürsün.</div>
      </div>`;
  }
  function wireAuto(me) {
    const B = el.spBody, A = g().G.autoCmd;
    const t = B.querySelector('#auToggle'); if (!t) return;
    t.onclick = () => {
      A.on = !A.on;
      toast(A.on ? '🤖 YZ komutan orduların başında' : 'Ordular yeniden senin komutanda', A.on ? 'good' : '');
      refresh();
    };
    B.querySelector('#auRec').onchange = e => { A.recruit = e.target.checked; };
    B.querySelector('#auMove').onchange = e => { A.move = e.target.checked; };
    B.querySelector('#auNeu').onchange = e => { A.neutral = e.target.checked; refresh(); };
    const bud = B.querySelector('#auBud');
    bud.oninput = () => { A.budget = +bud.value / 100; B.querySelector('#auBudO').textContent = '%' + bud.value; };
    B.querySelector('#auNow').onclick = () => runCommanderNow();
  }
  function runCommanderNow() {
    const G = g().G, me = g().player();
    if (!me) return;
    moveFrom = -1; AOH.Render.setHighlight(null);
    const L = AOH.AI.command(me, G.autoCmd,
      (a, b, hostile) => AOH.Render.pushArrow(a, b, hostile ? '#e05c5c' : '#7fc7ff'));
    G.autoCmd.last = L;
    AOH.Render.markDirtyStats();
    if (!L) return;
    const parts = [];
    if (L.recruited) parts.push('+' + U.fmt(L.recruited) + ' asker');
    if (L.battles) parts.push(L.battles + ' saldırı (' + L.won + ' zafer)');
    if (L.gained) parts.push((L.gained > 0 ? '+' : '') + L.gained + ' il');
    if (parts.length) g().log('🤖 YZ komutan: ' + parts.join(', '), 'k');
    toast('🤖 ' + (parts.length ? parts.join(' · ') : 'Yapılacak hamle bulunamadı'), L.gained > 0 || L.won ? 'good' : '');
    g().checkVictory();
    if (G.over) AOH.Main.gameOver();
    refresh();
  }

  function panelCountry(me) {
    const ideo = D.IDEOLOGY[me.ideology], rel = D.RELIGION[me.religion];
    return `<div class="sec"><div class="row" style="gap:10px;align-items:center">
        <div class="flag-chip" style="width:52px;height:36px;background:${g().flagCSS(me.flag)}"></div>
        <div class="grow"><b style="font:700 16px Cinzel,serif">${U.esc(me.name)}</b>
        <div class="muted tiny">${ideo.ic} ${ideo.name} · ${rel.ic} ${rel.name}</div></div></div></div>
      <div class="sec"><div class="sec-t">Devlet</div>
        <div class="kv"><span>Başkent</span><b>${me.capital >= 0 ? U.esc(g().P(me.capital).name) : '—'}</b></div>
        <div class="kv"><span>İl sayısı</span><b>${me.provinces.length} (dünyanın %${(g().worldShare(me) * 100).toFixed(1)}'i)</b></div>
        <div class="kv"><span>Nüfus</span><b>${U.fmt(me.pop)}</b></div>
        <div class="kv"><span>Ordu</span><b>${U.fmt(me.armySize)}</b></div>
        <div class="kv"><span>Skor</span><b>${U.fmt(me.score)}</b></div>
        <div class="kv"><span>Savaş yorgunluğu</span><b class="${me.warExh > 50 ? 'neg' : 'neu'}">${me.warExh.toFixed(0)}</b></div>
      </div>
      <div class="sec"><div class="sec-t">İstikrar ${Math.round(me.stability)}/100</div>
        <div class="bar"><i style="width:${me.stability}%"></i></div></div>
      <div class="sec"><div class="sec-t">Yönetim Biçimi</div>
        <div class="grid2">${D.IDEOLOGY.map((i, n) => `<button class="btn tiny ${n === me.ideology ? 'warn' : ''}" data-ideo="${n}">
          ${i.ic} ${i.name}<br><span class="muted">💰${i.inc.toFixed(2)} ⚔${i.mil.toFixed(2)}</span></button>`).join('')}</div>
        <div class="muted tiny" style="margin-top:5px">Değişim 200🪙 ve −10 istikrara mal olur.</div></div>`;
  }

  function panelDiplo(me) {
    const list = g().alive().filter(c => c.id !== me.id)
      .sort((a, b) => (g().atWar(me.id, b.id) - g().atWar(me.id, a.id)) || b.score - a.score);
    if (!list.length) return `<div class="empty">Dünyada başka devlet kalmadı.</div>`;
    return `<div class="sec"><div class="sec-t">Devletler (${list.length})</div>` + list.map(c => {
      const war = g().atWar(me.id, c.id), ally = g().allied(me.id, c.id);
      const op = g().opinion(me.id, c.id);
      const r = g().rel(me.id, c.id);
      return `<div class="card" style="margin-bottom:6px">
        <div class="row" style="gap:8px">
          <div class="flag-chip" style="width:26px;height:18px;background:${g().flagCSS(c.flag)}"></div>
          <div class="grow"><b>${U.esc(c.name)}</b>
            <div class="muted tiny">${D.IDEOLOGY[c.ideology].ic} ${c.provinces.length} il · skor ${U.fmt(c.score)} · ⚔${U.fmtShort(c.armySize)}</div></div>
          <span class="chip" style="border-color:${war ? '#7a3333' : ally ? '#2f6b4c' : ''}">${war ? '⚔ Savaş' : ally ? '🤝 İttifak' : '🕊 Barış'}</span>
        </div>
        <div class="kv"><span>Görüş</span><b class="${op > 20 ? 'pos' : op < -20 ? 'neg' : 'neu'}">${op.toFixed(0)}</b></div>
        ${r.truce > 0 ? `<div class="kv"><span>Ateşkes</span><b>${r.truce} tur</b></div>` : ''}
        <div class="row wrap" style="margin-top:6px">
          ${war ? `<button class="btn tiny good" data-d="peace" data-c="${c.id}">Barış</button>`
                : `<button class="btn tiny bad" data-d="war" data-c="${c.id}" ${r.truce > 0 ? 'disabled' : ''}>Savaş İlan Et</button>`}
          ${!war && !ally ? `<button class="btn tiny" data-d="ally" data-c="${c.id}">İttifak Öner</button>` : ''}
          ${ally ? `<button class="btn tiny warn" data-d="unally" data-c="${c.id}">İttifakı Boz</button>` : ''}
          <button class="btn tiny" data-d="gift" data-c="${c.id}">Hediye 100🪙</button>
          <button class="btn tiny" data-d="vassal" data-c="${c.id}">Tabi Ol Teklifi</button>
          <button class="btn tiny" data-d="goto" data-c="${c.id}">Haritada</button>
        </div></div>`;
    }).join('') + `</div>`;
  }

  function panelTech(me) {
    return `<div class="sec"><div class="sec-t">Araştırma</div>` + D.TECH.map(t => {
      const lv = me.tech[t.id], need = g().techCost(me, t.id), have = me.research[t.id];
      return `<div class="card" style="margin-bottom:7px">
        <div class="row"><span style="font-size:17px">${t.ic}</span>
          <div class="grow"><b>${t.name}</b> <span class="chip">Sv. ${lv}</span>
            <div class="muted tiny">${t.desc}</div></div></div>
        <div class="bar"><i style="width:${Math.min(100, have / need * 100)}%;background:${t.col}"></i></div>
        <div class="row" style="margin-top:6px">
          <span class="muted tiny grow">${U.fmt(have)} / ${U.fmt(need)}🪙</span>
          <button class="btn tiny" data-t="${t.id}" data-amt="100">+100</button>
          <button class="btn tiny" data-t="${t.id}" data-amt="500">+500</button>
          <button class="btn tiny warn" data-t="${t.id}" data-amt="-1">Tamamla</button>
        </div></div>`;
    }).join('') + `</div>
      <div class="hint">Teknoloji seviyeleri gelir, savaş gücü, bakım maliyeti ve deniz geçişini doğrudan etkiler.</div>`;
  }

  function panelEconomy(me) {
    const prov = me.provinces.map(g().P).filter(p => p);
    const top = prov.slice().sort((a, b) => g().provIncome(b) - g().provIncome(a)).slice(0, 10);
    return `<div class="sec"><div class="sec-t">Bütçe</div>
      <div class="kv"><span>Hazine</span><b>${U.fmt(me.gold)}🪙</b></div>
      <div class="kv"><span>Brüt gelir</span><b class="pos">+${me.income.toFixed(1)}</b></div>
      <div class="kv"><span>Ordu + idare bakımı</span><b class="neg">−${me.upkeep.toFixed(1)}</b></div>
      <div class="kv"><span>Net</span><b class="${me.net >= 0 ? 'pos' : 'neg'}">${me.net >= 0 ? '+' : ''}${me.net.toFixed(1)}</b></div>
      <div class="kv"><span>İnsan gücü havuzu</span><b>${U.fmt(me.manpower)}</b></div></div>
      <div class="sec"><div class="sec-t">En Kârlı İller</div>` +
      top.map(p => `<div class="list-row" data-goto="${p.id}">
        <span class="dot" style="background:${D.TERRAIN[p.terrain].col}"></span>
        <span class="nm">${U.esc(p.name)}</span>
        <b class="pos">+${g().provIncome(p).toFixed(1)}</b></div>`).join('') + `</div>
      <div class="sec"><div class="sec-t">Toplu İşlem</div>
        <button class="btn full" data-bulk="farm">Tüm illere Çiftlik (uygun olanlar)</button>
        <button class="btn full" style="margin-top:5px" data-bulk="road">Tüm illere Yol Ağı</button>
        <button class="btn full" style="margin-top:5px" data-bulk="fort">Sınır illerine Kale</button></div>`;
  }

  function panelReligion(me) {
    const counts = {};
    for (const pid of me.provinces) { const r = g().P(pid).religion; counts[r] = (counts[r] || 0) + 1; }
    const tot = me.provinces.length || 1;
    return `<div class="sec"><div class="sec-t">Devlet Dini</div>
      <div class="grid2">${D.RELIGION.map((r, i) => `<button class="btn tiny ${i === me.religion ? 'warn' : ''}" data-rel="${i}">
        <span class="dot" style="background:${r.col}"></span> ${r.ic} ${r.name}</button>`).join('')}</div>
      <div class="muted tiny" style="margin-top:5px">Din değişimi 300🪙 ve −15 istikrar.</div></div>
      <div class="sec"><div class="sec-t">Dini Dağılım</div>` +
      Object.keys(counts).sort((a, b) => counts[b] - counts[a]).map(k => {
        const r = D.RELIGION[k], pct = counts[k] / tot * 100;
        return `<div style="margin-bottom:6px"><div class="row"><span class="dot" style="background:${r.col}"></span>
          <span class="grow tiny">${r.ic} ${r.name}</span><b class="tiny">${pct.toFixed(1)}%</b></div>
          <div class="bar"><i style="width:${pct}%;background:${r.col}"></i></div></div>`;
      }).join('') + `</div>
      <div class="hint">Farklı dindeki iller %12 daha az gelir üretir ve istikrarı düşürür. Mabet inşa etmek dönüşümü hızlandırır.</div>`;
  }

  function panelFormable(me) {
    const fs = (g().G.formables || []).map(f => ({ f, have: g().formableProgress(me, f) }))
      .sort((a, b) => (b.have / b.f.need) - (a.have / a.f.need));
    if (!fs.length) return `<div class="empty">Kurulabilir medeniyet yok.</div>`;
    return fs.map(({ f, have }) => {
      const done = me.formed.indexOf(f.id) >= 0;
      const ok = g().canForm(me, f);
      const small = !done && have >= f.need && !ok;      // held, but too small a share of you
      const pct = Math.min(100, have / f.need * 100);
      return `<div class="card" style="margin-bottom:7px;${done || small ? 'opacity:.55' : ''}">
        <div class="row"><span class="dot" style="background:${f.col};width:12px;height:12px"></span>
          <b class="grow">${U.esc(f.name)}</b>
          ${done ? '<span class="chip">zaten senin</span>'
                 : small ? '<span class="chip" title="Devletinin yanında fazla küçük kalıyor">önemsiz</span>'
                 : ok ? `<button class="btn tiny good" data-form="${f.id}">Kur!</button>` : ''}</div>
        <div class="muted tiny">${U.esc(f.desc)}</div>
        <div class="bar"><i style="width:${pct}%;background:${f.col}"></i></div>
        <div class="row" style="margin-top:3px"><span class="muted tiny grow">${have} / ${f.need} il</span>
          <button class="btn tiny" data-showf="${f.id}">Haritada göster</button></div></div>`;
    }).join('');
  }

  function panelRanking(me) {
    const list = g().alive().slice().sort((a, b) => b.score - a.score);
    return `<div class="sec"><div class="sec-t">Büyük Güçler</div>` + list.map((c, i) => `
      <div class="list-row ${c.id === me.id ? 'on' : ''}" data-goto-c="${c.id}">
        <b style="width:22px;text-align:right;color:${i < 3 ? '#e0b657' : '#6d7c92'}">${i + 1}</b>
        <div class="flag-chip" style="width:22px;height:15px;background:${g().flagCSS(c.flag)}"></div>
        <span class="nm">${U.esc(c.name)}</span>
        <span class="muted tiny">${c.provinces.length}il</span>
        <b>${U.fmt(c.score)}</b></div>`).join('') + `</div>`;
  }

  function panelLog() {
    const L = g().G.log;
    if (!L.length) return `<div class="empty">Henüz kayıt yok.</div>`;
    return L.slice(0, 120).map(e => `<div class="card" style="margin-bottom:4px;padding:6px 8px">
      <span class="muted tiny">${U.year(e.year)}</span><br>
      <span class="${e.k === 'e' ? 'neg' : e.k === 'k' ? 'pos' : ''}">${U.esc(e.t)}</span></div>`).join('');
  }

  function wireSide(me) {
    const B = el.spBody;
    if (sidePanel === 'auto') { wireAuto(me); return; }
    B.querySelectorAll('[data-d]').forEach(b => b.onclick = () => {
      const cid = +b.dataset.c, act = b.dataset.d;
      if (act === 'war') confirmWar(cid);
      else if (act === 'peace') offerPeace(cid);
      else if (act === 'ally') {
        if (g().evalOffer(me.id, cid, 'alliance', 0)) { g().setAlly(me.id, cid, true); toast('İttifak kuruldu', 'good'); }
        else toast(g().C(cid).name + ' teklifi reddetti', 'bad');
        refresh();
      } else if (act === 'unally') { g().setAlly(me.id, cid, false); refresh(); }
      else if (act === 'gift') { g().gift(me.id, cid, 100) ? toast('Hediye gönderildi', 'good') : toast('Yetersiz altın', 'bad'); refresh(); }
      else if (act === 'vassal') {
        if (g().evalOffer(me.id, cid, 'vassal', 0)) { g().vassalize(me.id, cid); toast(g().C(cid).name + ' tabi oldu!', 'good'); }
        else toast('Reddedildi', 'bad');
        refresh();
      } else if (act === 'goto') { const c = g().C(cid); if (c.capital >= 0) AOH.Render.centerOn(c.capital); }
    });
    B.querySelectorAll('[data-t]').forEach(b => b.onclick = () => {
      const k = b.dataset.t, amt = +b.dataset.amt;
      const need = amt < 0 ? g().techCost(me, k) - me.research[k] : amt;
      if (g().investTech(me.id, k, need)) toast('🔬 ' + D.TECH.find(t => t.id === k).name + ' seviye atladı!', 'good');
      refresh();
    });
    B.querySelectorAll('[data-ideo]').forEach(b => b.onclick = () => {
      const n = +b.dataset.ideo;
      if (n === me.ideology) return;
      if (me.gold < 200 && !g().G.cheats.infGold) return toast('200🪙 gerekli', 'bad');
      if (!g().G.cheats.infGold) me.gold -= 200;
      me.ideology = n; me.stability = Math.max(0, me.stability - 10);
      toast('Yönetim biçimi değişti', 'good'); refresh();
    });
    B.querySelectorAll('[data-rel]').forEach(b => b.onclick = () => {
      const n = +b.dataset.rel;
      if (n === me.religion) return;
      if (me.gold < 300 && !g().G.cheats.infGold) return toast('300🪙 gerekli', 'bad');
      if (!g().G.cheats.infGold) me.gold -= 300;
      me.religion = n; me.stability = Math.max(0, me.stability - 15);
      toast('Devlet dini değişti', 'good'); refresh();
    });
    B.querySelectorAll('[data-form]').forEach(b => b.onclick = () => {
      if (g().form(me.id, b.dataset.form)) { toast('👑 Yeni medeniyet kuruldu!', 'good'); refresh(); }
    });
    B.querySelectorAll('[data-showf]').forEach(b => b.onclick = () => {
      const f = g().G.formables.find(x => x.id === b.dataset.showf);
      AOH.Render.setHighlight({ provs: new Set(f.provinces), col: 'rgba(224,182,87,.5)' });
      toast('Hedef iller haritada işaretlendi');
    });
    B.querySelectorAll('[data-goto]').forEach(b => b.onclick = () => {
      g().G.selected = +b.dataset.goto; AOH.Render.centerOn(+b.dataset.goto); refresh();
    });
    B.querySelectorAll('[data-goto-c]').forEach(b => b.onclick = () => {
      const c = g().C(+b.dataset.gotoC); if (c && c.capital >= 0) AOH.Render.centerOn(c.capital);
    });
    B.querySelectorAll('[data-bulk]').forEach(b => b.onclick = () => {
      const id = b.dataset.bulk; let n = 0;
      for (const pid of me.provinces.slice()) {
        const p = g().P(pid);
        if (id === 'fort') {
          const border = p.neighbors.some(x => g().P(x).owner !== me.id && !g().P(x).sea);
          if (!border) continue;
        }
        if (g().build(pid, id)) n++;
      }
      toast(n + ' ilde inşa edildi', n ? 'good' : 'bad'); refresh();
    });
  }

  function confirmWar(cid) {
    const c = g().C(cid), me = g().player();
    modal({
      title: '⚔ Savaş İlanı', body:
        `<p>${U.esc(c.name)} devletine savaş ilan etmek üzeresiniz.</p>
         <div class="kv"><span>Onların ordusu</span><b>${U.fmt(c.armySize)}</b></div>
         <div class="kv"><span>Sizin ordunuz</span><b>${U.fmt(me.armySize)}</b></div>
         <div class="kv"><span>Onların müttefikleri</span><b>${g().alive().filter(o => o.id !== cid && g().allied(cid, o.id)).map(o => o.name).join(', ') || 'yok'}</b></div>
         <div class="hint danger">Savaş ilanı istikrarınızı 4 puan düşürür.</div>`,
      actions: [{ label: 'Vazgeç', cls: 'btn', fn: () => { } },
      { label: 'Savaş İlan Et', cls: 'btn bad', fn: () => { g().declareWar(me.id, cid); toast('⚔ Savaş ilan edildi', 'bad'); refresh(); } }]
    });
  }
  function offerPeace(cid) {
    const me = g().player();
    if (g().evalOffer(me.id, cid, 'peace', 0)) { g().makePeace(me.id, cid); toast('🕊 Barış imzalandı', 'good'); }
    else toast(g().C(cid).name + ' barışı reddetti', 'bad');
    refresh();
  }

  /* ══════════ modal / toast / loader ══════════ */
  function modal(o) {
    el.modal.hidden = false;
    el.modalBox.innerHTML = `<div class="mb-head">${o.title}</div>
      <div class="mb-body">${o.body}</div>
      <div class="mb-foot">${(o.actions || []).map((a, i) => `<button class="${a.cls || 'btn'}" data-i="${i}">${a.label}</button>`).join('')}</div>`;
    el.modalBox.querySelectorAll('[data-i]').forEach(b => b.onclick = () => {
      const a = o.actions[+b.dataset.i];
      closeModal();
      if (a.fn) a.fn();
    });
    if (o.onOpen) o.onOpen();
  }
  function closeModal() { el.modal.hidden = true; el.modalBox.innerHTML = ''; }

  function toast(msg, kind) {
    const d = document.createElement('div');
    d.className = 'toast ' + (kind || '');
    d.textContent = msg;
    el.toasts.appendChild(d);
    setTimeout(() => { d.classList.add('out'); setTimeout(() => d.remove(), 320); }, 2300);
    while (el.toasts.children.length > 5) el.toasts.firstChild.remove();
  }

  function loading(on, text, pct) {
    el.loading.hidden = !on;
    if (text) el.loaderText.textContent = text;
    if (pct != null) el.loaderBar.style.width = (pct * 100) + '%';
  }

  return { boot, refresh, toast, modal, closeModal, loading,
           aiPeaceOffer, aiAllianceOffer, armMove, get moveFrom() { return moveFrom; },
           setMoveFrom(v) { moveFrom = v; }, setSidePanel(v) { sidePanel = v; refresh(); } };
})();
