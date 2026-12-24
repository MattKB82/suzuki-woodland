import {Mesh,pose} from './render.js?v=090';

export const CRASH_SECONDS=1.45;
const links=[
  [0,1,'jacket'],[1,2,'neck'],[0,3,'belt'],[0,6,'belt'],[3,6,'belt'],
  [3,4,'leg'],[4,5,'boot'],[6,7,'leg'],[7,8,'boot'],
  [1,9,'belt'],[1,12,'belt'],[9,12,'belt'],
  [9,10,'sleeve'],[10,11,'glove'],[12,13,'sleeve'],[13,14,'glove'],
  [3,9,null],[6,12,null],[3,12,null],[6,9,null],[0,2,null],
];

export function buildCrashRider(renderer,outfit){
  const pieces={};
  for(const [name,radius,top,colour] of [
    ['jacket',.174,.195,outfit.jacket],['neck',.095,.105,outfit.jacket],
    ['belt',.124,.108,outfit.trousers],['leg',.096,.074,outfit.trousers],['boot',.072,.056,0x252a31],
    ['sleeve',.086,.064,outfit.sleeves],['glove',.066,.047,0x252a31],
  ]){
    const mesh=new Mesh();
    mesh.cylinder([0,0,0],[0,1,0],radius,top,colour,8);
    pieces[name]=renderer.upload(mesh);
  }
  const helmet=new Mesh();
  helmet.ellipsoid(0,0,0,.145,.153,.17,outfit.helmet,10,6);
  helmet.ellipsoid(0,-.005,.115,.130,.068,.066,0x283c56,10,5);
  pieces.helmet=renderer.upload(helmet);
  return pieces;
}

export function startCrash(rider,seatY,speed,height){
  const side=rider.steer<0?-1:1;
  const c=Math.cos(rider.yaw), s=Math.sin(rider.yaw);
  const floor=height(rider.x,rider.z)+.19;
  const drift=Math.min(3.7,1.1+speed*.12);
  const forward=Math.min(3.3,.6+speed*.12);
  const points=[
    [0,.12,-.33],[0,.43,-.13],[0,.64,-.04],
    [-.13,.12,-.33],[-.18,-.14,.16],[-.19,.51-seatY,-.13],
    [.13,.12,-.33],[.18,-.14,.16],[.19,.51-seatY,-.13],
    [-.18,.42,-.14],[-.27,.26,-.03],[-.33,.24,.23],
    [.18,.42,-.14],[.27,.26,-.03],[.33,.24,.23],
  ].map(([x,y,z],i)=>({
    x:rider.x+c*x+s*z,y:floor+seatY+y,z:rider.z-s*x+c*z,
    vx:c*(side*drift+x*4)+s*forward,
    vy:(i===2?1.35:.9)+z*.7,
    vz:-s*(side*drift+x*4)+c*forward,
    radius:i===2?.153:.075,
  }));
  const rest=links.map(([a,b])=>{
    const p=points[a],q=points[b];
    return Math.hypot(q.x-p.x,q.y-p.y,q.z-p.z);
  });
  return {time:0,side,points,rest};
}

function floorPoint(p,height){
  const floor=height(p.x,p.z)+.17+p.radius;
  if(p.y>=floor) return;
  p.y=floor;
  if(p.vy<0) p.vy*=-.15;
  p.vx*=.88;
  p.vz*=.88;
}

export function stepCrash(crash,dt,height){
  crash.time+=dt;
  const damping=Math.exp(-dt*2.7);
  for(const p of crash.points){
    p.vx*=damping;
    p.vz*=damping;
    p.vy-=dt*9.81;
    p.x+=p.vx*dt;p.y+=p.vy*dt;p.z+=p.vz*dt;
    floorPoint(p,height);
  }
  for(let pass=0;pass<5;pass++){
    for(const [i,[a,b]] of links.entries()){
      const p=crash.points[a],q=crash.points[b];
      const dx=q.x-p.x,dy=q.y-p.y,dz=q.z-p.z;
      const length=Math.hypot(dx,dy,dz);
      if(length<1e-5) continue;
      const correction=(length-crash.rest[i])/(2*length);
      p.x+=dx*correction;p.y+=dy*correction;p.z+=dz*correction;
      q.x-=dx*correction;q.y-=dy*correction;q.z-=dz*correction;
    }
    for(const p of crash.points) floorPoint(p,height);
  }
}

export function drawCrashRider(renderer,pieces,crash,yaw){
  const {points}=crash;
  for(const [a,b,piece] of links){
    if(!piece) continue;
    const p=points[a],q=points[b];
    const dx=q.x-p.x,dy=q.y-p.y,dz=q.z-p.z;
    const flat=Math.hypot(dx,dz), length=Math.hypot(flat,dy);
    const transform=pose(p.x,p.y,p.z,Math.atan2(dx,dz),Math.atan2(flat,dy));
    // pose's local Y points down the limb after pitch and yaw are applied.
    for(const i of [4,5,6]) transform[i]*=length;
    renderer.draw(pieces[piece],transform);
  }
  const head=points[2];
  renderer.draw(pieces.helmet,pose(head.x,head.y,head.z,yaw,crash.time*2.7,crash.side*crash.time*3.3));
}
