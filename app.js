const $=id=>document.getElementById(id)
function label(node,s){
 if(node.textContent===s)return
 node.textContent=s;node.classList.remove('change');void node.offsetWidth;node.classList.add('change')
}
function television(){
 const tv=$('tv');tv.hidden=false
 const audio=effects(),stage=theater($('view'),audio),shot=stage.schedule
 const now=()=>performance.now()/1000
 let mode='idle',since=now(),paired=false,waiting=true,enabled=false,pattern=0,next=0,toastTimer
 let burstAt=Infinity
 const rand=n=>Math.floor(Math.random()*n)
 function note(msg,ms=3600){
  clearTimeout(toastTimer);$('notice').textContent=msg;$('notice').classList.add('show')
  toastTimer=setTimeout(()=>$('notice').classList.remove('show'),ms)
 }
 function wake(){
  audio.enable();enabled=true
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
  pair(.72,.315,.415,.187,4,0)
  pair(1.6,.405,.5,.128,2,0)
  pair(3.9,.28,.31,.204,0,1)
  pair(5.6,.385,.47,.16,3,3)
  pair(7.7,.29,.37,.24,2,0)
  for(let j=0;j<5;j++)pair(10.2+j*.34,.4-j*.048,.5-j*.071,.13,0,[5,2,3,4,1][j])
  pair(13.4,.33,.44,.194,1,4)
  pair(15.7,.265,.31,.223,5,3)
  pair(17.8,.364,.41,.201,4,2)
  pair(20.1,.276,.33,.22,3,1)
  pair(22.4,.375,.425,.17,0,5)
  pair(23.7,.22,.302,.212,1,3)
  pair(24.75,.31,.345,.24,2,0)
  pair(25.6,.395,.446,.158,2,0)
  pair(26.63,.24,.46,.155,4,0)
 }
 function change(m){
  mode=m;since=now();next=0;pattern=0
  tv.classList.toggle('playing',m!=='idle')
  stage.clear()
  burstAt=Infinity
  if(m==='count'||m==='newyear')celebration(m==='count'?20:4.65)
  if(m==='finale')finale()
  if(m==='manual')note('พร้อมรับคำสั่งจากมือถือ')
 }
 function start(){
  wake()
  if(mode==='idle')change('auto')
  if(!paired&&waiting)note('กด OK อีกครั้งเพื่อแสดง QR',5000)
  else note('เปิดเสียงแล้ว',1600)
 }
 $('start').onclick=start
 $('view').onclick=e=>{
  if(mode==='idle')return
  if(!enabled){wake();note('เปิดเสียงแล้ว');return}
  if(!paired){change('idle');return}
  if(mode==='manual')shot(0,e.clientX/innerWidth,.18+.4*e.clientY/innerHeight,.2,rand(6),rand(6))
 }
 document.addEventListener('keydown',e=>{
  if(e.key!=='Enter'&&e.keyCode!==13&&e.key!==' ')return
  e.preventDefault()
  if(e.repeat)return
  if(mode==='idle'||!enabled)start()
  else if(!paired)change('idle')
  else {audio.enable();note('ควบคุมการแสดงจากมือถือได้เลย')}
 })
 function process(event){
  if(event.action==='volume')audio.set(event.level)
  else if(event.action==='fire'){
   if(mode!=='manual')change('manual')
   shot(0,.08+.84*event.x,.18+.4*event.y,.166+Math.random()*.085,event.kind,event.kind===2?0:rand(6),.86)
  }else change(event.action)
 }
 async function connect(){
  const invite=randomID()
  const qr=qrcode(0,'M')
  qr.addData(location.origin+location.pathname+'#'+invite);qr.make()
  $('qr').innerHTML=qr.createImgTag(8,32,'สแกนเพื่อจับคู่')
  let owner='',lastSeen=0,send,challenge=randomID(),previous=''
  function update(){
   if(!send||!paired)return
   send({mode,sound:audio.sound,volume:audio.volume,challenge,ownerTag:owner.slice(0,12),
    left:mode==='count'?Math.max(0,Math.ceil(20-now()+since)):0})
  }
  function handle(msg){
   if(msg.type==='join'&&/^[a-f0-9]{32}$/.test(msg.id)){
    if(!paired){
     owner=msg.id;paired=true;waiting=false
     $('qr').textContent=''
     if(mode==='idle')change('auto')
     note(audio.sound?'เชื่อมต่อมือถือแล้ว':'เชื่อมต่อแล้ว · กด OK ที่ทีวีเพื่อเปิดเสียง',6500)
    }
    if(msg.id===owner)lastSeen=now()
    update();return
   }
   if(!owner||msg.id!==owner||!msg.challenge||![challenge,previous].includes(msg.challenge))return
   if(msg.type!=='cmd'||!['volume','fire','auto','manual','count','finale','newyear'].includes(msg.action))return
   const unit=n=>Number.isFinite(n)&&n>=0&&n<=1
   if(msg.action==='volume'&&!unit(msg.level))return
   if(msg.action==='fire'&&(!unit(msg.x)||!unit(msg.y)||!Number.isInteger(msg.kind)||msg.kind<0||msg.kind>5))return
   lastSeen=now()
   process(msg);update()
  }
  send=await channel(invite,true,handle,update)
  setInterval(()=>{previous=challenge;challenge=randomID();if(now()-lastSeen<10)update()},4000)
  setInterval(()=>{if(mode==='count'&&paired)update()},650)
 }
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
  $('greeting').classList.toggle('show',age>=0&&age<30)
  if(age>=30.8){stage.clear();mode='manual';burstAt=Infinity}
  if(mode==='finale'&&elapsed>21)change('auto')
  stage.render(t);requestAnimationFrame(frame)
 }
 frame()
}
function remote(invite){
 $('phone').hidden=false

 const key='myplu-device'
 let id=randomID()
 try{id=localStorage.getItem(key)||id;localStorage.setItem(key,id)}catch(e){}
 let kind=0,mode='',joined=false,live=false,drag=false,sent=0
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
  if(!drag&&Number.isFinite(r.volume)&&Date.now()-sent>1200){
   $('volume').value=Math.round(r.volume*100);label($('value'),$('volume').value+'%')
  }
 }
 let channelSend,challenge,lastSeen=0,blocked=false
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
 $('volume').oninput=()=>{drag=true;$('value').textContent=$('volume').value+'%'}
 $('volume').onchange=()=>{drag=false;sent=Date.now();send('volume',{level:Number($('volume').value)/100})}
 for(const [el,k] of [['auto','auto'],['timerBtn','count'],['finale','finale'],['newyear','newyear']])$(el).onclick=()=>send(mode===k?'manual':k)
 status(false,'กำลังเชื่อมต่อกับทีวี')
 function receive(r){
  if(r.ownerTag!==id.slice(0,12)){
   blocked=true;status(false,'จอนี้จับคู่กับมือถืออีกเครื่องแล้ว รีเฟรชทีวีเพื่อรับ QR ใหม่')
   label($('online'),'จับคู่ไม่ได้');return
  }
  challenge=r.challenge;lastSeen=Date.now();joined=true
  status(true,'');display(r)
 }
 function hello(){
  if(channelSend&&!blocked)channelSend({type:'join',id})
 }
 channel(invite,false,receive,hello).then(fn=>{channelSend=fn;hello()})
 .catch(()=>status(false,'เปิดเว็บไซต์ผ่าน HTTPS แล้วสแกน QR อีกครั้ง'))
 const opened=Date.now()
 setInterval(()=>{
  if(blocked)return
  const elapsed=Date.now()-(lastSeen||opened)
  if(elapsed>7500)status(false,'กำลังเชื่อมต่ออีกครั้ง หากรีเฟรชทีวีแล้ว ให้สแกน QR ใหม่')
  if(!joined||elapsed>1800)hello()
 },1000)
}
const invite=location.hash.slice(1)
if(/^[a-f0-9]{32}$/.test(invite))remote(invite);else television()
