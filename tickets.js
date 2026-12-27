'use strict';

const Tickets = (() => {
  const site = 'https://yorunina.github.io/ribcage-organ-book/';
  const utf8 = new TextEncoder(), reader = new TextDecoder();
  const signature = [137,80,78,71,13,10,26,10];
  const dataKey = 'RibCage.ShareCode';
  let importing = false, messageTimer;
  const inBuilder = () => $('#view-builder').classList.contains('active');

  function status(text, failed = false) {
    const result = inBuilder() ? $('#ticketResult') : $('#ticketNotice');
    result.textContent = text;
    result.classList.toggle('error', failed);
    if (result.id === 'ticketNotice') {
      result.hidden = false;
      clearTimeout(messageTimer);
      messageTimer = setTimeout(() => { result.hidden = true; }, 3400);
    }
  }

  function init() {
    initDialog();
    const file = $('#ticketFile'), drop = $('#ticketDrop');
    drop.onclick = () => file.click();
    file.onchange = () => { const chosen = file.files[0]; file.value = ''; if (chosen) receive(chosen); };
    $('#ticketExport').onclick = () => open();
    const hasFiles = e => e.dataTransfer?.types.includes('Files') && !e.target.closest('input[type=file]');
    const leave = () => document.body.classList.remove('ticket-incoming');
    document.addEventListener('dragover', e => {
      if (!hasFiles(e)) { leave(); return; }
      e.preventDefault();
      if ($('dialog[open]')) return;
      e.dataTransfer.dropEffect = 'copy';
      document.body.classList.add('ticket-incoming');
    });
    document.addEventListener('dragleave', e => { if (!e.relatedTarget) leave(); });
    document.addEventListener('dragend', leave);
    document.addEventListener('drop', e => {
      leave();
      if (!hasFiles(e)) return;
      e.preventDefault();
      if ($('dialog[open]')) return;
      if (e.dataTransfer.files.length !== 1) return status('一次只投入一张构筑票。', true);
      receive(e.dataTransfer.files[0]);
    });
    document.addEventListener('paste', e => {
      if ($('dialog[open]') || e.target.closest('input,textarea,[contenteditable=true]')) return;
      const image = e.clipboardData?.files[0];
      const text = e.clipboardData?.getData('text/plain').trim();
      if (image || (inBuilder() && text)) { e.preventDefault(); receive(image || text); }
    });
  }

  function checksum(bytes) {
    let crc = -1;
    for (const byte of bytes) {
      crc ^= byte;
      for (let j=0; j<8; j++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
    return (crc ^ -1) >>> 0;
  }
  // Read only uncompressed, bounded PNG text. Never execute or navigate to embedded links.
  function embedded(bytes) {
    if (!signature.every((n,i) => bytes[i] === n)) return null;
    if (bytes.length<45 || reader.decode(bytes.subarray(-8,-4))!=='IEND') return null;
    const view = new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
    for (let i=8; i+12<=bytes.length;) {
      const length = view.getUint32(i), end = i+8+length;
      if (end+4>bytes.length) break;
      const type = view.getUint32(i+4);
      if (type === 0x49454e44) break;
      if ((type === 0x69545874 || type === 0x74455874) && length < 132000) {
        const data = bytes.subarray(i+8,end);
        const sep = data.indexOf(0);
        if (sep === dataKey.length && reader.decode(data.subarray(0,sep)) === dataKey && checksum(bytes.subarray(i+4,end)) === view.getUint32(end)) {
          let offset = sep+1;
          if (type === 0x69545874) {
            if (data[offset] !== 0 || data[offset+1] !== 0) return null;
            const lang = data.indexOf(0,offset+2), translated = data.indexOf(0,lang+1);
            if (lang < 0 || translated < 0) return null;
            offset = translated+1;
          }
          return reader.decode(data.subarray(offset)).trim();
        }
      }
      i=end+4;
    }
    return null;
  }

  function checked(code, strict = true) {
    try {
      const build = readShareCode(code,strict);
      if (Object.keys(build[1]).length) return build;
    } catch {}
    throw new Error('构筑数据无效或与当前版本不兼容，未改动现有构筑。');
  }
  async function fromLink(text) {
    if (!text || text.length>132000) throw new Error('未发现构筑数据。');
    if (/^[\w-]+$/.test(text)) return checked(text);
    let url;
    try { url = new URL(text); } catch { throw new Error('无法识别构筑票。'); }
    if (url.origin !== new URL(site).origin || !/^\/ribcage-organ-book\/?$/.test(url.pathname) || url.username || url.password) throw new Error('这不是 Organ Book 构筑票。');
    const guide = /^#guides\/([\w-]+)(?:\/([1-9]\d*))?$/.exec(url.hash);
    if (guide) {
      const stage = state.guides.find(g => g.id === guide[1])?.stages[Number(guide[2] || 1)-1];
      if (!stage) throw new Error('未找到对应的攻略阶段，请使用 PNG 原图。');
      return checked(b64urlEncode(JSON.stringify(stage.build)));
    }
    const code = url.hash.startsWith('#share=') ? url.hash.slice(7) : url.searchParams.get('share');
    return /^t[123]\./.test(code) ? checked(await unpack(code)) : checked(code,false);
  }

  async function readPicture(file) {
    if (!file || file.size>16*1024*1024) throw new Error('请投入不超过 16 MB 的票图。');
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) throw new Error('请选择 PNG、JPEG 或 WebP 票图。');
    const code = embedded(new Uint8Array(await file.arrayBuffer()));
    if (code) return checked(code);
    const image = new Image();
    image.src=URL.createObjectURL(file);
    try {
      await image.decode().catch(() => { throw new Error('图片损坏，请重新选择原图。'); });
      const w=image.naturalWidth, h=image.naturalHeight;
      if (!w || !h || w*h>24000000) throw new Error('图片尺寸超出限制，请选择原始构筑票。');
      const canvas=document.createElement('canvas'), ctx=canvas.getContext('2d',{willReadFrequently:true});
      // Decode the stub at native detail, then try the entire image for cropped tickets.
      const crops = w/h>2 ? [[.755*w,.17*h,.245*w,.695*h],[0,0,w,h]] : [[0,0,w,h]];
      for (const [x,y,width,height] of crops) {
        const scale = Math.min(1700/Math.max(width,height),width<450 ? 3 : 1);
        canvas.width=Math.max(1,Math.round(scale*width));canvas.height=Math.max(1,Math.round(scale*height));
        ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
        ctx.drawImage(image,x,y,width,height,0,0,canvas.width,canvas.height);
        const pixels=ctx.getImageData(0,0,canvas.width,canvas.height);
        const qr=jsQR(pixels.data,pixels.width,pixels.height,{inversionAttempts:'dontInvert'});
        if (qr) return fromLink(qr.data);
      }
      throw new Error('没有识别到票根二维码，请用清晰的构筑票原图。');
    } finally { URL.revokeObjectURL(image.src); }
  }
  async function receive(input) {
    if (importing) return;
    importing=true;
    const drop=$('#ticketDrop'), source=location.href;
    drop.setAttribute('aria-busy','true');
    status('正在读票…');
    try {
      const build = await (typeof input==='string' ? fromLink(input) : readPicture(input));
      if (location.href!==source) return;
      const current = JSON.stringify(Cultured.current()), raw=JSON.stringify(build);
      const label = state.invTypes[build[0]].name.split(' · ')[0]+' · '+Special.describe(build[1]);
      if (Object.keys(state.build).length && current!==raw && !confirm(`读到「${label}」。替换当前构筑吗？`)) return status('已取消，原构筑未改动。');
      if (!applyShareCode(b64urlEncode(raw),true)) throw new Error('未能载入构筑票。');
      $('#ticketNotice').hidden=true;
      if (!inBuilder() || location.hash!=='#builder') navigate('builder');
      status(`已载入 ${label}`);
      drop.classList.remove('received');
      requestAnimationFrame(() => requestAnimationFrame(() => drop.classList.add('received')));
      if (matchMedia('(max-width:700px)').matches) $('#slotgrid').scrollIntoView({block:'center'});
    } catch (error) { if (location.href===source) status(error.message,true); }
    finally {
      importing=false;
      drop.removeAttribute('aria-busy');
      if ($('#ticketResult').textContent==='正在读票…') $('#ticketResult').textContent='';
    }
  }
  function shareText(build) { return b64urlEncode(JSON.stringify(build)); }

  // QR-only compression. The table is append-only: never reorder or reuse an index.
  let idTable;
  function ids() {
    if (PreviewAccess.enabled) return PreviewAccess.ticketIds;
    return idTable ||= fetch('./data/ticket-ids.json?v=3').then(r=>r.json()).catch(e=>{ idTable=null;throw e; });
  }
  // Mixed slot maps are self-describing. Compress the repeated field names and
  // batch parameters together; no lookup or remote storage is needed.
  async function mixedLink(build) {
    const raw=utf8.encode(JSON.stringify(build));
    if(raw.length>64000)throw Error('构筑数据过多');
    const compressed=typeof CompressionStream==='function';
    const body=compressed ? new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer()) : raw;
    const data=new Uint8Array(1+body.length+4);
    data[0]=Number(compressed);
    data.set(body,1);
    new DataView(data.buffer).setUint32(data.length-4,checksum(data.subarray(0,-4)));
    if(data.length>1650)throw Error('票根容量不足，请减少不同的名称或物品 ID');
    const code=btoa(String.fromCharCode(...data)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
    return `${site}#share=t3.${code}`;
  }
  async function mixedCode(bytes) {
    if(bytes[0]>1)throw Error('未知的数据版本');
    let body=bytes.subarray(1,-4);
    if(bytes[0]){
      if(typeof DecompressionStream!=='function')throw Error('请更新浏览器或使用 PNG 原图');
      const stream=new Blob([body]).stream().pipeThrough(new DecompressionStream('deflate')).getReader();
      const buffer=new Uint8Array(64000);let n=0;
      try {
        for(;;){
          const {done,value}=await stream.read();if(done)break;
          if(n+value.length>buffer.length)throw Error('构筑数据过长');
          buffer.set(value,n);n+=value.length;
        }
      } finally {stream.cancel().catch(()=>{});}
      body=buffer.subarray(0,n);
    }
    return b64urlEncode(reader.decode(body));
  }  async function qrLink(build,guide,index) {
    if (guide?.id && state.guides.includes(guide)) return `${site}#guides/${guide.id}/${index+1}`;
    if(Special.count(build[1]))return mixedLink(build);
    const table = await ids();
    const [layout, slots] = build;
    const type=table.layouts.indexOf(layout), count=Math.max(...Object.keys(slots).map(Number))+1;
    if (type<0 || type>255) throw new Error('未登记的胸腔');
    const extra=[];
    for (const [pos,values] of Object.entries(build[2] || {})) {
      for (const [key,value] of Object.entries(values)) {
        const stat=table.attributes.indexOf(key);
        if (stat<0 || stat>255) throw new Error('未登记的培养属性');
        extra.push(Number(pos),stat);
        // Signed hundredths, stored as a variable-length integer.
        let n=Math.round(Math.abs(value)*100)*2 + Number(value<0);
        while(n>=128){extra.push((n&127)|128);n=Math.floor(n/128)}
        extra.push(n);
      }
    }
    const start=extra.length?2:1;
    const bytes=new Uint8Array(start+2*count+extra.length+4), view=new DataView(bytes.buffer);
    bytes[0]=type;
    if (extra.length) bytes[1]=count;
    for (const [pos,id] of Object.entries(slots)) {
      const value=table.organs.indexOf(id)+1;
      if (!value || value>65535) throw new Error('未登记的器官');
      view.setUint16(start+2*Number(pos),value);
    }
    bytes.set(extra,start+2*count);
    view.setUint32(bytes.length-4,checksum(bytes.subarray(0,-4)));
    const packed=btoa(String.fromCharCode(...bytes)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
    if (packed.length>2200) throw new Error('培养属性过多，请精简后再导出');
    return `${site}#share=${extra.length?'t2':'t1'}.${packed}`;
  }
  async function unpack(value) {
    if (!/^t[123]\./.test(value)) return value;
    const error = new Error('票根不完整或版本不兼容，请改用 PNG 原图。');
    if (!/^t[123]\.[\w-]{10,2200}$/.test(value)) throw error;
    const bytes=Uint8Array.from(atob(value.slice(3).replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
    const view=new DataView(bytes.buffer),end=bytes.length-4;
    if (view.getUint32(end)!==checksum(bytes.subarray(0,end))) throw error;
    if(value.startsWith('t3.'))return mixedCode(bytes);
    const table=await ids(), layout=table.layouts[bytes[0]], slots={}, rolls={};
    const v2=value.startsWith('t2.'),start=v2?2:1,count=v2?bytes[1]:(end-1)/2;
    if (!state.invTypes[layout] || !Number.isInteger(count) || count<1 || count>state.invTypes[layout].slots.length || start+2*count>end) throw error;
    for (let i=0;i<count;i++) {
      const index=view.getUint16(start+2*i);
      if (!index) continue;
      const id=table.organs[index-1];
      if (!state.organById.has(id)) throw error;
      slots[i]=id;
    }
    let offset=start+2*count;
    if(v2 && offset===end)throw error;
    while(offset<end){
      const pos=bytes[offset++], key=table.attributes[bytes[offset++]];
      if(!slots[pos] || !key || Object.hasOwn(rolls[pos]||{},key))throw error;
      let n=0,factor=1,byte;
      do {
        if(offset>=end || factor>2**28)throw error;
        byte=bytes[offset++];n+=(byte&127)*factor;factor*=128;
      } while(byte&128);
      (rolls[pos]??={})[key]=(n%2?-1:1)*Math.floor(n/2)/100;
    }
    return shareText(Cultured.pack(layout,slots,rolls));
  }
  function textChunk(key, value) {
    const content=utf8.encode(`${key}\0\0\0\0\0${value}`);
    const part=new Uint8Array(12+content.length), view=new DataView(part.buffer);
    view.setUint32(0,content.length);
    part.set(utf8.encode('iTXt'),4);
    part.set(content,8);
    view.setUint32(part.length-4,checksum(part.subarray(4,-4)));
    return part;
  }
  async function toPNG(canvas,metadata) {
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
    if (!blob) throw new Error('浏览器内存不足，无法生成票图。');
    const chunks=Object.entries(metadata).map(([key,value])=>textChunk(key,value));
    return new Blob([blob.slice(0,33),...chunks,blob.slice(33)],{type:'image/png'});
  }

  let artwork;
  const picture = async src => {
    const image=new Image();
    image.src=src;
    await image.decode();
    return image;
  };
  async function loadArtwork() {
    const data = await fetch('./data/ticket-art.json?v=3').then(r=>r.json());
    const sprites={}, fonts={};
    await Promise.all(Object.entries(data.fonts).map(async ([name,f]) => {
      const positions=new Map([...f.chars].map((c,i)=>[c,i]));
      fonts[name]={...f,positions,image:await picture(f.src)};
    }));
    await Promise.all(Object.entries(data.sprites).map(async ([id,g])=>{
      sprites[id]={image:await picture(g.src), item:g.item};
    }));
    return {sprites,fonts,plate:await picture(data.plate)};
  }
  function context(w,h) {
    const canvas=document.createElement('canvas');
    canvas.width=w;canvas.height=h;
    const ctx=canvas.getContext('2d');
    ctx.imageSmoothingEnabled=false;
    return ctx;
  }
  function letters(font, text, color) {
    const {image,cell,positions,widths,columns}=font;
    const ids=Array.from(text,c=>positions.get(c));
    const bitmap=ids.every(i=>i!==undefined);
    const w=bitmap ? ids.reduce((n,i)=>n+widths[i],0) : ids.length*64+32;
    const ctx=context(w,bitmap?cell:90);
    if (bitmap) {
      let x=0;
      for (const id of ids) {
        const width=widths[id];
        ctx.drawImage(image,(id%columns)*cell,Math.floor(id/columns)*cell,width,cell,x,0,width,cell);
        x+=width;
      }
      ctx.globalCompositeOperation='source-in';ctx.fillStyle=color;ctx.fillRect(0,0,w,cell);
    } else {
      ctx.font='bold 60px system-ui,sans-serif';
      const required=Math.ceil(ctx.measureText(text).width)+32;
      if (required>w) {
        ctx.canvas.width=required;
        ctx.font='bold 60px system-ui,sans-serif';
      }
      ctx.fillStyle=color;ctx.fillText(text,8,67);
    }
    const c=ctx.canvas,pixels=ctx.getImageData(0,0,c.width,c.height).data;
    let l=c.width,r=-1,top=c.height,bottom=-1;
    for(let y=0;y<c.height;y++) for(let x=0;x<c.width;x++) {
      if(!pixels[(y*c.width+x)*4+3]) continue;
      l=Math.min(l,x);r=Math.max(r,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
    }
    return r<0 ? null : [c,l,top,r-l+1,bottom-top+1];
  }
  function ticketQR(url) {
    const qr=qrcode(0,url.includes('#guides/')?'Q':url.length>2200?'L':'M');
    qr.addData(url,'Byte');
    qr.make();
    const n=qr.getModuleCount();
    const width=Math.min(545,Math.floor(652*n/(n+8)));
    const cut=i=>Math.round(i*width/n);
    const ctx=context(width,width);
    ctx.fillStyle='#decec1';ctx.fillRect(0,0,width,width);ctx.fillStyle='#534741';
    for (let y=0;y<n;y++) for (let x=0;x<n;x++) {
      if(qr.isDark(y,x)) ctx.fillRect(cut(x),cut(y),cut(x+1)-cut(x),cut(y+1)-cut(y));
    }
    return ctx.canvas;
  }
  function bondLine(items,layout) {
    if (Special.count(items)) return {labels:[],summary:Special.describe(items)};
    const counts=bondCounts(items,layout);
    const active=state.bonds.map(b=>({name:b.name,n:counts[b.tag]||0,steps:activeBondSteps(b,counts[b.tag]||0)}))
      .filter(b=>b.steps.length).sort((a,b)=>b.n-a.n);
    if (!active.length) return {labels:[],summary:`${Object.keys(items).length} 件器官　未激活羁绊`};
    const labels=active.slice(0,2).map(b=>`${b.name} ${b.n}`);
    const effects=active.flatMap(b=>b.steps.map(t=>t.text.match(/不再受(.+)效果影响/)?.[1]));
    if (effects.every(Boolean)) {
      const last=effects.pop();
      return {labels,summary:'免疫'+(effects.length?effects.join(' ')+'与':'')+last};
    }
    const highlights=active.map(b=>b.steps.at(-1).text.replace(/^（\d+）/,'').trim()).join(' · ');
    return {labels,summary:highlights.length<=16 ? highlights : `${Object.keys(items).length} 件器官　激活 ${active.length} 组羁绊`};
  }
  function paint(ctx,art,ticket,form) {
    const {fonts,sprites,plate}=art;
    const {build:[id,items],qr,date}=ticket;
    const primary='#736357',accent='#8c4b47',shadow='#534741';
    function stamp(font,text,x,y,max,height,color,creditShadow=null) {
      if (!text) return;
      const m=letters(fonts[font],text,color);
      if (!m) return;
      const scale=Math.min(max/m[3],height/m[4]);
      const width=m[3]*scale, h=m[4]*scale;
      const left=creditShadow ? x-width : x;
      const top=y+(height-h)/2;
      if (creditShadow) {
        const back=letters(fonts[creditShadow],text,shadow);
        const offset=creditShadow===font ? h*.2 : 0;
        ctx.drawImage(...back,left,top+offset,back[3]*scale,back[4]*scale);
      }
      ctx.drawImage(...m,left,top,width,h);
    }
    ctx.drawImage(plate,0,0);
    // Text, injection and QR coordinates are relative to the original artboard.
    ctx.translate(-144,-145);
    const titleWidth=Math.min(1450,Math.max(600,Array.from(form.title).length*190+1));
    stamp('quan',form.title,338,366,titleWidth,173,primary);
    const next=Math.max(1255,338+titleWidth+105);
    stamp('english',form.english,next,392,3340-next,122,accent);
    stamp('date',date,4136,425,405,63,'rgba(76,61,61,.353)');
    if (sprites[id]) ctx.drawImage(sprites[id].image,3467,376,117,117);
    else stamp('quan',String(state.invTypes[id].slots.length),3474,395,103,76,primary);
    stamp('quan',layoutName(id),343,1425,410,82,primary);
    const {labels,summary}=bondLine(items,state.invTypes[id]);
    labels.forEach((name,i)=>stamp('quan',name,i?1255:812,1419,366,81,accent));
    stamp('quan',summary,1654,1419,1380,81,'#9f9089');
    const credit='BY '+form.author.toUpperCase();
    const latin=[...credit].every(c=>fonts.by.positions.has(c));
    stamp(latin?'by':'quan',credit,3605,1389,515,80,'#fff',latin?'shadow':'quan');
    ctx.drawImage(qr,Math.round(4344-qr.width/2),Math.round(937-qr.height/2));
  }

  const layoutName=id=>state.invTypes[id].name.split(' · ')[0];
  let activeTicket, downloadUrl, version=0, previewTimer;
  function discard() {
    clearTimeout(previewTimer);
    version++;
    if(downloadUrl)URL.revokeObjectURL(downloadUrl);
    downloadUrl=null;
    $('#ticketSave').removeAttribute('href');
  }
  function fields() {
    return { title:$('#ticketTitle').value.trim() || activeTicket.title,
      author:$('#ticketAuthor').value.trim() || activeTicket.author,
      english:$('#ticketEnglish').value.trim().toUpperCase() };
  }
  async function preview() {
    discard();
    const job=version, ticket=activeTicket;
    const hint=$('#ticketHint');
    hint.textContent='正在生成构筑票…';
    try {
      const inputs=fields();
      const art=await (artwork ||= loadArtwork().catch(e=>{artwork=null;throw e}));
      if(job!==version)return;
      const [id]=ticket.build;
      const ctx=context(art.plate.width,art.plate.height);
      paint(ctx,art,ticket,inputs);
      const meta={[dataKey]:shareText(ticket.build),'RibCage.Layout':id,'RibCage.Date':ticket.date,Title:inputs.title,Author:inputs.author,'RibCage.EnglishTitle':inputs.english};
      if (art.sprites[id]) meta['RibCage.Injection']=art.sprites[id].item;
      if (ticket.link.includes('#guides/')) meta['RibCage.Guide']=ticket.link;
      const png=await toPNG(ctx.canvas,meta);
      ctx.canvas.width=0;
      if (job!==version)return;
      downloadUrl=URL.createObjectURL(png);
      $('#ticketPreview').src=downloadUrl;
      const button=$('#ticketSave');
      button.download=(inputs.title+'-'+ticket.date).replace(/[\\/:*?"<>|\x00-\x1f]/g,'_')+'.png';
      button.href=downloadUrl;
      hint.textContent=(meta['RibCage.Guide']?'扫码打开对应攻略阶段。':'扫码打开构筑器。')+'建议发送 PNG 原图，保留完整槽位。';
    } catch {
      if (job===version) hint.textContent='生成失败，请检查素材是否加载完成，关闭后重试。';
    }
  }
  async function open(guide=null, index=0) {
    const build=guide ? guide.stages[index].build : Cultured.current();
    if (PreviewAccess.contains(build) && !confirm('此票包含开发中的器官，PNG 原图含未公开数据，普通模式不能完整导入。仅供内部使用，继续导出？')) return;
    if (!Object.keys(build[1]).length) return status('先放入器官，再导出构筑票。',true);
    const now=new Date();
    const date=[now.getFullYear(),now.getMonth()+1,now.getDate()].map(n=>String(n).padStart(2,'0')).join('');
    const title=guide?.title || layoutName(build[0])+'构筑';
    const english=({'ember-guard':'EMBER RECOIL','bloomheart':'BLOOMHEART','transdimensional-plant':'TRANSDIMENSIONAL FLORA'})[guide?.id] || 'RIBCAGE';
    const author=guide?.author || 'PLAYER';
    const ticket={title,author,date,build};
    activeTicket=ticket;
    $('#ticketTitle').value=title;
    $('#ticketEnglish').value=english;
    $('#ticketAuthor').value=author;
    $('#ticketPreview').removeAttribute('src');
    $('#ticketStage').textContent=[guide?.stages[index].name,layoutName(build[0]),Special.describe(build[1])].filter(Boolean).join(' · ');
    $('#ticketHint').textContent='正在生成构筑票…';
    $('#ticketDialog').showModal();
    try {
      ticket.link=await qrLink(build,guide,index);
      if (ticket!==activeTicket) return;
      ticket.qr=ticketQR(ticket.link);
      await preview();
    } catch (error) { $('#ticketHint').textContent=error.message?.includes('容量') ? error.message : '二维码生成失败，请更新浏览器后重试。'; }
  }
  function initDialog() {
    const dialog=$('#ticketDialog');
    dialog.onclose=()=>{discard();activeTicket=null;$('#ticketPreview').removeAttribute('src');};
    dialog.oninput=()=>{
      discard();
      if (activeTicket?.qr) previewTimer=setTimeout(preview,280);
    };
    $('#ticketClose').onclick=()=>dialog.close();
  }
  return { init, open, unpack };
})();
