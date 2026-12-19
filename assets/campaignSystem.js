(function () {
  const SAVE_KEY = 'nfzero_campaign_save_v1';

  const MISSIONS = [
    {
      id: 0,
      code: 'ACT I',
      title: 'SILENT ENTRY',
      faTitle: 'ورود خاموش',
      sector: 'corridor',
      sectorLabel: 'SUB-LEVEL 09',
      mode: 'raid',
      targetKills: 6,
      reward: 500,
      briefing: 'نفوذ بی‌صدا به طبقه منفی ۹ بلک‌سایت و پاکسازی نگهبانان اولیه سندیکا.'
    },
    {
      id: 1,
      code: 'ACT II',
      title: 'BLACKOUT SWEEP',
      faTitle: 'پاکسازی تاریکی',
      sector: 'night',
      sectorLabel: 'OUTER YARD // NIGHT',
      mode: 'sweep',
      targetKills: 10,
      reward: 800,
      briefing: 'برق مجتمع قطع شده؛ حیاط بیرونی را در تاریکی از کمین نیروهای سندیکا پاکسازی کنید.'
    },
    {
      id: 2,
      code: 'ACT III',
      title: 'DAWN BREACH',
      faTitle: 'یورش سپیده‌دم',
      sector: 'day',
      sectorLabel: 'OUTER YARD // DAWN',
      mode: 'raid',
      targetKills: 14,
      reward: 1200,
      briefing: 'موج پشتیبانی سندیکا در سپیده‌دم رسیده؛ خط دفاعی حیاط را نگه دارید و دشمن را متوقف کنید.'
    },
    {
      id: 3,
      code: 'ACT IV',
      title: 'ZERO HOUR',
      faTitle: 'ساعت صفر',
      sector: 'corridor',
      sectorLabel: 'SUB-LEVEL 09 // CORE',
      mode: 'sweep',
      targetKills: 18,
      reward: 2000,
      briefing: 'آخرین هسته فرماندهی در قلب بلک‌سایت سنگر گرفته؛ پاکسازی نهایی برای اتمام عملیات.'
    }
  ];

  function genLocalId() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let s = '';
    for (let i = 0; i < 4; i++) s += chars[Math.floor(Math.random() * chars.length)];
    return `OP-${s}`;
  }

  function defaultState() {
    return {
      callsign: genLocalId(),
      currentMission: 0,
      unlockedMission: 0,
      completed: [],
      bestKills: {},
      started: false,
      activeMission: null,
      updatedAt: null
    };
  }

  function sanitizeState(raw) {
    const d = defaultState();
    if (!raw || typeof raw !== 'object') return d;
    d.callsign = typeof raw.callsign === 'string' && raw.callsign.trim()
      ? raw.callsign.trim().slice(0, 16)
      : d.callsign;
    d.unlockedMission = Number.isInteger(raw.unlockedMission)
      ? Math.max(0, Math.min(MISSIONS.length - 1, raw.unlockedMission))
      : 0;
    d.currentMission = Number.isInteger(raw.currentMission)
      ? Math.max(0, Math.min(d.unlockedMission, raw.currentMission))
      : 0;
    d.completed = Array.isArray(raw.completed)
      ? Array.from(new Set(raw.completed.filter((n) => Number.isInteger(n) && n >= 0 && n < MISSIONS.length)))
      : [];
    d.bestKills = (raw.bestKills && typeof raw.bestKills === 'object') ? raw.bestKills : {};
    d.started = !!raw.started;
    d.activeMission = (Number.isInteger(raw.activeMission) && raw.activeMission >= 0 && raw.activeMission < MISSIONS.length)
      ? raw.activeMission
      : null;
    d.updatedAt = typeof raw.updatedAt === 'string' ? raw.updatedAt : null;
    return d;
  }

  function loadState() {
    try {
      const s = window.localStorage.getItem(SAVE_KEY);
      if (!s) {
        const init = defaultState();
        window.localStorage.setItem(SAVE_KEY, JSON.stringify(init));
        return init;
      }
      return sanitizeState(JSON.parse(s));
    } catch {
      return defaultState();
    }
  }

  function saveState() {
    state.updatedAt = new Date().toISOString();
    try {
      window.localStorage.setItem(SAVE_KEY, JSON.stringify(state));
    } catch {}
  }

  let state = loadState();
  let missionCompleteAwarded = false;
  let lastHudKills = 0;

  function pushToast(msg, accent) {
    const feed = document.getElementById('radio-feed');
    if (feed) {
      const div = document.createElement('div');
      div.className = 'radio-msg';
      if (accent) div.style.color = accent;
      div.textContent = msg;
      feed.appendChild(div);
      setTimeout(() => div.remove(), 4200);
    }
  }

  // --- Cinematic Mission-Start Cutscene (CoD-style letterbox + typewriter) ---
  let cutsceneActive = false;
  let cutsceneTimer = null;

  function playMissionCutscene(m) {
    const old = document.getElementById('nfz-cutscene-overlay');
    if (old) old.remove();
    if (cutsceneTimer) { clearTimeout(cutsceneTimer); cutsceneTimer = null; }
    cutsceneActive = true;

    const wrap = document.createElement('div');
    wrap.id = 'nfz-cutscene-overlay';
    wrap.style.cssText = [
      'position:fixed', 'inset:0', 'z-index:9998',
      'pointer-events:auto', 'display:flex', 'flex-direction:column',
      'justify-content:space-between', 'background:rgba(2,5,10,0.42)',
      'transition:opacity 0.55s ease', 'font-family:system-ui,-apple-system,Segoe UI,Tahoma,sans-serif'
    ].join(';');

    const topBar = document.createElement('div');
    topBar.style.cssText = 'height:12vh;background:#020408;border-bottom:1px solid rgba(126,231,255,0.22);display:flex;align-items:flex-end;justify-content:space-between;padding:10px 26px;color:#7ee7ff;font-size:11px;letter-spacing:0.16em;';
    const topLeft = document.createElement('span');
    topLeft.textContent = `CLASSIFIED // ${state.callsign} // ${m.sectorLabel}`;
    const topRight = document.createElement('span');
    topRight.textContent = 'CAM-04 • LIVE FEED';
    topBar.append(topLeft, topRight);

    const center = document.createElement('div');
    center.style.cssText = 'flex:1;display:flex;flex-direction:column;justify-content:flex-end;padding:0 42px 34px;background:linear-gradient(to top, rgba(2,4,8,0.88), rgba(2,4,8,0) 62%);direction:rtl;';

    const actTag = document.createElement('div');
    actTag.style.cssText = 'font-size:12px;font-weight:700;color:#fbbf24;letter-spacing:0.16em;margin-bottom:4px;direction:ltr;text-align:right;';
    actTag.textContent = `${m.code} — ${m.title}`;

    const faH = document.createElement('div');
    faH.style.cssText = 'font-size:30px;font-weight:800;color:#f8fafc;text-shadow:0 4px 20px rgba(0,0,0,0.85);margin-bottom:8px;';
    faH.textContent = m.faTitle;

    const line = document.createElement('div');
    line.style.cssText = 'font-size:14px;color:#cbd5e1;max-width:620px;line-height:1.7;min-height:24px;';

    const goal = document.createElement('div');
    goal.style.cssText = 'margin-top:10px;font-size:12px;color:#7ee7ff;direction:ltr;text-align:right;letter-spacing:0.06em;';
    goal.textContent = `OBJECTIVE: ELIMINATE ${m.targetKills} HOSTILES  •  REWARD: +$${m.reward}`;

    center.append(actTag, faH, line, goal);

    const botBar = document.createElement('div');
    botBar.style.cssText = 'height:12vh;background:#020408;border-top:1px solid rgba(126,231,255,0.22);display:flex;align-items:flex-start;justify-content:space-between;padding:12px 26px;';

    const skipBtn = document.createElement('button');
    skipBtn.type = 'button';
    skipBtn.style.cssText = 'padding:6px 14px;border-radius:6px;border:1px solid rgba(126,231,255,0.45);background:rgba(12,24,38,0.8);color:#e6f7ff;font-size:11px;font-weight:700;letter-spacing:0.1em;cursor:pointer;';
    skipBtn.textContent = 'SKIP [SPACE]';

    const status = document.createElement('span');
    status.style.cssText = 'font-size:11px;color:#64748b;letter-spacing:0.12em;';
    status.textContent = 'OPERATION NIGHTFALL // BLACKSITE-09';

    botBar.append(status, skipBtn);
    wrap.append(topBar, center, botBar);
    document.body.appendChild(wrap);

    // Typewriter effect
    const fullText = m.briefing;
    let charIdx = 0;
    const typeId = setInterval(() => {
      if (!cutsceneActive || charIdx >= fullText.length) {
        clearInterval(typeId);
        return;
      }
      charIdx++;
      line.textContent = fullText.slice(0, charIdx);
    }, 34);

    // Subtle radio click if sound exists
    try {
      const g = window.__GAME__;
      if (g && g.sound && g.sound.playReloadSound) g.sound.playReloadSound('fire_mode');
    } catch {}

    function closeCutscene() {
      if (!cutsceneActive) return;
      cutsceneActive = false;
      clearInterval(typeId);
      if (cutsceneTimer) { clearTimeout(cutsceneTimer); cutsceneTimer = null; }
      window.removeEventListener('keydown', onSkipKey);
      wrap.style.opacity = '0';
      setTimeout(() => { if (wrap.parentNode) wrap.remove(); }, 560);
    }

    function onSkipKey(e) {
      if (e.code === 'Space' || e.code === 'Escape' || e.code === 'Enter') {
        e.preventDefault();
        closeCutscene();
      }
    }

    skipBtn.addEventListener('click', closeCutscene);
    window.addEventListener('keydown', onSkipKey);
    cutsceneTimer = setTimeout(closeCutscene, 5600);
  }

  // --- Enemy Archetype System (4 distinct classes using Soldier.glb @ full PBR quality) ---
  const ARCHETYPES = {
    RECON:     { label: 'RECON',     scale: 0.94, hp: 75,  tint: [0.68, 0.88, 0.66], speed: 1.22, bonus: 0 },
    RIFLEMAN:  { label: 'RIFLEMAN',  scale: 1.00, hp: 100, tint: [0.85, 0.88, 0.92], speed: 1.00, bonus: 0 },
    ENFORCER:  { label: 'ENFORCER',  scale: 1.08, hp: 175, tint: [0.46, 0.50, 0.58], speed: 0.86, bonus: 75 },
    COMMANDER: { label: 'COMMANDER', scale: 1.12, hp: 240, tint: [0.95, 0.48, 0.44], speed: 0.94, bonus: 250 }
  };
  const archMatCache = new Map();

  function pickArchetype(idx, missionId) {
    const mId = Number.isInteger(missionId) ? missionId : 0;
    if (mId >= 3 && idx === 0) return 'COMMANDER';
    if (mId >= 2 && idx === 0) return 'ENFORCER';
    const r = (idx * 37 + mId * 13) % 10;
    if (mId >= 2 && r >= 8) return 'COMMANDER';
    if (r >= 6) return 'ENFORCER';
    if (r <= 2) return 'RECON';
    return 'RIFLEMAN';
  }

  function applyArchetype(enemy, archKey) {
    if (!enemy || enemy._nfzArchApplied) return;
    const arch = ARCHETYPES[archKey] || ARCHETYPES.RIFLEMAN;
    enemy._nfzArchApplied = true;
    enemy._nfzArch = archKey;

    enemy.maxHp = arch.hp;
    enemy.hp = arch.hp;
    if (typeof enemy.moveSpeed === 'number') enemy.moveSpeed *= arch.speed;

    const root = enemy.mesh || enemy.group || enemy.root;
    if (root && root.scale && typeof root.scale.setScalar === 'function') {
      root.scale.setScalar(arch.scale);
      root.traverse((obj) => {
        if (!obj || !obj.isMesh || !obj.material) return;
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        const next = mats.map((mat) => {
          if (!mat || !mat.color) return mat;
          const ck = `${archKey}_${mat.uuid}`;
          if (!archMatCache.has(ck)) {
            const c = mat.clone();
            c.color.setRGB(
              Math.min(1, c.color.r * arch.tint[0]),
              Math.min(1, c.color.g * arch.tint[1]),
              Math.min(1, c.color.b * arch.tint[2])
            );
            archMatCache.set(ck, c);
          }
          return archMatCache.get(ck);
        });
        obj.material = Array.isArray(obj.material) ? next : next[0];
      });
    }
  }

  function tickEnemyDiversity() {
    const g = window.__GAME__;
    if (!g || !g.enemies || !Array.isArray(g.enemies.enemies)) return;
    const foes = g.enemies.enemies;
    let announcedHeavy = false;
    for (let i = 0; i < foes.length; i++) {
      const f = foes[i];
      if (!f) continue;
      if (!f._nfzArchApplied && f.state !== 'dead') {
        const archKey = pickArchetype(i, state.activeMission);
        applyArchetype(f, archKey);
        if (!announcedHeavy && (archKey === 'COMMANDER' || archKey === 'ENFORCER')) {
          announcedHeavy = true;
          pushToast(
            archKey === 'COMMANDER'
              ? '[INTEL]: SYNDICATE COMMANDER DETECTED (+$250 BOUNTY)'
              : '[INTEL]: HEAVY ENFORCER IN SECTOR',
            archKey === 'COMMANDER' ? '#f87171' : '#fbbf24'
          );
        }
      } else if (f._nfzArchApplied && f.state === 'dead' && !f._nfzBonusPaid) {
        f._nfzBonusPaid = true;
        const arch = ARCHETYPES[f._nfzArch];
        if (arch && arch.bonus > 0 && typeof window.__ARMORY_AWARD__ === 'function') {
          window.__ARMORY_AWARD__(arch.bonus);
          pushToast(`${arch.label} DOWN (+$${arch.bonus})`, '#fbbf24');
        }
      }
    }
  }

  setInterval(tickEnemyDiversity, 450);

  function selectSectorAndDeploy(missionIdx) {
    const m = MISSIONS[missionIdx];
    if (!m) return;
    state.started = true;
    state.currentMission = missionIdx;
    state.activeMission = missionIdx;
    saveState();
    missionCompleteAwarded = false;
    lastHudKills = 0;

    // Trigger existing menu sector + mode buttons so game engine loads cleanly
    const sectorBtnId =
      m.sector === 'corridor' ? 'btn-env-corridor' :
      m.sector === 'night' ? 'btn-env-night' : 'btn-env-day';
    const sectorBtn = document.getElementById(sectorBtnId);
    if (sectorBtn) sectorBtn.click();

    const modal = document.getElementById('nfz-campaign-modal');
    if (modal) modal.classList.add('hidden');

    setTimeout(() => {
      const modeBtn = document.getElementById(m.mode === 'sweep' ? 'btn-play-sweep' : 'btn-play-raid');
      if (modeBtn) modeBtn.click();
      setTimeout(() => {
        playMissionCutscene(m);
        updateTrackerTitle();
      }, 280);
    }, 120);
  }

  function completeMission(missionIdx, killsCount) {
    if (missionCompleteAwarded) return;
    const m = MISSIONS[missionIdx];
    if (!m) return;
    missionCompleteAwarded = true;

    const firstTime = !state.completed.includes(missionIdx);
    if (firstTime) {
      state.completed.push(missionIdx);
    }
    const prevBest = Number.isFinite(state.bestKills[missionIdx]) ? state.bestKills[missionIdx] : 0;
    if (killsCount > prevBest) state.bestKills[missionIdx] = killsCount;

    if (missionIdx + 1 < MISSIONS.length && state.unlockedMission < missionIdx + 1) {
      state.unlockedMission = missionIdx + 1;
    }
    if (missionIdx + 1 < MISSIONS.length) {
      state.currentMission = missionIdx + 1;
    }
    saveState();

    if (typeof window.__ARMORY_AWARD__ === 'function') {
      window.__ARMORY_AWARD__(firstTime ? m.reward : Math.round(m.reward * 0.4));
    }

    const rewardShown = firstTime ? m.reward : Math.round(m.reward * 0.4);
    pushToast(
      `MISSION COMPLETE: ${m.code} (+$${rewardShown}) • PROGRESS SAVED`,
      '#42e88a'
    );
    showNextMissionBanner(missionIdx);
    renderCampaignModal();
    refreshMenuButtons();
  }

  function showNextMissionBanner(missionIdx) {
    const existing = document.getElementById('nfz-mission-done-bar');
    if (existing) existing.remove();

    const nextIdx = missionIdx + 1;
    const hasNext = nextIdx < MISSIONS.length;
    const bar = document.createElement('div');
    bar.id = 'nfz-mission-done-bar';
    bar.style.cssText = [
      'position:fixed', 'top:84px', 'left:50%', 'transform:translateX(-50%)',
      'z-index:9990', 'background:rgba(8,16,26,0.94)',
      'border:1px solid rgba(66,232,138,0.55)', 'border-radius:10px',
      'padding:10px 16px', 'display:flex', 'align-items:center', 'gap:12px',
      'font-family:system-ui,-apple-system,Segoe UI,Tahoma,sans-serif',
      'color:#e6f7ff', 'box-shadow:0 12px 34px rgba(0,0,0,0.55)', 'direction:rtl'
    ].join(';');

    const txt = document.createElement('span');
    txt.style.cssText = 'font-size:13px;font-weight:700;color:#42e88a;';
    txt.textContent = hasNext
      ? `مرحله ${MISSIONS[missionIdx].code} تکمیل و ذخیره شد!`
      : 'کمپین NIGHTFALL // ZERO با موفقیت تکمیل شد!';

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.style.cssText = [
      'padding:6px 12px', 'border-radius:6px', 'border:1px solid #38bdf8',
      'background:rgba(56,189,248,0.2)', 'color:#e6f7ff',
      'font-size:12px', 'font-weight:700', 'cursor:pointer'
    ].join(';');
    btn.textContent = hasNext ? `شروع ${MISSIONS[nextIdx].code}` : 'بازگشت به منو';
    btn.addEventListener('click', () => {
      bar.remove();
      if (hasNext) {
        selectSectorAndDeploy(nextIdx);
      } else {
        const quit = document.getElementById('btn-quit') || document.getElementById('btn-end-menu');
        if (quit) quit.click();
      }
    });

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.style.cssText = 'background:transparent;border:none;color:#94a3b8;font-size:15px;cursor:pointer;';
    closeBtn.textContent = '✕';
    closeBtn.addEventListener('click', () => bar.remove());

    bar.append(txt, btn, closeBtn);
    document.body.appendChild(bar);
  }

  function updateTrackerTitle() {
    if (state.activeMission === null) return;
    const m = MISSIONS[state.activeMission];
    const titleEl = document.getElementById('fc6-op-title');
    if (titleEl && m) {
      titleEl.textContent = `${m.code}: ${m.title}`;
    }
  }

  function refreshMenuButtons() {
    const contBtn = document.getElementById('btn-campaign-continue');
    if (contBtn) {
      const m = MISSIONS[state.currentMission] || MISSIONS[0];
      contBtn.textContent = state.started
        ? `CONTINUE: ${m.code} // ${m.title}`
        : `START CAMPAIGN: ${m.code}`;
    }
    const csBadge = document.getElementById('nfz-callsign-label');
    if (csBadge) {
      csBadge.textContent = `OPERATOR: ${state.callsign} • ${state.completed.length}/${MISSIONS.length} DONE`;
    }
  }

  function renderCampaignModal() {
    const list = document.getElementById('nfz-campaign-list');
    if (!list) return;
    list.innerHTML = '';

    for (const m of MISSIONS) {
      const locked = m.id > state.unlockedMission;
      const done = state.completed.includes(m.id);
      const isCurrent = m.id === state.currentMission;

      const card = document.createElement('div');
      card.style.cssText = [
        'display:flex', 'align-items:center', 'justify-content:space-between',
        'gap:14px', 'padding:12px 14px', 'border-radius:10px',
        `border:1px solid ${done ? 'rgba(66,232,138,0.45)' : isCurrent ? 'rgba(56,189,248,0.55)' : 'rgba(255,255,255,0.12)'}`,
        `background:${locked ? 'rgba(15,23,42,0.45)' : 'rgba(15,23,42,0.85)'}`,
        `opacity:${locked ? '0.52' : '1'}`,
        'direction:rtl'
      ].join(';');

      const info = document.createElement('div');
      info.style.cssText = 'flex:1;';

      const header = document.createElement('div');
      header.style.cssText = 'display:flex;align-items:center;gap:8px;margin-bottom:4px;flex-wrap:wrap;';
      const code = document.createElement('span');
      code.style.cssText = 'font-size:11px;font-weight:700;color:#7ee7ff;direction:ltr;';
      code.textContent = `${m.code} — ${m.title}`;
      const badge = document.createElement('span');
      badge.style.cssText = `font-size:10px;font-weight:700;padding:2px 6px;border-radius:4px;background:${done ? 'rgba(66,232,138,0.18)' : locked ? 'rgba(148,163,184,0.15)' : 'rgba(251,191,36,0.18)'};color:${done ? '#42e88a' : locked ? '#94a3b8' : '#fbbf24'};`;
      badge.textContent = done ? 'تکمیل شده' : locked ? 'قفل' : 'آماده';
      header.append(code, badge);

      const brief = document.createElement('div');
      brief.style.cssText = 'font-size:12px;color:#cbd5e1;line-height:1.5;margin-bottom:4px;';
      brief.textContent = `${m.faTitle}: ${m.briefing}`;

      const meta = document.createElement('div');
      meta.style.cssText = 'font-size:11px;color:#94a3b8;direction:ltr;text-align:right;';
      meta.textContent = `Sector: ${m.sectorLabel} • Goal: ${m.targetKills} KIA • Reward: $${m.reward}`;

      info.append(header, brief, meta);

      const act = document.createElement('button');
      act.type = 'button';
      act.disabled = locked;
      act.style.cssText = [
        'padding:9px 14px', 'border-radius:8px', 'font-size:12px', 'font-weight:700',
        'white-space:nowrap', `cursor:${locked ? 'not-allowed' : 'pointer'}`,
        `border:1px solid ${done ? '#42e88a' : '#38bdf8'}`,
        `background:${locked ? 'transparent' : done ? 'rgba(66,232,138,0.14)' : 'rgba(56,189,248,0.2)'}`,
        `color:${locked ? '#64748b' : '#e6f7ff'}`
      ].join(';');
      act.textContent = locked ? 'قفل' : done ? 'تکرار مرحله' : 'شروع مرحله';
      act.addEventListener('click', () => selectSectorAndDeploy(m.id));

      card.append(info, act);
      list.appendChild(card);
    }

    const csInput = document.getElementById('nfz-callsign-input');
    if (csInput) csInput.value = state.callsign;
  }

  function injectUI() {
    const menuCard = document.querySelector('#menu-screen .terminal-card');
    const modeGrid = document.querySelector('#menu-screen .mode-grid');
    if (menuCard && modeGrid && !document.getElementById('nfz-campaign-bar')) {
      const bar = document.createElement('div');
      bar.id = 'nfz-campaign-bar';
      bar.style.cssText = [
        'display:flex', 'flex-wrap:wrap', 'align-items:center', 'justify-content:space-between',
        'gap:10px', 'margin:12px 0 6px', 'padding:10px 12px',
        'border-radius:10px', 'background:rgba(12,24,38,0.72)',
        'border:1px solid rgba(126,231,255,0.28)'
      ].join(';');

      const left = document.createElement('div');
      left.style.cssText = 'display:flex;flex-direction:column;gap:2px;';
      const lbl = document.createElement('span');
      lbl.id = 'nfz-callsign-label';
      lbl.style.cssText = 'font-size:10px;letter-spacing:0.1em;color:#7ee7ff;';
      const sub = document.createElement('span');
      sub.style.cssText = 'font-size:11px;color:#94a3b8;';
      sub.textContent = 'LOCAL DEVICE SAVE (INDEPENDENT PER SYSTEM)';
      left.append(lbl, sub);

      const right = document.createElement('div');
      right.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap;';

      const contBtn = document.createElement('button');
      contBtn.id = 'btn-campaign-continue';
      contBtn.type = 'button';
      contBtn.className = 'btn-primary';
      contBtn.style.cssText = 'padding:8px 14px;font-size:11px;';
      contBtn.addEventListener('click', () => selectSectorAndDeploy(state.currentMission));

      const openBtn = document.createElement('button');
      openBtn.type = 'button';
      openBtn.className = 'btn-secondary';
      openBtn.style.cssText = 'padding:8px 12px;font-size:11px;';
      openBtn.textContent = 'MISSIONS & SAVE';
      openBtn.addEventListener('click', () => {
        const modal = document.getElementById('nfz-campaign-modal');
        if (modal) {
          renderCampaignModal();
          modal.classList.remove('hidden');
        }
      });

      right.append(contBtn, openBtn);
      bar.append(left, right);
      menuCard.insertBefore(bar, modeGrid);
    }

    if (!document.getElementById('nfz-campaign-modal')) {
      const modal = document.createElement('div');
      modal.id = 'nfz-campaign-modal';
      modal.className = 'overlay-screen hidden';
      modal.style.zIndex = '9995';

      const card = document.createElement('div');
      card.className = 'terminal-card';
      card.style.cssText = 'width:min(720px,96vw);max-height:90vh;overflow-y:auto;';

      const top = document.createElement('div');
      top.className = 'terminal-top';
      top.style.justifyContent = 'space-between';
      const topTitle = document.createElement('span');
      topTitle.textContent = 'CAMPAIGN // NIGHTFALL STORY & LOCAL SAVE';
      const closeTop = document.createElement('button');
      closeTop.type = 'button';
      closeTop.className = 'btn-secondary';
      closeTop.style.cssText = 'padding:4px 10px;font-size:11px;';
      closeTop.textContent = 'CLOSE';
      closeTop.addEventListener('click', () => modal.classList.add('hidden'));
      top.append(topTitle, closeTop);

      // Local Operator Callsign row
      const profileRow = document.createElement('div');
      profileRow.style.cssText = 'display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin:12px 0;direction:rtl;';
      const pLbl = document.createElement('span');
      pLbl.style.cssText = 'font-size:12px;color:#cbd5e1;';
      pLbl.textContent = 'نام اپراتور (روی همین سیستم):';
      const csInput = document.createElement('input');
      csInput.id = 'nfz-callsign-input';
      csInput.type = 'text';
      csInput.maxLength = 16;
      csInput.style.cssText = 'padding:6px 10px;border-radius:6px;border:1px solid rgba(126,231,255,0.35);background:rgba(6,10,18,0.9);color:#e6f7ff;font-size:12px;width:150px;direction:ltr;';
      const saveNameBtn = document.createElement('button');
      saveNameBtn.type = 'button';
      saveNameBtn.className = 'btn-secondary';
      saveNameBtn.style.cssText = 'padding:6px 10px;font-size:11px;';
      saveNameBtn.textContent = 'ذخیره نام';
      saveNameBtn.addEventListener('click', () => {
        const val = csInput.value.trim().slice(0, 16);
        if (val) {
          state.callsign = val;
          saveState();
          refreshMenuButtons();
        }
      });
      profileRow.append(pLbl, csInput, saveNameBtn);

      const list = document.createElement('div');
      list.id = 'nfz-campaign-list';
      list.style.cssText = 'display:flex;flex-direction:column;gap:10px;margin:10px 0 14px;';

      // Export / Import / Reset Save controls
      const footer = document.createElement('div');
      footer.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px;justify-content:space-between;align-items:center;margin-top:8px;direction:rtl;';

      const ioBtns = document.createElement('div');
      ioBtns.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap;';

      const expBtn = document.createElement('button');
      expBtn.type = 'button';
      expBtn.className = 'btn-secondary';
      expBtn.style.cssText = 'padding:7px 11px;font-size:11px;';
      expBtn.textContent = 'بکاپ سیو (دانلود)';
      expBtn.addEventListener('click', () => {
        const payload = {
          campaign: state,
          armory: (() => {
            try { return JSON.parse(window.localStorage.getItem('nfzero_player_save_v1') || 'null'); } catch { return null; }
          })()
        };
        const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `nightfall-save-${state.callsign}.json`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 1500);
      });

      const impInput = document.createElement('input');
      impInput.type = 'file';
      impInput.accept = 'application/json,.json';
      impInput.style.display = 'none';
      impInput.addEventListener('change', () => {
        const file = impInput.files && impInput.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
          try {
            const parsed = JSON.parse(String(reader.result || '{}'));
            if (parsed.campaign) {
              state = sanitizeState(parsed.campaign);
              saveState();
            }
            if (parsed.armory && typeof parsed.armory === 'object') {
              window.localStorage.setItem('nfzero_player_save_v1', JSON.stringify(parsed.armory));
            }
            renderCampaignModal();
            refreshMenuButtons();
            location.reload();
          } catch {}
        };
        reader.readAsText(file);
      });

      const impBtn = document.createElement('button');
      impBtn.type = 'button';
      impBtn.className = 'btn-secondary';
      impBtn.style.cssText = 'padding:7px 11px;font-size:11px;';
      impBtn.textContent = 'بازیابی سیو';
      impBtn.addEventListener('click', () => impInput.click());

      const resetBtn = document.createElement('button');
      resetBtn.type = 'button';
      resetBtn.className = 'btn-danger';
      resetBtn.style.cssText = 'padding:7px 11px;font-size:11px;';
      resetBtn.textContent = 'ریست سیو این سیستم';
      resetBtn.addEventListener('click', () => {
        if (!confirm('پیشرفت کمپین فقط روی همین مرورگر پاک شود؟')) return;
        const keepName = state.callsign;
        state = defaultState();
        state.callsign = keepName;
        saveState();
        renderCampaignModal();
        refreshMenuButtons();
      });

      ioBtns.append(expBtn, impBtn, impInput);
      footer.append(ioBtns, resetBtn);

      card.append(top, profileRow, list, footer);
      modal.appendChild(card);
      (document.getElementById('app') || document.body).appendChild(modal);
    }

    refreshMenuButtons();

    // Watch kills to detect mission completion & auto-save progress per local device
    const killsEl = document.getElementById('hud-kills');
    if (killsEl) {
      const obs = new MutationObserver(() => {
        if (state.activeMission === null || missionCompleteAwarded) return;
        const m = (killsEl.textContent || '').match(/\d+/);
        const kills = m ? parseInt(m[0], 10) : 0;
        if (kills === 0 && lastHudKills > 0) {
          missionCompleteAwarded = false;
        }
        lastHudKills = kills;
        const mission = MISSIONS[state.activeMission];
        if (mission && kills >= mission.targetKills) {
          completeMission(mission.id, kills);
        }
        updateTrackerTitle();
      });
      obs.observe(killsEl, { childList: true, characterData: true, subtree: true });
    }
  }

  if (document.readyState !== 'loading') injectUI();
  else window.addEventListener('DOMContentLoaded', injectUI);
})();
