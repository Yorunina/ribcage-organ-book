'use strict';

const state = {
  organs: [], scores: {}, cavities: [], invTypes: {}, slotTypes: {}, events: {}, bonds: [], bondTags: new Map(),
  atlas: { cols: 20, rows: 16, map: {} },
  organById: new Map(),
  filters: { q: '', group: '', rank: '', event: '', score: '' },
  cavityId: 'kubejs:player_17',
  build: {}, rolls: {},
  selected: null,
  pickSlot: null,
  slotSel: null,
};

const DATA_V = '37';
const GROUPS = {
  nature: '自然', ender: '末影', nether: '下界', factory: '工厂', machine: '机械',
  magic: '魔法', food: '食物', infected: '感染', plants: '植物', relics: '遗物',
  rose: '玫瑰', legend: '传说', misc: '其它',
};
const MC_COLORS = {
  '0': '#000', '1': '#0000aa', '2': '#00aa00', '3': '#00aaaa', '4': '#aa0000',
  '5': '#aa00aa', '6': '#ffaa00', '7': '#aaaaaa', '8': '#555555', '9': '#5555ff',
  a: '#55ff55', b: '#55ffff', c: '#ff5555', d: '#ff55ff', e: '#ffff55', f: '#ffffff',
};

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const round = (v) => Math.round(v * 100) / 100;

function colorize(text) {
  const out = [];
  let style = {};
  const push = (str) => {
    if (!str) return;
    const css = [];
    if (style.color) css.push(`color:${style.color}`);
    if (style.bold) css.push('font-weight:600');
    if (style.italic) css.push('font-style:italic');
    out.push(css.length ? `<span style="${css.join(';')}">${esc(str)}</span>` : esc(str));
  };
  const re = /§([0-9a-fklmnor])/gi;
  let last = 0, m;
  while ((m = re.exec(text))) {
    push(text.slice(last, m.index));
    const c = m[1].toLowerCase();
    if (MC_COLORS[c]) style = { color: MC_COLORS[c] };
    else if (c === 'l') style = { ...style, bold: true };
    else if (c === 'o') style = { ...style, italic: true };
    else if (c === 'r') style = {};
    last = m.index + 2;
  }
  push(text.slice(last));
  return out.join('');
}

function icon(id, size) {
  if (Special.is(id)) return `<img class="ico direct-ico direct-raw" src="./icons/items/${id.kind}.png" width="${size}" height="${size}" alt="">`;
  const organ = state.organById.get(id);
  if (organ?.previewImage) return `<img class="ico direct-ico direct-${organ.textureMode}" src="${organ.previewImage}" width="${size}" height="${size}" alt="">`;
  const direct = organ?.textureUrl || organ?.texture;
  if (direct) {
    const mode = organ?.textureMode || 'raw';
    return `<img class="ico direct-ico direct-${mode}" src="./${esc(direct)}?v=${DATA_V}" width="${size}" height="${size}" alt="">`;
  }
  const pos = state.atlas.map[id];
  if (!pos) return `<i class="ico" style="width:${size}px;height:${size}px"></i>`;
  const scale = state.atlas.cols * size;
  return `<i class="ico" style="width:${size}px;height:${size}px;` +
    `background-size:${scale}px auto;background-position:${-pos[0] * size}px ${-pos[1] * size}px"></i>`;
}

/* ---------- boot ---------- */
async function boot() {
  const load = (f) => fetch(`./data/${f}?v=${DATA_V}`, { cache: 'no-cache' }).then((r) => r.json());
  const [organs, scores, cavities, invTypes, slotTypes, events, bonds, atlas, guides] = await Promise.all([
    load('organs.json'), load('scores.json'), load('cavities.json'),
    load('inventory_types.json'), load('slot_types.json'), load('events.json'), load('bonds.json'), load('atlas.json'), load('guides.json'),
  ]);
  Object.assign(state, { atlas, scores, cavities, invTypes, slotTypes });
  indexCatalog(organs,bonds,events);
  PreviewAccess.init(load);
  Guides.init(guides);
  initCodex();
  initBuilder();
  initBonds();
  initShell();
  initNavigation();
}

function indexCatalog(organs,bonds,events) {
  Object.assign(state,{organs,bonds,events});
  state.organById = new Map(organs.map(o=>[o.id,o]));
  state.bondTags = new Map();
  for (const b of bonds) for (const id of b.organs) {
    if (!state.bondTags.has(id)) state.bondTags.set(id, new Set());
    state.bondTags.get(id).add(b.tag);
  }
}

let optic;
const views = ['home', 'codex', 'builder', 'bonds', 'guides'];

function showView(view, animate = true) {
  const route = view;
  if (view.startsWith('guides/')) view = 'guides';
  const current = $('.view.active');
  const home = view === 'home';
  const from = $('#optic').getBoundingClientRect();
  if ($('#picker').open) closePicker();
  if ($('#itemDialog').open) $('#itemDialog').close();
  if ($('#rollDialog').open) $('#rollDialog').close();
  $('#refine').hidePopover?.();
  closeDrawers();
  $$('.tab').forEach((t) => t.setAttribute('aria-selected', String(t.dataset.view === view)));
  $$('.view').forEach((v) => v.classList.toggle('active', v.id === `view-${view}`));
  window.scrollTo(0, 0);
  $('#guideNotice').hidden = true;
  if (view === 'guides') Guides.show(route);
  if (view === 'builder') fitBoard();
  if (!current || home !== (current.id === 'view-home')) {
    optic.dock(home ? $('#homeEye') : $('#brandIcon'), animate, from);
  }
  document.title = home ? 'RibCage Organ Book' : `${$('.tab[aria-selected=true]').textContent} · RibCage Organ Book`;
}

function navigate(view) {
  if (location.hash !== `#${view}`) history.pushState(null, '', `#${view}`);
  showView(view);
}

function openOrgan(id) {
  navigate('codex');
  if (!$('#grid .card[data-id="' + id + '"]')) $('#resetFilters').click();
  showDetail(id);
  $('#grid .sel')?.scrollIntoView({ block: 'center' });
}

function initNavigation() {
  optic = createOptic($('#optic'));
  const descriptions = {
    '#codex': `${state.organs.length} 个器官`,
    '#builder': `${Object.keys(state.invTypes).length} 种布局`,
    '#bonds': `${state.bonds.length} 组羁绊`,
    '#guides': `${state.guides.length} 篇攻略`,
  };
  $$('.portals a').forEach((link) => {
    link.querySelector('small').textContent = descriptions[link.hash];
    link.addEventListener('focus', () => {
      const box = link.getBoundingClientRect();
      optic.aimAt(box.left + box.width / 2, box.top + box.height / 2);
    });
  });
  $$('.portals a, .brand').forEach((link) => link.addEventListener('click', (e) => {
    if (e.ctrlKey || e.shiftKey || e.metaKey || e.altKey) return;
    e.preventDefault();
    navigate(link.hash.slice(1));
  }));
  $$('.tab').forEach((t) => t.addEventListener('click', () => navigate(t.dataset.view)));
  const eye = $('#homeEye');
  let press;
  eye.disabled = false;
  const isTap = (e) => press && e.pointerId === press.id && Math.hypot(e.clientX - press.x, e.clientY - press.y) <= 8;
  eye.addEventListener('pointerdown', (e) => {
    if (e.isPrimary && e.button === 0) press = { id: e.pointerId, x: e.clientX, y: e.clientY };
  });
  eye.addEventListener('pointermove', (e) => {
    if (e.isPrimary && !isTap(e)) press = null;
  });
  eye.addEventListener('pointercancel', () => { press = null; });
  eye.addEventListener('pointerup', (e) => {
    if (!e.isPrimary) return;
    if (isTap(e)) optic.tap();
    press = null;
  });
  eye.addEventListener('click', (e) => {
    if (e.detail === 0) optic.tap();
  });
  document.body.classList.remove('loading');
  window.addEventListener('hashchange', () => restoreView(true));
  restoreView(false);
}

/* ---------- shell / drawers ---------- */
function closeDrawers() {
  $('#detail').classList.remove('open');
  $('#filters').classList.remove('open');
  $('#groupToggle').setAttribute('aria-expanded', 'false');
  $('#scrim').classList.remove('on');
}

function initShell() {
  $('#scrim').addEventListener('click', closeDrawers);
  $('#groupClose').addEventListener('click', closeDrawers);
  $('#groupToggle').addEventListener('click', () => {
    $('#filters').classList.add('open');
    $('#groupToggle').setAttribute('aria-expanded', 'true');
    $('#scrim').classList.add('on');
    $('#groupClose').focus();
  });
  compactDetail.addEventListener('change', () => {
    closeDrawers();
    if (!compactDetail.matches && !state.selected) renderGrid();
  });
  window.matchMedia('(max-width:860px)').addEventListener('change', closeDrawers);
  initTooltip();
  document.addEventListener('keydown', (e) => {
    if ($('#devDialog').open) return;
    if (e.key === '/' && document.activeElement !== $('#q') && $('#view-codex').classList.contains('active')) {
      e.preventDefault();
      closeDrawers();
      $('#refine').hidePopover();
      $('#q').focus();
    }
    if (e.key === 'Escape') closeDrawers();
  });
}

function initTooltip() {
  const tip = document.createElement('div');
  tip.className = 'tip';
  document.body.appendChild(tip);

  const show = (term) => {
    const text = term.dataset.tip;
    if (!text) return;
    tip.innerHTML = text.split('\n').map(colorize).join('<br>');
    tip.classList.add('on');
    const r = term.getBoundingClientRect();
    const box = tip.getBoundingClientRect();
    let left = r.left;
    if (left + box.width > window.innerWidth - 12) left = window.innerWidth - box.width - 12;
    let top = r.top - box.height - 8;
    if (top < 64) top = r.bottom + 8;
    tip.style.left = `${Math.max(12, left)}px`;
    tip.style.top = `${top}px`;
  };
  const hide = () => tip.classList.remove('on');

  document.addEventListener('mouseover', (e) => {
    const term = e.target.closest?.('.hover-term, .slot-tip');
    if (term) show(term); else hide();
  });
  document.addEventListener('focusin', (e) => {
    const term = e.target.closest?.('.hover-term, .slot-tip');
    if (term) show(term); else hide();
  });
  document.addEventListener('scroll', hide, true);
  $('#detail').addEventListener('scroll', hide);
}

/* ---------- codex ---------- */
const compactDetail = window.matchMedia('(max-width:1180px)');
const groupIcons = {
  nature: 'fox_tail', ender: 'ender_eye', nether: 'blaze_spine', factory: 'brass_funnel',
  machine: 'burning_heart', magic: 'soul_wing', food: 'baguette_bone', infected: 'rotten_heart',
  plants: 'vita_sunflower', relics: 'ancient_eternal_cold_crystal', rose: 'rose_quartz_heart', legend: 'prismarine_crown',
};

function renderCodexFilters() {
  const groups = [...new Set(state.organs.map((o) => o.group))].sort(
    (a, b) => (Object.keys(GROUPS).indexOf(a) + 1 || 99) - (Object.keys(GROUPS).indexOf(b) + 1 || 99) || a.localeCompare(b));
  $('#groups').innerHTML = ['', ...groups].map((g) => {
    const members = g ? state.organs.filter((o) => o.group === g) : state.organs;
    const item = members.find((o) => o.path === groupIcons[g]) || members[0];
    const mark = g ? icon(item.id, 28) : '<span class="all-mark" aria-hidden="true"></span>';
    return `<button class="chip" data-g="${esc(g)}" aria-pressed="${!g}">${mark}<span>${esc(GROUPS[g] || g || '全部器官')}</span><small>${members.length}</small></button>`;
  }).join('');

  const ranks = [...new Set(state.organs.filter(o=>!o.rollKeys).map((o) => o.rank))].sort((a, b) => a - b);
  $('#ranks').innerHTML = ranks.map((r) =>
    `<button class="chip" data-r="${r}" aria-pressed="false">R${r}</button>`).join('');

  const evs = Object.entries(state.events).sort((a, b) => b[1].organs.length - a[1].organs.length);
  $('#eventFilter').innerHTML = '<option value="">全部事件</option>' +
    evs.map(([k, v]) => `<option value="${k}">${esc(v.name)} · ${v.organs.length}</option>`).join('');

  const scoreIds = [...new Set(state.organs.flatMap((o) => o.rollKeys || Object.keys(o.scores)))].sort();
  $('#scoreFilter').innerHTML = '<option value="">全部属性</option>' +
    scoreIds.map((s) => `<option value="${s}">${esc(state.scores[s]?.name || s)}</option>`).join('');

}

function initCodex() {
  renderCodexFilters();
  $('#groups').addEventListener('click', (e) => {
    const target = e.target.closest('[data-g]');
    if (!target) return;
    PreviewAccess.setFilter(false);
    state.filters.group = target.dataset.g;
    closeDrawers();
    renderGrid();
  });
  $('#ranks').addEventListener('click', (e) => {
    const target = e.target.closest('[data-r]');
    if (!target) return;
    state.filters.rank = state.filters.rank === target.dataset.r ? '' : target.dataset.r;
    renderGrid();
  });

  $('#eventFilter').addEventListener('change', (e) => { state.filters.event = e.target.value; renderGrid(); });
  $('#scoreFilter').addEventListener('change', (e) => { state.filters.score = e.target.value; renderGrid(); });
  $('#q').addEventListener('input', (e) => { state.filters.q = e.target.value.trim().toLowerCase(); renderGrid(); });

  $('#resetFilters').addEventListener('click', () => {
    PreviewAccess.setFilter(false);
    state.filters = { q: '', group: '', rank: '', event: '', score: '' };
    $('#q').value = '';
    $('#eventFilter').value = '';
    $('#scoreFilter').value = '';
    renderGrid();
  });

  $('#grid').addEventListener('click', (e) => {
    const c = e.target.closest('.card');
    if (c) showDetail(c.dataset.id);
    if (e.target.closest('.reset-empty')) $('#resetFilters').click();
  });

  renderGrid();
}

function matched() {
  const f = state.filters;
  return [...state.organs].filter((o) => {
    if (PreviewAccess.only && !o.preview) return false;
    if (f.group && o.group !== f.group) return false;
    if (f.rank !== '' && String(o.rank) !== f.rank) return false;
    if (f.event && !o.events.some((e) => e.event === f.event)) return false;
    if (f.score && !(f.score in o.scores) && !o.rollKeys?.includes(f.score)) return false;
    if (f.q) {
      const hay = (o.name + ' ' + o.id + ' ' + o.effects.join(' ') + ' ' + o.flavor.join(' ')).toLowerCase();
      if (!hay.includes(f.q)) return false;
    }
    return true;
  }).sort((a, b) => b.rank - a.rank || a.name.localeCompare(b.name, 'zh-CN'));
}

function renderGrid() {
  const list = matched();
  const { group, rank, event, score } = state.filters;
  const active = [rank, event, score].filter(Boolean).length;
  $$('#groups .chip').forEach((c) => c.setAttribute('aria-pressed', String(c.dataset.g === group)));
  $$('#ranks .chip').forEach((c) => c.setAttribute('aria-pressed', String(c.dataset.r === rank)));
  $('#filterLabel').textContent = active ? `筛选 · ${active}` : '筛选';
  $('#groupToggle').textContent = GROUPS[group] || '分类';
  $('#count').textContent = list.length;
  if (!list.some((o) => o.id === state.selected)) {
    state.selected = null;
    $('#detail').classList.remove('has-sel');
  }
  window.scrollTo(0, 0);
  if (!list.length) {
    $('#grid').innerHTML = '<p class="hint">没有匹配的器官，试试放宽筛选条件。</p><button class="btn reset-empty">重置筛选</button>';
    return;
  }

  const groups = new Map();
  list.forEach((o) => {
    if (!groups.has(o.group)) groups.set(o.group, []);
    groups.get(o.group).push(o);
  });
  const order = [...groups.entries()].sort((a, b) => b[1].length - a[1].length
    || (GROUPS[a[0]] || a[0]).localeCompare(GROUPS[b[0]] || b[0], 'zh-CN'));

  $('#grid').innerHTML = order.map(([group, items]) => `
    <section class="group-block">
      <div class="group-head">
        <h3>${GROUPS[group] || group}</h3>
        <span class="group-count">${items.length}</span>
      </div>
      <div class="cardgrid">${items.map((o) => `
        <button class="card rank-${o.rank} ${o.preview ? 'new-organ' : ''} ${o.id === state.selected ? 'sel' : ''}" data-id="${o.id}" aria-pressed="${o.id === state.selected}">
          <span class="card-art">${icon(o.id, 64)}</span>
          <span class="card-body">
            <span class="n">${esc(o.name)}</span>
            <span class="g"><i class="rank-dot"></i>${o.rollKeys ? '可填数值' : 'R'+o.rank}</span>
          </span>
        </button>`).join('')}</div>
    </section>`).join('');
  if (!compactDetail.matches && !state.selected) showDetail(order[0][1][0].id);
}

/* ---------- detail ---------- */
function showDetail(id) {
  const o = state.organById.get(id);
  if (!o) return;
  state.selected = id;
  $$('#grid .card').forEach((c) => {
    c.classList.toggle('sel', c.dataset.id === id);
    c.setAttribute('aria-pressed', String(c.dataset.id === id));
  });

  const scoreRows = o.rollKeys ? `<p class="hint">${esc(Cultured.explain(o))}</p>` : Object.entries(o.scores).map(([k, v]) => {
    const s = state.scores[k] || {};
    return `<div class="score-row"><span title="${esc(s.desc || '')}">${esc(s.name || k)}</span><b>${v > 0 ? '+' : ''}${v}</b></div>`;
  }).join('');

  const effects = Special.effects(o);
  const evTags = o.events.map((e) =>
    `<span class="tag">${esc(state.events[e.event]?.name || e.event)}${e.mode === 'only' ? ' · 仅' : ''}</span>`).join('');
  const activation = (o.activationEffects || []).map((entry) =>
    `<p class="mc-line activation-line">${renderRich(entry.text)}</p>`).join('');

  $('#detailBody').innerHTML = `
    <div class="d-head">
      <button class="d-close" id="detailClose" aria-label="关闭">✕</button>
      <div class="d-title">
        ${icon(o.id, 64)}
        <div>
          <h2 class="d-name">${esc(o.name)}</h2>
          <div class="d-id">${esc(o.id)}</div>
        </div>
      </div>
      <div class="d-tags">${o.preview ? '<span class="tag">开发中</span>' : ''}
        <span class="tag r${o.rank}">${o.rollKeys ? '可填数值' : 'R'+o.rank}</span>
        <span class="tag">${GROUPS[o.group] || o.group}</span>
        ${o.canSpawn ? '<span class="tag">可自然刷出</span>' : ''}
      </div>
    </div>
    ${o.flavor.length ? `<section class="d-sec"><h4>描述</h4>${o.flavor.map((t) => `<p class="d-flavor">${colorize(t)}</p>`).join('')}</section>` : ''}
    ${effects.length ? `<section class="d-sec"><h4>特殊效果</h4>${effects.map((t) => `<p class="mc-line">${colorize(t)}</p>`).join('')}</section>` : ''}
    ${activation ? `<section class="d-sec"><h4>槽位激活效果</h4>${activation}</section>` : ''}
    ${o.slotEffects?.length ? `<section class="d-sec"><h4>槽位效果</h4>${o.slotEffects.map((t) => `<p class="slot-fx">${esc(t)}</p>`).join('')}</section>` : ''}
    ${scoreRows ? `<section class="d-sec"><h4>基础属性</h4>${scoreRows}</section>` : ''}
    ${o.obtain ? `<section class="d-sec"><h4>获取方式</h4><p class="d-obtain">${colorize(o.obtain)}</p></section>` : ''}
    ${evTags ? `<section class="d-sec"><h4>触发事件</h4><div class="event-chips">${evTags}</div></section>` : ''}
  `;
  $('#detailClose')?.addEventListener('click', () => {
    $('#detail').classList.remove('open');
    $('#scrim').classList.remove('on');
  });
  $('#detail').classList.add('has-sel');
  $('#detail').scrollTop = 0;

  if (compactDetail.matches) {
    $('#detail').classList.add('open');
    $('#scrim').classList.add('on');
  }
}

function renderRich(text) {
  return colorize(text).replace(/\[\[([^|]+)\|([^\]]*)\]\]/g, (_, label, details) => {
    const plain = details.replace(/\\n/g, '\n');
    return `<span class="hover-term" tabindex="0" data-tip="${esc(plain)}">${esc(label)}</span>`;
  });
}

/* ---------- bonds ---------- */
function renderBondList() {
  const nav = $('#bondNav');
  const all = `<button class="chip" aria-pressed="true" data-index="-1"><span class="all-mark" aria-hidden="true"></span>全部羁绊<small>${state.bonds.length}</small></button>`;
  nav.innerHTML = all + state.bonds.map((b, i) =>
    `<button class="chip" data-index="${i}" aria-pressed="false">${icon(b.organs[0], 28)}${esc(b.name)}<small>${b.organs.length}</small></button>`).join('');
  $('#bonds').classList.remove('single');
  $('#bondCount').textContent = '按装入件数计算，同名器官可叠加，容器槽不计入';
  $('#bonds').innerHTML = state.bonds.map((b) => {
    const steps = b.thresholds.length
      ? b.thresholds.map((t) =>
          `<li><span class="step-n">${t.count} 件</span><span class="step-t">${esc(t.text.replace(/^（\d+）/, ''))}</span></li>`).join('')
      : '<li><span class="step-t muted">该羁绊暂无文字说明</span></li>';
    const organs = b.organs.map((id) =>
      `<button class="bond-organ" data-id="${id}" title="${esc(state.organById.get(id)?.name || id)}">${icon(id, 28)}<span>${esc(state.organById.get(id)?.name || id)}</span></button>`).join('');
    return `<article class="bond">
      <div class="bond-head">
        <h3>${esc(b.name)}</h3>
        <span class="bond-tag">${esc(b.tag)}</span>
        <span class="bond-count">${b.organs.length} 种</span>
      </div>
      <div class="bond-events">触发：${b.events.map(esc).join(' · ')}</div>
      <ul class="bond-steps">${steps}</ul>
      <div class="bond-organs">${organs}</div>
    </article>`;
  }).join('');

}

function initBonds() {
  renderBondList();
  const nav = $('#bondNav');
  nav.addEventListener('click', (e) => {
    const button = e.target.closest('[data-index]');
    if (!button) return;
    const index = Number(button.dataset.index);
    $$('#bondNav button').forEach((b) => b.setAttribute('aria-pressed', String(b === button)));
    $('#bonds').classList.toggle('single', index >= 0);
    $$('#bonds .bond').forEach((b, i) => { b.hidden = index >= 0 && i !== index; });
    window.scrollTo(0, 0);
  });
  $('#bonds').addEventListener('click', (e) => {
    const btn = e.target.closest('.bond-organ');
    if (!btn) return;
    openOrgan(btn.dataset.id);
  });
}

/* ---------- builder ---------- */
const cavity = () => state.invTypes[state.cavityId] || state.invTypes['kubejs:player_17'] ||
  state.invTypes[Object.keys(state.invTypes)[0]];

const dragState = { active: false, moved: false, suppressClick: false, source: null, id: null, slot: null, x: 0, y: 0, ghost: null, pointerType: '', move: null, up: null };

function setSlot(pos, id, values) {
  if (id) state.build[pos]=id; else delete state.build[pos];
  if (values) state.rolls[pos]=values; else delete state.rolls[pos];
}
function placeOrgan(pos, id, editing = false) {
  function apply(values) {
    setSlot(pos,id,values);
    state.slotSel=pos;
    renderSlots();
  }
  if (state.organById.get(id)?.rollKeys) Cultured.open(id,pos,editing ? state.rolls[pos] : null,apply);
  else apply();
}

function initBuilder() {
  const list = Object.values(state.invTypes).sort((a, b) => b.slots.length - a.slots.length || a.id.localeCompare(b.id));
  $('#cavitySelect').innerHTML = list.map((t) => `<option value="${t.id}">${esc(t.name)}${t.usedBy.length ? ` · ${t.usedBy.length} 种胸腔` : ''}</option>`).join('');
  $('#cavitySelect').value = state.cavityId;
  $('#cavitySelect').addEventListener('change', (e) => { state.cavityId = e.target.value; state.build = {}; state.rolls = {}; state.slotSel = null; renderSlots(); });
  $('#fillDefault').addEventListener('click', () => { state.build = {}; state.rolls = {}; state.slotSel = null; cavity().defaultOrgans.forEach((d) => { if (state.organById.has(d.item)) state.build[d.pos] = d.item; }); renderSlots(); });
  $('#clearBuild').addEventListener('click', () => { state.build = {}; state.rolls = {}; state.slotSel = null; renderSlots(); });
  ItemUI.init();
  Tickets.init();
  initLibrary();
  $('#pickList').addEventListener('click', (e) => { const c = e.target.closest('.card'); if (!c) return; const pos=state.pickSlot; closePicker(); placeOrgan(pos,c.dataset.id); });
  $('#pickQ').addEventListener('input', renderPickList);
  $('#pickClear').addEventListener('click', closePicker);
  $('#picker').addEventListener('cancel', closePicker);
  $('#picker').addEventListener('click', (e) => { if (e.target.id === 'picker') closePicker(); });
  renderSlots();
  new ResizeObserver(fitBoard).observe($('.cavity'));
}

function fitBoard() {
  const grid = $('#slotgrid'), width = $('.cavity').clientWidth;
  if (width && grid.offsetWidth) grid.style.zoom = Math.min(1, width / grid.offsetWidth);
}

function renderLibraryGroups() {
  const groups = [...new Set(state.organs.map((o) => o.group))].sort((a, b) => (GROUPS[a] || a).localeCompare(GROUPS[b] || b, 'zh-CN'));
  const selected=$('#libraryGroup').value;
  $('#libraryGroup').innerHTML = '<option value="">全部分类</option>' + groups.map((g) => `<option value="${esc(g)}">${esc(GROUPS[g] || g)}</option>`).join('');
  $('#libraryGroup').value=selected;
}
function initLibrary() {
  renderLibraryGroups();
  $('#libraryQ').addEventListener('input', renderLibrary);
  $('#libraryGroup').addEventListener('change', renderLibrary);
  $('#libraryRank').addEventListener('change', renderLibrary);
  $('#libraryList').addEventListener('pointerdown', onDragStart);
  $('#libraryList').addEventListener('click', (e) => {
    if (dragState.moved || (e.detail && dragState.suppressClick)) { dragState.suppressClick = false; return; }
    const card = e.target.closest('.library-card');
    if (!card) return;
    const layout=cavity();
    const preferred = { 'kubejs:king_of_stomach':'gula_slot', 'kubejs:beer_gland':'digest_slot', 'kubejs:sweets_gland':'digest_slot' }[card.dataset.id];
    const free=type=>layout.slots.findIndex((slot,i)=>!state.build[i] && slot.type===type);
    const auto = preferred && free(preferred)>=0 ? free(preferred) : layout.slots.findIndex((slot,i)=>!state.build[i] && (!slot.type || slot.type==='default'));
    const first = layout.id==='kubejs:gula' ? auto : layout.slots.findIndex((_, i) => !state.build[i]);
    if (first >= 0) placeOrgan(first,card.dataset.id);
    else if (layout.id==='kubejs:gula') $('#cavityHint').textContent='没有合适的空位，请手动选择槽位。';
  });
  renderLibrary();
}

function renderLibrary() {
  const q = $('#libraryQ').value.trim().toLowerCase();
  const group = $('#libraryGroup').value;
  const order = $('#libraryRank').value;
  const list = state.organs.filter((o) => (!group || o.group === group) && (!q || `${o.name} ${o.id} ${o.path}`.toLowerCase().includes(q)))
    .sort((a, b) => (order === 'asc' ? a.rank - b.rank : b.rank - a.rank) || a.name.localeCompare(b.name, 'zh-CN'));
  $('#libraryCount').textContent = list.length;
  $('#libraryList').innerHTML = list.length ? list.map((o) => `<button class="library-card rank-${o.rank}" data-id="${esc(o.id)}" type="button">${icon(o.id, 28)}<span class="library-card-body"><b>${esc(o.name)}</b><small><i class="rank-dot"></i>${o.preview?'开发中 · ':''}${esc(GROUPS[o.group] || o.group)} · ${o.rollKeys ? '可填数值' : 'R'+o.rank}</small></span></button>`).join('') : '<p class="hint">没有匹配的器官</p>';
}

function onDragStart(e) {
  const card = e.target.closest('.library-card');
  if (!card || e.button !== 0) return;
  beginDrag(e, 'library', card.dataset.id, null, card);
}

function beginDrag(e, source, id, slot, element) {
  dragState.suppressClick = false;
  dragState.active = true; dragState.moved = false; dragState.source = source; dragState.id = id; dragState.slot = slot; dragState.x = e.clientX; dragState.y = e.clientY; dragState.pointerType = e.pointerType || 'mouse';
  element.classList.add('drag-armed');
  const move = (ev) => onDragMove(ev, element);
  const up = (ev) => onDragEnd(ev, element, move, up);
  dragState.move = move; dragState.up = up;
  document.addEventListener('pointermove', move);
  document.addEventListener('pointerup', up, { once: true });
  document.addEventListener('pointercancel', up, { once: true });
}

function onDragMove(e, element) {
  const dx = e.clientX - dragState.x;
  const dy = e.clientY - dragState.y;
  const dist = Math.hypot(dx, dy);
  if (!dragState.moved && dragState.pointerType === 'touch' && dragState.source === 'library' && Math.abs(dy) > 8 && Math.abs(dy) > Math.abs(dx) * 1.15) {
    cancelDragForScroll(element);
    return;
  }
  const threshold = dragState.pointerType === 'touch' ? 12 : 5;
  if (!dragState.moved && dist <= threshold) return;
  if (!dragState.moved) {
    dragState.moved = true; element.classList.add('dragging');
    dragState.ghost = document.createElement('div'); dragState.ghost.className = 'drag-ghost'; dragState.ghost.innerHTML = icon(dragState.id, 34); document.body.appendChild(dragState.ghost);
  }
  dragState.ghost.style.transform = `translate(${e.clientX - 17}px,${e.clientY - 17}px)`;
  clearDropStates();
  const target = document.elementFromPoint(e.clientX, e.clientY)?.closest('.slot');
  if (target) target.classList.add('drop-target');
  if (dragState.source === 'slot' && document.elementFromPoint(e.clientX, e.clientY)?.closest('#removeZone')) $('#removeZone').classList.add('hot');
}

function cancelDragForScroll(element) {
  if (dragState.move) document.removeEventListener('pointermove', dragState.move);
  if (dragState.up) {
    document.removeEventListener('pointerup', dragState.up);
    document.removeEventListener('pointercancel', dragState.up);
  }
  if (dragState.ghost) dragState.ghost.remove();
  clearDropStates();
  element?.classList.remove('drag-armed', 'dragging');
  dragState.suppressClick = true;
  dragState.active = false; dragState.moved = false; dragState.source = null; dragState.id = null; dragState.slot = null; dragState.pointerType = ''; dragState.move = null; dragState.up = null;
}

function onDragEnd(e, element, move, up) {
  document.removeEventListener('pointermove', move);
  document.removeEventListener('pointercancel', up);
  clearDropStates();
  element.classList.remove('drag-armed', 'dragging');
  const moved = dragState.moved;
  const source = dragState.source;
  const from = dragState.slot;
  const target = document.elementFromPoint(e.clientX, e.clientY)?.closest('.slot');
  const remove = document.elementFromPoint(e.clientX, e.clientY)?.closest('#removeZone');
  if (dragState.ghost) dragState.ghost.remove();
  if (moved) {
    dragState.suppressClick = true;
    if (remove || (source === 'slot' && !target)) {
      if (source === 'slot') setSlot(from,null);
    } else if (target) {
      const to = Number(target.dataset.i);
      if (source === 'slot') {
        const old=state.build[to], values=state.rolls[to];
        setSlot(to,dragState.id,state.rolls[from]);
        setSlot(from,old,values);
        state.slotSel=to;
      } else placeOrgan(to,dragState.id);
    }
    if (source==='slot') renderSlots();
  }
  dragState.active = false; dragState.moved = false; dragState.source = null; dragState.id = null; dragState.slot = null; dragState.pointerType = ''; dragState.move = null; dragState.up = null;
}

function clearDropStates() { $$('.slot.drop-target').forEach((x) => x.classList.remove('drop-target')); $('#removeZone').classList.remove('hot'); }

const b64urlEncode = (s) => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const b64urlDecode = (s) => { const p = s.replace(/-/g, '+').replace(/_/g, '/'); return decodeURIComponent(escape(atob(p + '='.repeat((4 - (p.length % 4)) % 4)))); };

function readShareCode(code, strict = false) {
  if (!code || code.length > 131072) throw new Error('分享数据无效');
  const raw = JSON.parse(b64urlDecode(code));
  const data = Array.isArray(raw) ? { c: raw[0], s: raw[1] } : raw;
  if (!data || typeof data.c !== 'string' || !Object.hasOwn(state.invTypes, data.c)) throw new Error('未知胸腔布局');
  if (!data.s || typeof data.s !== 'object' || Array.isArray(data.s)) throw new Error('无效的槽位数据');
  const slots = {}, size = state.invTypes[data.c].slots.length;
  for (const [k, v] of Object.entries(data.s)) {
    const valid=/^(0|[1-9]\d*)$/.test(k) && Number(k)<size;
    if (Special.is(v)) {
      if (!valid) throw Error('物品位置无效');
      slots[k]=Special.check(v);
    } else if (valid && state.organById.has(v)) slots[k]=v;
    else if (strict) throw new Error('票中有不兼容的器官或槽位，请核对图鉴版本');
  }
  if (Array.isArray(raw) && raw.length>3) throw new Error('未知构筑版本');
  if (strict && !Object.keys(slots).length) throw new Error('票中没有器官');
  return Cultured.pack(data.c, slots, Array.isArray(raw) ? raw[2] : undefined);
}

function applyShareCode(code, strict = false) {
  let build;
  try { build = readShareCode(code, strict); } catch { return false; }
  [state.cavityId, state.build, state.rolls = {}] = build;
  $('#cavitySelect').value = state.cavityId;
  state.slotSel = null;
  renderSlots();
  return true;
}

function restoreView(animate) {
  const hash = window.location.hash.slice(1);
  if (views.includes(hash) || hash.startsWith('guides/')) {
    showView(hash, animate);
    return;
  }
  const code = hash.startsWith('share=') ? hash.slice(6) : new URLSearchParams(location.search).get('share');
  if (/^t[123]\./.test(code)) {
    const source = location.href;
    Tickets.unpack(code).then(value => {
      if (location.href === source) showView(applyShareCode(value,true) ? 'builder' : 'home',animate);
    }).catch(() => { if (location.href === source) showView('home',animate); });
  } else showView(code && applyShareCode(code) ? 'builder' : 'home', animate);
}

function renderSlots() {
  const it = cavity(); const grid = $('#slotgrid');
  if (!it || !it.slots.length) { grid.innerHTML = '<p class="hint">该胸腔类型没有槽位数据。</p>'; $('#cavityHint').textContent = ''; renderTotals(); return; }
  const slots = it.slots; const bgW = (it.size && it.size.x) || (Math.max(...slots.map((s) => s.x)) + 18); const bgH = (it.size && it.size.y) || (Math.max(...slots.map((s) => s.y)) + 18); const k = Math.min(2, 620 / bgW); const size = Math.round(16 * k);
  grid.style.width = `${Math.round(bgW * k)}px`;
  grid.style.height = `${Math.round(bgH * k)}px`;
  grid.style.zoom = Math.min(1, ($('.cavity').clientWidth || 620) / (bgW * k));
  if (it.bg) { grid.classList.add('has-bg'); grid.style.backgroundImage = `url("./${it.bg}?v=${DATA_V}")`; grid.style.backgroundSize = `${Math.round((it.texW || bgW) * k)}px ${Math.round((it.texH || bgH) * k)}px`; grid.style.backgroundPosition = '0 0'; } else { grid.classList.remove('has-bg'); grid.style.backgroundImage = ''; }
  const meal=Special.evaluate(it,state.build);
  const typeNumbers = {};
  grid.innerHTML = slots.map((s, i) => {
    const organId = state.build[i]; const o = organId ? state.organById.get(organId) : null;
    const style = `left:${Math.round(s.x * k)}px;top:${Math.round(s.y * k)}px;width:${size}px;height:${size}px`;
    const typeInfo = s.type ? state.slotTypes[s.type] : null;
    const typeNo = s.type ? (typeNumbers[s.type] = (typeNumbers[s.type] || 0) + 1) : 0;
    const slotTip = typeInfo ? [typeInfo.name?.replace('%s', String(typeNo)), typeInfo.desc].filter(Boolean).join('\n') : '';
    const item=Special.is(organId) ? organId : null;
    const info=meal.slots[i];
    const tip = [slotTip,item ? ItemUI.tip(item,info) : '',  state.rolls[i] ? o.name+' · '+Cultured.format(state.rolls[i]) : ''].filter(Boolean).join('\n');
    const selCls = organId && i === state.slotSel ? ' selected' : '';
    if (item) {
      const extra=item.kind==='item'?'':' food-cell'+(info.active || meal.king<0 ? '' : ' food-inactive')+(info.reason.startsWith('同种')?' food-duplicate':'');
      return `<div class="slot slot-tip special-cell${extra}${selCls}" data-i="${i}" style="${style}" tabindex="0" aria-label="${esc(tip)}" data-tip="${esc(tip)}">${icon(item,size)}</div>`;
    }
    const tipAttrs = tip ? ` class="slot ${o ? '' : 'empty'}${selCls} slot-tip" tabindex="0" data-tip="${esc(tip)}" aria-label="${esc(tip.replace(/\n/g, ' '))}"` : ` class="slot ${o ? '' : 'empty'}${selCls}"`;
    return `<div${tipAttrs} data-i="${i}" style="${style}">${o ? icon(o.id, size) : ''}</div>`;
  }).join('');
  grid.onpointerdown = (e) => { if (e.button !== 0) return; const el = e.target.closest('.slot'); if (!el) return; const i = Number(el.dataset.i); const id = state.build[i]; if (id) beginDrag(e, 'slot', id, i, el); };
  grid.onclick = (e) => {
    const el = e.target.closest('.slot'); if (!el || dragState.moved) return;
    const i = Number(el.dataset.i);
    if (state.build[i]) { state.slotSel = i; renderSlots(); return; }
    openPicker(i);
  };
  grid.oncontextmenu = (e) => { const el = e.target.closest('.slot'); if (!el) return; e.preventDefault(); setSlot(Number(el.dataset.i),null); renderSlots(); };
  grid.ondblclick = (e) => { const el = e.target.closest('.slot'); if (el && state.build[Number(el.dataset.i)]) { setSlot(Number(el.dataset.i),null); renderSlots(); } };
  const defaults = it.defaultOrgans.length;
  $('#fillDefault').disabled = !defaults;
  $('#cavityHint').textContent = `已占 ${Object.keys(state.build).length} / ${slots.length} 格 · ${Special.describe(state.build)} · ${defaults ? `默认 ${defaults} 件` : '该布局没有默认器官'}`;
  renderTotals();
}

function sumScores(c, build, rolls = {}) {
  const acc = {};
  (c.baseScores || []).forEach((score) => { acc[score.id] = (acc[score.id] || 0) + Number(score.value); });
  Object.values(build).forEach((id) => {
    const o = state.organById.get(id);
    if (o) Object.entries(o.scores).forEach(([k, v]) => { acc[k] = (acc[k] || 0) + v; });
  });
  for (const [pos,values] of Object.entries(rolls)) {
    if (!state.organById.get(build[pos])?.rollKeys) continue;
    for (const [key,value] of Object.entries(values)) acc[key]=round((acc[key]||0)+value);
  }
  return acc;
}

function buildTotals(c, build, rolls) {
  const acc = sumScores(c, build, rolls);
  const rows = Object.entries(acc).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))
    .map(([k, v]) => `<div class="total-row"><span class="muted">${esc(state.scores[k]?.name || k)}</span><span>${v > 0 ? '+' : ''}${round(v)}</span></div>`).join('');
  const filled = Object.keys(build).length-Special.count(build);
  return (filled ? `<div class="total-row"><span class="muted">已放器官</span><span>${filled}</span></div>` : '') + (rows || '<span class="hint">尚未放入器官</span>');
}

function renderTotals() {
  const meal=Special.evaluate(cavity(),state.build);
  const markup=ItemUI.summary(meal);
  $('#mealBox').hidden=!markup;
  $('#mealStats').innerHTML=markup;
  $('#totals').innerHTML = buildTotals(cavity(), state.build, state.rolls);
  renderSlotDetail();
  $('#bondfx').innerHTML = bondEffects(state.build);
}

function placedOrgans(build) {
  const seen = new Set();
  return Object.values(build).map((id) => state.organById.get(id)).filter((o) => o && !seen.has(o.id) && seen.add(o.id));
}

function renderSlotDetail() {
  const box = $('#slotDetail');
  if (!box) return;
  const slot = state.slotSel;
  const entry=state.build[slot];
  $('#selectedTitle').textContent=Special.is(entry)?'选中物品':'选中器官';
  if (Special.is(entry)) {
    box.innerHTML=ItemUI.detail(entry,Special.evaluate(cavity(),state.build).slots[slot]) +
      '<div class="item-buttons"><button class="btn" id="editSpecial">修改物品</button><button class="linkbtn" id="removeSpecial">移除</button></div>';
    $('#editSpecial').onclick=()=>ItemUI.builder(slot);
    $('#removeSpecial').onclick=()=>{setSlot(slot,null);state.slotSel=null;renderSlots()};
    return;
  }
  const o = slot == null ? null : state.organById.get(entry);
  if (!o) { box.innerHTML = '<span class="hint">点击构筑里的器官查看效果</span>'; return; }
  box.innerHTML = organInfo(o, state.rolls[slot]);
  if (o.rollKeys) {
    const button=document.createElement('button');
    button.type='button';button.id='editRoll';button.className='btn';button.textContent='修改数值';
    button.onclick=()=>placeOrgan(slot,o.id,true);box.prepend(button);
  }
}

function organInfo(o, values) {
  const fx = Special.effects(o);
  const activation = o.activationEffects || [];
  const slots = o.slotEffects || [];
  const scores = Object.entries(values || o.scores || {});
  const body = [`<div class="slot-detail-head">${icon(o.id, 24)}<span><b>${esc(o.name)}</b><small>${o.preview?'开发中 · ':''}${esc(GROUPS[o.group] || o.group)} · ${o.rollKeys ? '可填数值' : 'R'+o.rank}</small></span></div>`];
  if (o.rollKeys && !scores.length) body.push('<p class="hint">尚未填写培养数值</p>');
  if (scores.length) body.push(`<div>${scores.map(([k, v]) => `<div class="total-row"><span class="muted">${esc(state.scores[k]?.name || k)}</span><span>${v > 0 ? '+' : ''}${round(v)}</span></div>`).join('')}</div>`);
  if (fx.length) body.push(`<div class="fx-text">${fx.map((t) => t.trim()).filter(Boolean).map(renderRich).join('<br>')}</div>`);
  if (activation.length) body.push(`<div class="activation-line">槽位激活：${activation.map((entry) => renderRich(entry.text || entry)).join('<br>')}</div>`);
  if (slots.length) body.push(`<div class="slot-fx">${slots.map((text) => esc(text)).join('<br>')}</div>`);
  if (o.obtain) body.push(`<div class="obtain-line">获取：${renderRich(o.obtain)}</div>`);
  return `<div class="fx-row">${body.join('')}</div>`;
}

function bondCounts(build, layout = cavity()) {
  const counts = {};
  // Match OrganQueryIndex: count every installed copy, not distinct item IDs.
  for (const [pos, id] of Object.entries(build)) {
    const slot = layout.slots[pos];
    if (!slot || slot.type === 'container_slot' || !state.organById.has(id)) continue;
    for (const tag of state.bondTags.get(id) || []) counts[tag] = (counts[tag] || 0) + 1;
  }
  return counts;
}

function activeBondSteps(bond, n) {
  // Only these two sets replace a penalty; the other tiers stack.
  if (bond.tag === 'kubejs:relics' && n >= 10) {
    return [{count:10, text:'攻击力 +50%，最大生命值 +50%'}];
  }
  return bond.thresholds.filter(t => n >= t.count &&
    !(bond.tag === 'kubejs:infected' && n >= 5 && t.count === 2));
}

function bondEffects(build, layout) {
  const counts = bondCounts(build, layout);
  const blocks = [];
  state.bonds.forEach((b) => {
    const n = counts[b.tag] || 0;
    if (!n) return;
    const hit = activeBondSteps(b, n);
    if (!hit.length) return;
    const steps = hit.map((t) => `<li><span class="step-n">${t.count} 件</span><span class="step-t">${esc(t.text.replace(/^（\d+）/, ''))}</span></li>`).join('');
    blocks.push(`<div class="fx-row"><div class="fx-name">${esc(b.name)} · ${n} 件</div><ul class="bond-steps">${steps}</ul></div>`);
  });
  return blocks.length ? blocks.join('') : '<span class="hint">尚未触发羁绊</span>';
}

/* ---------- picker ---------- */
function openPicker(i) {
  state.pickSlot = i;
  $('#pickQ').value = '';
  renderPickList();
  $('#picker').showModal();
  $('#pickQ').focus();
}
function closePicker() {
  $('#picker').close();
  state.pickSlot = null;
}
function renderPickList() {
  const q = $('#pickQ').value.trim().toLowerCase();
  const list = state.organs.filter((o) => !q || (o.name + o.id).toLowerCase().includes(q));
  $('#pickList').innerHTML = list.map((o) => `
    <button class="card" data-id="${o.id}">
      ${icon(o.id, 24)}
      <span class="card-body"><span class="n">${esc(o.name)}</span><span class="g">${GROUPS[o.group] || o.group}${o.rollKeys?' · 可填数值':''}</span></span>
    </button>`).join('') || '<p class="hint">没有匹配的器官</p>';
}

boot().catch((error) => {
  $('#loading').textContent = '图鉴载入失败，请刷新页面重试。';
  console.error(error);
});
