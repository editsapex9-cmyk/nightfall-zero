(function () {
  function detectGPU() {
    try {
      const c = document.createElement('canvas');
      const gl = c.getContext('webgl2') || c.getContext('webgl');
      if (!gl) return 'Software WebGL';
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      if (dbg) {
        return gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || 'WebGL GPU';
      }
      return gl.getParameter(gl.RENDERER) || 'WebGL GPU';
    } catch {
      return 'Standard GPU';
    }
  }

  const gpu = detectGPU();
  const cores = navigator.hardwareConcurrency || 4;
  const ram = navigator.deviceMemory || 8;
  const dpr = window.devicePixelRatio || 1;
  const gpuLower = gpu.toLowerCase();

  let profile = 'BALANCED';
  let pixelRatio = 1.15;
  let shadows = false;
  let bloom = true;
  let anisotropy = 4;

  const isSoftware = gpuLower.includes('swiftshader') || gpuLower.includes('llvmpipe');
  const isWeakIntel = /intel|uhd|iris|hd graphics|mali|adreno/i.test(gpuLower);
  const isHighEnd =
    /rtx\s*(30|40|50)|radeon\s*rx\s*(6|7)|apple\s*m[1-4]\s*(pro|max|ultra)/i.test(gpu);
  const isMidAppleOrDiscrete =
    !isWeakIntel && /apple\s*m[1-4]|gtx\s*16|rtx\s*20|radeon\s*pro/i.test(gpu);

  if (isSoftware || isWeakIntel || cores <= 4 || ram <= 4) {
    profile = 'PERFORMANCE';
    pixelRatio = 0.78;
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
    pixelRatio = 1.15;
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

  window.__SET_QUALITY__ = function (tier) {
    const g = window.__GAME__;
    let pr = 1.15;
    let bl = true;
    let sh = false;
    let aniso = 4;
    let prof = 'BALANCED';

    if (tier === 'LOW') {
      prof = 'PERFORMANCE';
      pr = 0.78;
      bl = false;
      sh = false;
      aniso = 2;
    } else if (tier === 'MED') {
      prof = 'BALANCED';
      pr = 1.15;
      bl = true;
      sh = false;
      aniso = 4;
    } else if (tier === 'HIGH') {
      prof = 'ULTRA';
      pr = Math.min(window.devicePixelRatio || 1, 1.5);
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
      const shortGpu = gpu.replace(/ANGLE \(|, .*?\)/g, '').slice(0, 34);
      badge.textContent = `QUALITY [${prof}] • ${shortGpu} • DPR ${pr.toFixed(2)} • BLOOM ${bl ? 'ON' : 'OFF'}`;
    }
  };

  window.addEventListener('DOMContentLoaded', () => {
    const shEl = document.getElementById('set-shadows');
    const blEl = document.getElementById('set-bloom');
    if (shEl) shEl.checked = shadows;
    if (blEl) blEl.checked = bloom;

    const badge = document.getElementById('auto-tune-badge');
    if (badge) {
      const shortGpu = gpu.replace(/ANGLE \(|, .*?\)/g, '').slice(0, 34);
      badge.textContent = `AUTO-TUNED [${profile}] • ${shortGpu} • ${cores}C/${ram}GB • DPR ${pixelRatio.toFixed(2)} • BLOOM ${bloom ? 'ON' : 'OFF'}`;
    }
  });
})();
