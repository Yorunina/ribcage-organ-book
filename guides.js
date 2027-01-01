'use strict';

// Only the reviewed catalog can assign an id or an official badge. Files stay local.
const Guides = ((roll, special) => {
  const levels = ['前期', '中期', '后期', '全阶段'];
  const key = 'ribcage.guide.draft.v1';
  const highlightKey = 'ribcage.guide.highlightCore';
  let highlightCore = true;
  const fileLimit = 1500000;
  const filter = { q: '', tag: '', stage: '', liked: false };
  let root, current, imported, draft, step = 0, noticeTimer;
  const organ = id => state.organById.get(id);
  const clone = value => JSON.parse(JSON.stringify(value));
  const act = (id, title, type = 'btn') => `<button type="button" class="${type}" data-act="${id}">${title}</button>`;
  const opts = (values, choice) => values.map(v => `<option${v === choice ? ' selected' : ''}>${esc(v)}</option>`).join('');
  const requireThat = (ok, msg) => { if (!ok) throw new Error(msg); };
  const fmt = (x, max, label, optional = false) => {
    if (optional && x == null) return '';
    requireThat(typeof x === 'string' && (optional || x.trim()) && x.length <= max, `请检查${label}（最多 ${max} 字）`);
    return x.trim();
  };
  function url(s) {
    const value = fmt(s, 1200, '链接', true);
    if (!value) return '';
    let target;
    try { target = new URL(value); } catch { /* checked below */ }
    requireThat(/^https?:\/\//i.test(value) && target?.hostname && !target.username && !target.password, '请输入完整的 http 或 https 链接');
    requireThat(target.href.length <= 1200, '链接编码后超过 1200 个字符，请缩短链接');
    return target.href;
  }
  function checkBuild(build, partial = false, db = state) {
    requireThat(Array.isArray(build) && (build.length === 2 || build.length === 3), '缺少胸腔数据');
    const [id, contents] = build;
    requireThat(typeof id === 'string' && Object.hasOwn(db.invTypes, id), '找不到此胸腔布局，请检查版本');
    const layout = db.invTypes[id];
    requireThat(contents && typeof contents === 'object' && !Array.isArray(contents) && (partial || Object.keys(contents).length), '请至少放入一个器官');
    requireThat(layout.slots.length,'此胸腔没有可用槽位');
    const clean = {};
    for (const [pos, item] of Object.entries(contents)) {
      requireThat(/^(0|[1-9]\d*)$/.test(pos) && Number(pos) < layout.slots.length, '槽位超出胸腔范围');
      if (special.is(item)) { clean[pos]=special.check(item);continue; }
      requireThat(db.organById.has(item), `第 ${+pos + 1} 格的器官不在当前图鉴中`);
      clean[pos] = item;
    }
    return roll.pack(id, clean, build[2], db);
  }
  function validate(g, partial = false, db = state) {
    requireThat(g?.format === 'ribbuild' && g.schema === 1, '不支持的攻略文件版本');
    const data = { format: 'ribbuild', schema: 1 };
    for (const [field, max, label] of [['title',44,'构筑名称'],['author',32,'作者'],['version',60,'适用版本'],['summary',300,'构筑简介']]) data[field] = fmt(g[field], max, label,partial);
    requireThat(levels.includes(g.stage) || (partial && !g.stage), '请选择游戏阶段');
    data.stage = g.stage;
    requireThat(Array.isArray(g.tags) && (partial || (g.tags.length && g.tags.length <= 6)), '请填写 1 至 6 个标签');
    data.tags = [...new Set(g.tags.map(t => fmt(t, partial ? 100 : 14, '流派标签')))];
    data.origin = partial ? fmt(g.origin,1200,'原帖',true) : url(g.origin);
    data.profile = partial ? fmt(g.profile,1200,'主页',true) : url(g.profile);
    data.body = fmt(g.body, 12000, '正文', true);
    data.cover = fmt(g.cover, 950000, '封面', true);
    requireThat(!data.cover || /^data:image\/jpeg;base64,\/9j\/[a-zA-Z0-9+/]+={0,2}$/.test(data.cover), '封面格式无效');
    requireThat(Array.isArray(g.stages) && g.stages.length && g.stages.length <= 6, '攻略应包含 1 至 6 套配置');
    data.stages = g.stages.map(s => {
      const build = checkBuild(s?.build, partial, db);
      const present = id => Object.values(build[1]).includes(id);
      const core = s.core ?? [], alternatives = s.alternatives ?? [];
      requireThat(Array.isArray(core) && core.every(present), '核心器官必须在当前配置中');
      requireThat(Array.isArray(alternatives) && alternatives.length <= 64, '替换方案格式错误');
      const choices = alternatives.map(a => {
        requireThat(present(a?.from) && db.organById.has(a.to) && a.from !== a.to, '请检查可替换器官');
        return { from: a.from, to: a.to };
      });
      return { name: fmt(s.name, 22, '配置名称', partial), build, core: [...new Set(core)], alternatives: choices, notes: fmt(s.notes, 1600, '阶段说明', true) };
    });
    return data;
  }
  function notice(message) {
    const el = $('#guideNotice');
    clearTimeout(noticeTimer);
    el.hidden = false;
    el.textContent = message;
    noticeTimer = setTimeout(() => { el.hidden = true; }, 3800);
  }
  function loadCatalog(rows) {
    const seen = new Set();
    return rows.flatMap(row => {
      try {
        requireThat(typeof row?.id === 'string' && /^[a-z][a-z0-9-]{0,49}$/.test(row.id) && !seen.has(row.id) && !['local','write','preview'].includes(row.id), '攻略 ID 无效');
        const entry = validate(row);
        seen.add(row.id);
        return [{ ...entry, id: row.id, official: row.official === true }];
      } catch (e) {
        console.warn('跳过失效攻略', row?.id, e.message);
        return [];
      }
    });
  }
  const likeKey = 'ribcage.guide.like.';
  const localLikes = new Map();
  const heart = '<svg viewBox="0 0 18 16" aria-hidden="true"><path d="M2 0h5v2h4V0h5v2h2v6h-2v2h-2v2h-2v2h-2v2H8v-2H6v-2H4v-2H2V8H0V2h2z"/><path fill="#ffffff8c" d="M3 3h3v2H3z"/></svg>';
  function likeId(g) {
    return g.id || `file:${JSON.stringify([g.author, g.title, g.version])}`;
  }
  function isLiked(id) {
    if (localLikes.has(id)) return localLikes.get(id);
    try { return localStorage.getItem(likeKey + id) === '1'; }
    catch { return false; }
  }
  function likeButton(g) {
    const id = likeId(g), liked = isLiked(id);
    return `<button type="button" class="guide-like" data-act="like" data-like-id="${esc(id)}" aria-pressed="${liked}" title="只记录在当前浏览器，可再次点击取消">${heart}<span>${liked ? '已赞' : '点赞'}</span></button>`;
  }
  function updateLike(button) {
    const liked = isLiked(button.dataset.likeId);
    button.setAttribute('aria-pressed', String(liked));
    button.querySelector('span').textContent = liked ? '已赞' : '点赞';
  }
  function syncLikes() {
    if ($('#likedOnly') && filter.liked) results();
    else root.querySelectorAll('.guide-like').forEach(updateLike);
  }
  function toggleLike(button) {
    const id = button.dataset.likeId, next = !isLiked(id);
    try {
      if (next) localStorage.setItem(likeKey + id, '1');
      else localStorage.removeItem(likeKey + id);
      localLikes.delete(id);
      notice(next ? '已点赞 · 仅保存在当前浏览器' : '已取消点赞');
    } catch {
      localLikes.set(id, next);
      notice('浏览器无法保存，点赞仅在本次打开时有效');
    }
    syncLikes();
  }
  function init(rows) {
    root = $('#view-guides');
    try { highlightCore = localStorage.getItem(highlightKey) !== 'false'; } catch { /* use the session default */ }
    state.guides = loadCatalog(rows);
    window.addEventListener('storage', e => {
      if (e.key === null || e.key.startsWith(likeKey)) {
        if (e.key === null) localLikes.clear();
        else localLikes.delete(e.key.slice(likeKey.length));
        syncLikes();
      }
    });
    root.addEventListener('click', e => {
      const link = e.target.closest('[data-act], [data-step], [data-item], .guide-card');
      if (!link) return;
      if (link.matches('.guide-card')) {
        if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
        e.preventDefault(); navigate(link.hash.slice(1)); return;
      }
      if (link.hasAttribute('data-step')) {
        navigate(`guides/${current.id || (current === imported ? 'local' : 'preview')}/${Number(link.dataset.step) + 1}`);
        return;
      }
      if (link.dataset.item) { selectOrgan(link.dataset.item,true,link.dataset.slot); return; }
      Promise.resolve(action(link.dataset.act, link)).catch(e => notice(e.message));
    });
    $('#writeBuild').addEventListener('click', () => startFromBuild());
    $('#guideFile').addEventListener('change', importFile);
  }
  function show(route) {
    const [, id, n] = route.split('/');
    if (id === 'write') { editor(); return; }
    const guide = id === 'local' ? imported : id === 'preview' ? draftPreview : state.guides.find(g => g.id === id);
    if (guide) {
      current = guide;
      step = Number.isInteger(+n) && n > 0 && n <= current.stages.length ? n - 1 : 0;
      detail();
    } else {
      list();
      if (id) notice('未找到此攻略。本地文件请重新导入。');
    }
  }
  function tags(g) {
    return `<div class="guide-tags"><span>${esc(g.stage)}</span>${g.tags.map(t => `<span>${esc(t)}</span>`).join('')}</div>`;
  }
  function badge(g) {
    if (g.official) return '<b class="guide-seal">官方</b>';
    return `<b class="guide-seal plain">${g.id ? '已收录' : g === imported ? '本地文件' : '草稿预览'}</b>`;
  }
  function list() {
    const labels = [...new Set(state.guides.flatMap(g => g.tags))];
    root.innerHTML = `<div class="guide-page">
      <div class="guide-toolbar"><h2>构筑攻略</h2><div class="guide-actions">${hasDraft() ? act('resume','继续草稿','linkbtn') : ''}${imported ? act('local','已导入','linkbtn') : ''}${act('import','导入攻略')}${act('write','编写攻略','btn primary')}</div></div>
      <div class="guide-search"><label class="search"><span class="search-icon" aria-hidden="true"></span><input type="search" id="guideQuery" aria-label="搜索攻略" placeholder="搜索攻略、作者或器官" value="${esc(filter.q)}"></label>
        <select id="guideStage" aria-label="游戏阶段"><option value="">全部阶段</option>${opts(levels,filter.stage)}</select>
        <select id="guideTag" aria-label="流派"><option value="">全部流派</option>${opts(labels,filter.tag)}</select>
        <button type="button" id="likedOnly" aria-pressed="${filter.liked}" title="仅显示此浏览器中赞过的收录攻略">${heart}我赞过的</button></div>
      <div id="guideResults"></div>
      <details class="submission"><summary>如何投稿？</summary><p>在胸腔构筑器里搭配器官，点「编写攻略」，填写玩法后导出 .ribbuild 文件。把文件发到玩家 QQ 群供管理者审核，收录后才会出现在公共列表。朋友也能直接导入文件阅读。</p></details>
    </div>`;
    $('#likedOnly').onclick = e => {
      filter.liked = !filter.liked;
      e.currentTarget.setAttribute('aria-pressed',String(filter.liked));
      results();
    };
    $('#guideQuery').oninput = e => { filter.q = e.target.value; results(); };
    $('#guideStage').onchange = e => { filter.stage = e.target.value; results(); };
    $('#guideTag').onchange = e => { filter.tag = e.target.value; results(); };
    results();
  }
  function results() {
    const rows = state.guides.filter(g => {
      if (filter.liked && !isLiked(g.id)) return false;
      if ((filter.stage && filter.stage !== g.stage) || (filter.tag && !g.tags.includes(filter.tag))) return false;
      const members = g.stages.flatMap(s => placedOrgans(s.build[1]));
      const items = members.map(o => o.name + ' ' + o.id);
      return [g.title, g.author, g.summary, g.version, ...g.tags, ...items].join(' ').toLowerCase().includes(filter.q.trim().toLowerCase()) || members.some(o=>Pinyin.matches(o.name,filter.q));
    });
    $('#guideResults').innerHTML = rows.length ? rows.map(g => {
      const s = g.stages[0];
      return `<article class="guide-entry"><a class="guide-card" href="#guides/${g.id}">
        <div class="guide-cover">${g.cover ? `<img class="guide-photo" src="${g.cover}" alt="">` : board(s,false)}</div>
        <div class="guide-copy"><div class="guide-byline">${badge(g)} ${esc(g.author)}<span>${esc(state.invTypes[s.build[0]].name)}</span></div>
          <h3>${esc(g.title)}</h3>${tags(g)}<p>${esc(g.summary)}</p>
          <div class="guide-foot">${s.core.slice(0,4).map(id => icon(id,24)).join('')}<span>查看攻略 →</span></div>
        </div></a>${likeButton(g)}</article>`;
    }).join('') : `<div class="guide-empty">${filter.liked ? '当前筛选下没有赞过的攻略。' : '没有匹配的构筑。'}${act('reset','清除筛选','linkbtn')}</div>`;
  }
  function coreSwitch() {
    return `<button type="button" class="core-toggle" role="switch" aria-checked="${highlightCore}" data-act="toggle-core" title="显示或隐藏淡黄色边框，不改变攻略内容">标注核心器官</button>`;
  }
  // Crop at the slot extents; the lower inventory is not part of the build.
  function board(s, interactive = true, editing = false) {
    const [id, items] = s.build, it = state.invTypes[id];
    const w = it.size.x, h = Math.min(it.size.y,Math.max(...it.slots.map(p => p.y)) + 26);
    const art = it.bg ? `background-image:url('./${it.bg}?v=${DATA_V}');background-size:${100*it.texW/w}% ${100*it.texH/h}%` : '';
    const nums = {};
    return `<div class="guide-board" style="aspect-ratio:${w}/${h};--cover-width:calc((var(--cover-height) - 68px) * ${w/h});${art}">${it.slots.map((p,i) => {
      const o = organ(items[i]);
      const other = special.is(items[i]) ? items[i] : null;
      const pos = `left:${100*p.x/w}%;top:${100*p.y/h}%;width:${1600/w}%;height:${1600/h}%`;
      const pic = o || other ? icon(items[i],32) : '';
      if (!interactive) return `<span class="guide-cell" style="${pos}">${pic}</span>`;
      const kind = state.slotTypes[p.type];
      const caption = kind ? kind.name.replace('%s', String(nums[p.type] = 1 + (nums[p.type] || 0))) : '';
      const core = s.core.includes(o?.id);
      const tip = [other?special.display(other):o?.name,roll.format(s.build[2]?.[i]),caption,kind?.desc].filter(Boolean).join('\n');
      if (editing) return `<button type="button" class="guide-cell guide-slot${core?' key-organ':''}" style="${pos}" data-act="edit-slot" data-pos="${i}" aria-label="第 ${i+1} 格 ${esc(tip || '空槽')}">${pic}</button>`;
      if (other) return `<button class="guide-cell guide-slot special-cell slot-tip" style="${pos}" data-act="inspect-item" data-slot="${i}" data-tip="${esc(tip)}" aria-label="${esc(tip)}">${pic}</button>`;
      const description = core ? `${tip}\n核心器官` : tip;
      return `<button style="${pos}" class="guide-cell guide-slot slot-tip${core ? ' key-organ' : ''}" data-item="${o?.id || ''}" data-slot="${i}" aria-label="${esc(description || '空槽')}" data-tip="${esc(description)}" ${o ? '' : 'disabled'}>${pic}</button>`;
    }).join('')}</div>`;
  }
  function organLink(id) {
    return `<button class="organ-link" data-item="${id}">${icon(id,24)}${esc(organ(id).name)}</button>`;
  }
  function prose(text,s) {
    const names = new Map(placedOrgans(s.build[1]).filter(o => o.name.length >= 2).map(o => [o.name,o.id]));
    if (!names.size) return esc(text);
    const pattern = [...names.keys()].sort((a,b) => b.length-a.length).map(n => n.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|');
    return text.split(new RegExp(`(${pattern})`,'g')).map((part,i) => i%2 ? `<button class="guide-ref" data-item="${names.get(part)}">${esc(part)}</button>` : esc(part)).join('');
  }
  function external(href,label) {
    return `<a target="_blank" rel="noopener noreferrer" href="${esc(href)}" class="${label.startsWith('↗') ? 'guide-origin btn' : 'linkbtn'}">${esc(label)}</a>`;
  }
  function rateBuild([layout, items, values]) {
    const attrs = sumScores(state.invTypes[layout], items, values);
    const counts = bondCounts(items, state.invTypes[layout]);
    const ids = new Set(Object.values(items));
    const has = name => ids.has('kubejs:' + name);
    const count = name => counts['kubejs:' + name] || 0;
    const stat = name => attrs['chestcavity:' + name] ?? attrs['kubejs:' + name] ?? 0;
    const trait = (name, weight, cap = 5) => {
      const label = (state.scores['chestcavity:' + name] || state.scores['kubejs:' + name]).name;
      const value = stat(name);
      return [label + ' ' + round(value), Math.min(cap, value * weight)];
    };
    const bonus = (active, name, points) => [name, active ? points : 0];
    function axis(name, terms) {
      const parts = terms.filter(([,v]) => v !== 0);
      const total = parts.reduce((sum,[,n]) => sum + n,0);
      const score = Math.round(Math.min(5, Math.max(0, total)) * 10) / 10;
      const reason = parts.map(([label,n]) => `${label}（${n>0?'+':''}${round(n)}）`).join('、');
      return { name, score, reason:reason || '未检测到对应加成' };
    }
    const plant = count('plant'), leaf = stat('photosynthesis') + (plant >= 9 ? plant : 0);
    const infected = count('infected'), relics = count('relics');
    return [
      axis('输出', [trait('strength',.6), trait('nerves',.55), trait('extreme_strength',.7),
        trait('crit_chance',.45),trait('crit_damage',.2),trait('dragon_blood',.12,1.2),
        bonus(plant>=3,'植物 · 光合作用',Math.min(1,leaf*.075)),
        bonus(has('vita_rose_liver'),'活肉毒素',.45), bonus(has('pitcher_stomach'),'腐败毒素',.4),
        bonus(infected>=9,'感染 · 生命转攻击',.9), bonus(relics>=4,'遗物 · 攻击修正',relics >= 10 ? .8 : -.8)]),
      axis('机动', [bonus(stat('nerves')>0 || count('machine')>=3,'基础行动',1.5),trait('speed',.8),trait('steppy',.6),
        trait('jump_height',.6),trait('roll_energy',.5),trait('light_weight',.4),trait('climbing',.5),
        trait('creative_flight',2.2,2.2),trait('flying_speed',.5),
        bonus(['hoglin_rumen','worn_maledictus_wing','decayed_infernal_dragon_crystal'].some(has),'冲刺能力',1)]),
      axis('生存', [trait('health',.6),trait('defense',.3),trait('extreme_fitness',.6),trait('attack_dodge',.45),
        bonus(count('ender')>=6,'末影 · 闪避',.7),bonus(plant>=6,'植物 · 光合作用',Math.min(.8,leaf*.06)),
        bonus(has('turtle_shell'),'临时护甲',.2),bonus(has('armadillo_shell'),'静止护甲',.3),
        bonus(has('wilden_heart') || has('chimera_heart'),'致命伤保护',.5),
        bonus(infected>=2 && infected<5,'感染 · 生命惩罚',-.8),bonus(relics>=5,'遗物 · 生命修正',relics >= 10 ? .8 : -.8),
        bonus(count('giant')>=3,'巨型器官 · 生命惩罚',-.5*Math.min(3,Math.floor(count('giant')/3)))]),
      axis('续航', [trait('endurance',.35),trait('metabolism',.5),trait('digestion',.3),trait('nutrition',.2),
        bonus(leaf>0,'光合作用 · 日照恢复',Math.min(1,leaf*.075)),bonus(count('nature')>=6,'自然 · 饥饿免疫',.35)]),
      axis('抗性', [trait('detoxification',.65),trait('filtration',.25),trait('fire_resistant',.35),
        trait('knockback_resistant',.45),trait('impact_resistant',.45),bonus(count('nature')>=3,'自然 · 中毒免疫',.5),
        bonus(count('nether')>=3,'下界 · 凋零免疫',.5),bonus(count('nether')>=6,'下界 · 缓慢免疫',.5)]),
      axis('探索', [trait('luck',.6),trait('breath_capacity',.32),trait('breath_recovery',.28),trait('water_breath',1.1,1.1),
        trait('swim_speed',.6),trait('glowing',.4),trait('climbing',.6),trait('creative_flight',1.2,1.2)])
    ];
  }

  function radar(stage) {
    const player = state.invTypes['kubejs:player_17'];
    const baseline = rateBuild([player.id,Object.fromEntries(player.defaultOrgans.map(d=>[d.pos,d.item]))]);
    const axes = rateBuild(stage.build);
    const xy = (i,score) => {
      const angle = i * Math.PI / 3;
      return [round(174+Math.sin(angle)*score*19),round(144-Math.cos(angle)*score*19)];
    };
    const polygon = (values,cls) => `<polygon class="${cls}" points="${values.map((s,i)=>xy(i,s).join(',')).join(' ')}"/>`;
    const labels = [[174,15],[306,80],[306,193],[174,259],[42,193],[42,80]];
    const speak = axes.map(a=>`${a.name} ${a.score.toFixed(1)}`).join('，');
    return `<section class="guide-block build-radar">
      <div class="radar-head"><h3>构筑评估</h3><span>满分 5 分</span></div>
      <svg role="img" viewBox="0 0 348 288" aria-label="${esc(stage.name)}：${speak}">
        ${[5,4,3,2,1].map(n=>polygon(axes.map(()=>n),'radar-grid')).join('')}
        ${axes.map((a,i)=>`<path d="M174 144L${xy(i,5).join(' ')}" class="radar-axis"/>`).join('')}
        ${polygon(axes.map(a=>a.score),'radar-fill')}
        ${polygon(baseline.map(a=>a.score),'radar-base')}
        ${axes.map(({name,score},i)=>{
          const [x,y]=xy(i,score);
          return `<rect x="${x-3}" y="${y-3}" width="6" height="6"/>
          <text x="${labels[i][0]}" y="${labels[i][1]}" data-rating="${score}">${name}<tspan x="${labels[i][0]}" dy="19">${score.toFixed(1)}</tspan></text>`;
        }).join('')}
      </svg>
      <div class="radar-key"><span>当前配置</span><span>默认 17 格</span></div>
      <details class="radar-notes"><summary>评分依据</summary>
        <p>按器官基础属性和部分羁绊、技能加权，每项限制在 0–5 分。括号内为加减分。下方依次列出当前配置和默认 17 格的分数。未模拟装备、耐久、冷却和操作。</p>
        <dl>${axes.map((a,i)=>`<dt>${a.name}<span>${a.score.toFixed(1)} / ${baseline[i].score.toFixed(1)}</span></dt><dd>${esc(a.reason)}</dd>`).join('')}</dl>
      </details>
      <p class="radar-note">输出为潜力评分，不是实测每秒伤害（DPS）。</p>
    </section>`;
  }
  function detail() {
    const g = current, s = g.stages[step], [id,items] = s.build, kind = state.invTypes[id];
    const meal = ItemUI.summary(special.evaluate(kind,items));
    const body = g.body.split(/\n\s*\n/).map(t => {
      const [heading,...rest] = t.split('\n');
      return rest.length && heading.length<=18 ? `<h4>${esc(heading)}</h4><p>${prose(rest.join('\n'),s)}</p>` : `<p>${prose(t,s)}</p>`;
    }).join('');
    root.innerHTML = `<article class="guide-page guide-detail">
      <div class="guide-toolbar">${act('back','← 全部攻略','linkbtn')}<div class="guide-actions">${g===draftPreview ? act('resume','返回编辑','btn primary') : likeButton(g)+act('fork','编辑副本')}${act('export','导出攻略')}</div></div>
      <div class="guide-heading"><h2>${esc(g.title)}</h2>${badge(g)}${tags(g)}</div>
      <div class="guide-meta">作者：${g.profile ? external(g.profile,g.author) : esc(g.author)}<span>适用版本：${esc(g.version)}</span></div>
      <p class="guide-summary">${esc(g.summary)}</p>
      ${g.cover ? `<details class="custom-cover"><summary>查看作者封面</summary><img src="${g.cover}" alt="攻略封面"></details>` : ''}
      ${g.stages.length>1 ? `<nav class="step-nav" aria-label="构筑阶段">${g.stages.map((t,i) => `<button data-step="${i}" aria-pressed="${i===step}">${esc(t.name)}</button>`).join('')}</nav>` : ''}
      <div class="guide-columns"><div class="guide-main">
        <section class="guide-block"><div class="board-header">
          <div class="board-title"><h3>${esc(kind.name)}</h3><span>${special.describe(items)}</span></div>
          ${s.core.length ? coreSwitch() : ''}
        </div>
        <div class="guide-mount">${board(s)}</div>
        <div class="guide-actions board-actions">${act('load','在构筑器中打开','btn primary')}${act('ticket','导出构筑票')}</div>

        </section>
        <section class="guide-text">${s.notes ? `<h3>${esc(s.name)}</h3><p>${prose(s.notes,s)}</p>` : ''}
        ${s.core.length ? `<h3>核心器官</h3><div class="organ-links">${s.core.map(organLink).join('')}</div>`:''}
        ${s.alternatives.length ? `<h3>可替换器官</h3>${s.alternatives.map(a=>`<div class="organ-links">${organLink(a.from)} → ${organLink(a.to)}</div>`).join('')}`:''}
        ${g.body ? `<h3>构筑思路</h3>${body}` : ''}
        ${g.origin ? external(g.origin,'↗ 查看完整攻略') : ''}</section>
      </div><aside class="guide-stats">
        ${meal ? `<section class="guide-block">${meal}</section>` : ''}
        ${radar(s)}
        <section class="guide-block"><h3>器官详情</h3><div id="guideSelected"></div></section>
        <section class="guide-block"><h3>激活羁绊</h3>${bondEffects(items,kind)}</section>
        <details class="guide-block" open><summary>属性合计</summary><p class="muted">包含已填的培养值，不计槽位、羁绊及战斗效果。</p>${buildTotals(kind, items, s.build[2])}</details>
      </aside></div></article>`;
    const primary=s.core[0] || Object.values(items).find(id=>organ(id));
    if (primary) selectOrgan(primary,false);
    else inspectItem(Object.keys(items)[0],false);
    const highlight = e => {
      const id = e.target.closest('[data-item]')?.dataset.item;
      root.querySelectorAll('.guide-slot').forEach(el => el.classList.toggle('lit', !!id && el.dataset.item===id));
    };
    root.querySelector('article').onmouseover = highlight;
    root.querySelector('article').onmouseleave = () => root.querySelectorAll('.lit').forEach(el => el.classList.remove('lit'));
  }
  function inspectItem(i,scroll=true){
    const [id,items]=current.stages[step].build;
    const box=$('#guideSelected');
    box.previousElementSibling.textContent='物品详情';
    root.querySelectorAll('.guide-slot,[data-item]').forEach(el=>el.classList.toggle('picked',el.dataset.slot===i));
    box.innerHTML=ItemUI.detail(items[i],special.evaluate(state.invTypes[id],items).slots[i]);
    if(scroll && (box.getBoundingClientRect().top<0||box.getBoundingClientRect().top>innerHeight*.7))box.parentElement.scrollIntoView({block:'center'});
  }
  function selectOrgan(id, scroll = true, index) {
    const [,items,values]=current.stages[step].build;
    const slot=index ?? Object.keys(items).find(i=>items[i]===id);
    if (!organ(id)) return;

    root.querySelectorAll('[data-item]').forEach(n => n.classList.toggle('picked',n.dataset.item===id && (!n.hasAttribute('data-slot') || n.dataset.slot===slot)));
    const box = $('#guideSelected');
    box.previousElementSibling.textContent='器官详情';
    box.innerHTML = (organ(id).rollKeys && slot!=null ? `<p class="muted">第 ${+slot+1} 格</p>` : '') + organInfo(organ(id),values?.[slot]) + `<button class="linkbtn" data-act="organ" data-organ="${id}">在图鉴中查看 →</button>`;
    if (scroll && (box.getBoundingClientRect().top < 0 || box.getBoundingClientRect().top > innerHeight*.7)) box.parentElement.scrollIntoView({block:'center'});
  }
  async function action(name,element) {
    switch (name) {
      case 'toggle-core':
        highlightCore = !highlightCore;
        element.setAttribute('aria-checked', String(highlightCore));
        try { localStorage.setItem(highlightKey, String(highlightCore)); } catch { /* keep the in-memory preference */ }
        break;
      case 'back': navigate('guides'); break;
      case 'like': toggleLike(element); break;
      case 'reset': Object.assign(filter,{q:'',tag:'',stage:'',liked:false}); list(); break;
      case 'inspect-item': inspectItem(element.dataset.slot);break;
      case 'organ': openOrgan(element.dataset.organ); break;
      case 'ticket': Tickets.open(current, step); break;
      case 'load': {
        const build = current.stages[step].build;
        if (Object.keys(state.build).length && !confirm('要用这套配置替换构筑器中的现有器官吗？')) return;
        const code = b64urlEncode(JSON.stringify(build));
        if (applyShareCode(code)) navigate('builder');
        break;
      }
      default: return authorAction(name,element);
    }
  }

  let draftPreview, editIndex = 0, pos = 0, coverBusy = false;
  const activeStage = () => draft.stages[editIndex];
  const fresh = () => ({format:'ribbuild', schema:1, title:'', author:'', version:'', stage:'', tags:[], summary:'', body:'', profile:'', origin:'', cover:'', stages:[newStage()]});
  function newStage() {
    const id = cavity().slots.length ? state.cavityId : 'kubejs:player_17';
    return { name:'主要配置', notes:'', build:id===state.cavityId ? roll.current() : [id,{}], core:[], alternatives:[] };
  }
  function hasDraft() {
    try { return !!draft || !!localStorage.getItem(key); } catch { return !!draft; }
  }
  function saveDraft() {
    if (draft.stages.some(stage=>PreviewAccess.contains(stage.build))) return notice('含开发器官的草稿仅在本页暂存，不写入浏览器。');
    try { localStorage.setItem(key,JSON.stringify(draft)); notice('草稿已保存在此浏览器'); }
    catch { notice('浏览器存储不可用或已满，请导出文件备份'); }
  }
  function resumeDraft() {
    if (draft) return;
    try {
      const raw=JSON.parse(localStorage.getItem(key));
      if (raw) draft=validate(raw,true);
    } catch { notice('本地草稿与当前数据不兼容，请导入备份'); }
    if (!draft) draft=fresh();
  }
  function begin(data) {
    if (hasDraft() && !confirm('要开始新的编辑吗？未保存的内容将被替换，已保存的草稿会保留到下次保存。')) return;
    draft=data;
    editIndex=0;pos=0;draftPreview=null;
    navigate('guides/write');
  }
  function startFromBuild() {
    if (!Object.keys(state.build).length) {notice('请先在胸腔中放入器官');return;}
    begin(fresh());
  }
  function download(g) {
    if (g.stages.some(stage=>PreviewAccess.contains(stage.build)) && !confirm('攻略含未公开的器官数据，请勿公开分享。确认导出？')) return;
    const clean = validate(g);
    const blob = new Blob([JSON.stringify(clean,null,2)],{type:'application/json'});
    requireThat(blob.size<=fileLimit,'文件过大，请缩小封面或精简正文');
    const a = document.createElement('a');
    a.href=URL.createObjectURL(blob);
    a.download=(clean.title.replace(/[\\/:*?"<>|\x00-\x1f]/g,'_')||'攻略')+'.ribbuild';
    document.body.appendChild(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(a.href),30000);
  }
  async function importFile(e) {
    const file=e.target.files[0];e.target.value='';
    if (!file) return;
    try {
      requireThat(file.size<=fileLimit,'攻略文件不能超过 1.5 MB');
      const data = validate(JSON.parse((await file.text()).replace(/^\uFEFF/,'')));
      if (data.cover) {
        const image = new Image();image.src=data.cover;
        await image.decode();
        requireThat(image.naturalWidth<=1200 && image.naturalHeight<=900,'封面尺寸超出限制');
      }
      imported=data;
      navigate('guides/local');
    } catch (err) { notice('导入失败：'+(err instanceof SyntaxError ? '请使用正确的 .ribbuild 文件' : err.message)); }
  }
  async function chooseCover(e) {
    const file=e.target.files[0];e.target.value='';
    if (!file || coverBusy) return;
    const toEdit=draft;
    coverBusy=true;
    try {
      requireThat(['image/jpeg','image/png','image/webp'].includes(file.type) && file.size<=6000000,'请选择小于 6 MB 的 PNG、JPG 或 WebP 图片');
      const image=await createImageBitmap(file);
      const c=document.createElement('canvas');
      const ratio=Math.min(1,960/image.width,720/image.height);
      c.width=Math.max(1,Math.round(image.width*ratio));c.height=Math.max(1,Math.round(image.height*ratio));
      const ctx=c.getContext('2d');ctx.fillStyle='#201f1d';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(image,0,0,c.width,c.height);image.close();
      const result=c.toDataURL('image/jpeg',.82);
      requireThat(result.length<=950000,'图片压缩后过大，请换一张较小的图片');
      if (draft===toEdit) {draft.cover=result;coverPreview();}
    } catch (err) { notice('封面未更换：'+err.message); }
    finally { coverBusy=false; }
  }
  function coverPreview() {
    if ($('#coverThumb')) $('#coverThumb').innerHTML=draft.cover ? `<img src="${draft.cover}" alt="自定义封面">${act('no-cover','移除封面','linkbtn')}` : '<span class="muted">默认用第一套配置自动生成封面</span>';
  }
  function input(name,label,max,placeholder='',rows=0) {
    const data=name==='tags'?draft.tags.join('，'):draft[name];
    const attrs=`name="${name}" maxlength="${max}" placeholder="${esc(placeholder)}"`;
    return `<label class="guide-field">${label}${rows ? `<textarea ${attrs} rows="${rows}">${esc(data)}</textarea>` : `<input type="text" ${attrs} value="${esc(data)}">`}</label>`;
  }
  function editor() {
    resumeDraft();
    root.innerHTML=`<div class="guide-page">
      <div class="guide-toolbar"><h2>编写攻略</h2><div class="guide-actions">${act('back','返回列表','linkbtn')}${act('save','保存草稿')}${act('preview','预览攻略')}${act('export','导出攻略','btn primary')}</div></div>
      <form id="guideForm" class="guide-compose" autocomplete="off">
        <section class="guide-block guide-fields"><h3>攻略信息</h3>
          ${input('title','构筑名称',44,'给这套构筑起个名字')}
          <div class="field-pair">${input('author','作者',32)}${input('version','适用版本',60,'整合包版本')}</div>
          <div class="field-pair"><label class="guide-field">游戏阶段<select name="stage"><option value="">选择阶段</option>${opts(levels,draft.stage)}</select></label>${input('tags','流派标签',100,'用逗号分隔，最多 6 个')}</div>
          ${input('summary','构筑简介',300,'适合谁？这套配置怎么用？',3)}
          ${input('body','构筑思路（选填）',12000,'用空行分段，当前配置中的器官名会自动关联。',6)}
          ${input('origin','完整攻略原帖（选填）',1200,'https://')}${input('profile','作者主页（选填）',1200,'https://')}
          <label class="guide-field">自定义封面（选填）<input type="file" accept="image/png,image/jpeg,image/webp" id="coverFile"></label><div id="coverThumb"></div>
        </section>
        <section class="guide-block guide-set"><div class="board-header"><h3>阶段配置</h3>${act('addStep','+ 添加阶段','linkbtn')}</div>
          <div id="guideStages"></div><div id="editPreview"></div>
          <p class="guide-help">点格子编辑器官。第一套配置用作列表封面。可复制当前阶段继续调整，也可从构筑器读入另一套配置。</p>
          <div id="slotForm"></div>
          <label class="guide-field">阶段说明（选填）<textarea name="stepNotes" rows="3" maxlength="1600" placeholder="核心玩法、获取顺序与替换代价"></textarea></label>
          <p class="guide-help">草稿只存于此浏览器。导出 .ribbuild 后可直接分享或发到 QQ 群投稿，审核收录前不会公开。</p>
        </section>
      </form></div>`;
    const form=$('#guideForm');
    form.onsubmit=e=>e.preventDefault();
    form.oninput=e=>{
      const {name,value}=e.target;
      if(name==='tags') draft.tags=value.split(/[,，、]/).map(x=>x.trim()).filter(Boolean);
      else if(name==='stepName') {activeStage().name=value;root.querySelector('[data-edit-step][aria-pressed=true]').textContent=value||'未命名';}
      else if(name==='stepNotes') activeStage().notes=value;
      else if(name && Object.hasOwn(draft,name)) draft[name]=value;
    };
    $('#coverFile').onchange=chooseCover;
    coverPreview();stagePanel();
  }
  function stagePanel() {
    const s=activeStage();
    const layouts=Object.values(state.invTypes).filter(it=>it.slots.length);
    $('#guideStages').innerHTML=`<div class="step-nav">${draft.stages.map((v,i)=>`<button type="button" data-act="stage" data-edit-step="${i}" aria-pressed="${i===editIndex}">${esc(v.name||'未命名')}</button>`).join('')}</div>
      <div class="field-pair"><label class="guide-field">阶段名称<input name="stepName" type="text" maxlength="22" value="${esc(s.name)}"></label>
      <label class="guide-field">胸腔布局<select id="stageLayout">${layouts.map(it=>`<option value="${it.id}" ${s.build[0]===it.id?'selected':''}>${esc(it.name)}</option>`).join('')}</select></label></div>
      <div class="guide-actions stage-actions">${act('inherit','从构筑器读入','linkbtn')}${draft.stages.length>1?act('removeStep','移除阶段','linkbtn'):''}${editIndex?act('first','设为首套','linkbtn'):''}${coreSwitch()}</div>`;
    $('#stageLayout').onchange=e=>{
      if (Object.keys(s.build[1]).length && !confirm('更换布局会清空本阶段的器官。继续吗？')) {e.target.value=s.build[0];return;}
      s.build=[e.target.value,{}];s.core=[];s.alternatives=[];pos=0;refreshSlots();
    };
    root.querySelector('[name=stepNotes]').value=s.notes;
    pos=Number(Object.keys(s.build[1])[0]||0);
    refreshSlots();
  }
  function refreshSlots() {
    const s=activeStage();
    $('#editPreview').innerHTML=`<div class="guide-mount edit-board">${board(s,true,true)}</div>`;
    slotPanel();
  }
  function itemOptions(value,skip) {
    return state.organs.filter(o=>o.id!==skip).map(o=>`<option value="${esc(o.id)}" ${value===o.id?'selected':''}>${esc(o.name)} · ${esc(GROUPS[o.group]||o.group)}</option>`).join('');
  }
  function slotPanel() {
    const s=activeStage(), items=s.build[1], id=items[pos];
    const slot=state.invTypes[s.build[0]].slots[pos];
    root.querySelectorAll('[data-pos]').forEach(b=>b.classList.toggle('picked',Number(b.dataset.pos)===pos));
    const kind=state.slotTypes[slot.type]?.name.split(' #')[0] || '普通';
    $('#slotForm').innerHTML=`<div class="field-pair"><label class="guide-field">第 ${pos+1} 格 · ${esc(kind)}<select id="stageItem"><option value="">留空</option>${special.is(id)?`<option selected disabled>${esc(special.display(id))}</option>`:''}${itemOptions(id)}</select></label>
      <label class="guide-field">筛选器官<input type="search" id="stageFilter" placeholder="名称、拼音或 ID"></label></div>
      ${organ(id)?.rollKeys?`<div class="roll-editor"><span>${esc(roll.format(s.build[2]?.[pos]) || '未填数值')}</span><button type="button" class="linkbtn" id="stageRoll">修改数值</button></div>`:''}
      <button type="button" class="linkbtn" id="stageSpecial">${special.is(id)?'修改特殊物品':'＋ 特殊物品 / 批量填充'}</button>
      ${organ(id)?`<label class="core-check"><input type="checkbox" id="markCore" ${s.core.includes(id)?'checked':''}> 将此器官设为核心</label>
        <label class="guide-field">可替换为（选填）<select id="altItem"><option value="">不指定</option>${itemOptions(s.alternatives.find(a=>a.from===id)?.to,id)}</select></label>`:''}`;
    $('#stageFilter').oninput=e=>{
      const q=e.target.value.trim().toLowerCase();
      for(const o of $('#stageItem').options) o.hidden=!!o.value && !(o.text+o.value).toLowerCase().includes(q) && !Pinyin.matches(o.text.split(' · ')[0],q);
    };
    function replace(item,values) {
      const rolls={...s.build[2]};
      if (item) items[pos]=item; else delete items[pos];
      if (values) rolls[pos]=values; else delete rolls[pos];
      s.build=roll.pack(s.build[0],items,rolls);
      const used=new Set(Object.values(items));
      s.core=s.core.filter(v=>used.has(v));s.alternatives=s.alternatives.filter(v=>used.has(v.from));refreshSlots();
    }
    $('#stageSpecial').onclick=()=>ItemUI.open(state.invTypes[s.build[0]],items,pos,'food',add=>{
      const rolls={...s.build[2]};
      for(const i of Object.keys(add))delete rolls[i];
      Object.assign(items,add);
      s.build=roll.pack(s.build[0],items,rolls);
      const used=new Set(Object.values(items));
      s.core=s.core.filter(v=>used.has(v));s.alternatives=s.alternatives.filter(a=>used.has(a.from));refreshSlots();
    });
    $('#stageItem').onchange=e=>{
      const next=e.target.value;
      if (organ(next)?.rollKeys) {
        if (special.is(id)) e.target.selectedIndex=1; else e.target.value=id || '';
        roll.open(next,pos,null,values=>replace(next,values));
      } else replace(next);
    };
    if ($('#stageRoll')) $('#stageRoll').onclick=()=>roll.open(id,pos,s.build[2]?.[pos],values=>replace(id,values));
    if(!organ(id))return;
    $('#markCore').onchange=e=>{
      s.core=e.target.checked?[...s.core,id]:s.core.filter(v=>v!==id);
      root.querySelectorAll('[data-pos]').forEach(el=>el.classList.toggle('key-organ',s.core.includes(items[el.dataset.pos])));
    };
    $('#altItem').onchange=e=>{
      s.alternatives=s.alternatives.filter(v=>v.from!==id);
      if(e.target.value)s.alternatives.push({from:id,to:e.target.value});
    };
  }
  function authorAction(name,el) {
    if (coverBusy) throw new Error('正在处理封面，请稍等');
    switch(name) {
      case 'local':navigate('guides/local');break;
      case 'import':$('#guideFile').click();break;
      case 'write':begin(fresh());break;
      case 'resume':navigate('guides/write');break;
      case 'fork':begin(validate(current));break;
      case 'save':saveDraft();break;
      case 'preview':draftPreview=validate(draft);navigate('guides/preview');break;
      case 'export':download($('#guideForm')?draft:current);break;
      case 'no-cover':draft.cover='';coverPreview();break;
      case 'edit-slot':pos=Number(el.dataset.pos);slotPanel();break;
      case 'stage':editIndex=Number(el.dataset.editStep);stagePanel();break;
      case 'addStep':{
        requireThat(draft.stages.length<6,'每篇攻略最多 6 套配置');
        const next=clone(activeStage());next.notes='';next.name='阶段 '+(draft.stages.length+1);
        editIndex=draft.stages.push(next)-1;stagePanel();break;
      }
      case 'removeStep':
        if (draft.stages.length>1 && confirm('移除这套阶段配置？')) {draft.stages.splice(editIndex,1);editIndex=0;stagePanel();}
        break;
      case 'first':draft.stages.unshift(draft.stages.splice(editIndex,1)[0]);editIndex=0;stagePanel();break;
      case 'inherit':{
        const s=activeStage();const replacement=newStage();checkBuild(replacement.build);
        if (!Object.keys(s.build[1]).length || confirm('从构筑器读入会替换本阶段器官和标记，继续吗？')) {
          Object.assign(s,{build:replacement.build,core:[],alternatives:[]});stagePanel();
        }
        break;
      }
    }
  }
  return { init, show, reviewGuide: (data, db) => validate(data, false, db) };
})(typeof module !== 'undefined' && module.exports ? require('./cultured.js') : Cultured,
   typeof module !== 'undefined' && module.exports ? require('./special.js') : Special);

if (typeof module !== 'undefined' && module.exports) module.exports = {reviewGuide: Guides.reviewGuide};
