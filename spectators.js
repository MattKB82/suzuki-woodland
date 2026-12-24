import {Mesh,pose} from './render.js?v=062';

export function buildSpectators(renderer){
  const mesh=new Mesh();
  const jacket=0xc88b3a, trousers=0x2a3036;
  mesh.box(0,1.15,0,.38,.53,.22,jacket);
  mesh.ellipsoid(0,1.54,.01,.107,.132,.101,0xb98266,9,5);
  mesh.ellipsoid(0,1.636,.023,.116,.037,.114,0x454b48,9,4);
  for(const side of [-1,1]){
    mesh.cylinder([side*.19,1.38,.007],[side*.225,.98,.02],.07,.049,jacket,7);
    mesh.cylinder([side*.102,.95,0],[side*.11,.145,.002],.094,.064,trousers,7);
    mesh.box(side*.112,.092,.039,.145,.12,.244,0x1e2323);
  }
  return renderer.upload(mesh);
}

export function moveSpectators(people,rider,dt){
  for(const person of people){
    const x=person.x+person.dx*(person.retreat||0),z=person.z+person.dz*(person.retreat||0);
    const danger=rider&&Math.hypot(x-rider.x,z-rider.z)<15;
    const nearHome=rider&&Math.hypot(person.x-rider.x,person.z-rider.z)<19;
    const target=danger||nearHome?5.8:0;
    const previous=person.retreat||0;
    person.retreat=previous+(target-previous)*Math.min(1,dt*(danger?3.8:1.2));
    person.moving=Math.abs(person.retreat-previous)>.003;
  }
}

export function drawSpectators(renderer,mesh,people,rider,height,now){
  for(const person of people){
    const x=person.x+person.dx*(person.retreat||0),z=person.z+person.dz*(person.retreat||0);
    const separation=Math.hypot(x-rider.x,z-rider.z);
    // Spectators have no collision bodies. Also suppress rendering at contact distance.
    if(separation<2.2||separation>150) continue;
    const stride=Math.sin(now*.014+person.seed)*Number(Boolean(person.moving));
    renderer.draw(mesh,pose(x,height(x,z)+Math.abs(stride)*.09,z,person.yaw,0,stride*.11));
  }
}
