import Cocoa
import Vision
import AVFoundation

// Two open palms move inward from opposite sides. Measure the moving part
// of the stroke, not the time spent holding the starting pose before a clap.
struct Gather {
 private var left:CGFloat=0, right:CGFloat=0, finish:CGFloat=0
 private var start:Double = -10, last:Double = -10, movingSince:Double?
 private var previous:CGFloat=0, closest:CGFloat=0
 private var samples=0, nearAt:Double?, lastOpen:Double = -10
 private(set) var amount:CGFloat=0
 private(set) var ready=false
 private(set) var complete=false
 private mutating func cancel(){self=Gather()}
 private mutating func join(_ now:Double)->Bool{
  if nearAt==nil {nearAt=now}
  if now-(nearAt ?? now)<0.105 {return false}
  complete=true;amount=1;return true
 }
 mutating func push(_ hands:[Pose],_ now:Double)->Bool {
  if complete {return false}
  if now-last>0.30 {cancel()}
  guard hands.count==2 else {
   // Vision can combine the palms right at the end of a deliberate sweep.
   if hands.count==1, amount>=0.68, previous<finish+0.065,
      let began=movingSince,now-began>=0.46,
      abs((hands[0].center ?? hands[0].wrist).x-(left+right)/2)<0.105 {
    return join(now)
   }
   if now-last>0.19 {cancel()}
   return false
  }
  let a=hands[0],b=hands[1],p=a.center ?? a.wrist,q=b.center ?? b.wrist
  let x=min(p.x,q.x),y=max(p.x,q.x),gap=y-x
  let scale=max(0.08,min(0.225,(a.palmSize+b.palmSize)/2))
  let open=a.isOpen && b.isOpen
  if open {lastOpen=now}
  if abs(p.y-q.y)>max(0.145,scale*1.28) || a.sign == .fist || b.sign == .fist {
   cancel();return false
  }
  if now-lastOpen>0.26 && amount<0.50 {cancel();return false}
  if now-start>4.6 || (movingSince != nil && gap>closest+0.072) {cancel()}
  let wide=gap>=max(0.285,min(0.326,scale*1.68)) && x<0.46 && y>0.54
  if open && wide && (start<0 || gap>right-left+0.008) {
   left=x;right=y;start=now;last=now;previous=gap;closest=gap
   finish=min(gap*0.51,max(0.13,min(0.205,scale*1.14)))
   movingSince=nil;samples=0;amount=0;nearAt=nil;ready=true
   return false
  }
  guard ready else{return false}
  let span=right-left,delta=span-gap
  let dt=now-last,step=previous-gap
  last=now;previous=gap;closest=min(closest,gap)
  if delta<0.025 {movingSince=nil;samples=0;amount=0;nearAt=nil;start=now;return false}
  // Reject an abrupt clap, even if both hands were held wide for a long time.
  if step>max(0.105,dt*1.15) {cancel();return false}
  if movingSince==nil {movingSince=now-min(dt,0.07)}
  if step>0.002 {samples+=1}
  let elapsed=now-(movingSince ?? now)
  let inward=min(x-left,right-y)
  let travel=delta/max(0.10,span-finish)
  if elapsed<0.34 && travel>0.84 {cancel();return false}
  if elapsed>=0.21 && samples>=3 && inward>0.013 {
   amount=max(0,min(0.91,travel*0.91,CGFloat(elapsed/0.53)))
  }
  if gap>finish+0.018 {nearAt=nil}
  if gap<=finish && inward>=max(0.038,span*0.11) && samples>=5 &&
     elapsed>=0.46 && abs((x+y-left-right)*0.5)<0.105 {
   return join(now)
  }
  return false
 }
}

final class Engine {
 var gather=Gather(),waitForRelease=false,releaseTime:Double?
 let camera=Camera()
 var spiral=RisingSpiral(),snap=SnapDetector(),palms=BothPalms(),claps=DoubleClap(),hold=ReelHold()
 var scene="orbit",status="starting",sign="none",born=0.0,lastSeen=0.0,signSince=0.0
 var event="",serial=0,size=0,x=0.5,y=0.5,lastWrist:CGPoint?,active=false
 var lastToggle:Double = -10
 var clock: Double {ProcessInfo.processInfo.systemUptime}
 var state:String {
  let now=clock,recent=now-lastSeen<0.26 && active
  let ready=scene=="cake" && snap.armed && now-snap.contact<0.27
  let primed=claps.primed && now-claps.first<DoubleClap.window
  let progress=scene=="orbit" ? spiral.progress:1
  let fraction=recent ? hold.amount:0
  let gathering=scene=="sky" && (recent || gather.complete)
  let pull=gathering ? gather.amount:0
  return """
  {"state":"\(status)","hands":\(recent ? size:0),"x":\(x),"y":\(y),"seq":\(serial),"event":"\(event)","gather":\(pull),"wide":\(gathering && gather.ready),"rest":\(waitForRelease),"ready":\(ready),"primed":\(primed),"lift":\(progress),"hold":\(fraction),"release":\(hold.locked)}
  """
 }
 init(){
  camera.output = { [weak self] p in self?.read(p) }
  camera.status = { [weak self] msg,ok in
   guard let self=self,self.active else{return}
   self.status = ok ? (msg=="Gestures on" ? "on" : msg.contains("Allow") ? "allow" : "starting") : (msg.contains("Privacy") ? "denied":"unavailable")
  }
  reset("orbit")
 }
 func reset(_ next:String){
  let t=clock
  if next != "orbit" || scene != "orbit" || spiral.progress>=1 {spiral=RisingSpiral()}
  if next != scene {
   waitForRelease=next=="lit" && scene=="sky" && gather.complete
   releaseTime=nil
  }
  gather=Gather()
  snap=SnapDetector();palms=BothPalms();claps.reset(t)
  claps.lockedUntil=max(t+0.10,lastToggle+0.75)
  if next=="sky" || next=="show" {hold.cancel()}else{hold=ReelHold()}
  lastWrist=nil;scene=next;born=t;lastSeen=0;size=0;sign="none";signSince=0;event=""
 }
 func power(_ on:Bool){
  if active==on{return}
  active=on;reset(scene)
  if on {status="starting";camera.turnOn()}else{status="off";camera.turnOff()}
 }
 func fire(_ name:String){
  serial+=1;event=name
 }
 func read(_ hands:[Pose]){
  guard active else{return}
  let t=clock
  if !hands.isEmpty {lastSeen=t;size=hands.count}
  else if t-lastSeen>0.20 {sign="none";lastWrist=nil;size=0}
  if scene=="lit" && waitForRelease {
   if hands.count<2 || !hands.allSatisfy({$0.isOpen}) {
    if releaseTime==nil {releaseTime=t}
    if t-(releaseTime ?? t)>0.22 {waitForRelease=false;palms=BothPalms()}
   }else{releaseTime=nil}
   return
  }
  if scene=="sky",t-born>1.24 {
   if gather.complete {return}
   if gather.push(hands,t) {
    claps.reset(t);hold=ReelHold();fire("gather");return
   }
   if gather.amount>0 {
    claps.clearStroke();hold=ReelHold();sign="none";return
   }
  }
  if scene=="sky" || scene=="show" || scene=="one" {
   if claps.push(hands,t) {
    gather=Gather();lastToggle=t;hold.cancel();fire("clap");return
   }
   if scene != "one" {
    if hold.push(hands,t) {
     if t-lastToggle>0.70 {
      lastToggle=t;claps.reset(t);fire("fist")
     }
     return
    }
    if scene=="show" || hold.locked || hold.amount>0 {return}
   }
   if claps.primed || (t-claps.lastPair<0.18 && hands.count<2) {return}
  }
  if scene=="lit",t-born>0.62,palms.push(hands,t){fire("open");palms=BothPalms();return}
  guard var hand=hands.first else{return}
  if let p=lastWrist,let h=hands.last,distance(h.wrist,p)<distance(hand.wrist,p){hand=h}
  lastWrist=hand.wrist
  if scene=="orbit" {
   guard let tip=hand.tip,hand.sign != .fist else{size=0;return}
   x=min(0.985,max(0.015,0.5+tip.x*1.02));y=min(0.985,max(0.015,0.5-tip.y*1.46))
   if hands.count==1 && event != "spiral" && spiral.push(tip,t) {fire("spiral")}
   return
  }
  x=hand.point.x;y=1-hand.point.y
  if scene=="cake" {
   if hands.count != 1 {snap=SnapDetector();return}
   if t-born>0.65 && snap.push(hand,t) {fire("snap")}
   return
  }
  guard (scene=="sky" || scene=="one") && hands.count==1 else{return}
  let newSign=hand.sign == .pinch ? "pinch":hand.isOpen ? "palm":"move"
  if newSign != sign {sign=newSign;signSince=t;return}
  guard t-born>0.40,t-signSince>0.095 else{return}
  if scene=="sky" && sign=="pinch" {fire("pinch");signSince=t+0.45}
  if scene=="one" && sign=="palm"{fire("back");signSince=t+0.45}
 }
}
