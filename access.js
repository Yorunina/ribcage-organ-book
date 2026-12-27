'use strict';

// The public registry is usable on its own. The extra catalog is decrypted only
// after an explicit unlock and is never cached in local/session storage.
const PreviewAccess = (() => {
  let unlocked=false, only=false, ids=null, attempt=0;
  const bytes = s => Uint8Array.from(atob(s), c=>c.charCodeAt(0));
  async function decrypt(password, load) {
    if (!globalThis.crypto?.subtle) throw Error('请用支持安全连接的浏览器打开图鉴。');
    const pack=await load('preview-pack.json').catch(()=>null);
    if (!pack || pack.version!==1) throw Error('预览资源暂时无法读取，请刷新后再试。');
    const encoder=new TextEncoder();
    const material=await crypto.subtle.importKey('raw',encoder.encode(password),'PBKDF2',false,['deriveKey']);
    const key=await crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt:bytes(pack.salt),iterations:750000},material,{name:'AES-GCM',length:256},false,['decrypt']);
    const decrypted=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes(pack.iv),additionalData:encoder.encode('OrganBook/preview/v1')},key,bytes(pack.data)).catch(()=>null);
    if (!decrypted) throw Error('密码不正确，请重试。');
    return JSON.parse(new TextDecoder().decode(decrypted));
  }
  function setFilter(value) {
    only=value;
    $('#devOnly').setAttribute('aria-pressed',String(value));
  }
  function apply(data) {
    const patches=new Map(data.patches.map(o=>[o.id,o]));
    const extra=data.extra.map(o=>({...o,preview:true,previewImage:data.textures[o.textureUrl]}));
    const merged=state.organs.map(o=>patches.get(o.id)||o).concat(extra);
    ids=data.ids;
    unlocked=true;
    indexCatalog(merged,data.bonds,data.events);
    document.body.classList.add('is-developer');
    for (const id of ['#devRail','#devHome']) {
      $(id).setAttribute('aria-pressed','true');
      $(id).querySelector('span').textContent='退出开发者模式';
    }
    $('#devOnly').hidden=false;
    $('#devOnly small').textContent=extra.length;
    $('.portals [href="#codex"] small').textContent=`${merged.length} 个器官`;
    renderCodexFilters();renderBondList();renderLibraryGroups();renderLibrary();
    state.selected=null;
    $('#resetFilters').click();
    if (!$('#view-codex').classList.contains('active')) navigate('codex');
    $('#devOnly').focus({preventScroll:true});
  }
  function init(load) {
    const dialog=$('#devDialog'), field=$('#devPassword'), submit=$('#devSubmit'), message=$('#devError');
    function open(){
      if (!unlocked && !$('#view-home.active #homeEye #optic.alert')) return;
      closeDrawers();
      field.value='';field.disabled=unlocked;field.parentElement.hidden=unlocked;
      submit.disabled=false;message.textContent='';
      $('#devHelp').textContent=unlocked ? '退出将重新载入图鉴，未保存的构筑和编辑内容会清空。' : '输入密码查看开发中的器官。仅当前页面有效，刷新后自动锁定。';
      submit.textContent=unlocked?'退出模式':'解锁';
      dialog.showModal();(unlocked?$('#devCancel'):field).focus();
    }
    $('#devHome').onclick=$('#devRail').onclick=open;
    $('#devOnly').onclick=()=>{const next=!only;closeDrawers();$('#resetFilters').click();setFilter(next);renderGrid()};
    $('#devCancel').onclick=()=>dialog.close();
    dialog.onclose=()=>{attempt++;field.value='';};
    $('#devForm').onsubmit=async e=>{
      e.preventDefault();
      if (unlocked){
        history.replaceState(null,'',location.href.split(/[?#]/)[0]+'#codex');
        location.reload();return;
      }
      if (submit.disabled || !field.value) return;
      const current=++attempt;
      submit.disabled=true;submit.textContent='正在解锁…';message.textContent='';
      try {
        const task=decrypt(field.value,load);field.value='';
        const payload=await task;
        if (!dialog.open || current!==attempt) return;
        dialog.close();apply(payload);
      } catch (error) {
        if (current!==attempt || !dialog.open) return;
        message.textContent=error.message;field.focus();
      } finally {
        if(current===attempt){submit.disabled=false;submit.textContent='解锁';}
      }
    };
    window.addEventListener('pageshow',e=>{if(e.persisted && unlocked)location.reload()});
  }
  const contains = build => unlocked && Object.values(build[1]).some(id=>state.organById.get(id)?.preview);
  return {init, setFilter, contains, get enabled(){return unlocked},get only(){return only},get ticketIds(){return ids}};
})();
