// Minimal WebGL renderer for the game's procedural meshes.
const IDENTITY = [1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1];
export const clamp = (x,a,b) => Math.min(b, Math.max(a,x));
export const mix = (a,b,t) => a + (b-a)*t;
export function multiply(a,b) {
  return Array.from({length:16},(_,i) => {
    const r = i%4, c = i-r;
    return a[r]*b[c]+a[4+r]*b[c+1]+a[8+r]*b[c+2]+a[12+r]*b[c+3];
  });
}
export function pose(x=0,y=0,z=0,yaw=0,pitch=0,roll=0) {
  const c=Math.cos(yaw), s=Math.sin(yaw), p=Math.cos(pitch), q=Math.sin(pitch), r=Math.cos(roll), t=Math.sin(roll);
  return [c*r+s*q*t,p*t,-s*r+c*q*t,0, -c*t+s*q*r,p*r,s*t+c*q*r,0, s*p,-q,c*p,0,x,y,z,1];
}
const unit = v => {const n=Math.hypot(...v)||1; return v.map(x=>x/n)};
const cross = (a,b) => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const dot = (a,b) => a.reduce((s,x,i)=>s+x*b[i],0);
export function colour(hex) {return [hex>>16&255,hex>>8&255,hex&255].map(x=>x/255)}
export class Mesh {
  data = [];
  tri(a,b,c,hex,shade=1) {
    const n=unit(cross(b.map((x,i)=>x-a[i]),c.map((x,i)=>x-a[i])));
    const rgb=colour(hex).map(x=>x*shade);
    for(const v of [a,b,c]) this.data.push(...v,...n,...rgb);
  }
  quad(a,b,c,d,hex,shade) {
    this.tri(a,b,c,hex,shade);
    this.tri(a,c,d,hex,shade);
  }
  box(x,y,z,w,h,l,hex,yaw=0) {
    const c=Math.cos(yaw),s=Math.sin(yaw);
    const v=[[-1,-1,-1],[1,-1,-1],[1,1,-1],[-1,1,-1],[-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]].map(([a,b,d])=>[x+a*w*c/2+d*l*s/2,y+b*h/2,z-a*w*s/2+d*l*c/2]);
    for(const f of [[0,3,2,1],[4,5,6,7],[0,4,7,3],[1,2,6,5],[3,7,6,2],[0,1,5,4]]) this.quad(...f.map(i=>v[i]),hex);
  }
  cylinder(a,b,r1,r2,hex,n=10) {
    const axis=unit(b.map((x,i)=>x-a[i]));
    const u=unit(cross(axis,Math.abs(axis[1])>.9?[1,0,0]:[0,1,0])), v=cross(axis,u);
    const point=(base,r,k)=>base.map((x,i)=>x+r*(u[i]*Math.cos(k*2*Math.PI/n)+v[i]*Math.sin(k*2*Math.PI/n)));
    for(let k=0;k<n;k++) {
      const p=point(a,r1,k),q=point(a,r1,k+1),r=point(b,r2,k+1),s=point(b,r2,k);
      this.quad(p,q,r,s,hex); this.tri(a,q,p,hex);
      if(r2) this.tri(b,s,r,hex);
    }
  }
  ellipsoid(x,y,z,rx,ry,rz,hex,n=12,rings=7) {
    const point=(j,k)=>{const lat=j*Math.PI/rings, lon=k*2*Math.PI/n; return [x+rx*Math.sin(lat)*Math.cos(lon),y+ry*Math.cos(lat),z+rz*Math.sin(lat)*Math.sin(lon)]};
    for(let j=0;j<rings;j++) for(let k=0;k<n;k++) this.quad(point(j,k),point(j,k+1),point(j+1,k+1),point(j+1,k),hex);
  }
}
export class Renderer {
  constructor(host) {
    this.canvas=document.createElement('canvas');
    host.append(this.canvas);
    const gl=this.gl=this.canvas.getContext('webgl',{alpha:true,antialias:true});
    if(!gl) throw Error('WebGL is unavailable. Try enabling hardware acceleration in your browser.');
    const shader=(type,source)=>{
      const s=gl.createShader(type); gl.shaderSource(s,source); gl.compileShader(s);
      if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s));
      return s;
    };
    const prog=gl.createProgram();
    gl.attachShader(prog,shader(gl.VERTEX_SHADER,`
      attribute vec3 position, normal, color;
      uniform mat4 model, vp;
      varying vec3 rgb; varying vec3 point;
      void main(){
        vec4 world=model*vec4(position,1.);
        point=world.xyz;
        vec3 n=mat3(model)*normal;
        float light=.57 + .49*max(0.,dot(n,normalize(vec3(-.45,.8,.35))));
        rgb=color*light;
        gl_Position=vp*world;
      }`));
    gl.attachShader(prog,shader(gl.FRAGMENT_SHADER,`
      precision highp float;
      uniform vec3 fog, eye;
      varying vec3 rgb; varying vec3 point;
      void main(){
        float d=distance(point,eye);
        vec3 grainCell=floor(point*47.);
        float grain=fract(sin(dot(grainCell,vec3(12.987,78.321,37.113)))*43758.5453);
        vec3 surface=rgb*(1.+(grain-.5)*.15*(1.-smoothstep(13.,72.,d)));
        gl_FragColor=vec4(mix(surface,fog,smoothstep(95.,610.,d)*.96),1.);
      }`));
    gl.linkProgram(prog);
    if(!gl.getProgramParameter(prog,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(prog));
    gl.useProgram(prog);
    this.uniform=Object.fromEntries(['model','vp','fog','eye'].map(n=>[n,gl.getUniformLocation(prog,n)]));
    this.attrs=['position','normal','color'].map(n=>gl.getAttribLocation(prog,n));
    for(const a of this.attrs) gl.enableVertexAttribArray(a);
    gl.enable(gl.DEPTH_TEST);
  }
  upload(mesh) {
    const gl=this.gl, buffer=gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(mesh.data),gl.STATIC_DRAW);
    return {buffer,count:mesh.data.length/9};
  }
  dispose(mesh) {if(mesh) this.gl.deleteBuffer(mesh.buffer)}
  begin(eye,target,fov,sky,roll=0) {
    const gl=this.gl, scale=Math.min(devicePixelRatio,1.5);
    const w=Math.max(1,Math.round(this.canvas.clientWidth*scale));
    const h=Math.max(1,Math.round(this.canvas.clientHeight*scale));
    if(this.canvas.width!==w||this.canvas.height!==h){this.canvas.width=w;this.canvas.height=h;gl.viewport(0,0,w,h)}
    const z=unit(eye.map((x,i)=>x-target[i])), x=unit(cross([Math.sin(roll),Math.cos(roll),0],z)), y=cross(z,x);
    const view=[x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-dot(x,eye),-dot(y,eye),-dot(z,eye),1];
    const f=1/Math.tan(fov/2), n=.085, far=920;
    const projection=[f*h/w,0,0,0,0,f,0,0,0,0,(far+n)/(n-far),-1,0,0,2*far*n/(n-far),0];
    gl.uniformMatrix4fv(this.uniform.vp,false,multiply(projection,view));
    gl.uniform3fv(this.uniform.eye,eye);
    gl.uniform3fv(this.uniform.fog,sky);
    gl.clearColor(...sky,0); gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  }
  draw(mesh,model=IDENTITY) {
    const gl=this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER,mesh.buffer);
    this.attrs.forEach((a,i)=>gl.vertexAttribPointer(a,3,gl.FLOAT,false,36,12*i));
    gl.uniformMatrix4fv(this.uniform.model,false,model);
    gl.drawArrays(gl.TRIANGLES,0,mesh.count);
  }
}
