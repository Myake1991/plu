function effects(){
 let ac,bus,gain,buffer,loading=false,volume=1
 const launches=[],booms=[]
 // Ten premixed clips occupy four seconds each. Decode once on the TV.
 async function load(){
  if(buffer||loading)return
  loading=true
  try{
   const response=await fetch('bursts.mp3?v=2570e')
   if(!response.ok)throw Error('Audio unavailable')
   buffer=await ac.decodeAudioData(await response.arrayBuffer())
  }catch(e){
   setTimeout(load,5000)
  }finally{loading=false}
 }
 function enable(){
  if(!ac){
   const Audio=window.AudioContext||window.webkitAudioContext
   if(!Audio)return
   ac=new Audio()
   const limiter=ac.createDynamicsCompressor()
   limiter.threshold.value=-8;limiter.ratio.value=12;limiter.knee.value=6
   limiter.attack.value=.002;limiter.release.value=.2
   bus=ac.createGain();gain=ac.createGain();gain.gain.value=volume
   const bass=ac.createBiquadFilter(),ceiling=ac.createWaveShaper()
   bass.type='lowshelf';bass.frequency.value=135;bass.gain.value=4
   ceiling.curve=Float32Array.from({length:2049},(_,i)=>.93*Math.tanh(1.8*(i/1024-1)))
   bus.connect(bass);bass.connect(limiter);limiter.connect(ceiling);ceiling.connect(gain);gain.connect(ac.destination)
   ac.onstatechange=()=>{
    if(!document.hidden&&(ac.state==='interrupted'||ac.state==='suspended'))ac.resume().catch(()=>{})
   }
   load()
   document.addEventListener('visibilitychange',()=>{if(!document.hidden)enable()})
  }
  if(ac.state!=='running')ac.resume().catch(()=>{})
 }
 function play(pool,clip,x,level){
  if(!buffer||!volume||ac.state!=='running')return
  const now=ac.currentTime,launch=pool===launches
  // Leave room for explosions even during rapid taps. Fade old tails before retiring them.
  const last=pool[pool.length-1]
  if(last&&now-last.time<(launch?.077:.042)&&clip<=last.clip)return
  if(pool.length>=(launch?4:9)){
   let i=pool.findIndex(v=>v.clip!==9&&v.clip!==2)
   const oldest=pool.splice(Math.max(0,i),1)[0]
   oldest.amp.gain.setTargetAtTime(0,now,.012)
   oldest.source.stop(now+.06)
  }
  const source=ac.createBufferSource(),amp=ac.createGain()
  source.buffer=buffer
  source.playbackRate.value=.94+.12*Math.random()
  amp.gain.value=level*5/Math.sqrt(1+.16*pool.length)
  source.connect(amp)
  const pan=ac.createStereoPanner?ac.createStereoPanner():null
  if(pan){
   pan.pan.value=(x-.5)*1.25
   amp.connect(pan);pan.connect(bus)
  }else amp.connect(bus)
  const voice={source,amp,clip,time:now}
  pool.push(voice)
  source.onended=()=>{
   const index=pool.indexOf(voice)
   if(index>=0)pool.splice(index,1)
   source.disconnect();amp.disconnect();if(pan)pan.disconnect()
  }
  const length=clip<2?1.5:clip===2?3.94:clip<5?1.5:3.36
  source.start(now+(launch?0:Math.abs(x-.5)*.22),clip*4,length)
 }
 return {
  enable,get sound(){return !!buffer&&ac.state==='running'},get volume(){return volume},
  set(level){volume=level;if(gain)gain.gain.setTargetAtTime(level,ac.currentTime,.04)},
  launch(x,large){play(launches,large?2:Math.floor(Math.random()*2),x,1)},
  boom(x,r,k){
   const variant=Math.floor(Math.random()*2)
   if(k===6)play(booms,9,x,1)
   else if(r<.15)play(booms,3+variant,x,.9+r)
   else if(r<.205)play(booms,5+variant,x,r/.18)
   else play(booms,7+variant,x,r/.25)
  }
 }
}
