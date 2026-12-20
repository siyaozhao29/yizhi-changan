/* =========================================================
   一纸长安 · ink cursor
   An original warm-ink cursor: a glass ring, a warm dot and a
   little gold halo. Desktop fine pointers only; reduced-motion
   and touch keep the native pointer.
   ========================================================= */
(() => {
  'use strict';

  const fine = window.matchMedia('(hover: hover) and (pointer: fine)');
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  if (!fine.matches || reduced.matches) return;

  const root = document.documentElement;
  root.classList.add('has-ink-cursor');

  const cursor = document.createElement('div');
  cursor.className = 'ink-cursor is-hidden';
  cursor.setAttribute('aria-hidden', 'true');
  cursor.innerHTML =
    '<span class="ink-cursor__halo"></span>' +
    '<span class="ink-cursor__ring"><span class="ink-cursor__label"></span></span>' +
    '<span class="ink-cursor__dot"></span>';
  document.body.appendChild(cursor);

  const ring = cursor.querySelector('.ink-cursor__ring');
  const label = cursor.querySelector('.ink-cursor__label');

  const startX = window.innerWidth / 2;
  const startY = window.innerHeight / 2;
  let targetX = startX;
  let targetY = startY;
  let dotX = startX;
  let dotY = startY;
  let ringX = startX;
  let ringY = startY;
  let haloX = startX;
  let haloY = startY;
  let seen = false;
  let left = false;
  let textInput = false;
  let down = false;
  let stopped = false;
  let lastT = 0;
  let dialogOpen = false;

  const labelRules = [
    ['.slide-dock__btn', '翻'],
    ['.slide-edge-hint__btn', '翻'],
    ['.slide-dock__range, .career-scrub__range, .palette__range', '移'],
    ['.dress-option, .palette__swatch', '选'],
    ['.ride-btn, .ride-link, .ride-tool, .ride-jump', '行'],
    ['.ride__stage', '跃'],
    ['.atlas-node, .atlas-place-btn, .atlas-layer, .atlas-zoom__btn, .atlas-reset', '览'],
    ['.atlas-viewport, .atlas-stage', '拖'],
    ['.cite-chip, [data-cite]', '引']
  ];

  function labelFor(element) {
    for (const [selector, text] of labelRules) {
      if (element.matches(selector)) return text;
    }
    return '';
  }

  function hideCursor() {
    cursor.classList.add('is-hidden');
  }

  function refreshVisibility() {
    const shouldHide = !seen || left || dialogOpen;
    cursor.classList.toggle('is-hidden', shouldHide);
  }

  function updateInteractive(target) {
    if (!(target instanceof Element)) target = null;
    textInput = Boolean(target && target.closest(
      'input:not([type="range"]):not([type="checkbox"]):not([type="radio"]), textarea, [contenteditable="true"]'
    ));
    root.classList.toggle('ink-text-input', textInput);
    cursor.classList.toggle('is-text', textInput);
    if (textInput) {
      cursor.classList.remove('is-active');
      ring.classList.remove('has-label');
      label.textContent = '';
      return;
    }

    const interactive = target ? target.closest(
      'a, button, summary, label, select, input[type="range"], [role="button"], ' +
      '.atlas-node, .atlas-place-btn, .palette__swatch, .dress-option, .ride__stage, .atlas-viewport, .atlas-stage'
    ) : null;

    if (!interactive) {
      cursor.classList.remove('is-active');
      ring.classList.remove('has-label');
      label.textContent = '';
      return;
    }

    const text = labelFor(interactive);
    cursor.classList.add('is-active');
    ring.classList.toggle('has-label', Boolean(text));
    label.textContent = text;
  }

  document.addEventListener('pointerover', (event) => {
    if (event.pointerType === 'touch') return;
    updateInteractive(event.target);
  }, { passive: true });

  window.addEventListener('pointermove', (event) => {
    if (event.pointerType === 'touch') return;
    targetX = event.clientX;
    targetY = event.clientY;
    if (!seen) {
      seen = true;
      dotX = ringX = haloX = targetX;
      dotY = ringY = haloY = targetY;
      updateInteractive(event.target);
    }
    left = false;
    refreshVisibility();
  }, { passive: true });

  document.documentElement.addEventListener('pointerleave', () => {
    left = true;
    hideCursor();
  });
  window.addEventListener('blur', () => {
    left = true;
    hideCursor();
  });

  function addRipple(x, y) {
    const ripple = document.createElement('span');
    ripple.className = 'ink-ripple';
    ripple.style.left = x + 'px';
    ripple.style.top = y + 'px';
    document.body.appendChild(ripple);
    const remove = () => ripple.remove();
    ripple.addEventListener('animationend', remove, { once: true });
    window.setTimeout(remove, 900);
  }

  document.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'touch' || event.button > 0) return;
    down = true;
    cursor.classList.add('is-down');
    addRipple(event.clientX, event.clientY);
  }, { passive: true });

  const release = () => {
    if (!down) return;
    down = false;
    cursor.classList.remove('is-down');
  };
  document.addEventListener('pointerup', release, { passive: true });
  document.addEventListener('pointercancel', release, { passive: true });
  window.addEventListener('blur', release);

  function frame(now) {
    if (stopped) return;
    const dt = lastT ? Math.min(48, now - lastT) : 16.7;
    lastT = now;

    const ease = (speed) => 1 - Math.pow(1 - speed, dt / 16.7);
    dotX += (targetX - dotX) * ease(.7);
    dotY += (targetY - dotY) * ease(.7);
    ringX += (targetX - ringX) * ease(.19);
    ringY += (targetY - ringY) * ease(.19);
    haloX += (targetX - haloX) * ease(.075);
    haloY += (targetY - haloY) * ease(.075);

    cursor.style.setProperty('--dot-x', dotX.toFixed(1) + 'px');
    cursor.style.setProperty('--dot-y', dotY.toFixed(1) + 'px');
    cursor.style.setProperty('--ring-x', ringX.toFixed(1) + 'px');
    cursor.style.setProperty('--ring-y', ringY.toFixed(1) + 'px');
    cursor.style.setProperty('--halo-x', haloX.toFixed(1) + 'px');
    cursor.style.setProperty('--halo-y', haloY.toFixed(1) + 'px');

    const nextDialogOpen = Boolean(document.querySelector('dialog[open]'));
    if (nextDialogOpen !== dialogOpen) {
      dialogOpen = nextDialogOpen;
      refreshVisibility();
    }
    window.requestAnimationFrame(frame);
  }

  window.requestAnimationFrame(frame);

  const stop = () => {
    if (stopped) return;
    stopped = true;
    root.classList.remove('has-ink-cursor', 'ink-text-input');
    cursor.remove();
    document.querySelectorAll('.ink-ripple').forEach((node) => node.remove());
  };

  const onPreferenceChange = () => {
    if (reduced.matches || !fine.matches) stop();
  };
  if (reduced.addEventListener) reduced.addEventListener('change', onPreferenceChange);
  else if (reduced.addListener) reduced.addListener(onPreferenceChange);
  if (fine.addEventListener) fine.addEventListener('change', onPreferenceChange);
  else if (fine.addListener) fine.addListener(onPreferenceChange);
})();
