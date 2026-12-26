function randomFor(seed){
  let state=seed;
  return ()=>((state=(Math.imul(1664525,state)+1013904223)>>>0)/4294967296);
}
const clearance=(points,x,z)=>points.reduce((closest,p)=>Math.min(closest,(p.x-x)**2+(p.z-z)**2),Infinity)**.5;

function shelf(mesh,x,y,z,r,height,phase,colours){
  const count=9;
  const ring=(tier,i)=>{
    const a=i*2*Math.PI/count;
    const waist=[1,.88,.79,.54][tier];
    const k=r*waist*(1+.16*Math.sin(a*3+phase)+.08*Math.cos(a*4));
    const shift=tier*r*.086;
    return [x+Math.cos(a)*k+shift,y+height*[0,.28,.63,1][tier]+Math.sin(a*2+phase)*height*.063,z+Math.sin(a)*k*.72-shift*.3];
  };
  for(let k=0;k<3;k++) for(let j=0;j<count;j++){
    const a=ring(k,j),b=ring(k,j+1),c=ring(k+1,j+1),d=ring(k+1,j);
    mesh.quad(a,d,c,b,colours[k],.91+.11*Math.sin(j*4.71+phase));
  }
  const peak=[x+r*.20,y+height*1.015,z-r*.07];
  for(let j=0;j<count;j++) mesh.tri(ring(3,j),peak,ring(3,j+1),colours[3]);
}

function rockBanks(mesh,track,points,rng){
  const tones=[0x6f6051,0x8a715b,0x9f866d,0xae977e];
  for(let i=10;i<points.length;i+=21){
    const p=points[i], side=(i%2===0?1:-1);
    const dist=30+rng()*21;
    const x=p.x+p.dz*dist*side,z=p.z-p.dx*dist*side;
    if(clearance(points,x,z)<25) continue;
    const r=10+rng()*6,h=4+rng()*9;
    shelf(mesh,x,track.height(x,z)-2,z,r,h,rng()*6.28,tones);
    for(let j=0;j<5;j++){
      const xx=x+(rng()-.5)*19,zz=z+(rng()-.5)*17;
      if(clearance(points,xx,zz)<track.width*.5+9) continue;
      shelf(mesh,xx,track.height(xx,zz)-.5,zz,.6+rng()*2.4,.45+rng()*1.5,rng()*6.28,tones);
    }
  }
  for(const [station,side] of [[4,-1],[76,1],[181,-1]]){
    const p=points[station%points.length], off=track.width/2+7.25;
    const x=p.x+p.dz*side*off,z=p.z-p.dx*side*off;
    if(clearance(points,x,z)<track.width/2+5) continue;
    const y=track.height(x,z), yaw=Math.atan2(p.dx,p.dz);
    mesh.box(x,y+.77,z,.14,1.55,.14,0x5f573f,yaw);
    mesh.box(x,y+1.40,z,.94,.52,.12,0xe1a52c,yaw);
    for(let k=-1;k<=1;k++){
      const distance=k*.22;
      mesh.box(x+p.dz*distance-p.dx*.067,y+1.40,z-p.dx*distance-p.dz*.067,.11,.38,.022,0x33241a,yaw+.32);
    }
  }
}

function moorland(mesh,track,points,rng){
  const length=points.length;
  for(const [start,end,side] of [[3,39,1],[111,162,-1],[285,323,1],[390,423,-1]]){
    let last=null;
    for(let i=start;i<end;i+=2){
      const p=points[i%length], off=side*(track.width/2+8+(i%11)*.10);
      const x=p.x+p.dz*off,z=p.z-p.dx*off;
      if(clearance(points,x,z)<track.width/2+6){last=null;continue;}
      const y=track.height(x,z);
      mesh.box(x,y+.56,z,.12,1.11,.12,0x625a45,Math.atan2(p.dx,p.dz));
      if(last&&Math.hypot(last[0]-x,last[2]-z)<8.5){
        for(const h of [.47,.93]){
          mesh.cylinder([last[0],last[1]+h,last[2]],[x,y+h,z],.034,.040,0x76694d,4);
        }
      }
      last=[x,y,z];
    }
  }
  for(let i=0;i<length;i+=4){
    const p=points[i], side=i%8===0?1:-1;
    const off=side*(track.width/2+1.5+rng()*6.8);
    const x=p.x+p.dz*off,z=p.z-p.dx*off;
    if(clearance(points,x,z)<track.width/2+1.25) continue;
    const ground=track.height(x,z), height=.15+rng()*.29;
    for(let j=0;j<5;j++){
      const a=rng()*6.283, tx=x+Math.cos(a)*height*.70,tz=z+Math.sin(a)*height*.70;
      mesh.tri([x-.035,ground,z],[x+.063,ground,z],[tx,ground+height,tz],j%3?0x635c43:0x8e697e);
    }
  }
}

function wetland(mesh,track,points,rng){
  for(let i=0;i<points.length;i+=2){
    const p=points[i], side=i%4===0?1:-1;
    const off=side*(track.width/2+.9+rng()*5.2);
    const x=p.x+p.dz*off,z=p.z-p.dx*off;
    if(clearance(points,x,z)<track.width/2+.78) continue;
    const y=track.height(x,z);
    const size=.26+rng()*.54;
    for(let j=0;j<6;j++){
      const a=rng()*6.28, dx=Math.sin(a),dz=Math.cos(a), n=j%3?0x616741:0x8f8255;
      const height=size*(.52+rng()*.47);
      const bx=x+dx*size*.11,bz=z+dz*size*.11;
      mesh.tri([bx-dz*.035,y,bz+dx*.035],[bx+dz*.035,y,bz-dx*.035],
        [bx+dx*size*.38,y+height,bz+dz*size*.38],n,.92+rng()*.12);
      if(j===1) mesh.cylinder([bx+dx*size*.32,y+height*.81,bz+dz*size*.32],
        [bx+dx*size*.38,y+height,bz+dz*size*.38],.019,.015,0x54412f,5);
    }
  }
  for(const p of [points[14],points[68],points[172]]){
    const x=p.x+p.dz*17,z=p.z-p.dx*17;
    if(clearance(points,x,z)<13) continue;
    const y=track.height(x,z);
    mesh.cylinder([x-1.9,y+.11,z-.56],[x+1.9,y+.23,z+.56],.18,.15,0x5f5039,8);
    mesh.cylinder([x-1.9,y+.11,z-.56],[x-1.918,y+.11,z-.565],.16,.16,0x94815d,8);
  }
}

function paddock(mesh){
  // Scrutineering bays beyond the western run-off, visible from the opening slalom.
  for(const z of [-16,-4,8]){
    mesh.box(-80,1.39,z,5.1,2.78,10.7,0x566369);
    mesh.box(-80,2.91,z,5.55,.28,11.02,0x384d5e);
    for(let bay=-1;bay<=1;bay++){
      const bz=z+bay*3.34;
      mesh.box(-77.432,1.11,bz,.035,2.12,2.72,0x414e52);
      for(let slat=0;slat<8;slat++){
        mesh.box(-77.403,.22+slat*.24,bz,.037,.058,2.70,slat%2?0x59686c:0x647478);
      }
      mesh.box(-77.379,2.46,bz,.034,.25,.93,0xe1be42);
      mesh.box(-76.1,.021,bz-1.55,2.44,.026,.076,0xd8d0a6);
    }
    mesh.box(-76.17,2.47,z,3.06,.19,10.95,0x516777);
    for(const v of [-5,5]) mesh.box(-74.85,1.20,z+v,.135,2.4,.135,0x354950);
  }
  for(const z of [-29,25]){
    mesh.box(-76,3.05,z,.09,6.1,.09,0x55656c);
    mesh.box(-75.73,6.09,z,.63,.19,.21,0x9ba8a9);
  }
  for(const side of [-1,1]){
    const z=side*56.3;
    for(const x of [-10.35,-5.2,0,5.2,10.35]){
      mesh.box(x,2.52,z+side*1.94,.13,5.04,.13,0x333e47);
      mesh.box(x,4.18,z,.12,.13,4.10,0x485560);
      mesh.box(x,1.88,z+side*2.1,.13,.12,2.2,0x485560);
    }
    mesh.quad([-10.9,4.12,z-2.2],[-10.9,4.70,z+2.4],[10.9,4.70,z+2.4],[10.9,4.12,z-2.2],0x405566);
    for(let row=0;row<3;row++) for(let seat=0;seat<28;seat++){
      mesh.box(-9.5+seat*.70,.64+row*.72,side*(54+row*.95),.59,.18,.46,(seat+row)%5===0?0xaab6b9:0x4b6b83);
    }
    for(const x of [-21,-12,12,21]) mesh.box(x,.66,side*64,.13,1.32,.13,0x777f7d);
    for(const height of [.42,1.18]){
      for(const span of [[-21,-12],[12,21]]) mesh.cylinder([span[0],height,side*64],[span[1],height,side*64],.022,.022,0x6c8189,5);
    }
    for(let i=-10;i<=10;i++){
      mesh.box(i*2,.013,side*48.7,.08,.017,1.89,0xa9a89b);
    }
    mesh.box(12,1.57,side*56.88,2.82,.76,.045,0x344f65);
    mesh.box(12,1.94,side*56.83,2.89,.061,.053,0xadb9c0);
    for(const x of [10.6,12,13.4]) mesh.box(x,1.57,side*56.84,.051,.73,.053,0x9eacb4);
  }
}

function japan(mesh,track,points,rng){
  // River follows the sketch, bending west below the inner crossing.
  const river=[[ -8,-150],[-8,-55],[-12,-17],[-19,4],[-55,5],[-150,5]];
  for(let i=1;i<river.length;i++){const [x,z]=river[i-1],[xx,zz]=river[i],d=Math.hypot(xx-x,zz-z),nx=(zz-z)/d*3.2,nz=-(xx-x)/d*3.2;mesh.quad([x+nx,.04,z+nz],[xx+nx,.04,zz+nz],[xx-nx,.04,zz-nz],[x-nx,.04,z-nz],0x497e9a);}
  for(const z of [-87,-38])for(const side of [-1,1])for(let x=-17;x<=1;x+=1){const y=track.height(x,z+side*5.3);mesh.box(x,y+.27,z+side*5.3,1.02,.55,.45,0x8b8880);}
  for(let i=8;i<points.length;i+=17){const p=points[i],side=i%2?1:-1,off=track.width/2+4+rng()*4,x=p.x+p.dz*off*side,z=p.z-p.dx*off*side;if(clearance(points,x,z)<7)continue;const y=track.height(x,z);mesh.cylinder([x,y,z],[x,y+3.6,z],.24,.13,0x57433a,6);for(let j=0;j<5;j++){const a=j*1.256;mesh.ellipsoid(x+Math.cos(a)*1.5,y+3.5+rng(),z+Math.sin(a)*1.5,1.8,1.25,1.7,j%2?0xe9a5bd:0xf4c7d5,8,4);}}
  for(const i of [70,240,480]){const p=points[i],yaw=Math.atan2(p.dx,p.dz);for(const side of [-1,1]){const x=p.x+p.dz*side*5.8,z=p.z-p.dx*side*5.8;mesh.box(x,track.height(x,z)+2.6,z,.42,5.2,.42,0xa72e22,yaw);}const y=track.height(p.x,p.z);mesh.box(p.x,y+4.6,p.z,13,.36,.45,0xc43c27,yaw);mesh.box(p.x,y+5.3,p.z,14,.45,.72,0x502a28,yaw);}
  for(const [x,z] of [[80,48],[83,20],[82,-15],[-120,-55],[8,95]]){if(clearance(points,x,z)<10)continue;const y=track.height(x,z);mesh.box(x,y+2,z,8,4,6,0xe5d9bd);for(let j=0;j<5;j++)mesh.box(x,y+4+j*.35,z,9-j*1.3,.45,7-j*.9,0x45464a);for(const dx of [-2,2])mesh.box(x+dx,y+1.8,z-3.02,1.5,2,.08,0x624d39);}
}
function lanes(mesh,track,points,rng){for(let i=10;i<points.length-10;i+=5){const p=points[i];for(const side of [-1,1]){const x=p.x+p.dz*side*5,z=p.z-p.dx*side*5;if(clearance(points,x,z)<4.4)continue;const y=track.height(x,z);mesh.ellipsoid(x,y+.65,z,1.2,.8,1.1,0x425c32,7,3);if(i%3===0)mesh.box(x,y+.35,z,.8,.7,1.3,0x77776b,Math.atan2(p.dx,p.dz));}if(i%4===0){const x=p.x+p.dz*.9,z=p.z-p.dx*.9;mesh.ellipsoid(x,track.height(x,z)+.16,z,.65,.035,1.2,0x514b39,8,3);}}}
export function decorateCourse(mesh,track,points){
  const rng=randomFor(track.seed+18531);
  if(track.id==='hamamatsu') japan(mesh,track,points,rng);
  else if(track.open) lanes(mesh,track,points,rng);
  else if(track.id==='highland') moorland(mesh,track,points,rng);
  else if(track.id==='quarry') rockBanks(mesh,track,points,rng);
  else if(track.id==='mud') wetland(mesh,track,points,rng);
  else if(track.id==='cones') paddock(mesh);
}
