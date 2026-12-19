/* 一纸通关 · 驿路疾行
   一局真正要动手指的唐驿动作游戏：七程八站，从长安赶到江州。
   关卡、驿印与二段跃都是游艺；驿名、里程、制度与引文各有出处。 */
(function () {
  'use strict';

  const D = window.YZCA;
  const UI = window.YZCA_UI;
  if (!D || !UI || !D.route) return;

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const esc = UI.esc;
  const clamp = (number, low, high) => Math.max(low, Math.min(high, number));

  const route = (D.courier && D.courier.route ? D.courier.route.slice() : Object.keys(D.route.places));
  const stops = route.map((id) => D.route.places[id]);
  const legs = stops.length - 1;
  const C = D.courier || {};
  const LS_BEST = 'yzca-courier-ride-best-v1';
  const LS_BEST_EASY = 'yzca-courier-ride-best-easy-v1';
  const LS_MODE = 'yzca-courier-ride-mode-v1';
  const LS_SOUND = 'yzca-courier-ride-sound-v1';

  /* 两档节奏共用同一套七程关卡，只改马力、落点宽度和失误后的恢复时间。 */
  const MODES = {
    easy: {
      label: '从容', hearts: 5, heal: 2,
      speedBase: 238, speedStep: 4,
      gravity: 1180, jumpV: 720, jump2: 640,
      invuln: 1.85, slowTime: 1.25, slowFactor: .58,
      hitLeft: 15, hitRight: 24, clearance: 24,
      sealX: 38, sealY: 150
    },
    hard: {
      label: '按程', hearts: 3, heal: 1,
      speedBase: 300, speedStep: 6,
      gravity: 1400, jumpV: 680, jump2: 600,
      invuln: 1.15, slowTime: 0, slowFactor: 1,
      hitLeft: 24, hitRight: 34, clearance: 12,
      sealX: 32, sealY: 115
    }
  };
  const MODE_ORDER = ['easy', 'hard'];

  /* 驿记：不是题目，是每次到站之后才展开的一页史料。
     所有事实都能在对应引文里核对；折线路线是示意。 */
  const STATION_NOTES = {
    shangzhou: {
      note: '《元和郡县图志》江州条载“西北至上都二千七百六十里”。八站折线只是方向示意，不是逐日行程的实测记录。',
      cites: ['yh28-jiangzhou']
    },
    dengzhou: {
      note: '从长安南下，经邓州、襄阳到江陵，是本站串出的一条理解方向的示意线；《元和郡县图志》里的水陆走法不止这一条。',
      cites: ['yh28-jiangzhou']
    },
    xiangyang: {
      note: '《唐六典》把“马日七十里”列为陆行计程的基准。它有制度上的分量，却不是每一段山水都适用的死限速。',
      cites: ['ld03-lucheng', 'ld05-yi']
    },
    jiangling: {
      note: '水程要分载重与顺逆。《唐六典》记：重舟溯河日三十里，空舟溯河四十里，沿流河日一百五十里。水行不是没有账，而是账更细。',
      cites: ['ld03-shuicheng']
    },
    yuezhou: {
      note: '《唐律疏议》卷十“驿使稽程”条：一般误期一日杖八十，二日加一等；若是军务要速，还要加三等。游戏只借它说明“误期有罚”。',
      cites: ['tlv10-yizhang', 'tlv10-junwu']
    },
    ezhou: {
      note: '《唐六典》卷五先说“凡三十里一驿”，紧接着也留了余地：地势险阻、须依水草，不必三十里。数字有基准，也有例外。',
      cites: ['ld05-yi']
    },
    jiangzhou: {
      note: '《元和郡县图志》标江州为“上”；《唐六典》上州司马从五品下。白居易在《与元九书》里说“官品至第五”——可别把“青衫湿”读成九品小官的自述。',
      cites: ['yh28-jiangzhou', 'ld30-sima-rank', 'ywjs-rank', 'ppx-qingshan']
    }
  };

  /* 七程七景。每一程的远山、日轮、水岸与地标都在这里换幕。 */
  const ART = [
    {
      name: '晨发',
      sky: ['#06191c', '#17382e', '#a26345'],
      sun: { x: .77, y: .69, r: 58, color: '#f0a26c' },
      stars: .18,
      ridges: ['#345849', '#204135', '#102c24'],
      ground: ['#0b271e', '#06140f'],
      road: '#c79d66', accent: '#e7bd82',
      water: null, weather: 'dust',
      landmark: { type: 'city', label: '长安城', x: 820, p: .25, s: 1.0 }
    },
    {
      name: '入关',
      sky: ['#092024', '#1c453b', '#a38b68'],
      sun: { x: .76, y: .60, r: 50, color: '#f2d69e' },
      stars: .12,
      ridges: ['#3a5a4c', '#244438', '#123128'],
      ground: ['#0c281f', '#06150f'],
      road: '#c6a066', accent: '#e8c386',
      water: null, weather: 'petal',
      landmark: { type: 'pass', label: '武关', x: 690, p: .27, s: 1.0 }
    },
    {
      name: '野色',
      sky: ['#142e2c', '#385447', '#b59a68'],
      sun: { x: .78, y: .54, r: 56, color: '#f6dca1' },
      stars: .08,
      ridges: ['#46634f', '#2a4938', '#183628'],
      ground: ['#102b1e', '#07150f'],
      road: '#ccaa70', accent: '#f0d191',
      water: null, weather: 'petal',
      landmark: { type: 'pagoda', label: '邓州', x: 720, p: .24, s: 1.0 }
    },
    {
      name: '暮江',
      sky: ['#101a2d', '#2c3e4b', '#c87c5a'],
      sun: { x: .76, y: .76, r: 54, color: '#ef9566' },
      stars: .25,
      ridges: ['#384b55', '#213c40', '#102d2d'],
      ground: ['#0f2a28', '#061512'],
      road: '#c3986a', accent: '#edbd88',
      water: ['#24434a', '#102b30'], weather: 'mist',
      landmark: { type: 'city', label: '襄阳城', x: 760, p: .26, s: .94 }
    },
    {
      name: '夜泊',
      sky: ['#05141d', '#0f2b35', '#2d555b'],
      sun: { x: .76, y: .51, r: 46, color: '#f0e2b6' },
      stars: .77,
      ridges: ['#25454c', '#18363d', '#0c262b'],
      ground: ['#0a2429', '#051316'],
      road: '#bda36c', accent: '#e9c88a',
      water: ['#153a42', '#0a262d'], weather: 'firefly',
      landmark: { type: 'boat', label: '江陵渡', x: 850, p: .30, s: 1.18 }
    },
    {
      name: '晓雾',
      sky: ['#1a2339', '#564c65', '#d99684'],
      sun: { x: .75, y: .78, r: 52, color: '#f5b18d' },
      stars: .15,
      ridges: ['#57536d', '#37414f', '#1a2f32'],
      ground: ['#152d30', '#091a1b'],
      road: '#c2a16e', accent: '#f1c399',
      water: ['#3b4b5e', '#192d38'], weather: 'mist',
      landmark: { type: 'pavilion', label: '岳州楼', x: 800, p: .27, s: 1.0 }
    },
    {
      name: '入夜',
      sky: ['#06131c', '#0e2833', '#304a4c'],
      sun: { x: .73, y: .49, r: 42, color: '#f0e1b4' },
      stars: .86,
      ridges: ['#26484f', '#17373e', '#0a272b'],
      ground: ['#092329', '#041215'],
      road: '#b9a06e', accent: '#e4c087',
      water: ['#12343e', '#071f27'], weather: 'firefly',
      landmark: { type: 'sails', label: '鄂州', x: 760, p: .24, s: 1.0 }
    }
  ];

  const OBS = {
    rock: { w: 52, h: 40 },
    log: { w: 78, h: 32 },
    banner: { w: 42, h: 56 }
  };

  const els = {
    root: $('#ride'), legNo: $('#rideLegNo'), legName: $('#rideLegName'), hearts: $('#rideHearts'),
    seals: $('#rideSeals'), sealMax: $('#rideSealMax'), sound: $('#rideSound'), pause: $('#ridePause'),
    modeTag: $('#rideModeTag'),
    trail: $('#rideTrail'), stage: $('#rideStage'), canvas: $('#rideCanvas'), intro: $('#rideIntro'),
    start: $('#rideStart'), bestIntro: $('#rideBestIntro'), stop: $('#rideStop'), stopMeta: $('#rideStopMeta'),
    stopTitle: $('#rideStopTitle'), stopScene: $('#rideStopScene'), stopNote: $('#rideStopNote'),
    stopCites: $('#rideStopCites'), next: $('#rideNext'), stopAtlas: $('#rideStopAtlas'),
    paused: $('#ridePaused'), resume: $('#rideResume'), reset: $('#rideReset'), fail: $('#rideFail'),
    failText: $('#rideFailText'), retry: $('#rideRetry'), failHome: $('#rideFailHome'), result: $('#rideResult'),
    resultTitle: $('#rideResultTitle'), finalScore: $('#rideFinalScore'), finalSeals: $('#rideFinalSeals'),
    finalHorse: $('#rideFinalHorse'), finalHits: $('#rideFinalHits'), finalBest: $('#rideFinalBest'),
    finalCites: $('#rideFinalCites'), again: $('#rideAgain'), resultAtlas: $('#rideResultAtlas'),
    jump: $('#rideJump'), bestFoot: $('#rideBestFoot'), status: $('#rideStatus')
  };
  if (!els.root || !els.canvas || !els.stage) return;

  const ctx = els.canvas.getContext('2d');
  if (!ctx) return;

  let VW = 1200;
  let VH = 675;
  let HORIZON = 371;
  let GROUND = 560;
  let PLAYER_X = 210;
  let renderScale = 1;
  let trailFillEl = null;

  const state = {
    phase: 'idle',
    legIndex: 0,
    worldX: 0,
    horse: MODES.easy.hearts,
    horseMax: MODES.easy.hearts,
    seals: 0,
    totalHits: 0,
    legStartSeals: 0,
    legStartHits: 0,
    time: 0,
    invuln: 0,
    slow: 0,
    shake: 0,
    flash: 0,
    musicClock: 0.22,
    hoofClock: 0.1,
    musicStep: 0,
    player: { y: 0, vy: 0, jumps: 0 },
    sparks: []
  };

  let lastFrame = 0;
  let rafId = 0;
  let rideVisible = false;
  let mode = readMode();
  let bestByMode = { easy: readBest('easy'), hard: readBest('hard') };
  let best = bestByMode[mode] || null;
  let soundOn = readSound();
  let audioCtx = null;

  /* -------------------------------------------------------------
     Levels
     ------------------------------------------------------------- */
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function makeLevels() {
    const list = [];
    for (let i = 0; i < legs; i++) {
      const rnd = mulberry32((0x9e3779b9 ^ (i * 0x45d9f3b)) >>> 0);
      const length = 3400 + i * 110;
      const count = i < 3 ? 5 : 6;
      const start = 680;
      const end = length - 380;
      const step = (end - start) / (count - 1);
      const kinds = ['rock', 'log', 'banner'];
      const obstacles = [];
      const seals = [];
      for (let j = 0; j < count; j++) {
        let kind = i === 0 ? (j % 2 === 0 ? 'rock' : 'log') : kinds[Math.floor(rnd() * kinds.length)];
        if (j === 0 && i < 2) kind = 'rock';
        const dim = OBS[kind];
        const jitter = (j === 0 || j === count - 1) ? 0 : (rnd() - 0.5) * 56;
        const x = start + j * step + jitter;
        obstacles.push({ kind, x, w: dim.w, h: dim.h, hit: false });
        seals.push({
          x: x + dim.w / 2,
          h: dim.h + 74 + Math.floor(rnd() * 16 - 8),
          taken: false
        });
      }
      seals.push({ x: 335, h: 54, taken: false });
      seals.push({ x: length - 138, h: 54, taken: false });
      seals.sort((a, b) => a.x - b.x);
      list.push({ length, speed: 300 + i * 6, obstacles, seals });
    }
    return list;
  }

  const levelPlans = makeLevels();
  const maxSeals = levelPlans.reduce((sum, item) => sum + item.seals.length, 0);

  /* -------------------------------------------------------------
     Small helpers
     ------------------------------------------------------------- */
  function bestKeyFor(which) {
    return which === 'hard' ? LS_BEST : LS_BEST_EASY;
  }

  function readBest(which) {
    try {
      const raw = window.localStorage.getItem(bestKeyFor(which));
      if (!raw) return null;
      const value = JSON.parse(raw);
      if (!value || typeof value.score !== 'number' || !Number.isFinite(value.score)) return null;
      return value;
    } catch (error) { return null; }
  }

  function writeBest(which, value) {
    try { window.localStorage.setItem(bestKeyFor(which), JSON.stringify(value)); } catch (error) { /* private mode */ }
  }

  function readMode() {
    try {
      const value = window.localStorage.getItem(LS_MODE);
      return MODES[value] ? value : 'easy';
    } catch (error) { return 'easy'; }
  }

  function writeMode() {
    try { window.localStorage.setItem(LS_MODE, mode); } catch (error) { /* private mode */ }
  }

  function readSound() {
    try { return window.localStorage.getItem(LS_SOUND) !== 'off'; } catch (error) { return true; }
  }

  function writeSound() {
    try { window.localStorage.setItem(LS_SOUND, soundOn ? 'on' : 'off'); } catch (error) { /* ignore */ }
  }

  function rgba(hex, alpha) {
    if (hex.charAt(0) !== '#') return hex;
    let value = hex.slice(1);
    if (value.length === 3) value = value.split('').map((ch) => ch + ch).join('');
    const number = parseInt(value, 16);
    return 'rgba(' + ((number >> 16) & 255) + ',' + ((number >> 8) & 255) + ',' + (number & 255) + ',' + alpha + ')';
  }

  function mod(value, divisor) {
    return ((value % divisor) + divisor) % divisor;
  }

  function roundedRect(x, y, width, height, radius) {
    const r = Math.min(radius, width / 2, height / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + width - r, y);
    ctx.quadraticCurveTo(x + width, y, x + width, y + r);
    ctx.lineTo(x + width, y + height - r);
    ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
    ctx.lineTo(x + r, y + height);
    ctx.quadraticCurveTo(x, y + height, x, y + height - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  function bestText() {
    const label = MODES[mode].label;
    return best ? label + '最佳 · ' + best.score + ' 程功' : label + '最佳 · 尚无记录';
  }

  function refreshBestLabels() {
    if (els.bestIntro) els.bestIntro.textContent = bestText();
    if (els.bestFoot) els.bestFoot.textContent = bestText();
  }

  function syncModeUI() {
    const cfg = MODES[mode];
    els.root.dataset.mode = mode;
    if (els.modeTag) els.modeTag.textContent = cfg.label;
    $$('[data-ride-mode]', els.root).forEach((button) => {
      const selected = button.dataset.rideMode === mode;
      button.classList.toggle('is-active', selected);
      button.setAttribute('aria-pressed', String(selected));
    });
  }

  function setMode(next) {
    if (!MODES[next] || next === mode || state.phase !== 'idle') return;
    mode = next;
    writeMode();
    best = bestByMode[mode] || null;
    state.horse = state.horseMax = MODES[mode].hearts;
    state.slow = 0;
    syncModeUI();
    refreshBestLabels();
    updateHud();
    announce('行路节奏：' + MODES[mode].label + '。' + (mode === 'easy' ? '五心马力，慢些无妨。' : '三心马力，按程而进。'));
  }

  /* -------------------------------------------------------------
     Canvas metrics
     ------------------------------------------------------------- */
  function resizeCanvas() {
    const cssW = els.canvas.clientWidth;
    const cssH = els.canvas.clientHeight;
    if (!cssW || !cssH) return;
    const aspect = cssH / cssW;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    els.canvas.width = Math.max(300, Math.round(cssW * dpr));
    els.canvas.height = Math.max(180, Math.round(cssH * dpr));
    VW = aspect > 0.68 ? 900 : 1200;
    renderScale = els.canvas.width / VW;
    VH = els.canvas.height / renderScale;
    HORIZON = Math.round(VH * 0.55);
    GROUND = Math.round(VH * 0.83);
    PLAYER_X = Math.round(VW * (VW < 1000 ? 0.18 : 0.175));
  }

  /* -------------------------------------------------------------
     HUD + overlays
     ------------------------------------------------------------- */
  function buildTrail() {
    if (!els.trail) return;
    els.trail.innerHTML = '<span class="ride-trail__line"><i id="rideTrailFill"></i></span>' + stops.map((stop, index) =>
      '<span class="ride-trail__stop" data-stop="' + index + '"><i></i><small>' + esc(stop.name) + '</small></span>'
    ).join('');
    trailFillEl = $('#rideTrailFill');
  }

  function updateTrailState() {
    if (!els.trail) return;
    let current = state.legIndex;
    if (state.phase === 'station') current = Math.min(state.legIndex + 1, legs);
    if (state.phase === 'result') current = legs;
    $$('.ride-trail__stop', els.trail).forEach((node, index) => {
      node.classList.toggle('is-done', index < current);
      node.classList.toggle('is-current', index === current);
      node.classList.toggle('is-next', index === current + 1 && state.phase === 'running');
    });
  }

  function updateTrailFill() {
    if (!trailFillEl) return;
    let fraction = 0;
    if (state.phase === 'result') fraction = 1;
    else if (state.phase === 'station') fraction = Math.min(1, (state.legIndex + 1) / legs);
    else if (state.phase === 'running' || state.phase === 'paused' || state.phase === 'fail') {
      const plan = levelPlans[state.legIndex];
      fraction = Math.min(1, (state.legIndex + (plan ? state.worldX / plan.length : 0)) / legs);
    } else if (state.phase === 'idle') fraction = 0;
    trailFillEl.style.width = (fraction * 100).toFixed(2) + '%';
  }

  function updateHud() {
    const start = stops[state.legIndex] || stops[0];
    const end = stops[Math.min(state.legIndex + 1, stops.length - 1)] || start;
    if (els.legNo) els.legNo.textContent = String(Math.min(state.legIndex + 1, legs)).padStart(2, '0') + ' / ' + String(legs).padStart(2, '0');
    if (els.legName) els.legName.textContent = start.name + ' → ' + end.name;
    if (els.seals) els.seals.textContent = String(state.seals);
    if (els.sealMax) els.sealMax.textContent = String(maxSeals);
    if (els.hearts) {
      const max = state.horseMax || MODES[mode].hearts;
      els.hearts.innerHTML = Array.from({ length: max }, (_, i) => '<i class="' + (i < state.horse ? '' : 'is-lost') + '">馬</i>').join('');
      els.hearts.setAttribute('aria-label', '马力 ' + state.horse + ' / ' + max + ' 匹');
    }
    updateTrailState();
    updateTrailFill();
  }

  function setOverlay(phase) {
    state.phase = phase;
    els.root.dataset.phase = phase;
    els.intro.hidden = phase !== 'idle';
    els.stop.hidden = phase !== 'station';
    els.paused.hidden = phase !== 'paused';
    els.fail.hidden = phase !== 'fail';
    els.result.hidden = phase !== 'result';
    if (els.jump) els.jump.hidden = phase !== 'running';
    if (els.pause) els.pause.disabled = phase !== 'running';
    updateTrailState();
    updateTrailFill();
  }

  function announce(message) {
    if (els.status) els.status.textContent = message;
  }

  function focusNode(node) {
    if (!node) return;
    try { node.focus({ preventScroll: true }); } catch (error) { node.focus(); }
  }

  function goAtlas(id) {
    try {
      if (UI.setAtlasMode) UI.setAtlasMode('jiangzhou');
      if (UI.selectAtlasPlace) UI.selectAtlasPlace(id, { center: true });
    } catch (error) { /* atlas is supplementary */ }
    const atlas = $('#atlas');
    if (atlas) {
      if (UI.placeElement) UI.placeElement(atlas);
      else atlas.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  /* -------------------------------------------------------------
     Run state
     ------------------------------------------------------------- */
  function resetLegObjects(index) {
    const plan = levelPlans[index];
    if (!plan) return;
    plan.obstacles.forEach((item) => { item.hit = false; });
    plan.seals.forEach((item) => { item.taken = false; });
  }

  function resetPlayer() {
    state.player.y = 0;
    state.player.vy = 0;
    state.player.jumps = 0;
    state.invuln = 0;
    state.slow = 0;
    state.shake = 0;
    state.flash = 0;
    state.sparks.length = 0;
  }

  function resetRun() {
    const cfg = MODES[mode];
    state.legIndex = 0;
    state.worldX = 0;
    state.horse = state.horseMax = cfg.hearts;
    state.seals = 0;
    state.totalHits = 0;
    state.legStartSeals = 0;
    state.legStartHits = 0;
    state.time = 0;
    state.musicClock = .2;
    state.hoofClock = 0;
    state.musicStep = 0;
    state.player.y = 0;
    state.player.vy = 0;
    state.player.jumps = 0;
    state.invuln = 0;
    state.slow = 0;
    state.shake = 0;
    state.flash = 0;
    state.sparks.length = 0;
    levelPlans.forEach((plan, index) => resetLegObjects(index));
    updateHud();
  }

  function beginLeg(index) {
    state.legIndex = index;
    state.worldX = 0;
    state.legStartSeals = state.seals;
    state.legStartHits = state.totalHits;
    resetPlayer();
    resetLegObjects(index);
    updateHud();
    setOverlay('running');
    if (els.jump) els.jump.hidden = false;
    announce('第 ' + (index + 1) + ' 程，' + stops[index].name + '至' + stops[index + 1].name + '。');
    if (UI.turnPage) UI.turnPage(els.stage, 1);
    focusNode(els.canvas);
  }

  function startRide() {
    resetRun();
    setOverlay('running');
    beginLeg(0);
    ensureAudio();
  }

  function goHome() {
    resetRun();
    resetPlayer();
    state.worldX = 0;
    setOverlay('idle');
    refreshBestLabels();
    focusNode(els.start);
    updateHud();
  }

  function pauseRide() {
    if (state.phase !== 'running') return;
    setOverlay('paused');
    focusNode(els.resume);
    announce('游戏已暂停。');
  }

  function resumeRide() {
    if (state.phase !== 'paused') return;
    setOverlay('running');
    focusNode(els.canvas);
    announce('继续行路。');
  }

  function finishLeg() {
    if (state.phase !== 'running') return;
    const cfg = MODES[mode];
    const endIndex = state.legIndex + 1;
    const stopId = route[endIndex];
    const place = stops[endIndex];
    state.horse = Math.min(state.horseMax, state.horse + cfg.heal);
    state.player.y = 0;
    state.player.vy = 0;
    state.player.jumps = 0;
    updateHud();
    setOverlay('station');
    els.stopMeta.textContent = '第 ' + (state.legIndex + 1) + ' 程 · 抵' + place.name;
    els.stopTitle.textContent = place.name + '驿';
    els.stopScene.textContent = (C.scenes && C.scenes[stopId]) || '';
    const record = STATION_NOTES[stopId] || { note: '', cites: [] };
    els.stopNote.textContent = record.note;
    els.stopCites.innerHTML = UI.citeChips ? UI.citeChips(record.cites) : '';
    els.next.innerHTML = endIndex === legs
      ? '递交文书 · 看成绩 <span aria-hidden="true">→</span>'
      : '继续赶路 <span aria-hidden="true">→</span>';
    els.stopAtlas.dataset.atlasTarget = stopId;
    els.stopAtlas.textContent = '在舆图上读' + place.name + ' ↗';
    announce('抵' + place.name + '驿。' + record.note);
    if (UI.turnPage) UI.turnPage(els.stage, 1);
    focusNode(els.next);
  }

  function nextAfterStation() {
    if (state.phase !== 'station') return;
    if (state.legIndex + 1 >= legs) showResult();
    else beginLeg(state.legIndex + 1);
  }

  function showResult() {
    const cfg = MODES[mode];
    const score = state.seals * 10 + state.horse * 20;
    const title = state.totalHits === 0 ? '御风驿使' : state.totalHits <= (mode === 'easy' ? 3 : 2) ? '兼程驿使' : '及程驿使';
    const previous = best;
    const newBest = !previous || score > previous.score;
    if (newBest) {
      best = { score, seals: state.seals, horse: state.horse, hits: state.totalHits, at: Date.now() };
      bestByMode[mode] = best;
      writeBest(mode, best);
    }
    refreshBestLabels();
    els.resultTitle.textContent = title;
    els.finalScore.textContent = String(score);
    els.finalSeals.textContent = state.seals + ' / ' + maxSeals;
    els.finalHorse.textContent = state.horse + ' / ' + cfg.hearts;
    els.finalHits.textContent = String(state.totalHits);
    els.finalBest.textContent = newBest ? '新纪录 · 已记进这台设备' : '最佳纪录 · ' + best.score + ' 程功';
    els.finalCites.innerHTML = UI.citeChips ? UI.citeChips(['yh28-jiangzhou', 'ld30-sima-rank', 'ywjs-rank', 'ppx-qingshan']) : '';
    setOverlay('result');
    announce('文书递达江州。驿路程功 ' + score + '，' + title + '。');
    if (UI.turnPage) UI.turnPage(els.stage, 1);
    focusNode(els.again);
    playVictory();
  }

  function failRun() {
    if (state.phase !== 'running') return;
    const place = stops[state.legIndex];
    els.failText.textContent = '在' + place.name + '驿前换过一匹新马，从头再走这一程。已经收下的驿印，会退回这一程出发时的数目。';
    setOverlay('fail');
    announce('马力已尽。可以在' + place.name + '驿换马重走这一程。');
    if (UI.turnPage) UI.turnPage(els.stage, 1);
    focusNode(els.retry);
  }

  function retryLeg() {
    if (state.phase !== 'fail') return;
    state.horse = state.horseMax = MODES[mode].hearts;
    state.seals = state.legStartSeals;
    state.totalHits = state.legStartHits;
    beginLeg(state.legIndex);
  }

  /* -------------------------------------------------------------
     Interaction
     ------------------------------------------------------------- */
  function jump() {
    if (state.phase !== 'running') return;
    const cfg = MODES[mode];
    const player = state.player;
    if (player.jumps >= 2) return;
    player.vy = player.jumps === 0 ? cfg.jumpV : cfg.jump2;
    player.jumps++;
    playJump(player.jumps === 2);
    if (player.jumps === 2) {
      for (let i = 0; i < 6; i++) {
        state.sparks.push({
          x: PLAYER_X + 20 + Math.random() * 30,
          y: GROUND - player.y - 10,
          vx: (Math.random() - .5) * 140,
          vy: 30 + Math.random() * 90,
          life: .35 + Math.random() * .2,
          max: .55,
          color: '#f1c982'
        });
      }
    }
  }

  function damage() {
    const cfg = MODES[mode];
    state.horse--;
    state.totalHits++;
    state.invuln = cfg.invuln;
    state.slow = cfg.slowTime;
    state.shake = .38;
    state.flash = .24;
    updateHud();
    playHit();
    announce('惊马！还剩 ' + Math.max(0, state.horse) + ' 匹马力。');
    for (let i = 0; i < 14; i++) {
      state.sparks.push({
        x: PLAYER_X + 25,
        y: GROUND - state.player.y - 70,
        vx: (Math.random() - .5) * 360,
        vy: -Math.random() * 240,
        life: .45 + Math.random() * .3,
        max: .75,
        color: i % 2 ? '#efb36f' : '#c74735'
      });
    }
    if (state.horse <= 0) failRun();
  }

  function update(dt) {
    if (state.phase !== 'running') {
      updateSparks(dt);
      return;
    }
    const cfg = MODES[mode];
    const plan = levelPlans[state.legIndex];
    if (!plan) return;
    const player = state.player;

    state.time += dt;
    state.worldX += (cfg.speedBase + state.legIndex * cfg.speedStep) * (state.slow > 0 ? cfg.slowFactor : 1) * dt;
    state.slow = Math.max(0, state.slow - dt);
    state.invuln = Math.max(0, state.invuln - dt);
    state.shake = Math.max(0, state.shake - dt);
    state.flash = Math.max(0, state.flash - dt);

    if (player.y > 0 || player.vy > 0) {
      player.vy -= cfg.gravity * dt;
      player.y += player.vy * dt;
      if (player.y <= 0) {
        player.y = 0;
        player.vy = 0;
        player.jumps = 0;
      }
    }

    updateSparks(dt);
    tickAudio(dt);

    if (state.worldX >= plan.length) {
      finishLeg();
      return;
    }

    const playerWorld = state.worldX + PLAYER_X;

    for (const obstacle of plan.obstacles) {
      if (obstacle.hit) continue;
      const overlaps = obstacle.x < playerWorld + cfg.hitRight && obstacle.x + obstacle.w > playerWorld - cfg.hitLeft;
      if (!overlaps) continue;
      if (player.y >= obstacle.h - cfg.clearance) continue;
      obstacle.hit = true;
      if (state.invuln <= 0) damage();
      if (state.phase !== 'running') return;
    }

    for (const seal of plan.seals) {
      if (seal.taken) continue;
      if (Math.abs(seal.x - playerWorld) > cfg.sealX) continue;
      const centerY = player.y + 52;
      if (Math.abs(seal.h - centerY) > cfg.sealY) continue;
      seal.taken = true;
      state.seals++;
      updateHud();
      playSeal();
      announce('收下一枚驿印。共 ' + state.seals + ' 枚。');
      for (let i = 0; i < 7; i++) {
        state.sparks.push({
          x: PLAYER_X + 28,
          y: GROUND - seal.h,
          vx: (Math.random() - .5) * 180,
          vy: -40 - Math.random() * 150,
          life: .3 + Math.random() * .25,
          max: .55,
          color: '#f6d58c'
        });
      }
    }

    updateTrailFill();
  }

  function updateSparks(dt) {
    for (let i = state.sparks.length - 1; i >= 0; i--) {
      const spark = state.sparks[i];
      spark.life -= dt;
      if (spark.life <= 0) {
        state.sparks.splice(i, 1);
        continue;
      }
      spark.x += spark.vx * dt;
      spark.y += spark.vy * dt;
      spark.vy += 360 * dt;
      spark.vx *= .985;
    }
  }

  /* -------------------------------------------------------------
     Sound — tiny, all synthesized; no external files.
     ------------------------------------------------------------- */
  function ensureAudio() {
    if (!soundOn) return;
    try {
      if (!audioCtx) {
        const Audio = window.AudioContext || window.webkitAudioContext;
        if (!Audio) return;
        audioCtx = new Audio();
      }
      if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
    } catch (error) { audioCtx = null; }
  }

  function tone(frequency, duration, options) {
    if (!soundOn || !audioCtx) return;
    try {
      const opts = options || {};
      const now = audioCtx.currentTime + (opts.delay || 0);
      const oscillator = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      oscillator.type = opts.type || 'sine';
      oscillator.frequency.setValueAtTime(Math.max(20, frequency), now);
      if (opts.to) oscillator.frequency.exponentialRampToValueAtTime(Math.max(20, opts.to), now + duration);
      const level = opts.gain || .035;
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(level, now + .014);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      oscillator.connect(gain);
      gain.connect(audioCtx.destination);
      oscillator.start(now);
      oscillator.stop(now + duration + .04);
    } catch (error) { /* audio is optional */ }
  }

  function playJump(second) {
    tone(second ? 390 : 300, .16, { type: 'triangle', gain: .036, to: second ? 840 : 650 });
  }

  function playSeal() {
    tone(880, .13, { type: 'sine', gain: .05 });
    tone(1320, .17, { type: 'sine', gain: .035, delay: .055 });
  }

  function playHit() {
    tone(116, .24, { type: 'sawtooth', gain: .05, to: 45 });
    tone(72, .22, { type: 'sine', gain: .05, to: 38 });
  }

  function playVictory() {
    [392, 523, 659, 784, 1047].forEach((note, i) => {
      tone(note, .55, { type: 'triangle', gain: .045, delay: i * .11 });
    });
  }

  function tickAudio(dt) {
    if (!soundOn || !audioCtx || audioCtx.state !== 'running') return;
    state.hoofClock -= dt;
    if (state.hoofClock <= 0) {
      tone(70, .055, { type: 'sine', gain: .022, to: 44 });
      state.hoofClock = state.player.y > 0 ? .22 : .31;
    }
    state.musicClock -= dt;
    if (state.musicClock <= 0) {
      const notes = [293.66, 392, 440, 587.33, 523.25, 440, 392, 329.63];
      tone(notes[state.musicStep % notes.length], .8, { type: 'triangle', gain: .012 });
      state.musicStep++;
      state.musicClock = .66;
    }
  }

  /* -------------------------------------------------------------
     Background painting
     ------------------------------------------------------------- */
  function drawSky(theme, now) {
    const gradient = ctx.createLinearGradient(0, 0, 0, HORIZON + 32);
    gradient.addColorStop(0, theme.sky[0]);
    gradient.addColorStop(.62, theme.sky[1]);
    gradient.addColorStop(1, theme.sky[2]);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, VW, HORIZON + 36);

    if (theme.stars > 0) {
      const count = Math.round(theme.stars * 58);
      for (let i = 0; i < count; i++) {
        const x = (i * 173 + 53) % VW;
        const y = (i * 79 + 19) % Math.max(90, HORIZON * .62);
        const alpha = .18 + theme.stars * .42 * (.55 + .45 * Math.sin(now * .0012 + i * 2.3));
        ctx.fillStyle = rgba('#f7e6bd', clamp(alpha, .08, .75));
        ctx.beginPath();
        ctx.arc(x, y, i % 7 === 0 ? 1.8 : 1.1, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    const sun = theme.sun;
    if (sun) {
      const sx = sun.x * VW;
      const sy = sun.y * HORIZON;
      const glow = ctx.createRadialGradient(sx, sy, sun.r * .4, sx, sy, sun.r * 4.7);
      glow.addColorStop(0, rgba(sun.color, .35));
      glow.addColorStop(.38, rgba(sun.color, .13));
      glow.addColorStop(1, rgba(sun.color, 0));
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, VW, HORIZON + 60);

      const disc = ctx.createRadialGradient(sx - sun.r * .2, sy - sun.r * .25, 2, sx, sy, sun.r);
      disc.addColorStop(0, '#fff2d3');
      disc.addColorStop(.55, sun.color);
      disc.addColorStop(1, rgba(sun.color, .8));
      ctx.fillStyle = disc;
      ctx.beginPath();
      ctx.arc(sx, sy, sun.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // feathered cloud bands, drifting with now
    for (let i = 0; i < 4; i++) {
      const w = VW * (.32 + i * .07);
      const x = mod(i * 330 + now * .006 + i * i * 70, VW + w) - w;
      const y = HORIZON * (.23 + (i % 3) * .12);
      const cloud = ctx.createLinearGradient(x, y, x + w, y);
      cloud.addColorStop(0, rgba(theme.accent, 0));
      cloud.addColorStop(.45, rgba(theme.accent, .07));
      cloud.addColorStop(1, rgba(theme.accent, 0));
      ctx.fillStyle = cloud;
      ctx.fillRect(x, y, w, 8 + i * 3);
    }

    if (theme.water) {
      const birdY = HORIZON * .29;
      ctx.strokeStyle = rgba(theme.accent, .32);
      ctx.lineWidth = 1.6;
      for (let i = 0; i < 3; i++) {
        const bx = mod(now * .017 + i * 240 + 110, VW + 160) - 80;
        const by = birdY + Math.sin(now * .001 + i) * 8 + i * 18;
        ctx.beginPath();
        ctx.moveTo(bx - 11, by);
        ctx.quadraticCurveTo(bx - 5, by - 7, bx, by - 1);
        ctx.quadraticCurveTo(bx + 5, by - 7, bx + 11, by);
        ctx.stroke();
      }
    }
  }

  function drawRidges(theme) {
    const defs = [
      { p: .10, base: HORIZON + 25, amp: VH * .2, seed: 1.3, color: theme.ridges[0] },
      { p: .23, base: HORIZON + 68, amp: VH * .16, seed: 3.6, color: theme.ridges[1] },
      { p: .43, base: GROUND - 48, amp: VH * .115, seed: 6.2, color: theme.ridges[2] }
    ];
    defs.forEach((def) => {
      ctx.beginPath();
      ctx.moveTo(-30, GROUND + 80);
      for (let x = -30; x <= VW + 30; x += 18) {
        const u = x + state.worldX * def.p;
        const wave = .5 + .35 * Math.sin(u * .0025 + def.seed)
          + .23 * Math.sin(u * .0061 + def.seed * 2.1)
          + .12 * Math.sin(u * .013 + def.seed * 3.2);
        ctx.lineTo(x, def.base - Math.max(0, wave) * def.amp);
      }
      ctx.lineTo(VW + 30, GROUND + 80);
      ctx.closePath();
      ctx.fillStyle = def.color;
      ctx.fill();

      ctx.save();
      ctx.globalAlpha = .28;
      ctx.strokeStyle = rgba(theme.accent, .45);
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      let started = false;
      for (let x = -30; x <= VW + 30; x += 18) {
        const u = x + state.worldX * def.p;
        const wave = .5 + .35 * Math.sin(u * .0025 + def.seed)
          + .23 * Math.sin(u * .0061 + def.seed * 2.1)
          + .12 * Math.sin(u * .013 + def.seed * 3.2);
        const y = def.base - Math.max(0, wave) * def.amp;
        if (!started) { ctx.moveTo(x, y); started = true; } else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.restore();
    });
  }

  function drawWater(theme, now) {
    if (!theme.water) return;
    const top = HORIZON + 38;
    const water = ctx.createLinearGradient(0, top, 0, GROUND + 4);
    water.addColorStop(0, theme.water[0]);
    water.addColorStop(1, theme.water[1]);
    ctx.fillStyle = water;
    ctx.fillRect(0, top, VW, GROUND - top + 5);

    for (let i = 0; i < 7; i++) {
      const y = top + 22 + i * ((GROUND - top - 30) / 7);
      ctx.beginPath();
      for (let x = -20; x <= VW + 20; x += 36) {
        const yy = y + Math.sin((x + state.worldX * (.12 + i * .012) + i * 37) * .023 + now * .0012) * 2.2;
        if (x === -20) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
      }
      ctx.strokeStyle = rgba('#f2d5a4', .07 + (i % 3) * .018);
      ctx.lineWidth = 1.3;
      ctx.stroke();
    }

    const sx = theme.sun.x * VW;
    ctx.save();
    for (let i = 0; i < 10; i++) {
      const y = top + 24 + i * 13;
      const width = 12 + 8 * Math.abs(Math.sin(now * .0015 + i * 1.7));
      ctx.fillStyle = rgba(theme.sun.color, .08 + (i % 3) * .03);
      ctx.fillRect(sx - width / 2, y, width, 2);
    }
    ctx.restore();
  }

  function drawMist(theme) {
    if (!theme.water && theme.weather !== 'mist' && theme.weather !== 'petal') return;
    const gradient = ctx.createLinearGradient(0, HORIZON - 20, 0, GROUND - 10);
    gradient.addColorStop(0, rgba(theme.accent, 0));
    gradient.addColorStop(.42, rgba(theme.accent, .075));
    gradient.addColorStop(1, rgba(theme.accent, 0));
    ctx.fillStyle = gradient;
    ctx.fillRect(0, HORIZON - 20, VW, GROUND - HORIZON);
  }

  function roofShape(cx, y, width, height, color) {
    const radius = width / 2;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(cx - radius, y);
    ctx.quadraticCurveTo(cx - radius * .62, y - height * .22, cx - radius * .28, y - height);
    ctx.lineTo(cx + radius * .28, y - height);
    ctx.quadraticCurveTo(cx + radius * .62, y - height * .22, cx + radius, y);
    ctx.quadraticCurveTo(cx + radius * .45, y - height * .22, cx, y - height * .27);
    ctx.quadraticCurveTo(cx - radius * .45, y - height * .22, cx - radius, y);
    ctx.closePath();
    ctx.fill();
  }

  function drawCity(x, base, s, theme) {
    ctx.save();
    ctx.translate(x, base);
    ctx.scale(s, s);
    const wall = theme.ridges[1];
    const roof = theme.ridges[0];
    const accent = theme.accent;

    // 城垣
    ctx.fillStyle = wall;
    ctx.fillRect(-220, -84, 440, 84);
    for (let i = 0; i < 9; i++) ctx.fillRect(-220 + i * 50, -98, 30, 16);

    // 城门洞与暖光
    ctx.fillStyle = 'rgba(3,12,10,.94)';
    ctx.beginPath();
    ctx.moveTo(-42, 0);
    ctx.lineTo(-42, -32);
    ctx.quadraticCurveTo(-42, -78, 0, -78);
    ctx.quadraticCurveTo(42, -78, 42, -32);
    ctx.lineTo(42, 0);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = rgba(accent, .44);
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.fillStyle = rgba('#f0b86c', .18);
    ctx.beginPath();
    ctx.ellipse(0, -20, 27, 22, 0, 0, Math.PI * 2);
    ctx.fill();

    // 门楼：两重
    ctx.fillStyle = wall;
    ctx.fillRect(-80, -142, 160, 44);
    roofShape(0, -142, 216, 46, roof);
    ctx.fillStyle = wall;
    ctx.fillRect(-46, -194, 92, 40);
    roofShape(0, -194, 148, 46, roof);

    // 窗灯
    ctx.fillStyle = rgba('#f6d18a', .72);
    for (let i = -3; i <= 3; i++) ctx.fillRect(i * 21 - 4, -127, 8, 12);
    ctx.fillStyle = rgba('#f6d18a', .58);
    ctx.fillRect(-25, -183, 8, 11);
    ctx.fillRect(17, -183, 8, 11);

    // 旗
    ctx.strokeStyle = rgba(accent, .66);
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-172, -98); ctx.lineTo(-172, -168); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(170, -98); ctx.lineTo(170, -168); ctx.stroke();
    ctx.fillStyle = rgba('#a43124', .86);
    ctx.beginPath();
    ctx.moveTo(-172, -166); ctx.quadraticCurveTo(-142, -155, -118, -162); ctx.lineTo(-132, -146);
    ctx.quadraticCurveTo(-150, -139, -172, -146); ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(170, -166); ctx.quadraticCurveTo(144, -155, 118, -162); ctx.lineTo(132, -146);
    ctx.quadraticCurveTo(150, -139, 170, -146); ctx.closePath(); ctx.fill();

    // 城楼下基座阴影
    ctx.fillStyle = 'rgba(4,13,11,.26)';
    ctx.beginPath(); ctx.ellipse(0, 2, 235, 12, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function drawPass(x, base, s, theme) {
    ctx.save();
    ctx.translate(x, base);
    ctx.scale(s, s);
    const wall = theme.ridges[1];
    const roof = theme.ridges[0];
    const accent = theme.accent;

    ctx.fillStyle = wall;
    ctx.beginPath();
    ctx.moveTo(-150, 0); ctx.lineTo(-124, -120); ctx.lineTo(-84, -120); ctx.lineTo(-84, -92);
    ctx.lineTo(-70, -92); ctx.lineTo(-70, -150); ctx.lineTo(-42, -170); ctx.lineTo(42, -170);
    ctx.lineTo(70, -150); ctx.lineTo(70, -92); ctx.lineTo(84, -92); ctx.lineTo(84, -120);
    ctx.lineTo(124, -120); ctx.lineTo(150, 0); ctx.closePath();
    ctx.fill();
    for (let i = -2; i <= 2; i++) ctx.fillRect(i * 33 - 11, -184, 22, 16);

    ctx.fillStyle = roof;
    roofShape(0, -168, 162, 30, roof);
    ctx.fillStyle = wall;
    ctx.fillRect(-44, -208, 88, 38);
    roofShape(0, -208, 124, 35, roof);

    ctx.fillStyle = 'rgba(3,12,10,.95)';
    ctx.beginPath();
    ctx.moveTo(-37, 0); ctx.lineTo(-37, -34);
    ctx.quadraticCurveTo(-37, -84, 0, -84);
    ctx.quadraticCurveTo(37, -84, 37, -34);
    ctx.lineTo(37, 0); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = rgba(accent, .42); ctx.lineWidth = 2.5; ctx.stroke();
    ctx.fillStyle = rgba('#f0b56a', .2);
    ctx.beginPath(); ctx.ellipse(0, -18, 23, 20, 0, 0, Math.PI * 2); ctx.fill();

    ctx.strokeStyle = rgba(accent, .58); ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(0, -243); ctx.lineTo(0, -285); ctx.stroke();
    ctx.fillStyle = rgba('#a43124', .88);
    ctx.beginPath(); ctx.moveTo(0, -284); ctx.quadraticCurveTo(28, -275, 52, -282);
    ctx.lineTo(36, -266); ctx.quadraticCurveTo(19, -259, 0, -266); ctx.closePath(); ctx.fill();

    // 武关两侧的山石
    ctx.fillStyle = rgba(theme.ridges[2], .84);
    ctx.beginPath(); ctx.moveTo(-280, 0); ctx.lineTo(-220, -88); ctx.lineTo(-170, -55); ctx.lineTo(-130, -126); ctx.lineTo(-80, -30); ctx.lineTo(-55, 0); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(280, 0); ctx.lineTo(222, -82); ctx.lineTo(176, -46); ctx.lineTo(140, -118); ctx.lineTo(86, -32); ctx.lineTo(58, 0); ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  function drawPagoda(x, base, s, theme, floors) {
    ctx.save();
    ctx.translate(x, base);
    ctx.scale(s, s);
    const wall = theme.ridges[1];
    const roof = theme.ridges[0];
    const accent = theme.accent;
    const count = floors || 4;
    let y = 0;
    for (let i = 0; i < count; i++) {
      const width = 90 - i * 13;
      const height = 34;
      ctx.fillStyle = wall;
      ctx.fillRect(-width / 2, y - height, width, height);
      ctx.fillStyle = rgba('#f6d18a', .48);
      for (let j = -1; j <= 1; j++) ctx.fillRect(j * width * .22 - 3, y - height + 12, 6, 11);
      ctx.fillStyle = roof;
      roofShape(0, y - height, width + 44, 17, roof);
      y -= height + 17;
    }
    ctx.fillStyle = rgba(accent, .75);
    ctx.fillRect(-2.2, y - 27, 4.4, 30);
    ctx.beginPath(); ctx.arc(0, y - 31, 4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(4,13,11,.28)';
    ctx.beginPath(); ctx.ellipse(0, 0, 70, 10, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function drawPavilion(x, base, s, theme) {
    drawPagoda(x, base + 9, s * .95, theme, 3);
  }

  function drawBoat(x, base, s, theme, withLabel) {
    ctx.save();
    ctx.translate(x, base);
    ctx.scale(s, s);
    const hull = theme.ridges[0];
    const accent = theme.accent;

    // hull
    ctx.fillStyle = hull;
    ctx.beginPath();
    ctx.moveTo(-120, 0);
    ctx.quadraticCurveTo(-86, 25, 42, 25);
    ctx.quadraticCurveTo(105, 22, 132, 0);
    ctx.quadraticCurveTo(88, 12, -42, 11);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = rgba(accent, .4);
    ctx.fillRect(-92, -3, 180, 2.5);

    // mast and sail
    ctx.strokeStyle = rgba(accent, .62);
    ctx.lineWidth = 3.2;
    ctx.beginPath(); ctx.moveTo(7, 0); ctx.lineTo(-4, -134); ctx.stroke();
    const sail = ctx.createLinearGradient(-10, -130, -65, -28);
    sail.addColorStop(0, rgba(accent, .34));
    sail.addColorStop(1, rgba(accent, .1));
    ctx.fillStyle = sail;
    ctx.beginPath();
    ctx.moveTo(-4, -128);
    ctx.quadraticCurveTo(-72, -95, -62, -27);
    ctx.lineTo(-2, -27);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = rgba(accent, .22);
    ctx.lineWidth = 1.3;
    for (let i = 0; i < 4; i++) {
      ctx.beginPath(); ctx.moveTo(-4 + i * 1.4, -118 + i * 22); ctx.lineTo(-54 + i * 6, -103 + i * 18); ctx.stroke();
    }
    ctx.fillStyle = rgba('#b5382a', .86);
    ctx.beginPath(); ctx.moveTo(-2, -130); ctx.quadraticCurveTo(28, -124, 48, -128);
    ctx.lineTo(31, -113); ctx.quadraticCurveTo(15, -108, -2, -114); ctx.closePath(); ctx.fill();

    // lanterns
    ctx.fillStyle = rgba('#f5c26f', .92);
    ctx.beginPath(); ctx.arc(-42, -9, 4.5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(30, -10, 4.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = rgba('#f5c26f', .15);
    ctx.beginPath(); ctx.arc(-42, -9, 16, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(30, -10, 16, 0, Math.PI * 2); ctx.fill();

    ctx.restore();
  }

  function drawSails(x, base, s, theme) {
    drawBoat(x - 145, base, s * .58, theme, false);
    drawBoat(x + 80, base, s * .82, theme, false);
  }

  function drawLabel(text, x, y, theme, size) {
    if (!text) return;
    ctx.save();
    ctx.font = '600 ' + (size || 22) + 'px "Songti SC", "STSong", "Noto Serif CJK SC", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.shadowColor = 'rgba(0,0,0,.42)';
    ctx.shadowBlur = 14;
    ctx.fillStyle = rgba(theme.accent, .77);
    ctx.fillText(text, x, y);
    ctx.fillStyle = rgba(theme.accent, .26);
    ctx.fillRect(x - 22, y + 7, 44, 1);
    ctx.restore();
  }

  function drawLandmark(theme, now) {
    const landmark = theme.landmark;
    if (!landmark) return;
    const x = landmark.x - state.worldX * landmark.p;
    if (x < -420 || x > VW + 420) return;
    const base = theme.water ? GROUND - (landmark.type === 'boat' || landmark.type === 'sails' ? 74 : 118) : GROUND - 10;
    const s = landmark.s || 1;
    let top = base - 240 * s;

    if (landmark.type === 'city') {
      drawCity(x, base, s, theme);
    } else if (landmark.type === 'pass') {
      drawPass(x, base, s, theme);
      top = base - 300 * s;
    } else if (landmark.type === 'pagoda') {
      drawPagoda(x, base, s, theme, 4);
      top = base - 224 * s;
    } else if (landmark.type === 'pavilion') {
      drawPavilion(x, base, s, theme);
      top = base - 186 * s;
    } else if (landmark.type === 'boat') {
      drawBoat(x, base, s, theme, true);
      top = base - 142 * s;
    } else if (landmark.type === 'sails') {
      drawSails(x, base, s, theme);
      top = base - 112 * s;
    }
    drawLabel(landmark.label, x, top - 12, theme, landmark.type === 'city' ? 25 : 22);
  }

  function drawPine(x, base, s, theme) {
    ctx.save();
    ctx.translate(x, base);
    ctx.scale(s, s);
    ctx.strokeStyle = rgba(theme.ridges[2], .95);
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(-8, -42, 1, -86); ctx.stroke();
    ctx.fillStyle = theme.ridges[2];
    for (let k = 0; k < 4; k++) {
      const yy = -62 + k * 18;
      const width = 15 + k * 7;
      ctx.beginPath();
      ctx.moveTo(0, yy - 34);
      ctx.quadraticCurveTo(-4, yy - 9, -width, yy + 7);
      ctx.quadraticCurveTo(-width * .42, yy + 3, 0, yy + 8);
      ctx.quadraticCurveTo(width * .42, yy + 3, width, yy + 7);
      ctx.quadraticCurveTo(4, yy - 9, 0, yy - 34);
      ctx.closePath();
      ctx.fill();
    }
    ctx.strokeStyle = rgba(theme.accent, .2);
    ctx.lineWidth = 1.2;
    for (let k = 0; k < 3; k++) {
      ctx.beginPath();
      ctx.moveTo(-18 - k * 5, -44 + k * 17);
      ctx.quadraticCurveTo(-3, -53 + k * 17, 5, -49 + k * 17);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawPines(theme) {
    const parallax = .56;
    for (let i = 0; i < 17; i++) {
      const wx = i * 232 + (i % 3) * 34 + 28;
      const x = wx - state.worldX * parallax;
      if (x < -120 || x > VW + 120) continue;
      const base = GROUND - 18 - (i % 4) * 9;
      const s = .76 + (i % 3) * .14;
      drawPine(x, base, s, theme);
    }
  }

  function drawGround(theme) {
    const gradient = ctx.createLinearGradient(0, GROUND, 0, VH);
    gradient.addColorStop(0, theme.ground[0]);
    gradient.addColorStop(1, theme.ground[1]);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, GROUND, VW, VH - GROUND);

    ctx.fillStyle = rgba(theme.accent, .2);
    ctx.fillRect(0, GROUND, VW, 1.5);

    // road dashes
    ctx.save();
    ctx.strokeStyle = rgba(theme.road, .54);
    ctx.lineWidth = 3;
    ctx.setLineDash([26, 30]);
    ctx.lineDashOffset = -mod(state.worldX, 56);
    ctx.beginPath();
    ctx.moveTo(0, GROUND + 24);
    ctx.lineTo(VW, GROUND + 24);
    ctx.stroke();
    ctx.restore();

    // scattered stones
    for (let i = 0; i < 12; i++) {
      const x = mod(i * 137 + 47 - state.worldX * .86, VW + 80) - 40;
      const y = GROUND + 43 + (i % 4) * 13;
      ctx.fillStyle = rgba(theme.accent, i % 3 === 0 ? .12 : .07);
      ctx.beginPath();
      ctx.ellipse(x, y, 6 + (i % 3) * 3, 1.8, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // grass in the lower corners, not in front of the horse
    ctx.save();
    ctx.strokeStyle = rgba(theme.accent, .15);
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 24; i++) {
      const x = mod(i * 83 - state.worldX * 1.28, VW + 30) - 15;
      const y = VH - 12 - (i % 3) * 5;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x - 5, y - 13, x - 9 - (i % 3) * 3, y - 18 - (i % 4) * 4);
      ctx.stroke();
    }
    ctx.restore();
  }

  /* -------------------------------------------------------------
     Obstacles, seals, partckles, horse
     ------------------------------------------------------------- */
  function drawObstacles(theme) {
    const plan = levelPlans[state.legIndex];
    if (!plan) return;
    for (const ob of plan.obstacles) {
      const x = ob.x - state.worldX;
      if (x < -130 || x > VW + 130) continue;
      ctx.save();
      ctx.translate(x, GROUND);
      if (ob.hit) ctx.globalAlpha = .5;
      const accent = theme.accent;
      ctx.fillStyle = 'rgba(0,0,0,.26)';
      ctx.beginPath();
      ctx.ellipse(ob.w * .2, 5, ob.w * .65, 6, 0, 0, Math.PI * 2);
      ctx.fill();

      if (ob.kind === 'rock') {
        ctx.fillStyle = theme.ridges[1];
        ctx.beginPath();
        ctx.moveTo(-ob.w / 2, 0);
        ctx.lineTo(-ob.w * .43, -ob.h * .64);
        ctx.lineTo(-ob.w * .12, -ob.h);
        ctx.lineTo(ob.w * .25, -ob.h * .84);
        ctx.lineTo(ob.w * .5, 0);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = rgba(theme.ridges[0], .92);
        ctx.beginPath();
        ctx.moveTo(-ob.w * .12, -ob.h);
        ctx.lineTo(ob.w * .25, -ob.h * .84);
        ctx.lineTo(ob.w * .16, 0);
        ctx.lineTo(-ob.w * .1, 0);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = rgba(accent, .42);
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(-ob.w * .12, -ob.h);
        ctx.lineTo(-ob.w * .43, -ob.h * .64);
        ctx.stroke();
      } else if (ob.kind === 'log') {
        ctx.fillStyle = '#6c4d34';
        roundedRect(-ob.w / 2, -ob.h, ob.w, ob.h, 8);
        ctx.fill();
        ctx.fillStyle = '#97704a';
        ctx.beginPath(); ctx.ellipse(ob.w / 2 - 8, -ob.h / 2, 9, ob.h / 2 - 2, 0, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = rgba(accent, .46); ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.ellipse(ob.w / 2 - 8, -ob.h / 2, 5, ob.h * .3, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(-ob.w * .35, -ob.h * .8); ctx.lineTo(-ob.w * .25, -ob.h * .22); ctx.stroke();
        // a spring twig
        ctx.strokeStyle = rgba(theme.accent, .5); ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(-ob.w * .18, -ob.h - 1); ctx.lineTo(-ob.w * .05, -ob.h - 15); ctx.lineTo(ob.w * .05, -ob.h - 23); ctx.stroke();
      } else {
        // signboard on a post
        ctx.fillStyle = '#4f3827';
        ctx.fillRect(-3, -ob.h - 18, 6, ob.h + 18);
        ctx.fillStyle = '#e9d8b5';
        roundedRect(-ob.w / 2, -ob.h - 5, ob.w, ob.h + 5, 3);
        ctx.fill();
        ctx.strokeStyle = rgba('#982e23', .9);
        ctx.lineWidth = 2.4;
        ctx.stroke();
        ctx.fillStyle = 'rgba(100,55,37,.72)';
        ctx.fillRect(-ob.w * .27, -ob.h * .62, ob.w * .54, 2);
        ctx.fillRect(-ob.w * .27, -ob.h * .37, ob.w * .42, 2);
        ctx.beginPath(); ctx.arc(0, -ob.h - 11, 5, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }
  }

  function drawSeals(theme, now) {
    const plan = levelPlans[state.legIndex];
    if (!plan) return;
    plan.seals.forEach((seal, i) => {
      if (seal.taken) return;
      const x = seal.x - state.worldX;
      if (x < -50 || x > VW + 50) return;
      const bob = Math.sin(now * .003 + i * 1.2) * 5;
      const y = GROUND - seal.h + bob;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(-.08 + Math.sin(now * .001 + i) * .04);
      ctx.shadowColor = rgba('#e0a558', .55);
      ctx.shadowBlur = 18;
      ctx.fillStyle = '#b23628';
      roundedRect(-16, -20, 32, 40, 5);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = rgba('#f8dfae', .72);
      ctx.lineWidth = 1.4;
      roundedRect(-12, -16, 24, 32, 2.5);
      ctx.stroke();
      ctx.fillStyle = '#f8e3b9';
      ctx.font = '600 18px "Songti SC", "STSong", serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('印', 0, 1.5);
      ctx.restore();
    });
  }

  function drawParticles(theme, now) {
    const weather = theme.weather;
    if (weather === 'dust') {
      for (let i = 0; i < 26; i++) {
        const x = mod(i * 157 - state.worldX * .35 + now * .004, VW + 60) - 30;
        const y = HORIZON * .7 + (i % 7) * 27 + Math.sin(now * .0011 + i) * 9;
        ctx.fillStyle = rgba(theme.accent, .16 + (i % 4) * .05);
        ctx.beginPath(); ctx.arc(x, y, .9 + (i % 3) * .6, 0, Math.PI * 2); ctx.fill();
      }
    } else if (weather === 'petal') {
      for (let i = 0; i < 22; i++) {
        const x = mod(i * 191 + 80 + now * .018, VW + 80) - 40;
        const y = mod(i * 73 + now * .026, VH * .8) + 30;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(now * .0007 + i);
        ctx.fillStyle = rgba(i % 3 === 0 ? '#f2c696' : theme.accent, .2 + (i % 2) * .1);
        ctx.beginPath(); ctx.ellipse(0, 0, 4.4, 1.6, 0, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
    } else if (weather === 'firefly') {
      for (let i = 0; i < 26; i++) {
        const x = mod(i * 179 + Math.sin(now * .0006 + i * .9) * 38 + now * .008, VW + 40) - 20;
        const y = HORIZON * .62 + (i % 8) * 26 + Math.sin(now * .0012 + i * 2.1) * 17;
        const pulse = .2 + .52 * (.5 + .5 * Math.sin(now * .0022 + i * 1.7));
        ctx.fillStyle = rgba('#f9d688', pulse);
        ctx.beginPath(); ctx.arc(x, y, 1.8 + (i % 3) * .45, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = rgba('#f9d688', pulse * .12);
        ctx.beginPath(); ctx.arc(x, y, 9, 0, Math.PI * 2); ctx.fill();
      }
    } else if (weather === 'mist') {
      for (let i = 0; i < 4; i++) {
        const x = mod(i * 390 + now * .009, VW + 520) - 260;
        const y = HORIZON + 55 + i * 24;
        const g = ctx.createRadialGradient(x, y, 0, x, y, 260);
        g.addColorStop(0, rgba(theme.accent, .065));
        g.addColorStop(1, rgba(theme.accent, 0));
        ctx.fillStyle = g;
        ctx.fillRect(x - 260, y - 40, 520, 80);
      }
    }
  }

  function drawHorseLeg(anchorX, anchorY, phase, front, air, farSide, bodyColor) {
    const direction = front ? 1 : -1;
    const swing = Math.sin(phase);
    let footX = anchorX + direction * (air ? 26 : 22) * swing;
    let footY = air ? -18 - Math.max(0, swing) * 12 : 0;
    let kneeX = anchorX + direction * 8 + swing * 8;
    let kneeY = air ? -27 : -28;
    if (front && air) {
      footX = anchorX + 25 + swing * 12;
      footY = -24 - swing * 8;
      kneeX = anchorX + 19;
      kneeY = -40;
    }
    if (!front && air) {
      footX = anchorX - 26 - swing * 12;
      footY = -21 - swing * 8;
      kneeX = anchorX - 18;
      kneeY = -38;
    }
    ctx.strokeStyle = farSide ? '#8d6a43' : '#b68a56';
    ctx.lineWidth = farSide ? 5.2 : 6.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(anchorX, anchorY);
    ctx.quadraticCurveTo(kneeX, kneeY, footX, footY);
    ctx.stroke();
    ctx.fillStyle = '#2c1d13';
    ctx.fillRect(footX - 4.2, footY - 4.5, 8.4, 5.5);
  }

  function drawRider() {
    // rider's cloak, trailing behind the saddle
    ctx.fillStyle = '#9c3024';
    ctx.beginPath();
    ctx.moveTo(0, -100);
    ctx.quadraticCurveTo(-28, -112, -64, -92);
    ctx.quadraticCurveTo(-48, -99, -36, -80);
    ctx.quadraticCurveTo(-20, -84, -6, -89);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#c34a36';
    ctx.beginPath();
    ctx.moveTo(0, -101);
    ctx.quadraticCurveTo(-20, -104, -43, -93);
    ctx.quadraticCurveTo(-22, -97, -4, -94);
    ctx.closePath();
    ctx.fill();

    // torso
    ctx.strokeStyle = '#8d2c22';
    ctx.lineWidth = 17;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-1, -96);
    ctx.quadraticCurveTo(7, -116, 18, -133);
    ctx.stroke();
    ctx.strokeStyle = '#aa3b2d';
    ctx.lineWidth = 12;
    ctx.beginPath();
    ctx.moveTo(-1, -98);
    ctx.quadraticCurveTo(7, -117, 18, -132);
    ctx.stroke();

    // arm to the reins
    ctx.strokeStyle = '#8d2c22';
    ctx.lineWidth = 7.5;
    ctx.beginPath();
    ctx.moveTo(17, -128);
    ctx.lineTo(47, -114);
    ctx.lineTo(70, -121);
    ctx.stroke();
    ctx.strokeStyle = rgba('#f0d29b', .55);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(33, -122); ctx.quadraticCurveTo(49, -113, 68, -120);
    ctx.stroke();

    // head + 幞头
    ctx.fillStyle = '#e4bc8c';
    ctx.beginPath();
    ctx.arc(25, -144, 10.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#17120e';
    ctx.beginPath();
    ctx.arc(24, -151, 11, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(18, -153, 13, 7);
    ctx.beginPath();
    ctx.moveTo(13, -150); ctx.quadraticCurveTo(2, -146, 4, -134);
    ctx.lineTo(9, -138); ctx.quadraticCurveTo(11, -143, 18, -146);
    ctx.closePath(); ctx.fill();

    // leg bent over saddle
    ctx.strokeStyle = '#6e241c';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(7, -93); ctx.lineTo(31, -78); ctx.lineTo(31, -57);
    ctx.stroke();

    // sealed dispatch tube at the rear of the saddle
    ctx.save();
    ctx.translate(-24, -89);
    ctx.rotate(-.42);
    ctx.fillStyle = '#e9c985';
    roundedRect(-17, -7, 34, 14, 6);
    ctx.fill();
    ctx.fillStyle = '#9b2f24';
    ctx.fillRect(-3, -7, 6, 14);
    ctx.restore();
  }

  function drawHorse(now) {
    const player = state.player;
    const air = player.y > 0;
    const bob = air ? 0 : Math.sin(state.time * 22) * 2;
    const ty = GROUND - player.y + bob;
    const swingBase = state.time * (air ? 9 : 21);

    // shadow on the ground
    const shadowScale = clamp(1 - player.y / 380, .52, 1);
    ctx.save();
    ctx.fillStyle = rgba('#010605', .36);
    ctx.beginPath();
    ctx.ellipse(PLAYER_X + 8, GROUND + 7, 46 * shadowScale, 8 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(PLAYER_X, ty);
    if (state.invuln > 0) {
      ctx.globalAlpha = (.45 + .55 * Math.abs(Math.sin(state.time * 34)));
    }

    // tail
    const tailSwing = Math.sin(state.time * 11) * 7;
    ctx.strokeStyle = '#2e2118';
    ctx.lineWidth = 5.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-42, -72);
    ctx.quadraticCurveTo(-72, -86 + tailSwing, -102, -64 + tailSwing);
    ctx.stroke();
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-42, -68);
    ctx.quadraticCurveTo(-70, -72, -92, -54 + tailSwing);
    ctx.stroke();

    // far-side legs
    drawHorseLeg(-30, -56, swingBase + 2.4, false, air, true, '#a57947');
    drawHorseLeg(23, -55, swingBase + .4, true, air, true, '#a57947');

    // barrel
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,.28)';
    ctx.shadowBlur = 16;
    ctx.fillStyle = '#b88b56';
    ctx.beginPath();
    ctx.ellipse(-4, -64, 46, 24, -.12, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // belly shade
    ctx.fillStyle = 'rgba(86,55,29,.24)';
    ctx.beginPath();
    ctx.ellipse(-8, -49, 37, 10, -.08, 0, Math.PI * 2);
    ctx.fill();

    // neck
    ctx.fillStyle = '#c1955d';
    ctx.beginPath();
    ctx.moveTo(23, -85);
    ctx.quadraticCurveTo(45, -104, 59, -125);
    ctx.lineTo(78, -122);
    ctx.quadraticCurveTo(80, -108, 70, -96);
    ctx.lineTo(47, -62);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(84,53,28,.2)';
    ctx.beginPath();
    ctx.moveTo(47, -62);
    ctx.quadraticCurveTo(60, -86, 70, -96);
    ctx.lineTo(78, -122);
    ctx.lineTo(71, -110);
    ctx.closePath();
    ctx.fill();

    // head and muzzle
    ctx.save();
    ctx.translate(74, -124);
    ctx.rotate(.18);
    ctx.fillStyle = '#c1955d';
    ctx.beginPath();
    ctx.ellipse(0, 0, 22, 14, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(17, 5, 13, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2a1d13';
    ctx.beginPath();
    ctx.moveTo(-9, -11); ctx.lineTo(-5, -28); ctx.lineTo(2, -12); ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(1, -12); ctx.lineTo(8, -27); ctx.lineTo(11, -10); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#1b130d';
    ctx.beginPath(); ctx.arc(-3, -2, 1.8, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(27, 6, 2.3, 1.3, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    // mane — wind-tossed strokes along the neck
    ctx.strokeStyle = '#2d2016';
    ctx.lineWidth = 4.4;
    ctx.lineCap = 'round';
    for (let i = 0; i < 5; i++) {
      const bx = 30 + i * 8;
      const by = -88 - i * 8;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.quadraticCurveTo(bx - 16, by - 7 + tailSwing * .25, bx - 27, by - 2);
      ctx.stroke();
    }

    // saddle cloth with gold border
    ctx.fillStyle = '#1e4037';
    ctx.beginPath();
    ctx.moveTo(-31, -87);
    ctx.quadraticCurveTo(-1, -101, 28, -87);
    ctx.lineTo(24, -62);
    ctx.quadraticCurveTo(0, -55, -28, -66);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(226,177,105,.62)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = 'rgba(226,177,105,.8)';
    ctx.fillRect(-12, -88, 19, 3);

    drawRider();

    // near-side legs
    drawHorseLeg(-24, -57, swingBase, false, air, false, '#b88b56');
    drawHorseLeg(28, -55, swingBase + 2, true, air, false, '#b88b56');

    // dust at the hooves
    if (!air && state.phase === 'running') {
      for (let i = 0; i < 3; i++) {
        const alpha = .12 + .1 * Math.abs(Math.sin(state.time * 12 + i * 2));
        ctx.fillStyle = rgba('#e6c48c', alpha);
        ctx.beginPath();
        ctx.ellipse(-38 - i * 13 - mod(state.time * 60, 14), -2 - i * 4, 8 + i * 3, 2.8, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawSparks() {
    for (const spark of state.sparks) {
      const alpha = clamp(spark.life / spark.max, 0, 1);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = spark.color;
      ctx.beginPath();
      ctx.arc(spark.x, spark.y, 2.2 + (spark.life % .2) * 7, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  /* -------------------------------------------------------------
     Render loop
     ------------------------------------------------------------- */
  function draw(now) {
    if (!ctx) return;
    const theme = ART[Math.min(state.legIndex, ART.length - 1)] || ART[0];
    ctx.setTransform(renderScale, 0, 0, renderScale, 0, 0);
    ctx.clearRect(0, 0, VW, VH);
    ctx.save();

    if (state.shake > 0 && !UI.prefersReduced) {
      const power = state.shake * 18;
      ctx.translate((Math.random() - .5) * power, (Math.random() - .5) * power * .55);
    }

    drawSky(theme, now);
    drawRidges(theme);
    drawWater(theme, now);
    drawMist(theme);
    drawLandmark(theme, now);
    drawPines(theme);
    drawGround(theme);
    drawObstacles(theme);
    drawSeals(theme, now);
    drawHorse(now);
    drawParticles(theme, now);
    drawSparks();
    ctx.restore();

    // cinematic edge
    const topShade = ctx.createLinearGradient(0, 0, 0, 180);
    topShade.addColorStop(0, rgba('#06110f', .26));
    topShade.addColorStop(1, rgba('#06110f', 0));
    ctx.fillStyle = topShade;
    ctx.fillRect(0, 0, VW, 180);
    const bottomShade = ctx.createLinearGradient(0, VH - 150, 0, VH);
    bottomShade.addColorStop(0, rgba('#020b09', 0));
    bottomShade.addColorStop(1, rgba('#020b09', .38));
    ctx.fillStyle = bottomShade;
    ctx.fillRect(0, VH - 150, VW, 150);

    if (state.flash > 0) {
      ctx.fillStyle = rgba('#b73a2b', state.flash * 1.25);
      ctx.fillRect(0, 0, VW, VH);
    }
  }

  function startFrameLoop() {
    if (!rideVisible || rafId) return;
    lastFrame = 0;
    rafId = window.requestAnimationFrame(frame);
  }

  function stopFrameLoop() {
    if (rafId) window.cancelAnimationFrame(rafId);
    rafId = 0;
    lastFrame = 0;
  }

  function frame(now) {
    rafId = 0;
    if (!rideVisible) return;
    if (!lastFrame) lastFrame = now;
    let dt = Math.min(.034, (now - lastFrame) / 1000);
    lastFrame = now;
    if (dt < 0) dt = 0;
    const scale = Number(window.__rideTimeScale) || 1;
    const scaled = clamp(dt * scale, 0, .14);
    if (state.phase === 'running') update(scaled);
    else updateSparks(scaled);
    draw(now);
    rafId = window.requestAnimationFrame(frame);
  }

  /* -------------------------------------------------------------
     Events
     ------------------------------------------------------------- */
  function initEvents() {
    $$('[data-ride-mode]', els.root).forEach((button) => {
      button.addEventListener('click', () => setMode(button.dataset.rideMode));
    });
    els.start.addEventListener('click', startRide);
    els.next.addEventListener('click', nextAfterStation);
    els.again.addEventListener('click', startRide);
    els.retry.addEventListener('click', retryLeg);
    els.failHome.addEventListener('click', goHome);
    els.reset.addEventListener('click', goHome);
    els.resume.addEventListener('click', resumeRide);
    els.pause.addEventListener('click', pauseRide);
    els.jump.addEventListener('click', jump);

    els.canvas.addEventListener('pointerdown', (event) => {
      if (state.phase !== 'running') return;
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      event.preventDefault();
      jump();
    });

    els.sound.addEventListener('click', () => {
      soundOn = !soundOn;
      writeSound();
      syncSound();
      if (soundOn) ensureAudio();
    });

    els.stopAtlas.addEventListener('click', () => goAtlas(els.stopAtlas.dataset.atlasTarget || 'shangzhou'));
    els.resultAtlas.addEventListener('click', () => goAtlas('jiangzhou'));

    window.addEventListener('keydown', (event) => {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
      if (document.querySelector('dialog[open]')) return;
      if (!rideVisible) return;
      const target = event.target;
      const insideControl = target && target.closest && target.closest('a,button,input,select,textarea,summary,[contenteditable]');
      if (state.phase === 'running') {
        if (event.code === 'Space' || event.code === 'ArrowUp' || event.code === 'KeyW') {
          if (insideControl) return;
          event.preventDefault();
          if (!event.repeat) jump();
        } else if (event.code === 'KeyP') {
          event.preventDefault();
          pauseRide();
        } else if (event.code === 'Escape') {
          event.preventDefault();
          pauseRide();
        }
      } else if (state.phase === 'paused') {
        if (event.code === 'KeyP') { event.preventDefault(); resumeRide(); }
      } else if (state.phase === 'idle') {
        if (event.code === 'Enter' && !insideControl) { event.preventDefault(); startRide(); }
      }
    });

    document.addEventListener('visibilitychange', () => {
      if (document.hidden && state.phase === 'running') pauseRide();
    });

    if ('ResizeObserver' in window) {
      new ResizeObserver(resizeCanvas).observe(els.canvas);
    } else {
      window.addEventListener('resize', resizeCanvas);
    }

    if ('IntersectionObserver' in window) {
      new IntersectionObserver((entries) => {
        rideVisible = entries.some((entry) => entry.isIntersecting);
        if (rideVisible) startFrameLoop();
        else stopFrameLoop();
      }, { rootMargin: '160px 0px' }).observe(els.root);
    } else {
      rideVisible = true;
      startFrameLoop();
    }
  }

  function syncSound() {
    if (!els.sound) return;
    els.sound.textContent = soundOn ? '♪' : '✕';
    els.sound.setAttribute('aria-pressed', String(soundOn));
    els.sound.setAttribute('aria-label', soundOn ? '关闭音效' : '开启音效');
  }

  /* -------------------------------------------------------------
     Boot
     ------------------------------------------------------------- */
  buildTrail();
  resizeCanvas();
  els.finalCites && (els.finalCites.innerHTML = '');
  setOverlay('idle');
  resetRun();
  setOverlay('idle');
  refreshBestLabels();
  syncModeUI();
  syncSound();
  initEvents();

  // read-only-ish handles for the verification harness (and curious readers)
  window.YZCA_RIDE = {
    get state() { return state; },
    get plans() { return levelPlans; },
    get maxSeals() { return maxSeals; },
    get legs() { return legs; },
    get visible() { return rideVisible; },
    get mode() { return mode; },
    get modes() { return MODES; },
    get best() { return best; },
    start: startRide,
    jump: jump,
    pause: pauseRide,
    resume: resumeRide,
    setMode: setMode,
    toAtlas: goAtlas
  };
})();
