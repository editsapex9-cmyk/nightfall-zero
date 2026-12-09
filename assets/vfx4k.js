(function () {
  let installed = false;
  let fireballTex = null;
  let smokeTex = null;
  let shockwaveTex = null;
  let shockwaveMatBase = null;

  function loadOptTex(url, baseTex, renderer, onReady) {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = function () {
      try {
        const tex = baseTex.clone();
        tex.image = img;
        tex.anisotropy = 1;
        tex.generateMipmaps = true;
        tex.needsUpdate = true;
        if (renderer && typeof renderer.initTexture === 'function') {
          renderer.initTexture(tex);
        }
        onReady(tex);
      } catch {}
    };
    img.src = url;
  }

  function installVfx4k() {
    if (installed) return;
    const g = window.__GAME__;
    if (!g || !g.particles || !g.particles.softFlameTex || !g.particles.softSmokeTex || !g.renderer) return;
    installed = true;

    const p = g.particles;
    const baseTex = p.softFlameTex;

    loadOptTex('./assets/vfx/explosion_fireball_opt.png', baseTex, g.renderer, (tex) => {
      fireballTex = tex;
      p.softFlameTex = tex;
    });

    loadOptTex('./assets/vfx/explosion_smoke_opt.png', p.softSmokeTex, g.renderer, (tex) => {
      smokeTex = tex;
      p.softSmokeTex = tex;
    });

    loadOptTex('./assets/vfx/explosion_shockwave_opt.png', baseTex, g.renderer, (tex) => {
      shockwaveTex = tex;
      if (g.weapons && g.weapons.muzzleSprite) {
        try {
          const MatCtor = g.weapons.muzzleSprite.material.constructor;
          shockwaveMatBase = new MatCtor({
            map: shockwaveTex,
            color: 0xffd2a1,
            transparent: true,
            opacity: 0.92,
            blending: 2,
            depthWrite: false
          });
        } catch {}
      }
    });

    const origSpawnExplosion = p.spawnExplosion.bind(p);
    p.spawnExplosion = function (pos, fireEmitters) {
      origSpawnExplosion(pos, fireEmitters);

      if (shockwaveMatBase && g.weapons && g.weapons.muzzleSprite) {
        try {
          const SpriteCtor = g.weapons.muzzleSprite.constructor;
          const Vec3Ctor = pos.constructor;

          const mat = shockwaveMatBase.clone();
          mat.opacity = 0.92;
          const ring = new SpriteCtor(mat);
          ring.position.copy(pos);
          ring.position.y += 0.45;
          ring.scale.setScalar(0.8);
          p.scene.add(ring);

          p.particles.push({
            obj: ring,
            vel: new Vec3Ctor(0, 0.25, 0),
            life: 0,
            maxLife: 0.42,
            gravity: 0,
            rotVel: new Vec3Ctor(0, 0, 0),
            scaleStart: 0.8,
            scaleEnd: 11.5,
            bounces: 0,
            baseOpacity: 0.92,
            isSprite: true
          });
        } catch {}
      }
    };
  }

  const timer = setInterval(() => {
    installVfx4k();
    if (installed) clearInterval(timer);
  }, 150);
})();
