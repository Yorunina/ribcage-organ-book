'use strict';

const opticalShader = `#version 300 es
precision highp float;
uniform vec2 gaze;
uniform vec4 motor;
uniform float pixel;
uniform float alarm;
uniform float direct;
uniform float printCells;
uniform vec2 inkShift;
uniform sampler2D mark;
in vec2 uv;
out vec4 frag;
const float PI=3.14159265;
const float TAU=6.2831853;
const vec3 black=vec3(.009,.017,.036);
const vec3 cyan=vec3(.37,.925,.886);
vec3 lampColor(){return mix(cyan,vec3(1.,.105,.047),alarm);}
const vec3 L=vec3(-.475,.72,.506);
float sat(float x){return clamp(x,0.,1.);}
float blend(float a,float b,float x){float t=sat((x-a)/(b-a));return t*t*(3.-2.*t);}
float edge(float x){return blend(-pixel*.60,pixel*.60,x);}
float stroke(float x,float w){return edge(w-abs(x));}
float square(float x){return x*x;}
float gauss(float x){return exp(-x*x);}
float hash(vec2 p){vec3 a=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
float noise(vec2 p){vec2 q=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(q),hash(q+vec2(1,0)),f.x),mix(hash(q+vec2(0,1)),hash(q+1.),f.x),f.y);}
float box(vec2 p,vec2 b,float r){vec2 d=abs(p)-b+r;return min(max(d.x,d.y),0.)+length(max(d,0.))-r;}
mat2 rot(float a){float s=sin(a),c=cos(a);return mat2(c,s,-s,c);}
float repeatAt(float a,float n){return fract(a*n/TAU+.5)-.5;}
float hex(vec2 p){p=abs(p);return max(p.y,dot(p,vec2(.8660254,.5)));}
float lamp(vec3 n,vec2 pos,vec2 size,float s,float angle){vec2 p=rot(angle)*(n.xy-pos);return blend(s,-s,box(p,size,min(size.x,size.y)*.48))*blend(.08,.36,n.z);}
vec3 studio(vec3 n,float gloss){
  vec3 spec=vec3(.83,.94,1.)*pow(1.-abs(n.z),3.)*(.28+.19*n.y);
  spec+=vec3(1.,.997,.95)*(lamp(n,vec2(-.36,.57),vec2(.25,.07),.135*gloss,.41)*.46+lamp(n,vec2(-.68,.31),vec2(.054,.21),.08*gloss,.52)*.13);
  spec+=vec3(.48,.69,1.)*lamp(n,vec2(.66,-.38),vec2(.25,.045),.09*gloss,.89)*.42;
  spec+=vec3(.67,.85,1.)*lamp(n,vec2(.86,.16),vec2(.022,.26),.06*gloss,-.18)*.23;
  return spec;
}
vec3 alloy(vec3 n,float polish){
  vec3 r=reflect(vec3(0,0,-1),n);
  float f=r.y+.23*r.x;
  vec3 b=mix(vec3(.045,.068,.109),vec3(.39,.48,.54),sat(f*.7+.38));
  b+=vec3(.44,.52,.55)*gauss((f-.68)*7.)+vec3(.55,.64,.78)*gauss((f+.55)*14.);
  b+=vec3(.41,.65,.86)*gauss((r.x-.81)*11.)*.55;
  b+=vec3(.71,.74,.64)*gauss((r.x+.68)*15.)*.66;
  return b*polish*.81+studio(n,1.)*.34;
}
vec3 inset(vec3 c,float d,float side,float w){
  c*=1.-.27*gauss(d/(w*2.7));
  c=mix(c,c*.54+vec3(.41,.45,.49)*sat(side),stroke(d-w*1.39,w*.44));
  c=mix(c,c*.4+vec3(.4,.46,.49)*sat(-side),stroke(d+w*1.39,w*.42));
  return mix(c,black*.65,stroke(d,w));
}
vec3 fastener(vec3 c,vec2 p,float radius){
  vec2 u=p/radius;float d=length(u);
  float b=dot(normalize(u+1e-5),vec2(-.6,.8));
  vec3 metal=vec3(.32,.39,.44)*(.86+.55*b+.36*u.x);
  metal+=vec3(.38,.43,.49)*stroke(d-.76,.07)*sat(b+.5);
  metal=mix(metal,black*.45,blend(.37,.31,hex(rot(.28)*u)));
  c=mix(c,vec3(.33,.36,.4)-b*.31,edge((1.17-d)*radius));
  c=mix(c,black,edge((1.-d)*radius));
  return mix(c,metal,edge((.81-d)*radius));
}
vec3 hull(vec3 s,vec3 n,float r){
  float h=s.y+.096+.097*blend(.40,.84,s.z);
  float l=dot(n,L),nv=n.z;
  float key=blend(-.56,1.02,l);
  float fill=blend(-.92,.49,l);
  vec3 white=mix(vec3(.265,.274,.287),vec3(.725,.733,.716),key);
  vec3 grey=mix(vec3(.308,.316,.32),vec3(.632,.645,.649),fill);
  vec3 c=mix(grey,white,edge(h));
  c+=vec3(.118,.11,.10)*gauss((n.y+.8)*4.4)*sat(.73-.34*n.x);
  c*=.55+.45*blend(.04,.66,nv);
  c+=vec3(.062,.074,.082)*gauss((nv-.24)*8.)*(.62+.38*n.x);
  c+=studio(n,1.65)*.265;
  c*=.82+.18*blend(0.,.08,abs(h));
  float seam=abs(h)-.052;
  if(seam<.017){
    vec3 mid=alloy(normalize(n+vec3(0.,h*6.,0.)),.5)*.58;
    mid=mix(mid,black,stroke(h,.018));
    float slots=stroke(repeatAt(atan(s.z,s.x),96.),.162);
    mid+=vec3(.12,.16,.18)*slots*stroke(h,.010);
    c=mix(c,mid,edge(-seam));c=inset(c,seam,sign(h)*.85,.006);
  }
  float port=length(vec2(s.z,s.y+.092));
  if(port<.325){
    c=inset(c,port-.292,-s.y*3.,.005);
    c=mix(c,alloy(n,.42),edge(.262-port));c=mix(c,black,edge(.24-port));
    c=mix(c,alloy(n,.82),edge(.204-port));c=mix(c,vec3(.02,.04,.076),edge(.133-port));
    c+=lampColor()*(stroke(port-.145,.008)+.16*gauss((port-.145)/.025))*motor.z;
  }
  if(s.z>.05){
    float channel=abs(s.x)-(.335+.34*s.z+.045*blend(.58,.36,s.z));
    if(abs(s.y)>.34)c=inset(c,channel,.36+sign(s.x)*.57,.0034);
    vec2 p=vec2(abs(s.x),s.y);
    c=fastener(c,p-vec2(.712,.278),.032);
    c=fastener(c,p-vec2(.644,-.467),.032);
    c=fastener(c,p-vec2(.067,-.795),.021);
    if(abs(s.x)<.34&&s.y>.65){
      vec2 rail=vec2(s.x,s.y+.19*s.x*s.x-.793);
      float e=box(rail,vec2(.128,.022),.019);
      c=inset(c,e,-rail.y*45.,.0033);c=mix(c,black,edge(-e));
      c+=lampColor()*(edge(-box(rail,vec2(.084,.006),.005))*.97+.30*gauss(length(rail*vec2(1.,5.))/.114))*motor.z;
    }
    if(s.x>.63&&s.y>-.04&&s.y<.17){
      vec2 v=rot(-.17)*(s.xy-vec2(.826,.04));
      v.x+=v.y*.08;
      if(abs(v.x)<.085){v.x=mod(v.x+.021,.042)-.021;float vent=box(v,vec2(.009,.05),.009);c=inset(c,vent,-.65,.0028);c=mix(c,black,edge(-vent));}
    }
    if(s.x<-.66&&s.y>-.07&&s.y<.22){
      vec2 u=vec2(s.z+.054*s.y,s.y);vec2 idUV=(u-vec2(.575,.051))/vec2(.294,-.13)+.5;
      if(all(greaterThan(idUV,vec2(0.)))&&all(lessThan(idUV,vec2(1.))))c*=1.-texture(mark,idUV).r*.73;
    }
    if(s.y<-.32){
      vec2 sl=rot(-.23)*(vec2(abs(s.x),s.y)-vec2(.34,-.766));
      if(abs(sl.x)<.123){sl.x=mod(sl.x+.0175,.035)-.0175;float groove=box(sl,vec2(.008,.052),.007);c=inset(c,groove,.24,.003);c=mix(c,black,edge(-groove));}
    }
  }
  c*=1.-.47*exp(-max(0.,r-.692)*27.);
  c+=lampColor()*exp(-max(0.,r-.67)*16.)*motor.z*(.046+.104*sat(-s.y));
  c=mix(c,vec3(.008,.012,.022),.45*blend(.19,.018,nv));
  return c;
}
vec3 collar(vec3 n,vec3 s,mat3 basis,float r){
  float a=atan(s.y,s.x);
  vec3 dir=vec3(s.xy/r,0),rad=basis*dir;
  float lateral=dot(rad,L);
  float cut=abs(repeatAt(a+.524,6.));
  vec3 steel=alloy(normalize(mix(n,rad,.42)),.99);
  vec3 c=black;
  if(r>.684){c=mix(alloy(normalize(n+rad*.25),.59),black,edge(r-.698));}
  else if(r>.668){c=vec3(.016,.024,.045)+steel*.07;}
  else if(r>.644){
    float t=(r-.644)/.024;c=alloy(normalize(n+rad*(t*1.13-.54)),.98)*(.42+.57*sin(t*PI));
    c*=.92+.08*sin(1700.*r);
  }else if(r>.602){
    c=vec3(.063,.092,.139)+alloy(n,.36)*(.65+.34*lateral);
    c*=.97+.03*sin(r*1300.);
    c*=1.-.88*stroke(cut,.008);
    if(cut>.438)c=fastener(c,vec2(cut-.5,r-.624),.013);
    float arc=stroke(r-.622,.004)*blend(.32,.305,cut);
    c=mix(c,black,arc);
    float dt=abs(repeatAt(a+1.57,3.));
    c+=lampColor()*(arc*blend(.109,.10,dt)*.92+gauss((r-.622)*51.)*blend(.14,.09,dt)*.25)*motor.z;
  }else if(r>.582){
    float f=repeatAt(a-.19*motor.x,137.);c=(.30+.37*blend(-.39,.4,f))*steel*blend(.582,.592,r);
  }else if(r>.537){
    float b=a-motor.x*.25;
    c=vec3(.026,.05,.076)+.073*steel;
    float major=stroke(repeatAt(b,24.),.022),minor=stroke(repeatAt(b,120.),.071);
    c+=vec3(.46,.59,.62)*max(major*stroke(r-.561,.010),minor*.65*stroke(r-.567,.005));
    c+=steel*stroke(r-.58,.0018);
  }else{c=alloy(normalize(n+rad*(r-.531)*73.),.96);}
  c+=lampColor()*gauss((r-.52)*29.)*.11*motor.z;
  return c;
}
float fiber(vec2 u){return noise(u)*.53+noise(u*vec2(2.5,1.58))*.31+noise(u*vec2(6.1,3.1))*.16;}
vec3 retina(vec2 p,float focus){
  float r=length(p),a=atan(p.y,p.x);
  float ang=a+.20*focus;
  float bore=.403-.166*focus;
  float f=(r-bore)/(.885-bore);
  float grain=sin(ang*13.)+.5*sin(ang*25.)+.3*cos(ang*43.);
  float tw=2.8*f+grain*1.3;
  vec2 q=vec2(ang*48.38+.6*sin(tw)+.47*sin(ang*11.-f),f*3.6);
  float ridges=fiber(q);
  float cells=fiber(vec2(ang*17.,f*7.+grain*.7));
  float splines=sin(ang*154.+1.5*sin(tw)+.45*sin(ang*45.));
  float k=sat((ridges-.44)*1.9+.58+.09*splines+.20*(cells-.5)+.04*grain);
  float corona=gauss((f-.14-ridges*.12)*6.6);
  float span=blend(-.13,.12,f)*blend(1.05,.49,f);
  float l=(.26+.60*k+.42*corona)*span;
  vec3 c=mix(vec3(.006,.058,.11),vec3(.035,.67,.69),sat(l*1.2));
  c+=vec3(.21,.36,.31)*l*l;
  c+=vec3(.34,.68,.59)*pow(k,4.)*span*(.25+.48*corona);
  c*=.68+.33*blend(.67,-.43,p.y)+.11*sin(a*5.);
  c+=vec3(.04,.2,.26)*gauss((r-.75)*9.);
  float facet=repeatAt(ang+.15*f,32.);
  c*=1.-.71*stroke(facet,.021)*blend(.54,.91,r);
  c+=vec3(.22,.72,.71)*stroke(r-.767,.004)*blend(.35,.29,abs(facet));
  c+=vec3(.15,.57,.57)*stroke(r-.852,.008)+vec3(.07,.26,.32)*stroke(r-.812,.003);
  float leaf=repeatAt(ang+f*.36,11.);
  float pupil=bore*(1.+.016*leaf*leaf*4.);
  c=mix(c,c*.13+vec3(.008,.055,.079)+.1*leaf,blend(.133,.058,f));
  float glow=max(c.g,c.b*.89);
  vec3 crimson=vec3(glow*1.26,.048*glow+.24*c.r*glow,.105*glow+.055*c.r);
  c=mix(c,crimson,alarm);
  c+=lampColor()*(gauss((r-pupil-.036)*115.)*.71+.3*gauss((r-pupil-.04)*22.));
  c*=1.10+direct*(.04+.31*k*k);
  c+=mix(vec3(.60,.93,.91),vec3(1.,.24,.12),alarm)*direct*(.16+.35*corona)*k*k*span;
  vec3 pit=vec3(.006,.012,.03)+vec3(.021,.062,.093)*square(r/bore);
  pit+=vec3(.033,.125,.158)*gauss((r/bore-.9)*46.)*sat(-p.y/bore);
  return mix(pit,c,blend(-pixel,pixel,r-pupil));
}
vec3 optics(vec3 s,vec3 ray,mat3 basis){
  float focus=motor.x,blink=motor.y;
  vec2 q=(s.xy+ray.xy*(.853-s.z)/ray.z)/.521;
  float d=length(q),angle=atan(q.y,q.x);
  vec2 p=q*(.995-.039*(1.-d*d))-.087*ray.xy/ray.z;
  float phi=angle+.69*d-.91*blink+.08*focus;
  float blade=repeatAt(phi,9.);
  float hole=(.888-.04*focus)*(1.-blink)*(1.+.225*blade*blade)-.009;
  vec3 c=vec3(0.);
  if(d<hole+.016){
    c=retina(p,focus);
    c*=.36+.64*blend(hole,hole-.106,d);
    c*=1.-.63*blink;
  }
  if(d>hole-.01){
    vec3 metal=vec3(.067,.097,.147)+vec3(.20,.27,.35)*(.5+blade)*(.53+.19*sin(angle*2.-blink)+.18*q.y);
    metal*=.96+.04*sin((phi+2.*d)*175.);
    metal*=.42+.58*blend(-.5,-.29,blade);
    metal+=vec3(.24,.3,.35)*gauss((blade-.47)*57.);
    metal*=1.-.72*gauss((abs(blade)-.5)*93.);
    metal+=lampColor()*.39*gauss((d-hole)*96.)*(1.-blink);
    c=mix(c,metal,blend(-.007,.007,d-hole));
  }
  vec3 g=basis*vec3(q*.68,sqrt(max(0.,1.-.4624*d*d)));
  c*=.48+.52*blend(.995,.88,d);
  c+=mix(vec3(.006,.058,.123),vec3(.15,.008,.012),alarm)*(.5-.5*q.y);
  c+=mix(vec3(.03,.31,.35),vec3(.49,.035,.012),alarm)*gauss((d-.84)*6.)*sat(-q.y)*(1.-blink);
  c+=vec3(.12,.25,.42)*gauss((d-.96)*45.)+.36*lampColor()*gauss((d-.988)*140.);
  float top=lamp(g,vec2(-.255,.374),vec2(.182,.074),.018,.48);
  top+=lamp(g,vec2(-.49,.238),vec2(.05,.063),.022,.54)*.73;
  vec3 light=vec3(.84,.97,1.);
  c+=light*(top*.26+lamp(g,vec2(-.316,.33),vec2(.24,.13),.16,.51)*.13);
  c+=light*(lamp(g,vec2(-.29,.335),vec2(.054,.037),.017,.50)*.66+lamp(g,vec2(-.35,.266),vec2(.014,.014),.009,.48)*.79);
  c+=vec3(.51,.81,1.)*(lamp(g,vec2(.395,-.36),vec2(.19,.023),.018,.8)*.29+lamp(g,vec2(.37,-.30),vec2(.20,.01),.024,.79)*.16);
  c+=vec3(.26,.50,.78)*lamp(g,vec2(.55,.03),vec2(.01,.18),.021,-.22)*.32;
  c+=vec3(.064,.088,.13)*blend(.10,.235,g.y-g.x*.16+g.x*g.x*.31);
  c+=vec3(.19,.47,.64)*gauss((length(g.xy-vec2(.023,.072))-.476)*95.)*sat(-g.y*2.)*.43;
  return c;
}
vec3 halftone(vec3 color,float radius){
  // Offset the print screen only. The sphere, optics and silhouette stay fixed.
  vec2 grid=uv*(.67*printCells)+inkShift;
  vec2 p=abs(fract(grid)-.5)*2.;
  float d=p.x+p.y-1.;
  // Diamond coverage; stagger the two junctions to make short ink bridges.
  float threshold=.5+d*(1.-.5*abs(d));
  float crossing=(p.x-p.y)*(.5-hash(floor(grid+.5)));
  threshold+=.24*crossing*(1.-abs(d));
  float grain=hash(floor(grid*7.))-.5;
  float tone=max(color.r,max(color.g,color.b));
  float feather=.86*printCells*pixel;
  float dots=smoothstep(-feather,feather,tone-threshold+.11*grain);
  float density=mix(.30,.65,smoothstep(.48,.77,radius));
  density*=smoothstep(.04,.16,radius)*mix(.75,1.,smoothstep(35.,49.,printCells));
  vec3 screened=color*(dots/max(.17,tone));
  return mix(color,screened,density*smoothstep(.075,.23,tone));
}
void main(){
  vec2 v=uv*1.034;
  float dist=length(v);if(dist>1.+pixel){frag=vec4(0.);return;}
  vec3 n=vec3(v,sqrt(max(0.,1.-dot(v,v))));
  vec2 direction=gaze*vec2(.519,-.466);
  vec3 axis=normalize(vec3(direction,sqrt(1.-dot(direction,direction))));
  vec3 right=normalize(vec3(axis.z,0.,-axis.x));
  mat3 basis=mat3(right,cross(axis,right),axis);
  vec3 s=transpose(basis)*n,ray=transpose(basis)*vec3(0.,0.,1.);
  float r=length(s.xy);
  vec3 c;
  if(s.z<=0.||r>.7)c=hull(s,n,r);
  else if(r>.521)c=collar(n,s,basis,r);
  else c=optics(s,ray,basis);
  c+=mix(vec3(.026,.102,.125),vec3(.2,.022,.01),alarm)*motor.w*exp(-square(r/.73));
  c+=vec3(.24,.016,.005)*alarm*(1.-motor.y)*gauss((r-.51)*8.5);
  float openLens=square(1.-motor.y)*blend(.08,.23,r);
  float scatter=(.26*gauss((r-.44)*5.9)+.095*gauss((r-.39)*3.6))*blend(.26,.48,r);
  c+=mix(vec3(.13,1.,.93),vec3(1.,.084,.023),alarm)*scatter*(.13+direct)*openLens;
  float knee=.65+(.045+.095*direct)*openLens*blend(.55,.4,r);
  vec3 peak=max(c-knee,vec3(0.));
  c=min(c,vec3(knee))+peak/(1.+peak/(1.-knee));
  if(printCells>0.)c=halftone(c,r);
  c+=.017*(hash(gl_FragCoord.xy)-.5);
  frag=vec4(clamp(c,0.,1.),1.-blend(1.-pixel*.61,1.+pixel*.61,dist));
}`;

function createOptic(unit) {
  const canvas = unit.querySelector('canvas');
  function renderer(){
    const gl=canvas.getContext('webgl2',{antialias:false,alpha:true,premultipliedAlpha:false});
    if(!gl) return null;
    const program=gl.createProgram();
    function attach(kind,code){
      const shader=gl.createShader(kind);
      gl.shaderSource(shader,code.trim());gl.compileShader(shader);
      if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program,shader);
    }
    attach(gl.VERTEX_SHADER,`#version 300 es
      out vec2 uv;
      void main(){uv=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);gl_Position=vec4(uv,0.,1.);}`);
    attach(gl.FRAGMENT_SHADER,opticalShader);
    gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    const label=document.createElement('canvas');label.width=512;label.height=160;
    const ink=label.getContext('2d');ink.fillStyle='#fff';ink.font='bold 94px Arial';ink.textAlign='center';ink.fillText('RC–01',256,102);
    for(let i=0;i<30;i++)ink.fillRect(111+i*9.8,120,i%3?4:7,13);
    gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,label);gl.generateMipmap(gl.TEXTURE_2D);
    const u=name=>gl.getUniformLocation(program,name),g=u('gaze'),m=u('motor'),px=u('pixel'),alarm=u('alarm');
    const direct=u('direct'),cells=u('printCells'),shift=u('inkShift');
    return (x,y,f,b,l,h,size,red,glow) => {
      if (size !== canvas.width) {
        canvas.width=canvas.height=size;
        gl.viewport(0,0,size,size);
        gl.uniform1f(px,2.068/size);
      }
      gl.uniform2f(g,x,y);
      gl.uniform4f(m,f,b,l,h);
      gl.uniform1f(alarm,red);
      gl.uniform1f(direct,glow);
      gl.uniform1f(cells,small?0:printCells);
      gl.uniform2fv(shift,inkSteps[inkFrame]);
      gl.drawArrays(gl.TRIANGLES,0,3);
    };
  }
  const clock = () => performance.now() / 1000;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  // Four held impressions per 800 ms, in fractions of a cell.
  const inkSteps = [[0, 0], [-.043, .032], [.024, -.045], [.049, .036]];
  let inkFrame = 0, inkTimer;
  const ease = x => { const a = Math.min(1, Math.max(0, x)); return a * a * (3 - 2 * a); };
  const eye = { x: -.28, y: .055, vx: 0, vy: 0, focus: .21, blink: 0, glow: 0 };
  let tx = eye.x, ty = eye.y, near = eye.focus, last = clock(), active = last, blinkAt = -50;
  let small = false, frame = 0, size = 0, printCells = 0, flight;
  let draw;
  function simple() {
    unit.classList.add('simple');
    canvas.hidden = true;
    draw = null;
  }
  try { draw = renderer(); } catch (error) { console.warn(error); }
  if (!draw) simple();
  canvas.addEventListener('webglcontextlost', simple);

  function wake() {
    clearTimeout(inkTimer);
    active = clock();
    if (!frame) frame = requestAnimationFrame(tick);
  }
  function resize() {
    const diameter = unit.clientWidth;
    size = Math.round(Math.min(1152, diameter * Math.max(small ? 2.5 : 1.8, devicePixelRatio)));
    printCells = diameter / Math.min(8, Math.max(6, diameter / 49));
    wake();
  }
  function aimAt(x, y) {
    const r = unit.parentElement.getBoundingClientRect();
    const dx = x - r.left - r.width / 2, dy = y - r.top - r.height / 2;
    const distance = Math.hypot(dx, dy);
    const span = small ? 335 : r.width * .45;
    const factor = (small ? .70 : 1) / Math.hypot(span, distance);
    tx = dx * factor;
    ty = dy * factor;
    near = 1 - ease((distance / r.width - .03) / .69);
    wake();
  }
  function blink() {
    wake();
    blinkAt = active;
  }
  const taps = [];
  const windowMs = 30000;
  let restore;
  function tap() {
    blink();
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
  function dock(target, animate, from) {
    flight?.cancel();
    target.prepend(unit);
    small = target.id === 'brandIcon';
    const to = unit.getBoundingClientRect();
    tx = small ? 0 : -.28;
    ty = .055;
    near = .21;
    if (small && !animate) eye.x = 0;
    if (animate && !reduced.matches && from.width && to.width) {
      blink();
      const transform = `translate(${from.left - to.left}px,${from.top - to.top}px) scale(${from.width / to.width})`;
      flight = unit.animate([{ transform }, { transform: 'none' }], { duration: 430, easing: 'cubic-bezier(.23,.73,.23,1)' });
      flight.onfinish = resize;
      if (!small) resize();
    } else resize();
    wake();
  }
  const scans = [[-.28,.055],[.23,-.30],[.56,-.20],[.03,.03],[-.36,.18],[-.04,.02]];
  function tick(now) {
    const t = now / 1000, dt = Math.min(.065, Math.max(.001, t - last));
    last = t;
    const idle = t - active, quiet = reduced.matches, elapsed = t - blinkAt;
    inkFrame = small || quiet ? 0 : Math.floor(now / 200) % inkSteps.length;
    let x = tx, y = ty, focus = near;
    if (small && idle > 1.2) {
      x = y = 0;
      focus = .18;
    } else if (!small && idle > 3.4 && !quiet) {
      const i = idle > 11.8 ? 5 : idle > 9.7 ? 4 : idle > 8.3 ? 3 : idle > 6.28 ? 2 : idle > 5.55 ? 1 : 0;
      [x, y] = scans[i];
      x += .017 * Math.sin(2.4 * t);
      y += .012 * Math.cos(3.7 * t);
      focus = .19 + .085 * Math.sin(t * 2.2);
    }
    const closing = ease(elapsed / .134) * (1 - ease((elapsed - .173) / .285));
    const rest = small || quiet ? 0 : ease((idle - 15) / 1.24);
    const pulse = small || quiet ? 0 : ease((idle - 8.1) / .09) * (1 - ease((idle - 8.2) / .18));
    const shutter = Math.max(closing, .105 * rest, pulse);
    const heat = Math.exp(-Math.max(0, elapsed - .33) * 6) * ease((elapsed - .2) / .19);
    for (let k = 0; k < 6; k++) {
      const h = dt / 6, w = idle > 3.4 ? 13 : 21;
      eye.vx += h * ((x - eye.x) * w * w - 1.66 * w * eye.vx);
      eye.vy += h * ((y - eye.y) * w * w - 1.66 * w * eye.vy);
      eye.x += h * eye.vx;
      eye.y += h * eye.vy;
    }
    eye.focus += (focus - eye.focus) * (1 - Math.exp(-dt * 11));
    eye.blink = Math.max(shutter, eye.blink - dt * 4.35);
    const facing = 1 - ease(Math.hypot(eye.x, eye.y) / .44);
    const target = small ? 0 : facing * (1 - rest);
    eye.glow += (target - eye.glow) * (1 - Math.exp(-dt * (target > eye.glow ? 9 : 18)));
    const glow = eye.glow * (1 - eye.blink);
    const lit = (1.22 + .31 * glow) * (1 - .7 * eye.blink) * (1 - .28 * rest) * (.98 + .02 * Math.sin(t * 3.1));
    const values = [eye.x, eye.y, eye.focus, eye.blink];
    ['--x', '--y', '--focus', '--blink'].forEach((name, i) => unit.style.setProperty(name, values[i].toFixed(5)));
    if (draw && size) draw(...values, lit, heat, size, unit.classList.contains('alert') ? 1 : 0, glow);
    else unit.style.setProperty('--glow', glow.toFixed(4));
    frame = rest === 1 || (small && idle > 2) || (quiet && idle > 1) ? 0 : requestAnimationFrame(tick);
    if (!frame && !small && !quiet && draw) {
      inkTimer = setTimeout(() => { frame = requestAnimationFrame(tick); }, 200 - now % 200);
    }
  }
  reduced.addEventListener('change', wake);
  window.addEventListener('resize', resize);
  window.addEventListener('pointermove', e => { if (e.isPrimary && !reduced.matches) aimAt(e.clientX, e.clientY); }, { passive: true });
  window.addEventListener('pointerdown', e => { if (e.isPrimary && !reduced.matches) aimAt(e.clientX, e.clientY); }, { passive: true });
  return { dock, aimAt, tap };
}
