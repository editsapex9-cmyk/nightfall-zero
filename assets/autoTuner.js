(function () {
  function detectGPU() {
    try {
      const c = document.createElement('canvas');
      const gl = c.getContext('webgl2') || c.getContext('webgl');
      if (!gl) return 'WebGL';
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      if (dbg) {
        return gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || 'WebGL GPU';
      }
      return gl.getParameter(gl.RENDERER) || 'WebGL GPU';
    } catch {
      return 'GPU';
    }
  }

  const gpu = detectGPU();
  const cores = navigator.hardwareConcurrency || 4;
  const ram = navigator.deviceMemory || 6;
  const dpr = window.devicePixelRatio || 1;
  const gpuLower = gpu.toLowerCase();
  const isMobile = /android|iphone|ipad|ipod|mobile/i.test(navigator.userAgent || '') ||
    !!(window.Capacitor && typeof window.Capacitor.isNativePlatform === 'function' && window.Capacitor.isNativePlatform());

  let profile = 'BALANCED';
  let pixelRatio = Math.min(dpr, 1.5);
  let shadows = false;
  let bloom = true;
  let anisotropy = 4;

  const isSoftware = gpuLower.includes('swiftshader') || gpuLower.includes('llvmpipe');
  const isMobileGpu = /mali|adreno|powervr|immersive|xclipse/i.test(gpuLower) || isMobile;
  const isWeakIntel = /intel|uhd|iris|hd graphics/i.test(gpuLower);
  const isHighEnd =
    /rtx\s*(30|40|50)|radeon\s*rx\s*(6|7)|apple\s*m[1-4]\s*(pro|max|ultra)/i.test(gpuLower);
  const isMidAppleOrDiscrete =
    !isWeakIntel && !isMobileGpu && /apple\s*m[1-4]|gtx\s*16|rtx\s*20|radeon\s*pro/i.test(gpuLower);

  if (isSoftware) {
    profile = 'PERFORMANCE';
    pixelRatio = 1.0;
    shadows = false;
    bloom = false;
    anisotropy = 2;
  } else if (isMobileGpu) {
    // Keep Android/mobile sharp (never drop below 1.0 DPR — 0.78 made phones blurry!)
    profile = ram >= 6 ? 'BALANCED' : 'PERFORMANCE';
    pixelRatio = Math.min(Math.max(dpr, 1.0), ram >= 6 ? 1.5 : 1.25);
    shadows = false;
    bloom = ram >= 8;
    anisotropy = ram >= 6 ? 4 : 2;
  } else if (isWeakIntel || cores <= 4 || ram <= 4) {
    profile = 'PERFORMANCE';
    pixelRatio = 1.0;
    shadows = false;
    bloom = false;
    anisotropy = 2;
  } else if (isHighEnd && cores >= 8 && ram >= 8) {
    profile = 'ULTRA';
    pixelRatio = Math.min(dpr, 1.5);
    shadows = false;
    bloom = true;
    anisotropy = 8;
  } else if (isMidAppleOrDiscrete && cores >= 6) {
    profile = 'HIGH';
    pixelRatio = Math.min(dpr, 1.35);
    shadows = false;
    bloom = true;
    anisotropy = 8;
  } else {
    profile = 'BALANCED';
    pixelRatio = Math.min(Math.max(dpr, 1.0), 1.25);
    shadows = false;
    bloom = true;
    anisotropy = 4;
  }

  window.__AUTO_TUNE__ = {
    gpu,
    cores,
    ram,
    profile,
    pixelRatio,
    shadows,
    bloom,
    anisotropy
  };

  const profileFa = {
    PERFORMANCE: 'سریع',
    BALANCED: 'متعادل',
    HIGH: 'بالا',
    ULTRA: 'فوق‌العاده'
  };

  window.__SET_QUALITY__ = function (tier) {
    const g = window.__GAME__;
    let pr = Math.min(window.devicePixelRatio || 1, 1.35);
    let bl = true;
    let sh = false;
    let aniso = 4;
    let prof = 'BALANCED';

    if (tier === 'LOW') {
      prof = 'PERFORMANCE';
      pr = 1.0;
      bl = false;
      sh = false;
      aniso = 2;
    } else if (tier === 'MED') {
      prof = 'BALANCED';
      pr = Math.min(window.devicePixelRatio || 1, 1.35);
      bl = true;
      sh = false;
      aniso = 4;
    } else if (tier === 'HIGH') {
      prof = 'ULTRA';
      pr = Math.min(window.devicePixelRatio || 1, 1.75);
      bl = true;
      sh = true;
      aniso = 8;
    }

    window.__AUTO_TUNE__.profile = prof;
    window.__AUTO_TUNE__.pixelRatio = pr;
    window.__AUTO_TUNE__.bloom = bl;
    window.__AUTO_TUNE__.shadows = sh;
    window.__AUTO_TUNE__.anisotropy = aniso;

    if (g && g.renderer) {
      g.renderer.setPixelRatio(pr);
      g.renderer.shadowMap.enabled = sh;
      if (g.settings) {
        g.settings.bloom = bl;
        g.settings.shadows = sh;
      }
      if (g.weapons && g.weapons.setShadowsEnabled) {
        g.weapons.setShadowsEnabled(sh);
      }
      if (g.camera) {
        g.camera.far = tier === 'LOW' ? 85 : 130;
        g.camera.updateProjectionMatrix();
      }
    }

    const shEl = document.getElementById('set-shadows');
    const blEl = document.getElementById('set-bloom');
    if (shEl) shEl.checked = sh;
    if (blEl) blEl.checked = bl;

    const badge = document.getElementById('auto-tune-badge');
    if (badge) {
      badge.textContent = `کیفیت تصویر: ${profileFa[prof] || 'متعادل'} • وضوح ${pr.toFixed(2)}x`;
    }
  };

  window.addEventListener('DOMContentLoaded', () => {
    const shEl = document.getElementById('set-shadows');
    const blEl = document.getElementById('set-bloom');
    if (shEl) shEl.checked = shadows;
    if (blEl) blEl.checked = bloom;

    const badge = document.getElementById('auto-tune-badge');
    if (badge) {
      badge.textContent = `کیفیت تصویر: ${profileFa[profile] || 'متعادل'} • وضوح ${pixelRatio.toFixed(2)}x`;
    }
  });
})();
