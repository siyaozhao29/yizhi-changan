/* =========================================================
   一纸长安 · experience
   A glass lens that travels between the desktop nav links,
   and a nearly imperceptible pointer parallax in the hero.
   ========================================================= */
(() => {
  'use strict';

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const fine = window.matchMedia('(hover: hover) and (pointer: fine)');
  const nav = document.querySelector('.site-nav');

  if (nav) {
    const lens = document.createElement('span');
    lens.className = 'site-nav__lens';
    lens.setAttribute('aria-hidden', 'true');
    nav.appendChild(lens);

    let hovered = null;

    const navLinks = () => Array.from(nav.querySelectorAll('a[data-nav]'));
    const currentLink = () => {
      const links = navLinks();
      return links.find((link) => link.getAttribute('aria-current') === 'location') || links[0] || null;
    };

    function moveLens(link) {
      if (!link) return;
      lens.style.width = link.offsetWidth + 'px';
      lens.style.transform = 'translate3d(' + link.offsetLeft + 'px, -50%, 0)';
    }

    function settle() {
      if (hovered) return;
      moveLens(currentLink());
    }

    nav.classList.add('has-lens');

    nav.addEventListener('pointerover', (event) => {
      const link = event.target.closest ? event.target.closest('a[data-nav]') : null;
      if (!link || !nav.contains(link)) return;
      hovered = link;
      lens.classList.add('is-hover');
      moveLens(link);
    });

    nav.addEventListener('pointerleave', () => {
      hovered = null;
      lens.classList.remove('is-hover');
      settle();
    });

    let navFrame = 0;
    function scheduleSettle() {
      if (navFrame) return;
      navFrame = window.requestAnimationFrame(() => {
        navFrame = 0;
        settle();
      });
    }

    new MutationObserver(scheduleSettle).observe(nav, {
      subtree: true,
      attributes: true,
      attributeFilter: ['aria-current']
    });

    window.addEventListener('resize', scheduleSettle);
    window.addEventListener('load', settle);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(settle);
    settle();
  }

  /* The hero artwork drifts a few pixels toward the pointer. It is intentionally
     slow and small so it reads as depth, not as a parallax toy. */
  const hero = document.querySelector('.hero');
  if (hero && fine.matches && !reduced.matches) {
    let frame = 0;
    let nextX = 0;
    let nextY = 0;

    function applyHeroShift() {
      frame = 0;
      hero.style.setProperty('--hero-x', nextX.toFixed(2) + 'px');
      hero.style.setProperty('--hero-y', nextY.toFixed(2) + 'px');
    }

    hero.addEventListener('pointermove', (event) => {
      const box = hero.getBoundingClientRect();
      const nx = Math.max(-1, Math.min(1, ((event.clientX - box.left) / box.width - .5) * 2));
      const ny = Math.max(-1, Math.min(1, ((event.clientY - box.top) / box.height - .5) * 2));
      nextX = nx * 9;
      nextY = ny * 6;
      if (!frame) frame = window.requestAnimationFrame(applyHeroShift);
    });

    hero.addEventListener('pointerleave', () => {
      nextX = 0;
      nextY = 0;
      if (!frame) frame = window.requestAnimationFrame(applyHeroShift);
    });
  }
})();
