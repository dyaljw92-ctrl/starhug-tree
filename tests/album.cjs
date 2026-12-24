const fs=require('fs'),vm=require('vm'),assert=require('assert')
let clock=0,elm={},alarms=[],sounds=[]
class El{
 constructor(){this.style={setProperty(){}};this.children=[];this.classList={toggle(){},remove(){},add(){}};this.dataset={}}
 querySelector(k){return k==='video'?null:this[k]??=new El()}
 append(v){this.children.push(v)}
 replaceChildren(){this.children=[]}
 setAttribute(){} addEventListener(){} getContext(kind){ return kind==="2d"?new Proxy({createRadialGradient:()=>({addColorStop(){}})},{get(a,k){return a[k]||(()=>{})}}):null } getBoundingClientRect(){return{top:710,bottom:56}}
 play(){return Promise.resolve()}
 toDataURL(){return 'data:,'}
}
const get=id=>elm[id]??=new El()
const sandbox={AbortSignal,innerHeight:810,innerWidth:1180,matchMedia:()=>({matches:false}),performance:{now:()=>clock},setTimeout:(cb,dt)=>{let timer={cb,dt};alarms.push(timer);return timer},clearTimeout:t=>{if(t)t.canceled=true},document:{getElementById:get,addEventListener(){},querySelectorAll:()=>[],createElement:()=>new El(),querySelector:k=>k==='dialog[open]'?null:get(k),hidden:false},window:{addEventListener(){}},Image:El,location:{protocol:'http:'},fetch:u=>{sounds.push(u);return Promise.resolve()},requestAnimationFrame(){},addEventListener(){},console,assert,alarm(dt){clock+=dt;let o=alarms.find(a=>a.dt===dt&&!a.canceled&&!a.used);assert(o);o.used=true;o.cb()},tick(dt){clock+=dt},sounds}
let code=''
const web=process.argv[2]||'public';
for(const k of ['render','hands','app'])code+=fs.readFileSync(web+'/'+k+'.js','utf8')+'\n'
code=code.replace('requestAnimationFrame(draw);readHands();','requestAnimationFrame(draw);')
vm.runInNewContext(code+`
assert.equal(cards.length,0)
assert.equal(order.length,0)
show();assert.equal(mode,'')
cards=['10.jpg','2.mp4','1.jpg','3.jpg'].map((name,i)=>({name,id:i,url:'blob:test'+i,movie:i===1,thumb:document.createElement('canvas')}))
sortReel();buildStars();ui()
let serial=0
function push(event,x=.5,y=.5,state={}){applyPose({state:'on',hands:1,event,x,y,seq:serial++,...state})}
function runFrames(n){for(let i=0;i<n;i++){tick(40);draw(performance.now())}}
push('');push('clap');push('open');push('snap');push('circle');push('fist');assert.equal(scene,'orbit');assert.equal(mode,'')
runFrames(3);push('',.6,.73,{lift:.18});runFrames(4);assert(liftShown>0&&liftShown<.18)
push('',.35,.5,{lift:.49});assert(wandDust.length>1&&trail.length>1);runFrames(19)
assert.equal(liftShown,.49);push('',.5,.5,{hands:0,lift:.32});runFrames(15);assert.equal(liftShown,.49)
push('',.55,.41,{lift:.69});runFrames(5);const h=liftShown;push('spiral',.56,.31,{lift:1});assert.equal(scene,'cake')
runFrames(1);assert(liftShown>=h&&liftShown<1);push('snap');assert.equal(scene,'cake')
runFrames(18);assert.equal(liftShown,1);push('open');push('clap');push('fist');assert.equal(scene,'cake')
push('snap');assert.equal(scene,'lit');runFrames(20);push('open');assert.equal(scene,'sky');assert(stars.hidden)
push('',.5,.5,{hands:2,primed:true});assert($('hint').textContent.includes('Clap again'))
push('clap');assert(pendingReel);alarm(1310);assert.equal(mode,'show');assert(!pendingReel)
runFrames(4);assert.equal(stars.children.length,4)
push('fist');assert.equal(mode,'');assert(!stars.hidden)
const remaining=bookmark.left;push('',.5,.5,{release:true});assert($('hint').textContent.includes('Open your hand'))
push('',.5,.5,{hold:.24});assert($('hint').textContent.includes('Keep your fist closed'))
push('fist');assert.equal(mode,'show');assert.equal(left,remaining)
push('clap');assert.equal(mode,'');push('clap');assert.equal(mode,'show')
const expected=[2,3,0]
assert.equal(order.length,expected.length)
for(let j=0;j<expected.length;j++){
 assert.equal(cards[focus].id,expected[j])
 assert.equal(screening.children[0].children.length,1)
 assert.equal($('count').textContent,'Christmas slideshow  ·  '+(j+1)+' / 3')
 alarm(j===0?remaining:3800)}
assert.equal(mode,'');assert.equal(sounds.filter(u=>u==='sound/ring').length,3)
let vi=cards.findIndex(c=>c.movie),card=cards[vi];prevPoint=null;push('pinch',card.x/W,card.y/H);assert.equal(mode,'one');assert.equal(focus,vi);push('back');assert.equal(mode,'')
go('orbit');assert.equal(liftShown,0);assert.equal(liftTarget,0);assert.equal(wand,null);assert(!pendingReel);assert(!bookmark)
go('sky');push('fist');assert(pendingReel);alarm(1310);assert.equal(mode,'show');push('fist');assert.equal(mode,'')
console.log('PASS empty album, gesture order, photo sorting, chimes, slideshow resume and video selection')
`,sandbox)
