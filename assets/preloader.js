(function () {
  const CACHE_NAME = 'nfzero-cache-v11';
  let deferredInstallPrompt = null;

  // Register Service Worker cleanly under GitHub Pages relative scope
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    });
  }

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    const installBtn = document.getElementById('nfz-install-btn');
    if (installBtn) installBtn.style.display = 'inline-flex';
  });

  function formatMB(bytes) {
    return (bytes / (1024 * 1024)).toFixed(1);
  }

  function createPreloaderUI(totalBytes, alreadyCachedBytes, fileCount, missingCount) {
    const overlay = document.createElement('div');
    overlay.id = 'nfz-preloader-overlay';
    overlay.style.cssText = [
      'position:fixed', 'inset:0', 'z-index:99999',
      'background:rgba(4,7,12,0.92)', 'backdrop-filter:blur(10px)',
      'display:flex', 'align-items:center', 'justify-content:center',
      'font-family:system-ui,-apple-system,Segoe UI,Tahoma,sans-serif',
      'color:#e6f4ff', 'padding:16px', 'direction:rtl'
    ].join(';');

    const card = document.createElement('div');
    card.style.cssText = [
      'width:min(460px,100%)', 'background:rgba(10,16,26,0.96)',
      'border:1px solid rgba(126,231,255,0.28)', 'border-radius:14px',
      'padding:24px 22px', 'box-shadow:0 24px 80px rgba(0,0,0,0.65)'
    ].join(';');

    const top = document.createElement('div');
    top.style.cssText = 'font-size:11px;letter-spacing:0.12em;color:#7ee7ff;margin-bottom:8px;direction:ltr;text-align:left;';
    top.textContent = 'NIGHTFALL // ZERO — LOCAL CACHE LOADER';

    const title = document.createElement('div');
    title.style.cssText = 'font-size:20px;font-weight:700;margin-bottom:8px;';
    title.textContent = 'دانلود اولیه برای اجرای روان‌تر';

    const desc = document.createElement('div');
    desc.style.cssText = 'font-size:13px;line-height:1.7;color:#a9bfd1;margin-bottom:16px;';
    desc.textContent = `کل فایل‌های بازی (${formatMB(totalBytes)} مگابایت، ${fileCount} فایل) فقط یک بار روی مرورگر ذخیره می‌شوند تا از دفعه بعد بدون افت کیفیت، خیلی سریع‌تر و حتی آفلاین باز شود.`;

    const status = document.createElement('div');
    status.id = 'nfz-dl-status';
    status.style.cssText = 'font-size:12px;color:#cbd5e1;margin-bottom:8px;display:flex;justify-content:space-between;';
    const statusText = document.createElement('span');
    statusText.textContent = alreadyCachedBytes > 0
      ? `آماده (${missingCount} فایل باقی‌مانده)`
      : 'آماده دانلود روی مرورگر';
    const pctText = document.createElement('span');
    const startPct = totalBytes > 0 ? Math.min(100, Math.round((alreadyCachedBytes / totalBytes) * 100)) : 0;
    pctText.textContent = `${startPct}%`;
    pctText.style.direction = 'ltr';
    status.appendChild(statusText);
    status.appendChild(pctText);

    const track = document.createElement('div');
    track.style.cssText = 'width:100%;height:8px;border-radius:999px;background:rgba(255,255,255,0.08);overflow:hidden;margin-bottom:18px;';
    const fill = document.createElement('div');
    fill.style.cssText = `height:100%;width:${startPct}%;background:linear-gradient(90deg,#38bdf8,#7ee7ff);transition:width 0.15s ease;`;
    track.appendChild(fill);

    const actions = document.createElement('div');
    actions.style.cssText = 'display:flex;flex-wrap:wrap;gap:10px;';

    const dlBtn = document.createElement('button');
    dlBtn.type = 'button';
    dlBtn.style.cssText = [
      'flex:1', 'min-width:170px', 'padding:11px 14px', 'border-radius:8px',
      'border:1px solid #38bdf8', 'background:rgba(56,189,248,0.18)',
      'color:#e6f7ff', 'font-weight:700', 'font-size:13px', 'cursor:pointer'
    ].join(';');
    dlBtn.textContent = 'دانلود و ذخیره بازی (پیشنهادی)';

    const skipBtn = document.createElement('button');
    skipBtn.type = 'button';
    skipBtn.style.cssText = [
      'padding:11px 14px', 'border-radius:8px',
      'border:1px solid rgba(255,255,255,0.18)', 'background:transparent',
      'color:#b8c7d9', 'font-size:13px', 'cursor:pointer'
    ].join(';');
    skipBtn.textContent = 'ورود مستقیم';

    const installBtn = document.createElement('button');
    installBtn.id = 'nfz-install-btn';
    installBtn.type = 'button';
    installBtn.style.cssText = [
      'display:' + (deferredInstallPrompt ? 'inline-flex' : 'none'),
      'align-items:center', 'justify-content:center',
      'width:100%', 'padding:10px 14px', 'border-radius:8px',
      'border:1px solid rgba(251,191,36,0.45)', 'background:rgba(251,191,36,0.12)',
      'color:#fde68a', 'font-size:13px', 'font-weight:600', 'cursor:pointer'
    ].join(';');
    installBtn.textContent = 'نصب بازی روی دستگاه (PWA)';
    installBtn.addEventListener('click', async () => {
      if (!deferredInstallPrompt) return;
      deferredInstallPrompt.prompt();
      try { await deferredInstallPrompt.userChoice; } catch {}
      deferredInstallPrompt = null;
      installBtn.style.display = 'none';
    });

    actions.appendChild(dlBtn);
    actions.appendChild(skipBtn);
    actions.appendChild(installBtn);

    card.appendChild(top);
    card.appendChild(title);
    card.appendChild(desc);
    card.appendChild(status);
    card.appendChild(track);
    card.appendChild(actions);
    overlay.appendChild(card);

    return { overlay, statusText, pctText, fill, dlBtn, skipBtn };
  }

  async function initPreloader() {
    if (!('caches' in window)) return;
    let manifest;
    try {
      const res = await fetch('./assets/asset-manifest.json', { cache: 'no-cache' });
      if (!res.ok) return;
      manifest = await res.json();
    } catch {
      return;
    }

    const files = Array.isArray(manifest.files) ? manifest.files : [];
    if (!files.length) return;

    const totalBytes = files.reduce((acc, f) => acc + (f.size || 0), 0);
    let cache;
    try {
      cache = await caches.open(CACHE_NAME);
    } catch {
      return;
    }

    const missing = [];
    let cachedBytes = 0;
    for (const f of files) {
      const hit = await cache.match(f.url);
      if (hit) {
        cachedBytes += f.size || 0;
      } else {
        missing.push(f);
      }
    }

    // Everything already cached locally — enter game immediately!
    if (missing.length === 0) return;

    const ui = createPreloaderUI(totalBytes, cachedBytes, files.length, missing.length);
    document.body.appendChild(ui.overlay);

    let cancelled = false;
    ui.skipBtn.addEventListener('click', () => {
      cancelled = true;
      ui.overlay.remove();
    });

    ui.dlBtn.addEventListener('click', async () => {
      ui.dlBtn.disabled = true;
      ui.dlBtn.style.opacity = '0.6';
      ui.dlBtn.textContent = 'در حال دانلود...';

      let doneBytes = cachedBytes;
      let doneCount = 0;
      const concurrency = 3;
      let idx = 0;

      async function worker() {
        while (idx < missing.length && !cancelled) {
          const item = missing[idx++];
          try {
            const resp = await fetch(item.url);
            if (resp && resp.ok) {
              await cache.put(item.url, resp.clone());
            }
          } catch {}
          doneBytes += item.size || 0;
          doneCount++;
          const pct = Math.min(100, Math.round((doneBytes / totalBytes) * 100));
          ui.fill.style.width = `${pct}%`;
          ui.pctText.textContent = `${pct}%`;
          ui.statusText.textContent = `${formatMB(doneBytes)} / ${formatMB(totalBytes)} MB (${doneCount}/${missing.length})`;
        }
      }

      const workers = [];
      for (let i = 0; i < Math.min(concurrency, missing.length); i++) {
        workers.push(worker());
      }
      await Promise.all(workers);

      if (cancelled) return;
      ui.fill.style.width = '100%';
      ui.pctText.textContent = '100%';
      ui.statusText.textContent = 'دانلود کامل شد — آماده اجرا!';
      ui.dlBtn.textContent = 'ورود به بازی';
      ui.dlBtn.disabled = false;
      ui.dlBtn.style.opacity = '1';
      ui.dlBtn.onclick = () => ui.overlay.remove();
      setTimeout(() => {
        if (ui.overlay.parentNode) ui.overlay.remove();
      }, 900);
    });
  }

  window.addEventListener('DOMContentLoaded', () => {
    setTimeout(initPreloader, 120);
  });
})();
