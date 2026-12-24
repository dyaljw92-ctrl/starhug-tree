'use strict';
const stage=$('stage'),stars=$('stars'),viewer=$('viewer'),screening=$('slide'),files=$('files'),guide=$('guide'),library=$('library');
let cards=[],order=[],loading=false,renew=false,session=0,muted=false,focus=-1,mode='',at=0,bookmark=null,paused=false,left=3800,started=0,timeout,noticeTimer,photoTimer,selection=-1,pointerStart=null;
function notice(text,ms=2800){clearTimeout(noticeTimer);$('toast').textContent=text;$('toast').hidden=false;noticeTimer=setTimeout(()=>$('toast').hidden=true,ms)}
function play(a){a.play()?.catch(()=>{})}
// Keep changes to music and video in the order the viewer requested them.
// Chimes stay independent so the first sparkle is timed to the photo.
let soundQueue=Promise.resolve();
function albumSound(command){
 soundQueue=soundQueue.then(async()=>{
  if(document.hidden&&['play','sky','ambient','movie','reveal','ignite','spread','gather','settle'].includes(command))return false;
  const r=await fetch('sound/'+command,{cache:'no-store',signal:AbortSignal.timeout(1500)});
  return !!r?.ok;
 }).catch(()=>false);
 return soundQueue
}
function sound(){
 const v=screening.querySelector('video');
 muted=v?.muted&&!muted?false:!muted;
 if(v)v.muted=muted;
 albumSound(muted?'mute':'unmute');$('volume').classList.toggle('muted',muted);
}
function playMovie(v,step){
 const current=()=>session===step&&mode==='one';
 v.onpause=()=>{if(current())$('pause').textContent='Play'};
 v.onplay=()=>{if(current())$('pause').textContent='Pause'};
 // Some browsers require a click before playing a local video with sound.
 v.play()?.catch(async err=>{
  if(!current()||document.hidden||err?.name==='AbortError')return;
  v.muted=true;
  try{await v.play()}catch{if(current())$('pause').textContent='Play';return}
  if(current()&&!muted)notice('Tap the music note to hear the video.')
 })
}
$('music').onclick=$('volume').onclick=sound;
const captions={orbit:'Grow the tree',cake:'Light the star',lit:'Reveal the stars',sky:'Start over'};
function itemCount(n,noun){return n+' '+noun+(n===1?'':'s')}
function albumCount(){
 const videos=cards.filter(c=>c.movie).length;
 return itemCount(cards.length-videos,'photo')+' · '+itemCount(videos,'video')
}
function ui(){
 const has=cards.length>0,galaxy=scene==='sky',active=handActive;
 $('pick').querySelector('span').textContent=loading?'Loading…':has?'Choose photos':'Choose photos and videos';
 $('pick').disabled=loading;
 $('changeNew').title=captions[scene];
 $('seeAll').hidden=true; $('playNew').disabled=!galaxy||!order.length;
 $('playNew').title=bookmark?'Resume slideshow':'Christmas slideshow';
 $('pick').hidden=has&&order.length>0;
 $('next').querySelector('span').textContent=captions[scene];
 $('next').classList.toggle('primary',has&&!galaxy);
 $('reel').classList.toggle('primary',galaxy);
 $('reel').hidden=!order.length;
 $('reel').querySelector('span').textContent=bookmark?'Resume slideshow':'Christmas slideshow';
 $('manage').querySelector('span').textContent=has?albumCount():'Add photos and videos · Up to 100 items';
 $('manage').classList.toggle('has-media',has);
 $('hint').textContent='';
 $('message').hidden=scene==='sky'||scene==='cake';$('message').src=asset(scene==='lit'?'christmas.png':'wish.png');
 $('message').alt=scene==='lit'?'Merry Christmas':'Make a Wish';
 fit();
}
function go(key,instant=false){
 clearGather();
 clearTimeout(photoTimer);scene=key;since=performance.now()/1000-(instant?3:0);stage.dataset.scene=key;
 pendingReel=false;hover(-1);stars.hidden=true;
 if(key==='cake')fromLift=liftShown;
 else resetMagic();
 if(scene==='orbit'){bookmark=null;albumSound('reset');spin=0}
 else if(scene==='cake')albumSound('reveal');
 else if(scene==='lit'&&!instant)albumSound('ignite');
 else if(scene==='sky'&&!instant)albumSound('spread');
 ui();fallback(instant&&scene==='lit');resetHands();
 if(scene==='sky'){if(instant){stars.hidden=false;layoutStars()}else photoTimer=setTimeout(()=>{stars.hidden=false;layoutStars();for(const b of stars.children)b.animate?.([{opacity:0,scale:.2},{opacity:1,scale:1}],{duration:510,delay:rnd()*710,fill:'backwards'});if(pendingReel){pendingReel=false;show()}},1310)}
}
function advance(){if(mode||loading)return;go(({orbit:'cake',cake:'lit',lit:'sky',sky:'orbit'})[scene])}
$('next').onclick=advance;
function setFiles(replacing=false){if(loading||mode)return;renew=replacing;files.value='';files.click()}
$('pick').onclick=()=>setFiles();
$('more').onclick=()=>{library.close();setFiles()};
$('replace').onclick=()=>{library.close();setFiles(true)};
$('manage').onclick=()=>{
 if(!cards.length){setFiles();return}
 if(loading)return;
 $('stats').textContent=albumCount()+' · 100 items max';
 $('more').disabled=cards.length>=100;library.showModal();
};
$('empty').onclick=()=>{library.close();clearAlbum();go('orbit');notice('Selection cleared.')};
$('helpBtn').onclick=()=>guide.showModal();
for(const d of document.querySelectorAll('dialog')){
 d.querySelector('.x').onclick=()=>d.close();
 d.addEventListener('click',e=>{if(e.target===d&&!(e.clientX>=d.getBoundingClientRect().x&&e.clientX<=d.getBoundingClientRect().right&&e.clientY>=d.getBoundingClientRect().y&&e.clientY<=d.getBoundingClientRect().bottom))d.close()});
}
guide.querySelector('.done').onclick=()=>guide.close();
$('fullscreen').hidden=!document.fullscreenEnabled;
$('fullscreen').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{notice('Use your browser’s full-screen option.')}};
function clearAlbum(){
 for(const c of cards)URL.revokeObjectURL(c.url);
 cards=[];order=[];bookmark=null;stars.replaceChildren();albumSound('reset');selection=-1;
}
function readOnce(el,kind,delay=12000){return new Promise((resolve,reject)=>{
 let timer;
 const clean=()=>{clearTimeout(timer);el.removeEventListener(kind,ok);el.removeEventListener('error',fail)};
 const ok=()=>{clean();resolve()},fail=()=>{clean();reject(Error('format'))};
 timer=setTimeout(fail,delay);el.addEventListener(kind,ok);el.addEventListener('error',fail)
})}
async function importFile(file){
 const movie=file.type.startsWith('video/')||/\.(mov|mp4|m4v|webm|3gp)$/i.test(file.name);
 const url=URL.createObjectURL(file),el=document.createElement(movie?'video':'img'),thumb=document.createElement('canvas');
 try{
  if(movie){el.muted=true;el.playsInline=true;el.preload='auto'}
  let ready=readOnce(el,movie?'loadeddata':'load');el.src=url;if(movie)el.load();await ready;
  if(movie&&el.duration>.4){let sought=readOnce(el,'seeked',2000);el.currentTime=.21;await sought.catch(()=>{})}
  const w=movie?el.videoWidth:el.naturalWidth,h=movie?el.videoHeight:el.naturalHeight;
  if(!w||!h)throw Error('dimensions');
  const scale=Math.min(1,300/Math.max(w,h));thumb.width=Math.max(1,w*scale);thumb.height=Math.max(1,h*scale);
  thumb.getContext('2d').drawImage(el,0,0,thumb.width,thumb.height);
  return {movie,url,thumb,name:file.name,id:[file.name,file.size,file.lastModified].join('|')};
 }catch(err){URL.revokeObjectURL(url);return null}
 finally{el.removeAttribute('src');if(movie)el.load()}
}
async function addFiles(list,replace=false){
 if(!list.length||loading||mode)return;loading=true;ui();
 const added=[],known=new Set(replace?[]:cards.map(c=>c.id)),max=100-(replace?0:cards.length);
 for(let i=0;i<list.length&&added.length<max;i++){
  const f=list[i],key=[f.name,f.size,f.lastModified].join('|');
  if(known.has(key)||(!/^(image|video)\//.test(f.type)&&!/\.(jpg|jpeg|png|webp|gif|heic|heif|avif|mp4|mov|webm|m4v)$/i.test(f.name)))continue;
  notice('Preparing your stars · '+(i+1)+' / '+list.length,16000);
  const card=await importFile(f);if(card){added.push(card);known.add(card.id)}
 }
 loading=false;
 if(!added.length){ui();notice(cards.length>=100?'Album full. Open My Album to choose new files.':'Nothing added. Check for duplicates or unsupported formats.',4800);return}
 if(replace)clearAlbum();
 cards.push(...added);bookmark=null;
 sortReel();
 buildStars();ui();
 const skipped=list.length-added.length;
 notice(itemCount(added.length,'item')+' added'+(skipped?' · '+skipped+' skipped (duplicates, unsupported files or album limit)':''),skipped?5000:2400)
}
files.onchange=()=>{const items=Array.from(files.files);files.value='';addFiles(items,renew)};
window.addEventListener('dragover',e=>{e.preventDefault()});
window.addEventListener('drop',e=>{e.preventDefault();if(!document.querySelector('dialog[open]'))addFiles(Array.from(e.dataTransfer.files))});
function buildStars(){
 clearGather();
 stars.replaceChildren();
 cards.forEach((c,i)=>{
  const b=document.createElement('button');b.className='star'+(c.movie?' movie':'');b.setAttribute('aria-label',(c.movie?'Video ':'Photo ')+(i+1));
  b.append(c.thumb);c.node=b;
  b.onpointerenter=e=>{if(e.pointerType==='mouse')hover(i)};
  b.onpointerleave=e=>{if(e.pointerType==='mouse')hover(-1)};
  b.onclick=e=>{e.stopPropagation();openOne(i)};
  b.style.setProperty('--turn',(rnd()-.5)*22+'deg');b.style.setProperty('--delay',-rnd()*6+'s');
  stars.append(b)
 });layoutStars();
}
function layoutStars(){
 const gap=Math.min(62,Math.sqrt(W*H/Math.max(42,cards.length))*.5);
 const top=document.querySelector('header').getBoundingClientRect().bottom+29;
 const bottom=Math.max(top+15,document.querySelector('footer').getBoundingClientRect().top-18);
 let placed=[];
 for(const c of cards){
  let best=-1,xx=0,yy=0;
  for(let j=0;j<180;j++){
   let x,y;
   if(skyData&&j<100){
    const z=Math.floor(rnd()*260000)*10;
    x=.5+skyData[z+6]/24000;y=.5+skyData[z+7]/24000;
    if(x<.065||x>.935||y<top/H||y>bottom/H)continue;
    x*=W;y*=H;
   }else {x=26+rnd()*(W-52);y=top+rnd()*(bottom-top)}
   let d=Infinity;
   for(const a of placed)d=Math.min(d,Math.hypot(x-a.x,y-a.y));
   if(d>best){best=d;xx=x;yy=y}
   if(d>=gap)break;
  }
  c.x=xx;c.y=yy;placed.push(c);
  const dim=Math.max(13,Math.min(W/45,22))*(.9+rnd()*.26);
  c.node.style.setProperty('--dim',dim+'px');c.node.style.left=xx+'px';c.node.style.top=yy+'px';
 }
}
function hover(i){
 if(selection===i)return;
 cards[selection]?.node.classList.remove('enlarged');selection=i;
 cards[i]?.node.classList.add('enlarged');
}
function cleanView(){
 clearTimeout(timeout);session++;const v=screening.querySelector('video');if(v){v.pause();v.removeAttribute('src');v.load()}
 screening.replaceChildren();
}
function showFrame(i,cue=true){
 document.querySelector('header').inert=true;document.querySelector('footer').inert=true;
 cleanView();const step=session,c=cards[i];focus=i;
 viewer.hidden=false;stars.hidden=true;$('pointer').hidden=true;
 $('count').textContent=mode==='show'?'Christmas slideshow'+'  ·  '+(at+1)+' / '+order.length:(c.movie?'Video':'Photo')+' · '+(i+1)+' / '+cards.length;
 const wrap=document.createElement('figure'),el=document.createElement(c.movie?'video':'img');
 const fail=()=>{
  if(session!==step)return;
  notice('This file can’t be opened. Try another one.');
 };
 el.onerror=fail;
 if(c.movie){
  albumSound('movie');
  el.autoplay=true;el.loop=true;el.playsInline=true;el.muted=muted;el.poster=c.thumb.toDataURL('image/jpeg');
  el.src=c.url;
 }else{if(mode==='one')albumSound('ambient');el.alt='Album photo';el.src=c.url}
 wrap.append(el);
 screening.append(wrap);
 $('pause').hidden=mode==='one'&&!c.movie;
 $('prev').disabled=(mode==='show'?at:focus)===0;
 $('skip').disabled=mode==='show'?at===order.length-1:i===cards.length-1;
 $('volume').hidden=mode==='one'&&!c.movie;
 if(c.movie)playMovie(el,step);
 if(mode==='show'){
  $('pause').textContent='Pause';
  if(cue)audioCommand('ring');
  schedule()
 }
}
function finishSlide(){
 if(mode!=='show')return;
 if(at===order.length-1){exitView(true);notice('Slideshow complete · Back to the stars')}
 else step(1)
}
function schedule(){
 clearTimeout(timeout);started=performance.now();
 const token=session;
 timeout=setTimeout(()=>{if(session===token&&!paused)finishSlide()},Math.max(50,left))
}
function show(){
 if(sealing)return;
 clearGather();
 if(loading||!order.length){notice('Choose some photos to start the slideshow.');return}
 if(mode==='show'){exitView();return}
 if(scene!=='sky'||(stars.hidden&&!mode))return;
 mode='show';paused=false;
 at=bookmark?.at??0;left=bookmark?.left??3800;

 startSlide(!bookmark);bookmark=null;
}
function startSlide(cue=true){
 albumSound('play');
 showFrame(order[at],cue);
}
function openOne(i){if(!cards[i]||scene!=='sky'||sealing)return;clearGather();mode='one';hover(-1);showFrame(i)}
function step(by){
 let i=mode==='show'?at:focus,limit=mode==='show'?order.length:cards.length;
 if(i+by<0||i+by>=limit)return;
 if(mode==='show'){paused=false;at+=by;left=3800;startSlide()}else openOne(i+by);
}
let ringPaused=false;
function togglePause(){
 const v=screening.querySelector('video');
 if(v){if(v.paused)play(v);else v.pause();return}
 if(mode!=='show'){exitView();return}
 paused=!paused;
 if(paused){clearTimeout(timeout);left=Math.max(50,left-performance.now()+started);albumSound('pause')}
 else{albumSound('play');schedule()}
 $('pause').textContent=paused?'Resume':'Pause';
}
function exitView(done=false){
 if(mode==='show'){
  bookmark=done?null:{at,left:paused?left:Math.max(50,left-performance.now()+started)};
 }
 albumSound('sky');
 document.querySelector('header').inert=false;document.querySelector('footer').inert=false;
 cleanView();mode='';viewer.hidden=true;focus=-1;hover(-1);resetHands();stars.hidden=false;ui()
}
$('reel').onclick=show;$('exit').onclick=()=>exitView();$('pause').onclick=togglePause;
$('prev').onclick=()=>step(-1);$('skip').onclick=()=>step(1);
screening.onclick=()=>mode==='show'?togglePause():exitView();
document.addEventListener('visibilitychange',()=>{
 if(document.hidden){if(mode==='show'&&!paused)togglePause();screening.querySelector('video')?.pause();if(handActive)stopHands();albumSound('pause')}
 else if((scene==='sky'||scene==='lit')&&mode!=='show'&&!screening.querySelector('video'))albumSound('ambient')
});
window.addEventListener('keydown',e=>{
 if(document.querySelector('dialog[open]')||e.metaKey||e.altKey||e.ctrlKey)return;
 if(e.key.toLowerCase()==='m'){sound();return}
 if(e.key==='Escape'){if(mode)exitView();else go('orbit');return}
 if(mode&&['ArrowRight','ArrowLeft'].includes(e.key)){step(e.key==='ArrowRight'?1:-1);return}
 if(e.code==='Space'&&e.target.tagName!=='BUTTON'){e.preventDefault();if(mode)togglePause();else advance()}
});
stage.addEventListener('pointerdown',e=>{
 if(enabled||mode||e.target.closest('button,dialog')||loading)return;
 pointerStart={x:e.clientX,y:e.clientY,spin,scene};stage.setPointerCapture(e.pointerId);trail.length=0
});
stage.addEventListener('pointermove',e=>{
 if(!pointerStart||mode||pointerStart.scene!==scene)return;
 if(scene==='orbit')liftFinger(e.clientX,e.clientY,e.timeStamp);
 else if(scene!=='sky')spin=pointerStart.spin+(e.clientX-pointerStart.x)*.009
});
stage.addEventListener('pointerup',e=>{
 if(!pointerStart)return;
 const tap=pointerStart.scene===scene&&Math.hypot(e.clientX-pointerStart.x,e.clientY-pointerStart.y)<14;pointerStart=null;
 if(!tap||mode)return;
 if(scene==='cake'||scene==='lit')advance();
 else if(scene==='sky'&&!stars.hidden){const i=nearest(e.clientX,e.clientY,30);if(i>=0)openOne(i);else if(!cards.length)setFiles()}
});
stage.addEventListener('pointercancel',()=>pointerStart=null);
addEventListener('resize',()=>{fit();if(!stars.hidden)layoutStars()});

// Keep the star layout independent of the slideshow. Videos open on demand.
const byFilename=new Intl.Collator('en',{numeric:true,sensitivity:'base'});
function sortReel(){
 order=cards.map((_,i)=>i).filter(i=>!cards[i].movie)
   .sort((a,b)=>byFilename.compare(cards[a].name,cards[b].name))
}
$('addNew').onclick=()=>setFiles();
$('playNew').onclick=show;$('changeNew').onclick=advance;

window.addEventListener('keydown',e=>{
 if(e.repeat||e.metaKey||e.ctrlKey||e.altKey||document.querySelector('dialog[open]'))return;
 const k=e.key.toLowerCase();
 if(k==='p'&&scene==='sky'&&mode!=='one')show();if(k==='f')$('fullscreen').click();if(k==='h')startHands();
 if(k==='a'&&!mode)setFiles();if(k==='c'){if(mode)togglePause();else if(scene==='sky')go('orbit');else advance();}
 if(k==='?')guide.showModal();
});
sortReel();go('orbit');buildStars();setupRenderer();requestAnimationFrame(draw);readHands();
