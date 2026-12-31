// Draw shells in batches. The TV only uploads the particle directions once per launch.
function gpuSky(){
 const canvas=document.createElement('canvas')
 let gl
 try{
  gl=canvas.getContext('webgl',{alpha:false,depth:false,antialias:false,failIfMajorPerformanceCaveat:true})
  if(!gl)return null
  const compile=(type,source)=>{
   const shader=gl.createShader(type)
   gl.shaderSource(shader,source);gl.compileShader(shader)
   if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader))
   return shader
  }
  function program(vert,frag){
   const p=gl.createProgram()
   gl.attachShader(p,compile(gl.VERTEX_SHADER,vert))
   gl.attachShader(p,compile(gl.FRAGMENT_SHADER,'precision mediump float;\n'+frag))
   gl.linkProgram(p)
   if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p))
   const attr={},uniform={}
   for(let i=0;i<gl.getProgramParameter(p,gl.ACTIVE_ATTRIBUTES);i++){
    const name=gl.getActiveAttrib(p,i).name
    attr[name]=gl.getAttribLocation(p,name)
   }
   for(let i=0;i<gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);i++){
    const name=gl.getActiveUniform(p,i).name
    uniform[name]=gl.getUniformLocation(p,name)
   }
   return {p,attr,uniform}
  }
  const quad=program(`
   attribute vec2 pos;
   varying vec2 uv;
   void main(){uv=pos*.5+.5;gl_Position=vec4(pos,0.,1.);}
  `,`
   varying vec2 uv;
   uniform sampler2D img;
   uniform float clock;
   void main(){
    if(clock<0.){
     gl_FragColor=texture2D(img,vec2(uv.x,1.-uv.y));
    }else if(uv.y>=.195){
     gl_FragColor=texture2D(img,uv);
    }else{
     float z=1.-uv.y/.195;
     float row=gl_FragCoord.y;
     float a=sin(row*17.3+clock*1.7);
     float y=.197+.76*z*z+(a+sin(row*3.1-clock))*(.003+.048*z);
     float x=uv.x+(a+cos(row*7.7-clock*1.2))*(.001+.008*z);
     vec3 c=texture2D(img,vec2(x,clamp(y,.197,.995))).rgb;
     c+=texture2D(img,vec2(x+.002,clamp(y,.197,.995))).rgb*.42;
     gl_FragColor=vec4(c*(.42+.18*sin(row*21.1-clock*2.)) + vec3(.004,.01,.03),1.);
    }
   }
  `)
  const sparks=program(`
   attribute vec4 motion;
   attribute vec4 tint;
   attribute vec2 detail;
   uniform vec4 shell;
   uniform vec4 sky;
   uniform float intensity;
   uniform float mainShell;
   uniform mediump float line;
   varying vec4 color;
   void main(){
    float t=shell.w-motion.z;
    float a=clamp(t/motion.w,0.,1.);
    float lag=detail.y*line*(.12+.14*a)*(1.+sky.z);
    float age=max(0.,t-lag);
    float r=shell.z*(1.-exp(-age*(1.51-.33*sky.z)));
    vec2 xy=shell.xy+r*motion.xy*vec2(1.,sky.x);
    xy+=vec2(.002/sky.x,.019+.015*sky.z)*age*age;
    float brightness=(1.-a*a*a*a)*(.79+.21*sin(t*(10.+detail.x)+detail.x));
    vec2 center=abs(xy-vec2(.5,.39));
    brightness*=1.-mainShell*.94*smoothstep(.65,1.55,shell.w)*(1.-smoothstep(.21,.29,center.x))*(1.-smoothstep(.18,.27,center.y));
    if(sky.w>0.){
     float u=clamp(1.+shell.w/sky.w-detail.y*.2,0.,1.);
     xy=mix(vec2(shell.x+motion.x,.805),shell.xy,1.-pow(1.-u,1.68));
     brightness=pow(1.-detail.y,2.);
    }else if(t<0.||a>=1.|| (line>0.&&a>.64&&sky.z<.5)){
     gl_Position=vec4(2.,2.,0.,1.);gl_PointSize=1.;color=vec4(0.);return;
    }
    gl_Position=vec4(xy.x*2.-1.,1.-xy.y*2.,0.,1.);
    gl_PointSize=max(4.,tint.w*sky.y*(1.-.25*a));
    color=vec4(tint.rgb,brightness*intensity*(1.-line*(.4+.55*detail.y)));
   }
  `,`
   uniform mediump float line;
   varying vec4 color;
   void main(){
    if(line>.5){gl_FragColor=vec4(color.rgb*color.a,1.);return;}
    vec2 p=gl_PointCoord-.5;
    float d=dot(p,p);
    float glow=exp(-d*26.)*.65+exp(-d*135.);
    gl_FragColor=vec4((color.rgb*glow+vec3(exp(-d*180.)*.5))*color.a,1.);
   }
  `)
  const greeting=program(`
   attribute vec4 point;
   uniform vec2 resolution;
   varying float power;
   void main(){
    vec2 uv=point.xy/resolution;
    gl_Position=vec4(uv.x*2.-1.,1.-uv.y*2.,0.,1.);
    gl_PointSize=max(4.,point.w);
    power=point.z;
   }
  `,`
   varying float power;
   uniform vec3 shade;
   void main(){
    vec2 p=gl_PointCoord-.5;
    float d=dot(p,p);
    vec3 gold=shade;
    float glint=max(0.,power-1.7)*exp(-min(p.x*p.x,p.y*p.y)*650.)*max(0.,1.-4.*d);
    vec3 rgb=gold*(.45*exp(-d*19.)+exp(-d*76.))+vec3(1.,.92,.72)*exp(-d*188.);
    gl_FragColor=vec4(power*rgb+glint*vec3(1.,.88,.59),1.);
   }
  `)
  const points=gl.createBuffer()
  const bind=(loc,n,stride,offset)=>{
   gl.enableVertexAttribArray(loc)
   gl.vertexAttribPointer(loc,n,gl.FLOAT,false,stride,offset)
  }
  const buffer=arr=>{
   const id=gl.createBuffer()
   gl.bindBuffer(gl.ARRAY_BUFFER,id);gl.bufferData(gl.ARRAY_BUFFER,arr,gl.STATIC_DRAW)
   return id
  }
  const screen=buffer(new Float32Array([-1,-1,1,-1,-1,1,1,1]))
  const texture=()=>{
   const id=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,id)
   for(const k of [gl.TEXTURE_MAG_FILTER,gl.TEXTURE_MIN_FILTER])gl.texParameteri(gl.TEXTURE_2D,k,gl.LINEAR)
   for(const k of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,k,gl.CLAMP_TO_EDGE)
   return id
  }
  const backdrop=texture(),scene=texture(),target=gl.createFramebuffer()
  const active=new Map()
  function size(w,h,sky,city,rebuild){
   canvas.width=w;canvas.height=h;gl.viewport(0,0,w,h)
   if(rebuild)sky.getContext('2d').drawImage(city,0,0)
   gl.bindTexture(gl.TEXTURE_2D,backdrop)
   gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,sky)
   gl.bindTexture(gl.TEXTURE_2D,scene)
   gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,null)
   gl.bindFramebuffer(gl.FRAMEBUFFER,target)
   gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,scene,0)
   if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('framebuffer')
  }
  function paint(img,time){
   gl.useProgram(quad.p);gl.bindBuffer(gl.ARRAY_BUFFER,screen)
   bind(quad.attr.pos,2,0,0);gl.bindTexture(gl.TEXTURE_2D,img)
   gl.uniform1f(quad.uniform.clock,time)
   gl.drawArrays(gl.TRIANGLE_STRIP,0,4)
   gl.disableVertexAttribArray(quad.attr.pos)
  }
  function upload(q){
   const a=new Float32Array((2*q.stars.length+32)*10)
   let i=0
   for(let j=0;j<32;j++){
    a.set([q.dx,0,0,1,1,.7,.39,(j===0?.029:.01)*(q.kind===6?1.65:1),0,j/32],i);i+=10
   }
   for(const point of q.stars){
    const c=point.s.rgb
    a.set([point.vx,point.vy,point.delay,point.life,c[0]/255,c[1]/255,c[2]/255,(5+point.r*6)/980,point.phase,0],i)
    a.copyWithin(i+10,i,i+10);a[i+19]=point.tail;i+=20
   }
   active.set(q,buffer(a))
  }
  function draw(shots,t,letters,words){
   gl.bindFramebuffer(gl.FRAMEBUFFER,target)
   paint(backdrop,-1)
   gl.useProgram(sparks.p);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE)
   gl.enable(gl.SCISSOR_TEST)
   gl.scissor(0,Math.ceil(canvas.height*.195),canvas.width,canvas.height)
   const attr=sparks.attr,u=sparks.uniform
   for(const [q,id] of active)if(!shots.includes(q)){gl.deleteBuffer(id);active.delete(q)}
   for(const q of shots){
    if(!active.has(q))upload(q)
    const age=t-q.start-q.flight
    gl.bindBuffer(gl.ARRAY_BUFFER,active.get(q))
    gl.uniform4f(u.shell,q.x,q.y,q.size*Math.min(canvas.height/canvas.width,.88),age)
    gl.uniform4f(u.sky,canvas.width/canvas.height,canvas.height*1.12,q.kind===2||q.kind===6?1:0,age<0?q.flight:0)
    gl.uniform1f(u.intensity,q.opacity*(q.kind===6?1.76:1.4))
    gl.uniform1f(u.mainShell,q.kind===6?1:0)
    const setup=(stride,offset)=>{
     bind(attr.motion,4,stride,offset);bind(attr.tint,4,stride,offset+16);bind(attr.detail,2,stride,offset+32)
    }
    if(age>=0){
     setup(40,1280);gl.uniform1f(u.line,1);gl.drawArrays(gl.LINES,0,2*q.stars.length)
     setup(80,1280)
    }else setup(40,0)
    gl.uniform1f(u.line,0);gl.drawArrays(gl.POINTS,0,age<0?32:q.stars.length)
   }
   for(const name in attr)gl.disableVertexAttribArray(attr[name])
   for(const cloud of [letters,words]){
    if(!cloud)continue
    gl.useProgram(greeting.p)
    gl.bindBuffer(gl.ARRAY_BUFFER,points)
    gl.bufferData(gl.ARRAY_BUFFER,cloud,gl.DYNAMIC_DRAW)
    bind(greeting.attr.point,4,0,0)
    if(cloud===words)gl.uniform3f(greeting.uniform.shade,.16,.73,1.)
    else gl.uniform3f(greeting.uniform.shade,1.,.56,.13)
    gl.uniform2f(greeting.uniform.resolution,canvas.width,canvas.height)
    gl.drawArrays(gl.POINTS,0,cloud.length/4)
    gl.disableVertexAttribArray(greeting.attr.point)
   }
   gl.disable(gl.SCISSOR_TEST);gl.disable(gl.BLEND);gl.bindFramebuffer(gl.FRAMEBUFFER,null)
   paint(scene,t%10000)
  }
  return {canvas,size,draw}
 }catch(e){return null}
}
