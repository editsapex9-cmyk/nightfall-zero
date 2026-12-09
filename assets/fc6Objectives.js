(function () {
  window.addEventListener('DOMContentLoaded', () => {
    const box = document.getElementById('fc6-objective-tracker');
    const titleEl = document.getElementById('fc6-op-title');
    const obj1Text = document.getElementById('fc6-obj-1-text');
    const obj1Prog = document.getElementById('fc6-obj-1-prog');
    const obj1Row = document.getElementById('fc6-obj-1');
    const obj2Text = document.getElementById('fc6-obj-2-text');
    const obj2Row = document.getElementById('fc6-obj-2');
    const obj3Text = document.getElementById('fc6-obj-3-text');
    const obj3Row = document.getElementById('fc6-obj-3');

    const waveEl = document.getElementById('hud-wave');
    const contactsEl = document.getElementById('hud-contacts');
    const killsEl = document.getElementById('hud-kills');
    const stealthEl = document.getElementById('hud-stealth');

    if (!box) return;

    let lastWave = '';

    function updateObjectives() {
      const waveTxt = (waveEl?.textContent || 'WAVE 01').trim();
      const contactsMatch = (contactsEl?.textContent || '').match(/\d+/);
      const killsMatch = (killsEl?.textContent || '').match(/\d+/);
      const remaining = contactsMatch ? parseInt(contactsMatch[0], 10) : 0;
      const kills = killsMatch ? parseInt(killsMatch[0], 10) : 0;

      if (waveTxt !== lastWave) {
        lastWave = waveTxt;
        box.classList.remove('fc6-pulse');
        void box.offsetWidth;
        box.classList.add('fc6-pulse');
      }

      if (titleEl) {
        titleEl.textContent = `OP: NIGHTFALL // ${waveTxt}`;
      }

      // Primary Objective: Eliminate Hostiles
      if (obj1Text && obj1Prog && obj1Row) {
        if (remaining === 0 && kills > 0) {
          obj1Row.classList.add('done');
          obj1Text.textContent = 'SECTOR HOSTILES NEUTRALIZED';
          obj1Prog.textContent = 'DONE';
        } else {
          obj1Row.classList.remove('done');
          obj1Text.textContent = 'ELIMINATE SYNDICATE FORCES';
          obj1Prog.textContent = `${remaining} LEFT`;
        }
      }

      // Secondary Objective: Stealth Status
      if (obj2Text && obj2Row) {
        const isHidden = stealthEl && stealthEl.classList.contains('hidden-mode');
        if (isHidden) {
          obj2Row.classList.remove('alert');
          obj2Row.classList.add('stealth-ok');
          obj2Text.textContent = 'MAINTAIN STEALTH COVER';
        } else {
          obj2Row.classList.remove('stealth-ok');
          obj2Row.classList.add('alert');
          obj2Text.textContent = 'ENGAGE & CLEAR THREATS';
        }
      }

      // Tertiary Objective: Wave / Killstreak Milestone
      if (obj3Text && obj3Row) {
        if (kills >= 5) {
          obj3Row.classList.add('done');
          obj3Text.textContent = 'AIRSTRIKE AUTHORIZED [6]';
        } else if (kills >= 3) {
          obj3Row.classList.remove('done');
          obj3Text.textContent = `UAV READY [5] (${kills}/5 FOR STRIKE)`;
        } else {
          obj3Row.classList.remove('done');
          obj3Text.textContent = `REACH 3 KILLS FOR UAV (${kills}/3)`;
        }
      }
    }

    const obs = new MutationObserver(updateObjectives);
    for (const el of [waveEl, contactsEl, killsEl, stealthEl]) {
      if (el) obs.observe(el, { childList: true, characterData: true, subtree: true, attributes: true });
    }
    updateObjectives();
  });
})();
