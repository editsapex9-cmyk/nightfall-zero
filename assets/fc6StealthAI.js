(function () {
  let installed = false;
  let meterEl = null;
  let arcEl = null;
  let labelEl = null;
  let corpseCheckAccum = 0;
  let lastBodyAlertTime = 0;

  // Dirty-check cache to prevent per-frame DOM style recalculation
  let lastVisible = false;
  let lastPct = -1;
  let lastWarn = false;
  let lastDanger = false;
  let lastLabel = '';

  // Pre-allocated scratch vectors for corpse LOS checks (zero GC allocations)
  let tmpEye = null;
  let tmpCorpse = null;
  let tmpToCorpse = null;

  function ensureDetectHud() {
    if (meterEl) return;
    const hud = document.getElementById('hud');
    if (!hud) return;

    const wrap = document.createElement('div');
    wrap.id = 'fc6-detect-meter';
    wrap.className = 'fc6-detect-meter';
    wrap.innerHTML =
      '<svg viewBox="0 0 80 80" width="80" height="80">' +
      '<circle class="fc6-detect-bg" cx="40" cy="40" r="30" />' +
      '<circle id="fc6-detect-arc" class="fc6-detect-arc" cx="40" cy="40" r="30" />' +
      '</svg>' +
      '<div id="fc6-detect-label" class="fc6-detect-label"></div>';
    hud.appendChild(wrap);
    meterEl = wrap;
    arcEl = document.getElementById('fc6-detect-arc');
    labelEl = document.getElementById('fc6-detect-label');
    if (arcEl) {
      arcEl.style.strokeDasharray = '188.5';
    }
  }

  function pushRadio(msg) {
    const feed = document.getElementById('radio-feed');
    if (!feed) return;
    const div = document.createElement('div');
    div.className = 'radio-msg';
    div.textContent = msg;
    feed.appendChild(div);
    setTimeout(() => div.remove(), 3400);
  }

  function popStealthBonus(isHeadshot) {
    const pop = document.getElementById('cod-score-popup');
    if (!pop) return;
    const item = document.createElement('div');
    item.className = 'cod-score-item' + (isHeadshot ? ' hs' : '');
    const pts = document.createElement('span');
    pts.className = 'cod-pts';
    pts.textContent = '+50';
    const lbl = document.createElement('span');
    lbl.className = 'cod-lbl';
    lbl.textContent = isHeadshot ? 'GHOST HEADSHOT' : 'STEALTH KILL';
    item.append(pts, lbl);
    pop.appendChild(item);
    setTimeout(() => item.remove(), 1650);
  }

  function updateDetectHud(maxAw, anyCombat, hudHidden) {
    ensureDetectHud();
    if (!meterEl || !arcEl) return;

    const shouldShow = !hudHidden && (maxAw >= 0.08 || anyCombat);
    if (!shouldShow) {
      if (lastVisible) {
        lastVisible = false;
        lastWarn = false;
        lastDanger = false;
        lastLabel = '';
        meterEl.classList.remove('visible', 'warn', 'danger');
        if (labelEl) labelEl.textContent = '';
      }
      return;
    }

    const pct = anyCombat ? 1 : Math.min(1, Math.max(0, maxAw));
    const warn = pct >= 0.45 && pct < 0.99 && !anyCombat;
    const danger = anyCombat || pct >= 0.99;
    const lbl = anyCombat ? '' : pct >= 0.72 ? 'SPOTTING!' : pct >= 0.32 ? 'SUSPICIOUS' : '';

    if (!lastVisible) {
      lastVisible = true;
      meterEl.classList.add('visible');
    }
    if (Math.abs(pct - lastPct) >= 0.015 || (pct === 1 && lastPct !== 1)) {
      lastPct = pct;
      arcEl.style.strokeDashoffset = (188.5 * (1 - pct)).toFixed(1);
    }
    if (warn !== lastWarn) {
      lastWarn = warn;
      meterEl.classList.toggle('warn', warn);
    }
    if (danger !== lastDanger) {
      lastDanger = danger;
      meterEl.classList.toggle('danger', danger);
    }
    if (lbl !== lastLabel && labelEl) {
      lastLabel = lbl;
      labelEl.textContent = lbl;
    }
  }

  function installStealthAI() {
    if (installed) return;
    const g = window.__GAME__;
    if (!g || !g.enemies || typeof g.enemies.evaluateStealthSight !== 'function') return;
    installed = true;

    const em = g.enemies;
    const origEval = em.evaluateStealthSight.bind(em);
    const origUpdate = em.update.bind(em);
    const origApplyHit = em.applyHit.bind(em);

    em.evaluateStealthSight = function (e, eyePos, playerPos, playerEyePos, colliders, stealthCtx) {
      if (e.awareness === undefined) e.awareness = 0;
      const now = performance.now() * 0.001;
      const dt = e._lastEval ? Math.min(0.1, Math.max(0.001, now - e._lastEval)) : 0.016;
      e._lastEval = now;

      const rawSeen = origEval(e, eyePos, playerPos, playerEyePos, colliders, stealthCtx);

      if (e.state === 'combat') {
        e.awareness = 1;
        return rawSeen;
      }

      if (rawSeen) {
        const dist = eyePos.distanceTo(playerEyePos);
        let baseSpeed = dist < 4.5 ? 2.75 : dist < 11 ? 1.15 : 0.52;
        if (stealthCtx && stealthCtx.playerCrouching) baseSpeed *= 0.58;
        if (stealthCtx && stealthCtx.playerFlashlightOn) baseSpeed *= 1.45;
        if (stealthCtx && !stealthCtx.daylight && !stealthCtx.playerFlashlightOn) baseSpeed *= 0.78;

        e.awareness = Math.min(1, e.awareness + baseSpeed * dt);

        if (e.awareness >= 0.36 && e.awareness < 1 && e.state === 'patrol') {
          e.state = 'investigate';
          e.lastKnownPlayerPos = playerPos.clone();
          e.investigateTimer = 8.5;
          if (g.map && g.map.waypoints) {
            const sWp = em.findNearestWaypoint(e.pos, g.map.waypoints);
            const tWp = em.findNearestWaypoint(playerPos, g.map.waypoints);
            e.path = em.findPath(sWp, tWp, g.map.waypoints);
            e.pathIndex = 0;
          }
          if (!e._suspChirp && em.sound && em.sound.playRadioChirp) {
            e._suspChirp = true;
            em.sound.playRadioChirp('enemy', eyePos);
          }
        }

        if (e.awareness >= 1) {
          if (!e._calloutStarted) {
            e._calloutStarted = true;
            e._calloutTimer = 0.85;
          }
          return true;
        }
        return false;
      } else {
        e.awareness = Math.max(0, e.awareness - 0.28 * dt);
        if (e.awareness < 0.15) e._suspChirp = false;
        return false;
      }
    };

    em.applyHit = function (id, hitbox, dmg, hsMult, hitPoint, dir) {
      const target = em.enemies.find((x) => x.id === id);
      const prevAw = target ? (target.awareness || 0) : 1;
      const wasAlert = target ? target.state === 'combat' : true;

      const res = origApplyHit(id, hitbox, dmg, hsMult, hitPoint, dir);
      if (res.killed) {
        if (!wasAlert && prevAw < 1) {
          popStealthBonus(res.headshot);
        }
      } else if (target) {
        target.awareness = 1;
        if (!target._calloutStarted) {
          target._calloutStarted = true;
          target._calloutTimer = 0.75;
        }
      }
      return res;
    };

    em.update = function (dt, playerPos, playerEyePos, colliders, waypoints, a5, a6, stealthCtx, a8, a9) {
      origUpdate(dt, playerPos, playerEyePos, colliders, waypoints, a5, a6, stealthCtx, a8, a9);

      const hudHidden = !!document.getElementById('hud')?.classList.contains('hidden');
      const now = performance.now() * 0.001;
      let maxAw = 0;
      let anyCombat = false;

      for (let i = 0; i < em.enemies.length; i++) {
        const e = em.enemies[i];
        if (e.state === 'dead') continue;
        if (e.state === 'combat') {
          anyCombat = true;
          if (e._calloutTimer > 0) {
            e._calloutTimer -= dt;
            if (e._calloutTimer <= 0 && !e._calloutSent) {
              e._calloutSent = true;
              em.alertNearbyBySound(e.pos, 20, waypoints);
            }
          }
        }
        if ((e.awareness || 0) > maxAw) maxAw = e.awareness || 0;
      }

      corpseCheckAccum += dt;
      if (corpseCheckAccum >= 0.5 && em.corpses && em.corpses.length > 0 && !hudHidden) {
        corpseCheckAccum = 0;
        if (!tmpEye) {
          const Vec3 = playerPos.constructor;
          tmpEye = new Vec3();
          tmpCorpse = new Vec3();
          tmpToCorpse = new Vec3();
        }
        for (let i = 0; i < em.enemies.length; i++) {
          const e = em.enemies[i];
          if (e.state !== 'patrol' && e.state !== 'investigate') continue;
          tmpEye.copy(e.pos);
          tmpEye.y += 1.5;
          for (let j = 0; j < em.corpses.length; j++) {
            const c = em.corpses[j];
            if (c._fc6Discovered) continue;
            if (e.pos.distanceToSquared(c.pos) > 132.25) continue;
            tmpToCorpse.copy(c.pos).sub(e.pos);
            if (em.isInForwardCone(e.yaw, tmpToCorpse, 0.35)) {
              tmpCorpse.copy(c.pos);
              tmpCorpse.y += 0.45;
              if (em.hasLineOfSight(tmpEye, tmpCorpse, colliders)) {
                c._fc6Discovered = true;
                e.state = 'investigate';
                e.lastKnownPlayerPos = c.pos.clone();
                e.investigateTimer = 12;
                e.awareness = Math.max(e.awareness || 0, 0.48);
                if (waypoints) {
                  const sWp = em.findNearestWaypoint(e.pos, waypoints);
                  const tWp = em.findNearestWaypoint(c.pos, waypoints);
                  e.path = em.findPath(sWp, tWp, waypoints);
                  e.pathIndex = 0;
                }
                if (now - lastBodyAlertTime > 6) {
                  lastBodyAlertTime = now;
                  pushRadio('[INTEL]: HOSTILE DISCOVERED A FALLEN COMRADE — STAY HIDDEN!');
                  if (em.sound && em.sound.playRadioChirp) em.sound.playRadioChirp('enemy', tmpEye);
                }
                break;
              }
            }
          }
        }
      }

      updateDetectHud(maxAw, anyCombat, hudHidden);
    };
  }

  const timer = setInterval(() => {
    installStealthAI();
    if (installed) clearInterval(timer);
  }, 150);
})();
