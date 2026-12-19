/* 一纸通关 — 一局原创的唐驿决策游戏
   关卡是玩法；里程、驿制与罚则的出处都在 assets/data.js 的 citations 里。 */
(function () {
  'use strict';

  const D = window.YZCA;
  const UI = window.YZCA_UI;
  if (!D || !D.courier || !UI) return;

  const C = D.courier;
  const $ = (selector, context = document) => context.querySelector(selector);
  const esc = UI.esc;

  const els = {
    game: $('#courierGame'),
    map: $('#courierMap'),
    day: $('#courierDay'),
    horse: $('#courierHorse'),
    merit: $('#courierMerit'),
    best: $('#courierBest'),
    daybar: $('#courierDaybar'),
    atlasLink: $('#courierAtlasLink'),
    sheet: $('#courierSheet'),
    kicker: $('#courierSceneKicker'),
    no: $('#courierSheetNo'),
    title: $('#courierSheetTitle'),
    text: $('#courierSheetText'),
    choices: $('#courierChoices'),
    source: $('#courierSource'),
    reset: $('#courierReset'),
    status: $('#courierStatus')
  };
  if (!els.game || !els.map || !els.sheet) return;

  const route = C.route.slice();
  const places = route.map((id) => D.route.places[id]);
  const last = route.length - 1;
  const quizByStop = new Map(C.quizzes.map((quiz) => [quiz.at, quiz]));
  const BEST_KEY = 'yzca-courier-best-v1';

  /* At this crop scale the old atlas dx/dy values crowd 邓州 and 襄阳. */
  const labelSpec = {
    changan: { dx: -12, dy: -10, anchor: 'end' },
    shangzhou: { dx: 12, dy: 17, anchor: 'start' },
    dengzhou: { dx: 0, dy: -14, anchor: 'middle' },
    xiangyang: { dx: 14, dy: 16, anchor: 'start' },
    jiangling: { dx: -12, dy: 20, anchor: 'end' },
    yuezhou: { dx: 14, dy: 12, anchor: 'start' },
    ezhou: { dx: 0, dy: -16, anchor: 'middle' },
    jiangzhou: { dx: 14, dy: 9, anchor: 'start' }
  };

  const emptyState = () => ({
    index: 0,
    day: 0,
    horse: C.startHorse,
    merit: 0,
    seals: 0,
    done: [],
    phase: 'travel',
    activeQuiz: null,
    selected: null,
    result: null
  });

  let state = emptyState();
  let best = readBest();
  let sheetTimer = 0;

  function readBest() {
    try {
      const parsed = JSON.parse(window.localStorage.getItem(BEST_KEY) || 'null');
      if (!parsed || !Number.isFinite(Number(parsed.score))) return null;
      return {
        score: Number(parsed.score),
        day: Number(parsed.day),
        horse: Number(parsed.horse),
        merit: Number(parsed.merit),
        seals: Number(parsed.seals)
      };
    } catch (error) {
      return null;
    }
  }

  function writeBest() {
    try {
      window.localStorage.setItem(BEST_KEY, JSON.stringify(best));
    } catch (error) {
      /* Private browsing or a full cache should never break the game. */
    }
  }

  function currentPlace() {
    return places[Math.min(state.index, last)];
  }

  function buildMap() {
    const points = route.map((id) => UI.project(D.route.places[id].coord));
    const path = UI.pathThrough(points);
    const stops = route.map((id, index) => {
      const place = D.route.places[id];
      const pt = points[index];
      const spec = labelSpec[id] || { dx: 0, dy: 18, anchor: 'middle' };
      return '<g class="courier-stop" data-courier-stop="' + index + '">' +
        '<circle class="courier-stop__aura" cx="' + pt.x + '" cy="' + pt.y + '" r="12"/>' +
        '<circle class="courier-stop__ring" cx="' + pt.x + '" cy="' + pt.y + '" r="7"/>' +
        '<circle class="courier-stop__dot" cx="' + pt.x + '" cy="' + pt.y + '" r="2.5"/>' +
        '<text class="courier-stop__label" x="' + (pt.x + spec.dx) + '" y="' + (pt.y + spec.dy) +
        '" text-anchor="' + spec.anchor + '">' + esc(place.name) + '</text>' +
        '</g>';
    }).join('');

    els.map.innerHTML = UI.mapBackdropMarkup() +
      '<g aria-hidden="true">' +
      '<path class="courier-route-shadow" d="' + path + '"/>' +
      '<path class="courier-route-line" d="' + path + '"/>' +
      '<path class="courier-route-progress" d="' + path + '" pathLength="1"/>' +
      '</g>' +
      '<g class="courier-stops">' + stops + '</g>';
  }

  function updateMap() {
    const stops = els.map.querySelectorAll('.courier-stop');
    stops.forEach((stop, index) => {
      stop.classList.toggle('is-passed', index < state.index);
      stop.classList.toggle('is-current', index === state.index);
    });
    const routeProgress = els.map.querySelector('.courier-route-progress');
    if (routeProgress) routeProgress.style.strokeDashoffset = String(1 - state.index / last);
    els.map.setAttribute('aria-label', '长安到江州的关卡路线，共八站，当前在' + currentPlace().name + '。');
  }

  function updateHud() {
    els.day.textContent = String(state.day);
    els.horse.textContent = '●'.repeat(state.horse) + '○'.repeat(Math.max(0, C.maxHorse - state.horse));
    els.horse.setAttribute('aria-label', '马力 ' + state.horse + ' 匹');
    els.merit.textContent = String(state.merit);
    els.best.textContent = best ? best.score + ' · 第 ' + best.day + ' 日' : '未启程';
    els.no.textContent = String(state.index + 1).padStart(2, '0') + ' / ' + String(route.length).padStart(2, '0');
    els.atlasLink.textContent = '在舆图上打开' + currentPlace().name + ' ↗';
    els.atlasLink.dataset.atlasTarget = route[state.index];

    let cells = '';
    for (let i = 0; i < C.deadline; i += 1) {
      cells += '<span class="courier-day' + (i < state.day ? ' is-used' : '') + '">' + (i + 1) + '</span>';
    }
    els.daybar.innerHTML = cells;
  }

  function actionDefs() {
    const remaining = last - state.index;
    return [
      {
        kind: 'normal', key: '1', title: '按程而行', sub: '走一驿 · 耗马一匹 · 程功 +1',
        enabled: state.horse >= 1, reason: '没有余马，只能先歇驿'
      },
      {
        kind: 'rush', key: '2', title: '兼行两驿', sub: '赶两驿 · 耗马二匹 · 程功 +2',
        enabled: state.horse >= 2 && remaining >= 2,
        reason: state.horse < 2 ? '马力不足，至少要两匹' : '只剩一驿，不必兼行'
      },
      {
        kind: 'rest', key: '3', title: '歇驿换马', sub: '耗一日 · 马力回满 · 不赶路',
        enabled: state.horse < C.maxHorse, reason: '马力已满，无须歇驿'
      }
    ];
  }

  function choiceMarkup(def) {
    return '<button type="button" class="courier-choice' + (def.enabled ? '' : ' is-disabled') +
      '" data-courier-kind="' + def.kind + '" data-courier-key="' + def.key + '"' +
      (def.enabled ? '' : ' disabled') + '>' +
      '<span class="courier-choice__key">' + def.key + '</span>' +
      '<span class="courier-choice__main"><strong>' + esc(def.title) + '</strong>' +
      '<small>' + esc(def.sub) + (def.enabled ? '' : ' · ' + esc(def.reason)) + '</small></span>' +
      '<span class="courier-choice__arrow" aria-hidden="true">→</span>' +
      '</button>';
  }

  function quizMarkup(quiz) {
    const answered = state.phase === 'quizAnswered';
    return quiz.options.map((option, index) => {
      let cls = 'courier-choice courier-quiz-choice';
      if (answered) {
        if (index === quiz.answer) cls += ' is-correct';
        else if (index === state.selected) cls += ' is-wrong';
        else cls += ' is-dim';
      }
      const answerNote = answered && index === quiz.answer ? '<span class="courier-quiz-mark">正答</span>' :
        (answered && index === state.selected ? '<span class="courier-quiz-mark">你选</span>' : '');
      return '<button type="button" class="' + cls + '" data-courier-quiz="' + index +
        '" data-courier-key="' + (index + 1) + '"' + (answered ? ' disabled' : '') + '>' +
        '<span class="courier-choice__key">' + String.fromCharCode(65 + index) + '</span>' +
        '<span class="courier-choice__main"><strong>' + esc(option) + '</strong></span>' +
        answerNote + '</button>';
    }).join('');
  }

  function resultMarkup(result) {
    const won = result.kind === 'win';
    const cur = currentPlace();
    const stats = won
      ? '<dl class="courier-result__stats">' +
        '<div><dt>用日</dt><dd>' + state.day + ' 日</dd></div>' +
        '<div><dt>余日</dt><dd>' + (C.deadline - state.day) + ' 日</dd></div>' +
        '<div><dt>马力</dt><dd>' + state.horse + ' 匹</dd></div>' +
        '<div><dt>程功</dt><dd>' + state.merit + '</dd></div>' +
        '</dl>' +
        '<p class="courier-result__formula">结算 = 程功 ' + state.merit + ' + 余日 ' +
        (C.deadline - state.day) + ' × 2 + 马力 ' + state.horse + ' × 2 = <b>' + result.score + '</b></p>'
      : '<dl class="courier-result__stats">' +
        '<div><dt>已行</dt><dd>' + state.index + ' / ' + last + ' 站</dd></div>' +
        '<div><dt>用日</dt><dd>' + state.day + ' 日</dd></div>' +
        '<div><dt>还差</dt><dd>' + (last - state.index) + ' 站</dd></div>' +
        '<div><dt>程功</dt><dd>' + state.merit + '</dd></div>' +
        '</dl>';
    const grade = won ? result.grade : '稽程 · 未达';
    return '<div class="courier-result courier-result--' + result.kind + '">' +
      '<div class="courier-result__top">' +
      '<span class="courier-result__stamp" aria-hidden="true">' + (won ? '到' : '误') + '</span>' +
      '<div><span class="courier-result__eyebrow">' + (won ? '行程结算' : '这一局') + '</span>' +
      '<strong class="courier-result__grade">' + esc(grade) + '</strong>' +
      (won ? '<small>' + (result.newBest ? '新纪录 · 写进驿簿' : '与自己的最佳成绩比一比') + '</small>' : '') +
      '</div></div>' + stats +
      '<div class="courier-result__actions">' +
      '<button type="button" class="btn btn--red" data-courier-again>再走一遭</button>' +
      '<button type="button" class="text-btn courier-result__atlas" data-courier-result-atlas>去舆图里看' +
      esc(cur.name) + ' ↗</button></div></div>';
  }

  function renderSheet() {
    const cur = currentPlace();
    let kicker = '';
    let title = '';
    let text = '';
    let choices = '';
    let source = '';

    if (state.phase === 'travel') {
      kicker = state.day === 0 ? '启程 · ' + cur.name : '第 ' + state.day + ' 日 · ' + cur.name;
      title = state.day === 0 ? '受命' : cur.name + '驿';
      text = state.day === 0 ? C.intro : C.scenes[route[state.index]];
      choices = actionDefs().map(choiceMarkup).join('');
    } else if (state.activeQuiz && (state.phase === 'quiz' || state.phase === 'quizAnswered')) {
      const quiz = state.activeQuiz;
      kicker = quiz.kicker;
      title = quiz.title;
      text = quiz.question;
      choices = quizMarkup(quiz);
      if (state.phase === 'quizAnswered') {
        const right = state.selected === quiz.answer;
        source = '<div class="courier-feedback ' + (right ? 'is-correct' : 'is-wrong') + '">' +
          '<strong>' + (right ? '答对了 · 程功 +2，盖一枚问印' : '没答中，这一问不扣程功') + '</strong>' +
          '<p>' + esc(quiz.explain) + '</p>' +
          '<div class="courier-source__cites">' + UI.citeChips(quiz.cites) + '</div></div>' +
          '<button type="button" class="btn btn--red courier__continue" data-courier-continue>收好这一页，继续赶路 →</button>';
      }
    } else if (state.phase === 'win' || state.phase === 'lose') {
      const won = state.phase === 'win';
      kicker = won ? '抵达 · 江州' : '止步 · 第 8 日';
      title = won ? '文书送达' : '误了程期';
      text = won
        ? '第 ' + state.day + ' 日，江州驿接了文书。你解下空鞍，江风把驿旗吹得笔直。'
        : '八日已尽，离江州还隔 ' + (last - state.index) + ' 站。驿丞收走符契，让你在驿簿上画了押。';
      choices = resultMarkup(state.result);
    }

    els.kicker.textContent = kicker;
    els.title.textContent = title;
    els.text.textContent = text;
    els.choices.innerHTML = choices;
    if (source) {
      els.source.innerHTML = source;
      els.source.hidden = false;
    } else {
      els.source.innerHTML = '';
      els.source.hidden = true;
    }

    if (!UI.prefersReduced) {
      window.clearTimeout(sheetTimer);
      els.sheet.classList.remove('is-shifting');
      void els.sheet.offsetWidth;
      els.sheet.classList.add('is-shifting');
      sheetTimer = window.setTimeout(() => els.sheet.classList.remove('is-shifting'), 520);
    }
  }

  function render(animate, focus) {
    updateHud();
    updateMap();
    renderSheet();
    if (animate && !UI.prefersReduced) {
      els.choices.classList.remove('is-staggered');
      void els.choices.offsetWidth;
      els.choices.classList.add('is-staggered');
    }
    if (focus) els.title.focus({ preventScroll: true });
  }

  function announce(message) {
    if (!els.status) return;
    els.status.textContent = message;
  }

  function startGame(keepFocus = false) {
    state = emptyState();
    render(false, keepFocus);
    announce('新的一局开始：三匹驿马，八日，从长安到江州。');
  }

  function finish(kind) {
    if (kind === 'win') {
      const score = state.merit + (C.deadline - state.day) * 2 + state.horse * 2;
      const isNew = !best || score > best.score;
      if (isNew) {
        best = {
          score, day: state.day, horse: state.horse,
          merit: state.merit, seals: state.seals
        };
        writeBest();
      }
      const grade = state.day <= 6 ? '上上 · 飞驿' : (state.day === 7 ? '上等 · 趁程' : '及程 · 如期');
      state.phase = 'win';
      state.result = { kind: 'win', score, grade, newBest: isNew };
      render(true, true);
      announce('文书送达江州。用 ' + state.day + ' 日，结算 ' + score + ' 程功。');
    } else {
      state.phase = 'lose';
      state.result = { kind: 'lose' };
      render(true, true);
      announce('八日已尽，没有到江州。重接一令再试。');
    }
  }

  function performAction(kind) {
    if (state.phase !== 'travel') return;
    const remaining = last - state.index;
    if (kind === 'normal') {
      if (state.horse < 1) return;
      state.index += 1;
      state.day += 1;
      state.horse -= 1;
      state.merit += 1;
    } else if (kind === 'rush') {
      if (state.horse < 2 || remaining < 2) return;
      state.index += 2;
      state.day += 1;
      state.horse -= 2;
      state.merit += 2;
    } else if (kind === 'rest') {
      if (state.horse >= C.maxHorse) return;
      state.day += 1;
      state.horse = C.maxHorse;
    } else {
      return;
    }

    if (state.index === last) {
      finish('win');
      return;
    }
    if (state.day >= C.deadline) {
      finish('lose');
      return;
    }

    const quiz = quizByStop.get(route[state.index]);
    const openQuiz = quiz && !state.done.includes(quiz.at) ? quiz : null;
    state.selected = null;
    state.activeQuiz = openQuiz;
    state.phase = openQuiz ? 'quiz' : 'travel';
    render(true, true);
    const cur = currentPlace();
    announce('第 ' + state.day + ' 日，在' + cur.name + '。' +
      (openQuiz ? '驿丞还有一问。' : '马力 ' + state.horse + ' 匹，程功 ' + state.merit + '。'));
  }

  function answerQuiz(index) {
    if (state.phase !== 'quiz' || !state.activeQuiz) return;
    const quiz = state.activeQuiz;
    const right = index === quiz.answer;
    state.selected = index;
    if (!state.done.includes(quiz.at)) state.done.push(quiz.at);
    state.phase = 'quizAnswered';
    if (right) {
      state.merit += 2;
      state.seals += 1;
    }
    render(true, true);
    announce(right ? '答对，程功加二。' : '没有答中。读一读按语，再继续赶路。');
  }

  function continueAfterQuiz() {
    if (state.phase !== 'quizAnswered') return;
    state.phase = 'travel';
    state.activeQuiz = null;
    state.selected = null;
    render(true, true);
    announce('继续赶路。');
  }

  function openAtlas(id) {
    if (!UI.selectAtlasPlace) return;
    if (UI.setAtlasMode) UI.setAtlasMode('all');
    UI.selectAtlasPlace(id, { center: true });
    const atlas = document.getElementById('atlas');
    if (atlas) UI.placeElement(atlas);
    try {
      window.history.replaceState(null, '', '#atlas');
    } catch (error) {
      /* file:// may reject replaceState on some browsers; the scroll still works. */
    }
  }

  els.sheet.addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (!button || !els.sheet.contains(button)) return;
    if (button.dataset.courierKind) {
      performAction(button.dataset.courierKind);
    } else if (button.dataset.courierQuiz !== undefined) {
      answerQuiz(Number(button.dataset.courierQuiz));
    } else if (button.hasAttribute('data-courier-continue')) {
      continueAfterQuiz();
    } else if (button.hasAttribute('data-courier-again')) {
      startGame(true);
    } else if (button.hasAttribute('data-courier-result-atlas')) {
      openAtlas(route[state.index]);
    }
  });

  if (els.reset) els.reset.addEventListener('click', () => startGame(true));
  if (els.atlasLink) els.atlasLink.addEventListener('click', () => openAtlas(route[state.index]));

  document.addEventListener('keydown', (event) => {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
    if (!/^[123]$/.test(event.key)) return;
    const target = event.target;
    if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
    if (target && target.isContentEditable) return;
    const dialog = $('#citeDialog');
    if (dialog && dialog.open) return;
    const rect = els.game.getBoundingClientRect();
    if (rect.bottom < 80 || rect.top > window.innerHeight - 80) return;
    const choice = els.choices.querySelector('[data-courier-key="' + event.key + '"]:not([disabled])');
    if (!choice) return;
    event.preventDefault();
    choice.click();
  });

  buildMap();
  startGame(false);
})();
