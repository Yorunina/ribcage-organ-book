'use strict';

function createOptic(unit) {
const eye=document.getElementById('homeEye'), canvas=unit.querySelector('canvas');
const W=320,H=224,X=W/2,Y=H/2;
const ctx=canvas.getContext('2d'), pixels=new Uint32Array(W*H);
let small=false, flight, raf=0, diameter=0;
if(!ctx){canvas.hidden=true;unit.classList.add('simple')}
canvas.style.cssText='position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);image-rendering:pixelated;max-width:none';
eye.style.webkitTouchCallout='none';
const {sin,cos,atan2,abs,sqrt,min,max,round,floor,ceil,PI}=Math, TAU=2*PI;
const clamp=(x,lo=0,hi=1)=>min(hi,max(lo,x));
const ease=x=>{x=clamp(x);return x*x*(3-2*x)};
const repeat=(a,n)=>a*n/TAU-round(a*n/TAU);
const hash=n=>{n=Math.imul(n^0x755fa57d,0x45d9f3b);n=Math.imul(n^(n>>>16),0x45d9f3b);return ((n^(n>>>16))>>>0)/4294967296};
const rgb=s=>{const c=parseInt(s,16);return (0xff000000|c>>16|(c&0xff00)|((c&255)<<16))>>>0};
const pal=s=>s.split(' ').map(rgb);
const ink=rgb('050811');
const steel=pal('070b16 0d1423 172337 23354a 364e62 526c7e 7794a2 a4b9bd daebe7 ffffea');
const bone=pal('161f32 26344b 394966 546781 758798 9da9ac bdc3ba d6d5bf eee6ce fff7db fffff1');
const brass=pal('331e2b 663537 a14b32 d27237 f49a40 ffc56a fff4b6');
const red=pal('250913 420c19 641320 841428 ab1923 d51c21 f32c22 ff4930 ff7757 ffb996 fff5db');
let blue;
const cyan=pal('051228 092342 093561 084c7b 096e9b 0699b6 0abfc9 23e1db 64fff0 b4ffef f3fff6');
const p=(list,i)=>list[clamp(floor(i),0,list.length-1)];
const bayer=[0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5];
const stipple=(x,y)=>bayer[(x&3)+4*(y&3)]/16-.47;
let turnX=0,turnY=0,front=1, bob=0, slide=0, light=0, focus=0, lid=0, rotor=0;

// 轴向精灵：各片为独立的实心或镂空圆片。只记录每个像素最后覆盖它的精灵，
// 对可见像素再着色，避免在每一帧重复绘制几十层完全被遮住的金属。
const stack=[null], owner=new Uint16Array(W*H);
function slice(z,outer,inner,paint,group=0){stack.push({z,outer,inner,paint,group,cx:0,cy:0})}
const R=72;
for(let z=-71;z<=51;z++)slice(z,sqrt(R*R-z*z),0,hull);
slice(51,51,0,socket);
for(let z=52;z<=55;z++)slice(z,51-(z-52)*.6,41,flange);
for(let z=52;z<=59;z++)slice(z,37-(z%3===0?1:0),0,conduit);
for(let z=54;z<=60;z++)slice(z,41.5-(z%2),0,drum,1);
slice(61,40.5,0,diaphragm,1);
for(let z=57;z<=63;z++)slice(z,46-(z%3===0?1:0),35,knurl,2);
for(let z=64;z<=68;z++)slice(z,48-max(0,z-66)*.8,34,bezel,2);
slice(69,44,34,face,2);
slice(70,36,34,lip,2);

// 将圆片倾斜为椭圆，按片深平移，再用水平像素段盖印。与各片的轴向深度同序。
const shifts=[0,0,0];
function project(){
  owner.fill(0);
  const q=1-turnY*turnY, slope=-turnX*turnY/q, ax=front/sqrt(q);
  const gap=slide*65;
  shifts[0]=-gap*1.09;shifts[1]=-gap*.06;shifts[2]=gap*.91;
  for(let id=1;id<stack.length;id++){
    const s=stack[id], d=s.z+shifts[s.group];
    const cx=s.cx=X+turnX*d, cy=s.cy=Y+bob+turnY*d;
    const r=s.outer*s.outer, hole=s.inner*s.inner, h=s.outer*sqrt(q);
    for(let j=ceil(cy-h-.5),j1=floor(cy+h-.5);j<=j1;j++){
      const dy=j+.5-cy, row=j*W, x=cx+dy*slope-.5, yy=dy*dy/q;
      const a=ax*sqrt(max(0,r-yy)), start=row+ceil(x-a), end=row+floor(x+a)+1;
      if(yy>=hole)owner.fill(id,start,end);
      else{const b=ax*sqrt(hole-yy);owner.fill(id,start,row+ceil(x-b));owner.fill(id,row+floor(x+b)+1,end)}
    }
  }
}

// 喷漆壳体。材质坐标随球转动；高光与投影网点留在观察者的坐标系。
function bolt(x,y,r){
  const d=sqrt(x*x+y*y)/r;
  if(d>1.18)return 0;
  if(d>1)return y>0?bone[8]:bone[2];
  if(d>.68)return ink;
  if(abs(x+.7*y)<.58)return steel[1];
  return y<0?steel[7]:steel[4];
}
const serial=['1110010','1010110','1010010','1010010','1110111'];
function hull(x,y,r,z,i,j){
  const u=(i+.5-X-turnX*shifts[0])/R,v=(j+.5-Y-bob-turnY*shifts[0])/R;
  const n=sqrt(max(0,1-u*u-v*v));
  // 修正整像素层距对贴花的形变。
  const f=turnX*u+turnY*v+front*n;
  const adjust=(z-f*R)/front; x+=turnX*adjust;y+=turnY*adjust;
  const a=abs(x), h=y-5-6*clamp(f), l=-.49*u-.73*v+.47*n;
  const d=stipple(i,j-bob), t=atan2(f,x/R);
  let k=4.6+4.2*l+.45*d-1.6*max(0,.5-n);
  if(h>0)k-=.62;
  if(l>.87&&v<-.24)k+=.65;
  if(l<-.14&&v>.46)k+=.69;
  if(n<.39)k-=.95;
  if(n<.23)k=2.1+1.05*l+(u>.32?2:0)+.35*d;
  if(n<.14)k=(v<.25?6.7:4)+.55*l;
  if(n<.075)k=1;
  if(n>.28&&l>.84&&abs(v+.50-.42*(u+.53))<.09&&u<-.12)k=10;
  if(n>.27&&n<.36&&v>.1&&u>.14)k+=1.65;
  if(f>.60)k-=1.7*ease((f-.60)*9);
  const port=sqrt(f*f*R*R+(y-5)*(y-5));
  if(a>57&&port<21){
    const theta=atan2(y-5,f*R), side=cos(theta+.8);
    if(port>19.5)return p(bone,k-1);
    if(port>18)return ink;
    if(port>15.2)return p(steel,5+side*2);
    if(port>12.3)return steel[1];
    if(port>10.5)return abs(repeat(theta,4))<.07?steel[1]:blue[7];
    if(port>8)return ink;
    if(port>5.8)return p(steel,4+side*2);
    return abs(y-5)<1.1?ink:steel[2];
  }
  const belt=abs(h);
  if(belt<7.3){
    if(belt>6.1)return p(bone,k+(h>0?1.5:-1.6));
    if(belt>4.6||belt<.8)return ink;
    if(belt>3.1)return p(steel,2+l+(h>0?1:0));
    const tooth=repeat(t,66);
    if(abs(tooth)<.185)return f>.48&&f<.59?brass[h>0?4:3]:steel[h>0?4:3];
    return steel[1];
  }
  // 折线接缝、倒角与中央检修盖。
  const line=a-21-20*f-(h>0?3:0)-3*ease((abs(y)-48)/5);
  if(abs(line)<2.5){
    if(abs(line)<.74)return steel[1];
    k+=line>.74?1.25:-1.75;
  }
  if(f<-.13){const seam=abs(f+.26)*R;if(seam<1.2)return ink;if(seam<3)k-=2}
  if(f>0){
    const screw=bolt(a-53,y+22,3.1)||bolt(a-48,y-36,2.7)||bolt(a-10,y-61,2.1);
    if(screw)return screw;
    if(y< -49){
      const rail=max(a-10,abs(y+58-.012*a*a)-2.7,a+abs(y+58-.012*a*a)-10.9);
      if(rail<1.15)return rail>0?bone[y< -58?4:9]:rail> -1?ink:rail< -1.5&&a<6.6?blue[8]:steel[2];
      if(abs(y+54)<.7&&a<4)return steel[4];
    }
    if(y>46&&y<63){
      const s=y-55+.41*(a-24), g=a-23-.25*s;
      if(abs(g)<9.6&&abs(s)<4.4){
        const e=g-4*round(g/4);
        if(abs(e)<1.18&&abs(s)<3.55)return ink;
        if(e>1.1||s>3.45)k+=1.45;else k-=1.2;
      }
    }
    if(x>50&&x<68&&y> -11&&y<1){
      const w=x-.28*y-60;
      if(abs(w)<6.2&&abs(y+5)<4.2){
        if(abs(w-4*round(w/4))<1.19)return steel[0];
        k+=1;
      }
    }
    if(x< -51&&x> -67){
      const row=floor((y+7.7)/1.26),col=floor((2.54-t)*52+3.5);
      if(serial[row]?.[col]==='1')return steel[2];
      if(row===6&&col>=0&&col<7)return brass[3];
    }
    if(line>3&&line<11&&y< -33&&y> -48&&f>.14){
      if(abs(y+.54*line+37)<1.35||abs(y+.54*line+42)<1.35)return p(brass,2+3*l);
    }
    if(a<5&&y>55&&y<64&&abs(y-62)<(5-a)*.85&&y<=62)return p(steel,k-2);
  }
  return p(bone,k);
}
function socket(x,y,r){
  const ang=atan2(y,x), tooth=abs(repeat(ang,18));
  if(r>48)return ink;
  if(r>44)return tooth<.06?ink:steel[3];
  if(r>40)return ink;
  if(r>36)return tooth<.16?brass[4]:steel[2];
  if(r>32)return steel[1];
  return tooth<.36?steel[3]:ink;
}
function flange(x,y,r,z){
  const a=atan2(y,x),spec=cos(a+2.1), s=abs(repeat(a+.26,8));
  if(z<54)return z===52?ink:p(steel,2+spec);
  if(r>48.4)return steel[0];
  if(r>46.9)return p(steel,5+2.7*spec);
  if(s<.025)return ink;
  if(r>42.8)return s>.42&&abs(r-45)<1.1?brass[4]:p(steel,2.3+spec);
  return r<42?ink:steel[5];
}
function conduit(x,y,r,z){
  const a=atan2(y,x),s=abs(repeat(a,16));
  if(r>34)return s<.25?steel[1]:p(brass,1.5+2*cos(a+2.3));
  if(r>31)return steel[1];
  if(r>29)return s>.07?blue[6]:steel[2];
  if(r>25)return p(steel,3+1.5*cos(a+.85));
  if(r>23)return ink;
  if(r>15)return p(steel,2+repeat(a+.1*r,9)*2);
  if(r>13)return brass[3];
  if(r>10)return steel[0];
  return p(blue,10-r*.75);
}
function drum(x,y,r,z){
  const a=atan2(y,x),s=abs(repeat(a,24));
  if(r<39.3)return steel[0];
  if(z===58)return s<.4?blue[5]:ink;
  if(z%2)return ink;
  return p(steel,3+cos(a+2.1)*2+(s<.17?-2:0));
}
function knurl(x,y,r,z){
  const a=atan2(y,x),s=repeat(a,54), b=cos(a+2.1);
  if(r<37)return z%3===0?steel[4]:steel[1];
  if(z===60)return p(brass,3+2*b);
  if(z%3===0)return ink;
  return p(steel,2.1+1.6*b+(s>.22?2:s<-.25?-2:0));
}
function bezel(x,y,r,z){
  if(r<35||z<65)return ink;
  const a=atan2(y,x),l=cos(a+2.3),shine=cos(4*a-1.0);
  if(z===65)return p(steel,3+l);
  if(z===66)return steel[1];
  if(z===67)return p(steel,3+2*l);
  if(r>45.6)return p(steel,5.4+2*l+shine);
  return ink;
}
function face(x,y,r){
  const a=atan2(y,x),l=cos(a+2.3),metal=cos(4*a-1.0);
  const boltPos=repeat(a,6), mark=abs(repeat(a-rotor,48));
  if(r>43.05)return p(steel,4.4+2.4*l+metal*1.6);
  if(r<37.25){
    if(r>36&&mark<.112)return abs(repeat(a-rotor,12))<.06?brass[5]:steel[6];
    return steel[1];
  }
  if(r<38.45)return ink;
  if(abs(boltPos)<.095){
    const v=bolt(boltPos*42,r-40.8,1.68);
    return v||ink;
  }
  if(abs(boltPos)<.124)return steel[5];
  if(abs(boltPos)>.192&&abs(r-40.6)<1.75){
    if(abs(boltPos)>.22&&abs(r-40.6)<.97)return p(blue,7.3+light+cos(boltPos*TAU));
    return blue[2];
  }
  return p(steel,3+l+metal*.58);
}
function lip(x,y,r){
  const a=atan2(y,x),s=cos(a+2.1);
  if(r>35.05)return p(brass,3.1+s*2+cos(4*a-.8));
  return steel[0];
}
// 虹膜由固定的径向像素束与两圈活动的光圈叶片组成，不使用帧间随机噪声。
function diaphragm(x,y,r,z,i,j){
  const a=atan2(y,x),u=a+.24*rotor;
  let c;
  if(r>38)return r>39.5?ink:p(steel,4+cos(a+2.1)*2);
  if(r>34.5)return steel[1];
  const blade=repeat(a+r*.022-lid*1.12+.13*focus,10);
  const hole=(1-lid)*(30.3+3.7*blade*blade)-.36;
  const pupil=13.4-focus*4.35+1.65*abs(repeat(a+rotor,11));
  if(r>hole){
    const l=2.3+2.25*blade+.92*sin(a*2+.3);
    c=blade<-.38?steel[0]:blade>.425?steel[5]:p(steel,l);
    if(r>33)c=steel[0];else if(r-hole<1.0)c=blue[5];
  }else if(r<pupil){
    c=ink;
    if(r>pupil-2.2)c=y<0?blue[1]:blue[2];
    if(r>pupil-1.06)c=y<0?blue[3]:blue[5];
  }else{
    const t=(r-pupil)/(30.5-pupil);
    const fibre=floor((u+.034*sin(13*u)+.06*t)*144/TAU);
    const streak=hash(fibre+17),long=hash(floor(u*64/TAU)+268);
    let k=7.1-4.4*t+1.35*y/30+light+.54*sin(7*u+2*t)+.46*stipple(i,j-bob);
    if(t<.26+.27*long)k+=1.1;
    if(t>.54+.13*long)k-=.63;
    if(streak<.26&&t<.24+1.0*streak)k+=1.9;
    else if(streak>.73&&t>.91-streak*.81)k-=1.73;
    if(abs(repeat(u+.11*t,24))<.043&&t>.47)k-=1.74;
    if(t>.80&&t<.9&&abs(repeat(u,20))>.085)k+=1.4;
    if(r-pupil<1.24)k=9.5+sin(5*a);
    if(r>hole-1.4)k-=1.9;
    c=p(blue,k);
  }
  // 玻璃上的方窗高光。玻璃留在透镜上，不随光圈闭合而消失。
  if(r<32){
    const U=x+turnX*5,V=y+turnY*5, hx=U+10,hy=V+12;
    const b=abs(hx-.5*hy),v=abs(hy+.5*hx);
    if(b<5.8&&v<3.15&&b+v<7.6)c=blue[10];
    else if(b<7.1&&v<4.1&&b+v<9)c=blue[8];
    if(abs(U+18.5)<1.6&&abs(V+8)<1.7)c=blue[10];
    if(abs(U-7)<1.45&&abs(V-9)<1.5)c=blue[9];
    if(r>26&&r<28&&a>.5&&a<1.31)c=blue[7];
    if(r>24&&r<26&&a>.57&&a<.89)c=blue[9];
  }
  return c;
}
// 玻璃边沿的青色反光只落在镜圈与金属叶片上，保留纯黑的瞳孔和像素边界。
function bounce(c,r){
  if(r<24||r>45)return c;
  const v=round(clamp(1-abs(r-32)/13)*(1-lid)*(.78+.35*light)*5);
  if(blue===red)return (0xff000000|min(255,(c&255)+v*7)|(c&0xffff00))>>>0;
  return (0xff000000 | (c&255) | min(255,((c>>>8)&255)+v*5)<<8 | min(255,((c>>>16)&255)+v*6)<<16)>>>0;
}
// 在显示像素上复现原 PNG 的 2×2 周期。黑格固定在视口上，透明处不着色。
let output, screenPixels, factor;
const mobileGrid=matchMedia("(any-pointer:coarse),(max-width:760px)");
const opacity=mobileGrid.matches ? .46 : .38, pairs=new Map(), dark=new Uint32Array(W), bright=new Uint32Array(W);
function pair(c){
  let value=pairs.get(c);
  if(value)return value;
  const r=c&255,g=(c>>>8)&255,b=(c>>>16)&255, peak=max(r,g,b);
  const y=.2126*r+.7152*g+.0722*b;
  // 中间色以棋盘两格的均值为基准。越接近白点，越少遮挡，避免高光削平。
  const contrast=opacity*(1-.79*ease((peak-192)/63));
  const gain=1/(1-contrast*.5), sat=1+.055*ease((peak-45)/120);
  const channel=(v,s)=>clamp(round((y+(v-y)*sat)*gain*s),0,255);
  const tone=s=>(0xff000000|channel(r,s)|channel(g,s)<<8|channel(b,s)<<16)>>>0;
  value=[tone(1-contrast),tone(1)];pairs.set(c,value);return value;
}
function display(){
  if(!ctx||!output)return;
  const {width:w,height:h}=output;
  screenPixels.fill(0);
  const x0=max(0,ceil(w/2-X*factor-.5)),x1=min(w,ceil(w/2+X*factor-.5));
  const y0=max(0,ceil(h/2-Y*factor-.5)),y1=min(h,ceil(h/2+Y*factor-.5));
  let previous=-1,firstRow=-1;
  for(let row=y0;row<y1;row++){
    const j=clamp(floor((row+.5-h/2)/factor+Y),0,H-1);
    if(j!==previous){
      previous=j;firstRow=row;
      for(let i=0;i<W;i++){
        const c=pixels[j*W+i];
        if(!c||small){dark[i]=bright[i]=c;continue}
        const v=pair(c);dark[i]=v[0];bright[i]=v[1];
      }
    }
    const off=row*w;
    if(row-firstRow>=2){screenPixels.copyWithin(off,off-2*w,off-w);continue}
    const phase=row&1;
    for(let k=x0;k<x1;k++){
      const col=floor((k+.5-w/2)/factor+X);
      screenPixels[off+k]=((k+phase)&1?bright:dark)[col];
    }
  }
  ctx.putImageData(output,0,0);
}
// 与眼球一致：每个眼球直径 150 格。先投影再取整，所有细线、星点都用整数像素。
const home=document.getElementById('view-home');
const panel=home.querySelector('.instruments'),pen=panel.getContext('2d');
let plate,dots,centerX,centerY,titleFade,lagX=0,lagY=0,skyTime=0;
const sky=[
  {speed:2.5,delay:1.2,density:760,ink:0x259faeae},
  {speed:6,delay:2.2,density:1370,ink:0x3da2b4c7},
  {speed:12,delay:3.4,density:2080,ink:0x54bdcbbc}
].map(layer=>({...layer,x:0,y:0,stars:[]}));
function sizeSky(){
  if(small||!pen||!diameter)return;
  const box=home.getBoundingClientRect(),anchor=eye.getBoundingClientRect();
  if(!box.width||!box.height)return;
  // Match the eye's pixel pitch but cover the whole page, including scrollable short screens.
  const pitch=max(diameter/150,box.width/1920,box.height/1240);
  const w=ceil(box.width/pitch),h=ceil(box.height/pitch);
  centerX=round((anchor.left+anchor.width/2-box.left)*w/box.width);
  centerY=round((anchor.top+anchor.height/2-box.top)*h/box.height);
  if(!plate||w!==panel.width||h!==panel.height){
    panel.width=w;panel.height=h;plate=pen.createImageData(w,h);dots=new Uint32Array(plate.data.buffer);
    sky.forEach((layer,l)=>{
      const count=ceil((w+40)*(h+40)/layer.density);
      layer.stars=Array.from({length:count},(_,i)=>{
        const seed=7919*l+7*i+368;
        return [hash(seed)*(w+40)-20,hash(seed+1)*(h+40)-20,hash(seed+2)*TAU,hash(seed+3)];
      });
    });
  }
  // Keep the wordmark clear without cutting a rectangular hole in the sky.
  const label=document.getElementById('bookName').getBoundingClientRect();
  const lx=(label.left+label.width/2-box.left)*w/box.width;
  const ly=(label.top+label.height/2-box.top)*h/box.height;
  const rx=label.width*w/box.width*.78,ry=label.height*h/box.height*.9;
  titleFade=[];
  if(rx&&ry)for(let j=max(0,floor(ly-ry));j<min(h,ly+ry);j++){
    for(let i=max(0,floor(lx-rx));i<min(w,lx+rx);i++){
      const f=clamp((Math.hypot((i-lx)/rx,(j-ly)/ry)-.56)*2.28);
      if(f<1)titleFade.push([j*w+i,.14+.86*f*f*(3-2*f)]);
    }
  }
  moveInstruments(0,skyTime);
}
function moveInstruments(dt,t){
  if(small||!plate)return;
  skyTime=t;
  const hold=quiet.matches, breath=hold?0:sin(t*.64), opening=hold?0:slide;
  const x=hold?0:turnX*(1-slide),y=hold?0:turnY*(1-slide);
  const response=hold?1:1-Math.exp(-5*dt);
  lagX+=(x-lagX)*response;lagY+=(y-lagY)*response;
  const alert=unit.classList.contains('alert');
  const lamp=alert?0xe57579ff:0xe5dce983,glint=alert?0x9a5262ff:0x9ac9dc7e;
  const far=0x19b6c4d2,track=0x389ebbc8,arc=0x5bc6d4d6,tick=0x81b9ccdc;
  const w=panel.width,h=panel.height;
  dots.fill(0);
  function dot(i,j,color){
    if(i>=0&&i<w&&j>=0&&j<h)dots[j*w+i]=color;
  }
  function line(a,b,color){
    const dx=b[0]-a[0],dy=b[1]-a[1],steps=max(abs(dx),abs(dy),1);
    for(let i=0;i<=steps;i++)dot(a[0]+round(dx*i/steps),a[1]+round(dy*i/steps),color);
  }
  function star([i,j],n,color){
    for(let k=-n;k<=n;k++){dot(i+k,j,color);dot(i,j+k,color)}
    if(n>2)for(const u of [-1,1])for(const v of [-1,1])dot(i+u,j+v,color);
  }
  function plane(dx,dy,angle,scale=1){
    const a=angle*PI/180,c=cos(a)*scale,s=sin(a)*scale;
    const ox=centerX+round(dx),oy=centerY+round(dy);
    return (u,v)=>[ox+round(u*c-v*s),oy+round(u*s+v*c)];
  }
  function curve(point,steps,color){
    let prev=point(0);
    for(let k=1;k<=steps;k++){const p=point(k/steps);line(prev,p,color);prev=p}
  }
  const back=plane(-17*lagX,-12*lagY-2*breath,-4*lagX-7*opening,1-.055*opening);
  const orbit=plane(-8*lagX,-7*lagY-breath,-12+1.45*breath-5*lagY+8*opening,1+.06*opening);
  const dial=plane(3*x,3*y+breath,4*x-1.2*breath,1+.21*opening);
  const near=plane(15*x,12*y+2*breath,2.3*breath+4*y-6*opening,1+.13*opening);
  // The sky moves independently from the reticle. No rectangular particle cutoff.
  const span=max(w,h),radius=Math.hypot(w,h),seconds=hold?0:t;
  sky.forEach((layer,l)=>{
    const gain=hold?1:1-Math.exp(-dt*layer.delay);
    layer.x+=(-x*layer.speed-layer.x)*gain;
    layer.y+=(-y*layer.speed-layer.y)*gain;
    const u=layer.x,v=layer.y;
    for(const [i,j,phase,weight] of layer.stars){
      const drift=seconds*(.12+.047*l)+phase;
      const px=round(i+u+(1+l)*cos(drift)),py=round(j+v+(2+l)*sin(drift*.93));
      const color=weight>.95&&l===2?0x73a0c8db:layer.ink;
      star([px,py],l>0&&weight>.925?1:0,color);
    }
    // Each long arc passes through the viewport rather than ending with the eye's orbit.
    const hand=l===1?-1:1;
    const path=plane(u,v,hand*((l===0?29:l===1?17:9)+.38*sin(seconds*.27+l)));
    const bend=[.49,.31,.19][l];
    const sep=[.49,.35,.24][l]*min(w,h)+[.34,.23,.08][l]*max(0,h-w);
    const tint=[0x109badba,0x169eb5cc,0x1bacb9ca][l];
    for(const side of [-1,1]){
      const point=(a,margin=0)=>path(a*span,side*(sep+margin-span*bend*a*a));
      const steps=ceil(radius/3);
      curve(k=>point((k-.5)*2*radius/span),steps,tint);
      for(let j=-ceil(radius/8);j<radius/8;j++){
        if(l===0||l===2&&j%3===0)dot(...point(j*8/span,4),tint);
      }
      const phase=(l===0 ? .19 : l===1 ? .39 : .33)*side;
      const [a,b]=point(phase);
      star([a,b],l===1?2:1,l===1?0x77a5c1e0:0x51c5d0ba);
      if(l===1){
        for(let j=0;j<12;j++)dot(a+round(6*cos(j*TAU/12)),b+round(6*sin(j*TAU/12)),track);
      }
    }
  });
  curve(k=>back(176*cos(k*TAU),51*sin(k*TAU)+26*cos(k*TAU)),150,far);
  // Continue the original armatures out of frame, starting behind the shell.
  for(const side of [-1,1]){
    const reach=sqrt((radius+110)/82);
    curve(k=>back(side*(57+167*k*reach),side*(-71+82*k*k*reach*reach)),ceil(60*reach),far);
    for(let i=0;i<42*reach;i++)dot(...back(side*(67+4*i),side*(-66+round(i*i*.051))),far);
  }
  curve(k=>orbit(196*cos(k*TAU),39*sin(k*TAU)),166,track);
  for(let i=0;i<200;i++)dot(...orbit(200*cos(i*TAU/200),42*sin(i*TAU/200)),track);
  for(const side of [-1,1]){
    const [cx,cy]=orbit(151*side,-25*side);
    curve(k=>[cx+round(6*cos(k*TAU)),cy+round(6*sin(k*TAU))],32,arc);
    for(let k=0;k<16;k++)dot(cx+round(9*cos(k*TAU/16)),cy+round(9*sin(k*TAU/16)),tick);
    star([cx,cy],2,glint);
    const arm=a=>near(side*(85+135*a),side*(-54+31*a+59*a*a));
    const extent=sqrt((radius+80)/59);
    curve(k=>arm(k*extent),ceil(65*extent),track);
    star(near(108*side,-47*side),3,glint);
    star(near(173*side,-9*side),1,arc);
    const radial=(r,a)=>dial(side*r*cos(a),side*r*sin(a));
    curve(k=>radial(82,(k-.5)*1.58),62,arc);
    for(let j=-18;j<=18;j++){
      const a=j*PI/84,major=j%6===0;
      line(radial(86,a),radial(major?92:88,a),major?tick:arc);
      if(major)dot(...radial(95,a),tick);
    }
    for(let i=-9;i<=9;i++)dot(...radial(101,i*.04),track);
    const index=plane(3*x+side*18*opening,0,(34*y+3*breath)*side+14*opening);
    line(index(side*92,0),index(side*105,0),glint);
    for(let j=0;j<3;j++)line(index(side*(86+j),-j),index(side*(86+j),j),lamp);
    star(index(side*108,0),1,lamp);
  }
  for(const [pos,fade] of titleFade){
    const color=dots[pos];
    if(color)dots[pos]=(color&0xffffff)|(round((color>>>24)*fade)<<24);
  }
  pen.putImageData(plate,0,0);
}
function render(){
  blue=unit.classList.contains('alert')?red:cyan;
  unit.style.setProperty('--x',turnX.toFixed(3));
  unit.style.setProperty('--y',turnY.toFixed(3));
  if(!ctx){unit.style.setProperty('--blink',lid);unit.style.setProperty('--focus',focus);return}
  front=sqrt(1-turnX*turnX-turnY*turnY);
  project();pixels.fill(0);
  const k=1/(front*(1+front));
  for(let j=1;j<H-1;j++)for(let i=1,idx=j*W+1;i<W-1;i++,idx++){
    const id=owner[idx];
    if(!id){
      if(owner[idx-1]||owner[idx+1]||owner[idx-W]||owner[idx+W]||owner[idx-1-W]||owner[idx+1-W]||owner[idx-1+W]||owner[idx+1+W])pixels[idx]=ink;
      continue;
    }
    const s=stack[id],dx=i+.5-s.cx,dy=j+.5-s.cy,dp=(dx*turnX+dy*turnY)*k;
    const x=dx+dp*turnX,y=dy+dp*turnY,r=sqrt(x*x+y*y);
    const c=s.paint(x,y,r,s.z,i,j);
    pixels[idx]=s.group===1||s.group===2&&slide<.06?bounce(c,r):c;
  }
  display();
}

// 视线弹簧、快门、拆解。一次按压只选择一个动作，拖动触摸点时不会误触拆解。
const quiet=matchMedia('(prefers-reduced-motion: reduce)');
let base=1, scaleRatio=1;
// 给拆开的镜组留出水平空间；不改变首页按钮和导航的点击范围。
function size(){
  diameter=unit.clientWidth;
  sizeSky();
  if(!diameter||!ctx)return;
  const ratio=small?4:mobileGrid.matches?1:min(2,devicePixelRatio||1);
  base=diameter*ratio/150;
  scaleRatio=min(1,innerWidth*.91/(diameter*1.84));
  const w=2*ceil(base*(small?80:145)),h=2*ceil(base*85);
  if(w!==canvas.width||h!==canvas.height||!output){
    canvas.width=w;canvas.height=h;output=ctx.createImageData(w,h);
    screenPixels=new Uint32Array(output.data.buffer);
  }
  canvas.style.width=w/ratio+'px';canvas.style.height=h/ratio+'px';
  layout();render();
}
function layout(){factor=base*(1+(scaleRatio-1)*slide)}
let aimX=0,aimY=0, lastInput=-10000, pressed=null, blink=-10000, blinkDue=5300;
let vX=0,vY=0,expansion=0, lastFrame=0, timer=0;
const now=()=>performance.now();
function aimAt(x,y){
  if(small||!diameter)return;
  const box=eye.getBoundingClientRect();
  aimX=.59*Math.tanh((x-box.left-box.width/2)*1.85/diameter);
  aimY=.47*Math.tanh((y-box.top-box.height/2)*1.85/diameter);
  lastInput=now();wake();
}
// 机械触感：只在手动动作中发声。短促的摩擦噪声与阻尼振动，不循环。
let audio, latch=false, lastTick=-Infinity;
const sounds=new Map();
function unlock(){
  try{
    const Audio=window.AudioContext||window.webkitAudioContext;
    if(!Audio)return;
    if(!audio)audio=new Audio({latencyHint:'interactive'});
    if(audio.state!=='running')audio.resume().catch(()=>{});
  }catch{} // 无音频支持时保持画面可用
}
// 每个齿有两次接触：簧片擦过齿尖，再跌入齿槽。短小的非整倍频共振模拟金属。
function sound(kind,index=0){
  if(!audio||audio.state!=='running'||document.hidden)return;
  if(kind==='iris'&&now()-lastTick<210)return;
  if(kind==='iris')lastTick=now();
  const key=kind+index;
  let buf=sounds.get(key);
  if(!buf){
    const rate=audio.sampleRate, tooth=kind==='out'||kind==='in', reverse=kind==='in';
    const seed=17*index+(reverse?64:23), jitter=hash(seed), pitch=(reverse ? .90:1)*(.96+.08*jitter);
    const peak=tooth?(reverse ? .063:.079)*(.83+.17*hash(seed+3)):kind==='lock' ? .108:.097;
    const duration=tooth ? .049:kind==='iris' ? .246:.162;
    buf=audio.createBuffer(1,ceil(rate*duration),rate);
    const wave=buf.getChannelData(0);
    function tick(start,level,tuning){
      let prev=0;
      for(let n=ceil(start*rate);n<wave.length;n++){
        const t=n/rate-start;if(t>.038)break;
        const a=TAU*t*tuning, white=hash(n+seed)*2-1;
        const strike=(white-prev)*.28*Math.exp(-t/.00089);prev=white;
        const body=(.29*sin(1220*a)+.42*sin(2465*a+.3))*Math.exp(-t/.00325);
        const spring=.20*sin(3712*a)*Math.exp(-t/.0051)+.11*sin(5787*a)*Math.exp(-t/.00195);
        wave[n]+=level*min(1,t/.00013)*(strike+body+spring);
      }
    }
    function toothPair(at,level,tune){
      tick(at,level*.46,tune*1.19);tick(at+.005+.003*jitter,level,tune);
    }
    if(tooth)toothPair(0,1,pitch);
    else{
      const iris=kind==='iris',lock=kind==='lock';
      if(iris){toothPair(.006,.57,1.12);toothPair(.041,.91,1.02);toothPair(.116,.65,.94)}
      else if(lock){tick(0,.49,1.04);toothPair(.013,1,.73)}
      else toothPair(0,.83,1.03);
      // 只在动作端点给一点短促的电子滑音，不给每个齿加提示音。
      const start=iris ? .119:.012, f=lock?1640:1340, sweep=lock?-370:410;
      for(let n=ceil(start*rate);n<wave.length;n++){
        const t=n/rate-start,env=(1-Math.exp(-t/.003))*Math.exp(-t/.022);
        wave[n]+=.052*env*sin(TAU*((f+sweep)*t-sweep*.021*(1-Math.exp(-t/.021))));
      }
    }
    let top=0;for(const v of wave)top=max(top,abs(v));
    for(let n=0;n<wave.length;n++)wave[n]*=peak/top*min(1,(wave.length-n)/(.003*rate));
    sounds.set(key,buf);
  }
  const src=audio.createBufferSource();src.buffer=buf;src.connect(audio.destination);
  src.onended=()=>src.disconnect();src.start();
}
// 按实际位移过齿，不排队播放整段音频；松手即反向，停住则无声。
const detents=[.055,.156,.263,.378,.49,.608,.723,.834,.943];
function ratchet(from,to){
  if(from===0&&to>0){latch=true;sound('open')}
  if(!latch)return;
  if(to===0){latch=false;sound('lock');return}
  if(from===0||from===to)return;
  const outward=to>from;
  for(let i=0;i<detents.length;i++){
    const d=detents[i];
    if(outward?from<d&&to>=d:from>d&&to<=d){sound(outward?'out':'in',i);break}
  }
}
function wake(){if(!raf)raf=requestAnimationFrame(loop)}
function blinkEye(){blink=now();blinkDue=blink+5700;wake()}
  const taps = [];
  const windowMs = 30000;
  let restore;
  function tap() {
    if(small||!eye.closest('#view-home.active'))return;
    blinkEye();
    unlock();
    if(audio?.state==='running')sound('iris');
    else if(audio)audio.resume().then(()=>{if(performance.now()-blink<140)sound('iris')}).catch(()=>{});
    const now = performance.now();
    while (taps.length && now - taps[0] > windowMs) taps.shift();
    taps.push(now);
    if (taps.length > 16) {
      taps.shift();
      unit.classList.add('alert');
    }
    if (unit.classList.contains('alert')) {
      clearTimeout(restore);
      restore = setTimeout(() => {
        unit.classList.remove('alert');
        wake();
      }, windowMs);
    }
  }

function reset(){pressed=null;latch=false;lastInput=-10000}
function dock(target,animate,from){
  flight?.cancel();reset();
  target.prepend(unit);small=target.id==='brandIcon';
  slide=expansion=turnX=turnY=vX=vY=bob=lid=0;
  lagX=lagY=0;
  for(const layer of sky)layer.x=layer.y=0;
  blink=-10000;blinkDue=now()+5300;
  const to=unit.getBoundingClientRect();
  if(animate&&!quiet.matches&&from.width&&to.width){
    blinkEye();
    const transform='translate('+(from.left-to.left)+'px,'+(from.top-to.top)+'px) scale('+(from.width/to.width)+')';
    flight=unit.animate([{transform},{transform:'none'}],{duration:430,easing:'cubic-bezier(.23,.73,.23,1)'});
  }
  size();wake();
}
function track(e){if(e.isPrimary&&!quiet.matches)aimAt(e.clientX,e.clientY)}
window.addEventListener('pointermove',track,{passive:true});
window.addEventListener('pointerdown',track,{passive:true});
window.addEventListener('resize',size);
if(window.ResizeObserver){
  const observer=new ResizeObserver(sizeSky);
  observer.observe(home);observer.observe(eye);observer.observe(document.getElementById('bookName'));
}
window.addEventListener('blur',reset);
quiet.addEventListener('change',wake);
eye.addEventListener('contextmenu',e=>e.preventDefault());
eye.addEventListener('pointerdown',e=>{
  if(!e.isPrimary||e.button!==0||pressed)return;
  unlock();pressed={id:e.pointerId,time:now(),x:e.clientX,y:e.clientY,drag:false};
  eye.setPointerCapture(e.pointerId);wake();
});
function moved(e){return Math.hypot(e.clientX-pressed.x,e.clientY-pressed.y)>8}
eye.addEventListener('pointermove',e=>{
  if(pressed?.id===e.pointerId&&now()-pressed.time<330&&moved(e))pressed.drag=true;
});
eye.addEventListener('pointerup',e=>{
  if(pressed?.id!==e.pointerId)return;
  const quick=!pressed.drag&&!moved(e)&&now()-pressed.time<330;
  pressed=null;
  if(quick)tap();
  if(e.pointerType!=='mouse')lastInput=-10000;
});
for(const name of ['pointercancel','lostpointercapture'])eye.addEventListener(name,e=>{
  if(pressed?.id===e.pointerId)reset();
});
eye.addEventListener('click',e=>{if(e.detail===0)tap()});
function loop(ms){
  raf=0;
  if(small||quiet.matches){
    if(!pressed&&!slide&&ms-blink>440){lid=0;moveInstruments(0,0);render();return}
  }
  wake();
  if(document.hidden||ms-lastFrame<(pressed||slide||ms-blink<420||ms-lastInput<500?31:46))return;
  const dt=min(.06,(ms-lastFrame)*.001);lastFrame=ms;timer+=dt;
  const still=quiet.matches,t=still?0:timer;
  const split=pressed&&!pressed.drag&&ms-pressed.time>=330;
  const before=slide;
  expansion=still?+!!split:clamp(expansion+dt*(split?1.46:-1.92));
  slide=ease(expansion);
  if(before!==slide)ratchet(before,slide);
  if(slide!==before)layout();
  const idle=ms-lastInput>4800&&!pressed;
  const glance=t<2.5?0:sin(t*.78)>.72 ? .145 : sin(t*.78)<-.77 ? -.15 : 0;
  const gx=idle?glance+.019*sin(t*1.3):aimX,gy=idle&&!still?-.02*cos(t*.81)+glance*.43:idle?0:aimY;
  const tx=gx*(1-slide)+.845*slide,ty=gy*(1-slide)-.265*slide;
  const smooth=1-Math.exp(-dt*16);
  vX+=(tx-vX)*smooth;vY+=(ty-vY)*smooth;
  turnX=still?tx:turnX+(vX-turnX)*smooth;turnY=still?ty:turnY+(vY-turnY)*smooth;
  if(!still&&ms>blinkDue&&!pressed&&!slide){blink=ms;blinkDue=ms+5900+2200*hash(floor(ms))}
  const time=ms-blink;
  lid=time>=0&&time<320?(time<120?ease(time/120):1-ease((time-135)/185)):0;
  const targetFocus=idle ? .11+.09*sin(1.26*t) : clamp(.79-Math.hypot(gx,gy)*1.8);
  focus+=(targetFocus-focus)*(1-Math.exp(-dt*6));
  rotor=focus*.34+sin(t*.66)*.075+slide*.5;
  light=.46+sin(1.65*t)*.23+focus*.68;
  bob=round(sin(t*1.65)*1.65);
  if(small)bob=0;
  moveInstruments(dt,t);
  render();
}
return {dock,aimAt,tap};
}
