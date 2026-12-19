/* =========================================================
   一纸长安 · slide
   Chapter scrubber, full-page turn and soft chapter snapping.
   The paper page-turns inside a chapter live in app.js.
   ========================================================= */
(() => {
  'use strict';

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const pad = (value) => String(value).padStart(2, '0');
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const header = $('#siteHeader');
  const anchors = $$('.site-nav a[data-nav]');
  const chapters = anchors.map((anchor) => {
    const id = anchor.getAttribute('href').slice(1);
    const el = document.getElementById(id);
    if (!el) return null;
    const number = (anchor.querySelector('span') || {}).textContent || '';
    const navLabel = anchor.textContent.replace(number, '').trim();
    const headingNode = el.querySelector('h2');
    const heading = headingNode ? headingNode.textContent.replace(/\s+/g, ' ').trim() : navLabel;
    return { id, el, number: number.trim(), navLabel, heading };
  }).filter(Boolean);

  if (!chapters.length) return;

  const total = chapters.length;
  const docTop = (element) => window.scrollY + element.getBoundingClientRect().top;
  const headerHeight = () => (header ? header.getBoundingClientRect().height : 70);
  let currentIndex = 0;
  let lockedIndex = null;
  let navToken = 0;
  let curtainTimer = 0;
  let cleanupTimer = 0;
  let noteNode = null;
  let noteTimer = 0;
  let saveTimer = 0;
  const positionKey = 'yzca-chapter-positions-v1';
  let chapterPositions = {};

  try {
    const savedPositions = JSON.parse(window.localStorage.getItem(positionKey) || 'null');
    if (savedPositions && typeof savedPositions === 'object') {
      chapters.forEach((chapter) => {
        const value = Number(savedPositions[chapter.id]);
        if (Number.isFinite(value) && value >= 0) chapterPositions[chapter.id] = value;
      });
    }
  } catch (error) {
    chapterPositions = {};
  }

  /* ---------- controls markup ---------- */

  const dock = document.createElement('div');
  dock.className = 'slide-dock';
  dock.id = 'slideDock';
  dock.setAttribute('role', 'region');
  dock.setAttribute('aria-label', '章节进度与翻页');
  dock.innerHTML =
    '<button type="button" class="slide-dock__btn" id="slidePrev" aria-label="上一章">' +
      '<span aria-hidden="true">←</span></button>' +
    '<div class="slide-dock__mid">' +
      '<div class="slide-dock__meta">' +
        '<span class="slide-dock__now" id="slideNow">01 / ' + pad(total) + '</span>' +
        '<strong id="slideNowTitle" class="slide-dock__title">' + chapters[0].navLabel + '</strong>' +
        '<span class="slide-dock__sub" id="slideNowSub">' + chapters[0].heading + '</span>' +
        '<span class="slide-dock__pct" id="slidePct">0%</span>' +
      '</div>' +
      '<input type="range" class="slide-dock__range" id="slideScrubber" min="0" max="' +
        (total - 1) + '" step="1" value="0" aria-label="拖动跳转章节" aria-valuetext="驿路">' +
    '</div>' +
    '<button type="button" class="slide-dock__btn" id="slideNext" aria-label="下一章">' +
      '<span aria-hidden="true">→</span></button>';

  const curtain = document.createElement('div');
  curtain.className = 'slide-curtain';
  curtain.id = 'slideCurtain';
  curtain.setAttribute('aria-hidden', 'true');
  curtain.innerHTML =
    '<div class="slide-curtain__inner">' +
      '<span class="slide-curtain__eyebrow">一纸长安 <i></i> 第 <b id="slideCurtainNo">01</b> 章</span>' +
      '<strong class="slide-curtain__no" id="slideCurtainBig">01</strong>' +
      '<span class="slide-curtain__title" id="slideCurtainTitle">一道诏令的路程</span>' +
      '<span class="slide-curtain__rule" aria-hidden="true"></span>' +
    '</div>';

  document.body.append(dock, curtain);
  document.body.classList.add('slide-ready');

  const prevButton = $('#slidePrev');
  const nextButton = $('#slideNext');
  const nowNode = $('#slideNow');
  const titleNode = $('#slideNowTitle');
  const subNode = $('#slideNowSub');
  const pctNode = $('#slidePct');
  const scrubber = $('#slideScrubber');
  const curtainInner = $('.slide-curtain__inner', curtain);
  const curtainNo = $('#slideCurtainNo');
  const curtainBig = $('#slideCurtainBig');
  const curtainTitle = $('#slideCurtainTitle');

  function chapterIndexAtScroll() {
    const probe = window.scrollY + headerHeight() + 84;
    let index = 0;
    chapters.forEach((chapter, i) => {
      if (docTop(chapter.el) <= probe) index = i;
    });
    return index;
  }

  function chapterLimit(index) {
    return Math.max(0, chapters[index].el.offsetHeight - window.innerHeight);
  }

  function currentChapterOffset(index = currentIndex) {
    const chapter = chapters[index];
    if (!chapter) return 0;
    const value = Math.round(window.scrollY - docTop(chapter.el));
    return Math.max(0, Math.min(chapterLimit(index), value));
  }

  function savedOffset(index) {
    const chapter = chapters[index];
    if (!chapter) return 0;
    const value = Number(chapterPositions[chapter.id] || 0);
    return Math.max(0, Math.min(chapterLimit(index), Number.isFinite(value) ? Math.round(value) : 0));
  }

  function persistPositions() {
    try {
      window.localStorage.setItem(positionKey, JSON.stringify(chapterPositions));
    } catch (error) { /* private mode or storage disabled */ }
  }

  function rememberOffset(index = currentIndex) {
    const chapter = chapters[index];
    if (!chapter || window.scrollY < docTop(chapter.el) - 2) return;
    chapterPositions[chapter.id] = currentChapterOffset(index);
    window.clearTimeout(saveTimer);
    saveTimer = window.setTimeout(persistPositions, 160);
  }

  function setLabels(index) {
    const chapter = chapters[index];
    if (!chapter) return;
    nowNode.textContent = pad(index + 1) + ' / ' + pad(total);
    titleNode.textContent = chapter.navLabel;
    subNode.textContent = chapter.heading.replace(/。$/, '');
    scrubber.value = String(index);
    scrubber.setAttribute('aria-valuetext', '第 ' + (index + 1) + ' 章：' + chapter.navLabel + '，' + chapter.heading);
    scrubber.style.setProperty('--fill', (total > 1 ? (index / (total - 1)) * 100 : 0) + '%');
  }

  function setActive(index, options = {}) {
    if (index < 0 || index >= total) return;
    currentIndex = index;
    setLabels(index);
    if (prevButton) prevButton.disabled = index === 0;
    if (nextButton) nextButton.disabled = index === total - 1;
    if (options.force) scrubber.blur();
  }

  function updateScrollUI() {
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    const pct = Math.max(0, Math.min(100, Math.round((window.scrollY / maxScroll) * 100)));
    if (pctNode) pctNode.textContent = pct + '%';
    dock.classList.toggle('is-visible', window.scrollY > Math.min(180, window.innerHeight * 0.28));
  }

  function syncFromScroll() {
    updateScrollUI();
    if (lockedIndex !== null) return;
    const next = chapterIndexAtScroll();
    if (next !== currentIndex) {
      rememberOffset(currentIndex);
      setActive(next);
    }
    rememberOffset(currentIndex);
  }

  function showSlideNote(message) {
    if (!noteNode) {
      noteNode = document.createElement('div');
      noteNode.className = 'slide-note';
      noteNode.setAttribute('role', 'status');
      document.body.appendChild(noteNode);
    }
    noteNode.textContent = message;
    noteNode.classList.remove('is-visible');
    void noteNode.offsetWidth;
    noteNode.classList.add('is-visible');
    window.clearTimeout(noteTimer);
    noteTimer = window.setTimeout(() => noteNode.classList.remove('is-visible'), 2800);
  }

  let scrollFrame = 0;
  function scheduleSync() {
    if (scrollFrame) return;
    scrollFrame = window.requestAnimationFrame(() => {
      scrollFrame = 0;
      syncFromScroll();
    });
  }
  window.addEventListener('scroll', scheduleSync, { passive: true });
  window.addEventListener('resize', scheduleSync);

  /* ---------- whole-chapter "slide" transitions ---------- */

  function clearCurtainTimers() {
    if (curtainTimer) window.clearTimeout(curtainTimer);
    if (cleanupTimer) window.clearTimeout(cleanupTimer);
    curtainTimer = 0;
    cleanupTimer = 0;
  }

  function revealChapter(index, direction) {
    $('.slide-chapter-enter', document)?.classList.remove('slide-chapter-enter');
    const element = chapters[index].el;
    element.style.setProperty('--chapter-shift', (direction < 0 ? '-48px' : '48px'));
    void element.offsetWidth;
    element.classList.add('slide-chapter-enter');
    cleanupTimer = window.setTimeout(() => {
      element.classList.remove('slide-chapter-enter');
      element.style.removeProperty('--chapter-shift');
      cleanupTimer = 0;
    }, 1200);
  }

  function showCurtain(chapter, index) {
    curtainNo.textContent = chapter.number;
    curtainBig.textContent = pad(index + 1);
    curtainTitle.textContent = chapter.heading.replace(/。$/, '');
    curtain.classList.add('is-visible');
    document.body.classList.add('slide-traveling');
  }

  function hideCurtain() {
    curtain.classList.remove('is-visible');
    document.body.classList.remove('slide-traveling');
  }

  function finishTravel(token, index, targetOffset = 0) {
    if (token !== navToken) return;
    const chapter = chapters[index];
    window.scrollTo({ top: docTop(chapter.el) + targetOffset, behavior: 'instant' });
    lockedIndex = index;
    setActive(index);
    window.requestAnimationFrame(() => {
      if (token !== navToken) return;
      window.requestAnimationFrame(() => {
        if (token !== navToken) return;
        revealChapter(index, navDirection);
        hideCurtain();
        lockedIndex = null;
        syncFromScroll();
        if (targetOffset > 0) showSlideNote('已回到上次停留处');
      });
    });
  }

  let navDirection = 1;

  function goToChapter(index, options = {}) {
    if (index < 0 || index >= total) return;
    if (noteNode) {
      noteNode.classList.remove('is-visible');
      window.clearTimeout(noteTimer);
    }
    const fromIndex = currentIndex;
    rememberOffset(fromIndex);
    const targetOffset = index === fromIndex ? 0 : savedOffset(index);
    if (options.push) {
      try {
        window.history.pushState({ chapter: chapters[index].id }, '', '#' + chapters[index].id);
      } catch (error) { /* history is a progressive nicety */ }
    }
    const reduce = reduced.matches;
    navToken += 1;
    const token = navToken;
    clearCurtainTimers();
    navDirection = index >= fromIndex ? 1 : -1;
    lockedIndex = index;
    if (reduce) {
      window.scrollTo({ top: docTop(chapters[index].el) + targetOffset, behavior: 'instant' });
      lockedIndex = null;
      setActive(index);
      hideCurtain();
      if (targetOffset > 0) showSlideNote('已回到上次停留处');
      return;
    }
    showCurtain(chapters[index], index);
    setActive(index);
    curtainTimer = window.setTimeout(() => {
      finishTravel(token, index, targetOffset);
    }, 760);
  }

  function cancelTravel() {
    navToken += 1;
    clearCurtainTimers();
    lockedIndex = null;
    hideCurtain();
    document.body.classList.remove('slide-vt-running');
    document.documentElement.removeAttribute('data-chapter-turn');
    $$('.slide-chapter-enter').forEach((el) => {
      el.classList.remove('slide-chapter-enter');
      el.style.removeProperty('--chapter-shift');
    });
  }

  if (prevButton) {
    prevButton.addEventListener('click', () => {
      goToChapter(Math.max(0, currentIndex - 1), { push: true });
    });
  }
  if (nextButton) {
    nextButton.addEventListener('click', () => {
      goToChapter(Math.min(total - 1, currentIndex + 1), { push: true });
    });
  }

  scrubber.addEventListener('input', () => {
    const index = Number(scrubber.value);
    const chapter = chapters[index];
    if (!chapter) return;
    nowNode.textContent = pad(index + 1) + ' / ' + pad(total);
    titleNode.textContent = chapter.navLabel;
    subNode.textContent = chapter.heading.replace(/。$/, '');
    scrubber.setAttribute('aria-valuetext', '第 ' + (index + 1) + ' 章：' + chapter.navLabel + '，' + chapter.heading);
    scrubber.style.setProperty('--fill', (total > 1 ? (index / (total - 1)) * 100 : 0) + '%');
  });
  scrubber.addEventListener('change', () => {
    goToChapter(Number(scrubber.value), { push: true });
  });

  /* All in-page chapter links take the curtain route. Other anchors (the
     skip link, #top and atlas links) keep behaving normally. */
  document.addEventListener('click', (event) => {
    const anchor = event.target.closest('a[href^="#"]');
    if (!anchor) return;
    const href = anchor.getAttribute('href');
    if (!href || href === '#') return;
    let id = href.slice(1);
    try { id = decodeURIComponent(id); } catch (error) { /* keep the raw id */ }
    const index = chapters.findIndex((chapter) => chapter.id === id);
    if (index < 0) return;
    event.preventDefault();
    const menuButton = $('#menuBtn');
    if (document.body.classList.contains('menu-open') && menuButton) {
      menuButton.click();
    }
    goToChapter(index, { push: true });
  });

  /* Scrolling is native again. Chapters no longer jump by themselves at an
     edge: you only leave a chapter by actually scrolling into the next one.
     The curtain is reserved for explicit jumps (nav, dock, PageUp/PageDown). */
  window.addEventListener('wheel', (event) => {
    if (document.body.classList.contains('slide-traveling')) event.preventDefault();
  }, { passive: false });
  window.addEventListener('touchmove', (event) => {
    if (document.body.classList.contains('slide-traveling')) event.preventDefault();
  }, { passive: false });
  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && document.body.classList.contains('slide-traveling')) cancelTravel();
    if (event.key === 'PageDown' || event.key === 'PageUp') {
      event.preventDefault();
      if (document.body.classList.contains('slide-traveling')) return;
      goToChapter(Math.max(0, Math.min(total - 1, currentIndex + (event.key === 'PageDown' ? 1 : -1))), { push: true });
    }
  });

  window.addEventListener('popstate', () => {
    const id = window.location.hash.replace(/^#/, '');
    const index = chapters.findIndex((chapter) => chapter.id === id);
    if (index >= 0) goToChapter(index, { push: false });
    else syncFromScroll();
  });

  window.addEventListener('pagehide', persistPositions);

  setActive(chapterIndexAtScroll());
  updateScrollUI();
})();
