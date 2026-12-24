import {Mesh,clamp,pose} from './render.js?v=070';

export const CONE_PENALTY=3;

export function makeCones(gates){
  return gates.slice(1).flatMap(gate=>[-1,1].map(side=>{
    const offset=gate.width/2*side;
    return {
      x:gate.x+gate.dz*offset,z:gate.z-gate.dx*offset,
      vx:0,vz:0,tilt:0,yaw:0,hit:false,
    };
  }));
}

export function stepCones(cones,previous,rider,dt,canHit){
  const frontX=Math.sin(rider.yaw)*.78, frontZ=Math.cos(rider.yaw)*.78;
  let hits=0;
  for(const cone of cones){
    if(cone.hit){
      cone.x+=cone.vx*dt;
      cone.z+=cone.vz*dt;
      const damping=Math.exp(-dt*4);
      cone.vx*=damping;
      cone.vz*=damping;
      cone.tilt=Math.min(1.48,cone.tilt+dt*11);
      continue;
    }
    if(!canHit||Math.abs(rider.speed)<.4) continue;
    const startX=previous.x-frontX*.8;
    const startZ=previous.z-frontZ*.8;
    const dx=rider.x+frontX-startX,dz=rider.z+frontZ-startZ;
    const t=clamp(((cone.x-startX)*dx+(cone.z-startZ)*dz)/(dx*dx+dz*dz||1),0,1);
    if(Math.hypot(cone.x-startX-dx*t,cone.z-startZ-dz*t)>.45) continue;
    cone.hit=true;
    const direction=Math.sign(rider.speed);
    cone.yaw=rider.yaw+(direction<0?Math.PI:0);
    const kick=Math.min(5,1+Math.abs(rider.speed)*.28);
    cone.vx=Math.sin(cone.yaw)*kick;
    cone.vz=Math.cos(cone.yaw)*kick;
    hits++;
  }
  return hits;
}

export function buildConeMarkers(renderer){
  const cone=new Mesh(), marker=new Mesh();
  cone.box(0,.035,0,.37,.07,.37,0x242729);
  cone.cylinder([0,.06,0],[0,.26,0],.156,.097,0xff7939,12);
  cone.cylinder([0,.26,0],[0,.34,0],.097,.072,0xfff6da,12);
  cone.cylinder([0,.34,0],[0,.49,0],.072,.023,0xff7939,12);
  marker.box(0,.26,0,.085,.52,.085,0xfbe151);
  marker.ellipsoid(0,.61,0,.16,.095,.16,0xffe85a,8,4);
  return {cone:renderer.upload(cone),marker:renderer.upload(marker)};
}

export function drawCones(renderer,meshes,cones,gate){
  for(const cone of cones){
    renderer.draw(meshes.cone,pose(cone.x,.19+(cone.hit?.13:0),cone.z,cone.yaw,cone.tilt));
  }
  if(!gate?.base) return;
  for(const side of [-1,1]){
    const offset=side*(gate.width/2+.52);
    renderer.draw(meshes.marker,pose(gate.x+gate.dz*offset,.2,gate.z-gate.dx*offset,0));
  }
}
