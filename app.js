const $=id=>document.getElementById(id)
function label(node,s){
 if(node.textContent===s)return
 node.textContent=s;node.classList.remove('change');void node.offsetWidth;node.classList.add('change')
}
function showQR(node,secret){
 const qr=qrcode(0,'M')
 qr.addData(location.origin+location.pathname+'#'+secret);qr.make()
 node.innerHTML=qr.createImgTag(8,32,'สแกนเพื่อจับคู่')
}
function cleanWords(value){
 return typeof value==='string'?value.normalize('NFC').replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g,'').trim().slice(0,32):''
}
function television(){
 const tv=$('tv');tv.hidden=false
 const audio=effects(),stage=theater($('view'),audio),shot=stage.schedule
 const music=new Audio()
 music.preload='auto'
 music.src='show.mp3?v=2570c'
 const defaultHint=$('hint').textContent
 music.volume=.27
 function playMusic(){
  if(!music.paused)return
  const start=music.play()
  if(start)start.catch(err=>{
   if(err.name!=='NotAllowedError'||!music.paused)return
   if(mode==='idle')label($('hint'),'กด OK บนรีโมตทีวีเพื่อเปิดเพลงและเสียงพลุ')
   else note('กด OK ที่ทีวีเพื่อเปิดเพลงและเสียงพลุ',8000)
  })
 }
 music.onplaying=()=>{
  label($('hint'),defaultHint)
  if(!enabled)audio.enable()
 }
 music.onerror=()=>note('เปิดเพลงไม่ได้ โปรดตรวจสอบอินเทอร์เน็ต')
 const now=()=>performance.now()/1000
 let mode='idle',since=now(),paired=false,waiting=true,enabled=false,pattern=0,next=0,toastTimer
 let burstAt=Infinity,wordStart=-Infinity,wordCloud=null
 const messages=[]
 const rand=n=>Math.floor(Math.random()*n)
 function note(msg,ms=3600){
  clearTimeout(toastTimer);$('notice').textContent=msg;$('notice').classList.add('show')
  toastTimer=setTimeout(()=>$('notice').classList.remove('show'),ms)
 }
 function wake(){
  audio.enable();enabled=true;playMusic()
  if(!document.fullscreenElement){
   const f=document.documentElement.requestFullscreen||document.documentElement.webkitRequestFullscreen
   if(f){try{const p=f.call(document.documentElement);if(p&&p.catch)p.catch(()=>{})}catch(e){}}
  }
 }
 function group(delay,y,r,kind,c,spacing=.27){
  for(const sign of [-1,1])shot(delay,.5+spacing*sign,y,r,kind,c)
 }
 function finale(){
  const start=0
  shot(start,.5,.365,.315,1,1)
  group(start+1.25,.44,.179,3,3,.31)
  group(start+2.37,.29,.21,0,4,.22)
  shot(start+3.08,.5,.39,.246,4,0)
  for(let i=0;i<5;i++)group(start+4.32+i*.26,.52-i*.062,.118+i*.009,i%2?1:0,[2,5,0,3,1][i],.412-i*.082)
  shot(start+6.09,.5,.335,.289,5,3)
  group(start+7.3,.37,.237,1,1)
  group(start+8.16,.52,.141,4,5,.385)
  shot(start+8.63,.5,.31,.25,0,2)
  group(start+9.55,.32,.22,3,4,.18)
  group(start+10.32,.39,.23,0,3,.34)
  for(let i=0;i<7;i++)shot(start+11.3+i*.19,.12+i*.126,.49-.19*Math.sin(i*Math.PI/6),.17,4,i%2?1:5)
  group(start+13.16,.48,.183,0,2,.27)
  shot(start+13.68,.5,.295,.27,2,0)
  group(start+14.16,.33,.246,2,0,.26)
  group(start+14.58,.465,.154,2,0,.397)
 }
 function celebration(delay){
  burstAt=since+delay
  shot(delay-3.9,.5,.375,.432,6,0,3.9)
  const pair=(at,spread,height,r,k,c)=>{
   for(const side of [-1,1])shot(delay+at-1.1,.5+side*spread,height,r,k,c,1.1)
  }
  // Alternate the upper crowns with low fans, leaving the formation clear.
  const crowns=[
   [.32,.34,.22,4,0],[.40,.48,.15,0,2],[.345,.24,.19,1,1],
   [.365,.39,.19,3,3],[.32,.27,.218,2,0],[.399,.46,.134,0,4],
   [.352,.24,.193,5,3],[.394,.4,.172,4,2],[.31,.23,.2,1,4],
   [.364,.35,.205,3,1],[.388,.485,.15,0,5],[.31,.255,.221,2,0]
  ]
  for(let i=0;i<24;i++)pair(.62+i*1.18,...crowns[i%12])
  for(let j=0;j<8;j++){
   for(let i=0;i<4;i++){
    const u=j%2?3-i:i
    pair(1.18+j*3.7+i*.33,.09+u*.106,.65-u*.031,.07+u*.012,i%2?4:0,[0,5,1,3,4,2,1,0][j])
   }
  }
  for(let wave=0;wave<4;wave++){
   for(let j=-3;j<=3;j++){
    const at=4.45+wave*7.1+(wave%2?3-j:j+3)*.23
    shot(delay+at-1.32,.5+j*.079,.104+.007*j*j,.073,0,[0,1,3,0][wave],1.32)
   }
  }
  pair(28.25,.395,.385,.16,4,2)
  pair(28.84,.325,.29,.224,2,0)
  pair(29.42,.22,.58,.127,2,0)
  pair(30.02,.40,.47,.154,4,0)
 }
 function change(m){
  mode=m;since=now();next=0;pattern=0
  tv.classList.toggle('playing',m!=='idle')
  stage.clear()
  if(m!=='manual'&&m!=='idle')playMusic()
  burstAt=Infinity
  if(m==='count'||m==='newyear')celebration(m==='count'?20:4.65)
  if(m==='finale')finale()
  if(m==='manual'){messages.length=0;wordCloud=null;note('พร้อมรับคำสั่งจากมือถือ')}
 }
 function start(){
  wake()
  if(mode==='idle')change('auto')
  if(!paired&&waiting)note('กด OK อีกครั้งเพื่อแสดง QR',5000)
  else note('เปิดเสียงแล้ว',1600)
 }
 const roomKey='myplu.tv.invite'
 let resets=0,resetAt=0
 function resetRoom(){
  if(now()-resetAt>5)resets=0
  resetAt=now()
  if(++resets<3){
   note('กด ↑ อีก '+(3-resets)+' ครั้งเพื่อเปลี่ยน QR และยกเลิกรีโมตทั้งหมด',5000)
   return
  }
  try{localStorage.removeItem(roomKey)}catch(e){}
  location.reload()
 }
 $('resetRoom').onclick=resetRoom
 window.addEventListener('storage',e=>{
  if(e.key===roomKey&&e.newValue===null)location.reload()
 })
 $('start').onclick=start
 $('view').onclick=e=>{
  if(mode==='idle')return
  if(!enabled){wake();note('เปิดเสียงแล้ว');return}
  if(!paired){change('idle');return}
  if(mode==='manual')shot(0,e.clientX/innerWidth,.18+.4*e.clientY/innerHeight,.2,rand(6),rand(6))
 }
 document.addEventListener('keydown',e=>{
  if(e.key==='ArrowUp'||e.keyCode===38){
   e.preventDefault()
   if(!e.repeat)resetRoom()
   return
  }
  if(e.key!=='Enter'&&e.keyCode!==13&&e.key!==' ')return
  e.preventDefault()
  if(e.repeat)return
  if(e.target===$('resetRoom')){resetRoom();return}
  if(mode==='idle'&&music.paused)wake()
  else if(mode==='idle'||!enabled)start()
  else if(!paired)change('idle')
  else {audio.enable();playMusic();note('ควบคุมการแสดงจากมือถือได้เลย')}
 })
 function process(event){
  if(event.action==='volume')audio.set(event.level)
  else if(event.action==='musicVolume')music.volume=event.level
  else if(event.action==='fire'){
   const x=.08+.84*event.x
   const inShow=mode==='newyear'||mode==='count'||mode==='finale'
   if(mode==='manual'&&music.ended)playMusic()
   shot(0,x,.18+.4*event.y,(inShow?.125:.166)+Math.random()*.085,event.kind,event.kind===2?0:rand(6),.86,true)
  }else change(event.action)
 }
 async function connect(){
  let invite=randomID(),fixed=false
  try{
   const saved=localStorage.getItem(roomKey)
   if(/^[a-f0-9]{32}$/.test(saved))invite=saved
   else localStorage.setItem(roomKey,invite)
   fixed=true
  }catch(e){label($('joinNote'),'ทีวีบันทึกลิงก์ไม่ได้ ต้องสแกนใหม่เมื่อเปิดอีกครั้ง')}
  showQR($('qr'),invite)
  let send,challenge=randomID(),previous=''
  function update(){
   if(!send||!paired)return
   send({mode,sound:audio.sound&&(music.ended||!music.paused),volume:audio.volume,musicVolume:music.volume,fixed,challenge,
    left:mode==='count'?Math.max(0,Math.ceil(20-now()+since)):0})
  }
  function handle(msg){
   if(msg.type==='join'&&/^[a-f0-9]{32}$/.test(msg.id)){
    if(!paired){
     paired=true;waiting=false
     $('qr').textContent=''
     if(mode==='idle')change('auto')
     else playMusic()
     note(audio.sound?'เชื่อมต่อมือถือแล้ว':'เชื่อมต่อแล้ว · กด OK ที่ทีวีเพื่อเปิดเสียง',6500)
    }
    update();return
   }
   if(!paired||!msg.challenge||![challenge,previous].includes(msg.challenge))return
   if(msg.type==='cmd'&&msg.action==='words'){
    const words=cleanWords(msg.words)
    if(!words||!(/^[a-f0-9]{32}$/.test(msg.token)))return
    const position=messages.length+(wordCloud?1:0)
    if(position<10)messages.push(words)
    send({receipt:msg.token,position})
    return
   }
   if(msg.type!=='cmd'||!['volume','musicVolume','fire','auto','manual','count','finale','newyear'].includes(msg.action))return
   const unit=n=>Number.isFinite(n)&&n>=0&&n<=1
   if((msg.action==='volume'||msg.action==='musicVolume')&&!unit(msg.level))return
   if(msg.action==='fire'&&(!unit(msg.x)||!unit(msg.y)||!Number.isInteger(msg.kind)||msg.kind<0||msg.kind>5))return
   process(msg)
   if(msg.action!=='fire')update()
  }
  send=await channel(invite,true,handle,update)
  setInterval(()=>{previous=challenge;challenge=randomID();update()},3000)
  setInterval(()=>{if(mode==='count'&&paired)update()},650)
 }
 playMusic()
 connect().catch(()=>label($('joinTitle'),'ไม่สามารถจับคู่ได้ กรุณาเปิดผ่าน HTTPS'))
 function frame(){
  const t=now(),elapsed=t-since
  if(mode==='idle'&&elapsed>=next){
   const portrait=innerHeight>innerWidth
   if(!pattern){
    shot(-.85,portrait?.56:.698,portrait?.185:.325,portrait?.265:.276,1,1,0)
    shot(-1.36,portrait?.15:.493,portrait?.24:.445,.158,0,3,0)
    shot(-.59,portrait?.84:.87,portrait?.26:.465,.176,0,5,0)
    next=1.02
   }else{
    const a=pattern%5
    shot(0,portrait?.2+Math.random()*.6:[.7,.58,.82,.66,.87][a],portrait?.16+Math.random()*.09:[.32,.38,.43,.29,.48][a],a===0||a===3?.257:.178,[1,4,0,2,3][a],[4,2,3,0,1][a])
    next=elapsed+1.25
   }
   pattern++
  }
  if(mode==='auto'&&elapsed>=next){
   const a=pattern++%8,c=rand(6)
   if(a===0)shot(0,.5,.33,.287,1,1)
   if(a===1)group(0,.42,.21,0,c,.268)
   if(a===2)shot(0,.5,.3,.234,3,3)
   if(a===3){group(0,.34,.224,4,2,.19);group(.7,.46,.15,1,4,.37)}
   if(a===4)shot(0,.5,.33,.285,2,0)
   if(a===5)for(let j=0;j<5;j++)shot(j*.26,.15+j*.175,.33+.09*Math.cos(j*1.6),.161,0,(c+j)%6)
   if(a===6){group(0,.4,.21,3,1);shot(.58,.5,.293,.25,5,c)}
   if(a===7)group(0,.34,.224,2,0,.18)
   next=elapsed+[1.6,1.48,1.65,2.3,2.3,2.45,2.55,2.94][a]
  }
  if(mode==='count'){
   if(t>=burstAt)mode='newyear'
   else label($('count'),String(Math.ceil(20-elapsed)))
  }
  $('count').classList.toggle('show',mode==='count')
  const age=t-burstAt
  $('bloom').classList.toggle('show',age>=0&&age<1.7)
  if(age>=33.6){
   stage.clear();mode='manual';burstAt=Infinity
  }
  if(mode==='finale'&&elapsed>21)change('auto')
  if(wordCloud&&t-wordStart>7)wordCloud=null
  if(!wordCloud&&messages.length){
   wordCloud=makeMessage(messages.shift())
   wordStart=t
   wordCloud.center=age>=-7&&age<33?.135:.39
   shot(0,.5,wordCloud.center,.134,4,1,.97,true)
  }
  stage.render(t,age,wordCloud,t-wordStart);requestAnimationFrame(frame)
 }
 frame()
}
function remote(invite){
 $('phone').hidden=false

 const id=randomID()
 const panel=$('invitePanel')
 $('invite').onclick=()=>{
  showQR($('inviteQR'),invite)
  panel.showModal()
  requestAnimationFrame(()=>requestAnimationFrame(()=>panel.classList.add('visible')))
 }
 function closePanel(){
  panel.classList.remove('visible')
  setTimeout(()=>{panel.close();$('inviteQR').textContent=''},230)
 }
 $('closeInvite').onclick=closePanel
 panel.oncancel=e=>{e.preventDefault();closePanel()}
 panel.onclick=e=>{if(e.target===panel)closePanel()}
 let kind=0,mode='',joined=false,live=false
 const sliders=['volume','musicVolume'],sent={},drag={}
 const names=['ช่อดาว','ดอกไม้','ม่านทอง','ดาวเสาร์','ระยิบ','วงซ้อน']
 const colors=['#ff9386','#72ceff','#ffcb78','#cc9aff','#6ce5be','#ff9667']
 names.forEach((name,i)=>{
  const b=document.createElement('button'),c=document.createElement('canvas')
  c.width=c.height=100;b.appendChild(c);b.append(name)
  const g=c.getContext('2d')
  g.translate(50,47);g.shadowBlur=4;g.shadowColor=colors[i]
  for(let j=0;j<144;j++){
   let a=j*2.4,r=42*Math.sqrt(Math.random())
   if(i===1)r=40*Math.abs(Math.cos(4*a))+.5
   if(i===5)r=j%2?39:22
   let x=r*Math.cos(a),y=r*Math.sin(a)
   if(i===2){a=j%14/14*2*Math.PI;r=j/144;x=Math.cos(a)*r*44;y=30*r*r+Math.sin(a)*23*r-16}
   if(i===3){x*=.57;y*=.57;if(j%2){x=Math.cos(a)*43;y=Math.sin(a)*11-x*.46}}
   g.fillStyle=j%3?colors[i]:'#fffbd9';g.fillRect(x,y,2.9,2.9)
  }
  b.onclick=()=>{kind=i;Array.from($('kinds').children).forEach((el,k)=>{el.classList.toggle('active',i===k);el.setAttribute('aria-pressed',i===k)})}
  $('kinds').appendChild(b)
 })
 $('kinds').firstChild.click()
 for(let i=0;i<46;i++){
  const x=i*8,y=14+Math.random()*27
  $('horizon').insertAdjacentHTML('beforeend','<rect x="'+x+'" y="'+y+'" width="8" height="40" fill="#090e1e"/><rect x="'+(x+3)+'" y="'+(y+4)+'" width="2" height="2" fill="#eeba7a"/>')
 }
 function status(ok,msg){
  live=ok;$('online').classList.toggle('ok',ok);$('controls').classList.toggle('lock',!ok)
  label($('online'),ok?'เชื่อมต่อแล้ว':joined?'ขาดการเชื่อมต่อ':'กำลังจับคู่')
  label($('info'),msg)
 }
 function display(r){
  mode=r.mode||'auto'
  label($('mode'),({auto:'เล่นอัตโนมัติ',manual:'เลือกตำแหน่ง',finale:'พลุชุดใหญ่',newyear:'พลุปีใหม่ 2570',count:'อีก '+r.left+' วินาที',idle:'พร้อมเล่น'})[mode])
  for(const [el,k,txt] of [['auto','auto','เล่นอัตโนมัติ'],['timerBtn','count','นับถอยหลัง 20 วิ'],['finale','finale','พลุชุดใหญ่'],['newyear','newyear','พลุปีใหม่ 2570']]){
   $(el).classList.toggle('active',mode===k)
   label($(el).querySelector('span'),mode===k?(k==='count'?'ยกเลิก '+r.left+' วิ':'หยุดเล่น'):txt)
  }
  $('soundNote').style.opacity=r.sound?'0':'1'
  label($('saveHint'),r.fixed?'บันทึกลิงก์นี้ไว้เปิดรีโมตครั้งต่อไป':'ทีวีบันทึกลิงก์ไม่ได้ ต้องสแกนใหม่เมื่อเปิดอีกครั้ง')
  for(const key of sliders){
   if(drag[key]||!Number.isFinite(r[key])||Date.now()-sent[key]<1200)continue
   $(key).value=Math.round(r[key]*100)
   label($(key+'Value'),$(key).value+'%')
  }
 }
 let channelSend,challenge,lastSeen=0,token,receiptTimer
 function feedback(text,duration=3000){
  clearTimeout(receiptTimer)
  label($('receipt'),text)
  receiptTimer=setTimeout(()=>label($('receipt'),''),duration)
 }
 $('sendWords').onsubmit=e=>{
  e.preventDefault()
  const words=cleanWords($('words').value)
  if(!live||!words)return
  if(token)return
  token=randomID()
  send('words',{words,token})
  feedback('กำลังส่งข้อความ…')
  clearTimeout(receiptTimer)
  receiptTimer=setTimeout(()=>{token=null;feedback('ยังไม่ได้รับการยืนยันจากทีวี')},6500)
 }
 let chain=Promise.resolve()
 function send(action,data={}){
  if(!live)return
  const at=Date.now()
  chain=chain.then(async()=>{
   if(Date.now()-at>2500)return
   await channelSend({type:'cmd',challenge,id,action,...data})
  }).catch(()=>status(false,'รอทีวีเชื่อมต่ออีกครั้ง'))
 }
 $('pad').onclick=e=>{
  const rect=$('pad').getBoundingClientRect(),x=e.detail?(e.clientX-rect.left)/rect.width:.5,y=e.detail?(e.clientY-rect.top)/rect.height:.5
  send('fire',{kind,x,y});const dot=document.createElement('i')
  dot.style.left=x*100+'%';dot.style.top=y*100+'%';$('pad').appendChild(dot);setTimeout(()=>dot.remove(),760)
 }
 for(const key of sliders){
  const slider=$(key)
  function adjust(){
   sent[key]=Date.now()
   send(key,{level:Number(slider.value)/100})
  }
  slider.oninput=()=>{
   drag[key]=true
   $(key+'Value').textContent=slider.value+'%'
   if(!sent[key]||Date.now()-sent[key]>140)adjust()
  }
  slider.onchange=()=>{drag[key]=false;adjust()}
  slider.onblur=slider.onpointercancel=()=>{drag[key]=false}
 }
 $('copyLink').onclick=async()=>{
  try{
   await navigator.clipboard.writeText(location.href)
   label($('copyLink'),'คัดลอกแล้ว')
   setTimeout(()=>label($('copyLink'),'คัดลอกลิงก์รีโมต'),2200)
  }catch(e){label($('saveHint'),'กดเมนู browser แล้วเลือกบันทึกบุ๊กมาร์ก')}
 }
 for(const [el,k] of [['auto','auto'],['timerBtn','count'],['finale','finale'],['newyear','newyear']])$(el).onclick=()=>send(mode===k?'manual':k)
 status(false,'กำลังเชื่อมต่อกับทีวี')
 function receive(r){
  if(r.receipt){
   if(r.receipt===token){
    token=null
    if(r.position<10)$('words').value=''
    feedback(r.position>=10?'คิวเต็ม ลองใหม่อีกครั้ง':r.position?'เข้าคิวแล้ว · รอ '+r.position+' ข้อความ':'กำลังยิงข้อความบนทีวี')
   }
   return
  }
  challenge=r.challenge;lastSeen=Date.now();joined=true
  status(true,'');display(r)
 }
 function hello(){
  if(channelSend)channelSend({type:'join',id})
 }
 channel(invite,false,receive,hello).then(fn=>{channelSend=fn;hello()})
 .catch(()=>status(false,'เปิดเว็บไซต์ผ่าน HTTPS แล้วสแกน QR อีกครั้ง'))
 const opened=Date.now()
 setInterval(()=>{
  const elapsed=Date.now()-(lastSeen||opened)
  if(elapsed>7500)status(false,'กำลังรอทีวี หากเปลี่ยน QR แล้วให้สแกนใหม่')
  if(!joined||elapsed>4600)hello()
 },1000)
}
const invite=location.hash.slice(1)
if(/^[a-f0-9]{32}$/.test(invite))remote(invite);else television()
