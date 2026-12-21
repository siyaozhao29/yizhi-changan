/* 一纸通关 · 六类资料
   都在同一页里展开：仕途、官名、服色、古籍、长读、拆衔。
   数据仍在 D（data.js）；原文弹窗仍由 journey.js 接管 [data-cite]。 */
(function () {
  'use strict';

  const D = window.YZCA;
  const root = document.getElementById('explore');
  const panel = document.getElementById('exPanel');
  const catsEl = document.getElementById('exCats');
  if (!D || !root || !panel || !catsEl) return;

  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const norm = (s) => String(s || '').toLowerCase().replace(/\s+/g, '');
  const CATS = [
    { id: 'career', no: '01', kicker: '人物', name: '一个人的仕途', meta: '18 个停靠点 · 800—842', hook: '从校书郎到太子少傅，四十二年。' },
    { id: 'glossary', no: '02', kicker: '官制', name: '官名小词典', meta: '22 个官名 · 8 类官署', hook: '不背品级表，先把一个官看清楚。' },
    { id: 'dress', no: '03', kicker: '服色', name: '看图识品级', meta: '七档袍色 · 一题一题看', hook: '只凭一身袍色与革带，猜是哪一品。' },
    { id: 'library', no: '04', kicker: '古籍', name: '史典古籍', meta: '6 部书 · 14 篇选读', hook: '一句原文，从出处读到读法。' },
    { id: 'longread', no: '05', kicker: '长读', name: '灯下长读', meta: '5 篇读史札记', hook: '把诗、制度和争论，慢慢摊开。' },
    { id: 'titlelab', no: '06', kicker: '拆衔', name: '拆衔台', meta: '6 个官衔 · 本官／差遣', hook: '同样的官，未必是同一种官。' },
  ];

  const state = {
    cat: 'career',
    career: { group: 'all', index: D.career.events.findIndex((e) => e.year === '815') },
    glossary: { q: '', cat: 'all', id: D.glossary[0] && D.glossary[0].id },
    library: { q: '', cat: 'all', id: D.library[0] && D.library[0].id },
    dress: { pos: 0, chosen: null, answered: 0, correct: 0 },
    longread: { id: D.longread[0] && D.longread[0].id },
    titlelab: { id: D.titleLab[0] && D.titleLab[0].id },
  };
  const dressOrder = ['8', '5', '9', '3', '6', '4', '7'];
  const dressRanks = D.dress.ranks || [];

  /* ---------- shared bits ---------- */
  function citeButton(id) {
    const c = D.citations && D.citations[id];
    if (!c) return '';
    const s = (D.sources || []).find((x) => x.id === c.source) || {};
    return `<button class="j-cite ex-cite" type="button" data-cite="${esc(id)}">据 ·《${esc(s.book || '史料')}》</button>`;
  }
  function citeRow(ids) {
    const row = (ids || []).map(citeButton).filter(Boolean).join('');
    return row ? `<div class="ex-cites">${row}</div>` : '';
  }
  function head(kicker, title, lead) {
    return `<div class="ex-panel__head">
      <p class="ex-kicker">${esc(kicker)}</p>
      <h3 class="ex-panel__title">${esc(title)}</h3>
      <p class="ex-panel__lead">${lead}</p>
    </div>`;
  }
  function empty(text) {
    return `<div class="ex-empty">${esc(text)}</div>`;
  }
  function chip(label, attr, value, active) {
    return `<button class="ex-chip${active ? ' is-active' : ''}" type="button" ${attr}="${esc(value)}" aria-pressed="${active ? 'true' : 'false'}">${esc(label)}</button>`;
  }
  function option(label, value, current) {
    return `<option value="${esc(value)}"${value === current ? ' selected' : ''}>${esc(label)}</option>`;
  }

  /* ---------- 01 · 仕途 ---------- */
  function careerHTML() {
    const all = D.career.events;
    const groups = [{ id: 'all', name: '全部', range: '800—842' }, ...D.career.groups];
    let visible = state.career.group === 'all' ? all : all.filter((ev) => ev.group === state.career.group);
    if (!visible.length) visible = all;
    if (!visible.includes(all[state.career.index])) state.career.index = all.indexOf(visible[0]);
    const ev = all[state.career.index];
    const groupChips = groups.map((g) => chip(g.name, 'data-ex-career-group', g.id, g.id === state.career.group)).join('');
    const list = visible.map((item) => {
      const i = all.indexOf(item);
      return `<button class="ex-year${i === state.career.index ? ' is-active' : ''}" type="button" data-ex-event="${i}" aria-pressed="${i === state.career.index ? 'true' : 'false'}">
        <span class="ex-year__no">${esc(item.year)}</span><span>${esc(item.title)}</span>
      </button>`;
    }).join('');
    return `${head('01 / 人物 · 四十二年', '一个人的仕途', '从校书郎到太子少傅。选一站，看官职、原文与按语；年份有异说的，就把异说留下。')}
      <div class="ex-chips" role="group" aria-label="按仕途阶段筛选">${groupChips}</div>
      <div class="ex-career">
        <div class="ex-career__side">
          <p class="ex-count">${visible.length} / ${all.length} 站</p>
          <div class="ex-career__list" role="list" aria-label="仕途年表">${list}</div>
        </div>
        <article class="ex-entry ex-career__detail">
          <p class="ex-kicker">${esc(ev.year)}${ev.yearNote ? ` · ${esc(ev.yearNote)}` : ''} · ${esc(ev.placeName)}</p>
          <h4 class="ex-title" data-ex-focus tabindex="-1">${esc(ev.title)}</h4>
          <p class="ex-tagline">${esc(ev.tag)}</p>
          <p class="ex-desc">${esc(ev.desc)}</p>
          <blockquote class="ex-quote">${esc(ev.quote)}</blockquote>
          ${ev.note ? `<p class="ex-note">${esc(ev.note)}</p>` : ''}
          ${citeRow(ev.cites)}
        </article>
      </div>`;
  }

  /* ---------- 02 · 官名小词典 ---------- */
  function glossaryFiltered() {
    const q = norm(state.glossary.q);
    return D.glossary.filter((g) => {
      if (state.glossary.cat !== 'all' && g.category !== state.glossary.cat) return false;
      if (!q) return true;
      return norm([g.name, g.category, g.office, g.rank, g.count, g.hook, g.desc, g.quote, g.note].join(' ')).includes(q);
    });
  }
  function glossaryHTML() {
    const cats = [...new Set(D.glossary.map((g) => g.category))];
    const items = glossaryFiltered();
    const cur = items.find((g) => g.id === state.glossary.id) || items[0] || null;
    const where = (g) => [...new Set([g.category, g.office, g.rank].filter(Boolean))].join(' · ');
    if (cur) state.glossary.id = cur.id;
    const chips = chip('全部', 'data-ex-gloss-cat', 'all', state.glossary.cat === 'all') + cats.map((c) => chip(c, 'data-ex-gloss-cat', c, c === state.glossary.cat)).join('');
    const list = items.map((g) => `<button class="ex-item${cur && g.id === cur.id ? ' is-active' : ''}" type="button" data-ex-gloss="${esc(g.id)}" aria-pressed="${cur && g.id === cur.id ? 'true' : 'false'}">
        <strong>${esc(g.name)}</strong><span>${esc(where(g))}</span>
      </button>`).join('');
    let detail = empty('没有找到。换个关键词，或把类别拨回“全部”。');
    if (cur) {
      detail = `<article class="ex-entry">
        <p class="ex-kicker">${esc(where(cur))}</p>
        <h4 class="ex-title" data-ex-focus tabindex="-1">${esc(cur.name)}</h4>
        <p class="ex-tagline">${esc(cur.count)} · ${esc(cur.rank)}</p>
        <p class="ex-hook">${esc(cur.hook)}</p>
        <p class="ex-desc">${esc(cur.desc)}</p>
        <blockquote class="ex-quote">${esc(cur.quote)}</blockquote>
        ${cur.note ? `<p class="ex-note">${esc(cur.note)}</p>` : ''}
        ${citeRow(cur.cites)}
      </article>`;
    }
    return `${head('02 / 官制 · 官名小词典', '官名小词典', '“知制诰”为何不一定是中书舍人？校书郎、集贤校理又是什么？搜官名、官署或职掌，点开看原文和按语。')}
      <div class="ex-toolbar">
        <label class="ex-search"><span class="j-sr">搜索官名、官署或职掌</span><input id="exGlossSearch" type="search" value="${esc(state.glossary.q)}" placeholder="搜：拾遗、校书郎、知制诰……" autocomplete="off"></label>
      </div>
      <div class="ex-chips" role="group" aria-label="按官署类别筛选">${chips}</div>
      <p class="ex-count">${items.length} / ${D.glossary.length} 条</p>
      <div class="ex-list-layout">
        <div class="ex-list" role="list" aria-label="官名词条">${list}</div>
        <div class="ex-list-layout__detail">${detail}</div>
      </div>`;
  }

  /* ---------- 03 · 看图识品级 ---------- */
  function dressFigure(rank) {
    const beltColor = { gold: '#d6b16d', silver: '#c8ccd0', brass: '#b58a5e', jade: '#bcd9b9' }[rank.beltKey] || '#d6b16d';
    const beltDark = { gold: '#8e6d35', silver: '#7f8588', brass: '#755438', jade: '#5c7f62' }[rank.beltKey] || '#8e6d35';
    return `<figure class="ex-look">
      <svg class="ex-look__svg" viewBox="0 0 300 330" role="img" aria-label="袍色示意：${esc(rank.color)}；革带：${esc(rank.belt)}">
        <defs><radialGradient id="exRobeGlow" cx="50%" cy="38%" r="62%"><stop offset="0" stop-color="${esc(rank.robeLight)}" stop-opacity=".8"/><stop offset="1" stop-color="${esc(rank.robeDark)}" stop-opacity=".95"/></radialGradient></defs>
        <circle cx="150" cy="152" r="132" fill="none" stroke="rgba(29,26,20,.11)" stroke-dasharray="2 7"></circle>
        <circle cx="150" cy="152" r="112" fill="none" stroke="rgba(29,26,20,.08)"></circle>
        <ellipse cx="150" cy="307" rx="76" ry="10" fill="rgba(29,26,20,.13)"></ellipse>
        <circle cx="150" cy="75" r="29" fill="#e7c9a3"></circle>
        <path d="M118 57 Q120 35 150 31 Q180 35 182 57 L191 63 Q150 51 109 63 Z" fill="#16241d"></path>
        <path d="M145 31 Q147 18 150 15 Q153 18 155 31" fill="none" stroke="#16241d" stroke-width="4" stroke-linecap="round"></path>
        <path d="M123 61 Q150 53 177 61" fill="none" stroke="#536b5c" stroke-width="2"></path>
        <rect x="137" y="96" width="26" height="22" rx="7" fill="#dcb891"></rect>
        <path d="M150 108 C110 112 81 131 64 166 L46 281 Q100 316 150 316 Q200 316 254 281 L236 166 C219 131 190 112 150 108 Z" fill="url(#exRobeGlow)"></path>
        <path d="M150 108 C110 112 81 131 64 166 L69 291 Q110 310 150 314 Z" fill="${esc(rank.robe)}" opacity=".42"></path>
        <path d="M150 108 C190 112 219 131 236 166 L231 291 Q190 310 150 314 Z" fill="${esc(rank.robeDark)}" opacity=".26"></path>
        <path d="M133 107 L150 146 L167 107 L176 113 L150 164 L124 113 Z" fill="#f4e8d3"></path>
        <path d="M146 148 L150 156 L154 148 L152 210 L148 210 Z" fill="rgba(29,26,20,.18)"></path>
        <path d="M108 123 Q91 142 81 170" fill="none" stroke="rgba(255,255,255,.2)" stroke-width="2"></path>
        <path d="M66 207 Q150 223 234 207 L235 231 Q150 248 65 231 Z" fill="#2c251e"></path>
        <path d="M68 213 Q150 229 232 213" fill="none" stroke="${beltColor}" stroke-width="3" opacity=".75"></path>
        <g fill="${beltColor}">
          <rect x="95" y="221" width="16" height="10" rx="2" transform="rotate(5 103 226)"></rect>
          <rect x="121" y="225" width="16" height="10" rx="2" transform="rotate(5 129 230)"></rect>
          <rect x="193" y="225" width="16" height="10" rx="2" transform="rotate(-5 201 230)"></rect>
          <rect x="219" y="221" width="16" height="10" rx="2" transform="rotate(-5 227 226)"></rect>
        </g>
        <rect x="146" y="221" width="30" height="20" rx="4" fill="${beltColor}" stroke="${beltDark}" stroke-width="1.5"></rect>
        <circle cx="161" cy="231" r="4.2" fill="#f3e6cf" opacity=".76"></circle>
        <path d="M56 295 Q150 329 244 295" fill="none" stroke="rgba(255,255,255,.25)" stroke-width="2"></path>
        <path d="M150 166 L150 206" fill="none" stroke="rgba(29,26,20,.14)" stroke-width="1.5"></path>
      </svg>
      <figcaption>袍色与革带示意｜只画上元元年八月这一张服色切片</figcaption>
    </figure>`;
  }
  function dressHTML() {
    if (!dressRanks.length) return empty('服色数据暂缺。');
    const rank = dressRanks.find((r) => r.id === dressOrder[state.dress.pos]) || dressRanks[0];
    const chosen = state.dress.chosen;
    const done = chosen !== null;
    const ok = chosen === rank.id;
    const options = dressRanks.map((r) => {
      const cls = `ex-answer${done && r.id === rank.id ? ' is-right' : ''}${done && r.id === chosen && r.id !== rank.id ? ' is-wrong' : ''}`;
      return `<button class="${cls}" type="button" data-ex-answer="${esc(r.id)}"${done ? ' disabled' : ''}>${esc(r.label)}</button>`;
    }).join('');
    const feedback = done ? `<div class="ex-feedback ${ok ? 'is-good' : 'is-bad'}" role="status">
        <strong>${ok ? '答对了' : '再看一眼：' + esc(rank.label)}</strong>
        <p>${esc(rank.color)}袍 · ${esc(rank.belt)}</p>
      </div>
      <blockquote class="ex-quote">${esc((D.citations['ys45-fuse'] || {}).quote || '')}</blockquote>
      <p class="ex-note">这张表是上元元年（674）八月的切片；十年后文明元年，八品以下又改了服色。制度会改，所以读颜色也要先问是哪一年。</p>
      <div class="ex-cites"><button class="j-cite ex-cite" type="button" data-cite="ys45-fuse">据 ·《旧唐书·舆服志》</button><button class="j-cite ex-cite" type="button" data-cite="ys45-wenming">据 · 文明元年改色</button></div>
      <div class="ex-actions"><button class="ex-next" type="button" data-ex-dress-next>${state.dress.pos === dressOrder.length - 1 ? '再看一轮 →' : '下一题 →'}</button></div>` : '';
    return `${head('03 / 服色 · 上元元年八月令', '看图识品级', '只看这一身袍色与革带，从七档服色里选出品级。凭据是《旧唐书·舆服志》所载上元元年八月令。')}
      <p class="ex-count">第 ${state.dress.pos + 1} / ${dressOrder.length} 题 · 已答 ${state.dress.answered} 题，答对 ${state.dress.correct} 题</p>
      <div class="ex-dress">
        ${dressFigure(rank)}
        <div class="ex-dress__ask">
          <p class="ex-kicker">这一身，是哪一品？</p>
          <h4 class="ex-title ex-title--question" data-ex-focus tabindex="-1">袍色与革带，先看哪一处？</h4>
          <p class="ex-desc">选一个品级。作答后才会摊开答案与出处；回答错了也可以再来。</p>
          <div class="ex-answers" role="group" aria-label="品级选项">${options}</div>
          ${feedback}
        </div>
      </div>`;
  }

  /* ---------- 04 · 史典古籍 ---------- */
  function libraryFiltered() {
    const q = norm(state.library.q);
    return D.library.filter((b) => {
      if (state.library.cat !== 'all' && b.category !== state.library.cat) return false;
      if (!q) return true;
      return norm([b.book, b.section, b.category, b.hook, b.quote, b.gloss, b.use, ...(b.cites || [])].join(' ')).includes(q);
    });
  }
  function libraryHTML() {
    const cats = [...new Set(D.library.map((b) => b.category))];
    const items = libraryFiltered();
    const cur = items.find((b) => b.id === state.library.id) || items[0] || null;
    if (cur) state.library.id = cur.id;
    const chips = chip('全部', 'data-ex-lib-cat', 'all', state.library.cat === 'all') + cats.map((c) => chip(c, 'data-ex-lib-cat', c, c === state.library.cat)).join('');
    const list = items.map((b) => `<button class="ex-item${cur && b.id === cur.id ? ' is-active' : ''}" type="button" data-ex-lib="${esc(b.id)}" aria-pressed="${cur && b.id === cur.id ? 'true' : 'false'}">
        <strong>${esc(b.hook)}</strong><span>${esc(b.book)} · ${esc(b.category)}</span>
      </button>`).join('');
    let detail = empty('没有找到。换个关键词，或把类别拨回“全部”。');
    if (cur) {
      detail = `<article class="ex-entry">
        <p class="ex-kicker">${esc(cur.category)} · ${esc(cur.book)}</p>
        <h4 class="ex-title" data-ex-focus tabindex="-1">${esc(cur.hook)}</h4>
        <p class="ex-tagline">${esc(cur.book)} · ${esc(cur.section)}</p>
        <blockquote class="ex-quote">${esc(cur.quote)}</blockquote>
        <p class="ex-desc"><span class="ex-label">读法</span>${esc(cur.gloss)}</p>
        <p class="ex-note"><span class="ex-label">怎么用</span>${esc(cur.use)}</p>
        ${citeRow(cur.cites)}
      </article>`;
    }
    return `${head('04 / 古籍 · 六书十四篇', '史典古籍', '不是一整本书丢给你，而是一句一句摊开：原句、书名、卷次、读法、用在哪里。搜“驿”“青衫”或“七十里”试试。')}
      <div class="ex-toolbar">
        <label class="ex-search"><span class="j-sr">搜索史典古籍中的句子</span><input id="exLibSearch" type="search" value="${esc(state.library.q)}" placeholder="搜：驿站、品级、青衫、马日七十里……" autocomplete="off"></label>
      </div>
      <div class="ex-chips" role="group" aria-label="按史料类别筛选">${chips}</div>
      <p class="ex-count">${items.length} / ${D.library.length} 篇</p>
      <div class="ex-list-layout">
        <div class="ex-list" role="list" aria-label="古籍选读">${list}</div>
        <div class="ex-list-layout__detail">${detail}</div>
      </div>`;
  }

  /* ---------- 05 · 灯下长读 ---------- */
  function longreadHTML() {
    const items = D.longread;
    const item = items.find((x) => x.id === state.longread.id) || items[0];
    const list = items.map((x, i) => `<button class="ex-longbtn${x.id === item.id ? ' is-active' : ''}" type="button" data-ex-longread="${esc(x.id)}" aria-pressed="${x.id === item.id ? 'true' : 'false'}">
      <span class="ex-longbtn__no">0${i + 1}</span><span>${esc(x.title)}</span>
    </button>`).join('');
    const blocks = item.blocks.map((b) => `<section class="ex-block"><h5>${esc(b.h)}</h5><p>${esc(b.p)}</p></section>`).join('');
    const notes = (item.notes || []).map((n, i) => `<details class="ex-longnote">
      <summary><span>按 ${String(i + 1).padStart(2, '0')}</span>${esc(n.title)}<b aria-hidden="true">＋</b></summary>
      <div class="ex-longnote__body"><p>${esc(n.text)}</p>${citeRow(n.cites)}</div>
    </details>`).join('');
    return `${head('05 / 长读 · 五则', '灯下长读', '“青衫”为什么不能当九品官服？“七十里”是谁的七十里？把诗、制度和自述并排摊开，有些熟话会自己松动。')}
      <div class="ex-longayout">
        <div class="ex-longlist" role="list" aria-label="长读篇目">${list}</div>
        <article class="ex-longreader">
          <p class="ex-kicker">${esc(item.kicker)}</p>
          <h4 class="ex-title ex-title--question" data-ex-focus tabindex="-1">${esc(item.title)}</h4>
          <p class="ex-longreader__lead">${esc(item.lead)}</p>
          ${blocks}
          <p class="ex-longreader__concl">${esc(item.conclusion)}</p>
          <div class="ex-longnotes">${notes}</div>
          ${citeRow(item.cites)}
        </article>
      </div>`;
  }

  /* ---------- 06 · 拆衔台 ---------- */
  function titlelabHTML() {
    const items = D.titleLab;
    const cur = items.find((x) => x.id === state.titlelab.id) || items[0];
    const list = items.map((x) => `<button class="ex-titlebtn${x.id === cur.id ? ' is-active' : ''}" type="button" data-ex-title="${esc(x.id)}" aria-pressed="${x.id === cur.id ? 'true' : 'false'}">
      <span class="ex-titlebtn__tag">${esc(x.tag)}</span><strong>${esc(x.name)}</strong><small>${esc(x.tier)}</small>
    </button>`).join('');
    return `${head('06 / 官制 · 拆开一个官衔', '拆衔台', '中书舍人、翰林学士、同中书门下平章事，听起来都是“大官”。拆开本官、职名与差遣，才知道它们不是同一回事。')}
      <div class="ex-titlegrid" role="group" aria-label="官衔拆解">${list}</div>
      <article class="ex-titleentry">
        <p class="ex-kicker">${esc(cur.tag)} · ${esc(cur.tier)}</p>
        <h4 class="ex-title ex-title--question" data-ex-focus tabindex="-1">${esc(cur.name)}</h4>
        <p class="ex-hook">${esc(cur.summary)}</p>
        <p class="ex-desc">${esc(cur.detail)}</p>
        ${citeRow(cur.cites)}
      </article>`;
  }

  const RENDER = { career: careerHTML, glossary: glossaryHTML, dress: dressHTML, library: libraryHTML, longread: longreadHTML, titlelab: titlelabHTML };

  /* ---------- render & focus ---------- */
  let catsHTML = '';
  function renderCats() {
    const html = CATS.map((c) => `<button id="exCat-${c.id}" class="ex-cat${state.cat === c.id ? ' is-active' : ''}" type="button" data-explore="${c.id}" aria-pressed="${state.cat === c.id ? 'true' : 'false'}" aria-controls="exPanel">
      <span class="ex-cat__no">${c.no}</span><span class="ex-cat__kicker">${c.kicker}</span><span class="ex-cat__name">${c.name}</span><span class="ex-cat__meta">${c.meta}</span><span class="ex-cat__hook">${c.hook}</span>
    </button>`).join('');
    if (html !== catsHTML) { catsEl.innerHTML = html; catsHTML = html; }
  }
  function renderExplore(options) {
    options = options || {};
    const active = document.activeElement;
    const focusId = options.focusId || (active && root.contains(active) ? active.id : '');
    const sel = active && typeof active.selectionStart === 'number' ? active.selectionStart : null;
    renderCats();
    panel.innerHTML = (RENDER[state.cat] || careerHTML)();
    if (options.focusPanel) {
      const target = panel.querySelector('[data-ex-focus]');
      if (target) target.focus({ preventScroll: true });
    } else if (focusId) {
      const target = document.getElementById(focusId);
      if (target) {
        target.focus({ preventScroll: true });
        if (sel !== null && typeof target.setSelectionRange === 'function') {
          try { target.setSelectionRange(sel, sel); } catch (e) {}
        }
      }
    }
    if (options.animate && !window.matchMedia('(prefers-reduced-motion: reduce)').matches && panel.animate) {
      panel.animate([{ opacity: 0.25, transform: 'translateY(8px)' }, { opacity: 1, transform: 'translateY(0)' }], { duration: 280, easing: 'cubic-bezier(.2,.7,.2,1)' });
    }
  }

  function setCategory(id) {
    if (!RENDER[id] || state.cat === id) return;
    state.cat = id;
    renderExplore({ animate: true });
    if (window.matchMedia('(max-width: 900px)').matches) {
      const top = panel.getBoundingClientRect().top + window.scrollY - 86;
      if (panel.getBoundingClientRect().top > window.innerHeight * 0.7) window.scrollTo({ top: top, behavior: 'smooth' });
    }
  }

  /* ---------- events ---------- */
  root.addEventListener('click', (e) => {
    const cat = e.target.closest('[data-explore]');
    if (cat) { setCategory(cat.getAttribute('data-explore')); return; }

    const cg = e.target.closest('[data-ex-career-group]');
    if (cg) {
      state.career.group = cg.getAttribute('data-ex-career-group');
      const vis = state.career.group === 'all' ? D.career.events : D.career.events.filter((ev) => ev.group === state.career.group);
      state.career.index = D.career.events.indexOf(vis[0]);
      renderExplore({ focusPanel: true });
      return;
    }
    const ev = e.target.closest('[data-ex-event]');
    if (ev) { state.career.index = Number(ev.getAttribute('data-ex-event')); renderExplore({ focusPanel: true }); return; }

    const gc = e.target.closest('[data-ex-gloss-cat]');
    if (gc) { state.glossary.cat = gc.getAttribute('data-ex-gloss-cat'); renderExplore({ focusId: 'exGlossSearch' }); return; }
    const gi = e.target.closest('[data-ex-gloss]');
    if (gi) { state.glossary.id = gi.getAttribute('data-ex-gloss'); renderExplore({ focusPanel: true }); return; }

    const lc = e.target.closest('[data-ex-lib-cat]');
    if (lc) { state.library.cat = lc.getAttribute('data-ex-lib-cat'); renderExplore({ focusId: 'exLibSearch' }); return; }
    const li = e.target.closest('[data-ex-lib]');
    if (li) { state.library.id = li.getAttribute('data-ex-lib'); renderExplore({ focusPanel: true }); return; }

    const ans = e.target.closest('[data-ex-answer]');
    if (ans) {
      if (state.dress.chosen !== null) return;
      const rank = dressRanks.find((r) => r.id === dressOrder[state.dress.pos]);
      const chosen = ans.getAttribute('data-ex-answer');
      state.dress.chosen = chosen;
      state.dress.answered += 1;
      if (rank && chosen === rank.id) state.dress.correct += 1;
      renderExplore();
      return;
    }
    if (e.target.closest('[data-ex-dress-next]')) {
      state.dress.pos = (state.dress.pos + 1) % dressOrder.length;
      state.dress.chosen = null;
      renderExplore({ focusPanel: true });
      return;
    }

    const lr = e.target.closest('[data-ex-longread]');
    if (lr) { state.longread.id = lr.getAttribute('data-ex-longread'); renderExplore({ focusPanel: true }); return; }
    const tl = e.target.closest('[data-ex-title]');
    if (tl) { state.titlelab.id = tl.getAttribute('data-ex-title'); renderExplore({ focusPanel: true }); return; }

    /* details/summary open is native; no state needed */
  });

  root.addEventListener('input', (e) => {
    if (e.target.id === 'exGlossSearch') { if (e.isComposing) return; state.glossary.q = e.target.value; renderExplore(); }
    else if (e.target.id === 'exLibSearch') { if (e.isComposing) return; state.library.q = e.target.value; renderExplore(); }
  });
  root.addEventListener('compositionend', (e) => {
    if (e.target.id === 'exGlossSearch') { state.glossary.q = e.target.value; renderExplore(); }
    else if (e.target.id === 'exLibSearch') { state.library.q = e.target.value; renderExplore(); }
  });

  renderExplore();
})();
