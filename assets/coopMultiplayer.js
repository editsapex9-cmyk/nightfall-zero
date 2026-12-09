(function () {
  const PEER_PREFIX = 'nfzero-coop-';
  let peer = null;
  let conn = null;
  let role = null; // 'host' | 'client' | null
  let connected = false;
  let roomCode = '';
  let partnerMesh = null;
  let partnerState = {
    x: 0, y: 0, z: 0, yaw: 0,
    hp: 100, armor: 100, crouch: false, flash: true,
    speed: 0, shooting: false,
    tx: 0, ty: 0, tz: 0, tyaw: 0
  };
  let sendAccum = 0;
  let enemySyncAccum = 0;
  let hooksInstalled = false;
  let minimapHooked = false;
  const clientEnemyMap = new Map();

  function injectCoopUI() {
    const card = document.querySelector('#menu-screen .terminal-card');
    if (!card || document.getElementById('coop-panel')) return;

    const panel = document.createElement('div');
    panel.id = 'coop-panel';
    panel.className = 'env-selector coop-panel';

    const lbl = document.createElement('span');
    lbl.className = 'env-label';
    lbl.textContent = '2P CO-OP (ONLINE):';

    const ctrls = document.createElement('div');
    ctrls.className = 'env-buttons coop-controls';

    const hostBtn = document.createElement('button');
    hostBtn.id = 'btn-coop-host';
    hostBtn.className = 'env-btn';
    hostBtn.type = 'button';
    hostBtn.textContent = 'HOST CO-OP';

    const codeInput = document.createElement('input');
    codeInput.id = 'coop-code-input';
    codeInput.className = 'coop-input';
    codeInput.type = 'text';
    codeInput.maxLength = 6;
    codeInput.inputMode = 'numeric';
    codeInput.pattern = '[0-9]{6}';
    codeInput.autocomplete = 'off';
    codeInput.placeholder = 'ROOM CODE';

    const joinBtn = document.createElement('button');
    joinBtn.id = 'btn-coop-join';
    joinBtn.className = 'env-btn';
    joinBtn.type = 'button';
    joinBtn.textContent = 'JOIN';

    const statusSpan = document.createElement('span');
    statusSpan.id = 'coop-status';
    statusSpan.className = 'coop-status';
    statusSpan.textContent = 'SOLO';

    ctrls.append(hostBtn, codeInput, joinBtn, statusSpan);
    panel.append(lbl, ctrls);

    const modeGrid = card.querySelector('.mode-grid');
    if (modeGrid) card.insertBefore(panel, modeGrid);
    else card.appendChild(panel);

    // Partner HUD pill (safe DOM construction)
    const hud = document.getElementById('hud');
    if (hud && !document.getElementById('hud-coop-ally')) {
      const ally = document.createElement('div');
      ally.id = 'hud-coop-ally';
      ally.className = 'coop-ally-pill hidden';
      const dot = document.createElement('span');
      dot.className = 'ally-dot';
      const nameSpan = document.createElement('span');
      nameSpan.textContent = 'ALLY P2';
      const hpStrong = document.createElement('strong');
      hpStrong.id = 'hud-ally-hp';
      hpStrong.textContent = '100%';
      ally.append(dot, nameSpan, hpStrong);
      hud.appendChild(ally);
    }

    hostBtn.addEventListener('click', startHost);
    joinBtn.addEventListener('click', startJoin);
  }

  function setStatus(txt, cls) {
    const el = document.getElementById('coop-status');
    if (!el) return;
    el.textContent = txt;
    el.className = 'coop-status' + (cls ? ' ' + cls : '');
  }

  function pushRadio(msg) {
    const feed = document.getElementById('radio-feed');
    if (!feed) return;
    const div = document.createElement('div');
    div.className = 'radio-msg';
    div.textContent = msg;
    feed.appendChild(div);
    setTimeout(() => div.remove(), 3500);
  }

  function ensurePeerLib(cb) {
    if (window.Peer) return cb();
    setStatus('LOADING P2P...', 'warn');
    const s = document.createElement('script');
    s.src = 'https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js';
    s.crossOrigin = 'anonymous';
    s.referrerPolicy = 'no-referrer';
    s.onload = cb;
    s.onerror = () => setStatus('OFFLINE / NO P2P', 'err');
    document.head.appendChild(s);
  }

  function genSecureCode() {
    if (window.crypto && window.crypto.getRandomValues) {
      const arr = new Uint32Array(1);
      window.crypto.getRandomValues(arr);
      return String(100000 + (arr[0] % 900000));
    }
    return String(Math.floor(100000 + Math.random() * 900000));
  }

  function startHost() {
    ensurePeerLib(() => {
      if (peer) peer.destroy();
      role = 'host';
      connected = false;
      roomCode = genSecureCode();
      setStatus(`CODE: ${roomCode} (WAITING...)`, 'warn');
      try { navigator.clipboard?.writeText(roomCode); } catch {}

      peer = new window.Peer(PEER_PREFIX + roomCode);
      peer.on('open', () => setStatus(`CODE: ${roomCode} (READY)`, 'warn'));
      peer.on('connection', (c) => {
        if (conn && conn.open) {
          c.close(); // Reject extra unauthorized peers (2P max)
          return;
        }
        conn = c;
        setupConn();
      });
      peer.on('error', () => setStatus('P2P ERROR — RETRY', 'err'));
    });
  }

  function startJoin() {
    const inp = document.getElementById('coop-code-input');
    const code = (inp?.value || '').trim().replace(/\D/g, '');
    if (code.length !== 6) {
      setStatus('ENTER 6-DIGIT CODE', 'err');
      return;
    }
    ensurePeerLib(() => {
      if (peer) peer.destroy();
      role = 'client';
      connected = false;
      roomCode = code;
      setStatus(`JOINING ${code}...`, 'warn');

      peer = new window.Peer();
      peer.on('open', () => {
        conn = peer.connect(PEER_PREFIX + code, { reliable: false });
        setupConn();
      });
      peer.on('error', () => setStatus('ROOM NOT FOUND', 'err'));
    });
  }

  function setupConn() {
    if (!conn) return;
    conn.on('open', () => {
      connected = true;
      setStatus(role === 'host' ? `P2 JOINED (${roomCode})` : `CONNECTED (${roomCode})`, 'ok');
      const allyPill = document.getElementById('hud-coop-ally');
      if (allyPill) allyPill.classList.remove('hidden');
      pushRadio(role === 'host' ? '[CO-OP]: PARTNER CONNECTED — DEPLOY WHEN READY' : '[CO-OP]: CONNECTED TO HOST — WAITING FOR DEPLOY');
    });
    conn.on('data', handleData);
    conn.on('close', () => {
      connected = false;
      setStatus('PARTNER DISCONNECTED', 'err');
      const allyPill = document.getElementById('hud-coop-ally');
      if (allyPill) allyPill.classList.add('hidden');
      removePartnerMesh();
    });
  }

  function send(msg) {
    if (conn && connected && conn.open) {
      try { conn.send(msg); } catch {}
    }
  }

  function spawnPartnerMesh() {
    const g = window.__GAME__;
    if (!g || !g.enemies || partnerMesh) return;
    try {
      const inst = g.enemies.createEnemy(g.player.pos.clone(), 0, true);
      if (!inst) return;
      // Remove enemy hitboxes so we don't shoot our teammate
      if (inst.hitMeshes) {
        for (const m of inst.hitMeshes) {
          delete m.userData.enemyId;
          delete m.userData.hitbox;
        }
      }
      if (inst.flashlight) {
        inst.flashlight.color.setHex(0x38bdf8);
        inst.flashlight.intensity = 10;
        inst.flashlight.distance = 16;
      }
      inst.state = 'patrol';
      partnerMesh = inst;
    } catch {}
  }

  function removePartnerMesh() {
    const g = window.__GAME__;
    if (partnerMesh && g && g.scene) {
      g.scene.remove(partnerMesh.group);
    }
    partnerMesh = null;
  }

  const VALID_MODES = new Set(['raid', 'sweep']);
  const VALID_TOD = new Set(['night', 'day']);
  const VALID_SCEN = new Set(['corridor', 'compound']);
  const VALID_HB = new Set(['head', 'torso', 'limb']);
  const VALID_ST = new Set(['patrol', 'investigate', 'combat', 'stunned', 'reload', 'dead']);
  const clampNum = (v, min, max, fb) => (typeof v === 'number' && Number.isFinite(v)) ? Math.min(max, Math.max(min, v)) : fb;
  let lastHitNetTime = 0;
  let hitBurstCount = 0;
  let lastAnyNetTime = 0;
  let anyBurstCount = 0;

  function handleData(msg) {
    const g = window.__GAME__;
    if (!msg || typeof msg !== 'object' || typeof msg.t !== 'string' || !g) return;

    // Global incoming P2P packet flood guard (max 60 packets/sec)
    const nowAll = performance.now();
    if (nowAll - lastAnyNetTime > 1000) {
      lastAnyNetTime = nowAll;
      anyBurstCount = 0;
    }
    if (++anyBurstCount > 60) return;

    if (msg.t === 'start' && role === 'client') {
      const mode = VALID_MODES.has(msg.mode) ? msg.mode : 'raid';
      const tod = VALID_TOD.has(msg.tod) ? msg.tod : 'night';
      const scen = VALID_SCEN.has(msg.scen) ? msg.scen : 'corridor';
      clientEnemyMap.clear();
      g.startGame(mode, tod, scen);
      return;
    }

    if (msg.t === 'p') {
      partnerState.tx = clampNum(msg.x, -250, 250, partnerState.tx);
      partnerState.ty = clampNum(msg.y, -20, 50, partnerState.ty);
      partnerState.tz = clampNum(msg.z, -250, 250, partnerState.tz);
      partnerState.tyaw = clampNum(msg.yaw, -100, 100, partnerState.tyaw);
      partnerState.hp = clampNum(msg.hp, 0, 100, partnerState.hp);
      partnerState.flash = Boolean(msg.fl);
      partnerState.crouch = Boolean(msg.cr);
      partnerState.speed = clampNum(msg.sp, 0, 15, 0);

      const allyHp = document.getElementById('hud-ally-hp');
      if (allyHp) allyHp.textContent = `${Math.round(partnerState.hp)}%`;

      if (msg.sh === true && partnerMesh && partnerMesh.muzzleFlash) {
        partnerMesh.muzzleFlash.visible = true;
        partnerMesh.muzzleFlashTimer = 0.06;
        if (g.sound && g.sound.playGunshot) {
          g.sound.playGunshot('mk18', partnerMesh.pos, false);
        }
      }
      return;
    }

    if (msg.t === 'hit' && role === 'host') {
      // Rate-limit incoming hit packets (max 20/sec) & clamp damage/hitbox
      if (nowAll - lastHitNetTime > 1000) {
        lastHitNetTime = nowAll;
        hitBurstCount = 0;
      }
      if (++hitBurstCount > 20) return;

      if (!Number.isInteger(msg.id) || msg.id < 0 || msg.id > 100000) return;
      const hb = VALID_HB.has(msg.hb) ? msg.hb : 'torso';
      const dmg = clampNum(msg.dmg, 1, 120, 35);
      const hs = clampNum(msg.hs, 1, 3.5, 2.0);
      g.enemies.applyHit(msg.id, hb, dmg, hs, g.player.pos, g.camera.getWorldDirection(g.player.pos.clone()));
      return;
    }

    if (msg.t === 'enemies' && role === 'client' && Array.isArray(msg.list)) {
      const safeList = [];
      const maxLen = Math.min(64, msg.list.length);
      for (let i = 0; i < maxLen; i++) {
        const it = msg.list[i];
        if (!it || typeof it !== 'object') continue;
        if (!Number.isInteger(it.id) || it.id < 0 || it.id > 100000) continue;
        safeList.push({
          id: it.id,
          x: clampNum(it.x, -250, 250, 0),
          y: clampNum(it.y, -20, 50, 0),
          z: clampNum(it.z, -250, 250, 0),
          yaw: clampNum(it.yaw, -100, 100, 0),
          hp: clampNum(it.hp, 0, 500, 100),
          st: VALID_ST.has(it.st) ? it.st : 'patrol'
        });
      }
      syncClientEnemies(
        safeList,
        clampNum(msg.wave, 1, 999, 1),
        clampNum(msg.kills, 0, 99999, 0)
      );
    }
  }

  function syncClientEnemies(list, wave, kills) {
    const g = window.__GAME__;
    if (!g || !g.enemies) return;
    const em = g.enemies;
    const seen = new Set();

    for (const item of list) {
      seen.add(item.id);
      let e = clientEnemyMap.get(item.id);
      if (!e) {
        const pos = g.player.pos.clone().set(item.x, item.y, item.z);
        e = em.createEnemy(pos, item.yaw, true);
        e.id = item.id;
        em.tagHitMeshes(e.hitMeshes, item.id);
        em.enemies.push(e);
        clientEnemyMap.set(item.id, e);
      }
      e._netX = item.x;
      e._netY = item.y;
      e._netZ = item.z;
      e._netYaw = item.yaw;
      e.hp = item.hp;
      e.state = item.st;
    }

    for (const [id, e] of clientEnemyMap.entries()) {
      if (!seen.has(id)) {
        clientEnemyMap.delete(id);
        const idx = em.enemies.indexOf(e);
        if (idx !== -1) em.enemies.splice(idx, 1);
        g.scene.remove(e.group);
      }
    }

    if (g.stats) {
      g.stats.wave = wave;
      g.stats.enemiesKilled = kills;
    }
  }

  function installHooks() {
    const g = window.__GAME__;
    if (!g || !g.enemies || !g.player || hooksInstalled) return;
    hooksInstalled = true;

    const origStart = g.startGame.bind(g);
    g.startGame = async function (mode, tod, scen) {
      removePartnerMesh();
      clientEnemyMap.clear();
      const res = await origStart(mode, tod, scen);
      if (connected && role === 'host') {
        send({ t: 'start', mode, tod: g.timeOfDay, scen: g.scenario });
      }
      if (connected) {
        setTimeout(spawnPartnerMesh, 400);
      }
      return res;
    };

    const origUpdate = g.enemies.update.bind(g.enemies);
    g.enemies.update = function (dt, pPos, pEye, col, wp, a5, a6, sCtx, a8, a9) {
      if (connected && role === 'client') {
        // Client smoothly interpolates host-synced enemies instead of running local AI
        const u = performance.now() * 0.001;
        for (const e of g.enemies.enemies) {
          if (e._netX !== undefined) {
            e.pos.x += (e._netX - e.pos.x) * Math.min(1, dt * 12);
            e.pos.y += (e._netY - e.pos.y) * Math.min(1, dt * 12);
            e.pos.z += (e._netZ - e.pos.z) * Math.min(1, dt * 12);
            e.yaw = e._netYaw;
            e.group.position.copy(e.pos);
            e.group.rotation.y = e.yaw;
            g.enemies.poseGlbSoldier(e, dt, u, e.state === 'combat' ? 2.8 : 0.8);
          }
        }
      } else {
        origUpdate(dt, pPos, pEye, col, wp, a5, a6, sCtx, a8, a9);
      }

      if (!connected) return;

      // Update Partner 3D Avatar
      if (!partnerMesh) spawnPartnerMesh();
      if (partnerMesh) {
        partnerState.x += (partnerState.tx - partnerState.x) * Math.min(1, dt * 14);
        partnerState.y += (partnerState.ty - partnerState.y) * Math.min(1, dt * 14);
        partnerState.z += (partnerState.tz - partnerState.z) * Math.min(1, dt * 14);
        partnerMesh.pos.set(partnerState.x, partnerState.y, partnerState.z);
        partnerMesh.yaw = partnerState.tyaw;
        partnerMesh.group.position.copy(partnerMesh.pos);
        partnerMesh.group.rotation.y = partnerMesh.yaw;
        if (partnerMesh.flashlight) {
          partnerMesh.flashlight.visible = !!partnerState.flash;
          partnerMesh.flashlight.intensity = partnerState.flash ? 12 : 0;
        }
        if (partnerMesh.muzzleFlashTimer > 0) {
          partnerMesh.muzzleFlashTimer -= dt;
          if (partnerMesh.muzzleFlashTimer <= 0 && partnerMesh.muzzleFlash) {
            partnerMesh.muzzleFlash.visible = false;
          }
        }
        g.enemies.poseGlbSoldier(partnerMesh, dt, performance.now() * 0.001, partnerState.speed);
      }

      // Send local player state at 20Hz
      sendAccum += dt;
      if (sendAccum >= 0.05) {
        sendAccum = 0;
        const vel = g.player.vel;
        const spd = vel ? Math.hypot(vel.x, vel.z) : 0;
        send({
          t: 'p',
          x: +g.player.pos.x.toFixed(2),
          y: +g.player.pos.y.toFixed(2),
          z: +g.player.pos.z.toFixed(2),
          yaw: +g.player.yaw.toFixed(3),
          hp: Math.round(g.player.hp),
          fl: !!g.weapons.flashlightOn,
          cr: !!g.player.crouching,
          sp: +spd.toFixed(2),
          sh: g.weapons.muzzleTimer > 0.01
        });
      }

      // Host sends enemy state snapshot at 12Hz
      if (role === 'host') {
        enemySyncAccum += dt;
        if (enemySyncAccum >= 0.083) {
          enemySyncAccum = 0;
          const list = g.enemies.enemies.map((e) => ({
            id: e.id,
            x: +e.pos.x.toFixed(2),
            y: +e.pos.y.toFixed(2),
            z: +e.pos.z.toFixed(2),
            yaw: +e.yaw.toFixed(2),
            hp: Math.round(e.hp),
            st: e.state
          }));
          send({
            t: 'enemies',
            list,
            wave: g.stats?.wave || 1,
            kills: g.stats?.enemiesKilled || 0
          });
        }
      }
    };

    // Client forwards bullet hits to Host & earns personal hit bounty
    const origHit = g.enemies.applyHit.bind(g.enemies);
    g.enemies.applyHit = function (id, hb, dmg, hs, pt, dir) {
      if (connected && role === 'client') {
        send({ t: 'hit', id, hb, dmg, hs });
        if (window.__ARMORY_AWARD__) window.__ARMORY_AWARD__(hb === 'head' ? 60 : 30);
        g.particles.spawnBulletImpact(pt, dir.clone().negate(), hb === 'head' ? 'armor' : 'flesh');
        return { killed: false, headshot: hb === 'head' };
      }
      return origHit(id, hb, dmg, hs, pt, dir);
    };

    // Expose partner state & client flag so progress/coins remain strictly personal
    window.__COOP_PARTNER__ = () => (connected ? partnerState : null);
    Object.defineProperty(window, '__COOP_CLIENT_ACTIVE__', {
      get: () => Boolean(connected && role === 'client'),
      configurable: true
    });
  }

  window.addEventListener('DOMContentLoaded', injectCoopUI);
  const timer = setInterval(() => {
    installHooks();
    if (hooksInstalled) clearInterval(timer);
  }, 150);
})();
