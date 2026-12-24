import {Mesh, mix, clamp} from './render.js?v=090';

const bumpOrigin={x:-36.04,z:-93.56,dx:-.988,dz:.153};
function woodlandTakeoff(ax,az,bx,bz){
  const {x,z,dx,dz}=bumpOrigin;
  const from=(ax-x)*dx+(az-z)*dz;
  const to=(bx-x)*dx+(bz-z)*dz;
  if(from>=0||to<0) return false;
  const fraction=-from/(to-from);
  const across=(mix(ax,bx,fraction)-x)*dz-(mix(az,bz,fraction)-z)*dx;
  return Math.abs(across)<=4.2;
}
function woodlandHeight(x,z){
  const base=4*Math.sin(x/42-z/61)+2.8*Math.cos(z/26);
  const dx=x-bumpOrigin.x,dz=z-bumpOrigin.z;
  const along=dx*bumpOrigin.dx+dz*bumpOrigin.dz;
  const across=Math.abs(dx*bumpOrigin.dz-dz*bumpOrigin.dx);
  if(along< -8||along>7||across>7) return base;
  const progress=along<0?(along+8)/8:1-along/7;
  return base+.82*Math.sin(progress*Math.PI/2)**2*(1-clamp((across-4.5)/2.5,0,1));
}
export const tracks = [
  {id:'forest',name:'Woodland Run',surface:'Gravel',note:'Link the gravel bends through the pines.',width:9,grip:.76,road:0x9a8066,ground:0x4e603a,sky:0x98b7c2,seed:21,shape:[[0,-94],[-55,-88],[-95,-50],[-78,-13],[-99,29],[-51,86],[-19,62],[29,68],[72,43],[93,-7],[63,-34],[75,-79]],height:woodlandHeight,takeoff:woodlandTakeoff},
  {id:'highland',name:'Highland Circuit',scoreId:'highland-v2',surface:'Tarmac',note:'Supermoto tarmac with chicanes, a tight hairpin and one short rise.',width:10,grip:1,road:0x424850,ground:0x647849,sky:0xa9c7da,seed:9,shape:[[0,-100],[-44,-98],[-68,-81],[-60,-60],[-87,-43],[-105,-12],[-83,12],[-105,38],[-87,65],[-45,87],[3,85],[41,62],[80,68],[105,49],[100,32],[81,29],[51,38],[27,15],[46,-10],[30,-37],[55,-64],[39,-91]],height:(x,z)=>.21*Math.sin(x/42)+2.15*smoothRise(Math.hypot(x+81,z-44)/43)},
  {id:'quarry',name:'The Quarry',scoreId:'quarry-v2',surface:'Dirt',note:'Rock-cut switchbacks, steep climbs and three jump crests.',width:10,grip:.69,road:0xaa7450,ground:0x86694d,sky:0xd8beb0,seed:64,shape:[[0,-104],[-58,-84],[-102,-37],[-81,2],[-104,49],[-58,87],[-2,80],[35,33],[4,8],[18,-19],[66,-4],[101,-39],[84,-86]],height:quarryHeight,takeoff:quarryTakeoff,launchBoost:.15},
  {id:'mud',name:'Mud Valley',surface:'Mud',note:'Deep ruts and slippery turns on a lowland loop.',width:9,grip:.54,road:0x584237,ground:0x596540,sky:0xaebbb1,seed:47,shape:[[0,-79],[-51,-77],[-69,-36],[-91,-7],[-65,39],[-16,32],[5,70],[52,79],[81,46],[65,12],[82,-22],[39,-38],[36,-74]],height:(x,z)=>2*Math.sin(x/26)+2.6*Math.cos(z/25)+1.3*Math.sin((x-z)/16)},
  {id:'cones',name:'Cone Challenge Beta',scoreId:'cones-v2',surface:'Tarmac',note:'Follow the 20 paired cone gates through a flat tarmac slalom.',width:11,grip:1,road:0x414650,ground:0x555a60,sky:0xabc4d5,seed:32,shape:[[0,-34],[-37,-32],[-54,-16],[-52,17],[-34,35],[0,36],[35,35],[53,15],[52,-17],[33,-34]],height:()=>0},
];

function spline(a,b,c,d,t) {
  return b+.5*t*((c-a)+t*((2*a-5*b+4*c-d)+t*(-a+3*b-3*c+d)));
}
function point(t,shape) {
  const n=shape.length, i=Math.floor(t), k=t-i;
  return [0,1].map(axis=>spline(...[-1,0,1,2].map(j=>shape[(i+j+n)%n][axis]),k));
}
function smoothRise(distance){
  return Math.max(0,1-distance*distance)**2;
}
const quarryTrack=tracks.find(track=>track.id==='quarry');
const quarryJumps=[.44,4.58,9.56].map(t=>{
  const [x,z]=point(t,quarryTrack.shape), [nextX,nextZ]=point(t+.006,quarryTrack.shape);
  const magnitude=Math.hypot(nextX-x,nextZ-z);
  return {x,z,dx:(nextX-x)/magnitude,dz:(nextZ-z)/magnitude};
});
function quarryHeight(x,z){
  let height=7*Math.sin(x/31)+5*Math.cos(z/28)+2.8*Math.sin((x+z)/15);
  for(const jump of quarryJumps){
    const dx=x-jump.x, dz=z-jump.z;
    const along=dx*jump.dx+dz*jump.dz, across=Math.abs(dx*jump.dz-dz*jump.dx);
    if(along< -9||along>8||across>8) continue;
    const ramp=along<0?(along+9)/9:1-along/8;
    height+=1.55*Math.sin(ramp*Math.PI/2)**2*(1-clamp((across-4.9)/3.1,0,1));
  }
  return height;
}
function quarryTakeoff(ax,az,bx,bz){
  return quarryJumps.some(({x,z,dx,dz})=>{
    const from=(ax-x)*dx+(az-z)*dz, to=(bx-x)*dx+(bz-z)*dz;
    if(from>=0||to<0) return false;
    const t=-from/(to-from);
    return Math.abs((mix(ax,bx,t)-x)*dz-(mix(az,bz,t)-z)*dx)<=4.7;
  });
}
export function nearest(points,x,z) {
  let index=0, distance=Infinity;
  for(let i=0;i<points.length;i++) {
    const p=points[i], d=(x-p.x)**2+(z-p.z)**2;
    if(d<distance){distance=d;index=i}
  }
  const near=points[index], next=points[(index+1)%points.length], prev=points[(index+points.length-1)%points.length];
  const ahead=(x-near.x)*near.dx+(z-near.z)*near.dz>=0;
  const a=ahead?near:prev, b=ahead?next:near, dx=b.x-a.x, dz=b.z-a.z;
  const t=clamp(((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz),0,1);
  return {index, distance:Math.hypot(x-a.x-dx*t,z-a.z-dz*t),near,progress:a.s+Math.hypot(dx,dz)*t};
}
export function makeTrack(track) {
  let seed=track.seed, length=0;
  const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  const samples=track.shape.length*21;
  const points=Array.from({length:samples},(_,i)=>{
    const t=i/21,[x,z]=point(t,track.shape),[nx,nz]=point(t+.006,track.shape);
    const norm=Math.hypot(nx-x,nz-z);
    return {x,z,dx:(nx-x)/norm,dz:(nz-z)/norm,s:0};
  });
  for(let i=0;i<samples;i++){
    const a=points[i], b=points[(i+1)%samples];
    a.s=length; length+=Math.hypot(a.x-b.x,a.z-b.z);
  }
  const cones=track.id==='cones';
  const count=cones?21:8;
  const centers=Array.from({length:count},(_,k)=>points.find(p=>p.s>=length*k/count));
  const gates=cones?centers.map((p,i)=>{
    if(i===0) return p;
    const side=i%2?1:-1;
    return {...p,x:p.x+p.dz*side*1.5,z:p.z-p.dx*side*1.5,width:3.65,base:p};
  }):centers;
  const mesh=new Mesh(), obstacles=[], spectators=[];
  const y=track.height;
  for(let x=-360;x<360;x+=4) for(let z=-360;z<360;z+=4) {
    const shade=.95+rand()*.04+.11*Math.sin(x/15)*Math.cos(z/18);
    const nearJump=track.id==='quarry'&&quarryJumps.some(jump=>Math.hypot(x-jump.x,z-jump.z)<17);
    const step=nearJump||x>=-48&&x<=-24&&z>=-104&&z<=-84?1:4;
    const ground=cones&&(Math.abs(x)>76||Math.abs(z)>60)?0x566d44:track.ground;
    for(let a=x;a<x+4;a+=step) for(let b=z;b<z+4;b+=step){
      mesh.quad([a,y(a,b),b],[a,y(a,b+step),b+step],[a+step,y(a+step,b+step),b+step],[a+step,y(a+step,b),b],ground,shade);
    }
  }
  for(let i=0;i<22;i++){
    const bearing=i*Math.PI/11;
    const distance=400+rand()*95, radius=80+rand()*94;
    const summit=28+rand()*83, phase=rand()*Math.PI*2;
    const x=Math.sin(bearing)*distance, z=Math.cos(bearing)*distance;
    const ridge=(ring,j)=>{
      const a=j*Math.PI/12, t=ring/7;
      const outer=radius*(1+.13*Math.sin(a*3+phase)+.08*Math.cos(a*7));
      const h=(1-t)**1.37*summit;
      const folds=Math.sin(a*5+phase)*Math.sin(t*Math.PI)*summit*.16;
      return [x+Math.cos(a)*outer*t + (1-t)*radius*.19,-12+h+folds,z+Math.sin(a)*outer*t*.78];
    };
    for(let r=0;r<7;r++) for(let j=0;j<24;j++){
      const colour=0x607573, shade=.95+rand()*.10;
      const a=ridge(r,j), b=ridge(r+1,j), c=ridge(r+1,j+1), d=ridge(r,j+1);
      mesh.tri(a,c,b,colour,shade);
      if(r) mesh.tri(a,d,c,colour,shade);
    }
  }
  const edge=(p,offset,raise)=>{
    const x=p.x+p.dz*offset, z=p.z-p.dx*offset;
    return [x,y(x,z)+raise,z];
  };
  const strip=(a,b,l,r,h,colour,shade=1)=>mesh.quad(edge(a,l,h),edge(b,l,h),edge(b,r,h),edge(a,r,h),colour,shade);
  const half=track.width/2;
  for(let i=0;i<samples;i++){
    const a=points[i],b=points[(i+1)%samples];
    for(let j=0;j<8;j++) strip(a,b,mix(-half,half,j/8),mix(-half,half,(j+1)/8),.15,track.road,.97+rand()*.05);
    for(const sign of [-1,1]) {
      const edgeOffset=half*sign;
      strip(a,b,edgeOffset+sign*.06,edgeOffset+sign*.65,.128,0x786d50,.89+rand()*.19);
      rand(); // Preserve the original layout and obstacle random sequence.
      if(track.surface==='Tarmac') strip(a,b,edgeOffset-sign*.36,edgeOffset-sign*.23,.165,0xe3e3d7);

    }
    if(i===0||i===samples-1){
      const center=i===0?{...a,x:mix(a.x,b.x,.25),z:mix(a.z,b.z,.25)}:{...b,x:mix(a.x,b.x,.75),z:mix(a.z,b.z,.75)};
      for(let k=0;k<18;k++) strip(i===0?a:center,i===0?center:b,mix(-half,half,k/18),mix(-half,half,(k+1)/18),.24,(k+i)%2===0?0xf0f3f4:0x20232a);
    }
  }
  for(let i=0;i<(cones?0:3950);i++){
    const x=(rand()-.5)*650,z=(rand()-.5)*650, dist=nearest(points,x,z).distance;
    if(dist<half+2 || (dist>92&&rand()<.69)) continue;
    const base=y(x,z);
    if(rand()<(track.id==='quarry'?.85:track.id==='highland'?.55:.19)){
      const rawSize=.25+rand()**3*3.3;
      const size=Math.min(rawSize,dist-half-1);
      obstacles.push({x,z,radius:size*.88});
      mesh.ellipsoid(x,base-.1,z,size,size*.73,size*.8,0x8c8b79,7,3);
    } else {
      const size=2.9+rand()*10;
      obstacles.push({x,z,radius:size*.045});
      mesh.cylinder([x,base,z],[x,base+size*.75,z],size*.045,size*.02,0x514333,6);
      for(let tier=0;tier<3;tier++){
        const green=[0x314a36,0x385743,0x476444][Math.floor(rand()*3)];
        mesh.cylinder([x,base+size*(.24+tier*.18),z],[x,base+size*(.68+tier*.16),z],size*(.235-tier*.051),0,green,7);
      }
    }
  }
  for(let i=0;i<samples;i+=7){
    for(const side of [-1,1]){
      const p=points[i], [x,ground,z]=edge(p,side*(half+.65),0);
      mesh.box(x,ground+.42,z,.14,.84,.14,0xe3dcd0);
      mesh.box(x,ground+.71,z,.16,.14,.16,side<0?0xd53838:0xffbf54);
    }
  }
  for(let i=0;i<gates.length;i++){
    const p=gates[i], yaw=Math.atan2(p.dx,p.dz);
    if(cones&&i>0){
      const ahead={...p,x:p.x+p.dx*.35,z:p.z+p.dz*.35};
      strip(p,ahead,-p.width/2,p.width/2,.23,0x69adfb);
      const arrow=(side,forward)=>edge({...p,x:p.x+p.dx*forward,z:p.z+p.dz*forward},side,.231);
      mesh.tri(arrow(-.55,-2.5),arrow(.55,-2.5),arrow(0,-1.35),0xffdd59);
      continue;
    }
    if(i>0){
      const ahead={...p,x:p.x+p.dx*.22,z:p.z+p.dz*.22};
      for(let j=0;j<7;j++){
        strip(p,ahead,mix(-half,half,j/7),mix(-half,half,(j+.55)/7),.23,0x69adfb);
      }
    }
    for(const sign of [-1,1]){
      const [x,base,z]=edge(p,sign*(half+.65),0);
      obstacles.push({x,z,radius:.19});
      mesh.box(x,base+(i===0?2.05:1.05),z,.27,i===0?4.1:2.1,.27,0x183f91,yaw);
      mesh.box(x,base+1.5,z,.32,.25,.32,i===0?0xf1f3f8:0x53a6ff,yaw);
    }
    if(i===0) mesh.box(p.x,y(p.x,p.z)+4.06,p.z,track.width+1.56,.57,.3,0x1f62cc,yaw);
  }
  for(const offset of track.id==='forest'?[-half-.55,half+.55]:[]){
    const p=points[10], [x,h,z]=edge(p,offset,0), yaw=Math.atan2(p.dx,p.dz);
    mesh.box(x,h+.58,z,.08,1.16,.08,0x544a26,yaw);
    mesh.box(x,h+1.05,z,.56,.37,.09,0xe9aa39,yaw);
  }
  if(track.id==='forest') dressWoodland(mesh,points,gates,obstacles,edge,rand,half,y);
  if(cones){
    for(let i=0;i<100;i++){
      const x=(rand()-.5)*350,z=(rand()-.5)*290;
      if(Math.abs(x)<81&&Math.abs(z)<66) continue;
      const size=3.7+rand()*6;
      mesh.cylinder([x,0,z],[x,size*.76,z],size*.05,size*.022,0x544a3c,6);
      mesh.ellipsoid(x,size*.73,z,size*.23,size*.36,size*.22,0x536f48,7,4);
    }
    for(const side of [-1,1]){
      for(let row=0;row<3;row++){
        mesh.box(0,.25+row*.36,side*(54+row*.95),20,.49+row*.72,.97,0x7b8590);
        mesh.box(0,.53+row*.72,side*(54+row*.95),20,.12,.8,row%2?0xc0c9ce:0x375f7d);
      }
      mesh.box(12,1.35,side*59,5.4,2.7,4.2,0x607386);
      mesh.box(12,2.82,side*59,5.75,.25,4.55,0xd9e1e4);
    }
  }
  for(const [i,p] of gates.entries()){
    for(const side of [-1,1]){
      let count=0;
      for(const [along,back] of [[-1.6,2.8],[0,3],[1.6,2.65],[-1.5,4.3],[1.2,4.7],[0,5.55],[2.5,5.4],[-3.25,3.65],[3.45,3.7],[-2.8,6.2],[2.6,6.9],[0,7.1],[-.75,2.05],[.75,2.1]]){
        const [x,,z]=edge(p,side*(half+back),0);
        const px=x+p.dx*along, pz=z+p.dz*along;
        if(obstacles.some(o=>Math.hypot(px-o.x,pz-o.z)<o.radius+.34)) continue;
        if(nearest(points,px,pz).distance<half+1.75) continue;
        if(spectators.some(person=>Math.hypot(px-person.x,pz-person.z)<.74)) continue;
        spectators.push({x:px,z:pz,dx:p.dz*side,dz:-p.dx*side,yaw:Math.atan2(-p.dz*side,p.dx*side),seed:i+count*.7,outfit:(i*3+count+(side>0?2:0))%6});
        if(++count===3) break;
      }
    }
  }
  return {mesh,points,gates,length,obstacles,spectators};
}


const letterPixels={
  W:[5,5,7,7,5], O:[7,5,5,5,7], L:[4,4,4,4,7],
  A:[2,5,7,5,5], N:[5,7,7,7,5], D:[6,5,5,5,6],
  '1':[2,6,2,2,7], '2':[6,1,7,4,7], '3':[6,1,3,1,6], '4':[5,5,7,1,1],
  '5':[7,4,6,1,6], '6':[3,4,7,5,7], '7':[7,1,2,2,2]
};
function signText(mesh,text,x,y,z,yaw,pixel){
  const dx=Math.cos(yaw),dz=-Math.sin(yaw);
  for(const [i,char] of [...text].entries()){
    for(const [row,bits] of letterPixels[char].entries()) for(let col=0;col<3;col++){
      if(!(bits&(4>>col))) continue;
      const offset=((text.length*4-2)/2-i*4-col)*pixel;
      mesh.box(x+dx*offset,y+(2-row)*pixel,z+dz*offset,pixel*.99,pixel*.99,.02,0xf7faff,yaw);
    }
  }
}
function dressWoodland(mesh,points,gates,obstacles,edge,rand,half,height){
  const start=gates[0], yaw=Math.atan2(start.dx,start.dz);
  signText(mesh,'WOODLAND',start.x-start.dx*.164,height(start.x,start.z)+4.06,start.z-start.dz*.164,yaw,.088);
  for(const [i,p] of gates.entries()){
    if(!i) continue;
    const [x,h,z]=edge(p,half+.65,0);
    const gateYaw=Math.atan2(p.dx,p.dz);
    mesh.box(x,h+2.17,z,.64,.58,.15,0x173452,gateYaw);
    signText(mesh,String(i),x-p.dx*.084,h+2.17,z-p.dz*.084,gateYaw,.075);
  }
  for(let i=0;i<points.length;i++){
    const p=points[i];
    for(let j=0;j<10;j++){
      const side=j%2?1:-1;
      const [x,y,z]=edge(p,side*(half+1.05+rand()*11),0);
      const size=.13+rand()*.34;
      const grass=rand()<.30?0xa18e59:0x6c7a48;
      const angle=rand()*Math.PI;
      for(const a of [angle,angle+1.57]){
        const dx=Math.cos(a)*size*.41,dz=Math.sin(a)*size*.41;
        mesh.tri([x-dx,y,z-dz],[x+dx,y,z+dz],[x+dx*.5,y+size,z+dz*.5],grass,.88+rand()*.23);
      }
    }
  }
  const p=points[5], [x,y,z]=edge(p,half+4.1,0), yawShed=Math.atan2(p.dx,p.dz);
  mesh.box(x,y+1.12,z,3.5,2.5,4.6,0x62513a,yawShed);
  mesh.box(x,y+2.39,z,3.85,.23,4.95,0x333b34,yawShed);
  const dx=Math.cos(yawShed),dz=-Math.sin(yawShed);
  mesh.box(x-dx*1.77,y+1.09,z-dz*1.77,.075,1.82,1.05,0x44372a,yawShed);
  for(let u=-1.35;u<=1.35;u+=.90) for(let v=-1.9;v<=1.9;v+=.85){
    obstacles.push({x:x+dx*u+p.dx*v,z:z+dz*u+p.dz*v,radius:.57});
  }
}
