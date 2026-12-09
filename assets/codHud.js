(function () {
  window.addEventListener('DOMContentLoaded', () => {
    const killsEl = document.getElementById('hud-kills');
    const hpNumEl = document.getElementById('hud-hp-num');
    const weaponEl = document.getElementById('hud-weapon-name');
    const compassEl = document.getElementById('hud-compass');
    const codCompassVal = document.getElementById('cod-compass-deg');
    const scoreBox = document.getElementById('cod-score-popup');
    const killfeed = document.getElementById('cod-killfeed');
    const bloodVig = document.getElementById('cod-blood-vignette');

    if (!killsEl || !scoreBox || !killfeed) return;

    let lastKills = 0;
    let streakCount = 0;
    let streakTimer = null;
    let totalScore = 0;
    const scoreTotalEl = document.getElementById('cod-total-score');

    function pushKill(isHeadshot) {
      streakCount++;
      clearTimeout(streakTimer);
      streakTimer = setTimeout(() => {
        streakCount = 0;
      }, 4200);

      const pts = isHeadshot ? 150 : 100;
      totalScore += pts;
      if (scoreTotalEl) scoreTotalEl.textContent = `SCORE: ${totalScore}`;

      let label = isHeadshot ? 'HEADSHOT' : 'ELIMINATED';
      if (streakCount === 2) label = 'DOUBLE KILL';
      else if (streakCount === 3) label = 'TRIPLE KILL';
      else if (streakCount >= 4) label = `STREAK x${streakCount}`;

      // Center CoD Score Popup (safe DOM creation, no innerHTML)
      const item = document.createElement('div');
      item.className = 'cod-score-item' + (isHeadshot ? ' hs' : '');
      const ptsSpan = document.createElement('span');
      ptsSpan.className = 'cod-pts';
      ptsSpan.textContent = `+${pts}`;
      const lblSpan = document.createElement('span');
      lblSpan.className = 'cod-lbl';
      lblSpan.textContent = label;
      item.append(ptsSpan, document.createTextNode(' '), lblSpan);
      scoreBox.replaceChildren(item);

      // Top-Right CoD Killfeed Entry (safe DOM creation)
      const wName = (weaponEl?.textContent || 'CARBINE').split(' ')[0];
      const kf = document.createElement('div');
      kf.className = 'cod-kf-row';
      const sYou = document.createElement('span');
      sYou.className = 'kf-you';
      sYou.textContent = 'UNIT-07';
      const sWpn = document.createElement('span');
      sWpn.className = 'kf-wpn';
      sWpn.textContent = `[${wName}${isHeadshot ? ' ⌖' : ''}]`;
      const sFoe = document.createElement('span');
      sFoe.className = 'kf-foe';
      sFoe.textContent = 'SYNDICATE';
      kf.append(sYou, document.createTextNode(' '), sWpn, document.createTextNode(' '), sFoe);
      killfeed.prepend(kf);
      while (killfeed.children.length > 4) {
        killfeed.removeChild(killfeed.lastChild);
      }
      setTimeout(() => kf.classList.add('fade'), 3200);
      setTimeout(() => kf.remove(), 3800);
    }

    // Watch kills counter (handle multi-kills & mission reset cleanly)
    const killObs = new MutationObserver(() => {
      const m = (killsEl.textContent || '').match(/\d+/);
      const val = m ? parseInt(m[0], 10) : 0;
      if (val === 0 && lastKills > 0) {
        totalScore = 0;
        streakCount = 0;
        if (scoreTotalEl) scoreTotalEl.textContent = 'SCORE: 0';
        killfeed.innerHTML = '';
      } else if (val > lastKills) {
        const hm = document.getElementById('hit-marker');
        const isHs = hm ? hm.classList.contains('active-headshot') : false;
        const delta = val - lastKills;
        for (let i = 0; i < delta; i++) {
          pushKill(i === 0 && isHs);
        }
      }
      lastKills = val;
    });
    killObs.observe(killsEl, { childList: true, characterData: true, subtree: true });

    // Watch HP for CoD low-health blood vignette
    if (hpNumEl && bloodVig) {
      const hpObs = new MutationObserver(() => {
        const v = parseInt(hpNumEl.textContent || '100', 10);
        if (v < 45) {
          const intensity = Math.min(0.85, (45 - v) / 45);
          bloodVig.style.opacity = intensity.toFixed(2);
        } else {
          bloodVig.style.opacity = '0';
        }
      });
      hpObs.observe(hpNumEl, { childList: true, characterData: true, subtree: true });
    }

    // Sync CoD Top-Center Compass & surrounding degree ticks
    if (compassEl && codCompassVal) {
      const tickEls = document.querySelectorAll('.cod-compass-bar .cod-tick');
      const fmtTick = (deg) => {
        const d = ((deg % 360) + 360) % 360;
        const card = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
        const rounded = Math.round(d / 15) * 15 % 360;
        return card[rounded] || String(rounded).padStart(3, '0');
      };
      const updateCompass = () => {
        const txt = compassEl.textContent || 'N 000°';
        codCompassVal.textContent = txt;
        const m = txt.match(/(\d+)/);
        if (m && tickEls.length === 4) {
          const deg = parseInt(m[1], 10);
          tickEls[0].textContent = fmtTick(deg - 60);
          tickEls[1].textContent = fmtTick(deg - 30);
          tickEls[2].textContent = fmtTick(deg + 30);
          tickEls[3].textContent = fmtTick(deg + 60);
        }
      };
      const compObs = new MutationObserver(updateCompass);
      compObs.observe(compassEl, { childList: true, characterData: true, subtree: true });
      updateCompass();
    }
  });
})();
