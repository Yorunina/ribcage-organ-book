'use strict';
// Read-only player projection. Do not write derived attributes back to the loadout or ticket.
// References: ChestCavityType.getDefaultOrganScores, OrganUpdateListeners, chestcavity.json;
// domain/event/type/chest_cavity_update, domain/organ/{organ,tag_effect,organ_score}.
const PlayerStats = (() => {
  const core = {
    hp: ['最大生命值',20,1,2147483647], attack:['攻击力',1,0,2147483647],
    armor:['护甲',0,0,1000000], haste:['攻击速度',4,0,1024],
    speed:['移动速度',0.1,0,1024], luck:['幸运',0,-1024,1024],
    resist:['击退抗性',0,0,100,'%']
  };
  const defaults=Object.fromEntries(Object.entries(core).map(([k,v])=>[k,v[1]]));
  // Additional sources have no reliable pack-wide baseline. Blank means delta only.
  const optional={crit_chance:['致命几率 (%)',0],crit_damage:['致命伤害 (%)',0],attack_dodge:['攻击闪避 (%)',0],magic_capacity:['最大法力值',0]};
  const storageKey='ribcage.player-basis.v1';
  let custom={...defaults},mode='default',stored=true;
  const fields=Object.entries(core).map(([key,[label,value,min,max,unit]])=>({key,label:label+(unit?' (%)':''),min,max,value}));
  for(const [key,[label,min]] of Object.entries(optional))fields.push({key,label,min,max:2147483647,value:null});
  function restore(){
    try{
      const saved=JSON.parse(localStorage.getItem(storageKey));
      if(!saved)return;
      for(const {key,min,max} of fields){const n=saved.values?.[key];if(Number.isFinite(n)&&n>=min&&n<=max)custom[key]=n}
      if(saved.mode==='custom')mode='custom';
    }catch{stored=false}
  }
  function persist(){
    try{localStorage.setItem(storageKey,JSON.stringify({mode,values:custom}));stored=true}catch{stored=false}
    storageHint();
  }
  function storageHint(){
    $('#baseStorage').textContent=(stored?'保存在此浏览器中':'浏览器无法保存，仅本页有效')+'，不会写入构筑票或分享码。';
  }
  const fmt=v=>String(Number(v.toFixed(5)));
  const signed=v=>(v>0?'+':'')+fmt(v);
  const CC='chestcavity:', K='kubejs:';
  function compute(layout,build,rolls={},basis=defaults) {
    // Always compare a player to the default player, never to a mob's own loadout.
    const player=state.invTypes[K+'player_17'];
    const baseline=sumScores(player,Object.fromEntries(player.defaultOrgans.map(o=>[o.pos,o.item])));
    const active=Object.fromEntries(Object.entries(build).filter(([pos])=>layout.slots[pos]&&layout.slots[pos].type!=='container_slot'));
    const scores=sumScores(layout,active,rolls);
    const labels=key=>state.scores[key]?.name||key;
    const counts=bondCounts(build,layout),count=k=>counts[K+k]||0;
    const score=id=>scores[id]||0, cc=id=>score(CC+id), extra=id=>score(K+id);
    const notes=new Set(), changes={}, entries=[], bonus=[];
    const slots=Object.entries(build).filter(([pos])=>layout.slots[pos]);
    const placed=slots.flatMap(([pos,id])=>{
      const slot=layout.slots[pos],organ=state.organById.get(id);
      if(!organ||slot.type==='container_slot')return [];
      return [{pos,slot,organ,path:organ.path}];
    });
    const first=path=>placed.find(p=>p.path===path);
    const row=(name,value)=>({name,base:value,add:[],pct:[],multi:[],info:[]});
    const stats=Object.fromEntries(Object.entries(core).map(([key,[name]])=>[key,row(name,basis[key])]));
    const {hp,attack,armor,haste,speed,luck,resist}=stats;
    const add=(stat,name,v)=>{if(v)stat.add.push([name,v])};
    const pct=(stat,name,v)=>{if(v)stat.pct.push([name,v])};
    const multi=(stat,name,v)=>{if(v)stat.multi.push([name,v])};
    function set(key,value,why){
      if(value===score(key))return;
      (changes[key]??=[]).push(`${why}：${labels(key)} ${fmt(score(key))} → ${fmt(value)}`);
      scores[key]=value;
    }
    for(const {organ,pos,slot} of placed){
      if(organ.rollKeys&&!Object.keys(rolls[pos]||{}).length)notes.add(`${organ.name}未填培养值`);
      if(slot.type==='awake_relics_slot')notes.add('遗物额外随机属性未计入');
    }
    if(layout.id!==player.id)notes.add('按玩家基础值与默认玩家器官推算，不是该生物的原生面板');
    if(!cc('health')&&!placed.length)notes.add('当前按空胸腔计算，点击「填入默认器官」可查看初始面板');
    if(first('prismarine_crown'))for(const key of Object.keys(scores))set(key,Math.min(3,Math.max(0,score(key))),'海晶王冠');
    if(first('leaf_insect_exoskeleton'))set(CC+'strength',cc('defense'),first('leaf_insect_exoskeleton').organ.name);
    if(first('ferret_tail'))set(CC+'speed',Math.min(1,cc('speed')),first('ferret_tail').organ.name);
    const meal=Special.evaluate(layout,build);
    add(hp,'大胃王 · 食物',meal.hp);add(attack,'大胃王 · 食物',meal.attack);
    if(meal.simulated)notes.add('部分食物按模拟槽位计算');
    const total=slots.length;
    const foodRules=['sweet_heart','worm_of_taste','gluten_muscle','baguette_bone','mashed_potato_pancreas','living_beef_wellington','jar_of_vacuum'];
    // ChestCavitySlotDefinition derives relative cell coordinates by integer division.
    for(const {path,slot,organ,pos} of placed){
      if(!foodRules.includes(path))continue;
      let value=0;
      for(const [j,entry] of slots){
        if(pos===j)continue;
        const other=layout.slots[j];
        const dx=Math.abs(Math.trunc(other.x/18)-Math.trunc(slot.x/18)),dy=Math.trunc(other.y/18)-Math.trunc(slot.y/18);
        const tagged=state.bondTags.get(entry)?.has(K+'food');
        if(path==='mashed_potato_pancreas'){
          if(dy===0&&dx>=1&&dx<=2&&tagged&&entry!==organ.id)value++;
          continue;
        }
        if(path==='living_beef_wellington'){
          if(dx===0&&dy<0&&dy>=-4&&entry?.h>0&&entry.s<entry.h)value++;
          continue;
        }
        if(dx>1||Math.abs(dy)>1)continue;
        if(path==='jar_of_vacuum'){if(tagged)value++;continue}
        if(!Special.is(entry)||!Number.isFinite(entry.h))continue;
        if(path==='gluten_muscle'&&(!dx||!dy))continue;
        value+=['gluten_muscle','baguette_bone'].includes(path)?entry.s:entry.h;
      }
      if(path==='sweet_heart')add(hp,organ.name,value/8);
      if(path==='worm_of_taste')add(attack,organ.name,value/4);
      if(path==='gluten_muscle')add(attack,organ.name,value/2);
      if(path==='baguette_bone')add(armor,organ.name,value/8);
      if(path==='jar_of_vacuum')add(attack,organ.name,value);
      if(path==='mashed_potato_pancreas')set(K+'extreme_fitness',extra('extreme_fitness')+value,organ.name);
      if(path==='living_beef_wellington')set(K+'extreme_strength',extra('extreme_strength')+value,organ.name);
    }
    if(placed.some(p=>foodRules.includes(p.path)))notes.add('相邻食物按已填数据与器官标签估算，不推测未知物品的可食用性');
    if(first('squirrel_tail'))add(attack,first('squirrel_tail').organ.name+' · 每格按一件',total*.1);
    const liver=first('rose_quartz_liver');
    if(liver?.slot.type==='rosy_explosion'){
      set(K+'rosy',1.5*extra('rosy')+.5*cc('detoxification')*total,liver.organ.name);
      notes.add('玫瑰爆发按肝脏先结算，实际顺序可能影响结果');
    }
    for(const {organ,slot,path} of placed){
      const n=slot.type==='rosy_explosion'?total:0,rosy=extra('rosy');
      if(path==='rose_quartz_heart')add(hp,organ.name,(rosy+cc('health')*n)/2);
      if(path==='rose_quartz_rib')add(armor,organ.name,(rosy+cc('defense')*n*.5)/2);
      if(path==='rose_quartz_muscle')add(attack,organ.name,rosy+cc('strength')*n);
      if(path==='revolution_cable')add(hp,organ.name,(count('machine')+count('revolution'))*(slot.type==='machinary_lubricant'?4:1));
    }
    if(first('ancient_underworld_knight_bone')?.slot.type==='awake_relics_slot')multi(hp,'远古冥界坚骨',extra('extreme_fitness')*.25);
    if(first('ancient_netherite_muscle')?.slot.type==='awake_relics_slot')multi(attack,first('ancient_netherite_muscle').organ.name,extra('extreme_strength')*.25);
    // Evaluate tag strategies before slot strategies. Percentages below are fractions.
    const giant=count('giant'),infection=count('infected'),relic=count('relics'),plant=count('plant');
    if(infection>=2&&infection<5)pct(hp,'感染 · 2 件',-.5);
    if(infection>=5)hp.info.push('感染 · 5 件：取消生命惩罚');
    if(giant>=3)multi(hp,'巨型器官 · 3 件',-.25);
    if(giant>=6)multi(hp,'巨型器官 · 6 件',-.25);
    if(giant>=9)multi(hp,'巨型器官 · 9 件',-.5);
    if(relic>=4)pct(attack,relic>=10?'遗物 · 10 件':'遗物 · 4 件',relic>=10 ? .5 : -.5);
    if(relic>=5)pct(hp,relic>=10?'遗物 · 10 件':'遗物 · 5 件',relic>=10 ? .5 : -.5);
    if(plant>=9)set(K+'photosynthesis',extra('photosynthesis')+plant,'植物 · 9 件');
    if(plant>=3)pct(attack,'植物 · 光合作用 '+fmt(extra('photosynthesis')),extra('photosynthesis')*.03);
    if(plant>=6)pct(hp,'植物 · 光合作用 '+fmt(extra('photosynthesis')),extra('photosynthesis')*.03);
    if(count('rose')>=8)for(const stat of [hp,attack])pct(stat,'玫瑰 · 玫瑰化 '+fmt(extra('rosy')),extra('rosy')*.03);
    if(count('machine')>=3)set(CC+'nerves',Math.max(1,cc('nerves')),'机械 · 3 件');
    if(count('machine')>=6)set(CC+'health',Math.max(1,cc('health')),'机械 · 6 件');
    if(count('revolution')>=3)set(K+'crit_damage',extra('crit_damage')+cc('strength'),'革命 · 3 件');
    if(count('revolution')>=6)set(K+'crit_chance',extra('crit_chance')+cc('defense'),'革命 · 6 件');
    if(count('ender')>=6){
      set(K+'attack_dodge',extra('attack_dodge')+15,'末影 · 6 件');
      notes.add('末影 6 件：说明写 +30，当前游戏脚本实际加 15 点攻击闪避，按脚本计算');
    }
    for(const {slot,organ,pos} of placed)if(slot.type==='high_adaptability'){
      for(const [key,value] of Object.entries(organ.rollKeys?rolls[pos]||{}:organ.scores))set(key,score(key)+value/2,'高适应槽');
    }
    if(slots.some(([pos])=>layout.slots[pos].type==='gula_slot'))set(CC+'nerves',2,'暴食槽');
    function delta(stat,key,factor,percent=false){
      const id=CC+key,ref=baseline[id]||0,now=score(id);
      const sources=new Map();
      for(const {organ,pos} of placed){
        const n=(organ.scores[id]||0)+(organ.rollKeys?rolls[pos]?.[id]||0:0);
        if(n)sources.set(organ.name,(sources.get(organ.name)||0)+n);
      }
      const innate=(layout.baseScores||[]).filter(s=>s.id===id).reduce((total,s)=>total+Number(s.value),0);
      if(innate)sources.set('布局自带',innate);
      if(sources.size)stat.info.push(labels(id)+'来源：'+[...sources].map(([name,n])=>name+' '+signed(n)).join('、'));
      stat.info.push(...changes[id]||[]);
      const label=`${labels(id)}（${fmt(now)} − 默认 ${fmt(ref)}）`;
      const value=(now-ref)*factor;
      if(!value)stat.info.push(label+'：无变化');else (percent?pct:add)(stat,label,value);
    }
    delta(hp,'health',1);delta(attack,'strength',1);delta(armor,'defense',.5);delta(haste,'nerves',.1,true);
    delta(speed,'speed',.025,true);delta(luck,'luck',1);delta(resist,'knockback_resistant',10);
    if(cc('nerves')<=0){multi(speed,'神经效率 ≤ 0，无法移动',-1);notes.add('神经效率不足，无法移动')}
    for(const [stat,key,factor] of [[hp,'extreme_fitness',.03],[attack,'extreme_strength',.03],[attack,'dragon_blood',.01]]){
      stat.info.push(...changes[K+key]||[]);pct(stat,labels(K+key)+' '+fmt(extra(key)),extra(key)*factor);
    }
    // Minecraft: additions, summed MULTIPLY_BASE, then product of MULTIPLY_TOTAL.
    for(const [key,stat] of Object.entries(stats)){
      if(key==='attack'&&infection>=9){add(stat,'感染 · 9 件（按结算后生命估算）',hp.value);notes.add('感染 9 件按本次生命上限转攻击；游戏读取实体当时的生命上限，可能有刷新时差')}
      const sum=rows=>rows.reduce((a,[,v])=>a+v,0);
      const rawValue=(stat.base+sum(stat.add))*(1+sum(stat.pct))*stat.multi.reduce((a,[,v])=>a*(1+v),1);
      const [name,,lo,hi,unit='']=core[key];
      stat.value=Math.min(hi,Math.max(lo,rawValue));stat.unit=unit;stat.key=key;
      if(stat.value!==rawValue)stat.info.push(`计算值 ${fmt(rawValue)}，按游戏属性范围限制为 ${fmt(stat.value)}`);
      entries.push(stat);
    }
    for(const [key,factor,unit] of [['crit_chance',1,' 个百分点'],['crit_damage',5,' 个百分点'],['attack_dodge',3,' 个百分点'],['magic_capacity',10,'']]){
      const value=extra(key)*factor, magic=key==='magic_capacity';
      const bond=magic?(count('magic')>=6?400:count('magic')>=3?100:0):0;
      if(Number.isFinite(basis[key])){
        const name=magic?'最大法力值':labels(K+key),sum=basis[key]+value+bond;
        const info=[...changes[K+key]||[],labels(K+key)+' '+fmt(extra(key))+' × '+factor+(magic?'':' 个百分点')];
        if(bond)info.push('魔法羁绊 +'+bond);
        entries.push({key,name,unit:magic?'':'%',base:basis[key],value:sum,add:[['胸腔合计',value+bond]],pct:[],multi:[],info});
        if(!magic)notes.add('几率与致命伤害按百分数相加，未模拟外部倍率、上限或溢出转换');
      }else if(value||bond||changes[K+key])bonus.push({name:magic?'最大法力值':labels(K+key),value:value+bond,unit,info:[...changes[K+key]||[],`${labels(K+key)} ${fmt(extra(key))} × ${factor}${bond?'，魔法羁绊 +'+bond:''}`]});
    }
    return {entries,bonus,notes:[...notes],scores};
  }
  function current(){return compute(cavity(),state.build,state.rolls,mode==='custom'?custom:defaults)}
  function render(){
    const usingCustom=mode==='custom';
    const report=current();
    EffectPreview.render(report);
    for(const button of document.querySelectorAll('[data-basis]'))button.setAttribute('aria-pressed',String(button.dataset.basis===mode));
    $('#editBasis').hidden=!usingCustom;
    $('.base-settings').hidden=!usingCustom;
    $('#baseBadge').textContent=(usingCustom?'自定义':'默认')+' · 估算';
    $('#baseCaption').textContent=(usingCustom?'自定义基础值':'默认基础值')+' → 当前构筑 · 点开查看计算过程';
    $('#playerSummary').innerHTML=report.entries.slice(0,3).map(s=>`<span>${s.name}<strong>${fmt(s.value)}</strong></span>`).join('');
    $('#playerNotice').textContent=report.notes[0]||'已计入可结算的器官与羁绊';
    $('#playerLines').innerHTML=report.entries.map(s=>{
      const lines=[...s.info,...s.add.map(([n,v])=>`${n} ${signed(v)}${s.unit}`),...s.pct.map(([n,v])=>`${n} ${signed(v*100)}%`),...s.multi.map(([n,v])=>`${n} × ${fmt(1+v)}`)];
      const formula=[fmt(s.base),...s.add.map(([,v])=>signed(v))].join(' ');
      const pct=s.pct.reduce((a,[,v])=>a+v,0);
      const steps=(s.add.length?`(${formula})`:formula)+(s.pct.length?' × '+fmt(1+pct):'')+s.multi.map(([,v])=>' × '+fmt(1+v)).join('');
      return `<details data-stat="${s.key}" ${s.key==='hp'?'open':''}><summary><span>${s.name}</span><small>${fmt(s.base)}${s.unit} → </small><b>${fmt(s.value)}${s.unit}</b></summary><div>${lines.map(l=>`<p>${esc(l)}</p>`).join('')}<p class="equation">${steps} → ${fmt(s.value)}${s.unit}</p></div></details>`;
    }).join('')+(report.bonus.length?'<h3>额外加成 · 不含原有面板值</h3>'+report.bonus.map(s=>`<details><summary><span>${esc(s.name)}</span><b>${signed(s.value)}${s.unit}</b></summary><div>${s.info.map(v=>`<p>${esc(v)}</p>`).join('')}</div></details>`).join(''):'');
    $('#playerNotes').innerHTML=report.notes.map(t=>`<p>${esc(t)}</p>`).join('');
  }
  function init(){
    const dialog=$('#playerDialog'),form=$('#playerBase');
    restore();storageHint();
    const settings=$('.base-settings');
    form.innerHTML=fields.map(({key,label,value,min,max})=>(key==='crit_chance'?'<small class="optional-note">选填 · 留空只显示加成。致命伤害 1.5 倍填 150。</small>':'')+
      '<label>'+label+'<input type="number" inputmode="'+(min<0?'text':'decimal')+'" name="'+key+'" min="'+min+'" max="'+max+'" step="any" '+(value===null?'placeholder="仅加成"':'required')+'></label>').join('');
    function sync(){
      for(const field of form.elements)field.value=custom[field.name]??'';
      $('#baseError').hidden=true;
    }
    sync();
    form.oninput=()=>{
      const bad=fields.find(f=>!form.elements[f.key].validity.valid);
      $('#baseError').hidden=!bad;
      if(bad){$('#baseError').textContent=bad.label+'：请输入 '+bad.min+' 至 '+bad.max+' 之间的数值。暂用上次有效设置。';return}
      custom={};
      for(const field of form.elements)if(field.value!=='')custom[field.name]=field.valueAsNumber;
      persist();render();
    };
    form.onsubmit=e=>e.preventDefault();
    function show(edit){
      sync();settings.open=edit;render();
      if(!dialog.open)dialog.showModal();
      $('#playerBody').scrollTop=0;
    }
    for(const button of document.querySelectorAll('[data-basis]'))button.onclick=()=>{
      const first=localChoiceNeeded();mode=button.dataset.basis;persist();sync();render();
      if(dialog.open||mode==='custom'&&first)show(mode==='custom');
    };
    function localChoiceNeeded(){return fields.every(({key,value})=>(custom[key]??null)===value)}
    $('#baseReset').onclick=()=>{custom={...defaults};sync();persist();render()};
    $('#baseDone').onclick=()=>{if(!form.reportValidity())return;settings.open=false;$('#playerBody').scrollTop=0};
    $('#playerOpen').onclick=()=>show(false);
    $('#editBasis').onclick=()=>show(true);
    $('#playerClose').onclick=()=>dialog.close();
    dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close()});
    dialog.onclose=sync;
  }
  return {compute,init,render,current};
})();
