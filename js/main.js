/* Boot, main menu, world creation flow, country selection, game over */
AOH.Main = (function () {
  const U = AOH.util, D = AOH.D;
  const g = () => AOH.Game;
  const $ = s => document.querySelector(s);
  let stage = 'main', started = false;
  const opt = {
    world: 'real', era: '1914', scenario: 'medieval', provinces: 900, landFrac: .33,
    continents: 0, countries: null, unclaimed: null, seed: 0, size: 'normal'
  };
  const SIZES = {
    small: { label: 'Küçük', provinces: 420, gridW: 400, gridH: 226, cellSize: 5 },
    normal: { label: 'Normal', provinces: 900, gridW: 480, gridH: 270, cellSize: 5 },
    large: { label: 'Büyük', provinces: 1600, gridW: 560, gridH: 316, cellSize: 4 },
    huge: { label: 'Devasa', provinces: 2600, gridW: 660, gridH: 372, cellSize: 4 }
  };
  const Main = { pickingCountry: false };

  let booted = false;
  function boot() {
    if (booted) return; booted = true;
    AOH.Render.init(document.getElementById('map'));
    AOH.UI.boot();
    renderMenu();
  }

  /* ══════════ menu ══════════ */
  function openMenu(show, to) {
    if (show === false) { $('#menu').hidden = true; return; }
    stage = to || (started ? 'pause' : 'main');
    $('#menu').hidden = false;
    renderMenu();
  }
  function closeMenu() { $('#menu').hidden = true; }

  function renderMenu() {
    const st = $('#menuStage');
    if (stage === 'main' || stage === 'pause') {
      st.innerHTML = `<div class="mm-cards">
        ${started ? `<button class="mm-card" data-go="resume"><span class="ic">▶️</span><b>Devam Et</b>
          <small>${U.esc(g().player() ? g().player().name : '')} · ${U.year(g().G.year)} · Tur ${g().G.turn}</small></button>` : ''}
        <button class="mm-card" data-go="new"><span class="ic">🌍</span><b>Yeni Dünya</b>
          <small>Gerçek Dünya ya da prosedürel harita seç, bir medeniyeti yönet.</small></button>
        <button class="mm-card" data-go="load"><span class="ic">📂</span><b>Kayıt Yükle</b>
          <small>Tarayıcıdaki kayıt yuvalarından devam et.</small></button>
        <button class="mm-card" data-go="help"><span class="ic">📖</span><b>Nasıl Oynanır</b>
          <small>Kurallar, kısayollar, sandbox ve hile menüsü rehberi.</small></button>
      </div>`;
    } else if (stage === 'new') {
      const real = opt.world === 'real';
      st.innerHTML = `
        <div class="mm-cards" style="grid-template-columns:1fr 1fr">
          <button class="mm-card ${real ? 'sel' : ''}" data-world="real"><span class="ic">🌍</span>
            <b>Gerçek Dünya</b><small>Dünyanın gerçek kıyıları ve 3.301 gerçek ili.
            19 tarihsel dönem, sınırlar o çağın gerçek haritasından.</small></button>
          <button class="mm-card ${real ? '' : 'sel'}" data-world="proc"><span class="ic">🎲</span>
            <b>Prosedürel Dünya</b><small>Her seferinde sıfırdan üretilen hayalî bir gezegen.
            Tohum, boyut ve kara oranı senin elinde.</small></button>
        </div>

        ${real ? `
        <div class="panel-box" style="margin-top:12px"><div class="sec-t">Tarihsel Dönem</div>
          <div class="scen-grid">${AOH.WorldMap.eras().map(e => `
            <button class="scen ${opt.era === e.id ? 'on' : ''}" data-era="${e.id}">
              <span class="si">${eraIcon(e)}</span><span><b>${U.esc(e.label)}</b>
              <em>${U.year(e.year)} · ${e.names.length} devlet · tur=${e.ypt} yıl</em>
              <small>${U.esc(e.names.slice(0, 4).map(n => AOH.WorldMap.trName(n)).join(', '))}…</small></span></button>`).join('')}
          </div>
          <div class="hint" style="margin-top:9px">Sınırlar <b>historical-basemaps</b> veri setinden,
            iller ve kıyılar <b>Natural Earth</b>'ten geliyor. Din ve kaynak dağılımı yaklaşıktır.</div>
        </div>` : `
        <div class="panel-box" style="margin-top:12px"><div class="sec-t">1 · Senaryo</div>
          <div class="scen-grid">${D.SCENARIOS.map(s2 => `
            <button class="scen ${opt.scenario === s2.id ? 'on' : ''}" data-scen="${s2.id}">
              <span class="si">${s2.ic}</span><span><b>${s2.name}</b>
              <em>${U.year(s2.year)} · ${s2.countries < 0 ? 'her il ayrı' : s2.countries + ' devlet'} · tur=${s2.ypt} yıl</em>
              <small>${s2.desc}</small></span></button>`).join('')}</div></div>

        <div class="panel-box" style="margin-top:12px"><div class="sec-t">2 · Dünya Ayarları</div>
          <div class="opt-grid">
            <div class="field"><label>Harita boyutu</label>
              <select class="inp" id="opSize">${Object.keys(SIZES).map(k =>
                `<option value="${k}" ${opt.size === k ? 'selected' : ''}>${SIZES[k].label} — ~${SIZES[k].provinces} il</option>`).join('')}</select></div>
            <div class="field"><label>Kara oranı <output id="opLandO">${Math.round(opt.landFrac * 100)}%</output></label>
              <input type="range" id="opLand" min="15" max="60" value="${Math.round(opt.landFrac * 100)}"></div>
            <div class="field"><label>Kıta sayısı <output id="opContO">${opt.continents || 'rastgele'}</output></label>
              <input type="range" id="opCont" min="0" max="10" value="${opt.continents}"></div>
            <div class="field"><label>Devlet sayısı <output id="opCntO">senaryo varsayılanı</output></label>
              <input type="range" id="opCnt" min="0" max="120" value="0"></div>
          </div>
        </div>`}

        <div class="panel-box" style="margin-top:12px">
          <div class="field" style="margin:0"><label>Tohum ${real ? '(deniz bölgeleri ve rastgelelik için)' : ''}</label>
            <div class="row"><input class="inp" id="opSeed" value="${opt.seed || ''}" placeholder="rastgele">
              <button class="btn tiny" id="opDice">🎲</button></div></div>
        </div>
        <div class="row" style="margin-top:14px;justify-content:center;gap:10px">
          <button class="btn" data-go="main">← Geri</button>
          <button class="gold-btn" id="opStart">${real ? 'Dünyayı Yükle' : 'Dünyayı Yarat'}</button>
        </div>`;
    } else if (stage === 'pick') {
      const list = g().alive().slice().sort((a, b) => b.provinces.length - a.provinces.length);
      st.innerHTML = `<div class="panel-box">
        <div class="sec-t">Medeniyetini Seç</div>
        <div class="row" style="margin-bottom:9px">
          <input class="inp grow" id="pkSearch" placeholder="Ülke ara…">
          <button class="btn" id="pkRandom">🎲 Rastgele</button>
        </div>
        <div class="hint">Haritada bir ile tıklayarak da o ülkeyi seçebilirsin.</div>
        <div class="cpick" id="pkList">${list.map(c => cpRow(c)).join('') || '<div class="empty">Bu senaryoda ülke yok — Sandbox ile kendin kur.</div>'}</div>
        <div class="row" style="margin-top:11px;justify-content:space-between">
          <button class="btn" data-go="new">← Ayarlar</button>
          ${list.length ? '' : '<button class="gold-btn" id="pkSpectate">Sandbox olarak başla</button>'}
        </div></div>`;
    } else if (stage === 'load') {
      st.innerHTML = `<div class="panel-box"><div class="sec-t">Kayıt Yuvaları</div>` +
        [1, 2, 3, 4, 5].map(i => {
          const raw = localStorage.getItem('aoh_slot' + i);
          let info = 'boş';
          if (raw) { try { const d = JSON.parse(raw); info = (d.name || 'Kayıt') + ' · ' + U.year(d.year) + ' · tur ' + d.turn; } catch (e) { } }
          return `<div class="card" style="margin-bottom:7px"><div class="row">
            <b class="grow">Yuva ${i}</b><span class="muted tiny">${U.esc(info)}</span>
            <button class="btn tiny" data-slot="${i}" ${raw ? '' : 'disabled'}>Yükle</button></div></div>`;
        }).join('') +
        `<div class="row" style="margin-top:10px"><button class="btn" data-go="main">← Geri</button></div></div>`;
    } else if (stage === 'help') {
      st.innerHTML = `<div class="panel-box" style="text-align:left">
        <div class="sec-t">Temel Oynanış</div>
        <p>Her tur illerinde <b>asker toplar</b>, <b>yapı inşa eder</b>, <b>teknolojiye yatırım</b> yapar ve ordularını komşu illere gönderirsin. Kendi ilini seç → panelin en üstündeki kaydıraçtan asker sayısını ayarla → altın çerçeveli komşu ile tıkla. Asker o anda gider; düşman iliyse savaş hemen çözülür. Savaşta olmadığın bir devlete tıklarsan tek onayla savaş ilan edip saldırırsın.</p>
        <div class="sec-t">Savaş</div>
        <p>Saldırı gücü askerin × askeri teknoloji × yönetim biçimi; savunma ise arazi, kale seviyesi ve savunanın teknolojisiyle çarpılır. Kazanırsan il el değiştirir, kaybedersen gönderdiğin ordu yok olur. Bir ilden çıkan asker o tur tekrar hareket edemez.</p>
        <div class="sec-t">Ekonomi & İstikrar</div>
        <p>Gelir nüfus, gelişmişlik, arazi, kaynak ve yapılara bağlıdır. Bir ilin panelinden <b>Geliştir</b> diyerek altın karşılığı gelişmişliğini yükseltebilirsin; bu hem geliri hem nüfus artışını besler. Ordu bakımı gelirden düşer; hazine eksiye düşerse askerler firar eder. Devlet dininden farklı iller daha az gelir üretir ve istikrarı düşürür.</p>
        <div class="sec-t">🤖 YZ Komutan</div>
        <p>Alt çubuktaki <b>YZ Komutan</b> (ya da <b>K</b>) ile ordularını yapay zekâya bırakabilirsin: her tur asker toplar, yedekleri cepheye yürütür ve savaşta olduğun devletlere birlikte saldırır. Ne kadar altın harcayacağını sen belirlersin; savaş ilanı, barış ve diplomasi yine senin elinde.</p>
        <div class="sec-t">Kurulabilir Medeniyetler</div>
        <p>Bir bölgenin veya kıtanın yeterli kısmını ele geçirince yeni bir medeniyet kurabilir, ad/renk/bayrak değiştirip teknoloji bonusu alırsın.</p>
        <div class="sec-t">Sandbox (F2)</div>
        <p>Fırçayla ülke boya, il ve ülke özelliklerini düzenle, ilişkileri ayarla, dünyayı yeniden dağıt, senaryo kaydet/yükle. Ctrl+Z / Ctrl+Y ile geri-ileri al.</p>
        <div class="sec-t">Hile Menüsü (F3)</div>
        <p>Sonsuz altın, tanrı modu, anında ilhak, tur atlama ve komut konsolu. Konsolda <code>yardım</code> yazarak tüm komutları görebilirsin.</p>
        <div class="sec-t">Kısayollar</div>
        <div class="grid2">
          <div class="kv"><span>Turu bitir</span><b>Space</b></div>
          <div class="kv"><span>Harita modu değiştir</span><b>M / 1-9</b></div>
          <div class="kv"><span>Haritayı sığdır</span><b>F</b></div>
          <div class="kv"><span>Başkente git</span><b>C</b></div>
          <div class="kv"><span>Tam ekran</span><b>T</b></div>
          <div class="kv"><span>YZ Komutan</span><b>K</b></div>
          <div class="kv"><span>Kaydır</span><b>WASD / Oklar / sürükle</b></div>
          <div class="kv"><span>Yakınlaş</span><b>Tekerlek / +−</b></div>
          <div class="kv"><span>Sandbox</span><b>F2</b></div>
          <div class="kv"><span>Hileler</span><b>F3</b></div>
          <div class="kv"><span>Seçimi iptal</span><b>Sağ tık / Esc</b></div>
          <div class="kv"><span>Menü</span><b>Esc</b></div>
        </div>
        <div class="row" style="margin-top:12px"><button class="btn" data-go="main">← Geri</button></div></div>`;
    }
    wireMenu();
  }

  function eraIcon(e) {
    const y = e.year;
    if (y < -900) return '🗿'; if (y < -300) return '🏺'; if (y < 400) return '🏛️';
    if (y < 900) return '⚔️'; if (y < 1300) return '🏰'; if (y < 1550) return '⛵';
    if (y < 1750) return '🔫'; if (y < 1860) return '🎩'; if (y < 1910) return '🚂';
    if (y < 1930) return '💣'; if (y < 1950) return '✈️'; if (y < 1980) return '☢️';
    return '🌍';
  }

  function cpRow(c) {
    return `<button class="cp" data-pick="${c.id}">
      <span class="fl" style="background:${g().flagCSS(c.flag)}"></span>
      <span class="nm">${U.esc(c.name)}</span>
      <span class="sz">${c.provinces.length}</span></button>`;
  }

  function wireMenu() {
    const st = $('#menuStage');
    st.querySelectorAll('[data-go]').forEach(b => b.onclick = () => {
      const to = b.dataset.go;
      if (to === 'resume') { closeMenu(); return; }
      stage = to; renderMenu();
    });
    st.querySelectorAll('[data-scen]').forEach(b => b.onclick = () => {
      opt.scenario = b.dataset.scen; renderMenu();
    });
    st.querySelectorAll('[data-world]').forEach(b => b.onclick = () => {
      opt.world = b.dataset.world; renderMenu();
    });
    st.querySelectorAll('[data-era]').forEach(b => b.onclick = () => {
      opt.era = b.dataset.era; renderMenu();
    });
    st.querySelectorAll('[data-slot]').forEach(b => b.onclick = () => {
      const raw = localStorage.getItem('aoh_slot' + b.dataset.slot);
      if (raw) loadSave(raw);
    });
    st.querySelectorAll('[data-pick]').forEach(b => b.onclick = () => choose(+b.dataset.pick));

    const sz = st.querySelector('#opSize'); if (sz) sz.onchange = () => opt.size = sz.value;
    const land = st.querySelector('#opLand');
    if (land) land.oninput = () => { opt.landFrac = +land.value / 100; st.querySelector('#opLandO').textContent = land.value + '%'; };
    const cont = st.querySelector('#opCont');
    if (cont) cont.oninput = () => { opt.continents = +cont.value; st.querySelector('#opContO').textContent = +cont.value || 'rastgele'; };
    const cnt = st.querySelector('#opCnt');
    if (cnt) cnt.oninput = () => {
      opt.countries = +cnt.value || null;
      st.querySelector('#opCntO').textContent = +cnt.value ? cnt.value + ' devlet' : 'senaryo varsayılanı';
    };
    const dice = st.querySelector('#opDice');
    if (dice) dice.onclick = () => { st.querySelector('#opSeed').value = Math.floor(Math.random() * 1e9); };
    const start = st.querySelector('#opStart');
    if (start) start.onclick = () => {
      const s = st.querySelector('#opSeed').value.trim();
      opt.seed = s ? (parseInt(s, 10) || hashStr(s)) : Math.floor(Math.random() * 4294967295);
      create();
    };
    const search = st.querySelector('#pkSearch');
    if (search) search.oninput = () => {
      const q = search.value.toLowerCase();
      const list = g().alive().filter(c => c.name.toLowerCase().includes(q))
        .sort((a, b) => b.provinces.length - a.provinces.length);
      st.querySelector('#pkList').innerHTML = list.map(cpRow).join('') || '<div class="empty">Sonuç yok</div>';
      st.querySelectorAll('[data-pick]').forEach(b => b.onclick = () => choose(+b.dataset.pick));
    };
    const rnd = st.querySelector('#pkRandom');
    if (rnd) rnd.onclick = () => { const l = g().alive(); if (l.length) choose(l[Math.floor(Math.random() * l.length)].id); };
    const spec = st.querySelector('#pkSpectate');
    if (spec) spec.onclick = () => {
      const c = AOH.Sandbox.newCountry();
      const free = g().G.provinces.find(p => !p.sea && p.owner < 0);
      if (free) g().setOwner(free.id, c.id);
      choose(c.id);
      AOH.Sandbox.show();
    };
  }

  function hashStr(s) {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }

  /* ══════════ world creation ══════════ */
  function create() {
    closeMenu();
    AOH.UI.loading(true, opt.world === 'real' ? 'Dünya haritası açılıyor…' : 'Dünya oluşturuluyor…', 0);
    setTimeout(() => {
      if (opt.world === 'real') return createReal();
      const sz = SIZES[opt.size];
      const cfg = {
        seed: opt.seed, scenario: opt.scenario,
        provinces: sz.provinces, gridW: sz.gridW, gridH: sz.gridH, cellSize: sz.cellSize,
        landFrac: opt.landFrac, continents: opt.continents || 0,
        countries: opt.countries
      };
      g().G.mapOpt = cfg;
      const steps = ['Tektonik plakalar kayıyor…', 'Kıtalar yükseliyor…', 'Nehirler yolunu buluyor…',
        'Kabileler yerleşiyor…', 'Sınırlar çiziliyor…', 'Krallıklar kuruluyor…'];
      g().newGame(cfg, p => {
        AOH.UI.loading(true, steps[Math.min(steps.length - 1, Math.floor(p * steps.length))], p);
      });
      AOH.UI.loading(false);
      AOH.Render.fit();
      AOH.Render.markDirty();
      const live = g().alive();
      if (!live.length) {
        const c = AOH.Sandbox.newCountry();
        const free = g().G.provinces.find(p => !p.sea);
        if (free) g().setOwner(free.id, c.id);
        choose(c.id); AOH.Sandbox.show();
        return;
      }
      Main.pickingCountry = true;
      stage = 'pick';
      $('#menu').hidden = false;
      renderMenu();
      AOH.UI.refresh();
    }, 60);
  }

  function createReal() {
    const steps = ['Kıyı şeritleri çiziliyor…', 'İller yerleştiriliyor…', 'Denizler bölünüyor…',
      'Sınırlar işleniyor…', 'Devletler kuruluyor…'];
    g().G.mapOpt = { era: opt.era, seed: opt.seed };
    AOH.RealGame.start({ era: opt.era, seed: opt.seed },
      p => AOH.UI.loading(true, steps[Math.min(steps.length - 1, Math.floor(p * steps.length))], p));
    AOH.UI.loading(false);
    AOH.Render.fit(); AOH.Render.markDirty();
    Main.pickingCountry = true;
    stage = 'pick';
    $('#menu').hidden = false;
    renderMenu();
    AOH.UI.refresh();
  }

  function pickCountryAt(pid) {
    const p = g().P(pid);
    if (p.owner < 0) { AOH.UI.toast('Bu il sahipsiz — listeden seç', 'bad'); return; }
    choose(p.owner);
  }

  function choose(cid) {
    const G = g().G;
    G.playerId = cid;
    G.countries.forEach(c => c.ai = c.id !== cid);
    Main.pickingCountry = false;
    started = true;
    closeMenu();
    g().computeAll();
    const me = g().player();
    if (me && me.capital >= 0) AOH.Render.centerOn(me.capital);
    g().log('👑 ' + me.name + ' tahtına oturdun', 'k');
    AOH.UI.refresh();
    AOH.UI.toast('Hoş geldin, ' + me.name, 'good');
  }

  function loadSave(raw) {
    closeMenu();
    AOH.UI.loading(true, 'Kayıt yükleniyor…', 0);
    setTimeout(() => {
      try {
        g().deserialize(raw, p => AOH.UI.loading(true, 'Dünya yeniden kuruluyor…', p));
        started = true;
        AOH.UI.loading(false);
        AOH.Render.fit(); AOH.Render.markDirty();
        const me = g().player();
        if (me && me.capital >= 0) AOH.Render.centerOn(me.capital);
        AOH.UI.refresh();
        AOH.UI.toast('Kayıt yüklendi', 'good');
      } catch (e) {
        AOH.UI.loading(false);
        AOH.UI.toast('Kayıt bozuk: ' + e.message, 'bad');
        openMenu(true, 'main');
      }
    }, 40);
  }

  function gameOver() {
    const G = g().G, me = g().player();
    const win = G.over === 'win' || G.over === true;
    const list = g().alive().slice().sort((a, b) => b.score - a.score);
    AOH.UI.modal({
      title: win ? '🏆 ZAFER' : '💀 YENİLGİ',
      body: `<p style="text-align:center;font:700 15px Cinzel,serif;color:${win ? '#e0b657' : '#e05c5c'}">
          ${win ? U.esc(me ? me.name : '') + ' dünyaya hükmediyor!' : 'Medeniyetin tarihe karıştı.'}</p>
        <div class="kv"><span>Yıl</span><b>${U.year(G.year)} (${G.turn} tur)</b></div>
        <div class="kv"><span>İl</span><b>${me ? me.provinces.length : 0} — dünyanın %${me ? (g().worldShare(me) * 100).toFixed(1) : 0}'i</b></div>
        <div class="kv"><span>Savaşlar</span><b>${G.stats.battles}</b></div>
        <div class="kv"><span>Fethedilen il</span><b>${G.stats.conquered}</b></div>
        <div class="sec-t" style="margin-top:10px">Son Sıralama</div>
        ${list.slice(0, 8).map((c, i) => `<div class="kv"><span>${i + 1}. ${U.esc(c.name)}</span><b>${U.fmt(c.score)}</b></div>`).join('')}`,
      actions: [
        { label: 'Haritada kal', cls: 'btn', fn: () => { G.over = false; } },
        { label: 'Ana Menü', cls: 'gold-btn', fn: () => { G.over = false; openMenu(true, 'main'); } }
      ]
    });
  }

  document.addEventListener('keydown', e => {
    if (!(e.ctrlKey || e.metaKey)) return;
    // leave text fields their own undo, and only rewind the world while the editor is open
    if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return;
    if (!AOH.Sandbox.isOpen()) return;
    if (e.key.toLowerCase() === 'z') { e.preventDefault(); AOH.Sandbox.undo(); }
    if (e.key.toLowerCase() === 'y') { e.preventDefault(); AOH.Sandbox.redo(); }
  });

  window.addEventListener('DOMContentLoaded', boot);
  if (document.readyState !== 'loading') setTimeout(boot, 0);

  Object.assign(Main, { boot, openMenu, closeMenu, create, choose, pickCountryAt, loadSave, gameOver, opt, SIZES });
  return Main;
})();
