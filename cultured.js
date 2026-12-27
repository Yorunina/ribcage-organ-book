// Per-slot cultivated values. The third build field is optional on legacy and fixed-only builds.
const Cultured = (() => {
  const maxRows = o => o.path==='parasitic_tumor' ? 1 : o.rollKeys.length;
  function check(items, raw = {}, db = state) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw Error('培养数据格式错误');
    const clean={};
    for (const [pos,values] of Object.entries(raw)) {
      const keys=Object.hasOwn(items,pos) && db.organById.get(items[pos])?.rollKeys;
      if (!keys || !values || typeof values!=='object' || Array.isArray(values)) throw Error('培养数据与槽位不匹配');
      if (Object.keys(values).length>maxRows(db.organById.get(items[pos]))) throw Error('寄生肿瘤只能填写一条培养属性');
      const record={};
      for (const [key,num] of Object.entries(values)) {
        if (!keys.includes(key) || !Number.isFinite(num) || Math.abs(num)>9999999 || Number(num.toFixed(2))!==num) throw Error('请检查培养属性与数值（最多两位小数）');
        record[key]=num;
      }
      if (Object.keys(record).length) clean[pos]=record;
    }
    return clean;
  }
  function pack(id,items,values,db=state) {
    const clean=check(items,values,db);
    return Object.keys(clean).length ? [id,items,clean] : [id,items];
  }
  function current() {return pack(state.cavityId,{...state.build},state.rolls);}
  function format(values) {
    return Object.entries(values||{}).map(([k,v])=>`${state.scores[k].name} ${v>0?'+':''}${v}`).join(' · ');
  }
  function explain(o) {
    if (o.rollHelp) return o.rollHelp;
    if (o.path==='unformed_tumor') return '只填现在能看到的属性。培育成型前，隐藏的潜在属性不计入合计。';
    if (o.path==='rosy_tumor') return '按成品上的最终数值填写，包括玫瑰化。这里不会再给数值翻倍。';
    if (o.path==='parasitic_tumor') return '只填这枚寄生肿瘤自身的一条属性。此处不模拟转移到其他器官。';
    return '照游戏里这件器官显示的数值填写。只影响当前格子，同名器官可分别设置。';
  }
  function open(id,pos,initial,commit) {
    const o=state.organById.get(id), dialog=$('#rollDialog'), list=$('#rollList');
    const keys=o.rollKeys;
    $('#rollTarget').innerHTML=`${icon(o.id,40)}<span><b>${esc(o.name)}</b><small>第 ${+pos+1} 格 · ${esc(o.rollLabel||'培养属性')}</small></span>`;
    $('#rollHelp').textContent=explain(o);
    $('#rollError').textContent='';list.replaceChildren();
    const save=$('#rollSave');save.textContent=initial?'保存修改':'确认放入';
    const rows=()=>[...list.children];
    function update(){
      const used=new Set(rows().map(row=>row.querySelector('select').value));
      for (const row of rows()) {
        const field=row.querySelector('select');
        for(const opt of field.options)opt.disabled=opt.value!==field.value && used.has(opt.value);
        row.querySelector('button').disabled=list.children.length===1;
      }
      $('#rollAdd').disabled=used.size>=maxRows(o);
      $('#rollAdd').hidden=maxRows(o)===1;
      $('#rollError').textContent='';
    }
    function add(key,value) {
      const row=document.createElement('div');row.className='roll-line';
      row.innerHTML=`<select aria-label="属性">${keys.map(k=>`<option value="${esc(k)}">${esc(state.scores[k].name)}</option>`).join('')}</select>
        <input aria-label="属性数值" type="text" inputmode="decimal" maxlength="14" placeholder="例如 1.25" autocomplete="off">
        <button type="button" aria-label="切换正负号" title="切换正负号" class="roll-sign">±</button><button type="button" aria-label="移除属性" class="roll-del">×</button>`;
      const input=row.querySelector('input'),select=row.querySelector('select');
      select.value=key;input.value=value??'';
      select.onchange=update;
      row.querySelector('.roll-sign').onclick=()=>{input.value=input.value.startsWith('-')?input.value.slice(1):'-'+input.value.replace(/^\+/, '');input.focus()};
      row.querySelector('.roll-del').onclick=()=>{if(rows().length>1){row.remove();update()}};
      list.append(row);update();return input;
    }
    const entries=Object.entries(initial||{});
    if(entries.length)entries.forEach(([k,v])=>add(k,v));else add(keys.includes('chestcavity:strength')?'chestcavity:strength':keys[0]);
    $('#rollAdd').onclick=()=>{
      const key=keys.find(k=>!rows().some(row=>row.querySelector('select').value===k));
      if(key)add(key).focus();
    };
    $('#rollCancel').onclick=()=>dialog.close();
    $('#rollForm').onsubmit=e=>{
      e.preventDefault();const values={};
      for(const row of rows()) {
        const input=row.querySelector('input'),field=row.querySelector('select');
        const key=field.value, str=input.value.trim().replace(/[−－]/g,'-').replace('。','.').replace('＋','+');
        if(!/^[+-]?(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(str)||Math.abs(Number(str))>9999999){
          $('#rollError').textContent=`请填写${state.scores[key].name}，支持负数和最多两位小数。`;input.focus();return;
        }
        if(Object.hasOwn(values,key)){$('#rollError').textContent='每个属性只需填写一次。';return;}
        values[key]=Number(str);
      }
      dialog.close();commit(check({[pos]:id},{[pos]:values})[pos]);
    };
    dialog.showModal();dialog.querySelector('.roll-content').scrollTop=0;list.querySelector('input').focus();list.querySelector('input').select();
  }
  return {open,check,pack,current,format,explain};
})();
if(typeof module!=='undefined' && module.exports) module.exports=Cultured;
