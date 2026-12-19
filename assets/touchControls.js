(function () {
  function detectTouchMobile() {
    try {
      if (window.Capacitor && typeof window.Capacitor.isNativePlatform === 'function' && window.Capacitor.isNativePlatform()) {
        return true;
      }
    } catch {}
    const ua = navigator.userAgent || '';
    if (/android|iphone|ipad|ipod|mobile|tablet/i.test(ua)) return true;
    if (typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches) return true;
    if ('ontouchstart' in window || navigator.maxTouchPoints > 0) return true;
    return false;
  }

  if (!detectTouchMobile()) return;

  const STORAGE_KEY = 'nfzero_touch_settings_v1';
  const defaultSettings = {
    sens: 1.0,
    scale: 1.0,
    aimAssist: true,
    haptics: true
  };

  function loadSettings() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return { ...defaultSettings };
      const parsed = JSON.parse(raw);
      return {
        sens: Math.max(0.4, Math.min(2.2, Number(parsed.sens) || 1.0)),
        scale: Math.max(0.8, Math.min(1.25, Number(parsed.scale) || 1.0)),
        aimAssist: typeof parsed.aimAssist === 'boolean' ? parsed.aimAssist : true,
        haptics: typeof parsed.haptics === 'boolean' ? parsed.haptics : true
      };
    } catch {
      return { ...defaultSettings };
    }
  }

  function saveSettings(s) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
    } catch {}
  }

  const cfg = loadSettings();

  function pulse(ms) {
    if (!cfg.haptics) return;
    try {
      if (navigator.vibrate) navigator.vibrate(ms);
    } catch {}
  }

  function fireKey(code, key, down) {
    try {
      const ev = new KeyboardEvent(down ? 'keydown' : 'keyup', {
        code,
        key,
        bubbles: true,
        cancelable: true
      });
      document.dispatchEvent(ev);
      window.dispatchEvent(ev);
    } catch {}
  }

  function fireMouse(button, down) {
    try {
      const target = document.querySelector('#viewport canvas') || document.body;
      const ev = new MouseEvent(down ? 'mousedown' : 'mouseup', {
        button,
        buttons: down ? (button === 0 ? 1 : 2) : 0,
        bubbles: true,
        cancelable: true
      });
      target.dispatchEvent(ev);
    } catch {}
  }

  function getAimAssistFactor(g) {
    if (!cfg.aimAssist || !g || !g.enemies || !Array.isArray(g.enemies.enemies) || !g.player || !g.player.pos) {
      return 1.0;
    }
    const px = g.player.pos.x;
    const pz = g.player.pos.z;
    const pYaw = g.player.yaw || 0;
    const fx = -Math.sin(pYaw);
    const fz = -Math.cos(pYaw);
    for (let i = 0; i < g.enemies.enemies.length; i++) {
      const e = g.enemies.enemies[i];
      if (!e || e.state === 'dead' || !e.pos) continue;
      const dx = e.pos.x - px;
      const dz = e.pos.z - pz;
      const distSq = dx * dx + dz * dz;
      if (distSq < 1.5 || distSq > 900) continue;
      const dist = Math.sqrt(distSq);
      const dot = (dx * fx + dz * fz) / dist;
      if (dot > 0.988) return 0.58;
    }
    return 1.0;
  }

  function buildControls() {
    if (document.getElementById('nfz-touch-ui')) return true;
    const hud = document.getElementById('hud');
    if (!hud) return false;

    const root = document.createElement('div');
    root.id = 'nfz-touch-ui';
    root.style.cssText = 'position:fixed;inset:0;z-index:8500;pointer-events:none;touch-action:none;user-select:none;-webkit-user-select:none;';

    // Left Virtual Joystick (WASD)
    const joyBase = document.createElement('div');
    joyBase.style.cssText = 'position:fixed;left:22px;bottom:22px;width:132px;height:132px;border-radius:50%;background:rgba(10,18,30,0.46);border:2px solid rgba(126,231,255,0.52);pointer-events:auto;touch-action:none;transform-origin:left bottom;';
    const joyKnob = document.createElement('div');
    joyKnob.style.cssText = 'position:absolute;left:50%;top:50%;width:54px;height:54px;margin:-27px 0 0 -27px;border-radius:50%;background:rgba(126,231,255,0.55);border:2px solid #e0f7ff;box-shadow:0 0 12px rgba(126,231,255,0.35);transition:transform 0.04s linear;';
    joyBase.appendChild(joyKnob);

    let joyId = null;
    const keysDown = { w: false, s: false, a: false, d: false };
    function setMoveKey(name, code, key, active) {
      if (keysDown[name] === active) return;
      keysDown[name] = active;
      fireKey(code, key, active);
    }
    function resetJoy() {
      joyId = null;
      joyKnob.style.transform = 'translate(0px, 0px)';
      setMoveKey('w', 'KeyW', 'w', false);
      setMoveKey('s', 'KeyS', 's', false);
      setMoveKey('a', 'KeyA', 'a', false);
      setMoveKey('d', 'KeyD', 'd', false);
    }
    function updateJoy(touch) {
      const rect = joyBase.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const maxR = rect.width * 0.36;
      let dx = touch.clientX - cx;
      let dy = touch.clientY - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > maxR) {
        dx = (dx / dist) * maxR;
        dy = (dy / dist) * maxR;
      }
      joyKnob.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`;
      const dead = maxR * 0.25;
      setMoveKey('w', 'KeyW', 'w', dy < -dead);
      setMoveKey('s', 'KeyS', 's', dy > dead);
      setMoveKey('a', 'KeyA', 'a', dx < -dead);
      setMoveKey('d', 'KeyD', 'd', dx > dead);
    }
    joyBase.addEventListener('touchstart', (e) => {
      if (joyId !== null) return;
      const t = e.changedTouches[0];
      joyId = t.identifier;
      updateJoy(t);
    }, { passive: true });
    joyBase.addEventListener('touchmove', (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === joyId) updateJoy(t);
      }
    }, { passive: true });
    joyBase.addEventListener('touchend', (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === joyId) resetJoy();
      }
    }, { passive: true });
    joyBase.addEventListener('touchcancel', resetJoy, { passive: true });

    // Right Touch-Look Area
    const lookZone = document.createElement('div');
    lookZone.style.cssText = 'position:fixed;right:0;top:14%;width:54%;height:70%;pointer-events:auto;touch-action:none;';
    let lookId = null;
    let lastX = 0;
    let lastY = 0;
    lookZone.addEventListener('touchstart', (e) => {
      if (lookId !== null) return;
      const t = e.changedTouches[0];
      lookId = t.identifier;
      lastX = t.clientX;
      lastY = t.clientY;
    }, { passive: true });
    lookZone.addEventListener('touchmove', (e) => {
      const g = window.__GAME__;
      for (const t of e.changedTouches) {
        if (t.identifier !== lookId) continue;
        const dx = t.clientX - lastX;
        const dy = t.clientY - lastY;
        lastX = t.clientX;
        lastY = t.clientY;
        if (g && g.player) {
          const baseSens = 0.0042 * (g.settings && g.settings.sensitivity ? g.settings.sensitivity : 1);
          const sens = baseSens * cfg.sens * getAimAssistFactor(g);
          if (typeof g.player.yaw === 'number') g.player.yaw -= dx * sens;
          if (typeof g.player.pitch === 'number') {
            g.player.pitch = Math.max(-1.25, Math.min(1.25, g.player.pitch - dy * sens));
          }
        }
      }
    }, { passive: true });
    function endLook(e) {
      for (const t of e.changedTouches) {
        if (t.identifier === lookId) lookId = null;
      }
    }
    lookZone.addEventListener('touchend', endLook, { passive: true });
    lookZone.addEventListener('touchcancel', endLook, { passive: true });

    // Scalable right action cluster
    const rightCluster = document.createElement('div');
    rightCluster.style.cssText = 'position:fixed;right:0;bottom:0;width:230px;height:210px;pointer-events:none;transform-origin:right bottom;';

    function makeBtn(label, style, onStart, onEnd, parent) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = label;
      b.style.cssText = 'position:fixed;pointer-events:auto;touch-action:none;border-radius:50%;font-family:Rosha,PinarPro,system-ui,sans-serif;font-weight:700;color:#f0f9ff;background:rgba(10,18,30,0.58);border:1.5px solid rgba(126,231,255,0.52);display:flex;align-items:center;justify-content:center;backdrop-filter:blur(4px);' + style;
      b.addEventListener('touchstart', (e) => {
        e.preventDefault();
        b.style.transform = 'scale(0.92)';
        if (onStart) onStart();
      }, { passive: false });
      b.addEventListener('touchend', (e) => {
        e.preventDefault();
        b.style.transform = 'scale(1)';
        if (onEnd) onEnd();
      }, { passive: false });
      b.addEventListener('touchcancel', () => {
        b.style.transform = 'scale(1)';
        if (onEnd) onEnd();
      });
      if (parent) parent.appendChild(b);
      return b;
    }

    makeBtn(
      'شلیک',
      'position:absolute;right:22px;bottom:28px;width:84px;height:84px;font-size:15px;border-color:#f87171;background:rgba(185,28,28,0.58);box-shadow:0 0 18px rgba(239,68,68,0.35);',
      () => { pulse(18); fireMouse(0, true); },
      () => fireMouse(0, false),
      rightCluster
    );
    makeBtn(
      'نشونه',
      'position:absolute;right:122px;bottom:44px;width:62px;height:62px;font-size:12px;',
      () => { pulse(10); fireMouse(2, true); },
      () => fireMouse(2, false),
      rightCluster
    );
    makeBtn(
      'خشاب',
      'position:absolute;right:32px;bottom:128px;width:54px;height:54px;font-size:11px;',
      () => { pulse(12); fireKey('KeyR', 'r', true); },
      () => fireKey('KeyR', 'r', false),
      rightCluster
    );
    makeBtn(
      'نشست',
      'position:absolute;right:102px;bottom:120px;width:50px;height:50px;font-size:11px;',
      () => { pulse(10); fireKey('KeyC', 'c', true); },
      () => fireKey('KeyC', 'c', false),
      rightCluster
    );

    const lightBtn = makeBtn(
      'چراغ',
      'left:18px;top:14px;width:48px;height:38px;font-size:11px;border-radius:9px;',
      () => { pulse(8); fireKey('KeyF', 'f', true); },
      () => fireKey('KeyF', 'f', false)
    );
    const swapBtn = makeBtn(
      'سلاح',
      'left:72px;top:14px;width:48px;height:38px;font-size:11px;border-radius:9px;',
      () => {
        pulse(10);
        const g = window.__GAME__;
        if (!g || !g.weapons || typeof g.weapons.switchWeapon !== 'function') return;
        const order = ['sidearm', 'mk18', 'carbine'];
        const cur = order.indexOf(g.weapons.activeId);
        g.weapons.switchWeapon(order[(cur + 1) % order.length]);
      }
    );
    const nvgBtn = makeBtn(
      'دیدشب',
      'left:126px;top:14px;width:52px;height:38px;font-size:10px;border-radius:9px;',
      () => { pulse(8); fireKey('KeyN', 'n', true); },
      () => fireKey('KeyN', 'n', false)
    );

    const pauseBtn = makeBtn(
      'مکث',
      'right:18px;top:14px;width:50px;height:38px;font-size:11px;border-radius:9px;border-color:rgba(251,191,36,0.75);color:#fde68a;',
      () => {
        pulse(10);
        fireKey('Escape', 'Escape', true);
        setTimeout(() => fireKey('Escape', 'Escape', false), 40);
      }
    );

    const panel = document.createElement('div');
    panel.dir = 'rtl';
    panel.style.cssText = 'position:fixed;right:18px;top:62px;width:215px;padding:12px 14px;border-radius:12px;background:rgba(9,14,22,0.94);border:1px solid rgba(126,231,255,0.45);color:#e6f7ff;font-family:PinarPro,Rosha,system-ui,sans-serif;font-size:11px;pointer-events:auto;display:none;flex-direction:column;gap:10px;box-shadow:0 12px 32px rgba(0,0,0,0.65);';
    panel.innerHTML =
      '<div style="display:flex;justify-content:space-between;align-items:center;font-weight:700;color:#7ee7ff;"><span>تنظیمات لمس</span><span id="nfz-t-sens-v" style="direction:ltr;"></span></div>' +
      '<label style="display:flex;flex-direction:column;gap:4px;">حساسیت دوربین<input id="nfz-t-sens" type="range" min="0.4" max="2.2" step="0.05" style="accent-color:#fbbf24;"></label>' +
      '<label style="display:flex;flex-direction:column;gap:4px;"><span style="display:flex;justify-content:space-between;"><span>اندازه دکمه‌ها</span><span id="nfz-t-scale-v" style="direction:ltr;"></span></span><input id="nfz-t-scale" type="range" min="0.8" max="1.25" step="0.05" style="accent-color:#7ee7ff;"></label>' +
      '<label style="display:flex;align-items:center;gap:8px;cursor:pointer;"><input id="nfz-t-aa" type="checkbox" style="accent-color:#42e88a;">کمک نشانه‌گیری ملایم</label>' +
      '<label style="display:flex;align-items:center;gap:8px;cursor:pointer;"><input id="nfz-t-hap" type="checkbox" style="accent-color:#42e88a;">لرزش لمسی شلیک</label>';

    const gearBtn = makeBtn(
      'لمس',
      'right:74px;top:14px;width:48px;height:38px;font-size:11px;border-radius:9px;',
      () => {
        pulse(8);
        panel.style.display = panel.style.display === 'none' ? 'flex' : 'none';
      }
    );

    function applyScale() {
      joyBase.style.transform = `scale(${cfg.scale.toFixed(2)})`;
      rightCluster.style.transform = `scale(${cfg.scale.toFixed(2)})`;
    }

    root.append(lookZone, joyBase, rightCluster, lightBtn, swapBtn, nvgBtn, pauseBtn, gearBtn, panel);
    hud.appendChild(root);

    const sensEl = panel.querySelector('#nfz-t-sens');
    const sensV = panel.querySelector('#nfz-t-sens-v');
    const scaleEl = panel.querySelector('#nfz-t-scale');
    const scaleV = panel.querySelector('#nfz-t-scale-v');
    const aaEl = panel.querySelector('#nfz-t-aa');
    const hapEl = panel.querySelector('#nfz-t-hap');

    sensEl.value = String(cfg.sens);
    sensV.textContent = `${cfg.sens.toFixed(2)}x`;
    scaleEl.value = String(cfg.scale);
    scaleV.textContent = `${Math.round(cfg.scale * 100)}%`;
    aaEl.checked = cfg.aimAssist;
    hapEl.checked = cfg.haptics;
    applyScale();

    sensEl.addEventListener('input', () => {
      cfg.sens = Number(sensEl.value);
      sensV.textContent = `${cfg.sens.toFixed(2)}x`;
      saveSettings(cfg);
    });
    scaleEl.addEventListener('input', () => {
      cfg.scale = Number(scaleEl.value);
      scaleV.textContent = `${Math.round(cfg.scale * 100)}%`;
      applyScale();
      saveSettings(cfg);
    });
    aaEl.addEventListener('change', () => {
      cfg.aimAssist = aaEl.checked;
      saveSettings(cfg);
    });
    hapEl.addEventListener('change', () => {
      cfg.haptics = hapEl.checked;
      saveSettings(cfg);
      if (cfg.haptics) pulse(16);
    });
    return true;
  }

  function ensureControls() {
    if (buildControls()) return;
    const retry = setInterval(() => {
      if (buildControls()) clearInterval(retry);
    }, 200);
  }

  if (document.readyState !== 'loading') ensureControls();
  else window.addEventListener('DOMContentLoaded', ensureControls);
})();
