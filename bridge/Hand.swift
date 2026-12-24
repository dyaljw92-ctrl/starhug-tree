import Cocoa
import AVFoundation
import Vision

enum Sign { case none, palm, pinch, fist, move }
typealias Joint = VNHumanHandPoseObservation.JointName
struct Pose {
 var sign:Sign
 var point:CGPoint
 var wrist:CGPoint
 var tip:CGPoint?
 var palmSize:CGFloat
 var snapGap:CGFloat?
 var middleLength:CGFloat?
 var isOpen:Bool
 var center:CGPoint? = nil
 static let missing = Pose(sign:.none,point:.zero,wrist:.zero,tip:nil,palmSize:0,isOpen:false)
}
func distance(_ a:CGPoint,_ b:CGPoint) -> CGFloat {hypot(a.x-b.x,a.y-b.y)}
func classify(_ pts:[Joint:CGPoint],_ aspect:CGFloat,_ held:Bool) -> Pose {
 guard let w = pts[.wrist], let m = pts[.middleMCP], let index = pts[.indexMCP], let pinky = pts[.littleMCP] else { return .missing }
 func length(_ a:CGPoint,_ b:CGPoint)->CGFloat { hypot(aspect*(a.x-b.x), a.y-b.y) }
 let palm = max(length(index,pinky),length(w,m)*0.96)
 if palm < 0.037 {return .missing}
 let xy = CGPoint(x:max(0.02,min(0.98,0.50+(0.50-m.x)*1.82)),y:max(0.03,min(0.97,0.5+(m.y-0.51)*1.72)))
 var curled = 0, straight = 0
 let fingers:[(Joint,Joint)] = [(.indexTip,.indexPIP),(.middleTip,.middlePIP),(.ringTip,.ringPIP),(.littleTip,.littlePIP)]
 for (tip,pip) in fingers {
  guard let a = pts[tip],let b = pts[pip] else { continue }
  let ratio = length(a,w)/max(0.01,length(b,w))
  if ratio < 1.055 { curled += 1 }
  if ratio > 1.12 { straight += 1 }
 }
 var gap:CGFloat = 9
 if let a = pts[.thumbTip],let b = pts[.indexTip] { gap = length(a,b)/palm }
 var pose = Pose(sign:.move,point:xy,wrist:w,tip:pts[.indexTip].map{CGPoint(x:(0.5-$0.x)*aspect,y:$0.y-0.52)},palmSize:palm,isOpen:straight>=3 && gap>0.46)
 pose.center=CGPoint(x:m.x*0.78+w.x*0.22,y:m.y*0.78+w.y*0.22)
 if let mid = pts[.middleTip]{
  pose.middleLength = length(mid,w)/palm
  if let thumb = pts[.thumbTip]{pose.snapGap = length(thumb,mid)/palm}
 }
 // Keep pointing and thumb/index selection distinct from a deliberate closed fist.
 let indexFolded:Bool
 if let tip=pts[.indexTip],let pip=pts[.indexPIP] {
  indexFolded=length(tip,w)<1.065*max(0.01,length(pip,w))
 }else{indexFolded=false}
 if curled>=3 && indexFolded && straight==0 {pose.sign = .fist}
 else if gap < (held ? 0.46 : 0.32){pose.sign = .pinch}
 else if straight>=3 {pose.sign = .palm}
 return pose
}

// Camera space has upward-positive Y. Compare the finger at the same X on
// successive passes in the same direction. A large stationary loop has no lift.
struct RisingSpiral {
 private(set) var progress:CGFloat=0
 private var previous:CGPoint?, previousTime:CGFloat = -10
 private var direction=0, reversals=0
 private var stroke=[CGPoint](), leftward=[CGPoint](), rightward=[CGPoint]()
 private var floorY:CGFloat=0, climb:CGFloat=0, saved:CGFloat=0, width:CGFloat=0
 private var began:CGFloat=0, sweep:CGFloat=0, peak:CGFloat=0
 private mutating func begin(_ p:CGPoint,_ now:CGFloat){
  let value=progress
  self=RisingSpiral();saved=value;progress=value
  previous=p;stroke=[p];floorY=p.y;previousTime=now;began=now
 }
 private func height(_ path:[CGPoint],_ x:CGFloat)->CGFloat? {
  guard path.count>1 else{return nil}
  for i in 1..<path.count {
   let a=path[i-1],b=path[i]
   if min(a.x,b.x)<=x && x<=max(a.x,b.x) && abs(b.x-a.x)>0.0001 {
    return a.y+(b.y-a.y)*(x-a.x)/(b.x-a.x)
   }
  }
  return nil
 }
 mutating func push(_ raw:CGPoint,_ now:CGFloat)->Bool{
  guard let prev=previous,now-previousTime<0.58,distance(prev,raw)<0.33 else{begin(raw,now);return false}
  previousTime=now
  let p=CGPoint(x:0.73*raw.x+0.27*prev.x,y:0.73*raw.y+0.27*prev.y)
  guard distance(p,prev)>0.003 else{return false}
  previous=p
  if reversals<2 {floorY=min(floorY,p.y)}
  if direction==0 {
   let dx=p.x-stroke[0].x
   guard abs(dx)>0.024 else{return false}
   direction=dx>0 ? 1:-1
  }
  let end=stroke.last!,diff=(p.x-end.x)*CGFloat(direction)
  let span=abs(end.x-stroke[0].x)
  if diff>0.001 {
   stroke.append(p)
  }else if diff < -max(0.022,min(0.049,span*0.19)) {
   if span>=0.046 {
    if direction>0 {rightward=stroke}else{leftward=stroke}
    width=max(width,span);reversals+=1;sweep+=min(0.19,span)
   }
   direction = -direction;stroke=[end,p]
  }
  let length=abs(p.x-stroke[0].x)
  let path=direction>0 ? rightward:leftward
  if reversals>=2,let a=path.first,let b=path.last {
   let lo=max(min(a.x,b.x),min(p.x,stroke[0].x))
   let hi=min(max(a.x,b.x),max(p.x,stroke[0].x))
   if hi-lo>=max(0.038,abs(b.x-a.x)*0.39) {
    let x=(hi+lo)*0.5
    if let y=height(stroke,x),let oldY=height(path,x) {climb=max(climb,y-oldY)}
   }
  }
  let rise=max(0,p.y-floorY),travel=sweep+min(0.19,length)
  guard travel>0.032 else{return false}
  peak=max(peak,rise)
  // The first arc gathers dust near the base. Only a rising orbit can
  // build the upper tiers. Stopping never advances or rewinds the cake.
  let turns=min(1,travel/0.66),vertical=min(1,peak/0.33)
  let confirmed=climb>0.055
  let cap:CGFloat=confirmed ? 0.82:min(0.36,travel*0.74)
  let value=min(cap,0.48*vertical+0.36*turns+min(0.08,climb*0.6))
  progress=max(progress,min(progress+0.055,0.82,saved+value))
  guard now-began>=0.46,confirmed,reversals>=2,width>0.067,travel>0.235,
        (reversals>=3 || rise>0.26 || saved>0.30),
        rise>=0.22 || (reversals>=3 && rise>=0.14 && peak>0.16) || (saved>0.30 && rise>=0.095) else{return false}
  progress=1;return true
 }
}
// Arm only after deliberate thumb/middle contact. A loose palm opening or a
// single bad measurement must not light the candle when the spiral finishes.
struct SnapDetector {
 var contact:CGFloat = -5, began:CGFloat = -5, wrist:CGPoint = .zero
 var closest:CGFloat = 2,extensionAtContact:CGFloat = 0, samples=0
 var armed=false
 mutating func push(_ hand:Pose,_ now:CGFloat)->Bool{
  if now-contact>0.31 || distance(wrist,hand.wrist)>max(0.11,hand.palmSize*1.12){self=SnapDetector()}
  guard let gap=hand.snapGap,let length=hand.middleLength else{return false}
  if hand.isOpen {self=SnapDetector();return false}
  if armed && now-contact<=0.245 && ((gap>=0.63 && gap-closest>0.36) ||
       (extensionAtContact-length>0.32 && gap>closest+0.14)){
   self=SnapDetector();return true
  }
  if gap<0.32 && length>0.79 && hand.sign != .fist {
   if samples==0 {began=now}
   contact=now;wrist=hand.wrist;samples+=1
   closest=min(closest,gap);extensionAtContact=max(length,extensionAtContact)
   armed=samples>=2 && now-began>=0.055
  }else if !armed {self=SnapDetector()}
  return false
 }
}

// A held fist toggles the reel just once, including across sky/show changes.
struct ReelHold {
 var locked=false
 private var start:CGFloat?,last:CGFloat = -10,released:CGFloat?
 private var frames=0
 private(set) var amount:CGFloat=0
 mutating func cancel(){start=nil;frames=0;amount=0;released=nil}
 mutating func push(_ hands:[Pose],_ now:CGFloat)->Bool {
  let closed=hands.count==1 && hands[0].sign == .fist
  if locked {
   if closed {released=nil}
   else if hands.count==1 && hands[0].isOpen {
    if released==nil{released=now}
    if now-released!>=0.13 {locked=false;cancel()}
   } else if hands.isEmpty && now-last>0.62 {locked=false;cancel()}
   else{released=nil}
   if closed{last=now}
   return false
  }
  if !closed {
   if now-last>0.115 || hands.count>=2 || hands.first?.isOpen==true {cancel()}
   return false
  }
  if now-last>0.225 {cancel()}
  if start==nil {start=now}
  last=now;frames+=1;amount=min(1,(now-start!)/0.70)
  if amount>=1 && frames>=6 {cancel();locked=true;return true}
  return false
 }
}
struct BothPalms {
 var first:CGFloat?,last:CGFloat = -1, widest:CGFloat=0
 mutating func push(_ hands:[Pose],_ now:CGFloat)->Bool{
  guard hands.count>=2,hands[0].isOpen,hands[1].isOpen else {
   if now-last>0.11 {first=nil}
   return false
  }
  let d=distance(hands[0].wrist,hands[1].wrist)
  if d<0.145 {first=nil;return false}
  if now-last>0.21 || first==nil || d<widest-0.055 {first=now;widest=d}
  widest=max(widest,d)
  last=now
  return now-(first ?? now)>0.165
 }
}
final class Camera: NSObject,AVCaptureVideoDataOutputSampleBufferDelegate {
 private let queue = DispatchQueue(label:"starhug.capture",qos:.userInitiated)
 private let session = AVCaptureSession()
 private let request = VNDetectHumanHandPoseRequest()
 private var ready = false, held = false
 private var stamp = 0.0
 private var token = 0
 private var feedID = 0
 var output:(([Pose])->Void)?
 var status:((String,Bool)->Void)?
 override init(){ super.init();request.maximumHandCount = 2 }
 func turnOn(){
  token += 1
  let id = token
  switch AVCaptureDevice.authorizationStatus(for:.video){
  case .authorized: prepare(id)
  case .notDetermined:
   status?("Allow camera access when prompted.",true)
   AVCaptureDevice.requestAccess(for:.video){ [weak self] ok in
    DispatchQueue.main.async {
     guard let self = self, self.token == id else {return}
     if ok { self.prepare(id) } else { self.denied() }
    }
   }
  default: denied()
  }
 }
 func denied(){ status?("Allow camera access in System Settings > Privacy & Security > Camera.",false) }
 func turnOff(){
  token += 1
  queue.async { [weak self] in
   guard let self = self else{return}
   if self.session.isRunning {self.session.stopRunning()}
   self.held = false
  }
 }
 private func prepare(_ id:Int){
  status?("Starting camera…",true)
  queue.async { [weak self] in
   guard let self = self else{return}
   let s = self.session
   self.feedID = id
   func report(_ msg:String,_ ok:Bool){
    DispatchQueue.main.async {if self.token == id {self.status?(msg,ok)}}
   }
   if !self.ready {
    guard let device = AVCaptureDevice.default(for:.video),let input = try? AVCaptureDeviceInput(device:device) else {report("No camera found. Check the connection.",false);return}
    let video = AVCaptureVideoDataOutput()
    video.alwaysDiscardsLateVideoFrames = true
    video.videoSettings = [kCVPixelBufferPixelFormatTypeKey as String:kCVPixelFormatType_32BGRA]
    video.setSampleBufferDelegate(self,queue:self.queue)
    s.beginConfiguration()
    if s.canSetSessionPreset(.vga640x480) {s.sessionPreset = .vga640x480}
    guard s.canAddInput(input) else {s.commitConfiguration();report("Camera unavailable. Try again later.",false);return}
    s.addInput(input)
    guard s.canAddOutput(video) else {s.removeInput(input);s.commitConfiguration();report("Camera feed unavailable.",false);return}
    s.addOutput(video)
    if let link = video.connection(with:.video), link.isVideoMirroringSupported {
     link.automaticallyAdjustsVideoMirroring = false
     link.isVideoMirrored = false
    }
    s.commitConfiguration()
    self.ready = true
   }
   if !s.isRunning { s.startRunning() }
   if s.isRunning {report("Gestures on",true)}
   else {report("Close other apps using the camera and try again.",false)}
  }
 }
 func captureOutput(_ output:AVCaptureOutput,didOutput sample:CMSampleBuffer,from connection:AVCaptureConnection){
  let now = ProcessInfo.processInfo.systemUptime
  if now-stamp < 0.029 {return}
  stamp = now
  guard let pixel = CMSampleBufferGetImageBuffer(sample) else {return}
  let id = feedID
  let handler = VNImageRequestHandler(cvPixelBuffer:pixel,orientation:.up,options:[:])
  var poses=[Pose]()
  do {
   try handler.perform([request])
   let aspect=CGFloat(CVPixelBufferGetWidth(pixel))/CGFloat(CVPixelBufferGetHeight(pixel))
   for hand in request.results ?? [] {
    let points = try hand.recognizedPoints(.all).filter{$0.value.confidence >= 0.17}.mapValues{$0.location}
    let pose=classify(points,aspect,held)
    if pose.sign != .none {poses.append(pose)}
   }
  } catch {poses=[]}
  held = poses.contains{$0.sign == .pinch}
  let result = poses
  DispatchQueue.main.async { [weak self] in
   guard let self = self, self.token == id else{return}
   self.output?(result)
  }
 }
}

// Track an inward stroke including the instant in which Vision merges both hands.
// A second stroke must start from separated hands again.
struct DoubleClap {
 static let window:CGFloat=1.62
 var first:CGFloat = -10, lockedUntil:CGFloat = -10
 var lastPair:CGFloat = -10,wideAt:CGFloat = -10,lastContact:CGFloat = -10
 var largest:CGFloat=0,lastGap:CGFloat=0,scale:CGFloat=0.15
 var mid=CGPoint.zero,closing=false
 var primed:Bool {first>=0}
 mutating func reset(_ now:CGFloat){self=DoubleClap();lockedUntil=now+0.32}
 mutating func clearStroke(){largest=0;closing=false;wideAt = -10;lastPair = -10}
 mutating func push(_ poses:[Pose],_ now:CGFloat)->Bool {
  if now<lockedUntil {return false}
  if now-first>Self.window {first = -10}
  if now-lastPair>0.34 || now-wideAt>0.87 {clearStroke()}
  var contact=false
  if poses.count>=2{
   let a=poses[0],b=poses[1],pa=a.center ?? a.wrist,pb=b.center ?? b.wrist
   let measure=max(0.075,min(0.245,0.5*(a.palmSize+b.palmSize)))
   scale=largest==0 ? measure:scale*0.78+measure*0.22
   let gap=hypot((pa.x-pb.x)*1.33,pa.y-pb.y)/scale
   let nextMid=CGPoint(x:(pa.x+pb.x)*0.5,y:(pa.y+pb.y)*0.5)
   let vertical=abs(pa.y-pb.y)/scale
   if vertical>1.72 || (now-lastPair<0.15 && distance(mid,nextMid)>0.25){clearStroke();return false}
   if gap>=1.40 && gap>=largest-0.12 {largest=max(largest,gap);wideAt=now}
   let drop=largest-gap
   closing=largest>=1.40 && drop>0.28 && (lastGap-gap>0.065 || (closing && gap-lastGap<0.18))
   let near=gap<1.32 || (gap<1.55 && gap<largest*0.58)
   contact=closing && near && drop>0.47 && vertical<1.16
   mid=nextMid;lastGap=gap;lastPair=now
  }else if largest>=1.40 && now-lastPair<0.235 && now-wideAt<0.77{
   if let h=poses.first{
    let center=h.center ?? h.wrist
    let d=hypot((center.x-mid.x)*1.33,center.y-mid.y)/scale
    contact=(closing && lastGap<3.4 && d<1.06) || (d<0.62 && largest>1.53)
   }else{
    contact=closing && lastGap<2.24 && largest-lastGap>0.55 && lastGap<largest*0.79
   }
  }
  guard contact else{return false}
  clearStroke()
  guard now-lastContact>0.105 else{return false}
  lastContact=now
  if primed && now-first<=Self.window {reset(now);lockedUntil=now+0.86;return true}
  first=now;return false
 }
}
