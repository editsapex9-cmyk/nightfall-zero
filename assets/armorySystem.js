(function () {
  const WEAPONS = [
    {
      id: 'sidearm',
      name: 'GLOCK 17 GEN5',
      caliber: '9x19mm PARABELLUM',
      price: 0,
      damage: 44,
      hsMult: 2.8,
      rpm: 480,
      mag: 17,
      reload: 1.75,
      suppressed: false,
      stats: { dmg: 52, rpm: 48, acc: 82, mob: 96, stl: 25 },
      desc: 'Lightweight CQB sidearm with fast draw & reload.'
    },
    {
      id: 'mk18',
      name: 'MK18 MOD-1 SUPPRESSED',
      caliber: '5.56x45mm NATO SUB-SONIC',
      price: 850,
      damage: 42,
      hsMult: 3.0,
      rpm: 750,
      mag: 30,
      reload: 2.15,
      suppressed: true,
      stats: { dmg: 64, rpm: 86, acc: 92, mob: 76, stl: 95 },
      desc: 'Integrally suppressed CQB carbine. Ideal for stealth missions.'
    },
    {
      id: 'carbine',
      name: 'AKM 7.62 TACTICAL',
      caliber: '7.62x39mm M43',
      price: 1100,
      damage: 58,
      hsMult: 2.6,
      rpm: 620,
      mag: 30,
      reload: 2.30,
      suppressed: false,
      stats: { dmg: 92, rpm: 70, acc: 72, mob: 64, stl: 15 },
      desc: 'Heavy-caliber assault rifle with high armor penetration.'
    }
  ];

  const GEAR = [
    { id: 'plate', name: 'BALLISTIC PLATE REFILL', price: 200, desc: 'Restore armor to 100%' },
    { id: 'mags', name: 'EXTENDED AMMO (+2 MAGS)', price: 300, desc: '+2 reserve magazines for all guns' },
    { id: 'nades', name: 'TACTICAL ORDNANCE (+2/+2)', price: 250, desc: '+2 Flashbangs & +2 Smoke Grenades' }
  ];

  const SAVE_KEY = 'nfzero_player_save_v1';
  const VALID_IDS = new Set(['sidearm', 'mk18', 'carbine']);

  function loadProgress() {
    try {
      const raw = window.localStorage.getItem(SAVE_KEY);
      if (!raw) return null;
      const data = JSON.parse(raw);
      if (!data || typeof data !== 'object') return null;
      const c = Number.isFinite(data.cash) ? Math.min(999999, Math.max(0, Math.floor(data.cash))) : 1500;
      const list = Array.isArray(data.unlocked) ? data.unlocked.filter((id) => VALID_IDS.has(id)) : [];
      const set = new Set(['sidearm', 'mk18', ...list]);
      const sel = VALID_IDS.has(data.selectedId) && set.has(data.selectedId) ? data.selectedId : 'mk18';
      const tk = Number.isFinite(data.totalKills) ? Math.max(0, Math.floor(data.totalKills)) : 0;
      return { cash: c, unlocked: set, selectedId: sel, totalKills: tk };
    } catch {
      return null;
    }
  }

  function saveProgress() {
    try {
      window.localStorage.setItem(SAVE_KEY, JSON.stringify({
        cash,
        unlocked: Array.from(unlocked),
        selectedId,
        totalKills
      }));
    } catch {}
  }

  const saved = loadProgress();
  let cash = saved ? saved.cash : 1500;
  let unlocked = saved ? saved.unlocked : new Set(['sidearm', 'mk18']);
  let selectedId = saved ? saved.selectedId : 'mk18';
  let totalKills = saved ? saved.totalKills : 0;
  let lastKills = 0;

  // 3D Live Weapon Preview State
  let prevRenderer = null;
  let prevScene = null;
  let prevCam = null;
  let prevPivot = null;
  let prevModel = null;
  let prevRaf = 0;
  let dragRotY = 0.6;
  let dragging = false;
  let lastDragX = 0;

  function injectUI() {
    // Place prominent ARMORY & BUY button inside Loadout row AND footer
    const loadoutBtns = document.querySelector('#menu-screen .loadout-btn')?.parentElement;
    if (loadoutBtns && !document.getElementById('btn-open-armory-top')) {
      const topBtn = document.createElement('button');
      topBtn.id = 'btn-open-armory-top';
      topBtn.className = 'btn-primary';
      topBtn.type = 'button';
      topBtn.style.padding = '6px 12px';
      topBtn.style.fontSize = '11px';
      topBtn.textContent = 'ARMORY / BUY [B]';
      loadoutBtns.appendChild(topBtn);
      topBtn.addEventListener('click', openArmory);
    }

    const footer = document.querySelector('#menu-screen .menu-footer');
    if (footer && !document.getElementById('btn-open-armory')) {
      const btn = document.createElement('button');
      btn.id = 'btn-open-armory';
      btn.className = 'btn-primary';
      btn.type = 'button';
      btn.style.marginRight = '10px';
      btn.textContent = 'ARMORY & BUY MENU [B]';
      footer.prepend(btn);
      btn.addEventListener('click', openArmory);
    }

    // Quality Preset Row in Menu
    const badge = document.getElementById('auto-tune-badge');
    if (badge && !document.getElementById('quality-selector')) {
      const qWrap = document.createElement('div');
      qWrap.id = 'quality-selector';
      qWrap.className = 'quality-bar';
      qWrap.innerHTML = `
        <span class="env-label">GRAPHICS QUALITY:</span>
        <button class="q-btn" data-q="LOW" type="button">LOW (FAST FPS)</button>
        <button class="q-btn active" data-q="MED" type="button">MEDIUM</button>
        <button class="q-btn" data-q="HIGH" type="button">HIGH (BLOOM)</button>
      `;
      badge.parentNode.insertBefore(qWrap, badge);

      const curProf = window.__AUTO_TUNE__?.profile;
      const defQ = curProf === 'PERFORMANCE' ? 'LOW' : curProf === 'ULTRA' ? 'HIGH' : 'MED';
      qWrap.querySelectorAll('.q-btn').forEach((b) => {
        b.classList.toggle('active', b.dataset.q === defQ);
        b.addEventListener('click', () => {
          qWrap.querySelectorAll('.q-btn').forEach((x) => x.classList.remove('active'));
          b.classList.add('active');
          if (window.__SET_QUALITY__) window.__SET_QUALITY__(b.dataset.q);
        });
      });
    }

    // Armory Cash Pill in HUD
    const hud = document.getElementById('hud');
    if (hud && !document.getElementById('hud-cash-pill')) {
      const pill = document.createElement('div');
      pill.id = 'hud-cash-pill';
      pill.className = 'hud-cash-pill';
      pill.textContent = `$${cash}  [B] SHOP`;
      hud.appendChild(pill);
    }

    // Armory Modal
    if (!document.getElementById('armory-modal')) {
      const modal = document.createElement('div');
      modal.id = 'armory-modal';
      modal.className = 'overlay-screen hidden';
      modal.innerHTML = `
        <div class="terminal-card armory-card">
          <div class="terminal-top" style="justify-content:space-between;">
            <span>BLACKSITE ARMORY // WEAPON &amp; GEAR PROCUREMENT</span>
            <span id="armory-cash" class="armory-cash">$1,500</span>
          </div>
          <div class="armory-grid">
            <div class="armory-list">
              <div class="armory-sec-title">PRIMARY &amp; SIDEARM WEAPONS</div>
              <div id="armory-weapons"></div>
              <div class="armory-sec-title" style="margin-top:12px;">TACTICAL SUPPLY</div>
              <div id="armory-gear"></div>
            </div>
            <div class="armory-preview">
              <div class="armory-canvas-wrap">
                <canvas id="armory-3d-canvas" width="380" height="210"></canvas>
                <div class="armory-drag-hint">DRAG TO ROTATE 3D MODEL</div>
              </div>
              <div id="armory-detail-name" class="armory-wname">MK18 MOD-1</div>
              <div id="armory-detail-cal" class="armory-wcal">5.56x45mm NATO</div>
              <div id="armory-detail-desc" class="armory-wdesc"></div>
              <div id="armory-stats-bars" class="armory-bars"></div>
              <div class="armory-actions">
                <button id="armory-buy-btn" class="btn-primary" type="button">EQUIP WEAPON</button>
                <button id="armory-close-btn" class="btn-secondary" type="button">CLOSE [B]</button>
              </div>
            </div>
          </div>
        </div>
      `;
      document.getElementById('app').appendChild(modal);

      document.getElementById('armory-close-btn').addEventListener('click', closeArmory);
      document.getElementById('armory-buy-btn').addEventListener('click', buyOrEquipSelected);

      const cvs = document.getElementById('armory-3d-canvas');
      cvs.addEventListener('mousedown', (e) => { dragging = true; lastDragX = e.clientX; });
      window.addEventListener('mouseup', () => { dragging = false; });
      window.addEventListener('mousemove', (e) => {
        if (!dragging) return;
        dragRotY += (e.clientX - lastDragX) * 0.012;
        lastDragX = e.clientX;
      });
    }

    document.addEventListener('keydown', (e) => {
      if (e.code === 'KeyB' && !e.repeat) {
        const modal = document.getElementById('armory-modal');
        if (!modal) return;
        if (!modal.classList.contains('hidden')) {
          closeArmory();
        } else {
          const pause = document.getElementById('pause-screen');
          const end = document.getElementById('end-screen');
          if ((!pause || pause.classList.contains('hidden')) && (!end || end.classList.contains('hidden'))) {
            openArmory();
          }
        }
      }
    });

    // Track personal kills to award & persist tactical cash per player
    window.__ARMORY_AWARD__ = function (amount) {
      if (typeof amount !== 'number' || !Number.isFinite(amount) || amount <= 0) return;
      cash = Math.min(999999, cash + Math.floor(amount));
      updateCashUI();
      saveProgress();
    };

    const killsEl = document.getElementById('hud-kills');
    if (killsEl) {
      const obs = new MutationObserver(() => {
        const m = (killsEl.textContent || '').match(/\d+/);
        const val = m ? parseInt(m[0], 10) : 0;
        if (val > lastKills && !window.__COOP_CLIENT_ACTIVE__) {
          const diff = val - lastKills;
          cash = Math.min(999999, cash + diff * 150);
          totalKills += diff;
          updateCashUI();
          saveProgress();
        }
        lastKills = val;
      });
      obs.observe(killsEl, { childList: true, characterData: true, subtree: true });
    }

    // Sync saved loadout button on menu load
    document.querySelectorAll('.loadout-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.weapon === selectedId);
    });
  }

  function updateCashUI() {
    const c1 = document.getElementById('armory-cash');
    const c2 = document.getElementById('hud-cash-pill');
    if (c1) c1.textContent = `$${cash.toLocaleString()}`;
    if (c2) c2.textContent = `$${cash.toLocaleString()}  [B] SHOP`;
  }

  function renderList() {
    const wBox = document.getElementById('armory-weapons');
    const gBox = document.getElementById('armory-gear');
    if (!wBox || !gBox) return;

    wBox.innerHTML = '';
    for (const w of WEAPONS) {
      const owned = unlocked.has(w.id);
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'armory-item' + (selectedId === w.id ? ' active' : '');
      const left = document.createElement('span');
      left.textContent = w.name;
      const right = document.createElement('strong');
      right.textContent = owned ? 'OWNED' : `$${w.price}`;
      right.style.color = owned ? '#42e88a' : '#fbbf24';
      row.append(left, right);
      row.addEventListener('click', () => {
        selectedId = w.id;
        renderList();
        renderDetail();
        show3DWeapon(w.id);
      });
      wBox.appendChild(row);
    }

    gBox.innerHTML = '';
    for (const gear of GEAR) {
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'armory-item';
      const left = document.createElement('span');
      left.textContent = gear.name;
      const right = document.createElement('strong');
      right.textContent = `$${gear.price}`;
      right.style.color = cash >= gear.price ? '#fbbf24' : '#ff5e5e';
      row.append(left, right);
      row.addEventListener('click', () => buyGear(gear));
      gBox.appendChild(row);
    }
  }

  function renderDetail() {
    const w = WEAPONS.find((x) => x.id === selectedId) || WEAPONS[0];
    document.getElementById('armory-detail-name').textContent = w.name;
    document.getElementById('armory-detail-cal').textContent = `${w.caliber} • ${w.suppressed ? 'SUPPRESSED' : 'LOUD'} • ${w.mag} RDS`;
    document.getElementById('armory-detail-desc').textContent = w.desc;

    const bars = document.getElementById('armory-stats-bars');
    bars.innerHTML = '';
    const metrics = [
      ['DAMAGE', w.stats.dmg, `${w.damage} (${w.hsMult}x HS)`],
      ['FIRE RATE', w.stats.rpm, `${w.rpm} RPM`],
      ['ACCURACY', w.stats.acc, `${w.stats.acc}%`],
      ['HANDLING', w.stats.mob, `${w.reload}s RELOAD`],
      ['STEALTH', w.stats.stl, w.suppressed ? 'SILENCED' : 'HIGH NOISE']
    ];
    for (const [label, pct, val] of metrics) {
      const wrap = document.createElement('div');
      wrap.className = 'armory-stat-row';
      const top = document.createElement('div');
      top.className = 'armory-stat-top';
      const lSpan = document.createElement('span');
      lSpan.textContent = label;
      const vSpan = document.createElement('span');
      vSpan.textContent = val;
      top.append(lSpan, vSpan);
      const track = document.createElement('div');
      track.className = 'armory-stat-track';
      const fill = document.createElement('div');
      fill.className = 'armory-stat-fill';
      fill.style.width = `${pct}%`;
      track.appendChild(fill);
      wrap.append(top, track);
      bars.appendChild(wrap);
    }

    const btn = document.getElementById('armory-buy-btn');
    const owned = unlocked.has(w.id);
    if (owned) {
      btn.textContent = 'EQUIP WEAPON';
      btn.disabled = false;
    } else if (cash >= w.price) {
      btn.textContent = `BUY & EQUIP ($${w.price})`;
      btn.disabled = false;
    } else {
      btn.textContent = `NEED $${w.price} (CASH: $${cash})`;
      btn.disabled = true;
    }
  }

  function buyOrEquipSelected() {
    const w = WEAPONS.find((x) => x.id === selectedId);
    if (!w) return;
    if (!unlocked.has(w.id)) {
      if (cash < w.price) return;
      cash = Math.max(0, cash - w.price);
      unlocked.add(w.id);
      updateCashUI();
    }
    saveProgress();
    const g = window.__GAME__;
    if (g && g.weapons) {
      if (typeof g.weapons.ensureViewmodelsMounted === 'function') g.weapons.ensureViewmodelsMounted();
      if (typeof g.weapons.switchWeapon === 'function') g.weapons.switchWeapon(w.id);
      // Sync menu loadout button
      document.querySelectorAll('.loadout-btn').forEach((b) => {
        b.classList.toggle('active', b.dataset.weapon === w.id);
      });
    }
    renderList();
    renderDetail();
  }

  function buyGear(gear) {
    if (!gear || typeof gear.price !== 'number' || cash < gear.price) return;
    const g = window.__GAME__;
    cash = Math.max(0, cash - gear.price);
    updateCashUI();
    saveProgress();
    if (g && g.player && g.weapons) {
      if (gear.id === 'plate') g.player.armor = 100;
      if (gear.id === 'mags') {
        g.weapons.reserveMags.sidearm = Math.min(12, (g.weapons.reserveMags.sidearm || 0) + 2);
        g.weapons.reserveMags.mk18 = Math.min(12, (g.weapons.reserveMags.mk18 || 0) + 2);
        g.weapons.reserveMags.carbine = Math.min(12, (g.weapons.reserveMags.carbine || 0) + 2);
      }
      if (gear.id === 'nades') {
        g.weapons.flashbangs = Math.min(6, (g.weapons.flashbangs || 0) + 2);
        g.weapons.smokeGrenades = Math.min(6, (g.weapons.smokeGrenades || 0) + 2);
      }
    }
    renderList();
  }

  function init3DPreview() {
    const g = window.__GAME__;
    const cvs = document.getElementById('armory-3d-canvas');
    if (!g || !g.renderer || !g.scene || !g.camera || !cvs || prevRenderer) return;
    try {
      const RendererCtor = g.renderer.constructor;
      const SceneCtor = g.scene.constructor;
      const CamCtor = g.camera.constructor;
      const GroupCtor = g.weapons.rootPivot.constructor;

      prevRenderer = new RendererCtor({ canvas: cvs, alpha: true, antialias: true });
      prevRenderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      prevRenderer.setSize(380, 210, false);
      prevRenderer.toneMapping = g.renderer.toneMapping;
      prevRenderer.toneMappingExposure = 1.25;

      prevScene = new SceneCtor();
      prevCam = new CamCtor(36, 380 / 210, 0.05, 20);
      prevCam.position.set(0, 0.08, 0.92);

      // Copy lights from main scene types
      const DirCtor = g.weapons.flashlight.constructor;
      const AmbCtor = g.scene.children.find((c) => c.isHemisphereLight || c.isAmbientLight)?.constructor;
      if (AmbCtor) prevScene.add(new AmbCtor(0xdbeafe, 0x1e293b, 1.4));
      const key = new DirCtor(0xfff4e0, 4.5);
      key.position.set(1.2, 1.4, 1.8);
      prevScene.add(key);

      prevPivot = new GroupCtor();
      prevScene.add(prevPivot);
    } catch {}
  }

  function show3DWeapon(id) {
    init3DPreview();
    const g = window.__GAME__;
    if (!prevPivot || !g || !g.weapons) return;
    if (typeof g.weapons.ensureViewmodelsMounted === 'function') g.weapons.ensureViewmodelsMounted();

    if (prevModel) {
      prevPivot.remove(prevModel);
      prevModel = null;
    }

    const rig =
      id === 'sidearm' ? g.weapons.pistolRig :
      id === 'mk18' ? g.weapons.mk18Rig :
      g.weapons.rifleRig;

    if (rig && rig.root) {
      const clone = rig.root.clone(true);
      clone.visible = true;
      clone.position.set(0, 0, 0);
      clone.rotation.set(0, 0, 0);
      clone.traverse((o) => { if (o.isMesh || o.isGroup) o.visible = true; });
      if (id === 'sidearm') {
        clone.scale.setScalar(1.8);
        clone.position.set(0, -0.05, 0);
      } else {
        clone.scale.setScalar(0.92);
        clone.position.set(0, -0.04, 0);
      }
      prevModel = clone;
      prevPivot.add(prevModel);
    }
  }

  function previewLoop() {
    const modal = document.getElementById('armory-modal');
    if (!modal || modal.classList.contains('hidden')) {
      prevRaf = 0;
      return;
    }
    prevRaf = requestAnimationFrame(previewLoop);
    if (prevPivot && prevRenderer && prevScene && prevCam) {
      if (!dragging) dragRotY += 0.008;
      prevPivot.rotation.y = dragRotY;
      prevRenderer.render(prevScene, prevCam);
    }
  }

  function openArmory() {
    const modal = document.getElementById('armory-modal');
    if (!modal) return;
    if (document.pointerLockElement) document.exitPointerLock();
    modal.classList.remove('hidden');
    updateCashUI();
    renderList();
    renderDetail();
    show3DWeapon(selectedId);
    if (!prevRaf) previewLoop();
  }

  function closeArmory() {
    const modal = document.getElementById('armory-modal');
    if (modal) modal.classList.add('hidden');
    prevRaf = 0;
  }

  if (document.readyState !== 'loading') injectUI();
  else window.addEventListener('DOMContentLoaded', injectUI);
})();
