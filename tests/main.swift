import Cocoa
let e=Engine()
e.active=true
var p=Pose(sign:.move,point:CGPoint(x:0.33,y:0.31),wrist:CGPoint(x:0.38,y:0.4),tip:nil,palmSize:0.17,snapGap:0.15,middleLength:1.3,isOpen:false)
func feed(_ a:[Pose],_ dt:Double=0.05){e.clock+=dt;e.read(a)}
var released=p;released.snapGap=0.92;released.middleLength=0.82
var l=released,r=released;l.isOpen=true;r.isOpen=true;l.sign = .palm;r.sign = .palm;r.wrist.x=0.7
func arms(){for _ in 0..<8 {feed([l,r])}}
func poses(_ sep:CGFloat)->[Pose]{
 var a=l,b=r;a.palmSize=0.15;b.palmSize=0.15
 a.wrist=CGPoint(x:0.5-sep/2,y:0.44);b.wrist=CGPoint(x:0.5+sep/2,y:0.44)
 if sep<0{return []}
 return sep==0 ? [a]:[a,b]
}
func clap(){
 for sep:CGFloat in [0.43,0.3,0.14,0.12,0.24,0.34,0.25,0.105] {feed(poses(sep),0.065)}
}
func check(_ success:Bool,_ str:String){
 if !success {print("FAILED",str,"scene",e.scene,"event",e.event);exit(1)}
}
func trace(_ turns:Double,_ dx:Double,_ dy:Double,_ climb:Double,_ frames:Int,_ phase:Double,_ jitter:Double=0.003)->(Bool,CGFloat){
 var spiral=RisingSpiral(), last:CGFloat=0
 for j in 0...frames {
  let t=Double(j)/Double(frames),a=turns*t*2*Double.pi+phase
  let pt=CGPoint(x:dx*cos(a)+jitter*sin(Double(j)*2.38),y:dy*sin(a)+climb*t-0.17+jitter*cos(Double(j)*2.31))
  let done=spiral.push(pt,Double(j)*0.05)
  check(spiral.progress>=last && spiral.progress<=1,"nondecreasing lift");last=spiral.progress
  if done {return(true,last)}
 }
 return (false,last)
}
var total=0,hit=0,errors=0
for dir:Double in [-1,1]{
 for phase:Double in [0,1.57,3.14,4.71]{
  for turns:Double in [1.5,2.0,2.5]{
   for f in [26,47,80]{
    for dx:Double in [0.072,0.14]{
     total+=1
     if trace(dir*turns,dx,dx*0.48,0.30,f,phase).0{hit+=1}
    }
   }
  }
  for dx:Double in [0.06,0.13,0.21]{
   for t:Double in [1,2,3]{
    if trace(dir*t,dx,dx,0,62,phase).0{errors+=1;print("flat",dir,t,dx,phase)}
   }
  }
 }
}
print("spirals",hit,"of",total,"flat-circle completions",errors,"of 72")
check(hit==total && errors==0,"spiral recognition")
for test in [(2.0,0.0,0.0,0.45),(2.0,0.14,0.0,0.0),(2.0,0.14,0.055,-0.32)]{
 check(!trace(test.0,test.1,test.2,test.3,60,0).0,"reject non-rising")
}
e.reset("orbit");e.clock+=1;feed([p]);feed([released]);arms();clap();check(e.event.isEmpty,"no early snap, open, clap")
for j in 0...60{
 let t=Double(j)/60,theta=t*4*Double.pi
 p.tip=CGPoint(x:0.12*cos(theta),y:0.065*sin(theta)+0.34*t-0.15);feed([p])
 if j==27{
  let lift=e.spiral.progress
  check(lift>0.05 && lift<0.9,"partial")
  for _ in 0..<28{feed([p])}
  check(abs(e.spiral.progress-lift)<0.012,"pause")
 }
}
print("resume",e.spiral.progress,e.event);check(e.event=="spiral","resume")
e.reset("cake");e.clock+=1;arms();clap();feed([released]);check(e.event.isEmpty,"no premature snap")
feed([p]);feed([released]);check(e.event.isEmpty,"one contact frame")
var clenched=p;clenched.sign = .fist
feed([clenched]);feed([clenched],0.15);feed([released]);check(e.event.isEmpty,"clenched hand")
feed([p]);feed([p],0.10);feed([released],0.33);check(e.event.isEmpty,"slow release")
feed([p]);feed([p],0.10);feed([l]);check(e.event.isEmpty,"natural open palm")
feed([p]);feed([p],0.09);feed([released]);check(e.event=="snap","snap")
e.reset("lit");e.clock+=1;feed([p]);feed([released]);clap();check(e.event.isEmpty,"no early gallery");arms();check(e.event=="open","open")
e.reset("sky");e.clock+=1;clap();check(e.event=="clap","clap in sky")
e.reset("show");e.clock+=1;clap();check(e.event=="clap","clap in show")
e.reset("sky");e.clock+=1;var pinch=p;pinch.sign = .pinch;feed([pinch]);feed([pinch],0.10);check(e.event=="pinch","select")
e.reset("one");e.clock+=1;feed([l]);feed([l],0.10);check(e.event=="back","back")
var fist=p;fist.sign = .fist
func hold(_ n:Int){for _ in 0..<n{feed([fist])}}
e.reset("sky");e.clock+=1;hold(10);check(e.event.isEmpty,"brief fist")
feed([l]);hold(17);check(e.event=="fist","held fist")
e.reset("show");hold(38);check(e.event.isEmpty,"hold repeats");for _ in 0..<5{feed([l])}
hold(16);check(e.event=="fist","second fist")
print("snap, open, clap, pinch, reel fist and release passed")
func clapRun(_ seq:[CGFloat],_ dt:CGFloat)->Int{
 var detector=DoubleClap(),hits=0
 for (i,item) in seq.enumerated(){if detector.push(poses(item),1+dt*CGFloat(i)){hits+=1}}
 return hits
}
precondition(clapRun([0.42,0.28,0.11,0.09,0.23,0.28,0.20,0.10],0.06)==1)
precondition(clapRun([0.4,0.31,0.21,0,0.23,0.25,0.18,0],0.08)==1)
precondition(clapRun([0.32,0.27,0.16,-1,0.23,0.28,0.15,-1],0.07)==1)
precondition(clapRun([0.36,0.32,0.12,0.09,0.35,0.36,0.37],0.06)==0)
precondition(clapRun([0.45,0.47,0.41,0.32,0.37,-1,0.43,0.4,0.37,-1],0.085)==0)
precondition(clapRun([0.30,0.10,0.29,0.095,0.28,0.11,0.25,0.09],0.12)==1)
for row:[CGFloat] in [[0.29,0.22,0.15,0.22,0.26,0.14],[0.41,0.32,0.23,-1,0.38,0.25,0.21,-1],[0.35,0.21,0,0.28,0.19,0],[0.22,0.175,0.135,0.24,0.13]]{
 for dt:CGFloat in [0.06,0.09,0.13,0.19]{check(clapRun(row,dt)==1,"clap \(row) \(dt)")}
}
print("clap regressions passed")
func profile(_ f:Int,_ phase:Double,_ radius:Double,_ height:Double){
 var spiral=RisingSpiral(),metrics=[Int]()
 for j in 0...f{
  let t=Double(j)/Double(f),a=2*t*2*Double.pi+phase
  let pt=CGPoint(x:radius*cos(a),y:radius*0.56*sin(a)+height*t-0.17)
  let done=spiral.push(pt,Double(j)*0.05)
  if j%5==0 || done{metrics.append(Int(100*spiral.progress))}
  if done {print("f",j,"of",f,metrics);return}
 }
 print("n/a",metrics)
}
for i:Double in [0,1.57,3.14,4.71] {profile(60,i,0.10,0.30)}
profile(60,0,0.14,0);profile(60,0,0.08,0.18)
var flatExtras=0,risingExtras=0,numExtras=0,downExtras=0
for f in [24,32,50,90]{
 for phase in 0...11 {
  for dir:Double in [-1,1]{
   for dx:Double in [0.06,0.11,0.18] {
    numExtras+=1
    let start=Double(phase)/6*Double.pi
    if trace(dir*2,dx,dx,0,f,start,0.005).0{print("false",f,phase,dir,dx);flatExtras+=1}
    if trace(dir*2,dx,dx*0.46,0.19,f,start,0.005).0{risingExtras+=1}
    if trace(dir*2,dx,dx*0.67,-0.28,f,start,0.005).0{downExtras+=1}
   }
  }
 }
}
print("additional traces per group",numExtras,"stationary",flatExtras,"down",downExtras,"small rises",risingExtras)

check(flatExtras==0 && downExtras==0 && risingExtras==numExtras,"additional spiral trajectories")
let jsonData=try JSONSerialization.jsonObject(with:Data(e.state.utf8)) as! [String:Any]
check(jsonData["lift"] != nil && jsonData["hold"] != nil && jsonData["release"] != nil,"JSON state")


func prepareSky(_ name:String="sky"){
 e.reset("orbit");e.clock+=2;e.reset(name);e.clock+=1.6
}
func sweep(_ width:Double,_ end:Double,_ n:Int,_ dt:Double,_ scale:Double=0.15, drift:Double=0, merge:Bool=false,stopEarly:Bool=false) {
 for j in 0...n+max(6,Int(0.23/dt)) {
  let f=min(1,Double(j)/Double(n))
  let smooth=f*f*(3-2*f)
  let gap=width-(width-end)*smooth
  var pair=poses(gap)
  for i in pair.indices {
   pair[i].palmSize=scale
   pair[i].center=CGPoint(x:pair[i].wrist.x+drift*smooth+0.002*cos(Double(j+i*7)),y:0.5+Double(i)*0.022+0.024*sin(f*3))
  }
  if j%2==0 {pair.reverse()}
  if stopEarly && j>=n/2 {return}
  if merge && gap<0.142 {pair=poses(0)}
  feed(pair,dt)
 }
}
var passed=0,failures=0
for width in [0.34,0.45,0.62]{
 for scale in [0.105,0.15,0.195] {
  for dt in [0.034,0.06,0.092,0.12]{
   for secs in [0.94,1.27,1.9,2.7]{
    prepareSky()
    sweep(width,min(0.127,scale*0.88),Int((secs/dt).rounded()),dt,scale,drift:0.009)
    if e.event=="gather" {passed+=1} else {failures+=1;print("miss",width,scale,dt,secs,e.gather.amount,e.event)}
   }
  }
 }
}
print("gathers",passed,"misses",failures)
prepareSky();sweep(0.46,0.09,27,0.05,0.14,merge:true)
check(e.event=="gather","Vision merges near the end")
let oldSeq=e.serial
arms();check(e.serial==oldSeq,"one gather only")
e.reset("lit");e.clock+=1;arms();check(e.event=="" && e.waitForRelease,"no immediate reopen")
for _ in 0..<7 {feed([])}
arms();check(e.event=="open","reopen by spreading palms after lowering")
prepareSky();sweep(0.48,0.09,29,0.06,stopEarly:true)
check(e.gather.amount>0.12 && e.gather.amount<0.88,"progress available")
for _ in 0..<8 {feed([])}
check(e.gather.amount==0 && e.event=="","cancel on lost hands")
for view in ["one","show"]{prepareSky(view);sweep(0.54,0.14,35,0.05);check(e.event != "gather" && e.gather.amount==0,"gallery only")}
prepareSky();arms();arms();check(e.gather.amount==0 && e.event=="","stationary")
sweep(0.52,0.09,25,0.05,drift:0.19);check(e.event != "gather","one hand moving")
prepareSky();arms();clap();check(e.event=="clap","clap while palms already wide")
for row:[CGFloat] in [[0.29,0.22,0.15,0.22,0.26,0.14],[0.41,0.32,0.23,-1,0.38,0.25,0.21,-1],[0.35,0.21,0,0.28,0.19,0],[0.22,0.175,0.135,0.24,0.13]]{
 for dt:CGFloat in [0.06,0.09,0.13,0.19]{
  prepareSky();for gap in row {feed(poses(gap),dt)}
  check(e.event=="clap","fast clap after sky fully expanded")
 }
}
prepareSky()
for _ in 0..<2 {
 for j in 0...7{feed(poses(0.49-Double(j)*0.054),0.041);check(e.gather.amount==0,"fast movement must not pull photos")}
}
check(e.event=="clap","high fps clap")
check(failures==0,"slow joins")
print("PASS palm merge, progress, cancellation, no reopen, no overlap with claps or media")
