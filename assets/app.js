/* 一纸长安 — 交互与推演
   原生 JavaScript，无外部依赖。所有史料与数字都来自 assets/data.js。 */
(function () {
  'use strict';

  const D = window.YZCA;
  if (!D) return;

  const $ = (selector, context = document) => context.querySelector(selector);
  const $$ = (selector, context = document) => Array.from(context.querySelectorAll(selector));
  const map = (collection, fn) => Array.from(collection, fn);
  const escapeMap = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  const esc = (value) => String(value == null ? '' : value).replace(/[&<>"']/g, (ch) => escapeMap[ch]);
  const lines = (value) => esc(value).replace(/\n/g, '<br>');
  const norm = (value) => String(value == null ? '' : value).toLowerCase().replace(/\s+/g, '');
  const prefersReduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (prefersReduced) document.documentElement.classList.add('no-motion');

  const sourceMap = new Map(D.sources.map((source) => [source.id, source]));
  const citationSource = (id) => {
    const citation = D.citations[id];
    return citation ? sourceMap.get(citation.source) : null;
  };
  const citeChip = (id, extraClass = '') => {
    const source = citationSource(id);
    const book = source ? source.book : (D.citations[id] ? D.citations[id].source : '');
    if (!book) return '';
    return '<button type="button" class="cite-chip' + (extraClass ? ' ' + extraClass : '') +
      '" data-cite="' + esc(id) + '">据 · ' + esc(book) + '</button>';
  };
  const citeChips = (ids) => (ids || []).map((id) => citeChip(id)).join('');

  /* A page turn: the new content is in the DOM immediately;
     this only layers a directional slide, a 3-D settle and a paper sweep on top.
     The duration is mirrored by turnPage()'s cleanup timer. */
  const TURN_MS = 1000;
  const turnTimeline = new WeakMap();
  function turnPage(element, direction = 1) {
    if (!element || prefersReduced) return;
    const previous = turnTimeline.get(element);
    if (previous) {
      window.clearTimeout(previous.timer);
      if (previous.sweep && previous.sweep.parentNode) previous.sweep.remove();
    }
    element.classList.remove('is-turning');
    element.classList.add('turn-page');
    void element.offsetWidth;
    element.dataset.turn = direction < 0 ? 'prev' : 'next';
    const sweep = document.createElement('span');
    sweep.className = 'turn-sweep';
    sweep.setAttribute('aria-hidden', 'true');
    element.appendChild(sweep);
    element.classList.add('is-turning');
    const timer = window.setTimeout(() => {
      element.classList.remove('is-turning');
      if (sweep.parentNode) sweep.remove();
      turnTimeline.delete(element);
    }, TURN_MS);
    turnTimeline.set(element, { timer, sweep });
  }

  /* Reliable in-page placement. offsetTop sums are not affected by a running
     transform animation; getBoundingClientRect() is. We also wait two frames
     so newly rendered content has its final height before we read it. */
  function documentTop(node) {
    let y = 0;
    let current = node;
    while (current) {
      y += current.offsetTop;
      current = current.offsetParent;
    }
    return y;
  }

  let placementFrame = 0;
  function placeElement(element, options = {}) {
    if (!element) return;
    const offset = (header ? header.offsetHeight : 70) + 18;
    const top = Math.max(0, documentTop(element) - offset);
    const behavior = prefersReduced || options.instant ? 'instant' : 'smooth';
    window.scrollTo({ top, behavior });
  }
  function placeAfterRender(element, options = {}) {
    if (!element) return;
    window.cancelAnimationFrame(placementFrame);
    placementFrame = window.requestAnimationFrame(() => {
      placementFrame = window.requestAnimationFrame(() => placeElement(element, options));
    });
  }
  function isNarrow(maxWidth = 860) {
    return !window.matchMedia || window.matchMedia('(max-width: ' + maxWidth + 'px)').matches;
  }

  /* ---------------------------------------------------------
     Header, navigation, reveal, reading progress
     --------------------------------------------------------- */
  const header = $('#siteHeader');
  const menuBtn = $('#menuBtn');
  const siteNav = $('#siteNav');
  const scrollBar = $('#scrollProgress');
  const toastEl = $('#toast');
  let toastTimer = 0;

  function toast(message) {
    if (!toastEl) return;
    toastEl.textContent = message;
    toastEl.classList.add('is-on');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toastEl.classList.remove('is-on'), 2600);
  }

  function setMenu(open) {
    if (!header || !menuBtn) return;
    header.classList.toggle('is-open', open);
    document.body.classList.toggle('menu-open', open);
    menuBtn.setAttribute('aria-expanded', String(open));
    menuBtn.setAttribute('aria-label', open ? '关闭导航' : '打开导航');
  }

  if (menuBtn && header) {
    if (!menuBtn.hasAttribute('aria-expanded')) menuBtn.setAttribute('aria-expanded', 'false');
    menuBtn.addEventListener('click', () => setMenu(!header.classList.contains('is-open')));
    document.addEventListener('click', (event) => {
      if (header.classList.contains('is-open') && !header.contains(event.target)) setMenu(false);
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && header.classList.contains('is-open')) setMenu(false);
    });
    if (siteNav) siteNav.addEventListener('click', (event) => {
      if (event.target.closest('a')) setMenu(false);
    });
    window.addEventListener('resize', () => {
      if (window.innerWidth > 1080 && header.classList.contains('is-open')) setMenu(false);
    });
  }

  const revealNodes = $$('.reveal');
  if ('IntersectionObserver' in window && !prefersReduced) {
    const revealObserver = new IntersectionObserver((entries, observer) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-in');
        observer.unobserve(entry.target);
      });
    }, { threshold: 0.06, rootMargin: '0px 0px -5% 0px' });
    revealNodes.forEach((node) => revealObserver.observe(node));
  } else {
    revealNodes.forEach((node) => node.classList.add('is-in'));
  }

  const navLinks = $$('#siteNav a[data-nav]');
  const navSections = navLinks.map((link) => {
    const id = link.dataset.nav || (link.getAttribute('href') || '').replace('#', '');
    return document.getElementById(id);
  }).filter(Boolean);
  let scrollTicking = false;

  function onScrollFrame() {
    scrollTicking = false;
    const top = window.scrollY || window.pageYOffset || 0;
    const scrollHeight = document.documentElement.scrollHeight - window.innerHeight;
    const percent = scrollHeight > 0 ? Math.min(100, Math.max(0, (top / scrollHeight) * 100)) : 0;
    if (scrollBar) scrollBar.style.width = percent.toFixed(2) + '%';
    if (header) header.classList.toggle('is-scrolled', top > 24);

    if (navSections.length) {
      const marker = top + (header ? header.offsetHeight : 0) + window.innerHeight * 0.32;
      let activeId = '';
      navSections.forEach((section) => {
        const sectionTop = section.getBoundingClientRect().top + top;
        if (sectionTop <= marker) activeId = section.id;
      });
      if (top < navSections[0].getBoundingClientRect().top + top - window.innerHeight * 0.3) activeId = '';
      navLinks.forEach((link) => {
        const id = link.dataset.nav || (link.getAttribute('href') || '').replace('#', '');
        if (id === activeId) link.setAttribute('aria-current', 'location');
        else link.removeAttribute('aria-current');
      });
    }
  }

  function requestScrollFrame() {
    if (scrollTicking) return;
    scrollTicking = true;
    window.requestAnimationFrame(onScrollFrame);
  }

  window.addEventListener('scroll', requestScrollFrame, { passive: true });
  window.addEventListener('resize', requestScrollFrame);
  window.addEventListener('load', requestScrollFrame);
  requestScrollFrame();

  /* ---------------------------------------------------------
     Citation dialog
     --------------------------------------------------------- */
  const citeDialog = $('#citeDialog');
  const citeClose = $('#citeClose');
  const citeTitle = $('#citeTitle');
  const citeLoc = $('#citeLoc');
  const citeQuote = $('#citeQuote');
  const citeNote = $('#citeNote');
  const citeLink = $('#citeLink');

  function closeCiteDialog() {
    if (!citeDialog) return;
    if (typeof citeDialog.close === 'function' && citeDialog.open) citeDialog.close();
    else citeDialog.removeAttribute('open');
  }

  function openCitation(id) {
    const citation = D.citations[id];
    if (!citation) {
      toast('这条引文还没有录入');
      return;
    }
    const source = sourceMap.get(citation.source);
    if (citeTitle) citeTitle.textContent = source ? '《' + source.book + '》' : '史料';
    if (citeLoc) citeLoc.textContent = citation.loc || '';
    if (citeQuote) citeQuote.textContent = citation.quote || '';
    if (citeNote) {
      citeNote.textContent = citation.note || '';
      citeNote.hidden = !citation.note;
    }
    if (citeLink) {
      if (source && source.link) {
        citeLink.href = source.link;
        citeLink.hidden = false;
      } else {
        citeLink.hidden = true;
      }
    }
    if (!citeDialog) return;
    if (typeof citeDialog.showModal === 'function') {
      if (!citeDialog.open) citeDialog.showModal();
    } else {
      citeDialog.setAttribute('open', '');
    }
  }

  document.addEventListener('click', (event) => {
    const trigger = event.target.closest('[data-cite]');
    if (!trigger) return;
    event.preventDefault();
    openCitation(trigger.dataset.cite);
  });
  if (citeClose) citeClose.addEventListener('click', closeCiteDialog);
  if (citeDialog) citeDialog.addEventListener('click', (event) => {
    if (event.target === citeDialog) closeCiteDialog();
  });

  /* ---------------------------------------------------------
     Shared map drawing
     --------------------------------------------------------- */
  const ROUTE_BOX = D.route.box;
  const M = ROUTE_BOX;
  const round1 = (value) => Math.round(value * 10) / 10;
  const xy = (lon, lat) => ({
    x: M.x + ((lon - M.lonMin) / (M.lonMax - M.lonMin)) * M.w,
    y: M.y + ((M.latMax - lat) / (M.latMax - M.latMin)) * M.h
  });
  const project = (coord) => xy(coord[0], coord[1]);

  function pathThrough(points) {
    if (!points.length) return '';
    let d = 'M' + round1(points[0].x) + ' ' + round1(points[0].y);
    for (let i = 0; i < points.length - 1; i += 1) {
      const p0 = points[i - 1] || points[i];
      const p1 = points[i];
      const p2 = points[i + 1];
      const p3 = points[i + 2] || p2;
      const c1 = { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 };
      const c2 = { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 };
      d += ' C' + round1(c1.x) + ' ' + round1(c1.y) + ', ' + round1(c2.x) + ' ' + round1(c2.y) +
        ', ' + round1(p2.x) + ' ' + round1(p2.y);
    }
    return d;
  }

  function closedPath(points) {
    if (!points.length) return '';
    const n = points.length;
    let d = 'M' + round1(points[0].x) + ' ' + round1(points[0].y);
    for (let i = 0; i < n; i += 1) {
      const p0 = points[(i - 1 + n) % n];
      const p1 = points[i];
      const p2 = points[(i + 1) % n];
      const p3 = points[(i + 2) % n];
      const c1 = { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 };
      const c2 = { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 };
      d += ' C' + round1(c1.x) + ' ' + round1(c1.y) + ', ' + round1(c2.x) + ' ' + round1(c2.y) +
        ', ' + round1(p2.x) + ' ' + round1(p2.y);
    }
    return d + ' Z';
  }

  const LAND_OUTLINE = [
    [103, 38], [124.5, 38], [123.2, 37.6], [121.8, 37.9], [122.7, 37.2], [121.4, 36.95],
    [120.4, 36.05], [119.25, 35.15], [120.25, 34.25], [120.75, 32.95], [121.95, 31.95],
    [121.25, 31.28], [122.02, 30.45], [121.35, 29.8], [122.25, 28.85], [121.35, 28.15],
    [120.65, 27.25], [119.95, 26.45], [119.15, 25.75], [118.75, 25.12], [109.2, 25.1],
    [108.45, 27.1], [105.5, 28.45], [104.3, 30.5], [103.25, 33.1]
  ];
  const RIVER_LINES = [
    [[103.4, 36.4], [105.4, 37.0], [107.6, 37.2], [109.8, 36.2], [111.5, 35.1], [113.5, 34.9],
      [115.4, 35.4], [117.2, 36.4], [119.2, 37.2], [121.1, 37.8]],
    [[103.8, 30.85], [105.8, 29.7], [108.4, 30.5], [110.8, 30.75], [113.4, 30.6], [116.0, 30.9],
      [118.4, 31.2], [119.9, 32.05], [121.7, 31.9]],
    [[112.6, 32.7], [114.8, 32.6], [116.6, 32.85], [118.8, 33.0], [120.2, 34.1]]
  ];
  const MOUNTAIN_MARKS = [
    [104.2, 35.7, 1.1], [105.0, 34.8, 0.85], [105.7, 33.9, 1.0], [106.4, 32.9, 0.9],
    [104.8, 32.2, 0.7], [108.4, 33.2, 0.8], [109.4, 32.3, 0.75], [110.4, 31.7, 0.85],
    [112.1, 30.0, 0.75], [113.4, 27.8, 0.9], [115.0, 26.2, 0.85], [117.1, 26.6, 0.75],
    [118.2, 27.8, 0.65]
  ];
  const REGION_LABELS = [
    ['关 中', 107.0, 36.2], ['河 洛', 112.5, 36.6], ['江 淮', 116.9, 33.8],
    ['江 南', 118.7, 28.4], ['剑 南', 104.6, 30.5], ['岭 南', 112.0, 26.3]
  ];
  const SEA_LABELS = [['黄 海', 123.2, 34.5], ['东 海', 123.5, 29.2]];
  const landD = closedPath(LAND_OUTLINE.map((coord) => project(coord)));
  const graticuleD = [
    ...[105, 110, 115, 120].map((lon) => {
      const pt = xy(lon, 38);
      return 'M' + pt.x + ' ' + M.y + 'V' + (M.y + M.h);
    }),
    ...[28, 32, 36].map((lat) => {
      const pt = xy(103, lat);
      return 'M' + M.x + ' ' + round1(pt.y) + 'H' + (M.x + M.w);
    })
  ].join(' ');

  function mapBackdropMarkup() {
    const rivers = RIVER_LINES.map((line) => {
      const d = pathThrough(line.map((coord) => project(coord)));
      return '<path class="map-river" d="' + d + '"/>';
    }).join('');
    const hills = MOUNTAIN_MARKS.map((item) => {
      const pt = xy(item[0], item[1]);
      const s = item[2];
      return '<path class="map-mountain" d="M' + round1(pt.x - 8 * s) + ' ' + round1(pt.y + 4 * s) +
        ' l' + round1(8 * s) + ' ' + round1(-10 * s) + ' l' + round1(8 * s) + ' ' + round1(10 * s) +
        ' M' + round1(pt.x + 4 * s) + ' ' + round1(pt.y + 4 * s) + ' l' + round1(6 * s) + ' ' +
        round1(-7 * s) + ' l' + round1(6 * s) + ' ' + round1(7 * s) + '"/>';
    }).join('');
    const regions = REGION_LABELS.map((item) => {
      const pt = xy(item[1], item[2]);
      return '<text class="map-region" x="' + round1(pt.x) + '" y="' + round1(pt.y) +
        '" text-anchor="middle">' + item[0] + '</text>';
    }).join('');
    const seas = SEA_LABELS.map((item) => {
      const pt = xy(item[1], item[2]);
      return '<text class="map-sea-label" x="' + round1(pt.x) + '" y="' + round1(pt.y) +
        '" text-anchor="middle">' + item[0] + '</text>';
    }).join('');

    return '<g aria-hidden="true">' +
      '<rect class="map-bg" x="0" y="0" width="900" height="520"/>' +
      '<path class="map-land" d="' + landD + '"/>' +
      '<path class="map-land-inner" d="' + landD + '" transform="translate(230 260) scale(.955) translate(-230 -260)"/>' +
      '<path class="map-graticule" d="' + graticuleD + '"/>' +
      rivers + hills + regions + seas +
      '<text class="route-scale-text" x="58" y="492">约 500 里（示意）</text>' +
      '<rect class="route-scale-bar" x="58" y="497" width="78" height="3"/>' +
      '<path d="M700 485 q12 -8 24 0 q12 -8 24 0" fill="none" stroke="#c6b68a" stroke-opacity=".28" stroke-width="1.2"/>' +
      '</g>';
  }

  /* ---------------------------------------------------------
     01 · A decree on the road
     --------------------------------------------------------- */
  const routeState = { destId: 'suzhou', speedId: '70', progress: 0, animating: false, lastTs: 0, raf: 0 };
  let routeGeom = null;

  const routeDest = (id = routeState.destId) => D.route.destinations.find((item) => item.id === id);
  const routeSpeed = (id = routeState.speedId) => D.route.speeds.find((item) => item.id === id) || D.route.speeds[0];
  const routeEls = {
    map: $('#routeMap'), lead: $('#routeLead'), destName: $('#routeDestName'), miles: $('#routeMiles'),
    cite: $('#routeCite'), speedGroup: $('#speedGroup'), days: $('#routeDays'), remain: $('#routeRemain'),
    whole: $('#routeWhole'), formula: $('#routeFormula'), percent: $('#routePercent'),
    progressLabel: $('#routeProgressLabel'), range: $('#routeRange'), destEnd: $('#routeDestEnd'),
    stationLabel: $('#routeStationLabel'), stationsMeta: $('#routeStationsMeta'), go: $('#routeGo'),
    reset: $('#routeReset'), reconcile: $('#reconcile'), reconcileToggle: $('#reconcileToggle'),
    reconcilePanel: $('#reconcilePanel'), reconcileRows: $('#reconcileRows')
  };

  function buildSpeedButtons() {
    if (!routeEls.speedGroup) return;
    routeEls.speedGroup.innerHTML = D.route.speeds.map((speed) => {
      const active = speed.id === routeState.speedId;
      return '<button type="button" class="speed-btn' + (active ? ' is-active' : '') +
        '" data-speed="' + esc(speed.id) + '" aria-pressed="' + String(active) +
        '" title="' + esc(speed.note || speed.label) + '">' +
        '<strong>' + esc(speed.rate) + '</strong><span>里 / 日</span><small>' + esc(speed.label) + '</small></button>';
    }).join('');
  }

  function renderSpeedButtons() {
    if (!routeEls.speedGroup) return;
    $$('.speed-btn', routeEls.speedGroup).forEach((btn) => {
      const active = btn.dataset.speed === routeState.speedId;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
  }

  function renderRouteCalc() {
    const dest = routeDest();
    const speed = routeSpeed();
    if (!dest || !speed) return;
    const miles = Number(dest.miles);
    const rate = Number(speed.rate);
    const days = Math.floor(miles / rate);
    const remain = miles % rate;
    const whole = Math.ceil(miles / rate);
    if (routeEls.days) routeEls.days.textContent = String(days);
    if (routeEls.remain) routeEls.remain.textContent = remain ? '余 ' + remain + ' 里' : '整除';
    if (routeEls.whole) routeEls.whole.textContent = '按整日计：第 ' + whole + ' 日抵达';
    if (routeEls.formula) {
      routeEls.formula.textContent = remain
        ? miles + ' ÷ ' + rate + ' = ' + days + ' 日 ⋯ 余 ' + remain + ' 里'
        : miles + ' ÷ ' + rate + ' = ' + days + ' 日（整除）';
    }
  }

  function renderReconcile() {
    const dest = routeDest();
    if (!dest || !routeEls.reconcileRows) return;
    const first = 850;
    const second = Number(dest.dongduMiles);
    const sum = first + second;
    const diff = Number(dest.miles) - sum;
    const diffText = diff === 0 ? '完全一致' : (diff > 0 ? '多出 ' : '少 ') + Math.abs(diff) + ' 里';
    const rows = [
      ['第一段 · 长安 → 东都', '<strong>850</strong> 里（河南府条）', '850 里'],
      ['第二段 · 东都 → ' + esc(dest.name), '<strong>' + second + '</strong> 里', second + ' 里'],
      ['两段相加', '<strong>850 + ' + second + '</strong> 里', sum + ' 里'],
      ['与记载相比', '直达 <strong>' + dest.miles + '</strong> 里，两段 <strong>' + sum + '</strong> 里', diffText]
    ];
    routeEls.reconcileRows.innerHTML = rows.map((row, index) => {
      const extra = index === 2 ? ' reconcile-row--total' : index === 3 ? ' reconcile-row--delta' : '';
      return '<div class="reconcile-row' + extra + '">' +
        '<span class="reconcile-row__label">' + row[0] + '</span>' +
        '<span class="reconcile-row__formula">' + row[1] + '</span>' +
        '<span class="reconcile-row__sum">' + row[2] + '</span>' +
        '</div>';
    }).join('');
  }

  function buildRouteMap() {
    const dest = routeDest();
    if (!dest || !routeEls.map) return;
    const places = dest.route.map((id) => D.route.places[id]);
    const points = places.map((place) => project(place.coord));
    const routeD = pathThrough(points);
    const routeIds = new Set(dest.route);
    const others = Object.keys(D.route.places).filter((id) => !routeIds.has(id)).map((id) => {
      const place = D.route.places[id];
      const pt = project(place.coord);
      return '<g aria-hidden="true" opacity=".48"><circle class="map-city-dot" cx="' + round1(pt.x) +
        '" cy="' + round1(pt.y) + '" r="1.8"/><text class="map-city-label" x="' +
        round1(pt.x + (place.dx || 0)) + '" y="' + round1(pt.y + (place.dy || 0)) +
        '" text-anchor="' + (place.anchor || 'middle') + '" style="font-size:10px;letter-spacing:0">' +
        esc(place.name) + '</text></g>';
    }).join('');

    const placeMarkup = places.map((place, index) => {
      const pt = project(place.coord);
      const isStart = index === 0;
      const isEnd = index === places.length - 1;
      const cls = 'route-place' + (isStart ? ' route-place--start' : '') + (isEnd ? ' route-place--end' : '');
      const ring = isEnd ? '<circle class="route-end-ring" cx="' + round1(pt.x) + '" cy="' +
        round1(pt.y) + '" r="11" aria-hidden="true"/>' : '';
      const sub = isStart || isEnd
        ? '<text class="map-city-sub" x="' + round1(pt.x + (place.dx || 0)) + '" y="' +
          round1(pt.y + (place.dy || 0) + 13) + '" text-anchor="' + (place.anchor || 'middle') + '">' +
          esc(place.modern || '') + '</text>' : '';
      return '<g class="' + cls + '">' + ring +
        '<circle class="map-city-dot" cx="' + round1(pt.x) + '" cy="' + round1(pt.y) +
        '" r="' + (isStart || isEnd ? 4.7 : 3.5) + '"/>' +
        '<text class="map-city-label" x="' + round1(pt.x + (place.dx || 0)) + '" y="' +
        round1(pt.y + (place.dy || 0)) + '" text-anchor="' + (place.anchor || 'middle') + '">' +
        esc(place.name) + '</text>' + sub + '</g>';
    }).join('');

    routeEls.map.innerHTML =
      '<title id="routeMapTitle">从长安到' + esc(dest.name) + '的路线示意</title>' +
      '<desc id="routeMapDesc">按今地经纬位置落点，以曲线连接传统里程表中的州府。路线、站点和比例都是理解用的示意，不是唐代驿道复原。</desc>' +
      mapBackdropMarkup() + others +
      '<path class="map-route-halo" d="' + routeD + '" aria-hidden="true"/>' +
      '<path class="map-route-base" d="' + routeD + '" aria-hidden="true"/>' +
      '<path class="map-route-progress" d="' + routeD + '" pathLength="1000" aria-hidden="true"/>' +
      '<g class="route-stations" aria-hidden="true"></g>' +
      placeMarkup +
      '<g id="routeCurrent" aria-hidden="true"><circle class="route-current-ring" r="7"/>' +
      '<circle class="route-current-dot" r="4.4"/></g>';

    const progress = $('.map-route-progress', routeEls.map);
    const stationLayer = $('.route-stations', routeEls.map);
    const totalLength = progress.getTotalLength();
    const stationCount = Math.max(1, Math.round(Number(dest.miles) / 30));
    const stationEls = [];
    for (let i = 1; i < stationCount; i += 1) {
      const pt = progress.getPointAtLength(totalLength * (i / stationCount));
      const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      dot.setAttribute('class', 'map-station');
      dot.setAttribute('cx', round1(pt.x));
      dot.setAttribute('cy', round1(pt.y));
      dot.setAttribute('r', '2.3');
      dot.dataset.index = String(i);
      stationLayer.appendChild(dot);
      stationEls.push(dot);
    }
    routeGeom = {
      path: progress, current: $('#routeCurrent', routeEls.map), stationEls,
      totalLength, stationCount, destId: dest.id
    };
  }

  function updateRouteGoButton() {
    if (!routeEls.go) return;
    const label = routeState.animating ? '暂停行路'
      : routeState.progress >= 100 ? '再走一遍'
        : routeState.progress > 0 ? '继续行路' : '启程';
    const mark = routeState.animating ? 'Ⅱ' : '→';
    routeEls.go.innerHTML = label + ' <span aria-hidden="true">' + mark + '</span>';
  }

  function renderRouteProgress() {
    if (!routeGeom || routeGeom.destId !== routeState.destId) return;
    const dest = routeDest();
    if (!dest) return;
    const p = Math.max(0, Math.min(100, routeState.progress)) / 100;
    routeGeom.path.setAttribute('stroke-dasharray', (p * 1000).toFixed(2) + ' 1000');
    const pct = Math.round(p * 100);
    const passed = Math.floor((pct / 100) * routeGeom.stationCount + 1e-7);
    routeGeom.stationEls.forEach((dot) => {
      dot.classList.toggle('is-passed', Number(dot.dataset.index) <= passed);
    });
    const point = routeGeom.path.getPointAtLength(routeGeom.totalLength * p);
    routeGeom.current.setAttribute('transform', 'translate(' + round1(point.x) + ' ' + round1(point.y) + ')');
    if (routeEls.range) {
      routeEls.range.value = String(pct);
      routeEls.range.style.setProperty('--range-fill', pct + '%');
    }
    if (routeEls.percent) routeEls.percent.textContent = pct + '%';
    if (routeEls.progressLabel) {
      routeEls.progressLabel.textContent = pct === 0 ? '尚未启程'
        : pct === 100 ? '已到' + dest.name
          : '已行约 ' + Math.round(Number(dest.miles) * p) + ' 里';
    }
    if (routeEls.stationLabel) routeEls.stationLabel.textContent = '已过 ' + passed + ' 驿';
  }

  function stopRouteAnimation() {
    if (routeState.raf) window.cancelAnimationFrame(routeState.raf);
    routeState.raf = 0;
    routeState.animating = false;
    routeState.lastTs = 0;
  }

  function routeTick(timestamp) {
    if (!routeState.animating) return;
    if (!routeState.lastTs) routeState.lastTs = timestamp;
    const dt = Math.min(80, timestamp - routeState.lastTs);
    routeState.lastTs = timestamp;
    routeState.progress = Math.min(100, routeState.progress + (dt / 4200) * 100);
    renderRouteProgress();
    if (routeState.progress >= 100) {
      routeState.progress = 100;
      stopRouteAnimation();
      renderRouteProgress();
      updateRouteGoButton();
      return;
    }
    routeState.raf = window.requestAnimationFrame(routeTick);
  }

  function toggleRouteAnimation() {
    if (prefersReduced) {
      stopRouteAnimation();
      routeState.progress = routeState.progress >= 100 ? 0 : 100;
      if (!routeGeom) return;
      renderRouteProgress();
      updateRouteGoButton();
      return;
    }
    if (routeState.animating) {
      stopRouteAnimation();
      updateRouteGoButton();
      return;
    }
    if (routeState.progress >= 100) {
      routeState.progress = 0;
      renderRouteProgress();
    }
    routeState.animating = true;
    routeState.lastTs = 0;
    updateRouteGoButton();
    routeState.raf = window.requestAnimationFrame(routeTick);
  }

  function setRouteProgress(value) {
    routeState.progress = Math.max(0, Math.min(100, Number(value) || 0));
    renderRouteProgress();
    updateRouteGoButton();
  }

  function setRouteDestination(id) {
    const dest = routeDest(id);
    if (!dest) return;
    stopRouteAnimation();
    routeState.destId = id;
    routeState.progress = 0;
    $$('.dest-btn').forEach((btn) => {
      const active = btn.dataset.dest === id;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
    if (routeEls.lead) routeEls.lead.textContent = dest.lead;
    if (routeEls.destName) routeEls.destName.textContent = dest.name;
    if (routeEls.miles) routeEls.miles.textContent = String(dest.miles);
    if (routeEls.destEnd) routeEls.destEnd.textContent = dest.name;
    if (routeEls.cite) {
      const source = citationSource(dest.cite);
      routeEls.cite.dataset.cite = dest.cite;
      routeEls.cite.textContent = '据 · ' + (source ? source.book : '里程表');
    }
    buildRouteMap();
    renderReconcile();
    renderRouteCalc();
    if (routeEls.stationsMeta) {
      routeEls.stationsMeta.textContent = '全程 ' + Math.round(Number(dest.miles) / 30) + ' 驿（示意）';
    }
    renderRouteProgress();
    updateRouteGoButton();
  }

  function initRoute() {
    if (!routeEls.map || !routeEls.speedGroup) return;
    buildSpeedButtons();
    routeEls.speedGroup.addEventListener('click', (event) => {
      const btn = event.target.closest('.speed-btn');
      if (!btn) return;
      routeState.speedId = btn.dataset.speed;
      renderSpeedButtons();
      renderRouteCalc();
    });
    $$('.dest-btn').forEach((btn) => btn.addEventListener('click', () => setRouteDestination(btn.dataset.dest)));
    if (routeEls.range) routeEls.range.addEventListener('input', () => {
      stopRouteAnimation();
      setRouteProgress(routeEls.range.value);
    });
    if (routeEls.go) routeEls.go.addEventListener('click', toggleRouteAnimation);
    if (routeEls.reset) routeEls.reset.addEventListener('click', () => {
      stopRouteAnimation();
      setRouteProgress(0);
    });
    if (routeEls.reconcileToggle && routeEls.reconcilePanel) {
      routeEls.reconcileToggle.addEventListener('click', () => {
        const open = routeEls.reconcileToggle.getAttribute('aria-expanded') === 'true';
        routeEls.reconcileToggle.setAttribute('aria-expanded', String(!open));
        routeEls.reconcilePanel.hidden = open;
      });
    }
    setRouteDestination(routeState.destId);
  }

  /* ---------------------------------------------------------
     02 · One man's official career
     --------------------------------------------------------- */
  const careerEvents = D.career.events;
  const careerPlaceOrder = [];
  careerEvents.forEach((event) => {
    if (!careerPlaceOrder.includes(event.place)) careerPlaceOrder.push(event.place);
  });
  let careerIndex = 0;
  let careerGeom = null;
  const careerEls = {
    map: $('#careerMap'), nowPlace: $('#careerNowPlace'), nowModern: $('#careerNowModern'),
    nowYear: $('#careerNowYear'), detail: $('#careerDetail'), timeline: $('#careerTimeline'),
    scrub: $('#careerRange'), scrubValue: $('#careerScrubValue')
  };

  function buildCareerMap() {
    if (!careerEls.map) return;
    const points = careerPlaceOrder.map((id) => project(D.route.places[id].coord));
    const markers = careerPlaceOrder.map((id) => {
      const place = D.route.places[id];
      const pt = project(place.coord);
      return '<g class="career-place" data-place="' + esc(id) + '" aria-hidden="true">' +
        '<circle class="career-place__halo" cx="' + round1(pt.x) + '" cy="' + round1(pt.y) + '" r="17"/>' +
        '<circle class="career-place__dot" cx="' + round1(pt.x) + '" cy="' + round1(pt.y) + '" r="6"/>' +
        '<text class="career-place__label" x="' + round1(pt.x + (place.dx || 0)) + '" y="' +
        round1(pt.y + (place.dy || 0)) + '" text-anchor="' + (place.anchor || 'middle') + '">' +
        esc(place.name) + '</text></g>';
    }).join('');
    careerEls.map.innerHTML =
      '<title id="careerMapTitle">白居易仕途地点示意</title>' +
      '<desc id="careerMapDesc">将仕途中出现过的地点按今地经纬摆位，以虚线按首次出现的先后连接，只为帮助看位置关系，不是实际行旅路线复原。</desc>' +
      mapBackdropMarkup() +
      '<path class="career-route-line" d="' + pathThrough(points) + '" aria-hidden="true"/>' +
      markers;
    careerGeom = { svg: careerEls.map };
  }

  function updateCareerMap() {
    if (!careerGeom) return;
    const currentEvent = careerEvents[careerIndex];
    const visited = new Set(careerEvents.slice(0, careerIndex + 1).map((event) => event.place));
    $$('.career-place', careerGeom.svg).forEach((node) => {
      const isCurrent = node.dataset.place === currentEvent.place;
      node.classList.toggle('is-visited', visited.has(node.dataset.place));
      node.classList.toggle('is-current', isCurrent);
    });
  }

  function buildCareerTimeline() {
    if (!careerEls.timeline) return;
    careerEls.timeline.innerHTML = careerEvents.map((event, index) =>
      '<button type="button" class="career-stop career-stop--' + esc(event.group) + '" data-career-index="' + index +
      '" aria-pressed="false">' +
      '<span class="career-stop__year">' + esc(event.shortYear || event.year) + '</span>' +
      '<span class="career-stop__label">' + esc(event.title) + '</span></button>'
    ).join('');
  }

  function updateCareerTimeline() {
    if (!careerEls.timeline) return;
    $$('.career-stop', careerEls.timeline).forEach((btn) => {
      const active = Number(btn.dataset.careerIndex) === careerIndex;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
      if (active) btn.setAttribute('aria-current', 'step');
      else btn.removeAttribute('aria-current');
    });
  }

  function careerDetailMarkup(event) {
    const n = careerEvents.length;
    const place = D.route.places[event.place];
    const insight = event.insight
      ? '<details class="career-insight"><summary>' + esc(event.insight.prompt) + '</summary><p>' +
        esc(event.insight.answer) + '</p></details>'
      : '';
    return '<div class="career-detail__top">' +
      '<div class="career-detail__years"><span class="career-year">' + esc(event.year) + '</span>' +
      (event.yearNote ? '<span class="career-year-note">' + esc(event.yearNote) + '</span>' : '') +
      '</div><span class="career-tag">' + esc(event.tag) + '</span></div>' +
      '<h3>' + esc(event.title) + '</h3>' +
      '<p class="career-detail__place">' + esc(event.placeName) +
      (place && place.modern ? ' · ' + esc(place.modern) : '') + '</p>' +
      '<blockquote class="career-detail__quote">' + lines(event.quote) + '</blockquote>' +
      '<p class="career-detail__desc">' + esc(event.desc) + '</p>' + insight +
      (event.note ? '<p class="career-detail__note"><span>按</span>' + esc(event.note) + '</p>' : '') +
      '<div class="career-detail__foot">' +
      '<div class="career-detail__cites">' + citeChips(event.cites) + '</div>' +
      '<div class="career-detail__nav">' +
      '<button type="button" class="text-btn" id="careerPrev"' + (careerIndex === 0 ? ' disabled' : '') +
      '>← 上一站</button>' +
      '<span class="career-step-count">' + (careerIndex + 1) + ' / ' + n + '</span>' +
      '<button type="button" class="btn btn--red" id="careerNext">' +
      (careerIndex === n - 1 ? '从头看起' : '下一站') + ' <span aria-hidden="true">→</span></button>' +
      '</div></div>';
  }

  function renderCareerDetail(direction = 0, animate = true) {
    if (!careerEls.detail) return;
    const event = careerEvents[careerIndex];
    careerEls.detail.classList.remove('is-refresh');
    // Force the next animation class to take effect when stepping quickly.
    void careerEls.detail.offsetWidth;
    careerEls.detail.dataset.index = String(careerIndex + 1).padStart(2, '0');
    careerEls.detail.innerHTML = careerDetailMarkup(event);
    if (animate) careerEls.detail.classList.add('is-refresh');
    if (direction) turnPage(careerEls.detail, direction);
    if (animate) window.setTimeout(() => careerEls.detail.classList.remove('is-refresh'), 720);
  }

  function setCareerIndex(index, options = {}) {
    const n = careerEvents.length;
    const previousIndex = careerIndex;
    const nextIndex = ((index % n) + n) % n;
    let direction = Number(options.direction) || 0;
    const animate = options.animate !== false && !options.initial;
    if (!direction && animate && nextIndex !== previousIndex) {
      direction = index > previousIndex || (previousIndex === n - 1 && nextIndex === 0) ? 1 : -1;
    }
    careerIndex = nextIndex;
    const event = careerEvents[careerIndex];
    const place = D.route.places[event.place];
    if (careerEls.nowPlace) careerEls.nowPlace.textContent = place ? place.name : event.placeName;
    if (careerEls.nowModern) careerEls.nowModern.textContent = place ? (place.modern || '') : '';
    if (careerEls.nowYear) careerEls.nowYear.textContent = event.year;
    if (careerEls.scrub) {
      careerEls.scrub.value = String(careerIndex);
      careerEls.scrub.setAttribute('aria-valuetext', event.year + '，' + event.title);
    }
    if (careerEls.scrubValue) careerEls.scrubValue.textContent = event.year + ' · ' + event.title;
    updateCareerMap();
    updateCareerTimeline();
    renderCareerDetail(direction, animate);
    if (options.scroll) placeAfterRender(careerEls.detail);
  }

  function initCareer() {
    if (!careerEls.map || !careerEls.detail || !careerEls.timeline) return;
    buildCareerMap();
    buildCareerTimeline();
    careerEls.timeline.addEventListener('click', (event) => {
      const btn = event.target.closest('.career-stop');
      if (!btn) return;
      setCareerIndex(Number(btn.dataset.careerIndex), { scroll: true });
    });
    careerEls.detail.addEventListener('click', (event) => {
      if (event.target.closest('#careerPrev')) setCareerIndex(careerIndex - 1, { scroll: true });
      else if (event.target.closest('#careerNext')) setCareerIndex(careerIndex + 1, { scroll: true });
    });
    if (careerEls.scrub) careerEls.scrub.addEventListener('input', () => {
      setCareerIndex(Number(careerEls.scrub.value), { animate: false });
    });
    setCareerIndex(0);
  }

  /* ---------------------------------------------------------
     03 · A small dictionary of offices
     --------------------------------------------------------- */
  const lexState = { query: '', category: '全部', selectedId: D.glossary[0] ? D.glossary[0].id : null };
  const lexCategories = ['全部'].concat(Array.from(new Set(D.glossary.map((item) => item.category))));
  const lexEls = {
    search: $('#lexSearch'), clear: $('#lexClear'), filters: $('#lexFilters'), list: $('#lexList'),
    count: $('#lexCount'), detail: $('#lexDetail')
  };

  function lexMatches(item) {
    if (lexState.category !== '全部' && item.category !== lexState.category) return false;
    const needle = norm(lexState.query);
    if (!needle) return true;
    return norm([
      item.name, item.category, item.office, item.rank, item.count, item.hook,
      item.desc, item.quote, item.note
    ].join(' ')).includes(needle);
  }

  function buildLexFilters() {
    if (!lexEls.filters) return;
    lexEls.filters.innerHTML = lexCategories.map((category) =>
      '<button type="button" class="filter-btn' + (category === lexState.category ? ' is-active' : '') +
      '" data-lex-cat="' + esc(category) + '" aria-pressed="' + String(category === lexState.category) +
      '">' + esc(category) + '</button>'
    ).join('');
  }

  function updateLexFilterButtons() {
    if (!lexEls.filters) return;
    $$('.filter-btn', lexEls.filters).forEach((btn) => {
      const active = btn.dataset.lexCat === lexState.category;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
  }

  function renderLexDetail(item, direction = 0) {
    if (!lexEls.detail) return;
    if (!item) {
      lexEls.detail.innerHTML = '<div class="lex-empty"><div><strong>查不到这个词</strong>' +
        '<p>换一个字，或把类别放宽到“全部”。<br>这里收的是理解本站所需的官名，不是唐代全部职官。</p>' +
        '<button type="button" class="text-btn" data-lex-reset>清一清搜索条件</button></div></div>';
      if (direction) turnPage(lexEls.detail, direction);
      return;
    }
    const watermark = Array.from(item.name)[0] || '官';
    lexEls.detail.innerHTML =
      '<span class="lex-detail__watermark" aria-hidden="true">' + esc(watermark) + '</span>' +
      '<div class="lex-detail__head"><div><h3 class="lex-detail__name">' + esc(item.name) + '</h3></div>' +
      '<span class="lex-detail__badge">' + esc(item.category) + '</span></div>' +
      '<p class="lex-detail__hook">' + esc(item.hook) + '</p>' +
      '<dl class="lex-facts">' +
      '<div class="lex-fact"><dt>所属</dt><dd>' + esc(item.office) + '</dd></div>' +
      '<div class="lex-fact"><dt>品秩</dt><dd class="lex-fact__rank">' + esc(item.rank) + '</dd></div>' +
      '<div class="lex-fact"><dt>员额</dt><dd>' + esc(item.count) + '</dd></div>' +
      '</dl>' +
      '<p class="lex-detail__body">' + esc(item.desc) + '</p>' +
      '<blockquote class="lex-quote">' + lines(item.quote) + '</blockquote>' +
      (item.note ? '<p class="lex-detail__note"><span>按</span>' + esc(item.note) + '</p>' : '') +
      '<div class="lex-detail__foot"><div class="lex-detail__cites">' + citeChips(item.cites) + '</div>' +
      '<span class="lex-detail__hint">点“据”看原文</span></div>';
    if (direction) turnPage(lexEls.detail, direction);
  }

  function renderLexAll(options = {}) {
    if (!lexEls.list || !lexEls.detail) return;
    const listScroll = lexEls.list.scrollTop;
    const results = D.glossary.filter(lexMatches);
    if (!results.some((item) => item.id === lexState.selectedId)) {
      lexState.selectedId = results[0] ? results[0].id : null;
    }
    if (lexEls.search) lexEls.search.value = lexState.query;
    if (lexEls.clear) lexEls.clear.hidden = !lexState.query;
    if (lexEls.count) lexEls.count.textContent = results.length + ' 个词条';
    updateLexFilterButtons();
    lexEls.list.innerHTML = results.length
      ? results.map((item) =>
        '<button type="button" class="lex-item' + (item.id === lexState.selectedId ? ' is-active' : '') +
        '" data-lex-id="' + esc(item.id) + '">' +
        '<span class="lex-item__main"><span class="lex-item__name">' + esc(item.name) + '</span>' +
        '<span class="lex-item__meta">' + esc(item.category) + ' · ' + esc(item.office) + '</span></span>' +
        '<span class="lex-item__arrow" aria-hidden="true">↗</span></button>'
      ).join('')
      : '<p class="no-results" style="padding:26px 6px;text-align:center;color:var(--ink-faint);font-size:13px">没有匹配的词条。</p>';
    lexEls.list.scrollTop = listScroll;
    const selected = D.glossary.find((item) => item.id === lexState.selectedId) || null;
    renderLexDetail(selected, Number(options.turn) || 0);
    if (options.focusId && lexEls.list) {
      const fresh = $$('.lex-item', lexEls.list).find((btn) => btn.dataset.lexId === options.focusId);
      if (fresh) fresh.focus({ preventScroll: true });
    }
    if (options.scroll) placeAfterRender(lexEls.detail);
  }

  function initLexicon() {
    if (!lexEls.list || !lexEls.detail || !lexEls.search) return;
    buildLexFilters();
    lexEls.search.addEventListener('input', () => {
      lexState.query = lexEls.search.value;
      renderLexAll();
    });
    if (lexEls.clear) lexEls.clear.addEventListener('click', () => {
      lexState.query = '';
      renderLexAll();
      lexEls.search.focus();
    });
    if (lexEls.filters) lexEls.filters.addEventListener('click', (event) => {
      const btn = event.target.closest('.filter-btn');
      if (!btn) return;
      lexState.category = btn.dataset.lexCat;
      renderLexAll();
    });
    lexEls.list.addEventListener('click', (event) => {
      const btn = event.target.closest('.lex-item');
      if (!btn) return;
      const ids = $$('.lex-item', lexEls.list).map((item) => item.dataset.lexId);
      const from = ids.indexOf(lexState.selectedId);
      const to = ids.indexOf(btn.dataset.lexId);
      const direction = to === from ? 0 : (to > from ? 1 : -1);
      lexState.selectedId = btn.dataset.lexId;
      renderLexAll({ focusId: btn.dataset.lexId, turn: direction, scroll: isNarrow(860) });
    });
    lexEls.detail.addEventListener('click', (event) => {
      if (!event.target.closest('[data-lex-reset]')) return;
      lexState.query = '';
      lexState.category = '全部';
      renderLexAll();
      lexEls.search.focus();
    });
    renderLexAll();
  }

  /* ---------------------------------------------------------
     04 · Dress colours and ranks
     --------------------------------------------------------- */
  const dressRanks = D.dress.ranks;
  const dressState = { order: [], index: 0, correct: 0, answered: false, completed: false };
  const beltColours = { jade: '#a6c9a6', gold: '#ddb56f', silver: '#cbd4d1', brass: '#b3955d' };
  const dressEls = {
    mount: $('#dressFigureMount'), alt: $('#dressAlt'), clue: $('#dressClue'),
    question: $('#dressQuestion'), options: $('#dressOptions'), feedback: $('#dressFeedback'),
    actions: $('#dressActions'), next: $('#dressNext'), restart: $('#dressRestart'),
    progress: $('#dressProgressBar'), score: $('#dressScore'), counter: $('#dressCounter'),
    stage: $('.dress-stage')
  };

  function dressSvgMarkup(rank) {
    const buckle = beltColours[rank.beltKey] || '#e1b97a';
    const plates = [[152, 266], [180, 269], [207, 272], [254, 272], [281, 269], [309, 265]];
    const plateMarkup = plates.map((pos) =>
      '<circle class="dress-belt-plate" cx="' + pos[0] + '" cy="' + pos[1] + '" r="5.2" fill="var(--buckle)"/>' +
      '<circle class="dress-ornament dress-ornament--' + rank.beltKey + '" cx="' + pos[0] +
      '" cy="' + pos[1] + '" r="2.1"/>'
    ).join('');
    const aria = rank.label + '服色示意：' + rank.color + '袍，' + rank.belt;

    return '<svg class="dress-svg is-switching" viewBox="0 0 460 520" role="img" aria-label="' +
      esc(aria) + '" style="--buckle:' + buckle + '">' +
      '<circle class="dress-aura" cx="230" cy="244" r="196"/>' +
      '<circle class="dress-aura-dash" cx="230" cy="244" r="180"/>' +
      '<path class="dress-halo-line" d="M51 244 H409 M97 126 C140 69 320 69 363 126" stroke-dasharray="1 7"/>' +
      '<ellipse class="dress-platform" cx="230" cy="490" rx="148" ry="20"/>' +
      '<ellipse cx="230" cy="494" rx="110" ry="10" fill="rgba(0,0,0,.24)"/>' +
      // shoes
      '<path class="dress-shoe" d="M163 485 C180 491 197 491 213 486 L211 498 C194 503 178 503 162 498 Z"/>' +
      '<path class="dress-shoe" d="M247 486 C264 491 281 491 298 484 L300 498 C283 503 266 503 249 498 Z"/>' +
      // wide sleeves, behind the body
      '<path class="dress-robe" fill="' + rank.robe + '" d="M146 144 C124 150 103 166 86 189 C69 213 60 270 61 330 C62 371 63 396 75 414 C84 428 101 432 113 421 C126 409 127 389 122 365 C114 319 119 251 134 207 C141 186 150 166 157 151 Z"/>' +
      '<path class="dress-robe" fill="' + rank.robe + '" d="M314 144 C336 150 357 166 374 189 C391 213 400 270 399 330 C398 371 397 396 385 414 C376 428 359 432 347 421 C334 409 333 389 338 365 C346 319 341 251 326 207 C319 186 310 166 303 151 Z"/>' +
      // main robe
      '<path class="dress-robe" fill="' + rank.robe + '" d="M198 113 C178 117 152 129 136 147 C118 167 112 194 112 223 C105 294 97 378 95 448 C94 473 110 487 133 488 L327 488 C350 487 366 473 365 448 C363 378 355 294 348 223 C348 194 342 167 324 147 C308 129 282 117 262 113 C244 125 216 125 198 113 Z"/>' +
      // shaded and lit folds
      '<path class="dress-robe-shade" fill="' + rank.robeDark + '" d="M198 113 C178 117 152 129 136 147 C118 167 112 194 112 223 C105 294 97 378 95 448 C94 473 110 487 133 488 L211 488 C188 401 182 296 190 221 C194 170 197 139 205 111 Z"/>' +
      '<path class="dress-robe-light" fill="' + rank.robeLight + '" d="M262 113 C282 117 308 129 324 147 C342 167 348 194 348 223 C355 294 363 378 365 448 C366 473 350 487 327 488 L270 488 C298 395 292 292 275 213 C271 173 267 138 254 111 Z"/>' +
      '<path class="dress-fold" d="M169 207 C158 293 150 392 148 481"/>' +
      '<path class="dress-fold" d="M205 169 C198 270 197 390 196 481"/>' +
      '<path class="dress-fold-light" d="M229 164 C237 276 241 389 242 479"/>' +
      '<path class="dress-fold-light" d="M281 205 C294 292 302 390 305 480"/>' +
      '<path class="dress-fold" d="M116 184 C103 259 98 333 105 395"/>' +
      '<path class="dress-fold-light" d="M342 182 C354 258 360 333 355 397"/>' +
      '<path class="dress-hemline" d="M111 454 C161 468 302 468 351 453"/>' +
      '<path class="dress-hemline" d="M102 468 C158 484 304 484 358 466" stroke-dasharray="2 5"/>' +
      // neck and head
      '<rect class="dress-neck" x="217" y="101" width="26" height="31" rx="10"/>' +
      '<circle class="dress-bun" cx="230" cy="39" r="14"/>' +
      '<circle class="dress-head" cx="230" cy="82" r="25"/>' +
      '<path d="M204 75 C207 59 253 59 256 75 L256 85 C249 67 211 67 204 85 Z" fill="#1a1b17"/>' +
      '<path d="M201 64 C203 40 257 40 259 64 L265 70 C250 61 210 61 195 70 Z" class="dress-hat"/>' +
      '<path d="M205 66 C189 77 181 94 176 108 C190 100 202 89 211 78 Z" class="dress-hat"/>' +
      '<path d="M255 66 C271 77 279 94 284 108 C270 100 258 89 249 78 Z" class="dress-hat"/>' +
      '<path d="M217 82 q5 -3 10 0 M235 82 q5 -3 10 0" fill="none" stroke="#574331" stroke-width="1.7" stroke-linecap="round"/>' +
      '<path d="M225 93 q5 4 10 0" fill="none" stroke="#7d5e49" stroke-width="1.4" stroke-linecap="round" opacity=".75"/>' +
      // crossed collar, over the robe
      '<path class="dress-collar" d="M200 111 C213 123 227 145 236 159 L247 150 C236 131 222 111 213 103 Z"/>' +
      '<path class="dress-collar" d="M260 111 C247 123 233 145 224 159 L213 150 C224 131 238 111 247 103 Z"/>' +
      '<path class="dress-collar-shadow" d="M225 148 L238 158 L234 164 L221 154 Z"/>' +
      // belt
      '<path class="dress-belt" d="M116 248 Q230 268 344 248 L346 276 Q230 298 114 276 Z"/>' +
      '<path class="dress-belt-edge" d="M117 253 Q230 273 343 253 M115 275 Q230 297 345 275"/>' +
      plateMarkup +
      '<rect class="dress-buckle" x="214" y="260" width="32" height="27" rx="4"/>' +
      '<circle class="dress-ornament dress-ornament--' + rank.beltKey + '" cx="230" cy="273.5" r="4.8"/>' +
      // little seal and caption
      '<g><rect class="dress-seal" x="353" y="417" width="38" height="43" rx="2"/>' +
      '<text class="dress-seal-text" x="372" y="436" text-anchor="middle">服</text>' +
      '<text class="dress-seal-text" x="372" y="452" text-anchor="middle">色</text></g>' +
      '<text class="dress-stage-caption" x="58" y="514">上元元年 · 八月令 · 示意</text>' +
      '</svg>';
  }

  function shuffledRanks() {
    const order = dressRanks.slice();
    for (let i = order.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    return order;
  }

  function renderDressQuestion() {
    if (!dressEls.mount || !dressEls.options) return;
    const rank = dressState.order[dressState.index];
    dressState.answered = false;
    dressState.completed = false;
    if (dressEls.counter) dressEls.counter.textContent = '第 ' + (dressState.index + 1) + ' / ' + dressRanks.length + ' 问';
    if (dressEls.question) dressEls.question.textContent = '这件袍、这条带，对应哪一品？';
    dressEls.mount.innerHTML = dressSvgMarkup(rank);
    const figure = $('.dress-svg', dressEls.mount);
    if (figure) {
      const clearFigureAnimation = () => figure.classList.remove('is-switching');
      figure.addEventListener('animationend', clearFigureAnimation, { once: true });
      window.setTimeout(clearFigureAnimation, 720);
    }
    if (dressEls.alt) {
      dressEls.alt.textContent = '服色示意：' + rank.label + '，' + rank.color + '袍，配' + rank.belt + '。';
    }
    if (dressEls.clue) dressEls.clue.textContent = '选一个答案，看看这一身的线索。';
    if (dressEls.feedback) {
      dressEls.feedback.hidden = true;
      dressEls.feedback.innerHTML = '';
      dressEls.feedback.classList.remove('is-wrong');
    }
    dressEls.options.innerHTML = dressRanks.map((item, i) =>
      '<button type="button" class="dress-option" data-answer="' + esc(item.id) + '" aria-pressed="false">' +
      '<span class="dress-option__key">' + String.fromCharCode(65 + i) + '</span><span>' + esc(item.label) + '</span></button>'
    ).join('');
    if (dressEls.next) dressEls.next.hidden = true;
    if (dressEls.restart) dressEls.restart.hidden = true;
    if (dressEls.score) dressEls.score.textContent = '答对 ' + dressState.correct + ' 题';
    if (dressEls.progress) dressEls.progress.style.width = ((dressState.index / dressRanks.length) * 100) + '%';
  }

  function answerDress(choiceId) {
    if (dressState.answered || dressState.completed) return;
    const target = dressState.order[dressState.index];
    const chosen = dressRanks.find((item) => item.id === choiceId);
    if (!chosen) return;
    dressState.answered = true;
    const right = chosen.id === target.id;
    if (right) dressState.correct += 1;
    if (dressEls.options) {
      $$('.dress-option', dressEls.options).forEach((btn) => {
        btn.disabled = true;
        const id = btn.dataset.answer;
        btn.setAttribute('aria-pressed', String(id === choiceId));
        if (id === target.id) btn.classList.add('is-right');
        else if (id === choiceId) btn.classList.add('is-wrong');
        else btn.classList.add('is-dim');
      });
    }
    if (dressEls.clue) dressEls.clue.textContent = '线索：' + target.clue + '。';
    if (dressEls.feedback) {
      dressEls.feedback.hidden = false;
      dressEls.feedback.classList.toggle('is-wrong', !right);
      dressEls.feedback.innerHTML = right
        ? '<strong>答对了：' + esc(target.label) + '。</strong>先看袍色，再核革带质地；这一身的线索是“' + esc(target.clue) + '”。'
        : '<strong>这一身不是' + esc(chosen.label) + '。</strong>它对应的是' + esc(target.label) +
          '：“' + esc(target.clue) + '”。把袍色和革带一起看。';
    }
    if (dressEls.score) dressEls.score.textContent = '答对 ' + dressState.correct + ' 题';
    if (dressEls.progress) {
      dressEls.progress.style.width = (((dressState.index + 1) / dressRanks.length) * 100) + '%';
    }
    if (dressEls.next) {
      dressEls.next.hidden = false;
      dressEls.next.innerHTML = (dressState.index === dressRanks.length - 1 ? '看本轮成绩' : '下一题') +
        ' <span aria-hidden="true">→</span>';
    }
  }

  function showDressResult() {
    dressState.completed = true;
    if (dressEls.counter) dressEls.counter.textContent = '七问已毕';
    if (dressEls.question) dressEls.question.textContent = '本轮结束：答对 ' + dressState.correct + ' / ' + dressRanks.length + ' 题';
    if (dressEls.options) dressEls.options.innerHTML = '';
    if (dressEls.feedback) {
      dressEls.feedback.hidden = false;
      dressEls.feedback.classList.remove('is-wrong');
      dressEls.feedback.innerHTML = '<strong>走完了这一轮。</strong>记住：这套袍色与革带只属于上元元年八月的那道令；' +
        '换个年代，答案就会变。点“再来一轮”，或回到上面的任一题看看原文。';
    }
    if (dressEls.clue) dressEls.clue.textContent = '已收官。这一张切片之外，唐代的服制还会不断修改。';
    if (dressEls.next) dressEls.next.hidden = true;
    if (dressEls.restart) dressEls.restart.hidden = false;
    if (dressEls.progress) dressEls.progress.style.width = '100%';
  }

  function startDressRound(animate = false) {
    dressState.order = shuffledRanks();
    dressState.index = 0;
    dressState.correct = 0;
    dressState.answered = false;
    dressState.completed = false;
    renderDressQuestion();
    if (animate) {
      turnPage(dressEls.stage, 1);
      placeAfterRender(dressEls.stage);
    }
  }

  function initDress() {
    if (!dressEls.mount || !dressEls.options) return;
    dressEls.options.addEventListener('click', (event) => {
      const btn = event.target.closest('.dress-option');
      if (btn) answerDress(btn.dataset.answer);
    });
    if (dressEls.next) dressEls.next.addEventListener('click', () => {
      if (!dressState.answered || dressState.completed) return;
      if (dressState.index < dressRanks.length - 1) {
        dressState.index += 1;
        renderDressQuestion();
        turnPage(dressEls.stage, 1);
        placeAfterRender(dressEls.stage);
      } else {
        showDressResult();
        turnPage(dressEls.stage, 1);
        placeAfterRender(dressEls.stage);
      }
    });
    if (dressEls.restart) dressEls.restart.addEventListener('click', () => startDressRound(true));
    startDressRound(false);
  }

  /* A free-play colour rail: same 674 decree, same figure, no scoring. */
  const paletteEls = {
    root: $('#paletteLab'), figure: $('#paletteFigure'), swatches: $('#paletteSwatches'),
    rank: $('#paletteRank'), clue: $('#paletteClue'), range: $('#paletteRange')
  };
  const paletteState = { index: 0 };

  function renderPalette(index, turn = 0) {
    if (!paletteEls.figure || !dressRanks.length) return;
    const next = Math.max(0, Math.min(dressRanks.length - 1, Number(index) || 0));
    paletteState.index = next;
    const rank = dressRanks[next];
    paletteEls.figure.innerHTML = dressSvgMarkup(rank);
    if (paletteEls.rank) paletteEls.rank.textContent = rank.label;
    if (paletteEls.clue) paletteEls.clue.textContent = rank.clue;
    if (paletteEls.range) {
      paletteEls.range.value = String(next);
      paletteEls.range.setAttribute('aria-valuetext', rank.label + '，' + rank.clue);
    }
    if (paletteEls.swatches) {
      $$('.palette__swatch', paletteEls.swatches).forEach((btn, i) => {
        const active = i === next;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-pressed', String(active));
      });
    }
    if (turn) turnPage(paletteEls.figure, turn);
  }

  function initPalette() {
    if (!paletteEls.figure || !paletteEls.swatches || !paletteEls.range) return;
    paletteEls.swatches.innerHTML = dressRanks.map((rank, index) =>
      '<button type="button" class="palette__swatch" data-palette-index="' + index +
      '" aria-pressed="false" aria-label="' + esc(rank.label + '：' + rank.clue) + '" ' +
      'style="--swatch:' + esc(rank.robe) + '">' +
      '<span class="palette__swatch-dot" aria-hidden="true"></span>' +
      '<span>' + esc(rank.label) + '</span></button>'
    ).join('');
    paletteEls.swatches.addEventListener('click', (event) => {
      const btn = event.target.closest('.palette__swatch');
      if (!btn) return;
      const next = Number(btn.dataset.paletteIndex);
      renderPalette(next, next === paletteState.index ? 0 : (next > paletteState.index ? 1 : -1));
    });
    paletteEls.range.addEventListener('input', () => {
      const next = Number(paletteEls.range.value);
      renderPalette(next, next === paletteState.index ? 0 : (next > paletteState.index ? 1 : -1));
    });
    renderPalette(0, 0);
  }

  /* ---------------------------------------------------------
     Explore the atlas: nodes, layers, zoom and drag
     --------------------------------------------------------- */
  const atlasEls = {
    root: $('#atlas'), map: $('#atlasMap'), stage: $('#atlasStage'), viewport: $('.atlas-viewport', $('#atlas')),
    filters: $('#atlasFilters'), list: $('#atlasPlaceList'), listNote: $('#atlasListNote'),
    kicker: $('#atlasPlaceKicker'), no: $('#atlasPlaceNo'), name: $('#atlasPlaceName'),
    modern: $('#atlasPlaceModern'), body: $('#atlasPlaceBody'), groups: $('#atlasPlaceGroups'),
    cites: $('#atlasPlaceCites'), status: $('#atlasStatus'),
    zoomOut: $('#atlasZoomOut'), zoomIn: $('#atlasZoomIn'), zoomVal: $('#atlasZoomVal'),
    zoomReset: $('#atlasZoomReset'), hint: $('.atlas-drag-hint', $('#atlas'))
  };
  const atlasGroupSets = {
    all: new Set(D.atlas.map((item) => item.id)),
    suzhou: new Set((D.route.destinations.find((item) => item.id === 'suzhou') || { route: [] }).route),
    jiangzhou: new Set((D.route.destinations.find((item) => item.id === 'jiangzhou') || { route: [] }).route),
    career: new Set(careerEvents.map((event) => event.place))
  };
  const atlasState = { mode: 'all', selectedId: D.atlas[0] ? D.atlas[0].id : null, zoom: 1, tx: 0, ty: 0 };
  const ATLAS_ZOOM_MIN = 1;
  const ATLAS_ZOOM_MAX = 2.5;
  const ATLAS_ZOOM_STEP = 0.25;
  const ATLAS_LABEL_TWEAKS = { shangzhou: { dy: -22 } };
  let atlasDrag = null;

  function atlasGroupNote(mode) {
    const group = D.atlasGroups.find((item) => item.id === mode);
    return group ? group.note : '';
  }

  function buildAtlasFilters() {
    if (!atlasEls.filters) return;
    atlasEls.filters.innerHTML = D.atlasGroups.map((group) =>
      '<button type="button" class="atlas-layer" data-atlas-mode="' + esc(group.id) +
      '" aria-pressed="false"><span>' + esc(group.label) + '</span><small>' + esc(group.note) + '</small></button>'
    ).join('');
  }

  function buildAtlasMap() {
    if (!atlasEls.map) return;
    const routes = D.route.destinations.map((dest) => {
      const points = dest.route.map((id) => project(D.route.places[id].coord));
      return '<path class="atlas-route atlas-route--' + esc(dest.id) + '" data-atlas-route="' +
        esc(dest.id) + '" d="' + pathThrough(points) + '" aria-hidden="true"/>';
    }).join('');
    const nodes = D.atlas.map((item) => {
      const place = D.route.places[item.id];
      if (!place) return '';
      const pt = project(place.coord);
      const x = round1(pt.x);
      const y = round1(pt.y);
      const tweak = ATLAS_LABEL_TWEAKS[item.id] || {};
      const labelX = round1(pt.x + (tweak.dx != null ? tweak.dx : (place.dx || 0)));
      const labelY = round1(pt.y + (tweak.dy != null ? tweak.dy : (place.dy || 0)));
      return '<g class="atlas-node" data-atlas-id="' + esc(item.id) + '" role="button" tabindex="0" ' +
        'aria-pressed="false" aria-label="' + esc(place.name + '，' + (place.modern || '') + '；回车查看') + '">' +
        '<circle class="atlas-node__aura" cx="' + x + '" cy="' + y + '" r="13" aria-hidden="true"/>' +
        '<circle class="atlas-node__dot" cx="' + x + '" cy="' + y + '" r="5.2" aria-hidden="true"/>' +
        '<text class="atlas-node__label" x="' + labelX + '" y="' + labelY + '" text-anchor="' +
        esc(place.anchor || 'middle') + '" aria-hidden="true">' + esc(place.name) + '</text>' +
        '<circle class="atlas-node__hit" cx="' + x + '" cy="' + y + '" r="16" aria-hidden="true"/>' +
        '</g>';
    }).join('');
    atlasEls.map.innerHTML =
      '<title id="atlasMapTitle">可缩放的大唐行程舆图</title>' +
      '<desc id="atlasMapDesc">一张工作草图：十九处地名按今地经纬落点，用两条示意线串起长安至苏州和长安至江州的路程；可以点选、放大和拖动。</desc>' +
      mapBackdropMarkup() + routes + nodes;
  }

  function buildAtlasDirectory() {
    if (!atlasEls.list) return;
    atlasEls.list.innerHTML = D.atlas.map((item, index) => {
      const place = D.route.places[item.id];
      return '<button type="button" class="atlas-place-btn" data-atlas-place="' + esc(item.id) +
        '" aria-pressed="false"><span class="atlas-place-btn__no">' + String(index + 1).padStart(2, '0') +
        '</span><span class="atlas-place-btn__name">' + esc(place ? place.name : item.id) + '</span></button>';
    }).join('');
  }

  function atlasMembership(id) {
    const parts = [];
    D.route.destinations.forEach((dest) => {
      const pos = dest.route.indexOf(id);
      if (pos < 0) return;
      const where = pos === 0 ? '起点' : pos === dest.route.length - 1 ? '终点' : '第 ' + (pos + 1) + ' 站';
      parts.push('<span class="atlas-group-chip atlas-group-chip--' + esc(dest.id) + '">' +
        esc(dest.name + '线 · ' + where) + '</span>');
    });
    const stops = careerEvents.filter((event) => event.place === id).length;
    if (stops) {
      parts.push('<span class="atlas-group-chip atlas-group-chip--career">仕途足迹 · ' + stops + ' 个停靠点</span>');
    }
    return parts.join('');
  }

  function atlasBaseSize() {
    if (!atlasEls.map) return { width: 900, height: 520 };
    const rect = atlasEls.map.getBoundingClientRect();
    const zoom = Math.max(1, atlasState.zoom);
    return { width: rect.width / zoom, height: rect.height / zoom };
  }

  function clampAtlasPan() {
    const width = atlasEls.viewport ? atlasEls.viewport.clientWidth : 0;
    const height = atlasEls.viewport ? atlasEls.viewport.clientHeight : 0;
    const base = atlasBaseSize();
    const minX = Math.min(0, width - base.width * atlasState.zoom);
    const minY = Math.min(0, height - base.height * atlasState.zoom);
    atlasState.tx = Math.min(0, Math.max(minX, atlasState.tx));
    atlasState.ty = Math.min(0, Math.max(minY, atlasState.ty));
    if (atlasState.zoom <= ATLAS_ZOOM_MIN + 0.001) {
      atlasState.zoom = 1;
      atlasState.tx = 0;
      atlasState.ty = 0;
    }
  }

  function applyAtlasTransform() {
    if (!atlasEls.map) return;
    clampAtlasPan();
    atlasEls.map.style.transform = 'translate3d(' + atlasState.tx.toFixed(2) + 'px,' +
      atlasState.ty.toFixed(2) + 'px,0) scale(' + atlasState.zoom + ')';
    const zoomed = atlasState.zoom > ATLAS_ZOOM_MIN + 0.001;
    if (atlasEls.stage) atlasEls.stage.classList.toggle('is-zoomed', zoomed);
    if (atlasEls.viewport) atlasEls.viewport.classList.toggle('is-zoomed', zoomed);
    if (atlasEls.zoomVal) atlasEls.zoomVal.textContent = Math.round(atlasState.zoom * 100) + '%';
    if (atlasEls.zoomOut) atlasEls.zoomOut.disabled = !zoomed;
    if (atlasEls.zoomIn) atlasEls.zoomIn.disabled = atlasState.zoom >= ATLAS_ZOOM_MAX - 0.001;
    if (atlasEls.zoomReset) atlasEls.zoomReset.disabled = !zoomed;
    if (atlasEls.hint) atlasEls.hint.classList.toggle('is-active', zoomed);
  }

  function setAtlasZoom(value, anchor) {
    const oldZoom = atlasState.zoom;
    const nextZoom = Math.max(ATLAS_ZOOM_MIN, Math.min(ATLAS_ZOOM_MAX, Math.round(value * 100) / 100));
    if (Math.abs(nextZoom - oldZoom) < 0.001) return;
    const width = atlasEls.viewport ? atlasEls.viewport.clientWidth : 0;
    const height = atlasEls.viewport ? atlasEls.viewport.clientHeight : 0;
    const ax = anchor ? anchor.x : width / 2;
    const ay = anchor ? anchor.y : height / 2;
    const scrolled = oldZoom <= ATLAS_ZOOM_MIN + 0.001 && atlasEls.viewport;
    const scrollLeft = scrolled ? atlasEls.viewport.scrollLeft : 0;
    const scrollTop = scrolled ? atlasEls.viewport.scrollTop : 0;
    const contentX = (scrollLeft + ax - atlasState.tx) / oldZoom;
    const contentY = (scrollTop + ay - atlasState.ty) / oldZoom;
    atlasState.zoom = nextZoom;
    if (nextZoom <= ATLAS_ZOOM_MIN + 0.001) {
      atlasState.tx = 0;
      atlasState.ty = 0;
      applyAtlasTransform();
      if (atlasEls.viewport) {
        atlasEls.viewport.scrollLeft = Math.max(0, contentX - ax);
        atlasEls.viewport.scrollTop = Math.max(0, contentY - ay);
      }
      return;
    }
    atlasState.tx = ax - contentX * nextZoom;
    atlasState.ty = ay - contentY * nextZoom;
    if (atlasEls.viewport) {
      atlasEls.viewport.scrollLeft = 0;
      atlasEls.viewport.scrollTop = 0;
    }
    applyAtlasTransform();
  }

  function centerAtlasPlace(id) {
    if (!atlasEls.viewport) return;
    const place = D.route.places[id];
    if (!place) return;
    const pt = project(place.coord);
    const base = atlasBaseSize();
    const x = (pt.x / 900) * base.width;
    const y = (pt.y / 520) * base.height;
    if (atlasState.zoom <= ATLAS_ZOOM_MIN + 0.001) {
      const maxLeft = Math.max(0, atlasEls.viewport.scrollWidth - atlasEls.viewport.clientWidth);
      atlasEls.viewport.scrollTo({
        left: Math.max(0, Math.min(maxLeft, x - atlasEls.viewport.clientWidth / 2)),
        top: atlasEls.viewport.scrollTop,
        behavior: prefersReduced ? 'instant' : 'smooth'
      });
      return;
    }
    atlasState.tx = atlasEls.viewport.clientWidth / 2 - x * atlasState.zoom;
    atlasState.ty = atlasEls.viewport.clientHeight / 2 - y * atlasState.zoom;
    applyAtlasTransform();
  }

  function selectAtlasPlace(id, options = {}) {
    const index = D.atlas.findIndex((item) => item.id === id);
    if (index < 0) return;
    const item = D.atlas[index];
    const place = D.route.places[id];
    if (!place) return;
    atlasState.selectedId = id;
    $$('.atlas-node', atlasEls.map).forEach((node) => {
      const active = node.dataset.atlasId === id;
      node.classList.toggle('is-selected', active);
      node.setAttribute('aria-pressed', String(active));
    });
    $$('.atlas-place-btn', atlasEls.list).forEach((btn) => {
      const active = btn.dataset.atlasPlace === id;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
    if (atlasEls.kicker) atlasEls.kicker.textContent = item.kicker;
    if (atlasEls.no) atlasEls.no.textContent = String(index + 1).padStart(2, '0') + ' / ' + String(D.atlas.length).padStart(2, '0');
    if (atlasEls.name) atlasEls.name.textContent = place.name;
    if (atlasEls.modern) atlasEls.modern.textContent = place.modern || '';
    if (atlasEls.body) atlasEls.body.textContent = item.body;
    if (atlasEls.groups) atlasEls.groups.innerHTML = atlasMembership(id);
    if (atlasEls.cites) atlasEls.cites.innerHTML = citeChips(item.cites);
    if (atlasEls.status) {
      atlasEls.status.textContent = '已选择：' + place.name + '，' + (place.modern || '') + '。' + item.kicker;
    }
    if (options.center) centerAtlasPlace(id);
  }

  function setAtlasMode(mode) {
    const members = atlasGroupSets[mode];
    if (!members) return;
    atlasState.mode = mode;
    $$('.atlas-layer', atlasEls.filters).forEach((btn) => {
      const active = btn.dataset.atlasMode === mode;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
    $$('.atlas-node', atlasEls.map).forEach((node) => {
      node.classList.toggle('is-dim', !members.has(node.dataset.atlasId));
    });
    $$('.atlas-place-btn', atlasEls.list).forEach((btn) => {
      btn.classList.toggle('is-dim', !members.has(btn.dataset.atlasPlace));
    });
    $$('.atlas-route', atlasEls.map).forEach((path) => {
      const routeId = path.dataset.atlasRoute;
      const dim = mode !== 'all' && (mode === 'career' || mode !== routeId);
      path.classList.toggle('is-dim', dim);
    });
    if (atlasEls.listNote) atlasEls.listNote.textContent = atlasGroupNote(mode);
    if (!members.has(atlasState.selectedId)) {
      const first = D.atlas.find((item) => members.has(item.id));
      if (first) selectAtlasPlace(first.id, { center: false });
    } else {
      selectAtlasPlace(atlasState.selectedId, { center: false });
    }
  }

  function initAtlas() {
    if (!atlasEls.map || !atlasEls.viewport || !atlasEls.list || !atlasEls.filters) return;
    buildAtlasFilters();
    buildAtlasMap();
    buildAtlasDirectory();
    atlasEls.filters.addEventListener('click', (event) => {
      const btn = event.target.closest('.atlas-layer');
      if (btn) setAtlasMode(btn.dataset.atlasMode);
    });
    atlasEls.map.addEventListener('click', (event) => {
      const node = event.target.closest('.atlas-node');
      if (!node) return;
      if (!atlasGroupSets[atlasState.mode].has(node.dataset.atlasId)) setAtlasMode('all');
      selectAtlasPlace(node.dataset.atlasId);
    });
    atlasEls.map.addEventListener('keydown', (event) => {
      const node = event.target.closest('.atlas-node');
      if (!node || (event.key !== 'Enter' && event.key !== ' ')) return;
      event.preventDefault();
      if (!atlasGroupSets[atlasState.mode].has(node.dataset.atlasId)) setAtlasMode('all');
      selectAtlasPlace(node.dataset.atlasId);
    });
    atlasEls.list.addEventListener('click', (event) => {
      const btn = event.target.closest('.atlas-place-btn');
      if (!btn) return;
      if (!atlasGroupSets[atlasState.mode].has(btn.dataset.atlasPlace)) setAtlasMode('all');
      selectAtlasPlace(btn.dataset.atlasPlace, { center: true });
    });
    if (atlasEls.zoomIn) atlasEls.zoomIn.addEventListener('click', () => setAtlasZoom(atlasState.zoom + ATLAS_ZOOM_STEP));
    if (atlasEls.zoomOut) atlasEls.zoomOut.addEventListener('click', () => setAtlasZoom(atlasState.zoom - ATLAS_ZOOM_STEP));
    if (atlasEls.zoomReset) atlasEls.zoomReset.addEventListener('click', () => {
      atlasState.zoom = 1;
      atlasState.tx = 0;
      atlasState.ty = 0;
      applyAtlasTransform();
    });
    atlasEls.viewport.addEventListener('pointerdown', (event) => {
      if (atlasState.zoom <= ATLAS_ZOOM_MIN + 0.001 || event.button !== 0) return;
      if (event.target.closest('.atlas-node')) return;
      atlasDrag = {
        pointerId: event.pointerId, startX: event.clientX, startY: event.clientY,
        tx: atlasState.tx, ty: atlasState.ty
      };
      atlasEls.viewport.setPointerCapture(event.pointerId);
      atlasEls.viewport.classList.add('is-dragging');
      if (atlasEls.stage) atlasEls.stage.classList.add('is-dragging');
    });
    atlasEls.viewport.addEventListener('pointermove', (event) => {
      if (!atlasDrag || event.pointerId !== atlasDrag.pointerId) return;
      atlasState.tx = atlasDrag.tx + event.clientX - atlasDrag.startX;
      atlasState.ty = atlasDrag.ty + event.clientY - atlasDrag.startY;
      applyAtlasTransform();
    });
    const endAtlasDrag = (event) => {
      if (!atlasDrag || (event.pointerId !== undefined && event.pointerId !== atlasDrag.pointerId)) return;
      try {
        if (atlasEls.viewport.hasPointerCapture(atlasDrag.pointerId)) {
          atlasEls.viewport.releasePointerCapture(atlasDrag.pointerId);
        }
      } catch (error) { /* pointer capture is best-effort */ }
      atlasDrag = null;
      atlasEls.viewport.classList.remove('is-dragging');
      if (atlasEls.stage) atlasEls.stage.classList.remove('is-dragging');
    };
    atlasEls.viewport.addEventListener('pointerup', endAtlasDrag);
    atlasEls.viewport.addEventListener('pointercancel', endAtlasDrag);
    window.addEventListener('resize', applyAtlasTransform);
    setAtlasMode('all');
    applyAtlasTransform();
  }

  /* ---------------------------------------------------------
     05 · A small library of sources
     --------------------------------------------------------- */
  const libraryState = { query: '', category: '全部', selectedId: D.library[0] ? D.library[0].id : null };
  const libraryCategories = ['全部'].concat(Array.from(new Set(D.library.map((item) => item.category))));
  const libraryEls = {
    search: $('#librarySearch'), filters: $('#libraryFilters'), list: $('#libraryList'),
    count: $('#libraryCount'), reader: $('#libraryReader'), random: $('#libraryRandom')
  };

  function libraryMatches(item) {
    if (libraryState.category !== '全部' && item.category !== libraryState.category) return false;
    const needle = norm(libraryState.query);
    if (!needle) return true;
    return norm([
      item.short, item.book, item.section, item.category, item.hook, item.quote, item.gloss, item.use
    ].join(' ')).includes(needle);
  }

  function buildLibraryFilters() {
    if (!libraryEls.filters) return;
    libraryEls.filters.innerHTML = libraryCategories.map((category) =>
      '<button type="button" class="filter-btn' + (category === libraryState.category ? ' is-active' : '') +
      '" data-lib-cat="' + esc(category) + '" aria-pressed="' + String(category === libraryState.category) +
      '">' + esc(category) + '</button>'
    ).join('');
  }

  function updateLibraryFilterButtons() {
    if (!libraryEls.filters) return;
    $$('.filter-btn', libraryEls.filters).forEach((btn) => {
      const active = btn.dataset.libCat === libraryState.category;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
  }

  function renderLibraryReader(item, direction = 0) {
    if (!libraryEls.reader) return;
    if (!item) {
      libraryEls.reader.innerHTML = '<div class="library-empty"><strong>这一页暂时空着</strong>' +
        '<p>换个关键词，或放宽类别。</p>' +
        '<button type="button" class="text-btn" data-lib-reset>清空搜索与筛选</button></div>';
      if (direction) turnPage(libraryEls.reader, direction);
      return;
    }
    libraryEls.reader.innerHTML =
      '<div class="library-reader__top"><div>' +
      '<p class="kicker kicker--red">' + esc(item.category) + ' · 选读</p>' +
      '<h3 class="library-reader__title">' + esc(item.short) + '</h3>' +
      '<p class="library-reader__book">' + esc(item.book) + ' · ' + esc(item.section) + '</p>' +
      '</div><span class="library-reader__cat">' + esc(item.category) + '</span></div>' +
      '<p class="library-reader__hook">' + esc(item.hook) + '</p>' +
      '<blockquote class="library-reader__quote">' + lines(item.quote) + '</blockquote>' +
      '<p class="library-reader__section">' + esc(item.section) + '</p>' +
      '<p class="library-reader__gloss">' + esc(item.gloss) + '</p>' +
      '<div class="library-reader__use"><span>它在回答什么：</span>' + esc(item.use) + '</div>' +
      '<div class="library-reader__cites">' + citeChips(item.cites) + '</div>';
    if (direction) turnPage(libraryEls.reader, direction);
  }

  function renderLibraryAll(options = {}) {
    if (!libraryEls.list || !libraryEls.reader) return;
    const listScroll = libraryEls.list.scrollTop;
    const results = D.library.filter(libraryMatches);
    if (!results.some((item) => item.id === libraryState.selectedId)) {
      libraryState.selectedId = results[0] ? results[0].id : null;
    }
    if (libraryEls.search) libraryEls.search.value = libraryState.query;
    if (libraryEls.count) libraryEls.count.textContent = results.length === D.library.length
      ? D.library.length + ' 篇' : results.length + ' / ' + D.library.length + ' 篇';
    updateLibraryFilterButtons();
    libraryEls.list.innerHTML = results.length
      ? results.map((item) =>
        '<button type="button" class="library-item' + (item.id === libraryState.selectedId ? ' is-active' : '') +
        '" data-lib-id="' + esc(item.id) + '">' +
        '<span class="library-item__short">' + esc(item.short) + '</span>' +
        '<span class="library-item__main"><strong>' + esc(item.hook) + '</strong>' +
        '<small>' + esc(item.book) + ' · ' + esc(item.category) + '</small></span>' +
        '<span class="library-item__arrow" aria-hidden="true">↗</span></button>'
      ).join('')
      : '<p class="no-results" style="padding:26px 6px;text-align:center;color:var(--ink-faint);font-size:13px">这几本书里暂时找不到。</p>';
    libraryEls.list.scrollTop = listScroll;
    const selected = D.library.find((item) => item.id === libraryState.selectedId) || null;
    renderLibraryReader(selected, Number(options.turn) || 0);
    if (options.focusId && libraryEls.list) {
      const fresh = $$('.library-item', libraryEls.list).find((btn) => btn.dataset.libId === options.focusId);
      if (fresh) fresh.focus({ preventScroll: true });
    }
    if (options.scroll) placeAfterRender(libraryEls.reader);
  }

  function initLibrary() {
    if (!libraryEls.list || !libraryEls.reader || !libraryEls.search) return;
    buildLibraryFilters();
    libraryEls.search.addEventListener('input', () => {
      libraryState.query = libraryEls.search.value;
      renderLibraryAll();
    });
    if (libraryEls.filters) libraryEls.filters.addEventListener('click', (event) => {
      const btn = event.target.closest('.filter-btn');
      if (!btn) return;
      libraryState.category = btn.dataset.libCat;
      renderLibraryAll();
    });
    libraryEls.list.addEventListener('click', (event) => {
      const btn = event.target.closest('.library-item');
      if (!btn) return;
      const ids = $$('.library-item', libraryEls.list).map((item) => item.dataset.libId);
      const from = ids.indexOf(libraryState.selectedId);
      const to = ids.indexOf(btn.dataset.libId);
      const direction = to === from ? 0 : (to > from ? 1 : -1);
      libraryState.selectedId = btn.dataset.libId;
      renderLibraryAll({ focusId: btn.dataset.libId, turn: direction, scroll: isNarrow(860) });
    });
    libraryEls.reader.addEventListener('click', (event) => {
      if (!event.target.closest('[data-lib-reset]')) return;
      libraryState.query = '';
      libraryState.category = '全部';
      renderLibraryAll();
      libraryEls.search.focus();
    });
    if (libraryEls.random) libraryEls.random.addEventListener('click', () => {
      const results = D.library.filter(libraryMatches);
      if (!results.length) {
        toast('这里暂时没有可翻的篇章，先换个关键词。');
        return;
      }
      const pick = results[Math.floor(Math.random() * results.length)];
      const previous = D.library.findIndex((item) => item.id === libraryState.selectedId);
      const next = D.library.findIndex((item) => item.id === pick.id);
      libraryState.selectedId = pick.id;
      renderLibraryAll({
        focusId: pick.id,
        turn: next < previous ? -1 : 1,
        scroll: isNarrow(860)
      });
    });
    renderLibraryAll();
  }

  /* ---------------------------------------------------------
     05 · Five close readings and the title lab
     --------------------------------------------------------- */
  const longreadReadKey = 'yzca-longread-read-v1';
  const longreadValidIds = new Set(D.longread.map((essay) => essay.id));

  function storedLongreadReadIds() {
    try {
      const parsed = JSON.parse(window.localStorage.getItem(longreadReadKey) || '[]');
      return Array.isArray(parsed) ? parsed.filter((id) => longreadValidIds.has(id)) : [];
    } catch (error) {
      return [];
    }
  }

  const longreadState = { id: D.longread[0] ? D.longread[0].id : null, read: storedLongreadReadIds() };
  const longreadEls = {
    list: $('#longreadList'), reader: $('#longreadReader'),
    progress: $('#longreadProgress'), bar: $('#longreadProgressBar')
  };

  function saveLongreadReadIds() {
    try {
      window.localStorage.setItem(longreadReadKey, JSON.stringify(longreadState.read));
    } catch (error) {
      // Private mode or a file:// sandbox may refuse storage; the reading still works for this session.
    }
  }

  const longreadIsRead = (id) => longreadState.read.indexOf(id) !== -1;

  function updateLongreadProgress() {
    const total = D.longread.length;
    const count = D.longread.filter((essay) => longreadIsRead(essay.id)).length;
    if (longreadEls.progress) longreadEls.progress.textContent = '已读 ' + count + ' / ' + total;
    if (longreadEls.bar) longreadEls.bar.style.width = (total ? (count / total) * 100 : 0) + '%';
  }

  function renderLongreadList() {
    if (!longreadEls.list) return;
    longreadEls.list.innerHTML = D.longread.map((essay, index) => {
      const active = essay.id === longreadState.id;
      const read = longreadIsRead(essay.id);
      const category = String(essay.kicker || '').split('·').pop().trim();
      return '<button type="button" class="longread-item' + (active ? ' is-active' : '') +
        (read ? ' is-read' : '') + '" data-long-id="' + esc(essay.id) + '" aria-pressed="' + String(active) +
        '" aria-label="第 ' + (index + 1) + ' 篇：' + esc(essay.title) + '，' + (read ? '已读' : '未读') + '">' +
        '<span class="longread-item__no">' + String(index + 1).padStart(2, '0') + '</span>' +
        '<span class="longread-item__main"><small>' + esc(category) + '</small><strong>' +
        esc(essay.title) + '</strong></span>' +
        '<span class="longread-item__mark" aria-hidden="true">' + (read ? '✓' : '↗') + '</span></button>';
    }).join('');
    updateLongreadProgress();
  }

  function longreadArticleMarkup(essay) {
    const index = D.longread.findIndex((item) => item.id === essay.id);
    const total = D.longread.length;
    const read = longreadIsRead(essay.id);
    const blocks = essay.blocks.map((block, blockIndex) =>
      '<section class="longread-block" style="--i:' + blockIndex + '">' +
      '<span class="longread-block__no">' + String(blockIndex + 1).padStart(2, '0') + '</span>' +
      '<h4>' + esc(block.h) + '</h4><p>' + esc(block.p) + '</p></section>'
    ).join('');
    const notes = essay.notes.map((note, noteIndex) =>
      '<details class="longread-note"><summary>' +
      '<span class="longread-note__num">' + String(noteIndex + 1).padStart(2, '0') + '</span>' +
      '<span class="longread-note__title">' + esc(note.title) + '</span>' +
      '<span class="longread-note__plus" aria-hidden="true">＋</span></summary>' +
      '<div class="longread-note__body"><p>' + esc(note.text) + '</p>' +
      '<div class="longread-note__cites">' + citeChips(note.cites) + '</div></div></details>'
    ).join('');
    return '<div class="longread-reader__top"><div>' +
      '<p class="kicker kicker--red">' + esc(essay.kicker) + ' · ' +
      String(index + 1).padStart(2, '0') + ' / ' + String(total).padStart(2, '0') + '</p>' +
      '<h3 class="longread-reader__title" tabindex="-1">' + esc(essay.title) + '</h3></div>' +
      '<span class="longread-stamp' + (read ? ' is-read' : '') + '">' + (read ? '已读' : '未读') + '</span></div>' +
      '<p class="longread-reader__lead">' + esc(essay.lead) + '</p>' +
      '<div class="longread-reader__body">' + blocks + '</div>' +
      '<div class="longread-reader__conclusion"><span aria-hidden="true">收束</span><p>' +
      esc(essay.conclusion) + '</p></div>' +
      '<div class="longread-notes"><div class="longread-notes__head"><span>案头按语</span>' +
      '<small>点开每一条，读出处与解释</small></div>' + notes + '</div>' +
      '<div class="longread-reader__cites">' + citeChips(essay.cites) + '</div>' +
      '<div class="longread-reader__foot">' +
      '<button type="button" class="text-btn longread-read-toggle' + (read ? ' is-read' : '') +
      '" data-long-toggle aria-pressed="' + String(read) + '">' +
      (read ? '已读 · 点此取消' : '读完了，记一笔') + '</button>' +
      '<div class="longread-reader__nav">' +
      '<button type="button" class="text-btn" data-long-step="-1"' + (index === 0 ? ' disabled' : '') +
      '>← 上一篇</button>' +
      '<span class="longread-step">' + (index + 1) + ' / ' + total + '</span>' +
      '<button type="button" class="btn btn--red" data-long-step="1"' + (index === total - 1 ? ' disabled' : '') +
      '>下一篇 <span aria-hidden="true">→</span></button>' +
      '</div></div>';
  }

  function renderLongreadArticle() {
    if (!longreadEls.reader) return;
    const essay = D.longread.find((item) => item.id === longreadState.id) || D.longread[0];
    if (!essay) {
      longreadEls.reader.innerHTML = '<p class="longread-empty">还在整理案头的史料。</p>';
      return;
    }
    longreadState.id = essay.id;
    longreadEls.reader.innerHTML = longreadArticleMarkup(essay);
  }

  function scrollToLongreadReader() {
    if (!longreadEls.reader) return;
    placeAfterRender(longreadEls.reader);
  }

  function setLongread(id, options = {}) {
    const nextIndex = D.longread.findIndex((essay) => essay.id === id);
    if (nextIndex < 0) return;
    const previousIndex = D.longread.findIndex((essay) => essay.id === longreadState.id);
    longreadState.id = id;
    renderLongreadList();
    renderLongreadArticle();
    if (options.turn) turnPage(longreadEls.reader, options.turn);
    if (options.focusId) {
      const focusTarget = $$('.longread-item', longreadEls.list).find((btn) => btn.dataset.longId === options.focusId);
      if (focusTarget) focusTarget.focus({ preventScroll: true });
    }
    if (options.scrollToReader) scrollToLongreadReader();
    if (options.focusHeading) {
      const heading = $('.longread-reader__title', longreadEls.reader);
      if (heading) heading.focus({ preventScroll: true });
    }
    return previousIndex === nextIndex ? 0 : (nextIndex > previousIndex ? 1 : -1);
  }

  function toggleLongreadRead() {
    const id = longreadState.id;
    if (!id) return;
    const essay = D.longread.find((item) => item.id === id);
    const wasRead = longreadIsRead(id);
    longreadState.read = wasRead
      ? longreadState.read.filter((item) => item !== id)
      : longreadState.read.concat(id);
    saveLongreadReadIds();
    renderLongreadList();
    const stamp = $('.longread-stamp', longreadEls.reader);
    if (stamp) {
      stamp.textContent = wasRead ? '未读' : '已读';
      stamp.classList.toggle('is-read', !wasRead);
      stamp.classList.remove('is-fresh');
      if (!wasRead) {
        void stamp.offsetWidth;
        stamp.classList.add('is-fresh');
        window.setTimeout(() => stamp.classList.remove('is-fresh'), 900);
      }
    }
    const toggle = $('[data-long-toggle]', longreadEls.reader);
    if (toggle) {
      toggle.classList.toggle('is-read', !wasRead);
      toggle.setAttribute('aria-pressed', String(!wasRead));
      toggle.textContent = !wasRead ? '已读 · 点此取消' : '读完了，记一笔';
    }
    toast(wasRead ? '已取消这篇的已读标记。' : '已在灯下记下一笔' + (essay ? '：' + essay.title : '') + '。');
  }

  function initLongread() {
    if (!longreadEls.list || !longreadEls.reader) return;
    longreadEls.list.addEventListener('click', (event) => {
      const btn = event.target.closest('.longread-item');
      if (!btn) return;
      const from = D.longread.findIndex((essay) => essay.id === longreadState.id);
      const to = D.longread.findIndex((essay) => essay.id === btn.dataset.longId);
      if (to < 0) return;
      setLongread(btn.dataset.longId, {
        turn: to === from ? 0 : (to > from ? 1 : -1),
        focusId: btn.dataset.longId,
        scrollToReader: window.matchMedia && window.matchMedia('(max-width: 1000px)').matches
      });
    });
    longreadEls.reader.addEventListener('click', (event) => {
      const toggle = event.target.closest('[data-long-toggle]');
      if (toggle) {
        toggleLongreadRead();
        return;
      }
      const step = event.target.closest('[data-long-step]');
      if (!step || step.disabled) return;
      const stepBy = Number(step.dataset.longStep);
      const current = D.longread.findIndex((essay) => essay.id === longreadState.id);
      const next = current + stepBy;
      if (next < 0 || next >= D.longread.length) return;
      setLongread(D.longread[next].id, {
        turn: stepBy > 0 ? 1 : -1,
        scrollToReader: true,
        focusHeading: true
      });
    });
    renderLongreadList();
    renderLongreadArticle();
  }

  const titlelabState = { id: D.titleLab[0] ? D.titleLab[0].id : null };
  const titlelabEls = { rail: $('#titlelabRail'), panel: $('#titlelabPanel') };

  function renderTitlelabRail() {
    if (!titlelabEls.rail) return;
    titlelabEls.rail.innerHTML = D.titleLab.map((item) =>
      '<button type="button" class="titlelab-chip' + (item.id === titlelabState.id ? ' is-active' : '') +
      '" data-titlelab-id="' + esc(item.id) + '" aria-pressed="' + String(item.id === titlelabState.id) + '">' +
      '<small>' + esc(item.tag) + '</small><strong>' + esc(item.name) + '</strong></button>'
    ).join('');
  }

  function titlelabCardMarkup(item) {
    const index = D.titleLab.findIndex((entry) => entry.id === item.id);
    const ghost = Array.from(String(item.name).replace(/\s/g, '')).slice(-1)[0] || '衔';
    return '<article class="titlelab-card">' +
      '<span class="titlelab-card__ghost" aria-hidden="true">' + esc(ghost) + '</span>' +
      '<div class="titlelab-card__top"><span class="titlelab-card__tag">' + esc(item.tag) + '</span>' +
      '<span class="titlelab-card__count">' + String(index + 1).padStart(2, '0') + ' / ' +
      String(D.titleLab.length).padStart(2, '0') + '</span></div>' +
      '<h4>' + esc(item.name) + '</h4>' +
      '<p class="titlelab-card__tier">' + esc(item.tier) + '</p>' +
      '<p class="titlelab-card__summary">' + esc(item.summary) + '</p>' +
      '<p class="titlelab-card__detail">' + esc(item.detail) + '</p>' +
      '<div class="titlelab-card__cites">' + citeChips(item.cites) + '</div></article>';
  }

  function renderTitlelabPanel() {
    if (!titlelabEls.panel) return;
    const item = D.titleLab.find((entry) => entry.id === titlelabState.id) || D.titleLab[0];
    if (!item) {
      titlelabEls.panel.innerHTML = '';
      return;
    }
    titlelabState.id = item.id;
    titlelabEls.panel.innerHTML = titlelabCardMarkup(item);
  }

  function setTitlelab(id, options = {}) {
    const from = D.titleLab.findIndex((entry) => entry.id === titlelabState.id);
    const to = D.titleLab.findIndex((entry) => entry.id === id);
    if (to < 0) return;
    titlelabState.id = id;
    renderTitlelabRail();
    renderTitlelabPanel();
    const direction = to === from ? 0 : (to > from ? 1 : -1);
    if (direction) turnPage(titlelabEls.panel, direction);
    if (options.focusId) {
      const focusTarget = $$('.titlelab-chip', titlelabEls.rail).find((btn) => btn.dataset.titlelabId === options.focusId);
      if (focusTarget) focusTarget.focus({ preventScroll: true });
    }
  }

  function initTitlelab() {
    if (!titlelabEls.rail || !titlelabEls.panel) return;
    titlelabEls.rail.addEventListener('click', (event) => {
      const btn = event.target.closest('.titlelab-chip');
      if (!btn) return;
      setTitlelab(btn.dataset.titlelabId, { focusId: btn.dataset.titlelabId });
    });
    renderTitlelabRail();
    renderTitlelabPanel();
  }

  /* ---------------------------------------------------------
     Endnotes: method, sources, citation index
     --------------------------------------------------------- */
  function initEvidence() {
    const methodGrid = $('#methodGrid');
    if (methodGrid) {
      methodGrid.innerHTML = D.method.map((item) =>
        '<article class="method-card reveal"><span class="method-card__k">' + esc(item.k) + '</span>' +
        '<h3>' + esc(item.title) + '</h3><p>' + esc(item.text) + '</p></article>'
      ).join('');
      // Reveal observer was created earlier; observe any fresh cards too.
      if ('IntersectionObserver' in window) {
        const after = new IntersectionObserver((entries, observer) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              entry.target.classList.add('is-in');
              observer.unobserve(entry.target);
            }
          });
        }, { threshold: 0.06, rootMargin: '0px 0px -5% 0px' });
        $$('.reveal:not(.is-in)', methodGrid).forEach((node) => after.observe(node));
      } else {
        $$('.reveal', methodGrid).forEach((node) => node.classList.add('is-in'));
      }
    }

    const sourceGrid = $('#sourceGrid');
    if (sourceGrid) {
      sourceGrid.innerHTML = D.sources.map((source) =>
        '<a class="source-card" href="' + esc(source.link) + '" target="_blank" rel="noopener noreferrer">' +
        '<div class="source-card__head"><h3>' + esc(source.book) + '</h3>' +
        '<span class="source-card__cat">' + esc(source.category) + '</span></div>' +
        '<p class="source-card__meta">' + esc(source.author) + ' · ' + esc(source.year) + '</p>' +
        '<p>' + esc(source.short) + '</p>' +
        '<div class="source-card__foot"><span>' + esc(source.volumes) + '</span>' +
        '<span>维基文库核对 ↗</span></div></a>'
      ).join('');
    }

    const citationCount = $('#citationCount');
    const citationIndex = $('#citationIndex');
    const showAll = $('#showAllCites');
    const entries = Object.entries(D.citations);
    if (citationCount) citationCount.textContent = entries.length + ' 条';
    if (citationIndex) {
      citationIndex.innerHTML =
        '<p class="cite-index__intro">下面每一条都能点开，读到原文、卷次和按语。引文按本站叙述顺序排列，不是古籍目录。</p>' +
        '<div class="cite-index__grid">' + entries.map(([id, citation]) => {
          const source = sourceMap.get(citation.source);
          return '<button type="button" class="cite-index-item" data-cite="' + esc(id) + '">' +
            '<span class="cite-index-item__book">' + esc(source ? source.book : '') + '</span>' +
            '<span class="cite-index-item__loc">' + esc(citation.loc) + '</span>' +
            '<span class="cite-index-item__quote">' + esc(String(citation.quote || '').replace(/\n/g, ' ')) + '</span>' +
            '<span class="cite-index-item__arrow" aria-hidden="true">↗</span></button>';
        }).join('') + '</div>';
    }
    if (showAll && citationIndex) {
      showAll.addEventListener('click', () => {
        const open = showAll.getAttribute('aria-expanded') === 'true';
        showAll.setAttribute('aria-expanded', String(!open));
        citationIndex.hidden = open;
        const label = showAll.querySelector('strong');
        if (label) label.textContent = open ? '展开全部原文与卷次' : '收起原文与卷次';
      });
    }
  }

  /* Other self-contained widgets (for example the courier game) reuse the
     same map, citation and placement code, so they cannot drift from it. */
  window.YZCA_UI = {
    esc,
    prefersReduced,
    citeChips,
    turnPage,
    placeElement,
    documentTop,
    mapBackdropMarkup,
    project,
    pathThrough,
    selectAtlasPlace,
    setAtlasMode
  };

  initRoute();
  initAtlas();
  initCareer();
  initLexicon();
  initDress();
  initPalette();
  initLongread();
  initTitlelab();
  initLibrary();
  initEvidence();
})();
