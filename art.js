function theater(canvas,audio){
 const ctx=canvas.getContext('2d',{alpha:false,willReadFrequently:true}), tau=2*Math.PI
 const layer=()=>document.createElement('canvas'), sky=layer(),city=layer()
 const random=Math.random, range=(a,b)=>a+random()*(b-a)
 const limit=(x,l=0,h=1)=>Math.max(l,Math.min(x,h))
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
 const tv=/smart.?tv|tizen|webos|web0s|hbbtv|android.+tv|aft[a-z]|googletv|viera|netcast|bravia|vidaa|nettv|samsungbrowser.*tv/i.test(navigator.userAgent)
 let W,H,L,S,D,seed=317,quality=1,last=0,slow=0,frame,back,pixels,waterTime=0
 let gpu=tv?gpuSky():null
 let low=tv&&!gpu, lastWidth=0,lastHeight=0
 if(gpu){
  gpu.canvas.style.cssText='position:fixed;left:0;top:0;width:100%;height:100%;pointer-events:none'
  canvas.after(gpu.canvas)
  gpu.canvas.addEventListener('webglcontextlost',useCPU)
 }
 function useCPU(){
  if(!gpu)return
  gpu.canvas.remove();gpu=null;low=true;quality=1
  W=0;slow=0;resize()
 }
 const sprites={}
 function rnd(){seed=seed*16807%2147483647;return seed/2147483647}
 function halo(g,x,y,r,c,alpha){
  if(alpha<=0||r<=0)return
  const m=g.createRadialGradient(x,y,0,x,y,r)
  m.addColorStop(0,c);m.addColorStop(.25,c+'70');m.addColorStop(1,c+'00')
  g.globalAlpha=limit(alpha);g.fillStyle=m;g.fillRect(x-r,y-r,r*2,r*2);g.globalAlpha=1
 }
 function background(){
  seed=317
  const a=sky.getContext('2d'), b=city.getContext('2d')
  const grad=a.createLinearGradient(0,0,0,L)
  ;['#01030b','#05091a','#0a122b','#17254a','#423356'].forEach((c,i)=>grad.addColorStop([0,.4,.71,.9,1][i],c))
  a.fillStyle=grad;a.fillRect(0,0,W,H)
  for(let i=0;i<850;i++){
   const x=rnd()*W,y=rnd()*L*.88,s=rnd()**5
   a.fillStyle='rgba(200,224,255,'+(.12+s*.68)+')';a.fillRect(x,y,.5+s*D*1.1,.6+s*D*1.1)
   if(s>.85)halo(a,x,y,D*4,'#94baff',.23)
  }
  for(let i=0;i<26;i++)halo(a,rnd()*W,L*(.88+rnd()*.16),S*range(.07,.2),'#ff9162',.065)
  const lamp=(x,y,r,col='#ffd598')=>{halo(b,x,y,r,col,.52);b.fillStyle=col;b.fillRect(x-.75*D,y-.65*D,1.5*D,1.5*D)}
  for(let row=0;row<3;row++){
   let x=-20
   while(x<W){
    const w=(7+rnd()*24+row*5)*D, f=x/W
    const hill=.43+.57*Math.pow(Math.cos(f*Math.PI*2.7-.52),2)
    const h=(14+rnd()**2*[102,163,52][row]*hill)*D
    const base=L-9*D,y=base-h
    b.fillStyle=['#1b223c','#0c1126','#060b18'][row]
    b.fillRect(x,y,w,h+10*D)
    if(rnd()>.5)b.fillRect(x+w*.18,y-4*D,w*.64,5*D)
    if(h>80*D){
     b.fillRect(x+w/2,y-15*D,D,16*D);lamp(x+w/2,y-15*D,4*D,'#ff5047')
     b.fillStyle=rnd()>.5?'#648ccc':'#dfa768';b.fillRect(x+2*D,y,w-4*D,D)
    }
    const step=(3+row*.8)*D
    for(let j=y+4*D;j<base;j+=step){
     const lit=rnd()>.16
     for(let k=x+1.5*D;k<x+w-step*.5;k+=step){
      if(!lit||rnd()<.55)continue
      b.fillStyle=['#ffe7b2','#ffe4be','#d39968','#97bdfa','#a6ccdd'][Math.floor(rnd()*5)]
      b.globalAlpha=(.12+rnd()*.76)*(.55+row*.2)
      b.fillRect(k,j,step*.48,step*.38)
     }
    }
    b.globalAlpha=1;x+=w+rnd()*3*D
   }
  }
  function tower(pos,height,width,col){
   const x=W*pos,y=L-height*D,w=width*D
   b.fillStyle='#070c1b';b.fillRect(x-D,y-32*D,2*D,34*D)
   lamp(x,y-32*D,D*5,'#fa3e40')
   for(let i=0;i<height;i+=3){
    let r=w*(i<9?.22:i<26?.36:i<52?.65:i<85?.84:1)*.5
    const v=y+i*D
    b.fillStyle='#080e20';b.fillRect(x-r,v,r*2,4*D)
    b.fillStyle=col;b.globalAlpha=i<30?.9:.54
    b.fillRect(x-r,v,1.2*D,3*D);b.fillRect(x+r,v,D,3*D)
    for(let j=x-r+D*2;j<x+r-D;j+=3*D){
     b.globalAlpha=rnd()*.68;b.fillRect(j,v,D*2,D)
    }b.globalAlpha=1
   }
   halo(b,x,y+10*D,30*D,col,.14)
  }
  tower(.082,146,35,'#ffd79c');tower(.854,194,39,'#a3caff');tower(.902,124,32,'#ffbc82')
  for(let j=0;j<600;j++)lamp(rnd()*W,L-rnd()*12*D,range(2,6)*D,rnd()<.8?'#ffcc86':'#86d5ff')
  const span=W/9, deck=L-30*D
  b.fillStyle='#080914';b.fillRect(0,deck,W,D*7)
  for(let i=0;i<10;i++){
   const p=span*(i-.5)
   b.fillStyle='#070a14';b.fillRect(p-6*D,deck,12*D,31*D)
   for(let k=0;k<3;k++){
    b.strokeStyle=['#0a0c19','#67452d','#ffcc82'][k];b.lineWidth=[8,2,1][k]*D
    b.beginPath();b.moveTo(p,L-3*D);b.quadraticCurveTo(p+span/2,deck-17*D,p+span,L-3*D);b.stroke()
   }
   for(let j=0;j<20;j++){
    const u=j/20,x=p+span*u
    if(j%4===0){b.fillStyle='#040815';b.fillRect(x,deck-8*D,D,8*D);lamp(x,deck-8*D,8*D)}
    lamp(x,deck,3*D)
    if(j%2===0)lamp(x,L-D*(3+88*u*(1-u)),4*D)
   }
   lamp(p,L-5*D,14*D)
  }
 }
 function resize(){
  const scale=Math.min(devicePixelRatio||1.0,(low?768:gpu?1152:1600)/innerWidth,(low?432:gpu?648:900)/innerHeight)*quality
  const width=Math.max(1,Math.round(innerWidth*scale)),height=Math.max(1,Math.round(innerHeight*scale))
  if(width===W&&height===H)return
  W=width;H=height;L=Math.round(H*.805)
  S=Math.min(H,W*.88);D=S/980
  canvas.width=W;canvas.height=H
  // Keep the city cached across quality changes. Rebuilding all its windows stalls the TV.
  const rebuild=lastWidth!==innerWidth||lastHeight!==innerHeight
  if(rebuild){
   for(const el of [sky,city]){el.width=W;el.height=H}
   background()
   lastWidth=innerWidth;lastHeight=innerHeight
  }
  if(gpu){
   try{gpu.size(W,H,sky,city,rebuild);return}catch(e){useCPU();return}
  }
  ctx.drawImage(sky,0,0,W,H);ctx.drawImage(city,0,0,W,H)
  frame=ctx.getImageData(0,0,W,H)
  pixels=frame.data
  back=pixels.slice(0,4*W*L)
  waterTime=0
 }
 resize();window.addEventListener('resize',resize)
 const palettes=[
  ['#ffc263','#ffe7a5','#fff4d6'],['#48d6ff','#5c95ff','#d1ffff'],['#ff465c','#ff9181','#ffdbc5'],
  ['#ce76ff','#9881ff','#ffbaf4'],['#38edc7','#7eb9ff','#eaffed'],['#ff964a','#ff6565','#ffdc7c']
 ]
 // Stamp small, precomputed additive glows directly into one pixel buffer.
 function star(c){
  if(sprites[c])return sprites[c]
  const rgb=[1,3,5].map(i=>parseInt(c.slice(i,i+2),16))
  const maps=[2,3,4,5,7,10,14].map(r=>{
   const samples=[]
   for(let y=-r;y<=r;y++)for(let x=-r;x<=r;x++){
    const d=Math.sqrt(x*x+y*y)/r
    if(d>=1)continue
    const k=Math.exp(-4*d*d)*(1-d)*(.56+Math.exp(-20*d*d))
    samples.push(x,y,...rgb.map(v=>v*k+Math.max(0,1-d*5)*42))
   }
   return new Float32Array(samples)
  })
  return sprites[c]={maps,rgb}
 }
 function light(x,y,c,power){
  if(x<0||y<0||x>=W||y>=L)return
  const i=((y|0)*W+(x|0))*4
  pixels[i]+=c[0]*power;pixels[i+1]+=c[1]*power;pixels[i+2]+=c[2]*power
 }
 function glow(x,y,s,size,power){
  const points=s.maps[size<5?0:size<7?1:size<9?2:size<12?3:size<16?4:size<23?5:6]
  x=Math.round(x);y=Math.round(y)
  if(x<14||x>=W-14||y<14||y>=L-14){
   light(x,y,s.rgb,power)
   return
  }
  const base=(y*W+x)*4
  for(let n=0;n<points.length;n+=5){
   const i=base+(points[n]+W*points[n+1])*4
   pixels[i]+=points[n+2]*power
   pixels[i+1]+=points[n+3]*power
   pixels[i+2]+=points[n+4]*power
  }
 }
 let shots=[],queue=[],lastExtra=-Infinity
 function schedule(delay,x,y,size,kind,color,flight=1.24,extra=false){
  const start=performance.now()/1000+delay
  if(extra&&delay===0){
   if(start-lastExtra<.1)return
   lastExtra=start
  }
  queue.push({start,x,y,size,kind,color,flight,extra})
 }
 function ignite(q,t){
  const {x,y,size,kind,color,flight}=q
  const p=palettes[color], stars=[], angle=range(0,Math.PI)
  const overlap=queue.filter(other=>Math.abs(other.start-q.start)<1.8).length+shots.filter(other=>q.start-other.start<2).length
  const density=(reduced?.45:1)*(kind===6?(low?.45:.86):low?Math.min(.46,2/Math.max(1,overlap)):Math.min(gpu?.79:1,6/Math.max(1,overlap)))*quality
  function shell(n,r,palette,shape,delay=0){
   n=Math.max(12,Math.floor(n*density*(shape==='sphere'?1.42:1)))
   for(let i=0;i<n;i++){
    let u=i/n,phi=shape==='sphere'?i*2.39996:tau*u
    let f=Math.sqrt(1-(2*u-1)**2),a=r*(.96+rnd()*.08)
    let vx=Math.cos(phi)*a,vy=Math.sin(phi)*a
    if(shape==='sphere'){vx*=f;vy*=f}
    if(shape==='ellipse'){
     vy*=.34;[vx,vy]=[vx*Math.cos(angle)-vy*Math.sin(angle),vx*Math.sin(angle)+vy*Math.cos(angle)]
    }
    if(shape==='flower'){
     const d=(.35+.65*Math.pow(Math.abs(Math.cos(5*phi)),.68))*(.5+.5*random())
     vx*=d;vy*=d
    }
    if(kind===6){
     vx*=r>.9?1.73:1.21
     vy*=.91
    }
    const willow=kind===2||kind===6
    const life=(willow?range(3,4.45):range(2.22,3.35))*(.77+size*.83)
    const c=palette[Math.floor(random()*palette.length)]
    stars.push({vx,vy,delay:delay+random()*.052,life,c,s:star(c),r:range(.55,1.38),phase:range(0,20),tail:willow?1.9:range(.4,1.06)})
   }
  }
  const n=size<.13?110:180+size*970
  if(kind===0){shell(n,1,p,'sphere');shell(n*.52,.63,palettes[(color+1)%5],'sphere',.23);shell(100,.32,palettes[0],'sphere',.46)}
  if(kind===1){shell(n*.64,1,palettes[0],'ring');shell(n*.45,.94,palettes[0],'ring',.1);shell(n*1.35,.86,p,'flower',.17);shell(100,.31,palettes[3],'sphere',.26)}
  if(kind===2){shell(n*.75,1,palettes[0],'sphere');shell(n*.45,.65,palettes[0],'sphere',.25)}
  if(kind===3){shell(n*.43,.58,p,'sphere');shell(n*.7,1.13,palettes[0],'ellipse');shell(n*.36,1,p,'ellipse',.14)}
  if(kind===4){shell(n,1,p,'sphere');shell(n*.6,.93,palettes[0],'sphere',.6)}
  if(kind===5){shell(n*.7,1,p,'sphere');shell(n*.44,.75,palettes[0],'ring',.28);shell(n*.65,.5,palettes[2],'sphere',.48)}
  if(kind===6){
   shell(n*1.22,1,palettes[0],'sphere')
   shell(n*.62,.955,palettes[0],'ring',.12)
   shell(n*.8,.79,palettes[1],'flower',.32)
   shell(n*.43,.6,palettes[3],'sphere',.69)
   shell(n*.54,.76,palettes[0],'ring',1.08)
  }
  shots.push({...q,stars,dx:kind===6?.008:y<.18?(x<.5?-.45:.45):range(-.09,.09),boom:false,opacity:1})
  if(t<q.start+.25&&size>=.13)audio.launch(x,kind===6)
 }
 function drawShot(q,t){
  let age=t-q.start-q.flight
  const x=q.x*W,y=q.y*H,R=q.size*S
  if(age<0){
   const u=limit(1+age/q.flight)
   const point=v=>[x+q.dx*S*(1-v)+Math.sin(v*13)*D*1.4,L-(L-y)*(1-(1-v)**1.68)]
   for(let i=0;i<43;i+=low?2:1){
    let v=u-i*.005
    if(v<0)break
    const [px,py]=point(v),s=D*(i===0?28:10)
    glow(px+Math.sin(i*42)*D*i*.08,py,star('#ffca79'),q.kind===6?s*1.65:s,q.opacity*(1-i/43)**2)
   }
   return
  }
  const willow=q.kind===2||q.kind===6
  glow(x,y,star('#fff4d6'),30,Math.exp(-age*8)*3*q.opacity)
  const drag=willow?1.18:1.51, gravity=(willow?.034:.019)*S
  const drift=age*age*D*2
  const dpr=Math.max(.5,D)
  for(const a of q.stars){
   const b=age-a.delay
   if(b<0||b>a.life)continue
   const u=b/a.life,rad=R*(1-Math.exp(-b*drag))
   const px=x+rad*a.vx+drift, py=y+rad*a.vy+gravity*b*b
   const twinkle=Math.sin(b*(10+a.phase)+a.phase)
   const focus=q.kind===6?1-.94*limit((age-.65)/.9)*limit((.29-Math.abs(px/W-.5))*13)*limit((.27-Math.abs(py/H-.39))*11):1
   const bright=focus*q.opacity*1.48*(1-u**4)*(.85+.15*twinkle)*(u>.52&&twinkle<-.4?.5:1)
   const s=(5.5+a.r*6.5)*dpr*(1.16-.34*u)
   if(willow||u<.58){
    const prev=Math.max(0,b-(.105+.11*u)*a.tail)
    const delta=rad-R*(1-Math.exp(-prev*drag))
    const dx=a.vx*delta,dy=a.vy*delta+gravity*(b*b-prev*prev)
    const steps=Math.min(low?13:36,Math.ceil(Math.max(Math.abs(dx),Math.abs(dy))))
    for(let j=1;j<steps;j++){
     const f=j/steps
     light(px-dx*f,py-dy*f,a.s.rgb,bright*(1-f)*.73)
    }
   }
   glow(px,py,a.s,s,bright)
   if(twinkle>(low?.94:.84)&&a.r>1.15){
    for(let j=1;j<5;j++){
     const v=bright*(twinkle-.84)*(5-j)
     light(px+j,py,a.s.rgb,v);light(px-j,py,a.s.rgb,v)
     light(px,py+j,a.s.rgb,v);light(px,py-j,a.s.rgb,v)
    }
   }
  }
 }
 function river(t){
  const h=H-L
  // Each rippling row samples a different height of the live skyline.
  for(let j=0;j<h;j++){
   const z=j/h,phase=j*711.4+t*(reduced?.25:1.65),a=Math.sin(phase)
   const offset=Math.round((a+Math.cos(j*43.3-t))*(.8+z*13)*D)
   const sy=limit(Math.round(L-1-(z**1.7)*L+(a+Math.sin(j*14+t))*(5+z*86)),0,L-1)
   const v=.38+.34*(.5+.5*Math.sin(j*23.24+t*2))
   let target=(L+j)*W*4
   for(let x=0;x<W;x++,target+=4){
    const from=(sy*W+Math.max(0,Math.min(W-1,x+offset)))*4
    pixels[target]=pixels[from]*v+1
    pixels[target+1]=pixels[from+1]*v+3
    pixels[target+2]=pixels[from+2]*v+9
   }
  }
  const lights=shots.map(q=>({x:q.x,size:q.size*.73,age:t-q.start-q.flight,color:q.color}))
  for(const q of lights)q.k=q.age>0&&q.age<3.5?1.7*Math.exp(-q.age*.55):0
  const n=Math.round((low?800:1780)*D)
  for(let i=0;i<n;i++){
   const z=(i*.618034)%1,f=(i*.75487766)%1,phase=t*2+i*125
   const x=W*f,y=L+z*h,shine=Math.sin(phase+Math.sin(i)*t*1.5)
   let c='#8ba0cb',v=.095
   if(Math.abs((f*9)%1-.5)<.015+z*.022){c='#ffb958';v=.53}
   for(const q of lights){
    const b=q.k*(1-Math.abs(f-q.x)/q.size)
    if(b>v){c=palettes[q.color][i%3];v=b}
   }
   const rgb=star(c).rgb,k=v*(.53+.52*shine)
   let pos=((y|0)*W+Math.max(0,Math.round(x+shine*D*4)))*4
   const end=Math.min(pos+4*(2+z*(5+i%17))*D,((y|0)+1)*W*4)
   for(;pos<end;pos+=4){
    pixels[pos]+=rgb[0]*k;pixels[pos+1]+=rgb[1]*k;pixels[pos+2]+=rgb[2]*k
   }
  }
 }
 function render(t,age,wordCloud,flight){
  const dt=t-last
  if(last&&dt>.045&&dt<1)slow+=dt>.08?2:1
  else slow=Math.max(0,slow-.35)
  if(slow>5){
   if(gpu&&quality<.7)useCPU()
   else if(!gpu&&!low){low=true;quality=1}
   else if(quality>.68)quality*=.8
   slow=0;resize()
  }
  last=t
  queue=queue.filter(q=>{if(q.start>t)return true;if(t-q.start<2)ignite(q,t);return false})
  let extras=0
  // Retire only spent shells. Removing airborne ones also cancels their explosion.
  for(let i=shots.length-1;i>=0;i--){
   const q=shots[i]
   if(q.extra&&q.boom&&!q.fade&&++extras>4)q.fade=t
  }
  shots=shots.filter(q=>t-q.start<q.flight+(q.kind===6?6.3:q.kind===2?5:q.size<.13?3.3:3.7)&&q.opacity>0)
  for(const q of shots){
   const age=t-q.start-q.flight
   if(q.fade){q.opacity=limit(1-(t-q.fade)/.65);continue}
   // Ease the background shells down while a guest's sparks occupy the same part of the sky.
   const behind=wordCloud&&Math.abs(q.y-wordCloud.center)<q.size+.07&&Math.abs(q.x-.5)<.315
   const target=behind&&!q.extra&&q.kind!==6 ? .14 : 1
   q.opacity+=(target-q.opacity)*Math.min(1,dt*5)
   if(!q.boom&&age>=0){
    if(age<.8)audio.boom(q.x,q.size,q.kind)
    q.boom=true
   }
  }
  const letters=formation(age,W,H,reduced)
  const words=messageSparks(wordCloud,flight,W,H,reduced)
  if(gpu){gpu.draw(shots,t,letters,words);return}
  pixels.set(back)
  for(const q of shots)drawShot(q,t)
  for(const cloud of [letters,words]){
   if(!cloud)continue
   const gold=star(cloud===words?'#54dfff':'#ffb338'),white=star('#fff3bd')
   for(let i=0;i<cloud.length;i+=4){
    const x=cloud[i],y=cloud[i+1],power=cloud[i+2],size=cloud[i+3]
    const c=i%12?gold:white
    glow(x,y,c,size,power)
    if(power>1.8){
     for(let j=1;j<=3;j++){
      const v=(power-1.8)*.6/j
      light(x-j,y,c.rgb,v);light(x+j,y,c.rgb,v)
      light(x,y-j,c.rgb,v);light(x,y+j,c.rgb,v)
     }
    }
   }
  }
  if(!waterTime||t-waterTime>(low?1/15:1/24)){river(t);waterTime=t}
  ctx.putImageData(frame,0,0)
 }
 return {render,schedule,clear(){
  queue=[]
  const time=performance.now()/1000
  for(const q of shots)if(!q.fade)q.fade=time
 }}
}
