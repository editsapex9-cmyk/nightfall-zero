(function () {
  let installed = false;
  let flashPower = 1;
  let laserOn = false;
  let laserBeam = null;
  let laserDot = null;
  let laserGroup = null;
  let smoothExposure = 1.12;
  let smoothBounce = 0.65;
  let lastWeaponId = '';
  let lastNvg = false;
  let rayOrigin = null;
  let rayDir = null;
  let hitPoint = null;
  let boxTmp = null;
  let boxHit = null;
  let lastMap = null;
  let hemiLights = [];

  function ensureLaserMeshes(g) {
    if (laserGroup || !g || !g.scene || !g.weapons || !g.weapons.muzzleSprite) return false;
    try {
      const MeshCtor = g.weapons.muzzleSprite.constructor;
      const MatCtor = g.weapons.muzzleSprite.material.constructor;
      const GeomSample = g.weapons.muzzleSprite.geometry;
      const Box3Ctor = g.map && g.map.colliders && g.map.colliders[0]
        ? null
        : null;
      const Vec3Ctor = g.player.pos.constructor;
      const GroupCtor = g.weapons.rootPivot.constructor;
      const ColorCtor = g.weapons.flashlight.color.constructor;

      // Locate Plane/Cylinder/Sphere geometry constructors from scene or Three prototypes
      // We can build a clean thin beam using the same PlaneGeometry constructor as muzzleSprite
      // and a small additive dot mesh.
      const PlaneGeomCtor = GeomSample.constructor;

      laserGroup = new GroupCtor();
      laserGroup.visible = false;

      const beamMat = new MatCtor({
        color: new ColorCtor(0x22ff66),
        transparent: true,
        opacity: 0.34,
        blending: 2, // AdditiveBlending
        depthWrite: false,
        side: 2,
        toneMapped: false
      });

      const dotMat = new MatCtor({
        color: new ColorCtor(0x99ffbb),
        transparent: true,
        opacity: 0.92,
        blending: 2,
        depthWrite: false,
        side: 2,
        toneMapped: false
      });

      // Crossed planes for 3D beam visibility from any camera angle
      const beamGeom = new PlaneGeomCtor(0.0045, 1);
      const planeA = new MeshCtor(beamGeom, beamMat);
      planeA.rotation.x = Math.PI / 2;
      planeA.position.z = 0.5;

      const planeB = new MeshCtor(beamGeom, beamMat);
      planeB.rotation.x = Math.PI / 2;
      planeB.rotation.z = Math.PI / 2;
      planeB.position.z = 0.5;

      laserBeam = new GroupCtor();
      laserBeam.add(planeA, planeB);

      const dotGeom = new PlaneGeomCtor(0.032, 0.032);
      laserDot = new MeshCtor(dotGeom, dotMat);
      laserDot.renderOrder = 7;

      laserGroup.add(laserBeam);
      g.scene.add(laserGroup);
      g.scene.add(laserDot);
      laserDot.visible = false;

      rayOrigin = new Vec3Ctor();
      rayDir = new Vec3Ctor();
      hitPoint = new Vec3Ctor();
      boxHit = new Vec3Ctor();
      // Box3 constructor via raycaster or boundingBox if available
      if (g.weapons.muzzleSprite.geometry.boundingBox) {
        boxTmp = new g.weapons.muzzleSprite.geometry.boundingBox.constructor();
      } else {
        g.weapons.muzzleSprite.geometry.computeBoundingBox();
        boxTmp = new g.weapons.muzzleSprite.geometry.boundingBox.constructor();
      }

      return true;
    } catch {
      return false;
    }
  }

  function pushRadio(msg) {
    const radioFeed = document.getElementById('radio-feed');
    if (!radioFeed) return;
    const div = document.createElement('div');
    div.className = 'radio-msg';
    div.textContent = msg;
    radioFeed.appendChild(div);
    setTimeout(() => div.remove(), 3200);
  }

  function updateLaserHud() {
    const pill = document.getElementById('hud-laser');
    if (pill) {
      pill.classList.toggle('on', laserOn);
    }
  }

  function hookGame(g) {
    if (installed || !g || !g.weapons || !g.player || !g.renderer) return;
    installed = true;

    const w = g.weapons;

    // 2. Implement real Tactical Laser toggle (replaces empty stub)
    w.toggleLaser = function () {
      laserOn = !laserOn;
      updateLaserHud();
      if (g.sound && g.sound.playReloadSound) {
        g.sound.playReloadSound('fire_mode');
      }
      pushRadio(laserOn
        ? '[OPTIC]: PEQ-15 TACTICAL LASER ACTIVE'
        : '[OPTIC]: PEQ-15 TACTICAL LASER OFF');
    };

    // Keep shadow checkbox synced with flashlight shadow casting
    const shEl = document.getElementById('set-shadows');
    if (shEl) {
      shEl.addEventListener('change', () => {
        if (w.setShadowsEnabled) w.setShadowsEnabled(shEl.checked);
      });
    }

    // Apply initial bloom setting (engine constructor omits this.bloomPass.enabled = this.settings.bloom)
    if (g.bloomPass) {
      const wantBloom = g.settings && typeof g.settings.bloom === 'boolean'
        ? g.settings.bloom
        : (window.__AUTO_TUNE__ ? !!window.__AUTO_TUNE__.bloom : true);
      g.bloomPass.enabled = wantBloom;
      if (g.settings) g.settings.bloom = wantBloom;
    }

    // Optimize UnrealBloomPass to half-resolution (blur pass: zero visible loss, ~4x faster)
    function optimizeBloomRes() {
      if (!g.bloomPass || !g.container) return;
      const bw = Math.max(1, Math.floor((g.container.clientWidth || window.innerWidth) * 0.5));
      const bh = Math.max(1, Math.floor((g.container.clientHeight || window.innerHeight) * 0.5));
      try {
        if (g.bloomPass.resolution && typeof g.bloomPass.resolution.set === 'function') {
          g.bloomPass.resolution.set(bw, bh);
        }
        if (typeof g.bloomPass.setSize === 'function') {
          g.bloomPass.setSize(bw, bh);
        }
      } catch {}
    }
    optimizeBloomRes();
    window.addEventListener('resize', () => setTimeout(optimizeBloomRes, 60));

    // Silence harsh looping white-noise hiss (wind/rain/60Hz hum) & periodic bodycam beep
    if (g.sound) {
      const s = g.sound;
      const tameAmbience = () => {
        if (!s.ctx) return;
        const now = s.ctx.currentTime;
        try {
          if (s.windGain) s.windGain.gain.setTargetAtTime(0.012, now, 0.08);
          if (s.rainOutGain) s.rainOutGain.gain.setTargetAtTime(0.008, now, 0.08);
          if (s.rainInGain) s.rainInGain.gain.setTargetAtTime(0.01, now, 0.08);
          if (s.humGain) s.humGain.gain.setTargetAtTime(0, now, 0.05);
        } catch {}
      };
      tameAmbience();
      if (typeof s.setEnvironment === 'function' && !s._envTamed) {
        s._envTamed = true;
        const origSetEnv = s.setEnvironment.bind(s);
        s.setEnvironment = function (indoor, exposed) {
          origSetEnv(indoor, exposed);
          tameAmbience();
        };
      }
      if (typeof s.playBodycamBeep === 'function' && !s._beepMuted) {
        s._beepMuted = true;
        const origBeep = s.playBodycamBeep.bind(s);
        s.playBodycamBeep = function (type) {
          if (type === 'sentinel') return;
          return origBeep(type);
        };
      }
      if (s.masterGain && s.ctx && s.masterVolume > 0.65) {
        s.masterGain.gain.setTargetAtTime(0.65, s.ctx.currentTime, 0.05);
      }
    }

    // Keybind [L] for Tactical Laser
    document.addEventListener('keydown', (e) => {
      if (e.code === 'KeyL' && !e.repeat) {
        const hud = document.getElementById('hud');
        if (hud && !hud.classList.contains('hidden')) {
          w.toggleLaser();
        }
      }
    });

    updateLaserHud();
  }

  let hudElCache = null;
  let xhairElCache = null;
  let xhairToggleCache = null;

  function updateLights(dt, nowSec) {
    const g = window.__GAME__;
    if (!g) return;
    if (!installed) hookGame(g);
    if (!installed) return;

    const w = g.weapons;
    const p = g.player;
    if (!hudElCache) hudElCache = document.getElementById('hud');
    const hudVisible = !(hudElCache && hudElCache.classList.contains('hidden'));

    // --- 0. Viewmodel Visibility Watchdog ---
    if (hudVisible && w) {
      if (!w.glbMounted && typeof w.ensureViewmodelsMounted === 'function') {
        w.ensureViewmodelsMounted();
      }
      if (w.rootPivot && !w.rootPivot.visible) {
        w.rootPivot.visible = true;
      }
      if (w.poseGroup && (Number.isNaN(w.poseGroup.position.x) || Number.isNaN(w.poseGroup.position.y) || Number.isNaN(w.poseGroup.position.z))) {
        w.poseGroup.position.set(0.18, -0.26, 0);
      }
      const activeRig =
        w.activeId === 'sidearm' ? w.pistolRig :
        w.activeId === 'mk18' ? w.mk18Rig :
        w.activeId === 'carbine' ? w.rifleRig : null;
      if (activeRig && activeRig.root && !activeRig.root.visible && typeof w.syncVisibility === 'function') {
        w.syncVisibility();
      }
    }



    // --- C. Tactile Tactical Reload Motion (adds weight, cant, mag-slap jolt & bolt snap) ---
    if (!updateLights._rl) {
      updateLights._rl = { wasReloading: false, pulses: new Set(), px: 0, py: 0, pz: 0, rx: 0, ry: 0, rz: 0 };
    }
    const rl = updateLights._rl;
    const isReloading = !!(hudVisible && w && w.reloading && typeof w.reloadTimer === 'number');
    if (isReloading) {
      const spec = typeof w.getActiveSpec === 'function' ? w.getActiveSpec() : null;
      const dur = (spec && spec.reloadDuration) || (w.activeId === 'sidearm' ? 1.75 : w.activeId === 'mk18' ? 2.15 : 2.3);
      const t = Math.max(0, Math.min(1, (dur - w.reloadTimer) / dur));
      const isSidearm = w.activeId === 'sidearm';

      if (!rl.wasReloading) {
        rl.wasReloading = true;
        rl.pulses.clear();
      }

      // Smooth phase envelope: cant in -> hold during mag swap -> crisp settle out
      const easeIn = Math.min(1, t / 0.14);
      const envIn = easeIn * easeIn * (3 - 2 * easeIn);
      const easeOut = t > 0.82 ? Math.max(0, (1 - t) / 0.18) : 1;
      const envOut = easeOut * easeOut * (3 - 2 * easeOut);
      const env = envIn * envOut;

      // Subtle breathing/hand work bob while inserting the fresh magazine
      const workWave = t > 0.22 && t < 0.62 ? Math.sin(((t - 0.22) / 0.40) * Math.PI) : 0;

      // Weapon-specific cant & dip target (never blocks view, shows magwell nicely)
      const tx = isSidearm ? -0.022 * env : -0.032 * env;
      const ty = (isSidearm ? -0.018 : -0.026) * env - 0.012 * workWave;
      const tz = (isSidearm ? 0.014 : 0.022) * env;
      const trx = (isSidearm ? 0.16 : 0.11) * env + 0.04 * workWave;
      const try_ = (isSidearm ? -0.14 : -0.10) * env;
      const trz = (isSidearm ? 0.26 : 0.21) * env;

      // Discrete tactile kick impulses matched to engine reload audio milestones
      if (w.gunKickPos && w.gunKickRot) {
        if (t >= 0.02 && !rl.pulses.has('out')) {
          rl.pulses.add('out');
          w.gunKickPos.y += 0.008;
          w.gunKickPos.z += 0.012;
          w.gunKickRot.x += 0.06;
          w.gunKickRot.z -= 0.14;
        }
        if (t >= 0.25 && !rl.pulses.has('drop')) {
          rl.pulses.add('drop');
          w.gunKickPos.y -= 0.018;
          w.gunKickRot.x -= 0.085;
          w.gunKickRot.z += 0.10;
        }
        if (t >= 0.56 && !rl.pulses.has('in')) {
          rl.pulses.add('in');
          w.gunKickPos.y += isSidearm ? 0.024 : 0.028;
          w.gunKickPos.z -= 0.014;
          w.gunKickRot.x += isSidearm ? 0.115 : 0.095;
          w.gunKickRot.z -= isSidearm ? 0.11 : 0.135;
        }
        if (t >= 0.80 && !rl.pulses.has('bolt')) {
          rl.pulses.add('bolt');
          if (isSidearm) {
            w.gunKickPos.z += 0.028;
            w.gunKickPos.y += 0.007;
            w.gunKickRot.x += 0.12;
            w.gunKickRot.z -= 0.09;
          } else {
            w.gunKickPos.z += 0.024;
            w.gunKickPos.y += 0.011;
            w.gunKickRot.x += 0.08;
            w.gunKickRot.z += 0.12;
          }
        }
      }

      // Apply delta-tracked offset to poseGroup so it never drifts
      if (w.poseGroup) {
        w.poseGroup.position.x += tx - rl.px;
        w.poseGroup.position.y += ty - rl.py;
        w.poseGroup.position.z += tz - rl.pz;
        w.poseGroup.rotation.x += trx - rl.rx;
        w.poseGroup.rotation.y += try_ - rl.ry;
        w.poseGroup.rotation.z += trz - rl.rz;
        rl.px = tx; rl.py = ty; rl.pz = tz;
        rl.rx = trx; rl.ry = try_; rl.rz = trz;
      }
    } else if (rl.wasReloading) {
      // Undo any residual delta cleanly when reload ends or is cancelled
      if (w && w.poseGroup) {
        w.poseGroup.position.x -= rl.px;
        w.poseGroup.position.y -= rl.py;
        w.poseGroup.position.z -= rl.pz;
        w.poseGroup.rotation.x -= rl.rx;
        w.poseGroup.rotation.y -= rl.ry;
        w.poseGroup.rotation.z -= rl.rz;
      }
      rl.px = rl.py = rl.pz = rl.rx = rl.ry = rl.rz = 0;
      rl.wasReloading = false;
      rl.pulses.clear();
    }

    // --- D. Tactical PEQ-15 Laser Sight ---
    if (ensureLaserMeshes(g)) {
      const showLaser = laserOn && hudVisible && w.rootPivot && w.rootPivot.visible && !w.reloading;
      laserGroup.visible = showLaser;
      laserDot.visible = false;

      if (showLaser) {
        const origin = w.getMuzzleWorldPosition ? w.getMuzzleWorldPosition() : g.camera.position;
        const dir = w.getBarrelForwardDirection ? w.getBarrelForwardDirection() : null;
        if (origin && dir) {
          rayOrigin.copy(origin);
          rayDir.copy(dir).normalize();

          let minDist = 38;
          // Raycast against static map colliders
          if (g.map && g.map.colliders && w.raycaster && boxTmp) {
            w.raycaster.set(rayOrigin, rayDir);
            for (const c of g.map.colliders) {
              if (!c.min || !c.max) continue;
              boxTmp.set(c.min, c.max);
              if (w.raycaster.ray.intersectBox(boxTmp, boxHit)) {
                const d = rayOrigin.distanceTo(boxHit);
                if (d > 0.15 && d < minDist) minDist = d;
              }
            }
          }

          // Raycast against enemy hitboxes
          if (g.enemies && g.enemies.getAllHitMeshes && w.raycaster) {
            w.raycaster.set(rayOrigin, rayDir);
            w.raycaster.far = minDist;
            const hits = w.raycaster.intersectObjects(g.enemies.getAllHitMeshes(), false);
            if (hits.length > 0 && hits[0].distance > 0.15 && hits[0].distance < minDist) {
              minDist = hits[0].distance;
            }
            w.raycaster.far = Infinity;
          }

          // Position beam from muzzle along barrel direction
          laserGroup.position.copy(rayOrigin);
          hitPoint.copy(rayOrigin).addScaledVector(rayDir, minDist);
          laserGroup.lookAt(hitPoint);
          laserBeam.scale.set(1, 1, minDist);

          // Position surface dot slightly off wall to prevent z-fighting
          laserDot.visible = minDist < 37.5;
          if (laserDot.visible) {
            laserDot.position.copy(rayOrigin).addScaledVector(rayDir, Math.max(0.1, minDist - 0.03));
            laserDot.lookAt(g.camera.position);
            const dotScale = 0.65 + minDist * 0.045;
            laserDot.scale.setScalar(dotScale);
          }

          // Boost laser visibility in Night Vision mode (IR mode)
          if (g.nvgOn !== lastNvg) {
            lastNvg = g.nvgOn;
            const beamChildren = laserBeam.children;
            if (g.nvgOn) {
              beamChildren[0].material.color.setHex(0xb8ffcf);
              beamChildren[0].material.opacity = 0.62;
              laserDot.material.color.setHex(0xe2ffec);
            } else {
              beamChildren[0].material.color.setHex(0x22ff66);
              beamChildren[0].material.opacity = 0.3;
              laserDot.material.color.setHex(0x88ffaa);
            }
          }
        }
      }
    }

    // --- E. Tactical Hipfire Crosshair (visible in hipfire, fades out in ADS) ---
    if (!xhairElCache) xhairElCache = document.getElementById('center-dot');
    if (!xhairToggleCache) xhairToggleCache = document.getElementById('set-crosshair');
    const xhairEl = xhairElCache;
    const xhairToggle = xhairToggleCache;
    if (xhairEl) {
      const enabled = xhairToggle ? xhairToggle.checked : true;
      const showXhair = hudVisible && enabled;
      xhairEl.classList.toggle('hidden', !showXhair);
      if (showXhair) {
        const adsAmt = w && typeof w.adsAmount === 'number' ? w.adsAmount : (p && p.ads ? 1 : 0);
        const alpha = Math.max(0, 1 - adsAmt * 2.2);
        xhairEl.style.opacity = alpha.toFixed(2);
      }
    }

    // Pre-compile shaders & sharpen textures once per map change (no forced full-GPU re-upload)
    if (g.map && g.map !== lastMap) {
      lastMap = g.map;
      try {
        const tune = window.__AUTO_TUNE__ || {};
        const isPerf = tune.profile === 'PERFORMANCE';
        const targetAniso = typeof tune.anisotropy === 'number' ? tune.anisotropy : (isPerf ? 2 : 8);

        if (g.scene && g.renderer) {
          const maxAniso = g.renderer.capabilities && typeof g.renderer.capabilities.getMaxAnisotropy === 'function'
            ? Math.min(targetAniso, g.renderer.capabilities.getMaxAnisotropy() || targetAniso)
            : targetAniso;
          const texKeys = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'bumpMap', 'alphaMap', 'emissiveMap'];
          g.scene.traverse((obj) => {
            if (!obj || !obj.material) return;
            const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
            for (const m of mats) {
              if (!m) continue;
              for (const k of texKeys) {
                const tex = m[k];
                if (tex && tex.isTexture && !tex.isRenderTargetTexture && tex.image && (tex.image.width > 16 || tex.image.height > 16)) {
                  if (tex.anisotropy !== maxAniso && tex.anisotropy < maxAniso) {
                    tex.anisotropy = maxAniso;
                  }
                  if (!isPerf) {
                    if (tex.minFilter !== 1008) tex.minFilter = 1008;
                    if (tex.magFilter !== 1006) tex.magFilter = 1006;
                    tex.generateMipmaps = true;
                  }
                }
              }
            }
          });
        }
        // Balanced exposure & ambient visibility lift so dark indoor/night maps remain readable
        const mapTag = String(
          (g.map && (g.map.id || g.map.name || g.map.key)) || g.selectedMap || g.mapId || ''
        ).toLowerCase();
        const isDayMap = !!(
          g.daylight ||
          g.timeOfDay === 'day' ||
          mapTag.includes('day')
        );
        const targetExposure = isDayMap ? 1.16 : 1.48;
        if (g.renderer) {
          g.renderer.toneMappingExposure = targetExposure;
          smoothExposure = targetExposure;
        }
        if (g.scene) {
          g.scene.traverse((obj) => {
            if (!obj || obj._nfzLifted) return;
            if (obj.isHemisphereLight || obj.isAmbientLight) {
              const base = typeof obj.intensity === 'number' ? obj.intensity : 0.4;
              const minFloor = isDayMap ? base : (obj.isHemisphereLight ? 0.85 : 0.65);
              obj.intensity = Math.max(minFloor, base * (isDayMap ? 1.05 : 1.45));
              obj._nfzLifted = true;
            }
          });
        }

        // Defer shader pre-compile and skip synchronous full-scene compile on weak GPUs
        if (!isPerf && g.renderer && g.scene && g.camera && typeof g.renderer.compile === 'function') {
          requestAnimationFrame(() => {
            try {
              if (g.renderer && g.scene && g.camera) g.renderer.compile(g.scene, g.camera);
            } catch {}
          });
        }
      } catch {}
    }
  }

  let prev = performance.now();
  function loop(now) {
    requestAnimationFrame(loop);
    const dt = Math.min(0.05, (now - prev) / 1000);
    prev = now;
    updateLights(dt, now * 0.001);
  }
  requestAnimationFrame(loop);
})();
