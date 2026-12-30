'use strict';
// Event-local values, never feed these back into the player's permanent attributes.
// Rules mirror the corresponding domain/organ/organ scripts, not parsed tooltip numbers.
const EffectPreview = (() => {
  const fmt=n=>String(Number(n.toFixed(4)));
  const armor=n=>Math.floor(n+1e-9); // LivingEntity.getArmorValue() returns an integer.
  const rules={
    hedgehog_thorn:['armor','荆棘伤害',armor,'向下取整','受到有来源的非荆棘伤害时反击；不含对方减伤。'],
    hoglin_rumen:['armor','冲刺伤害',armor,'向下取整','主动冲刺命中非玩家目标时，每次命中的基础伤害。'],
    iron_repair_device:['hp','恢复生命',n=>n*.1,'× 10%','手持铁锭右键，冷却 3 秒；实际恢复不超过已损生命。'],
    chimera_heart:['hp','伤害吸收',n=>n,'× 1','伤害超过当前生命和吸收量之和时，将吸收量设为此值。冷却 3 分钟。'],
    wilden_heart:['hp','伤害吸收',n=>n,'× 1','伤害超过当前生命和吸收量之和时，将吸收量设为此值，随后心脏衰变。'],
    animted_soul:['hp','头颅生命上限',n=>Math.ceil(n/2),'÷ 2，向上取整','以自己为例。每个头颅按对应玩家的生命上限单独计算。'],
    bison_horn:['hp','额外伤害',(n,v)=>n*v/100*2,'','按攻击时已损失的生命计算，不含目标减伤。','lost'],
    ancient_leviathan_rib:['armor','触手攻击力',n=>Math.max(armor(n)*5,5),'向下取整 × 5，最低 5','受伤时在伤害来源附近召唤的深渊触手。','relic'],
    ancient_heart:['attack','地狱浮现伤害',n=>n,'× 1','静止潜行时每秒触发，按单个目标计算。','relic'],
    ancient_harbinger_lung:['attack','烈焰斩击伤害',n=>n*2,'× 2','左键攻击触发，按单个目标计算。','relic'],
    ancient_immortal_volcanic_crystal:['attack','额外范围伤害',n=>n*10,'× 10','坠落至少 3 格后触发，按单个目标计算。','relic'],
    ancient_infernal_dragon_crystal:['attack','冲锋每段伤害',n=>n,'× 1','向前闪避触发，不假设所有段数均命中。','relic'],
    ancient_cold_armor_plate:['attack','坠落冲击伤害',(n,v)=>v<3?0:v/3*n,'','坠落至少 3 格才触发，按单个目标计算。','fall']
  };
  const inputs={lost:50,fall:3};
  function estimate(o,report,layout,build,slot){
    const rule=rules[o.path];if(!rule)return null;
    const [key,label,calc,op,condition,kind]=rule;
    const eligible=Object.keys(build).filter(i=>build[i]===o.id&&layout.slots[i]&&layout.slots[i].type!=='container_slot');
    const relic=kind==='relic'||kind==='fall';
    const excluded=slot!=null&&layout.slots[slot]?.type==='container_slot';
    const inactive=relic&&layout.slots[eligible[0]]?.type!=='awake_relics_slot';
    const stat=report.entries.find(s=>s.key===key),n=stat.value;
    const value=calc(n,inputs[kind]);
    const step=kind==='lost'?`× 已损 ${inputs.lost}% × 2`:kind==='fall'?(inputs.fall<3?'· 未达 3 格':`× ${inputs.fall} ÷ 3`):op;
    const formula=`${stat.name} ${fmt(n)} ${step} → ${fmt(value)}`;
    let note=condition;
    if(eligible.length>1)note+=' 同名触发只算一次，基础属性仍按件数累计。';
    if(relic)note='遗物化 · '+note;
    if(excluded)note='该格为容器槽，不触发器官效果。';
    else if(inactive)note='需在遗物觉醒槽生效，此数值为满足条件时的预估。'+note;
    return {label,value,formula,note,kind,excluded,inactive,installed:eligible.length>0};
  }
  function card(o,report,slot,heading){
    const e=estimate(o,report,cavity(),state.build,slot);if(!e)return '';
    const {kind,excluded,inactive,installed}=e;
    const title=heading?o.name:excluded?'当前槽位':installed?'当前构筑 · 效果预估':'当前面板试算 · 未装入';
    if(excluded)return `<div class="effect-card"><strong>${esc(title)}</strong><p>${esc(e.note)}</p></div>`;
    const input=kind==='lost'||kind==='fall'?`<label>${kind==='lost'?'已损生命':'坠落高度'} <input type="range" data-scenario="${kind}" min="0" max="${kind==='lost'?100:60}" step="1" value="${inputs[kind]}"><output>${inputs[kind]}${kind==='lost'?'%':' 格'}</output></label>`:'';
    return `<div class="effect-card" data-effect="${esc(o.path)}"><div class="effect-head"><strong>${esc(title)}</strong><small>${inactive?'未激活':installed?'单次':'仅参考'}</small></div>
      <div class="effect-result">${esc(e.label)}<b>${fmt(e.value)} 点</b></div>${input}
      <div class="effect-formula">${esc(e.formula)}</div><p>${esc(e.note)}</p>${installed?'':'<p>只代入现有面板，不模拟装入后的属性变化。</p>'}</div>`;
  }
  function render(report){
    const selected=state.organById.get(state.build[state.slotSel]);
    const detail=state.organById.get(state.selected);
    for(const [id,organ,slot] of [['#slotEstimate',selected,state.slotSel],['#codexEstimate',detail,null]]){
      const box=$(id);if(box)box.innerHTML=organ?card(organ,report,slot,false):'';
    }
    const list=placedOrgans(state.build).map(o=>{
      const e=estimate(o,report,cavity(),state.build,null);
      return e?.installed?card(o,report,null,true):'';
    }).join('');
    $('#playerEffects').innerHTML=list?'<h3>器官效果预估</h3>'+list:'';
  }
  function init(){
    document.addEventListener('input',event=>{
      const slider=event.target,kind=slider.dataset.scenario;
      if(!Object.hasOwn(inputs,kind))return;
      inputs[kind]=slider.valueAsNumber;
      const report=PlayerStats.current();
      for(const field of document.querySelectorAll(`[data-scenario="${kind}"]`)){
        const block=field.closest('.effect-card'),o=state.organById.get('kubejs:'+block.dataset.effect);
        const e=estimate(o,report,cavity(),state.build,null);
        field.value=inputs[kind];field.nextElementSibling.value=inputs[kind]+(kind==='lost'?'%':' 格');
        block.querySelector('.effect-result b').textContent=fmt(e.value)+' 点';
        block.querySelector('.effect-formula').textContent=e.formula;
      }
    });
  }
  return {estimate,init,render};
})();
