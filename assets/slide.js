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
    const kickerNode = el.querySelector('.kicker');
    const chapterNoNode = el.querySelector('.chapter-no');
    const codeNode = chapterNoNode ? chapterNoNode.querySelector('span') : null;
    const sealNode = chapterNoNode ? chapterNoNode.firstChild : null;
    const kicker = kickerNode ? kickerNode.textContent.replace(/\s+/g, ' ').trim() : '';
    const code = codeNode ? codeNode.textContent.replace(/\s+/g, ' ').trim() : '';
    const seal = sealNode && sealNode.nodeType === 3 ? sealNode.textContent.trim() : number.trim();
    return { id, el, number: number.trim(), navLabel, heading, kicker, code, seal };
  }).filter(Boolean);

  if (!chapters.length) return;

  const total = chapters.length;
  const docTop = (element) => window.scrollY + element.getBoundingClientRect().top;
  const headerHeight = () => (header ? header.getBoundingClientRect().height : 70);
  let currentIndex = 0;
  let lockedIndex = null;
  let navToken = 0;
  let curtainTimer = 0;
  let preScrollTimer = 0;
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
    '<div class="slide-curtain__scene" aria-hidden="true">' +
      '<span class="slide-curtain__sun"></span>' +
      '<span class="slide-curtain__halo"></span>' +
      '<span class="slide-curtain__seal" id="slideCurtainSeal">壹</span>' +
    '</div>' +
    '<div class="slide-curtain__inner">' +
      '<div class="slide-curtain__top">' +
        '<span class="slide-curtain__brand">一纸长安<i></i><em class="slide-curtain__tagline">唐 · 数字历史读本</em></span>' +
        '<span class="slide-curtain__count">第 <b id="slideCurtainNo">01</b> 章<i>/</i>共 <span id="slideCurtainTotal">07</span> 章</span>' +
      '</div>' +
      '<div class="slide-curtain__center">' +
        '<span class="slide-curtain__kicker" id="slideCurtainKicker">第一问 / 行程</span>' +
        '<span class="slide-curtain__numeral"><strong class="slide-curtain__no" id="slideCurtainBig">01</strong><small class="slide-curtain__of">/ 07</small></span>' +
        '<span class="slide-curtain__title" id="slideCurtainTitle">一道诏令的路程</span>' +
        '<span class="slide-curtain__meta"><span class="slide-curtain__rule" aria-hidden="true"></span><span class="slide-curtain__code" id="slideCurtainCode">01 · ROUTE</span></span>' +
      '</div>' +
      '<div class="slide-curtain__foot">' +
        '<span class="slide-curtain__pips" id="slideCurtainPips" aria-hidden="true"></span>' +
        '<span class="slide-curtain__next" id="slideCurtainNextWrap"><small id="slideCurtainNextLabel">下一章</small><b id="slideCurtainNext">仕途</b></span>' +
      '</div>' +
    '</div>';

  const edgeHint = document.createElement('div');
  edgeHint.className = 'slide-edge-hint';
  edgeHint.id = 'slideEdgeHint';
  edgeHint.hidden = true;
  edgeHint.innerHTML =
    '<button type="button" class="slide-edge-hint__btn" id="slideEdgeBtn">' +
      '<span class="slide-edge-hint__arrow" id="slideEdgeArrow" aria-hidden="true">↓</span>' +
      '<span class="slide-edge-hint__copy">' +
        '<small id="slideEdgeKicker">已到本页末尾</small>' +
        '<strong id="slideEdgeLabel">再滚一次，翻往下一章</strong>' +
      '</span>' +
    '</button>';

  document.body.append(dock, curtain, edgeHint);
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
  const curtainTotal = $('#slideCurtainTotal');
  const curtainKicker = $('#slideCurtainKicker');
  const curtainCode = $('#slideCurtainCode');
  const curtainSeal = $('#slideCurtainSeal');
  const curtainOf = $('.slide-curtain__of', curtain);
  const curtainPips = $('#slideCurtainPips');
  const curtainNextWrap = $('#slideCurtainNextWrap');
  const curtainNextLabel = $('#slideCurtainNextLabel');
  const curtainNext = $('#slideCurtainNext');
  const edgeHintBtn = $('#slideEdgeBtn');
  const edgeArrow = $('#slideEdgeArrow');
  const edgeKicker = $('#slideEdgeKicker');
  const edgeLabel = $('#slideEdgeLabel');
  const EDGE_PULL = 54;
  const EDGE_GAP = 120;
  let edgeMode = '';
  let edgeAccum = 0;
  let edgeArmed = false;
  let lastWheelAt = 0;
  let touchTrack = null;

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

  function atChapterBottom(index = currentIndex) {
    const chapter = chapters[index];
    return chapter ? window.scrollY + window.innerHeight >= docTop(chapter.el) + chapter.el.offsetHeight - 1.5 : false;
  }

  function atChapterTop(index = currentIndex) {
    const chapter = chapters[index];
    return chapter ? window.scrollY <= docTop(chapter.el) + 1.5 : false;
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
      edgeAccum = 0;
      edgeArmed = false;
      setEdgeHint('');
    }
    rememberOffset(currentIndex);
    updateEdgeHintForPosition();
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

  function setEdgeHint(mode) {
    if (mode !== 'next' && mode !== 'prev') mode = '';
    if (edgeMode === mode) return;
    edgeMode = mode;
    if (!mode) {
      edgeHint.classList.remove('is-visible');
      edgeHint.hidden = true;
      document.body.classList.remove('slide-edge-on');
      return;
    }
    const isNext = mode === 'next';
    edgeKicker.textContent = isNext ? '已到本页末尾' : '已到本页开头';
    edgeLabel.textContent = isNext ? '再滚一次，翻往下一章' : '再滚一次，回到上一章';
    edgeArrow.textContent = isNext ? '↓' : '↑';
    edgeHint.dataset.mode = mode;
    edgeHintBtn.setAttribute('aria-label', isNext
      ? '已到本页末尾。再滚一次，翻往下一章；也可以点此按钮继续'
      : '已到本页开头。再滚一次，回到上一章；也可以点此按钮返回');
    edgeHint.hidden = false;
    document.body.classList.add('slide-edge-on');
    edgeHint.classList.remove('is-visible');
    void edgeHint.offsetWidth;
    edgeHint.classList.add('is-visible');
  }

  function clearEdgeState() {
    edgeAccum = 0;
    edgeArmed = false;
    setEdgeHint('');
  }

  function updateEdgeHintForPosition() {
    if (lockedIndex !== null || document.body.classList.contains('slide-traveling')) return;
    if (reduced.matches) {
      clearEdgeState();
      return;
    }
    const bottom = currentIndex < total - 1 && atChapterBottom();
    const top = currentIndex > 0 && atChapterTop();
    if (bottom && edgeMode !== 'prev') setEdgeHint('next');
    if (!bottom && edgeMode === 'next') {
      edgeAccum = 0;
      edgeArmed = false;
      setEdgeHint('');
    }
    if (!top && edgeMode === 'prev') {
      edgeAccum = 0;
      edgeArmed = false;
      setEdgeHint('');
    }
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
    if (preScrollTimer) window.clearTimeout(preScrollTimer);
    if (cleanupTimer) window.clearTimeout(cleanupTimer);
    curtainTimer = 0;
    preScrollTimer = 0;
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
    curtainNo.textContent = pad(index + 1);
    curtainBig.textContent = pad(index + 1);
    curtainTitle.textContent = chapter.heading.replace(/。$/, '');
    if (curtainTotal) curtainTotal.textContent = pad(total);
    if (curtainOf) curtainOf.textContent = '/ ' + pad(total);
    if (curtainKicker) curtainKicker.textContent = chapter.kicker || chapter.navLabel;
    if (curtainCode) curtainCode.textContent = chapter.code || '';
    if (curtainSeal) curtainSeal.textContent = chapter.seal || chapter.number;
    if (curtainPips) {
      curtainPips.innerHTML = chapters.map((_, i) => {
        const state = i === index ? ' is-on' : (i < index ? ' is-past' : '');
        return '<i class="' + state + '"></i>';
      }).join('');
    }
    const nextChapter = chapters[index + 1];
    if (curtainNextWrap) curtainNextWrap.classList.toggle('is-end', !nextChapter);
    if (curtainNextLabel) curtainNextLabel.textContent = nextChapter ? '下一章' : '已至';
    if (curtainNext) curtainNext.textContent = nextChapter ? nextChapter.navLabel : '卷末';
    curtain.dataset.direction = navDirection < 0 ? 'prev' : 'next';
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
    /* The chapter cover is already our entrance. Let the newly revealed
       chapter settle in one paint instead of starting another wave of
       reveal transitions underneath it. */
    document.documentElement.classList.add('slide-jump');
    window.scrollTo({ top: docTop(chapter.el) + targetOffset, behavior: 'instant' });
    lockedIndex = index;
    setActive(index);
    window.requestAnimationFrame(() => {
      if (token !== navToken) return;
      window.requestAnimationFrame(() => {
        if (token !== navToken) return;
        revealChapter(index, navDirection);
        hideCurtain();
        window.setTimeout(() => {
          if (token === navToken) document.documentElement.classList.remove('slide-jump');
        }, 80);
        lockedIndex = null;
        syncFromScroll();
        if (targetOffset > 0) showSlideNote('已回到上次停留处');
      });
    });
  }

  let navDirection = 1;

  function goToChapter(index, options = {}) {
    if (index < 0 || index >= total) return;
    clearEdgeState();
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
    /* The cover is opaque by now. Move to the next chapter underneath it so
       the browser can paint the new page before the cover lifts. */
    preScrollTimer = window.setTimeout(() => {
      if (token !== navToken) return;
      document.documentElement.classList.add('slide-jump');
      window.scrollTo({ top: docTop(chapters[index].el) + targetOffset, behavior: 'instant' });
    }, 620);
    curtainTimer = window.setTimeout(() => {
      finishTravel(token, index, targetOffset);
    }, 1120);
  }

  function cancelTravel() {
    navToken += 1;
    clearCurtainTimers();
    lockedIndex = null;
    hideCurtain();
    clearEdgeState();
    document.body.classList.remove('slide-vt-running');
    document.documentElement.classList.remove('slide-jump');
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
  edgeHintBtn.addEventListener('click', () => {
    if (document.body.classList.contains('slide-traveling')) return;
    if (edgeMode === 'next') goToChapter(currentIndex + 1, { push: true });
    if (edgeMode === 'prev') goToChapter(currentIndex - 1, { push: true });
  });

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

  function wheelDelta(event) {
    if (event.deltaMode === 1) return event.deltaY * 16;
    if (event.deltaMode === 2) return event.deltaY * window.innerHeight;
    return event.deltaY;
  }

  function scrollableAncestor(target, dy) {
    let node = target instanceof Element ? target : null;
    while (node && node !== document.body && node !== document.documentElement) {
      const style = window.getComputedStyle(node);
      if (/(auto|scroll|overlay)/.test(style.overflowY) && node.scrollHeight > node.clientHeight + 1) {
        if (dy > 0 && node.scrollTop + node.clientHeight < node.scrollHeight - 1) return true;
        if (dy < 0 && node.scrollTop > 1) return true;
      }
      node = node.parentElement;
    }
    return false;
  }

  /* Chapters stop at their edge. The first overscroll is swallowed and a
     quiet "keep going" cue appears. A fresh wheel gesture — after the old
     one has come to rest — flips the whole chapter with the curtain. */
  window.addEventListener('wheel', (event) => {
    if (document.body.classList.contains('slide-traveling')) { event.preventDefault(); return; }
    if (event.defaultPrevented || event.ctrlKey || reduced.matches) return;
    if (document.body.classList.contains('menu-open') || $('dialog[open]')) return;
    const dy = wheelDelta(event);
    if (!dy) return;
    if (scrollableAncestor(event.target, dy)) return;
    const now = performance.now();
    const gap = now - lastWheelAt;
    lastWheelAt = now;

    const chapter = chapters[currentIndex];
    const top = docTop(chapter.el);
    const bottom = top + chapter.el.offsetHeight - window.innerHeight;
    const y = window.scrollY;

    if (dy > 0) {
      if (currentIndex >= total - 1 || y + dy <= bottom + 0.5) {
        if (edgeMode) setEdgeHint('');
        edgeAccum = 0;
        edgeArmed = false;
        return;
      }
      event.preventDefault();
      if (y < bottom - 0.5) {
        window.scrollTo({ top: bottom, behavior: 'instant' });
        edgeArmed = false;
        edgeAccum = 0;
        setEdgeHint('next');
        return;
      }
      setEdgeHint('next');
      if (!edgeArmed) {
        if (gap < EDGE_GAP) return;
        edgeArmed = true;
        edgeAccum = 0;
      }
      edgeAccum += Math.abs(dy);
      if (edgeAccum >= EDGE_PULL) {
        clearEdgeState();
        goToChapter(currentIndex + 1, { push: true });
      }
      return;
    }

    if (currentIndex <= 0 || y + dy >= top - 0.5) {
      if (edgeMode) setEdgeHint('');
      edgeAccum = 0;
      edgeArmed = false;
      return;
    }
    event.preventDefault();
    if (y > top + 0.5) {
      window.scrollTo({ top, behavior: 'instant' });
      edgeArmed = false;
      edgeAccum = 0;
      setEdgeHint('prev');
      return;
    }
    setEdgeHint('prev');
    if (!edgeArmed) {
      if (gap < EDGE_GAP) return;
      edgeArmed = true;
      edgeAccum = 0;
    }
    edgeAccum += Math.abs(dy);
    if (edgeAccum >= EDGE_PULL) {
      clearEdgeState();
      goToChapter(currentIndex - 1, { push: true });
    }
  }, { passive: false });

  window.addEventListener('touchstart', (event) => {
    touchTrack = null;
    if (event.touches.length !== 1 || reduced.matches) return;
    if (document.body.classList.contains('menu-open') || $('dialog[open]')) return;
    const touch = event.touches[0];
    const chapter = chapters[currentIndex];
    const top = docTop(chapter.el);
    const bottom = top + chapter.el.offsetHeight - window.innerHeight;
    touchTrack = {
      x: touch.clientX,
      y: touch.clientY,
      index: currentIndex,
      atNext: currentIndex < total - 1 && window.scrollY >= bottom - 0.5,
      atPrev: currentIndex > 0 && window.scrollY <= top + 0.5
    };
  }, { passive: true });

  window.addEventListener('touchmove', (event) => {
    if (document.body.classList.contains('slide-traveling')) {
      if (event.cancelable) event.preventDefault();
      return;
    }
    if (!touchTrack || event.touches.length !== 1 || reduced.matches) return;
    if (event.defaultPrevented || document.body.classList.contains('menu-open') || $('dialog[open]')) {
      touchTrack = null;
      return;
    }
    const touch = event.touches[0];
    const dx = touch.clientX - touchTrack.x;
    const dy = touchTrack.y - touch.clientY;
    if (Math.abs(dx) > Math.abs(dy)) return;
    const target = event.target instanceof Element ? event.target : null;
    if (target && target.closest('.atlas-viewport, .atlas-stage')) {
      touchTrack = null;
      return;
    }
    if (scrollableAncestor(target, dy)) {
      touchTrack = null;
      return;
    }
    if (touchTrack.atNext && dy > 54) {
      if (event.cancelable) event.preventDefault();
      const startIndex = touchTrack.index;
      touchTrack = null;
      if (currentIndex === startIndex) goToChapter(currentIndex + 1, { push: true });
      return;
    }
    if (touchTrack.atPrev && dy < -54) {
      if (event.cancelable) event.preventDefault();
      const startIndex = touchTrack.index;
      touchTrack = null;
      if (currentIndex === startIndex) goToChapter(currentIndex - 1, { push: true });
      return;
    }
    if ((touchTrack.atNext && dy > 0) || (touchTrack.atPrev && dy < 0)) {
      if (event.cancelable) event.preventDefault();
    }
  }, { passive: false });
  window.addEventListener('touchend', () => { touchTrack = null; }, { passive: true });
  window.addEventListener('touchcancel', () => { touchTrack = null; }, { passive: true });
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
  updateEdgeHintForPosition();
})();
