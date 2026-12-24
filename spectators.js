import {Mesh,pose} from './render.js?v=100';

const palette=[
  [0x487cce,0xb98266], [0xb24056,0x7e5041], [0x688e52,0xdbad8e],
  [0x9670ba,0xa76b50], [0xcb8a45,0xdaae91], [0x4f9c9c,0x8f5d45],
];

export function buildSpectators(renderer){
  return palette.map(([jacket,skin])=>{
    const mesh=new Mesh(), trousers=0x2a3036;
    mesh.box(0,1.15,0,.38,.53,.22,jacket);
    mesh.ellipsoid(0,1.54,.01,.107,.132,.101,skin,7,4);
    mesh.ellipsoid(0,1.636,.023,.116,.037,.114,0x454b48,7,3);
    for(const side of [-1,1]){
      mesh.cylinder([side*.19,1.38,.007],[side*.225,.98,.02],.07,.049,jacket,6);
      mesh.cylinder([side*.102,.95,0],[side*.11,.145,.002],.094,.064,trousers,6);
      mesh.box(side*.112,.092,.039,.145,.12,.244,0x1e2323);
    }
    return renderer.upload(mesh);
  });
}

export function moveSpectators(people,rider,dt){
  const speed=rider?.speed??0;
  const heading=speed<0?rider.yaw:rider?.heading??0;
  const vx=Math.sin(heading)*speed, vz=Math.cos(heading)*speed;
  const speedSquared=speed*speed;
  function threatens(x,z){
    if(speedSquared<.4) return false;
    const dx=x-rider.x, dz=z-rider.z;
    const t=(dx*vx+dz*vz)/speedSquared;
    return t>=0&&t<.95&&(dx-t*vx)**2+(dz-t*vz)**2<1.45**2;
  }
  for(const person of people){
    const previous=person.retreat??0;
    const x=person.x+(person.escapeX??person.dx)*previous;
    const z=person.z+(person.escapeZ??person.dz)*previous;
    const danger=threatens(x,z)||threatens(person.x,person.z);
    if(danger){
      person.wait=1.5;
      if(previous<.05){
        const length=Math.abs(speed);
        const acrossX=-vz/length, acrossZ=vx/length;
        const side=(x-rider.x)*acrossX+(z-rider.z)*acrossZ;
        const outward=person.dx*acrossX+person.dz*acrossZ;
        const sign=Math.sign(Math.abs(side)>.25?side:outward)||1;
        person.escapeX=acrossX*sign;
        person.escapeZ=acrossZ*sign;
      }
    }else{
      person.wait=Math.max(0,(person.wait??0)-dt);
    }
    const target=person.wait>0?3.1:0;
    person.retreat=previous+(target-previous)*Math.min(1,dt*(danger?6:1.6));
    person.moving=Math.abs(person.retreat-previous)>.003;
  }
}

export function drawSpectators(renderer,meshes,people,rider,height,now){
  for(const person of people){
    const x=person.x+(person.escapeX??person.dx)*(person.retreat??0);
    const z=person.z+(person.escapeZ??person.dz)*(person.retreat??0);
    const separation=Math.hypot(x-rider.x,z-rider.z);
    if(separation<1||separation>100) continue;
    const stride=Math.sin(now*.014+person.seed)*Number(Boolean(person.moving));
    const mesh=meshes[person.outfit%meshes.length];
    renderer.draw(mesh,pose(x,height(x,z)+Math.abs(stride)*.09,z,person.yaw,0,stride*.11));
  }
}
