'use strict';
// Explanations use the public score dictionary; numerical rules follow the pack's
// chestcavity.json, OrganUpdateListeners and domain/organ/organ_score scripts.
const Attributes = (() => {
  const extra = {
    nerves:'影响攻击和挖掘速度。以默认玩家的 1 点为基准，每多 1 点，攻击和挖掘速度各增加基础值的 10%。降到 0 或更低时无法移动。',
    health:'影响最大生命值，不是当前血量。默认心脏的 1 点健康已经包含在 20 点生命里。换成健康 +2 的心脏，其他不变时，生命上限变为 21。',
    crit_chance:'提升致命一击的触发概率。每点增加 1 个百分点。例如原本为 5%，再加 3 点就变为 8%。',
    crit_damage:'提升致命一击的伤害倍率。每点增加 0.05 倍。例如原本为 1.5 倍，增加 2 点后为 1.6 倍。',
    strength:'影响攻击力。每比默认玩家的 2 点力量多 1 点，增加 1 点攻击力，然后再算百分比加成。',
    speed:'影响步行速度。每比默认玩家多 1 点，增加基础移动速度的 2.5%。神经效率不足时依然无法移动。',
    defense:'影响护甲。默认玩家有 2 点防御，超过基准的每点防御增加 0.5 点护甲；护甲不等于固定减伤百分比。',
    luck:'影响部分战利品和技能。相对默认玩家的 1 点幸运，每增减 1 点，幸运属性相应增减 1。',
    knockback_resistant:'降低受击时的击退。每比默认值多 1 点，击退抗性增加 10 个百分点。',
    extreme_fitness:'每点提供 3% 最大生命值加成，与同类基础百分比相加，再计算独立倍率。',
    extreme_strength:'每点提供 3% 攻击力加成，与同类基础百分比相加。',
    dragon_blood:'每点提高 1% 攻击力，还会影响护甲破坏和龙息等效果。',
    magic_capacity:'每点增加 10 点最大法力值。魔法羁绊的额外加成另算。',
    attack_dodge:'影响闪避攻击的概率。每点向闪避属性增加 3 个百分点，实际概率受游戏上限和攻击类型限制。',
    potential_score:'尚未确定的属性。填写实际培养值后，再按对应的属性换算。'
  };
  const describe = key => extra[key.split(':').pop()] || state.scores[key]?.desc || '没有可用的说明。';
  function term(key) {
    return `<button type="button" class="attr-term" data-explain="${esc(key)}" aria-haspopup="dialog" title="${esc(describe(key))}">${esc(state.scores[key]?.name || key)}</button>`;
  }
  function init() {
    const dialog=$('#attributeBook'), input=$('#attrQuery'), list=$('#attrList');
    let exact='';
    function search(){
      const query=input.value.trim().toLowerCase();
      const keys=Object.keys(state.scores).filter(k=>exact?k===exact:
        `${k} ${state.scores[k].name} ${describe(k)} ${k.includes('crit_')?'暴击':''}`.toLowerCase().includes(query) || Pinyin.matches(state.scores[k].name,query));
      $('#attrCount').textContent=`${keys.length} 项`;
      list.innerHTML=keys.map(k=>`<article><h3>${esc(state.scores[k].name)}</h3><p>${esc(describe(k))}</p></article>`).join('') || '<p class="hint">没有找到这个词条。试试「攻击」或「神经」。</p>';
      list.scrollTop=0;
    }
    document.addEventListener('click', e=>{
      const button=e.target.closest('[data-explain]');if(!button)return;
      exact=button.dataset.explain;input.value=state.scores[exact]?.name||'';search();
      dialog.showModal();$('#attrClose').focus({preventScroll:true});
    });
    input.addEventListener('input',()=>{exact='';search()});
    $('#attrAll').onclick=()=>{input.value=exact='';search()};
    $('#attrClose').onclick=()=>dialog.close();
    dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close()});
  }
  return {term,init};
})();
