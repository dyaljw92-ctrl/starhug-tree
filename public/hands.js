'use strict';
let handActive=false,enabled=true,connected=false,handText='Starting gestures…',lastSerial=-1,handSeen=0;
let handTimer=0,busy=false,mouseHit=-1,previousHit=-1,heldSince=0,prevPoint=null,dwellBlock=0;
let pendingReel=false;
function resetHands(){prevPoint=null;handSeen=0;previousHit=-1;heldSince=0;$('pointer').hidden=true}
function nearest(x,y,r){let best=-1;for(let i=0;i<cards.length;i++){const d=Math.hypot(x-cards[i].x,y-cards[i].y);if(d<r){r=d;best=i}}return best}
function phase(){return mode||scene}
function setText(el,text){if(el.textContent!==text)el.textContent=text}
function gestureInfo(s){
 const ready=s?.state==='on';
 handActive=ready;
 const b=$('camera');
 b.classList.toggle('on',ready);b.title=enabled?'Turn off gestures':'Turn on gestures';b.setAttribute('aria-label',b.title);
 b.setAttribute('aria-pressed',ready);
 const msgs={starting:'Starting camera…',allow:'Allow StarHug Tree to use the camera when prompted.',denied:'Allow StarHug Tree in System Settings → Privacy & Security → Camera, then reopen the app.',unavailable:'Camera unavailable. Press H twice to try again.',off:'Gestures off · C to advance · H to enable gestures',lost:'Reopen StarHug Tree from the app.'};
 const age=performance.now()-since*1000;
 const viewing=phase(),reel=viewing==='show',hold=ready&&(!mode||reel)?s?.hold||0:0;
 const reelHint=viewing==='sky' && (sealing||s?.gather>0)?
    (sealing||s?.gather>=1?'The tree is back':'Keep bringing your hands together slowly'):
    s?.release?'Open your hand':
    hold>0?(reel?'Keep your fist closed to pause':'Keep your fist closed to play'):
    s?.primed?(reel?'Clap again to go back':'Clap again to play the slideshow'):
    reel?'Make a fist for 0.7s to pause':
    pendingReel?'Starting slideshow…':age<1310?'The stars are spreading out…':
    s?.wide?'Slowly bring both palms together to restore the tree':
    'Make a fist for 0.7s to '+(bookmark?'resume':'play')+' · Move to select, pinch to open';
 const label={
  orbit:s?.hands>1?'Use one hand · Spiral upward with your index finger':
    liftTarget>.04?'Keep spiraling upward to guide the stars':'Start low and spiral upward twice with your index finger',
  cake:age<660?'A star is appearing…':s?.ready?'Now snap your fingers':'Press your thumb and middle finger together, then snap to light the star',
  lit:s?.rest?'Lower your hands to keep the tree in view':'Make a wish, then open both hands',
  sky:reelHint,one:'Open your hand to go back',show:reelHint
 }[viewing];
 const meter=mode?$('handViewer'):$('hint');
 meter.classList.toggle('holding',hold>0);
 if(hold>0)meter.style.setProperty('--amount',String(hold));
 const msg=ready?label:(msgs[s?.state]||'Starting gestures…');
 setText($('hint'),msg);
 setText($('statusLabel'),ready?(s.hands?'Hand detected':'Gestures on'):(enabled?'Connecting…':'Gestures off'));
 $('statusLabel').dataset.ready=ready?'yes':'no';
 if(mode)setText($('handViewer'),msg);
}
function applyPose(s){
 gestureInfo(s);
 const t=performance.now(),age=t-since*1000;
 const pt=$('pointer');
 const fresh=lastSerial>=0 && lastSerial!==s.seq;lastSerial=s.seq;
 if(!handActive||loading||document.querySelector('dialog[open]')){pt.hidden=true;return}
 if(scene==='sky'&&!mode&&!pendingReel&&!stars.hidden){
  setGather(s.event==='gather'&&s.gather===1?1:Math.min(.95,s.gather||0));
  if(sealing||gatherGoal>0)return;
 }
 if(scene==='orbit'&&Number.isFinite(s.lift))liftTarget=Math.max(liftTarget,Math.min(.82,s.lift));
 if(!s.hands||mode||s.hands>1||s.hold>0||s.release||s.primed||pendingReel){
  pt.hidden=true;
  if(t-handSeen>260){prevPoint=null;previousHit=-1;hover(-1)}
 }else{
  handSeen=t;
  const a=scene==='orbit'?.84:.51;
  const x=prevPoint?prevPoint.x*(1-a)+s.x*W*a:s.x*W,y=prevPoint?prevPoint.y*(1-a)+s.y*H*a:s.y*H;
  pt.hidden=scene!=='sky'||stars.hidden;pt.style.left=x+'px';pt.style.top=y+'px';
  if(scene==='orbit')liftFinger(x,y,t);
  prevPoint={x,y};
  if(scene==='sky'&&!stars.hidden&&age>1780&&!s.primed&&!mode){
   const hit=nearest(x,y,Math.min(58,Math.max(36,W*.043)));
   if(previousHit!==hit){previousHit=hit;heldSince=t}
   if(hit>=0||t-heldSince>170)hover(hit);
  }
 }
 if(scene==='orbit'&&s.event==='spiral'&&s.lift===1){go('cake');return}
 if(!fresh||!s.event)return;
 if(scene==='cake'&&s.event==='snap'&&age>650){go('lit');return}
 if(scene==='lit'&&s.event==='open'&&age>520){go('sky');return}
 if(scene!=='sky')return;
 if(s.event==='clap'||s.event==='fist'){
  if(!mode&&stars.hidden)pendingReel=true;
  else show();
  return
 }
 if(mode==='one'&&s.event==='back'){exitView();return}
 if(s.event==='pinch'&&!s.hold&&!s.release&&!pendingReel&&!mode&&!stars.hidden&&age>1600){
  const hit=selection>=0?selection:nearest(s.x*W,s.y*H,58);
  if(hit>=0)openOne(hit);else notice('Move the light over a photo, then pinch to open it.',1400)
 }
}
async function readHands(){
 if(busy||document.hidden)return;busy=true;clearTimeout(handTimer);
 const view=phase(),action=document.hidden?'hidden':enabled?'on':'off';
 try{
  const res=await fetch('hand/'+view+'/'+action,{cache:'no-store',signal:AbortSignal.timeout(2800)});
  if(!res.ok)throw Error();
  const s=await res.json();connected=true;
  if(phase()===view&&!document.hidden&&enabled===(action==='on')) applyPose(s);
 }catch{connected=false;gestureInfo({state:'lost'});$('pointer').hidden=true}
 finally{busy=false;handTimer=setTimeout(readHands,document.hidden?1500:!connected?1000:enabled?32:520)}
}
function startHands(){enabled=!enabled;resetHands();readHands()}
function stopHands(){clearTimeout(handTimer);resetHands();fetch('hand/'+phase()+'/hidden',{keepalive:true}).catch(()=>{})}
$('camera').onclick=startHands;
addEventListener('pagehide',()=>{clearTimeout(handTimer);fetch('hand/'+phase()+'/end',{keepalive:true}).catch(()=>{})});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)readHands()});
function audioCommand(s){fetch('sound/'+s,{cache:'no-store'}).catch(()=>{})}
