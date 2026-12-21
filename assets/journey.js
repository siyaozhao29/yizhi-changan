/* 一纸通关 · 驿路推演
   三条史料 → 三个决定 → 一张地图。
   起点、里程、地点来自 D.route；符券、日行里数、驿站制度来自 D.citations。 */
(function () {
  'use strict';

  const D = window.YZCA;
  const GEO = window.YZCA_GEO;
  if (!D || !GEO) return;

  const $ = (s, root) => (root || document).querySelector(s);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const dests = D.route.destinations;
  const places = D.route.places;
  const STEPS = ['验资格', '选去处', '定换马'];
  const credentials = [
    { id: 'tonglong', name: '铜龙传符', sub: '给驿者，给铜龙传符', ok: true },
    { id: 'zhijuan', name: '纸券', sub: '无传符处，为纸券', ok: true },
    { id: 'none', name: '空手', sub: '没有符券', ok: false },
  ];

  const state = {
    step: 0, // 0 资格 · 1 去处 · 2 换马 · 3 结果
    credential: null,
    qualified: null,
    destId: null,
    leg: 0,
    horse: 3,
    changes: 0,
    rests: 0,
    flash: '',
  };

  const els = {
    board: $('#missionBoard'),
    steps: $('#missionSteps'),
    live: $('#missionLive'),
    map: $('#missionMap'),
    caption: $('#mapCaption'),
    desc: $('#mapDesc'),
    stops: $('#routeStops'),
    dialog: $('#citeDialog'),
    citeBook: $('#citeBook'),
    citeLoc: $('#citeLoc'),
    citeQuote: $('#citeQuote'),
    citeNote: $('#citeNote'),
    citeLink: $('#citeLink'),
  };
  if (!els.board || !els.map) return;

  /* ---------- geometry ---------- */
  const proj = GEO.projection;
  function project(coord) {
    const x = proj.offx + (coord[0] - proj.lonMin) * proj.cos * proj.s;
    const y = proj.offy + (proj.latMax - coord[1]) * proj.s;
    return [Math.round(x * 10) / 10, Math.round(y * 10) / 10];
  }
  const lineFor = (coords) => coords.map((p, i) => `${i ? 'L' : 'M'}${p[0]} ${p[1]}`).join(' ');
  const pathFor = (ids) => lineFor(ids.map((id) => project(places[id].coord)));

  function graticule() {
    let out = '<g class="j-map__grid" aria-hidden="true">';
    for (let lon = 105; lon <= 121; lon += 3) {
      const x = Math.round(proj.offx + (lon - proj.lonMin) * proj.cos * proj.s * 10) / 10;
      out += `<line x1="${x}" y1="25" x2="${x}" y2="535"></line>`;
    }
    for (let lat = 28; lat <= 36; lat += 2) {
      const y = Math.round((proj.offy + (proj.latMax - lat) * proj.s) * 10) / 10;
      out += `<line x1="20" y1="${y}" x2="780" y2="${y}"></line>`;
    }
    out += '<text x="762" y="551" text-anchor="end">现代地理参照 · 非唐代疆域</text></g>';
    return out;
  }

  function baseMap() {
    return `<rect class="j-map__sea" width="800" height="560"></rect>
      ${graticule()}
      <path class="j-map__land" d="${GEO.land}" fill-rule="evenodd"></path>
      <path class="j-map__china" d="${GEO.china}" fill-rule="evenodd"></path>
      <g class="j-map__rivers" aria-hidden="true"><path d="${GEO.rivers}"></path></g>`;
  }

  function destById(id) {
    return dests.find((d) => d.id === id) || null;
  }

  function drawMap() {
    const dest = destById(state.destId);
    let layers = '';

    if (!dest) {
      // 尚未选去处：两条候选线都淡淡地在图上，只标终点与里程。
      layers += dests.map((d) => {
        const ids = d.route;
        const end = places[ids[ids.length - 1]];
        const p = project(end.coord);
        return `<path class="j-map__route j-map__route--preview" d="${pathFor(ids)}"></path>
          <g class="j-map__terminal j-map__terminal--preview" aria-hidden="true">
            <circle class="j-map__node" cx="${p[0]}" cy="${p[1]}" r="4"></circle>
            <text class="j-map__label" x="${p[0] + 12}" y="${p[1] + 6}">${esc(end.name)} · ${d.miles} 里</text>
          </g>`;
      }).join('');
      els.caption.textContent = '去处未定 · 路线候命';
      els.desc.textContent = '推演地图：尚未选去处。两条候选线分别通往江州与苏州。';
    } else {
      const ids = dest.route;
      const legCount = ids.length - 1;
      const current = Math.min(state.leg, legCount);
      const points = ids.map((id) => project(places[id].coord));
      const reached = points.slice(0, current + 1);
      layers += `<path class="j-map__route-base" d="${lineFor(points)}"></path>`;
      if (reached.length > 1) layers += `<path class="j-map__route-progress" d="${lineFor(reached)}"></path>`;
      layers += ids.map((id, i) => {
        const place = places[id];
        const p = points[i];
        const cls = i < current ? 'is-passed' : i === current ? 'is-current' : 'is-future';
        const dx = place.dx || 0;
        const dy = place.dy || -14;
        const anchor = place.anchor || 'middle';
        const pulse = cls === 'is-current' ? `<circle class="j-map__pulse" cx="${p[0]}" cy="${p[1]}" r="10"></circle>` : '';
        return `<g class="j-map__stop ${cls}" data-place="${esc(id)}">
          ${pulse}<circle class="j-map__node" cx="${p[0]}" cy="${p[1]}" r="${cls === 'is-current' ? 6.5 : 4.5}"></circle>
          <text class="j-map__label" x="${Math.round(p[0] + dx)}" y="${Math.round(p[1] + dy)}" text-anchor="${anchor}">${esc(place.name)}</text>
          <title>${esc(place.name)} · ${esc(place.modern || '')}</title>
        </g>`;
      }).join('');

      const reachedLabel = state.step === 3 ? '已抵' : current === 0 ? '整装待发' : `已行 ${current} / ${legCount} 程`;
      els.caption.textContent = `${dest.name}线 · ${reachedLabel}`;
      els.desc.textContent = `推演地图：${dest.name}线，自${places[ids[0]].name}经${ids.slice(1, -1).map((id) => places[id].name).join('、')}至${places[ids[ids.length - 1]].name}，共${dest.miles}里。${
        state.step === 3 ? '已抵达终点。' : current === 0 ? '尚未出发。' : `已行${current}程，当前位置${places[ids[current]].name}。`
      }`;
    }

    els.map.innerHTML = `${baseMap()}<g class="j-map__routes">${layers}</g>`;

    if (!dest) {
      els.stops.innerHTML = '<p class="j-stops__empty">选好去处后，八站之路会在这里展开。</p>';
    } else {
      const ids = dest.route;
      els.stops.innerHTML = `<ol class="j-stops__list">${ids.map((id, i) => {
        const cls = i < state.leg ? 'is-passed' : i === state.leg ? 'is-current' : '';
        return `<li class="${cls}"${i === state.leg ? ' aria-current="step"' : ''}><span class="j-stops__no">${String(i).padStart(2, '0')}</span><span>${esc(places[id].name)}</span></li>`;
      }).join('')}</ol>`;
    }
  }

  /* ---------- steps indicator ---------- */
  function drawSteps() {
    const current = state.step > 2 ? -1 : state.step;
    els.steps.innerHTML = STEPS.map((label, i) => {
      const cls = `${i < current || state.step === 3 ? ' is-done' : ''}${i === current ? ' is-current' : ''}`;
      return `<li class="j-step${cls}"${i === current ? ' aria-current="step"' : ''}><span class="j-step__num">0${i + 1}</span><span class="j-step__label">${label}</span></li>`;
    }).join('');
  }

  function announce(text) {
    els.live.textContent = '';
    window.setTimeout(() => { els.live.textContent = text; }, 30);
  }

  function focusBoard() {
    const h = els.board.querySelector('[data-board-focus]');
    if (h) h.focus({ preventScroll: true });
  }

  /* ---------- board pieces ---------- */
  function credentialById(id) {
    return credentials.find((c) => c.id === id) || null;
  }
  function getDest() { return destById(state.destId); }
  function placeName(id) { return places[id].name; }
  function baseDays(dest) { return Math.ceil(dest.miles / 70); }

  function pips(value) {
    let out = '';
    for (let i = 1; i <= 3; i += 1) out += `<i class="${i <= value ? 'is-on' : 'is-off'}"></i>`;
    return `<span class="j-pips" role="img" aria-label="马力 ${value} 格">${out}</span>`;
  }

  function renderQualify() {
    const selected = credentialById(state.credential);
    const cards = credentials.map((c) => {
      const on = c.id === state.credential;
      return `<button class="j-choice j-cred${on ? ' is-selected' : ''}" type="button" data-action="credential" data-credential="${c.id}" aria-pressed="${on}">
        <span class="j-choice__main"><strong>${c.name}</strong><small>${c.sub}</small></span>
        <span class="j-choice__tag ${c.ok ? 'is-ok' : 'is-bad'}">${c.ok ? '有凭据' : '无凭据'}</span>
      </button>`;
    }).join('');

    let after = '<p class="j-board__hint">先选一样东西，推演才会继续。</p>';
    if (selected) {
      after = `<div class="j-feedback ${selected.ok ? 'is-good' : 'is-bad'}" role="status">
          <span class="j-feedback__mark">${selected.ok ? '可' : '不可'}</span>
          <p>${selected.ok ? '有符券，驿馆才会发驿马。' : '无符券，七程都不能换驿马。仍可继续推演，看看这一程会怎样。'}</p>
        </div>
        <div class="j-board__actions">
          <button class="j-btn j-btn--gold" type="button" data-action="to-destination">去选去处 →</button>
          <button class="j-textbtn" type="button" data-action="reset-credential">重选凭据</button>
        </div>`;
    }

    els.board.innerHTML = `<p class="j-board__kicker">第一决 · 资格</p>
      <h3 class="j-board__title" data-board-focus tabindex="-1">先拿出凭据</h3>
      <p class="j-board__lead">发驿马要凭“铜龙传符”；没有传符的地方，用“纸券”。你手里有什么？</p>
      <div class="j-choice-list">${cards}</div>
      ${after}
      <div class="j-board__cite"><button class="j-cite" type="button" data-cite="tlv10-yizhang">据 ·《唐律疏议》卷十</button></div>`;

    if (selected) announce(selected.ok ? '已选有凭据，可以继续选去处。' : '已选无符券，不能换驿马，可以继续推演。');
  }

  function routeMidline(dest) {
    const names = dest.route.map((id) => places[id].name);
    return names.slice(1, -1).join(' → ');
  }

  function renderDest() {
    const cards = dests.map((d) => `<button class="j-choice j-dest" type="button" data-action="destination" data-destination="${d.id}">
      <span class="j-dest__top"><strong>${d.name}</strong><span class="j-dest__miles"><b>${d.miles}</b> 里</span></span>
      <span class="j-dest__route">长安 → ${routeMidline(d)} → ${d.name}</span>
      <span class="j-dest__meta">八站七程　<span>读《元和郡县图志》${d.id === 'jiangzhou' ? '卷二十八' : '卷二十五'}</span></span>
    </button>`).join('');

    const cred = credentialById(state.credential);
    els.board.innerHTML = `<div class="j-board__backrow"><button class="j-textbtn" type="button" data-action="back-credential">← 重选凭据</button><span>${cred && cred.ok ? '有符券' : '无符券'}</span></div>
      <p class="j-board__kicker">第二决 · 去处</p>
      <h3 class="j-board__title" data-board-focus tabindex="-1">这一纸，送往哪里？</h3>
      <p class="j-board__lead">两条去处，各八站七程。里程是《元和郡县图志》的“八到”数；连接线只是帮助理解的推演路线。</p>
      <div class="j-choice-list">${cards}</div>
      <p class="j-board__hint">选了去处，就进入逐程换马的推演。</p>`;
    announce('请选择去处：江州或苏州。');
  }

  function renderHorse() {
    const dest = getDest();
    const ids = dest.route;
    const legs = ids.length - 1;
    const from = places[ids[state.leg]];
    const to = places[ids[state.leg + 1]];
    const base = baseDays(dest);
    const canChange = state.qualified === true;
    const flash = state.flash ? `<div class="j-feedback is-neutral" role="status"><p>${esc(state.flash)}</p></div>` : '';

    els.board.innerHTML = `<div class="j-board__backrow"><button class="j-textbtn" type="button" data-action="back-destination">← 换一处去</button><span>第 ${state.leg + 1} / ${legs} 程</span></div>
      <p class="j-board__kicker">第三决 · 换马</p>
      <h3 class="j-board__title" data-board-focus tabindex="-1">${esc(from.name)} → ${esc(to.name)}</h3>
      ${flash}
      <div class="j-horserow">
        <div><span class="j-smalllabel">当前马力 <em>游艺设定</em></span>${pips(state.horse)}</div>
        <div class="j-horserow__stats"><span>已换 <b>${state.changes}</b> 次</span><span>已歇 <b>${state.rests}</b> 日</span><span>基准 <b>${base}</b> 日</span></div>
      </div>
      <p class="j-board__lead">出发前，换不换马？${canChange ? '' : '<strong class="is-warn">你没有符券，换马按钮不可用。</strong>'}</p>
      <div class="j-choice-list">
        <button class="j-choice j-act" type="button" data-action="change" ${canChange ? '' : 'disabled'}>
          <span class="j-choice__main"><strong>换一匹驿马</strong><small>${canChange ? '符券在你手里，驿馆发马。马力回到 3 格。' : '无符券，驿馆不发马。'}</small></span>
          <span class="j-choice__arrow" aria-hidden="true">→</span>
        </button>
        <button class="j-choice j-act" type="button" data-action="keep">
          <span class="j-choice__main"><strong>不换，继续骑这匹</strong><small>到下一站后，马力 −1。余力见底时，只得歇马，再以 2 格上路。</small></span>
          <span class="j-choice__arrow" aria-hidden="true">→</span>
        </button>
      </div>
      <p class="j-board__hint">基准日程 = ⌈${dest.miles} ÷ 70⌉ = ${base} 日（《唐六典》度支核算基准，不是法定限速）；歇马日另加。</p>
      <div class="j-board__cite"><button class="j-cite" type="button" data-cite="ld03-lucheng">据 · 马日七十里</button>${canChange ? '' : '<button class="j-cite" type="button" data-cite="tlv10-yizhang">据 · 无符券不可发马</button>'}</div>`;
    announce(`第 ${state.leg + 1} 程，${from.name}到${to.name}。${canChange ? '可以换马。' : '无符券，不能换马。'}`);
  }

  function verdict() {
    if (!state.qualified) return '无符券：七程都不能换驿马；马力见底，只能歇马。';
    if (state.rests === 0) return `有符券，${state.changes} 次换马，全程没有因马力耗尽而歇马。`;
    if (state.changes === 0) return '有符券，却一次也未换马；马力两次见底，歇了马才走完全程。';
    return `有符券，${state.changes} 次换马；马力见底时，歇了 ${state.rests} 日。`;
  }

  function renderResult() {
    const dest = getDest();
    const cred = credentialById(state.credential);
    const base = baseDays(dest);
    const days = base + state.rests;
    const stat = (k, v, cls) => `<div class="${cls || ''}"><dt>${k}</dt><dd>${v}</dd></div>`;
    const citeNow = `<button class="j-cite" type="button" data-cite="${dest.cite}">据 · ${esc(dest.name)}“八到”</button><button class="j-cite" type="button" data-cite="ld03-lucheng">据 · 马日七十里</button>`;

    els.board.innerHTML = `<p class="j-board__kicker">推演完成</p>
      <h3 class="j-board__title" data-board-focus tabindex="-1">一纸，抵${esc(dest.name)}。</h3>
      <div class="j-verdict"><span>${cred && cred.ok ? '凭符而发' : '无券而行'}</span><p>${verdict()}</p></div>
      <dl class="j-resultgrid">
        ${stat('资格', cred ? cred.name + (cred.ok ? ' · 可换马' : ' · 不可换马') : '—')}
        ${stat('去处', esc(dest.name))}
        ${stat('里程', `${dest.miles} 里`)}
        ${stat('基准日程', `${base} 日`)}
        ${stat('换马', `${state.changes} 次`)}
        ${stat('歇马', `${state.rests} 日`)}
        ${stat('推演日程', `${days} 日`, 'j-resultgrid__total')}
        ${stat('余下马力', pips(state.horse), 'j-resultgrid__pips')}
      </dl>
      <p class="j-board__explain">${dest.miles} ÷ 70 = ${(dest.miles / 70).toFixed(1)}，向上取整得基准 <b>${base}</b> 日；再加歇马 <b>${state.rests}</b> 日，推演共 <b>${days}</b> 日。换马次数不改变这道算术，只影响你是否需要歇马。</p>
      <div class="j-board__actions">
        <button class="j-btn j-btn--gold" type="button" data-action="restart">再推一次</button>
        <a class="j-btn" href="#sources">读这一程的依据</a>
      </div>
      <div class="j-board__cite">${citeNow}</div>`;
    announce(`推演完成：${dest.name}，${dest.miles}里，换马${state.changes}次，歇马${state.rests}日，推演共${days}日。`);
  }

  function renderBoard(options) {
    if (state.step === 0) renderQualify();
    else if (state.step === 1) renderDest();
    else if (state.step === 2) renderHorse();
    else renderResult();

    drawSteps();
    drawMap();
    if (options && options.focus) focusBoard();
  }

  /* ---------- state transitions ---------- */
  function resetAll() {
    state.step = 0;
    state.credential = null;
    state.qualified = null;
    state.destId = null;
    state.leg = 0;
    state.horse = 3;
    state.changes = 0;
    state.rests = 0;
    state.flash = '';
  }

  function chooseCredential(id) {
    const c = credentialById(id);
    if (!c) return;
    state.credential = c.id;
    state.qualified = c.ok;
    renderBoard({ focus: true });
  }

  function chooseDestination(id) {
    const d = destById(id);
    if (!d) return;
    state.destId = id;
    state.step = 2;
    state.leg = 0;
    state.horse = 3;
    state.changes = 0;
    state.rests = 0;
    state.flash = '';
    renderBoard({ focus: true });
  }

  function takeDecision(kind) {
    const dest = getDest();
    if (!dest) return;
    const ids = dest.route;
    const legs = ids.length - 1;
    if (state.step !== 2 || state.leg >= legs) return;
    if (kind === 'change' && !state.qualified) return;

    const here = places[ids[state.leg]].name;
    const next = places[ids[state.leg + 1]].name;
    let message = '';

    if (kind === 'change') {
      state.changes += 1;
      state.horse = 3;
      message = `${here}：换了一匹驿马，马力回到 3 格，往${next}。`;
    } else {
      state.horse -= 1;
      message = `${here} → ${next}：没有换马，马力 −1。`;
    }
    state.leg += 1;

    if (kind === 'keep' && state.horse === 0) {
      if (state.leg < legs) {
        state.horse = 2;
        state.rests += 1;
        message += ` 马力见底，在${next}歇了一日，再以 2 格上路。`;
      } else {
        message += ' 余力见底，好在江州已在眼前。';
      }
    }

    if (state.leg >= legs) {
      state.step = 3;
      state.flash = '';
    } else {
      state.flash = message;
    }
    renderBoard({ focus: true });
  }

  function onBoardClick(e) {
    const btn = e.target.closest('button[data-action]');
    if (!btn || btn.disabled) return;
    const action = btn.dataset.action;

    if (action === 'credential') chooseCredential(btn.dataset.credential);
    else if (action === 'to-destination') { state.step = 1; renderBoard({ focus: true }); }
    else if (action === 'reset-credential') { state.credential = null; state.qualified = null; renderBoard({ focus: true }); }
    else if (action === 'back-credential') { state.credential = null; state.qualified = null; state.step = 0; renderBoard({ focus: true }); }
    else if (action === 'destination') chooseDestination(btn.dataset.destination);
    else if (action === 'back-destination') { state.step = 1; state.destId = null; state.leg = 0; state.horse = 3; state.changes = 0; state.rests = 0; state.flash = ''; renderBoard({ focus: true }); }
    else if (action === 'change') takeDecision('change');
    else if (action === 'keep') takeDecision('keep');
    else if (action === 'restart') { resetAll(); renderBoard({ focus: true }); }
  }

  /* ---------- citations dialog ---------- */
  function openCite(id) {
    const c = D.citations && D.citations[id];
    if (!c) return;
    const s = (D.sources || []).find((x) => x.id === c.source) || {};
    els.citeBook.textContent = s.book || '史料原文';
    els.citeLoc.textContent = c.loc || '';
    els.citeQuote.textContent = c.quote || '';
    els.citeNote.textContent = c.note || '';
    els.citeNote.hidden = !c.note;
    els.citeLink.href = s.link || '#';
    if (typeof els.dialog.showModal === 'function') els.dialog.showModal();
  }

  document.addEventListener('click', (e) => {
    const citeBtn = e.target.closest('[data-cite]');
    if (citeBtn) openCite(citeBtn.dataset.cite);

    const closeBtn = e.target.closest('[data-close-dialog]');
    if (closeBtn && els.dialog) els.dialog.close();

    if (e.target === els.dialog) els.dialog.close();
  });

  /* ---------- header state ---------- */
  const header = $('.j-header');
  function syncHeader() {
    if (header) header.classList.toggle('is-scrolled', window.scrollY > 24);
  }
  window.addEventListener('scroll', syncHeader, { passive: true });
  syncHeader();

  /* ---------- boot ---------- */
  els.board.addEventListener('click', onBoardClick);
  drawMap();
  drawSteps();
  renderBoard();
})();
