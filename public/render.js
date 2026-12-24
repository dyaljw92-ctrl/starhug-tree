'use strict';
const $=id=>document.getElementById(id), clamp=x=>Math.min(1,Math.max(0,x)),smooth=x=>(x=clamp(x),x*x*(3-2*x)),tau=2*Math.PI;
const sky=$('stardust'),still=$('still'),fx=$('fx'),ctx=fx.getContext('2d');
let W,H,ratio,S,Y,gl,program,u={},n=0,skyData,scene='orbit',since=0,now=0,spin=0,trail=[],lastFrame=-1;
let liftTarget=0,liftShown=0,wand=null,wandDust=[],fromLift=0;
// The opening and closing gestures use the very same particle positions.
let gathered=0, gatherGoal=0, sealing=false, gatherStamp=0;
// Start only on accepted inward movement. A canceled sweep never plays the landing.
let inwardPlaying=false, inwardTime=0, lastInward=0;
function quietGather(){
 if(inwardPlaying)albumSound('release');
 inwardPlaying=false;lastInward=0;
}
function setGather(value){
 gatherStamp=performance.now();
 if(sealing)return;
 if(value>=1){
  inwardPlaying=false;lastInward=0;
  albumSound('settle');
 }else if(value<=0){
  quietGather();
 }else if(value>lastInward+.006){
  if(!inwardPlaying)albumSound('gather');
  inwardPlaying=true;inwardTime=gatherStamp;lastInward=value;
 }
 gatherGoal=clamp(value)*.92;
 if(gatherGoal>0){
  hover(-1);prevPoint=null;previousHit=-1;$('pointer').hidden=true;
  if(value>=1){gatherGoal=1;sealing=true}
 }
}
function clearGather(){
 quietGather();
 if(gathered>0||sealing||gatherGoal>0){
  for(const c of cards)if(c.node){
   c.node.style.transform='';c.node.style.opacity='';
  }
  stars.classList.remove('gathering');
  still.style.setProperty('--join','0');
  still.classList.remove('gathering');
 }
 gathered=gatherGoal=gatherStamp=0;sealing=false;
}
function gatherFrame(time,dt){
 if(!gathered&&!gatherGoal)return;
 if(scene!=='sky'||mode){clearGather();return}
 if(inwardPlaying && time-inwardTime>310){
  inwardPlaying=false;albumSound('release');
 }
 if(!sealing && time-gatherStamp>340)gatherGoal=0;
 const diff=gatherGoal-gathered;
 if(Math.abs(diff)<.003 && !sealing && !gatherGoal){clearGather();return}
 if(sealing && diff<.014){
  // Return to the already lit scene without repeating the snap or its sound.
  go('lit',true);return
 }
 gathered+=diff*(1-Math.exp(-dt/(sealing?.115:.125)));
 stars.classList.add('gathering');
 if(!n){
  still.classList.add('gathering');
  still.style.setProperty('--join',String(smooth(gathered)));
  still.style.setProperty('--shape-size',754*S+'px');
  still.style.setProperty('--shape-y',Y+'px');
 }
 for(let i=0;i<cards.length;i++){
  const c=cards[i],style=c.node.style;
  const k=(i*.618033989)%1,a=smooth((gathered-k*.115)/.87);
  const dx=c.x-W/2,dy=c.y-Y;
  const curl=lowMotion?0:Math.sin(a*Math.PI)*(.18+k*.22);
  const drift=1-Math.cos(curl)*(1-a);
  const sweep=Math.sin(curl)*(1-a);
  const x=-dx*drift-dy*sweep, y=-dy*drift+dx*sweep;
  style.transform='translate(-50%,-50%) translate('+x+'px,'+y+'px) rotate(var(--turn)) scale('+(1-a*.95)+')';
  style.opacity=String(1-smooth((a-.33)/.60));
 }
}

function resetMagic(){
 liftTarget=liftShown=fromLift=0;wand=null;wandDust.length=trail.length=0;
 $('message').style.opacity='';
}
function liftFinger(x,y,t){
 // Place glitter at evenly spaced points between camera samples, even at low FPS.
 let a=wand;
 if(!a||t-a.t>190||Math.hypot(x-a.x,y-a.y)>Math.min(W,H)*.42)a={x,y,t};
 const distance=Math.hypot(x-a.x,y-a.y);
 wand={x,y,t};
 if(distance<1.1&&trail.length)return;
 const step=lowMotion?13:4;
 const count=Math.min(54,Math.max(1,Math.ceil(distance/step)));
 for(let i=1;i<=count;i++){
  const u=i/count,px=a.x+(x-a.x)*u,py=a.y+(y-a.y)*u,at=a.t+(t-a.t)*u;
  trail.push({x:px,y:py,t:at});
  for(let j=0;j<(lowMotion?1:3);j++){
   const angle=rnd()*tau,rate=7+52*rnd()**2;
   wandDust.push({x:px,y:py,t:at,dx:Math.cos(angle)*rate,dy:Math.sin(angle)*rate-15,
    life:390+680*rnd(),size:.7+2*rnd()**2,spark:rnd(),phase:rnd()*tau});
  }
 }
 if(wandDust.length>1600)wandDust.splice(0,wandDust.length-1600);
 if(trail.length>390)trail.splice(0,trail.length-390);
}
function paintWand(time){
 const life=lowMotion?270:650;
 trail=trail.filter(v=>time-v.t<life);
 for(const v of trail){
  const f=clamp(1-(time-v.t)/life);
  glow(v.x,v.y,6+6*f,'153,200,255',.27*f*f);
 }
 wandDust=wandDust.filter(v=>time-v.t<v.life);
 for(const v of wandDust){
  const a=clamp((time-v.t)/v.life),f=(1-a)**1.4;
  const x=v.x+v.dx*a,y=v.y+v.dy*a+39*a*a;
  const brightness=.74+.26*Math.cos(a*15+v.phase);
  ctx.fillStyle=v.spark>.41?'#ffe5a9':'#b8deff';
  ctx.globalAlpha=f*brightness;
  ctx.fillRect(x,y,v.size,v.size);
  if(v.spark>.9)shine(x,y,3+4*brightness,brightness*f);
 }
 ctx.globalAlpha=1;
 if(!wand)return;
 const f=1-smooth((time-wand.t-80)/260);
 if(f<=0)return;
 const {x,y}=wand;
 glow(x,y,57,'110,181,255',.43*f);
 glow(x,y,25,'255,191,83',.91*f);
 shine(x,y,(18+3*Math.sin(time*.01))*f,f);
 ctx.save();ctx.translate(x,y);ctx.rotate(Math.PI/4+time*.00065);
 shine(0,0,10*f,.9*f);ctx.restore();
}
const compact=matchMedia('(pointer:coarse)').matches,lowMotion=matchMedia('(prefers-reduced-motion: reduce)').matches;
function asset(s){return window.embedded?.[s]||s}
function fit(){
 W=innerWidth;H=innerHeight;
 ratio=Math.min(window.devicePixelRatio||1,2,Math.sqrt(3600000/(W*H)));
 sky.width=fx.width=Math.round(W*ratio);sky.height=fx.height=Math.round(H*ratio);
 if(gl)gl.viewport(0,0,sky.width,sky.height);
 const top=document.querySelector('header').getBoundingClientRect().bottom;
 const bottom=document.querySelector('footer').getBoundingClientRect().top;
 const room=Math.max(135,bottom-top);
 S=Math.min((room+25)/665,W/581);Y=top+(room-638*S)/2+301*S;
 if(H<520&&W>H){S=Math.min(H/605,W/615);Y=H*.465}
 $('message').style.top=Math.min(bottom-Math.min(55,.105*W,.055*H),Y+S*298+Math.min(21,room*.026))+'px';
 if(scene!=='sky'){
  still.style.inset='auto';still.style.width=still.style.height=754*S+'px';still.style.left=(W/2-377*S)+'px';still.style.top=(Y-377*S)+'px';
 }else {still.style.inset='0';still.style.width=still.style.height='auto'}
}
const vertex=`
precision highp float;
attribute vec4 xyz,orbit,color;
uniform float t,s,angle,fold,spread,pull,layer,warm;
uniform vec2 res,center,wandPos;
varying vec3 ink;
varying float special;
void main(){
 float q=color.a,d=color.b,k=color.g;
 float flick=sin(k*922.+t*(1.64+q*1.9)),dr=sin(q*944.+t*(.51+k)),fl=cos(d*333.+t*(.65+d));
 float bright=.87+.22*flick+.20*dr+.12*fl;
 float cs=cos(angle),sn=sin(angle);
 vec3 pt=xyz.xyz/48.;
 float z=pt.x*sn+pt.z*cs;
 vec2 tree=vec2((pt.x*cs-pt.z*sn)*(1.+.00016*z),pt.y+z*.117)+vec2(dr,fl)*(1.+2.*k*k);
 float q2=q*q,q4=q2*q2,q8=q4*q4;
 float dens=(xyz.w/16000.)*(.28+1.51*q2+1.25*q8)*(1.+z*.0032);
 float ca=cos(t*.15),sa=sin(t*.15);
 vec2 start=mat2(ca,sa,-sa,ca)*(orbit.xy/48.)*(1.+.076*dr+.07*fl)+vec2(fl,dr)*9.;
 // The resting height of each particle determines its arrival time.
 float h=clamp((256.-pt.y)/473.,0.,1.);
 float startAt=.649*h+.041*k;
 float a=smoothstep(startAt,startAt+.128,fold);
 float scatter=smoothstep(0.,.79,spread-.21*d);
 float flight=4.*a*(1.-a);
 vec2 pos=mix(start,tree,a)+vec2(start.y,-start.x)*(.53*flight);
 // Curl in a ribbon from the wand to the moving edge of the new tier.
 float phi=t*2.64+12.*a+q*6.28;
 vec2 glint=vec2(cos(phi),.55*sin(phi))*(14.+73.*k*k);
 pos=mix(pos,wandPos+glint,pull*flight*(.12+.74*d*d));
 vec2 cloud=(orbit.zw/24000.+vec2(.0052*dr+.0041*fl,.0072*fl+.004*dr))*res;
 float lift=scatter*(1.-scatter);
 pos=mix(pos*s+center,res*.5+cloud,scatter)+lift*s*vec2(pt.z*2.5+180.*fl+2.*(pos.y-20.),240.*dr-120.-pos.x*.53);

 gl_Position=vec4(pos/res*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);
 float halo=2.18*(.046+q4*(.09+.72*d*d)+.97*q8*d);
 float flux=mix(halo*(1.-.86*smoothstep(0.,.68,fold))*(1.-step(.5,layer)),dens,a);
 flux+=flight*(.068+.62*q4)*(.28+.72*pull);
 if(layer>1.5)flux=0.;
 flux=mix(flux,.056+q4*(.67+1.61*d)+q8*q4*(1.26+3.84*d),scatter)*(1.+2.1*lift);
 float tint=mix(mix(k>.92?.8:.06,color.r,a),k>.915?.89:k>.79?.32:0.,scatter);
 float lights=a*(1.-scatter)*step(.74,color.r);
 float glowPass=smoothstep(0.,.29,warm-.66*(1.-h));
 tint=mix(tint,.08,lights*(1.-glowPass));
 flux*=1.+a*(1.-scatter)*(.27+lights*glowPass*(1.15+q4*2.1));
 float p=clamp((q-.935)*16.,0.,1.)*clamp((d-.805)*5.1,0.,1.);
 tint=mix(tint,.84,flight*(.37+.48*pull));
 special=p;
 float width=clamp(s*.57, .52,1.56);
 gl_PointSize=(2.25+q4*1.05+p*p*(11.+flick*4.)+scatter*.55)*width;
 float strength=(.49+.11*scatter)*bright*flux*min(1.,s*1.2);
 ink=mix(vec3(.49,.7,1.14),vec3(1.52,.72,.26),tint)*strength;
}`;
const fragment=`
precision mediump float;
varying vec3 ink;varying float special;
void main(){
 vec2 p=(gl_PointCoord-.5)*2.;
 float r=dot(p,p),h=max(0.,1.-r);
 float f=h*h/(1.+r*(2.+22.*special));
 f+=special*h/(1.+950.*abs(p.x*p.y));
 gl_FragColor=vec4(ink*f,1.);
}`;
async function setupRenderer(){
 try{
  gl=sky.getContext('webgl',{antialias:false,alpha:false,preserveDrawingBuffer:false});
  if(!gl)throw Error('2D');
  function shader(type,src){let a=gl.createShader(type);gl.shaderSource(a,src);gl.compileShader(a);if(!gl.getShaderParameter(a,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(a));return a}
  program=gl.createProgram();
  gl.attachShader(program,shader(gl.VERTEX_SHADER,vertex));gl.attachShader(program,shader(gl.FRAGMENT_SHADER,fragment));gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  let bytes;
  if(window.embedded)bytes=Uint8Array.from(atob(embedded.stars),ch=>ch.charCodeAt(0)).buffer;
  else bytes=await (await fetch('stars.bin')).arrayBuffer();
  if(bytes.byteLength!==5200000)throw Error('2D');
  const data=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,data);gl.bufferData(gl.ARRAY_BUFFER,bytes,gl.STATIC_DRAW);
  for(const [attr,index] of [['xyz',0],['orbit',8],['color',16]]){
   let loc=gl.getAttribLocation(program,attr);gl.enableVertexAttribArray(loc);
   gl.vertexAttribPointer(loc,4,index===16?gl.UNSIGNED_BYTE:gl.SHORT,index===16,20,index);
  }
  for(const key of ['t','s','angle','fold','spread','res','center','wandPos','pull','layer','warm'])u[key]=gl.getUniformLocation(program,key);
  gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);gl.clearColor(0,0,0,1);
  n=260000;skyData=new Int16Array(bytes);still.hidden=true;
 }catch(err){console.info('Canvas fallback',err.message);n=0;sky.hidden=true}
}
sky.addEventListener('webglcontextlost',e=>{e.preventDefault();n=0;still.hidden=false;fallback()});
sky.addEventListener('webglcontextrestored',()=>{sky.hidden=false;setupRenderer()});
function fallback(steady=false){
 if(n)return;
 const f=scene==='orbit'||scene==='cake'?'spiral':scene==='sky'?'galaxy':'tree';
 still.classList.toggle('forming',f==='spiral');
 still.style.backgroundImage='url("'+asset(f+'.webp')+'")';still.style.backgroundSize=f==='galaxy'?'cover':'contain';
 if(scene==='cake'||steady)return;
 still.animate?.([{opacity:0.12,scale:.89},{opacity:1,scale:1}],{duration:780});
}
function glow(x,y,r,color,opacity){
 if(!(opacity>0))return;
 const g=ctx.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,'rgba('+color+','+opacity+')');g.addColorStop(.25,'rgba('+color+','+opacity*.45+')');g.addColorStop(1,'rgba('+color+',0)');ctx.fillStyle=g;ctx.fillRect(x-r,y-r,r*2,r*2)
}
function shine(x,y,size,a){
 ctx.save();ctx.translate(x,y);ctx.globalAlpha=clamp(a);ctx.fillStyle='#fff5eb';ctx.beginPath();ctx.moveTo(0,-size);
 for(let i=0;i<4;i++){ctx.quadraticCurveTo(.055*size,-.055*size,size,0);ctx.rotate(Math.PI/2)}
 ctx.fill();ctx.restore();
}
let seed=89122;
function rnd(){seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return(seed>>>0)/4294967296}
const distant=Array.from({length:780},()=>[rnd(),rnd(),rnd()**4,rnd()*tau]);
// The star forms from frost at the tip. The snap warms its core and the
// little clusters of lights threaded through the branches.
function treetop(x,y,fold,spread,lit,t){
 const formed=smooth((fold-.816)/.17),strength=formed*(1-smooth(spread/.54));
 if(strength<=0)return;
 const pulse=.94+.06*Math.sin(t*3.5);
 ctx.save();ctx.translate(x,y-245*S);ctx.scale(S,S);
 glow(0,0,58,'154,206,255',strength*.46);
 glow(0,0,122,'255,166,57',strength*lit*.64*pulse);
 glow(0,0,48,'255,203,120',strength*lit*.95);
 const r=29*formed*(.89+.17*lit)*pulse;
 // A five-point silhouette with soft facets, resolved from many small sparks.
 for(let i=0;i<960;i++){
  const a=i%10,b=(i*0.618034)%1,h=(i*.14159265)%1;
  const th=a*Math.PI/5-Math.PI/2,th1=th+Math.PI/5;
  const inner=.45;
  const r1=a%2?inner:1,r2=a%2?1:inner;
  const k=(i%7===0?1:Math.sqrt(h))*(r+Math.sin(9*i+t)*1.3);
  const xx=k*((1-b)*r1*Math.cos(th)+b*r2*Math.cos(th1));
  const yy=k*((1-b)*r1*Math.sin(th)+b*r2*Math.sin(th1));
  const s=1.03+.46*lit;
  ctx.globalAlpha=strength*(.58+.4*Math.sin(i*674.2+t*2.35))*(i%7===0?1:.64+.36*lit);
  ctx.fillStyle=lit>.12?(i%3?'#ffcb60':'#fff4cc'):'#b5deff';
  ctx.fillRect(xx,yy,s,s);
 }
 ctx.globalAlpha=1;
 if(lit>0){
  const light=strength*lit;
  ctx.save();ctx.globalAlpha=light*.95;ctx.fillStyle='#fff9e1';
  ctx.beginPath();
  for(let i=0;i<4;i++){
   ctx.moveTo(0,0);ctx.lineTo(-2,0);ctx.quadraticCurveTo(-1,-3,0,-(i%2?22:32)*pulse);
   ctx.quadraticCurveTo(1,-3,2,0);ctx.closePath();ctx.rotate(Math.PI/2)
  }
  ctx.fill();ctx.restore();
  glow(0,0,19,'255,238,196',light*.98);
  for(let j=0;j<46;j++){
   const phase=(j*.754877666+t*.26)%1,theta=j*2.4+phase*.13;
   const rad=20+phase*54,xx=rad*Math.cos(theta),yy=rad*Math.sin(theta);
   const alpha=light*Math.sin(phase*Math.PI)**2;
   if(j%5===0)shine(xx,yy,2+phase*3,alpha);
   else{ctx.globalAlpha=alpha*.81;ctx.fillStyle='#ffdc8a';ctx.fillRect(xx,yy,1.65,1.65)}
  }
 }
 ctx.restore()
}

function draw(time){
 requestAnimationFrame(draw);
 if(document.hidden||time-lastFrame<(lowMotion?66:compact?31:22))return;
 const dt=Math.min(.09,(time-lastFrame)*.001);lastFrame=time;now=time*.001;const t=now*(lowMotion?.22:1);
 gatherFrame(time,dt);
 const age=now-since;
 if(scene==='orbit'){
  liftShown+=(liftTarget-liftShown)*(1-Math.exp(-dt/.104));
  if(liftTarget-liftShown<.0005)liftShown=liftTarget;
  $('message').style.opacity=String(1-smooth(liftShown/.29));
 }else if(scene==='cake'){
  // Keep a distinct breath for the treetop star even if the last loop was fast.
  const settle=fromLift>.07?.29:1.04;
  liftShown=age<settle?fromLift+(.82-fromLift)*smooth(age/settle):
    .82+.18*smooth((age-settle)/.36);
 }else{liftShown=1}
 const fold=liftShown;
 const spread=scene==='sky'?clamp(age/1.31)*(1-gathered):0;
 const warm=scene==='lit'?clamp(age/.91):scene==='sky'?1:0;
 const cx=W/2;
 if(n){
  gl.clear(gl.COLOR_BUFFER_BIT);gl.uniform2f(u.res,sky.width,sky.height);
  gl.uniform2f(u.center,cx*ratio,Y*ratio);
  gl.uniform1f(u.t,t);gl.uniform1f(u.s,S*ratio);gl.uniform1f(u.angle,t*.16+spin);
  gl.uniform1f(u.warm,warm);gl.uniform1f(u.fold,fold);gl.uniform1f(u.spread,spread);
  const pull=wand?(1-smooth((time-wand.t-100)/340))*(1-smooth((fold-.79)/.13)):0;
  gl.uniform2f(u.wandPos,wand?(wand.x-cx)/S:0,wand?(wand.y-Y)/S:0);
  gl.uniform1f(u.pull,lowMotion?0:pull);
  gl.uniform1f(u.layer,0);gl.drawArrays(gl.POINTS,0,72000);
  if(fold>0){gl.uniform1f(u.layer,1);gl.drawArrays(gl.POINTS,72000,88000)}
  if(spread>0){gl.uniform1f(u.layer,2);gl.drawArrays(gl.POINTS,160000,n-160000)}
 }else if(scene==='orbit'||scene==='cake'){
  const edge=87-79*smooth(fold/.82);
  still.style.setProperty('--edge',edge+'%');
  still.style.setProperty('--fade',String(1-smooth(fold/.84)));
  still.style.setProperty('--turn',(lowMotion?0:t*3)+'deg');
 }
 ctx.setTransform(ratio,0,0,ratio,0,0);ctx.clearRect(0,0,W,H);ctx.globalCompositeOperation='lighter';
 ctx.fillStyle='#d1e7ff';
 for(let i=0;i<distant.length;i++){
  const [a,b,k,p]=distant[i],x=a*W+Math.cos(p+t*.16)*3,y=b*H+Math.sin(p+t*.14)*5;
  const power=.55+.44*Math.sin(t*1.4+p*13),r=.6+k*1.4;
  ctx.globalAlpha=power*(.42+.44*k);ctx.fillRect(x,y,r,r);
  if(k>.92){glow(x,y,14,'140,180,255',.23);shine(x,y,2+k*power*5,power*.9)}
 }
 ctx.globalAlpha=1;
 if(fold<1){
  glow(cx,Y,270*S,'88,145,255',.22*(1-fold));
  glow(cx,Y,42*S,'193,224,255',.64*(1-fold));shine(cx,Y,31*S*(1+.21*Math.sin(t*2)),1-fold)
 }
 if(fold>0&&spread<1)glow(cx,Y+25*S,S*347,'100,147,255',.17*fold*(1-spread));
 if(spread>0)glow(.445*W,.51*H,Math.min(W,H)*.32,'222,203,242',.25*spread);
 treetop(cx,Y,fold,spread,smooth(warm/.31),t);
 if(wand||trail.length||wandDust.length)paintWand(time);
}
