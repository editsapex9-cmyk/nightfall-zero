(function () {
  let uavTimer = 0;
  let uavReady = false;
  let strikeReady = false;
  let lastKills = 0;
  let streakKills = 0;
  let plateCooldown = 0;
  let slideTimer = 0;
  let slideWasCrouching = false;
  let selectedWeaponKey = 'mk18';

  window.addEventListener('DOMContentLoaded', () => {
    const minimap = document.getElementById('cod-minimap');
    const mctx = minimap ? minimap.getContext('2d') : null;
    const uavPill = document.getElementById('ks-uav');
    const strikePill = document.getElementById('ks-strike');
    const platePill = document.getElementById('ks-plate');
    const killsEl = document.getElementById('hud-kills');
    const radioFeed = document.getElementById('radio-feed');

    function pushRadio(msg) {
      if (!radioFeed) return;
      const div = document.createElement('div');
      div.className = 'radio-msg';
      div.textContent = msg;
      radioFeed.appendChild(div);
      setTimeout(() => div.remove(), 3500);
    }

    // Loadout selector buttons in main menu
    document.querySelectorAll('.loadout-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.loadout-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        selectedWeaponKey = btn.dataset.weapon || 'mk18';
      });
    });

    // Apply selected loadout once game & viewmodels are ready
    const deployBtns = [
      document.getElementById('btn-play-raid'),
      document.getElementById('btn-play-sweep')
    ];
    deployBtns.forEach((b) => {
      if (!b) return;
      b.addEventListener('click', () => {
        let tries = 0;
        const applyLoadout = () => {
          tries++;
          const g = window.__GAME__;
          const hud = document.getElementById('hud');
          if (g && g.weapons && hud && !hud.classList.contains('hidden')) {
            if (typeof g.weapons.ensureViewmodelsMounted === 'function') {
              g.weapons.ensureViewmodelsMounted();
            }
            if (g.weapons.activeId !== selectedWeaponKey && typeof g.weapons.switchWeapon === 'function') {
              g.weapons.switchWeapon(selectedWeaponKey);
            }
            if (g.weapons.rootPivot) g.weapons.rootPivot.visible = true;
            if (typeof g.weapons.syncVisibility === 'function') g.weapons.syncVisibility();
          } else if (tries < 60) {
            setTimeout(applyLoadout, 150);
          }
        };
        setTimeout(applyLoadout, 150);
      });
    });

    // Track kills for Killstreaks (3 = UAV, 5 = Airstrike + Resupply)
    if (killsEl) {
      const obs = new MutationObserver(() => {
        const m = (killsEl.textContent || '').match(/\d+/);
        const k = m ? parseInt(m[0], 10) : 0;
        if (k > lastKills) {
          streakKills += k - lastKills;
          if (streakKills >= 3 && !uavReady) {
            uavReady = true;
            pushRadio('KILLSTREAK READY: [5] UAV RECON');
          }
          if (streakKills >= 5 && !strikeReady) {
            strikeReady = true;
            pushRadio('KILLSTREAK READY: [6] TACTICAL AIRSTRIKE');
          }
        } else if (k === 0) {
          streakKills = 0;
          uavReady = false;
          strikeReady = false;
          uavTimer = 0;
        }
        lastKills = k;
      });
      obs.observe(killsEl, { childList: true, characterData: true, subtree: true });
    }

    // Hotkeys: [4] Armor Plate, [5] UAV, [6] Tactical Strike, [Shift+C] Slide
    document.addEventListener('keydown', (e) => {
      const g = window.__GAME__;
      const hud = document.getElementById('hud');
      if (!g || !g.player || !hud || hud.classList.contains('hidden')) return;

      // [4] Manual Warzone Armor Plate Insert
      if (e.code === 'Digit4' && plateCooldown <= 0 && g.player.armor < 100) {
        plateCooldown = 1.1;
        g.player.armor = Math.min(100, g.player.armor + 34);
        if (g.sound && g.sound.playReloadSound) g.sound.playReloadSound('pouch_rustle');
        pushRadio('BALLISTIC PLATE INSERTED (+34 ARMOR)');
      }

      // [5] UAV Recon Killstreak
      if (e.code === 'Digit5' && uavReady) {
        uavReady = false;
        uavTimer = 20.0;
        if (g.sound && g.sound.playReloadSound) g.sound.playReloadSound('fire_mode');
        pushRadio('UAV ONLINE — ALL HOSTILES MARKED ON RADAR (20s)');
      }

      // [6] Tactical Airstrike + Resupply Killstreak
      if (e.code === 'Digit6' && strikeReady) {
        strikeReady = false;
        streakKills = 0;
        g.player.armor = 100;
        if (g.weapons) {
          g.weapons.flashbangs = Math.min(4, (g.weapons.flashbangs || 0) + 2);
          g.weapons.smokeGrenades = Math.min(4, (g.weapons.smokeGrenades || 0) + 2);
        }
        const foes = (g.enemies && g.enemies.enemies) ? g.enemies.enemies.filter((x) => x.state !== 'dead') : [];
        const targets = foes.slice(0, 3);
        targets.forEach((foe, idx) => {
          setTimeout(() => {
            if (!foe || foe.state === 'dead') return;
            const pos = foe.pos.clone();
            if (g.particles && g.particles.spawnExplosion) {
              g.particles.spawnExplosion(pos, g.map ? g.map.fireEmitters : []);
            }
            if (g.sound && g.sound.playExplosion) g.sound.playExplosion(pos, false);
            if (g.enemies && g.enemies.applyHit) {
              g.enemies.applyHit(foe.id, 'torso', 220, 1.0, pos, pos.clone().normalize());
            }
          }, idx * 280);
        });
        pushRadio('DANGER CLOSE — TACTICAL AIRSTRIKE INBOUND + RESUPPLY');
      }

      // [Shift + C] Tactical Slide Boost with smooth crouch dip
      if (e.code === 'KeyC' && e.shiftKey && slideTimer <= 0 && g.player.isSprinting && g.player.isSprinting()) {
        slideTimer = 0.48;
        slideWasCrouching = !!g.player.crouching;
        g.player.crouching = true;
        if (g.sound && g.sound.playReloadSound) g.sound.playReloadSound('pouch_rustle');
      }
    });

    // Main UI + Minimap + Slide Loop
    let prevTime = performance.now();
    let minimapAccum = 0;
    const hudEl = document.getElementById('hud');
    function tick(now) {
      requestAnimationFrame(tick);
      const dt = Math.min(0.05, (now - prevTime) / 1000);
      prevTime = now;

      if (uavTimer > 0) uavTimer = Math.max(0, uavTimer - dt);
      if (plateCooldown > 0) plateCooldown = Math.max(0, plateCooldown - dt);

      const g = window.__GAME__;
      const hudHidden = !hudEl || hudEl.classList.contains('hidden');
      if (g && g.player && slideTimer > 0) {
        slideTimer = Math.max(0, slideTimer - dt);
        const progress = slideTimer / 0.48;
        const speed = 3.2 + 4.8 * progress;
        const yaw = g.player.yaw || 0;
        const fwdX = -Math.sin(yaw);
        const fwdZ = -Math.cos(yaw);
        if (g.player.velocity) {
          g.player.velocity.x = fwdX * speed;
          g.player.velocity.z = fwdZ * speed;
        }
        if (slideTimer === 0) {
          g.player.crouching = slideWasCrouching;
        }
      }

      // Skip HUD & minimap canvas work while menu/pause is open
      if (hudHidden) return;

      // Update Killstreak HUD Pills
      if (uavPill) {
        uavPill.classList.toggle('ready', uavReady);
        uavPill.classList.toggle('active', uavTimer > 0);
        uavPill.textContent = uavTimer > 0 ? `پهپاد ${Math.ceil(uavTimer)}ث` : uavReady ? '[5] پهپاد آماده' : `پهپاد ${Math.min(3, streakKills)}/3`;
      }
      if (strikePill) {
        strikePill.classList.toggle('ready', strikeReady);
        strikePill.textContent = strikeReady ? '[6] حمله آماده' : `حمله ${Math.min(5, streakKills)}/5`;
      }
      if (platePill && g && g.player) {
        platePill.classList.toggle('ready', g.player.armor < 99);
      }

      // Throttle Live Tactical Minimap Radar to ~15 FPS (much lighter on CPU)
      minimapAccum += dt;
      if (mctx && g && g.player && minimapAccum >= 0.066) {
        minimapAccum = 0;
        const W = 136;
        const H = 136;
        const cx = W / 2;
        const cy = H / 2;
        const scale = 2.4;

        mctx.clearRect(0, 0, W, H);
        mctx.fillStyle = 'rgba(8, 14, 22, 0.85)';
        mctx.fillRect(0, 0, W, H);

        // Radar rings
        mctx.strokeStyle = 'rgba(56, 189, 248, 0.18)';
        mctx.lineWidth = 1;
        for (const r of [24, 48]) {
          mctx.beginPath();
          mctx.arc(cx, cy, r, 0, Math.PI * 2);
          mctx.stroke();
        }

        // Player FOV cone
        mctx.fillStyle = 'rgba(56, 189, 248, 0.10)';
        mctx.beginPath();
        mctx.moveTo(cx, cy);
        mctx.arc(cx, cy, 56, -Math.PI / 2 - 0.55, -Math.PI / 2 + 0.55);
        mctx.closePath();
        mctx.fill();

        // Sweep line when UAV active
        if (uavTimer > 0) {
          const ang = (now * 0.003) % (Math.PI * 2);
          mctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
          mctx.beginPath();
          mctx.moveTo(cx, cy);
          mctx.lineTo(cx + Math.cos(ang) * 64, cy + Math.sin(ang) * 64);
          mctx.stroke();
        }

        const pPos = g.player.pos;
        const yaw = g.player.yaw || 0;
        const cosY = Math.cos(yaw);
        const sinY = Math.sin(yaw);

        // Explosive drums on radar (subtle orange squares)
        const drums = (g.map && g.map.explosiveDrums) ? g.map.explosiveDrums : [];
        for (const drum of drums) {
          if (drum.exploded || !drum.mesh) continue;
          const dx = drum.mesh.position.x - pPos.x;
          const dz = drum.mesh.position.z - pPos.z;
          const rx = dx * cosY - dz * sinY;
          const rz = dx * sinY + dz * cosY;
          const bx = cx + rx * scale;
          const by = cy + rz * scale;
          if (bx < 4 || bx > W - 4 || by < 4 || by > H - 4) continue;
          mctx.fillStyle = 'rgba(251, 146, 60, 0.75)';
          mctx.fillRect(bx - 2, by - 2, 4, 4);
        }

        // Enemy blips (rotated relative to player yaw)
        const foes = (g.enemies && g.enemies.enemies) ? g.enemies.enemies : [];
        for (const foe of foes) {
          if (foe.state === 'dead') continue;
          const visibleOnRadar = uavTimer > 0 || foe.state === 'combat';
          if (!visibleOnRadar) continue;

          const dx = foe.pos.x - pPos.x;
          const dz = foe.pos.z - pPos.z;
          const rx = dx * cosY - dz * sinY;
          const rz = dx * sinY + dz * cosY;
          const bx = cx + rx * scale;
          const by = cy + rz * scale;
          if (bx < 4 || bx > W - 4 || by < 4 || by > H - 4) continue;

          mctx.fillStyle = foe.state === 'combat' ? '#ff3b30' : '#fbbf24';
          mctx.beginPath();
          mctx.arc(bx, by, 3.3, 0, Math.PI * 2);
          mctx.fill();
        }

        // Player arrow in center
        mctx.fillStyle = '#38bdf8';
        mctx.beginPath();
        mctx.moveTo(cx, cy - 6);
        mctx.lineTo(cx - 4.5, cy + 5);
        mctx.lineTo(cx + 4.5, cy + 5);
        mctx.closePath();
        mctx.fill();
      }
    }
    requestAnimationFrame(tick);
  });
})();
