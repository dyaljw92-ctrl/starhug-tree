import AVFoundation
import Cocoa
import Network
import Foundation

let clockNow={ProcessInfo.processInfo.systemUptime}
let engine=Engine()
let root=Bundle.main.bundleURL.appendingPathComponent("Contents/Resources/public",isDirectory:true)
let webFiles: Set<String> = ["index.html", "style.css", "app.js", "hands.js", "render.js", "night.jpg", "tree.webp", "spiral.webp", "galaxy.webp", "wish.png", "christmas.png", "stars.bin"]
let key=UUID().uuidString
let flag="/"+key+"/"
var origin="",home:URL?
var lastSeen=clockNow(), firstSeen=false
let worker=DispatchQueue(label:"starhug.loopback",qos:.userInitiated)
let albumAudio=Sound()
final class Sound {
 let music=try? AVAudioPlayer(contentsOf:root.appendingPathComponent("box.m4a"))
 let bell=try? AVAudioPlayer(contentsOf:root.appendingPathComponent("chime.wav"))
 private var muted=false, musicStarted=false, inMovie=false
 private var level:Float=0.83
 // These cues are independent of both the album music and the slide chime.
 private let dust=try? AVAudioPlayer(contentsOf:root.appendingPathComponent("spiral.wav"))
 private let bloom=try? AVAudioPlayer(contentsOf:root.appendingPathComponent("reveal.wav"))
 private let glint=try? AVAudioPlayer(contentsOf:root.appendingPathComponent("ignite.wav"))
 private let stardust=try? AVAudioPlayer(contentsOf:root.appendingPathComponent("spread.wav"))
 private let inward=try? AVAudioPlayer(contentsOf:root.appendingPathComponent("gather.wav"))
 private let landing=try? AVAudioPlayer(contentsOf:root.appendingPathComponent("settle.wav"))
 private var lastLift:CGFloat=0
 private var lastMotion:Double = -10
 private var fadingSince:Double?
 private var trailActive=false
 private var trailAllowed=true
 init(){
  music?.numberOfLoops = -1;music?.volume=level;music?.prepareToPlay();bell?.prepareToPlay()
  dust?.numberOfLoops = -1
  // Bound playback even if the page closes mid-gesture.
  inward?.numberOfLoops=4
  for player in [dust,bloom,glint,stardust,inward,landing] {player?.prepareToPlay()}
 }
 private func silenceTrail(){
  dust?.pause();dust?.currentTime=0
  lastMotion = -10;fadingSince=nil;trailActive=false
 }
 private func silenceEffects(){
  silenceTrail()
  for player in [bloom,glint,stardust,inward,landing] {player?.pause();player?.currentTime=0}
 }
 private func strike(_ player:AVAudioPlayer?,_ gain:Float){
  guard !muted,let sound=player else{return}
  sound.currentTime=0;sound.volume=gain;sound.play()
 }
 private func fadeTrail(_ now:Double){
  guard trailActive else{return}
  if let start=fadingSince {
   if now-start>=0.16 {silenceTrail()}
  }else{
   fadingSince=now;dust?.setVolume(0,fadeDuration:0.14)
  }
 }
 // Sample the same rising progress the browser uses to gather particles.
 // A fixed hand, a repeated poll or a hand away from the camera cannot start a cue.
 func followLift(_ progress:CGFloat,tracking:Bool){
  let now=clockNow()
  let moving=progress>lastLift+0.002
  if moving || progress<lastLift {lastLift=progress}
  guard tracking,trailAllowed,!muted,!inMovie else{fadeTrail(now);return}
  if moving && progress>=0.045 && progress<1 {
   lastMotion=now
   if !trailActive || fadingSince != nil {
    fadingSince=nil
    if !trailActive {
     dust?.volume=0;dust?.currentTime=0
     trailActive=dust?.play() ?? false
    }
    dust?.setVolume(0.78,fadeDuration:0.055)
   }
  }else if now-lastMotion>0.21 {fadeTrail(now)}
 }
 private func background(_ target:Float){
  inMovie=false;level=target
  guard musicStarted,let player=music else{return}
  let gain:Float=muted ? 0:level
  if player.isPlaying {
   player.setVolume(gain,fadeDuration:0.65)
  }else{
   player.volume=gain
   player.play()
  }
 }
 func expireTrail(){
  if trailActive && clockNow()-lastMotion>0.65 {silenceTrail()}
 }
 @discardableResult func handle(_ m:String)->Bool{
  switch m{
  case "reveal":
   trailAllowed=false;fadeTrail(clockNow());strike(bloom,0.83)
  case "ignite":
   trailAllowed=false;fadeTrail(clockNow())
   if bloom?.isPlaying==true {bloom?.setVolume(0,fadeDuration:0.16)}
   strike(glint,0.76)
  case "spread":
   if landing?.isPlaying==true {landing?.setVolume(0,fadeDuration:0.12)}
   strike(stardust,0.80)
  case "gather":
   guard !muted,!inMovie,let player=inward else{return true}
   if stardust?.isPlaying==true {stardust?.setVolume(0,fadeDuration:0.13)}
   if !player.isPlaying {player.currentTime=0;player.volume=0;player.play()}
   player.setVolume(0.78,fadeDuration:0.075)
  case "release","settle":
   if inward?.isPlaying==true {inward?.setVolume(0,fadeDuration:0.15)}
   if m=="settle" && !inMovie {strike(landing,0.80)}
  case "ring":bell?.currentTime=0;bell?.play()
  case "play":
   if stardust?.isPlaying==true {stardust?.setVolume(0,fadeDuration:0.20)}
   musicStarted=true;background(0.83)
  case "sky":bell?.pause();background(0.20)
  case "ambient":background(0.20)
  case "movie":
   silenceEffects()
   inMovie=true;musicStarted=true;music?.pause();bell?.pause()
  case "pause":silenceEffects();music?.pause();bell?.pause()
  case "reset":
   silenceEffects();lastLift=0;trailAllowed=true
   inMovie=false;musicStarted=false;level=0.83
   music?.pause();music?.currentTime=0;bell?.pause()
  case "mute","unmute":
   muted=m=="mute"
   if muted {silenceEffects()}
   music?.setVolume(muted ? 0:level,fadeDuration:0)
   bell?.volume=muted ? 0:1
  default:return false
  }
  return true
 }
}
final class Request {
 let c:NWConnection
 var buf=Data()
 init(_ c:NWConnection){self.c=c}
 func run(){
  c.start(queue:worker)
  receive()
 }
 func receive(){
  c.receive(minimumIncompleteLength:1,maximumLength:8192){[self] data,_,done,error in
   if let d=data{buf.append(d)}
   if buf.count>16000 || error != nil {c.cancel();return}
   if let r=buf.range(of:Data([13,10,13,10])),let line=String(data:buf[..<r.lowerBound],encoding:.utf8){handle(line)}
   else if done {c.cancel()} else {receive()}
  }
 }
 func send(_ code:String,_ type:String,_ payload:Data,_ extra:String="",head:Bool=false,fullSize:Int?=nil){
  let hdr="HTTP/1.1 \(code)\r\nContent-Type: \(type)\r\nContent-Length: \(fullSize ?? payload.count)\r\nConnection: close\r\nCache-Control: no-store\r\nX-Frame-Options: DENY\r\nReferrer-Policy: no-referrer\r\nCross-Origin-Resource-Policy: same-origin\r\nX-Content-Type-Options: nosniff\r\nContent-Security-Policy: default-src 'self'; img-src 'self' blob: data:; media-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; script-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'\r\n\(extra)\r\n"
  var out=Data(hdr.utf8)
  if !head {out.append(payload)}
  c.send(content:out,completion:.contentProcessed{[c] _ in c.cancel()})
 }
 func fail(){send("404 Not Found","text/plain",Data())}
 func handle(_ msg:String){
  let lines=msg.components(separatedBy:"\r\n"),req=lines[0].components(separatedBy:" ")
  guard req.count>=2,["GET","HEAD"].contains(req[0]),req[1].hasPrefix(flag),
      lines.contains(where:{$0.lowercased()=="host: "+origin}),
      !lines.contains(where:{$0.lowercased()=="sec-fetch-site: cross-site"}) else{fail();return}
  var path=String(req[1].dropFirst(flag.count))
  if path.isEmpty{path="index.html"}
  let a=path.components(separatedBy:"/")
  if a[0]=="hand" && a.count==3 && ["orbit","cake","lit","sky","one","show"].contains(a[1]) && ["on","off","hidden","end"].contains(a[2]){
   DispatchQueue.main.async{[self] in
    lastSeen=clockNow();firstSeen=true
    if engine.scene != a[1]{engine.reset(a[1])}
    engine.power(a[2]=="on")
    let tracking = a[1]=="orbit" && engine.active && engine.status=="on" &&
                   engine.size==1 && engine.clock-engine.lastSeen<0.26
    albumAudio.followLift(a[1]=="orbit" ? engine.spiral.progress:0,tracking:tracking)
    if a[2]=="end" || a[2]=="hidden" {albumAudio.handle("pause")}
    let d=Data(engine.state.utf8)
    worker.async{[self] in send("200 OK","application/json",d)}
   };return
  }
  if a[0]=="sound" && a.count==2 {
   DispatchQueue.main.async{[self] in
    let ok=albumAudio.handle(a[1])
    worker.async{[self] in send(ok ? "204 No Content":"409 Conflict","text/plain",Data())}
   };return
  }
  let types=["html":"text/html; charset=utf-8","css":"text/css","js":"text/javascript; charset=utf-8","jpg":"image/jpeg","png":"image/png","webp":"image/webp","bin":"application/octet-stream"]
  guard webFiles.contains(path) else{fail();return}
  let f=root.appendingPathComponent(path)
  guard let type=types[f.pathExtension],let file=try? FileHandle(forReadingFrom:f) else{fail();return}
  defer{try? file.close()}
  let total=Int(file.seekToEndOfFile()),head=req[0]=="HEAD"
  var start=0,end=total-1,partial=false
  if let range=lines.first(where:{$0.lowercased().hasPrefix("range: bytes=")}) {
   let halves=String(range.dropFirst(13)).components(separatedBy:"-")
   if halves.count==2,let low=Int(halves[0]){
    start=low;end=min(end,Int(halves[1]) ?? (total-1));partial=true
   }
  }
  guard start>=0 && end>=start && end<total else{send("416 Range Not Satisfiable",type,Data(),"Content-Range: bytes */\(total)\r\n");return}
  let extra="Accept-Ranges: bytes\r\n"+(partial ? "Content-Range: bytes \(start)-\(end)/\(total)\r\n":"")
  file.seek(toFileOffset:UInt64(start));let d=head ? Data():file.readData(ofLength:end-start+1)
  send(partial ? "206 Partial Content":"200 OK",type,d,extra,head:head,fullSize:end-start+1)
 }
}
func launchPage(){
 guard let home=home else{return}
 lastSeen=clockNow()
 let config=NSWorkspace.OpenConfiguration()
 config.activates=true
 if let chrome=NSWorkspace.shared.urlForApplication(withBundleIdentifier:"com.google.Chrome"){
  NSWorkspace.shared.open([home],withApplicationAt:chrome,configuration:config){_,err in if err != nil{NSWorkspace.shared.open(home)}}
 }else{NSWorkspace.shared.open(home)}
}
final class Host:NSObject,NSApplicationDelegate{
 var listener:NWListener?
 func applicationDidFinishLaunching(_ n:Notification){
  do {
   let parameters=NWParameters.tcp
   parameters.requiredLocalEndpoint = .hostPort(host:"127.0.0.1",port:.any)
   let l=try NWListener(using:parameters)
   listener=l
   l.newConnectionHandler={connection in Request(connection).run()}
   l.stateUpdateHandler={state in
    switch state{
     case .ready:
      guard let port=l.port else{return}
      origin="127.0.0.1:"+String(port.rawValue)
      DispatchQueue.main.async{home=URL(string:"http://"+origin+flag);launchPage()}
     case .failed:DispatchQueue.main.async{NSApp.terminate(nil)}
     default:break
    }
   }
   l.start(queue:worker)
   Timer.scheduledTimer(withTimeInterval:1,repeats:true){ _ in
    albumAudio.expireTrail()
    let elapsed=clockNow()-lastSeen
    if elapsed>4 && engine.active {engine.power(false);albumAudio.handle("pause")}
    if elapsed>(firstSeen ? 180:80){NSApp.terminate(nil)}
   }
  }catch{NSApp.terminate(nil)}
 }
 func applicationShouldHandleReopen(_ sender:NSApplication,hasVisibleWindows:Bool)->Bool{launchPage();return true}
 func applicationWillTerminate(_ n:Notification){engine.power(false);listener?.cancel()}
}
let app=NSApplication.shared
let delegate=Host()
app.delegate=delegate
app.setActivationPolicy(.accessory)
app.run()
