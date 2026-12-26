import {Mesh,multiply} from './render.js?v=100';
import {makeMaterialPixels} from './real-textures.js?v=real101';
import * as s from './real-shaders.js?v=105';

const identity=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1];
const unit=v=>{const length=Math.hypot(...v)||1;return v.map(x=>x/length)};
const dot=(a,b)=>a.reduce((total,x,i)=>total+x*b[i],0);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const sun=unit([-.58,.43,.69]);
const theme={forest:0,highland:1,quarry:2,mud:3,cones:4};

export const presets={
  phone:{scale:1.35,maxPixels:710000,shadow:640,shadowRate:4,range:42,mirror:.35,mirrorRate:4},
  high:{scale:1.85,maxPixels:1500000,shadow:1024,shadowRate:2,range:58,mirror:.55,mirrorRate:2},
};

function camera(eye,target,up){
  const back=unit(eye.map((x,i)=>x-target[i]));
  const right=unit(cross(up,back));
  const vertical=cross(back,right);
  const view=[right[0],vertical[0],back[0],0,right[1],vertical[1],back[1],0,
    right[2],vertical[2],back[2],0,-dot(right,eye),-dot(vertical,eye),-dot(back,eye),1];
  return {view,right,up:vertical,back};
}
function perspective(eye,target,fov,aspect,up){
  const cam=camera(eye,target,up);
  const y=Math.tan(fov/2), x=y*aspect;
  const near=.09, far=1000;
  const projection=[1/x,0,0,0,0,1/y,0,0,0,0,(far+near)/(near-far),-1,0,0,2*far*near/(near-far),0];
  return {...cam,vp:multiply(projection,cam.view),spread:[x,y],eye};
}
function lightMatrix(center,range,size){
  const pixel=range*2/size;
  const focus=center.map(x=>Math.round(x/pixel)*pixel);
  const eye=focus.map((x,i)=>x+sun[i]*112);
  const light=camera(eye,focus,[0,1,0]);
  const far=240;
  const projection=[1/range,0,0,0,0,1/range,0,0,0,0,-2/far,0,0,0,-1,1];
  return multiply(projection,light.view);
}
function frustum(matrix){
  return [0,1,2].flatMap(axis=>[-1,1].map(sign=>{
    const p=[0,4,8,12].map(offset=>matrix[offset+3]+sign*matrix[offset+axis]);
    const norm=Math.hypot(p[0],p[1],p[2])||1;
    return p.map(x=>x/norm);
  }));
}
function visible(part,planes){
  if(!part.center) return true;
  const [x,y,z]=part.center;
  return planes.every(p=>p[0]*x+p[1]*y+p[2]*z+p[3]>=-part.radius);
}

function program(gl,vertex,fragment){
  const shaders=[];
  for(const [type,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
    const shader=gl.createShader(type);
    gl.shaderSource(shader,source);
    gl.compileShader(shader);
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
    shaders.push(shader);
  }
  const id=gl.createProgram();
  shaders.forEach(shader=>gl.attachShader(id,shader));
  gl.bindAttribLocation(id,0,'position');
  gl.bindAttribLocation(id,1,'normal');
  gl.bindAttribLocation(id,2,'color');
  gl.linkProgram(id);
  if(!gl.getProgramParameter(id,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(id));
  shaders.forEach(shader=>gl.deleteShader(shader));
  const uniforms={}, attributes={};
  for(let i=0;i<gl.getProgramParameter(id,gl.ACTIVE_UNIFORMS);i++){
    const {name}=gl.getActiveUniform(id,i);
    uniforms[name]=gl.getUniformLocation(id,name);
  }
  for(let i=0;i<gl.getProgramParameter(id,gl.ACTIVE_ATTRIBUTES);i++){
    const {name}=gl.getActiveAttrib(id,i);
    attributes[name]=gl.getAttribLocation(id,name);
  }
  return {id,uniforms,attributes};
}

export class RealRenderer {
  constructor(host){
    this.canvas=document.createElement('canvas');
    host.append(this.canvas);
    const gl=this.gl=this.canvas.getContext('webgl',{alpha:false,antialias:false});
    if(!gl){this.canvas.remove();throw Error('WebGL is unavailable.')}
    try{
      this.shaders={
        sky:program(gl,s.screenVertex,s.skyFragment),
        depth:program(gl,s.shadowVertex,s.shadowFragment),
        surface:program(gl,s.surfaceVertex,s.surfaceFragment),
        bloom:program(gl,s.screenVertex,s.bloomFragment),
        composite:program(gl,s.screenVertex,s.compositeFragment),
      };
      this.tile=this.texture(256,256,makeMaterialPixels(256),gl.LINEAR_MIPMAP_LINEAR,true);
      gl.generateMipmap(gl.TEXTURE_2D);
      this.neutral=this.texture(1,1,new Uint8Array([0,0,0,255]),gl.NEAREST);
      this.screen=gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER,this.screen);
      gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
      this.targets={};
      this.calls=[];
      this.frame=0;
      this.phoneScale=1;
      this.averageFrame=0;
      this.lastFrameTime=null;
      this.preset='phone';
      this.attributes=new Set();
    }catch(error){
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      this.canvas.remove();
      throw error;
    }
  }
  validate(){
    this.target('scene',8,8,true);
    this.target('shadow',8,8,true,this.gl.NEAREST);
    this.target('mirror',8,8,true);
    this.open(null);
  }
  texture(width,height,data,filter,repeat=false){
    const gl=this.gl, texture=gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D,texture);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,width,height,0,gl.RGBA,gl.UNSIGNED_BYTE,data);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,filter);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,filter===gl.NEAREST?gl.NEAREST:gl.LINEAR);
    const wrap=repeat?gl.REPEAT:gl.CLAMP_TO_EDGE;
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,wrap);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,wrap);
    return texture;
  }
  target(key,width,height,depth=false,filter=this.gl.LINEAR){
    const gl=this.gl, old=this.targets[key];
    if(old&&old.width===width&&old.height===height) return old;
    if(old){
      gl.deleteTexture(old.texture);
      gl.deleteFramebuffer(old.buffer);
      if(old.depth) gl.deleteRenderbuffer(old.depth);
    }
    const buffer=gl.createFramebuffer(), texture=this.texture(width,height,null,filter);
    gl.bindFramebuffer(gl.FRAMEBUFFER,buffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,texture,0);
    let layer=null;
    if(depth){
      layer=gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER,layer);
      gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT16,width,height);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,layer);
    }
    if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE) throw Error('The graphics buffer could not start.');
    return this.targets[key]={buffer,texture,depth:layer,width,height};
  }
  upload(mesh,material=0){
    const gl=this.gl;
    const part=(data,center,radius)=>{
      const buffer=gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
      gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.STATIC_DRAW);
      return {buffer,count:data.length/9,center,radius};
    };
    if(material!==2) return {parts:[part(mesh.data)],material};
    const tiles=new Map();
    const data=mesh.data;
    for(let k=0;k<data.length;k+=27){
      const x=Math.floor((data[k]+data[k+9]+data[k+18])/105);
      const z=Math.floor((data[k+2]+data[k+11]+data[k+20])/105);
      const key=x+','+z;
      if(!tiles.has(key)) tiles.set(key,[]);
      const out=tiles.get(key);
      for(let j=0;j<27;j++) out.push(data[k+j]);
    }
    const parts=Array.from(tiles.values(),vertices=>{
      const low=[Infinity,Infinity,Infinity], high=[-Infinity,-Infinity,-Infinity];
      for(let k=0;k<vertices.length;k+=9) for(let i=0;i<3;i++){
        low[i]=Math.min(low[i],vertices[k+i]);
        high[i]=Math.max(high[i],vertices[k+i]);
      }
      return part(vertices,low.map((x,i)=>(x+high[i])*.5),Math.hypot(...low.map((x,i)=>high[i]-x))*.5);
    });
    return {parts,material};
  }
  dispose(mesh){if(mesh) for(const part of mesh.parts) this.gl.deleteBuffer(part.buffer)}
  setPreset(name){
    this.preset=Object.hasOwn(presets,name)?name:'phone';
    this.phoneScale=1;
    this.averageFrame=0;
    this.resetSceneCaches();
  }
  resetSceneCaches(){
    this.depthVP=null;
    this.reflectVP=null;
  }
  begin(eye,target,fov,sky,roll=0,stage={}){
    const p=presets[this.preset];
    const cw=Math.max(1,this.canvas.clientWidth),ch=Math.max(1,this.canvas.clientHeight);
    const now=performance.now();
    const dt=now-(this.lastFrameTime??now);
    this.lastFrameTime=now;
    if(this.preset==='phone'&&stage.focus&&dt>=4&&dt<180){
      this.averageFrame=this.averageFrame?this.averageFrame*.94+dt*.06:dt;
      if(this.frame%90===0){
        if(this.averageFrame>27) this.phoneScale=Math.max(.77,this.phoneScale-.075);
        else if(this.averageFrame<18.4) this.phoneScale=Math.min(1,this.phoneScale+.05);
      }
    }
    const scale=Math.min(p.scale,Math.max(1,globalThis.devicePixelRatio??1),Math.sqrt(p.maxPixels/(cw*ch)))*
      (this.preset==='phone'?this.phoneScale:1);
    const width=Math.max(1,Math.round(cw*scale)),height=Math.max(1,Math.round(ch*scale));
    if(this.canvas.width!==width||this.canvas.height!==height){
      this.canvas.width=width;
      this.canvas.height=height;
      this.reflectVP=null;
    }
    this.view=perspective(eye,target,fov,width/height,[Math.sin(roll),Math.cos(roll),0]);
    this.horizon=sky.map(c=>Math.pow(c,1.55));
    this.garage=!stage.focus;
    this.stage=stage;
    this.calls.length=0;
    this.time=performance.now()*.001;
    this.frame++;
  }
  draw(mesh,model=identity){if(mesh) this.calls.push({mesh,model})}
  open(target){
    const gl=this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER,target?.buffer??null);
    gl.viewport(0,0,target?.width??this.canvas.width,target?.height??this.canvas.height);
  }
  use(program){
    this.gl.useProgram(program.id);
    this.active=program;
  }
  uniform(name,method,value){
    const location=this.active.uniforms[name];
    if(location==null) return;
    if(method==='uniformMatrix4fv') this.gl[method](location,false,value);
    else this.gl[method](location,value);
  }
  useTexture(name,unit,texture){
    const gl=this.gl;
    gl.activeTexture(gl.TEXTURE0+unit);
    gl.bindTexture(gl.TEXTURE_2D,texture);
    this.uniform(name,'uniform1i',unit);
  }
  bind(buffer,layout,stride){
    const gl=this.gl, used=new Set();
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    for(const [name,count,offset] of layout){
      const index=this.active.attributes[name];
      if(index===undefined) continue;
      used.add(index);
      gl.enableVertexAttribArray(index);
      gl.vertexAttribPointer(index,count,gl.FLOAT,false,stride,offset);
    }
    for(const index of this.attributes) if(!used.has(index)) gl.disableVertexAttribArray(index);
    this.attributes=used;
  }
  fullscreen(){
    const gl=this.gl;
    gl.disable(gl.DEPTH_TEST);
    this.bind(this.screen,[['position',2,0]],8);
    gl.drawArrays(gl.TRIANGLES,0,3);
  }
  geometry(vp,select=()=>true){
    const gl=this.gl, planes=frustum(vp);
    this.uniform('vp','uniformMatrix4fv',vp);
    for(const {mesh,model} of this.calls){
      if(!select(mesh.material)) continue;
      this.uniform('model','uniformMatrix4fv',model);
      this.uniform('material','uniform1i',mesh.material);
      for(const part of mesh.parts){
        if(!visible(part,planes)) continue;
        this.bind(part.buffer,[['position',3,0],['normal',3,12],['color',3,24]],36);
        gl.drawArrays(gl.TRIANGLES,0,part.count);
      }
    }
  }
  sky(view){
    this.use(this.shaders.sky);
    for(const name of ['right','up','back']) this.uniform(name,'uniform3fv',view[name]);
    this.uniform('spread','uniform2fv',view.spread);
    this.uniform('sun','uniform3fv',sun);
    this.uniform('garage','uniform1f',Number(this.garage));
    this.uniform('horizon','uniform3fv',this.horizon);
    this.useTexture('noiseMap',0,this.tile);
    this.fullscreen();
  }
  scene(target,view,clip=-999,reflect=false){
    const gl=this.gl;
    this.open(target);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    this.sky(view);
    gl.enable(gl.DEPTH_TEST);
    this.use(this.shaders.surface);
    this.uniform('eye','uniform3fv',view.eye);
    this.uniform('contact','uniform3fv',this.stage.focus??[0,-1000,0]);
    this.uniform('sun','uniform3fv',sun);
    this.uniform('horizon','uniform3fv',this.horizon);
    this.uniform('trackSurface','uniform1i',theme[this.stage.course]??0);
    this.uniform('roadColour','uniform3fv',this.stage.road??[.5,.5,.5]);
    this.uniform('time','uniform1f',this.time);
    this.uniform('garage','uniform1f',Number(this.garage));
    this.uniform('clipHeight','uniform1f',clip);
    this.uniform('lightVP','uniformMatrix4fv',this.depthVP??identity);
    this.uniform('mirrorVP','uniformMatrix4fv',this.reflectVP??identity);
    this.uniform('shadowTexel','uniform1f',1/(this.targets.shadow?.width??1));
    this.uniform('shadowEnabled','uniform1f',Number(!this.garage&&!!this.depthVP));
    this.uniform('reflectionEnabled','uniform1f',Number(!reflect&&!!this.reflectVP));
    this.useTexture('materialMap',0,this.tile);
    this.useTexture('shadowMap',1,this.targets.shadow?.texture??this.neutral);
    this.useTexture('mirror',2,!reflect&&this.reflectVP?this.targets.mirror.texture:this.neutral);
    this.geometry(view.vp,id=>!reflect||id!==3&&id!==4);
  }
  blur(source,target,direction,extract){
    this.open(target);
    this.use(this.shaders.bloom);
    this.useTexture('source',0,source.texture);
    this.uniform('stepUV','uniform2fv',direction);
    this.uniform('extract','uniform1f',Number(extract));
    this.fullscreen();
  }
  end(){
    const gl=this.gl, p=presets[this.preset], {width,height}=this.canvas;
    const scene=this.target('scene',width,height,true);
    if(!this.garage&&(!this.depthVP||this.frame%p.shadowRate===0)){
      const shadow=this.target('shadow',p.shadow,p.shadow,true,gl.NEAREST);
      this.depthVP=lightMatrix(this.stage.focus,p.range,p.shadow);
      this.open(shadow);
      gl.enable(gl.DEPTH_TEST);
      gl.clearColor(1,1,1,1);
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      this.use(this.shaders.depth);
      this.geometry(this.depthVP,id=>id!==1&&id!==3&&id!==4&&id!==6);
    }
    const water=this.stage.water;
    if(!water||this.garage||Math.hypot(water.x-this.view.eye[0],water.z-this.view.eye[2])>72){
      this.reflectVP=null;
    }else if(!this.reflectVP||this.frame%p.mirrorRate===0){
      const mirror=this.target('mirror',Math.max(1,Math.round(width*p.mirror)),
        Math.max(1,Math.round(height*p.mirror)),true);
      const reflectedEye=[this.view.eye[0],2*water.y-this.view.eye[1],this.view.eye[2]];
      const reflectedAt=reflectedEye.map((x,i)=>x-this.view.back[i]*(i===1?-1:1));
      const reflectedUp=[this.view.up[0],-this.view.up[1],this.view.up[2]];
      const mirrorView=perspective(reflectedEye,reflectedAt,2*Math.atan(this.view.spread[1]),width/height,reflectedUp);
      this.reflectVP=mirrorView.vp;
      this.scene(mirror,mirrorView,water.y+.025,true);
    }
    this.scene(scene,this.view);
    const bw=Math.max(1,Math.round(width*.32)),bh=Math.max(1,Math.round(height*.32));
    const a=this.target('bloom-a',bw,bh),b=this.target('bloom-b',bw,bh);
    this.blur(scene,a,[1.25/bw,0],true);
    this.blur(a,b,[0,1.25/bh],false);
    this.open(null);
    this.use(this.shaders.composite);
    this.useTexture('scene',0,scene.texture);
    this.useTexture('glow',1,b.texture);
    this.fullscreen();
  }
}

export function makeTrackWater(track,circuit){
  if(track.id!=='forest'&&track.id!=='mud') return null;
  const wetland=track.id==='mud', candidates=[];
  for(const p of circuit.points.filter(p=>p.s>18&&p.s<(wetland?220:100))){
    for(const side of [-1,1]){
      const x=p.x+p.dz*side*12.5,z=p.z-p.dx*side*12.5;
      const distances=circuit.points.map(q=>Math.hypot(q.x-x,q.z-z));
      if(Math.min(...distances)<10.5) continue;
      if(circuit.obstacles.some(o=>Math.hypot(o.x-x,o.z-z)<o.radius+5.6)) continue;
      const heights=Array.from({length:12},(_,i)=>track.height(x+5.7*Math.cos(i*Math.PI/6),z+5.7*Math.sin(i*Math.PI/6)));
      const range=Math.max(...heights)-Math.min(...heights);
      candidates.push({x,z,range,score:range+p.s*.004,heights});
    }
  }
  const best=candidates.sort((a,b)=>a.score-b.score)[0];
  if(!best) return null;
  const {x,z}=best;
  const y=Math.max(track.height(x,z),...best.heights)+.16;
  const surface=new Mesh(), bank=new Mesh();
  function ring(i,radius,at){
    const angle=i*Math.PI/16, r=radius*(1+(wetland?.16:.09)*Math.sin(angle*3)+.06*Math.cos(angle*5));
    const px=x+Math.cos(angle)*r*1.18,pz=z+Math.sin(angle)*r*.83;
    return [px,at??track.height(px,pz)+.018,pz];
  }
  for(let i=0;i<32;i++){
    const a=ring(i,4.8,y), b=ring(i+1,4.8,y);
    const inner=ring(i,3.6,y),next=ring(i+1,3.6,y);
    surface.quad(a,b,next,inner,0x293d31);
    surface.tri(inner,next,[x,y,z],0xab961d);
    const outer=ring(i,7.0), outerNext=ring(i+1,7.0);
    const middle=ring(i,5.65), middleNext=ring(i+1,5.65);
    middle[1]=(middle[1]+y)*.5;
    middleNext[1]=(middleNext[1]+y)*.5;
    bank.quad(outer,middle,middleNext,outerNext,0x586744,.90+.10*Math.sin(i*2));
    bank.quad(middle,a,b,middleNext,0x615641,.91+.08*Math.cos(i));
    if(i%5===0){
      const stone=ring(i,5.74), size=.095+.045*(i%3);
      bank.ellipsoid(stone[0],(stone[1]+y)*.5,stone[2],size*1.6,size*.55,size*.92,0x716e5c,6,3);
    }
  }
  return {x,y,z,surface,bank};
}
