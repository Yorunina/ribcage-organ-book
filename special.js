'use strict';

// Slots contain either a registered organ ID or a validated template instance.
// A template describes an item; evaluators consume the same slot map without
// changing the organ registry, the user's rolls or any other calculator.
const Special = (() => {
  const cakeData = {"minecraft:cake":[14,2.8],"bakery:strawberry_cake":[20,14],"bakery:sweetberry_cake":[20,14],"bakery:chocolate_cake":[20,14],"bakery:chocolate_gateau":[20,14],"bakery:bundt_cake":[20,14],"bakery:linzer_tart":[20,14],"bakery:apple_pie":[20,14],"bakery:glowberry_tart":[20,14],"bakery:chocolate_tart":[20,14],"bakery:pudding":[20,14],"create:blaze_cake":[18,18],"create:creative_blaze_cake":[24,48]};
  const cakeNames = ['原版蛋糕','草莓蛋糕','甜莓蛋糕','巧克力蛋糕','巧克力奶油蛋糕','环形蛋糕','林茨塔','苹果派','发光浆果塔','巧克力塔','布丁','烈焰蛋糕','创造烈焰蛋糕'];
  const kinds = {
    food:{label:'普通食物',fields:'meal',hint:'按饥饿度和饱和度计算'},
    sweet:{label:'甜品',fields:'meal',hint:'甜品腺强化攻击收益'},
    beer:{label:'啤酒',fields:'meal',hint:'啤酒腺将两项转为攻击'},
    cake:{label:'整块蛋糕',fields:'cake',hint:'需甜品腺位于消化槽'},
    wine:{label:'葡萄酒',fields:'wine',hint:'需啤酒腺位于消化槽'},
    item:{label:'通用占位物',fields:'none',hint:'只占槽，不提供器官属性'}
  };
  const is = v => v !== null && typeof v==='object' && !Array.isArray(v);
  const number = (x,label,base,max=9999) => {
    if(!Number.isFinite(x)||x<0||x>max||Math.round(x*base)/base!==x)throw Error(`请检查${label}（0–${max}${base===1?'，整数':'，最多两位小数'}）`);
    return x;
  };
  function check(input) {
    if(!is(input)||typeof input.kind!=='string'||!Object.hasOwn(kinds,input.kind))throw Error('未知特殊物品类型');
    const out={kind:input.kind};
    for(const key of ['name','id']) {
      if(input[key]===undefined || input[key]==='')continue;
      if(typeof input[key]!=='string'||input[key].length>(key==='id'?100:36)||/[\x00-\x1f]/.test(input[key]))throw Error('物品名称或 ID 格式错误');
      const value=input[key].trim();
      if(key==='id' && !/^[a-z0-9_.-]+:[a-z0-9_./-]+$/.test(value))throw Error('物品 ID 应为命名空间:物品名，例如 minecraft:cooked_beef');
      if(value)out[key]=value;
    }
    switch(kinds[out.kind].fields) {
      case 'meal':
        out.h=number(input.h,'饥饿度',1);out.s=number(input.s,'饱和度',100);
        if(!out.h && out.s)throw Error('饥饿度为 0 时请将饱和度填为 0');
        if(input.half!==undefined && typeof input.half!=='boolean')throw Error('半消化标记无效');
        if(input.half)out.half=true;
        break;
      case 'cake':
        if(typeof input.cake!=='string'||!Object.hasOwn(cakeData,input.cake))throw Error('请选择游戏支持的整块蛋糕');
        out.cake=input.cake;delete out.id;delete out.name;break;
      case 'wine':out.age=number(input.age,'酒龄',1);break;
    }
    if(input.sim!==undefined) {
      if(out.id || ['cake','item'].includes(out.kind))throw Error('已指定物品不能同时模拟不同种类');
      out.sim=number(input.sim,'模拟编号',1,65535);
    }
    return out;
  }
  const label=x=>x.name || (x.cake ? cakeNames[Object.keys(cakeData).indexOf(x.cake)] : x.id || kinds[x.kind].label);
  const identity=x=>x.sim!==undefined ? 'simulation:'+x.sim : x.cake || x.id || 'name:'+label(x).toLowerCase();
  const display=x=>label(x)+(x.sim!==undefined?' · 模拟 '+x.sim:'');
  const count=slots=>Object.values(slots).filter(is).length;
  function describe(items) {
    const all=Object.keys(items).length, other=count(items);
    return other ? `${all-other} 件器官 · ${other} 件特殊物品` : `${all} 件器官`;
  }
  function targets(layout,slots,first=null) {
    const storage=[],ordinary=[];
    layout.slots.forEach((slot,i)=>{
      if(slots[i]||i===first)return;
      if(slot.type==='container_slot')storage.push(i);
      else if(!slot.type||slot.type==='default')ordinary.push(i);
    });
    return [...(first==null?[]:[first]),...storage,...ordinary];
  }
  function plan(layout,items,first,raw,qty,distinct) {
    const item=check(raw),positions=targets(layout,items,first);
    if(first!=null && (!Number.isInteger(first)||!layout.slots[first]))throw Error('无效的目标槽位');
    if(!Number.isInteger(qty)||qty<1||qty>positions.length)throw Error(`可用 ${positions.length} 格，请调整数量`);
    if(distinct && (item.id || item.cake || item.kind==='item'))throw Error('指定 ID 或蛋糕时按同种计算');
    const used=new Set(Object.values(items).filter(is).map(x=>x.sim));
    let serial=1;
    return Object.fromEntries(positions.slice(0,qty).map(i=>{
      if(!distinct)return [i,{...item}];
      while(used.has(serial))serial++;
      return [i,{...item,sim:serial++}];
    }));
  }
  // Game tooltips use placeholders; show the script conversion instead of the
  // ambiguous saturation multiplier in the original extracted tooltip.
  function effects(o){
    if(o.path==='king_of_stomach')return [
      '胸腔内的普通食物：每点饥饿度提高 0.25 点最大生命值，每点实际饱和度提高 0.5 点攻击力。',
      '相同食物 ID 通常只生效一次。大胃王在暴食槽时，食物的两项加成都翻倍。',
      '在构筑器的「特殊物品」中填写食物数值，可预估总收益。'];
    if(o.path==='sweets_gland')return ['配合大胃王：甜品每点饥饿度提高 0.25 点最大生命值，每点实际饱和度提高 2 点攻击力。放在消化槽可使整块蛋糕按专用表生效。'];
    if(o.path==='beer_gland')return ['配合大胃王：啤酒每点饥饿度和实际饱和度各提高 2 点攻击力。放在消化槽可使啤酒重复生效，葡萄酒改为按酒龄增加攻击力。'];
    return o.effectsResolved?.length ? o.effectsResolved : o.effects || [];
  }
  const fmt=v=>Math.round(v*10000)/10000;
  // Matches the inventory scan in food/king_of_stomach.js. Use actual saturation
  // points, not the saturation modifier. The first applicable item wins by ID.
  function evaluate(layout,items) {
    const types=layout.slots;
    const find=(id)=>types.findIndex((s,i)=>s.type!=='container_slot' && items[i]==='kubejs:'+id);
    const king=find('king_of_stomach');
    const gland=id=>{const i=find(id);return i<0 ? 0 : types[i].type==='digest_slot'?2:1};
    const sweet=gland('sweets_gland'),beer=gland('beer_gland');
    const multiplier=king>=0 && types[king].type==='gula_slot'?2:1;
    const result={king,beer,sweet,multiplier,hp:0,attack:0,foods:0,effective:0,duplicates:0,simulated:0,slots:{}};
    const seen=new Set();
    types.forEach((_,pos)=>{
      const x=items[pos];if(!is(x))return;
      const row={hp:0,attack:0,reason:'',active:false};result.slots[pos]=row;
      if(x.kind==='item'){row.reason='仅占位';return;}
      result.foods++;
      if(x.sim!==undefined)result.simulated++;
      if(king<0){row.reason='未装备生效中的大胃王';return;}
      const key=identity(x);
      if(seen.has(key)){row.reason='同种重复，未生效';result.duplicates++;return;}
      if(x.kind==='cake') {
        if(sweet!==2){row.reason='甜品腺须在消化槽';return;}
        const [h,s]=cakeData[x.cake];row.hp=h/4;row.attack=s*2;row.reason='蛋糕 · 甜品腺';
      } else if(x.kind==='wine') {
        if(beer!==2){row.reason='啤酒腺须在消化槽';return;}
        row.attack=x.age;row.reason='酒龄转化';
      } else {
        const h=x.h+(x.half?2:0),s=x.h?x.s*h/x.h:0;
        if(x.kind==='beer' && beer){
          row.attack=(h+s)*2;row.reason=beer===2?'啤酒腺 · 可重复':'啤酒腺';
        }else{
          const dessert=x.kind==='sweet' && sweet;
          row.hp=h/4;row.attack=s*(dessert?2:.5);row.reason=dessert?'甜品腺':'普通食物';
        }
      }
      if(x.kind!=='beer' || beer!==2)seen.add(key);
      row.hp*=multiplier;row.attack*=multiplier;row.active=true;
      result.hp+=row.hp;result.attack+=row.attack;result.effective++;
      row.hp=fmt(row.hp);row.attack=fmt(row.attack);
    });
    result.hp=fmt(result.hp);result.attack=fmt(result.attack);
    return result;
  }
  return {kinds,is,check,targets,plan,evaluate,count,describe,display,cakeData,cakeNames,effects};
})();
if(typeof module!=='undefined' && module.exports)module.exports=Special;

// Shared special-item editor for the library, empty-slot picker and guide stages.
const ItemUI = (() => {
  const S=Special;
  const options=()=>Object.entries(S.kinds).map(([key,v])=>`<option value="${key}">${v.label}</option>`).join('');
  function facts(x) {
    if(x.kind==='item')return '普通占位 · 无属性';
    if(x.kind==='wine')return `酒龄 ${x.age} 年`;
    const [h,s]=x.cake?S.cakeData[x.cake]:[x.h,x.s];
    return `饥饿度 ${h} · 饱和度 ${s}${x.half?' · 半消化':''}`;
  }
  function tip(x,row){
    return [S.display(x),facts(x),row.active?`${row.reason} · 生命上限 +${row.hp} · 攻击力 +${row.attack}`:row.reason].join('\n');
  }
  function detail(x,row) {
    return `<div class="slot-detail-head">${icon(x,32)}<span><b>${esc(S.display(x))}</b><small>${S.display(x)===S.kinds[x.kind].label ? '特殊物品' : S.kinds[x.kind].label}</small></span></div>
      <div class="item-facts">${esc(facts(x))}${x.id||x.cake?`<br>${esc(x.id||x.cake)}`:''}<br>${esc(row.reason)}</div>
      ${row.active?gains(row):''}`;
  }
  function gains(r){
    return `<div class="food-gains"><span>最大生命值<b>+${r.hp}</b></span><span>攻击力<b>+${r.attack}</b></span></div>`;
  }
  function summary(r){
    if (r.king<0 && !r.foods) return '';
    const gland=(n,name)=>n?`<span>${name}${n===2?' · 消化槽':''}</span>`:'';
    return `<div class="meal-head"><h3>大胃王</h3><small>${r.king<0?'未生效':r.multiplier===2?'暴食槽 ×2':'基础倍率 ×1'}</small></div>
      ${r.king<0?'<p class="hint">将大胃王放入非容器槽后计算食物收益。</p>':gains(r)}
      <div class="meal-count">食物 ${r.foods} 格 · 生效 ${r.effective} 格${r.duplicates?` · 重复 ${r.duplicates} 格`:''}</div>
      <div class="meal-tags">${gland(r.beer,'啤酒腺')}${gland(r.sweet,'甜品腺')}${r.simulated?`<span>模拟 ${r.simulated} 种</span>`:''}</div>
      ${r.king>=0?'<small class="meal-note">预估玩家属性增量，不并入胸腔健康与力量。</small>':''}
      ${r.duplicates?'<small class="meal-note">灰色 × 表示重复，点选后仍可修改。</small>':''}`;
  }
  function open(layout,slots,first,kind,commit) {
    const dialog=$('#itemDialog'), form=$('#itemForm');
    const old=first!=null && S.is(slots[first]) ? slots[first] : null;
    const limit=old?1:S.targets(layout,slots,first).length;
    form.reset();form.querySelector('details').open=!!old?.id;
    $('#itemKind').value=old?.kind||kind;
    $('#itemName').value=old?.name||'';$('#itemId').value=old?.id||'';
    $('#itemH').value=old?.h??8;$('#itemS').value=old?.s??12.8;$('#itemHalf').checked=!!old?.half;
    $('#itemAge').value=old?.age??1;$('#itemCake').value=old?.cake||'minecraft:cake';
    $('#itemQty').max=limit;$('#itemBatch').hidden=!!old;
    $('#itemSave').textContent=old?'保存修改':'确认放入';
    $('#itemCaption').textContent=first==null?'批量填充':`第 ${first+1} 格`;
    $('#itemCapacity').textContent=`可用 ${limit} 格`;
    let pending;
    function refresh(){
      const type=$('#itemKind').value, category=S.kinds[type].fields;
      const qty=old?1:$('#itemQty').valueAsNumber;
      const ident=$('#itemId').value.trim(),name=$('#itemName').value.trim();
      const distinctAllowed=qty>1 && type!=='item' && type!=='cake' && !ident;
      $('#itemRepeatRow').hidden=!distinctAllowed;
      if ($('#itemId').value && type!=='cake')$('#itemIdentity details').open=true;
      const distinct=distinctAllowed && $('#itemRepeat').value==='distinct';
      $('#itemMeal').hidden=category!=='meal';$('#itemWine').hidden=category!=='wine';
      $('#itemCakeRow').hidden=type!=='cake';$('#itemIdentity').hidden=type==='cake';
      $('#itemIcon').innerHTML=icon({kind:type},38);
      $('#itemHint').textContent=type==='cake'?'按游戏内整块蛋糕的固定数据计算，同种只生效一次。':
        type==='wine'?'仅模拟酒龄转化，需要啤酒腺位于消化槽。':
        type==='item'?'可代表任意物品。只占用槽位，不计入器官数量、羁绊或食物加成。':
        '填单件食物的原始数值。饱和度填实际恢复量，不是倍率；半消化会自动重算。';
      $('#itemError').textContent='';pending=null;
      try {
        const x={kind:type,name,id:ident};
        if (category==='meal')Object.assign(x,{h:$('#itemH').valueAsNumber,s:$('#itemS').valueAsNumber,half:$('#itemHalf').checked});
        if (type==='wine')x.age=$('#itemAge').valueAsNumber;
        if (type==='cake')x.cake=$('#itemCake').value;
        if (old?.sim!==undefined && old.kind===type && !ident && name===(old.name||''))x.sim=old.sim;
        pending=S.plan(layout,slots,first,x,qty,distinct);
        const next=S.evaluate(layout,{...slots,...pending});
        const valid=Object.keys(pending).filter(i=>next.slots[i]?.active).length;
        const preview=$('#itemForecast');
        preview.innerHTML=type==='item'?`占用 ${qty} 格，不提供食物收益。`:
          next.king<0?'当前未装备生效中的大胃王，可先放入食物。':
          `<div class="meal-head"><b>放入后 · 大胃王合计</b><small>本次生效 ${valid} / ${qty}</small></div>${gains(next)}
           ${valid<qty?`<small>${esc(Object.keys(pending).map(i=>next.slots[i]).find(v=>!v.active)?.reason||'')}。按槽位顺序计算。</small>`:''}`;
        if (distinct)preview.innerHTML+='<small>按不同种类的平均值估算，不代表游戏内有足够多的同属性食物。</small>';
      } catch(error) {$('#itemForecast').textContent='';$('#itemError').textContent=error.message;}
    }
    form.oninput=refresh;
    $('#itemFill').onclick=()=>{$('#itemQty').value=limit;refresh();};
    form.onsubmit=e=>{e.preventDefault();refresh();if(!pending)return;dialog.close();commit(pending)};
    refresh();dialog.showModal();$('.item-content').scrollTop=0;$('#itemKind').focus();
  }
  function builder(first=null,kind='food'){
    open(cavity(),state.build,first,kind,add=>{
      for(const [i,x]of Object.entries(add))setSlot(+i,x);
      state.slotSel=first??Number(Object.keys(add)[0]);renderSlots();
      if(matchMedia('(max-width:700px)').matches)$('#slotgrid').scrollIntoView({block:'center'});
    });
  }
  function init(){
    const library=$('#organLibrary');
    function choose(active){
      library.classList.toggle('show-items',active);
      $('#librarySpecial').setAttribute('aria-pressed',String(active));$('#libraryOrgans').setAttribute('aria-pressed',String(!active));
      $('#itemLibrary').hidden=!active;
    }
    $('#librarySpecial').onclick=()=>choose(true);$('#libraryOrgans').onclick=()=>choose(false);
    $('#itemKind').innerHTML=options();
    $('#itemCake').innerHTML=Object.entries(S.cakeData).map(([id,pair],i)=>`<option value="${id}">${S.cakeNames[i]} · ${pair.join(' / ')}</option>`).join('');
    $('#itemLibrary').innerHTML=Object.entries(S.kinds).map(([key,info])=>`<button class="template-button library-card" data-kind="${key}" type="button">${icon({kind:key},30)}<span class="library-card-body"><b>${info.label}</b><small>${info.hint}</small></span></button>`).join('');
    $('#itemLibrary').onclick=e=>{const item=e.target.closest('[data-kind]');if(item)builder(null,item.dataset.kind)};
    $('#itemCancel').onclick=()=>$('#itemDialog').close();
    $('#pickSpecial').onclick=()=>{const pos=state.pickSlot;closePicker();builder(pos)};
    $('#addMeal').onclick=()=>builder();
  }
  return {init,open,builder,summary,detail,tip};
})();
