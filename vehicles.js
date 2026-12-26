import {Mesh,pose,multiply} from './render.js?v=100';

export const vehicles=[
  {id:'4s',name:'DR-Z4S',note:'Light dual-sport · quick direction changes',paint:0xefca27,rim:0x26292d,colourway:'Champion Yellow',max:37,power:8.6,agility:1.12,road:.93,dirt:1.15,kind:'s'},
  {id:'800de',name:'V-Strom 800DE',note:'More planted through fast bends · adventure twin',paint:0xefcc25,rim:0x205ba9,colourway:'Champion Yellow No. 2',max:46,power:9.3,agility:1.00,road:.97,dirt:1.10,kind:'de'},
];
const rubber=0x23252b, seat=0x292e34, silver=0xa5aeb9, alloy=0x6e7890, black=0x171b22;

// Smooth shared vertices on curved shells whilst retaining creases.
function soften(mesh,start,crease=.64){
  const vertices=new Map(), data=mesh.data;
  for(let i=start;i<data.length;i+=9){
    const key=[data[i],data[i+1],data[i+2]].map(x=>Math.round(x*100000)).join(':');
    const n=data.slice(i+3,i+6);
    const ring=vertices.get(key)??[];
    ring.push({normal:n,at:i+3});
    vertices.set(key,ring);
  }
  for(const ring of vertices.values()) for(const {normal:[x,y,z],at} of ring){
    let a=0,b=0,c=0;
    for(const {normal:[nx,ny,nz]} of ring){
      if(x*nx+y*ny+z*nz>=crease){a+=nx;b+=ny;c+=nz}
    }
    const len=Math.hypot(a,b,c);
    if(len>0){data[at]=a/len;data[at+1]=b/len;data[at+2]=c/len;}
  }
}

// Cross sections run from tail to nose. The bevels keep the silhouette angular.
function panels(mesh,sections,colour){
  const start=mesh.data.length;
  const corners=[[-.55,0],[.55,0],[1,.25],[1,.74],[.66,1],[-.66,1],[-1,.74],[-1,.25]];
  const ring=sections.map(([z,half,bottom,top])=>corners.map(([x,y])=>[x*half,bottom+(top-bottom)*y,z]));
  for(let i=0;i<ring.length-1;i++) for(let j=0;j<8;j++){
    const k=(j+1)%8;
    mesh.quad(ring[i][j],ring[i][k],ring[i+1][k],ring[i+1][j],colour);
  }
  for(let j=1;j<7;j++){
    mesh.tri(ring[0][0],ring[0][j+1],ring[0][j],colour);
    mesh.tri(ring.at(-1)[0],ring.at(-1)[j],ring.at(-1)[j+1],colour);
  }
  soften(mesh,start,.72);
}
function wheel(radius,width,rim,brake,rear){
  const mesh=new Mesh();
  const segments=40;
  const at=(x,r,i)=>[x,Math.sin(i*2*Math.PI/segments)*r,Math.cos(i*2*Math.PI/segments)*r];
  const bands=[[-.43,.70],[-.51,.84],[-.49,.94],[-.32,.99],[0,1],[.32,.99],[.49,.94],[.51,.84],[.43,.70]];
  for(let k=0;k<bands.length-1;k++){
    const [a,ar]=bands[k], [b,br]=bands[k+1];
    for(let i=0;i<segments;i++) mesh.quad(at(a*width,ar*radius,i),at(b*width,br*radius,i),at(b*width,br*radius,i+1),at(a*width,ar*radius,i+1),rubber);
  }
  soften(mesh,0,.56);
  const edge=width*.44;
  mesh.cylinder([-edge*.58,0,0],[edge*.58,0,0],radius*.18,radius*.18,alloy,16);
  for(const side of [-1,1]){
    const offset=side*edge;
    for(let i=0;i<segments;i++){
      mesh.quad(at(offset,radius*.665,i),at(offset,radius*.73,i),at(offset,radius*.73,i+1),at(offset,radius*.665,i+1),rim);
      mesh.quad(at(offset,radius*.73,i),at(offset*.7,radius*.74,i),at(offset*.7,radius*.74,i+1),at(offset,radius*.73,i+1),rim);
    }
    for(let i=0;i<16;i++){
      const k=i*segments/16;
      mesh.cylinder(at(offset*.52,radius*.13,k+side*3.2),at(offset,radius*.675,k),.0058,.0058,silver,4);
    }
  }
  const disc=brake*radius;
  for(let i=0;i<segments;i++){
    mesh.quad(at(edge*.86,disc*.78,i),at(edge*.86,disc,i),at(edge*.86,disc,i+1),at(edge*.86,disc*.78,i+1),silver,i%5===0?.78:1);
  }
  for(let i=0;i<8;i++){
    const k=i*segments/8;
    mesh.cylinder(at(edge*.84,radius*.115,k),at(edge*.85,disc*.79,k+1),.012,.018,alloy,5);
  }
  for(let i=0;i<segments;i+=2){
    const treadBlocks=[[-.28,-.40,.97,i], [0,-.19,1,i+.54],[.28,.17,.97,i+.18]];
    for(const [center,left,factor,atAngle] of treadBlocks){
      const right=center+(center-left), angleEnd=atAngle+.86;
      const a=at(left*width,radius*(factor-.014),atAngle);
      const b=at(right*width,radius*(factor-.014),atAngle-.12);
      const c=at(right*width,radius*(factor-.014),angleEnd);
      const d=at(left*width,radius*(factor-.014),angleEnd+.14);
      const upper=(x,i)=>at(x*width,radius*(factor+.025),i);
      const u=upper(left+.035,atAngle+.12),v=upper(right-.035,atAngle);
      const w=upper(right-.035,angleEnd-.14),t=upper(left+.035,angleEnd);
      mesh.quad(u,v,w,t,0x292b2c);
      mesh.quad(a,b,v,u,rubber);mesh.quad(b,c,w,v,rubber);
      mesh.quad(c,d,t,w,rubber);mesh.quad(d,a,u,t,rubber);
    }
    const angle=i+.15;
    if(rear){
      mesh.quad(at(-edge,radius*.26,angle),at(-edge,radius*.39,angle),
        at(-edge,radius*.39,angle+2),at(-edge,radius*.26,angle+2),0x777a76);
    }
  }
  return mesh;
}
function transformPoint(matrix,[x,y,z]){
  return [
    matrix[0]*x+matrix[4]*y+matrix[8]*z+matrix[12],
    matrix[1]*x+matrix[5]*y+matrix[9]*z+matrix[13],
    matrix[2]*x+matrix[6]*y+matrix[10]*z+matrix[14],
  ];
}
function suspensionLink(renderer,mesh,base,top){
  const dx=top[0]-base[0],dy=top[1]-base[1],dz=top[2]-base[2];
  const flat=Math.hypot(dx,dz),length=Math.hypot(flat,dy);
  const transform=pose(...base,Math.atan2(dx,dz),Math.atan2(flat,dy));
  for(const i of [4,5,6]) transform[i]*=length;
  renderer.draw(mesh,transform);
}

function buildSeatedBody(mesh,seatY,outfit){
  // Height above the seat, half-width, and rear/front edges along the bike.
  const profile=[
    [-.045,.055,-.30,-.19], [.018,.153,-.34,-.12], [.100,.188,-.36,-.085],
    [.157,.185,-.36,-.078], [.219,.177,-.351,-.075], [.301,.190,-.333,-.044],
    [.405,.218,-.301,-.009], [.472,.190,-.260,.006], [.521,.088,-.190,-.020],
    [.540,.067,-.150,-.019], [.550,.017,-.105,-.070],
  ];
  const segments=16;
  const point=([height,width,rear,front],i)=>{
    const angle=i*Math.PI*2/segments;
    return [Math.sin(angle)*width,seatY+height,(front+rear)/2+Math.cos(angle)*(front-rear)/2];
  };
  for(let ring=0;ring<profile.length-1;ring++){
    const [lower,upper]=[profile[ring],profile[ring+1]];
    const colour=ring<3?outfit.trousers:outfit.jacket;
    for(let i=0;i<segments;i++){
      mesh.quad(point(lower,i),point(lower,i+1),point(upper,i+1),point(upper,i),colour);
    }
  }
}

function engineHardware(mesh,adv,axle){
  const steel=0x909893, graphite=0x454a4a;
  const x=adv?.155:.113,z=adv?.17:.10;
  panels(mesh,[[-.30,.132,.407,.59],[-.09,.190,.396,.671],[.17,.176,.43,.65],[.30,.124,.48,.61]],graphite);
  for(const side of [-1,1]){
    const a=side*(adv?.170:.142),b=side*(adv?.233:.180),r=adv?.127:.115;
    mesh.cylinder([a,.532,-.106],[b,.532,-.106],r,r*.89,0x888d85,20);
    mesh.cylinder([b,.532,-.106],[b+side*.008,.532,-.106],r*.68,r*.64,steel,20);
    for(let bolt=0;bolt<7;bolt++){
      const theta=bolt*Math.PI*2/7;
      const y=.532+Math.sin(theta)*r*.77, z=-.106+Math.cos(theta)*r*.77;
      mesh.cylinder([b,y,z],[b+side*.011,y,z],.008,.008,0xb4b9b6,6);
    }
    mesh.cylinder([a,.528,.154],[side*(adv?.222:.171),.528,.154],.059,.054,graphite,12);
    for(let i=0;i<5;i++){
      const z=.31+i*.016;
      mesh.box(side*x,.687,z,.015,.15,.008,i%2?0x4c5450:0x313a39);
    }
  }
  for(const side of (adv?[-1,1]:[0])){
    const skew=side*(x*.67);
    panels(mesh,[[z-.12,.074,.573,.734],[z,.104,.595,.796],[z+.17,.086,.570,.713]],steel);
    for(let fin=0;fin<5;fin++){
      mesh.box(skew,.630+fin*.028,z+.012,adv?.305:.217,.009,.213,fin%2?0x717871:graphite);
    }
    const points=[[skew,.734,z+.15],[skew,.728,z+.24],[side*.16-.018,.664,z+.31],
      [side*.17-.035,.522,z+.31],[side*.16-.05,.457,z+.24],[side*.13-.052,.44,z+.07]];
    for(let i=0;i<points.length-1;i++) mesh.cylinder(points[i],points[i+1],.021,.021,0x9a8269,9);
  }
  // Chain upper run and underside return; the rear wheel retains independent rotation.
  for(const [y,tail] of [[.452,.452],[.361,.197]]){
    mesh.cylinder([-.079,y,-.18],[-.079,tail,-axle],.009,.009,0x5e6052,6);
    for(let i=1;i<15;i++){
      const t=i/15;
      mesh.box(-.081,y+(tail-y)*t,-.18-(axle-.18)*t,.024,.020,.016,i%2?0x686a5c:0x484b44);
    }
  }
}

function rearTrim(body,hardware,lamps,adv){
  const holderY=adv?.865:.838;
  const tail=adv?-.944:-.963;
  body.box(0,holderY-.078,tail,.115,.095,.070,0x242a2c);
  lamps.box(0,holderY,tail-.039,.116,.032,.010,0xe71919);
  lamps.box(0,holderY+.012,tail-.047,.103,.010,.005,0xff5f36);
  const plateZ=tail-.017;
  body.box(0,holderY-.145,plateZ,.133,.092,.017,0x202320);
  body.box(0,holderY-.144,plateZ-.012,.118,.070,.009,0xc9a745);
  for(const side of [-1,1]){
    hardware.cylinder([side*.067,holderY-.028,tail],[side*.136,holderY-.028,tail],.011,.010,0x212825,6);
    body.box(side*.151,holderY-.028,tail,.050,.024,.034,0x423a22);
    lamps.box(side*.151,holderY-.028,tail-.019,.036,.013,.005,0xd6922c);
    if(adv){
      hardware.cylinder([side*.127,.958,-.48],[side*.149,.991,-.66],.014,.014,0x393e3c,8);
      hardware.cylinder([side*.149,.991,-.66],[side*.129,.986,-.91],.014,.014,0x393e3c,8);
      hardware.cylinder([side*.129,.986,-.91],[side*.088,.956,-.99],.014,.014,0x393e3c,8);
    }
  }
  if(adv) body.box(0,.970,-.841,.228,.030,.259,0x2c3133);
}

export function buildVehicle(renderer,v,outfit){
  const adv=v.kind==='de';
  const body=new Mesh(), rider=new Mesh(), bars=new Mesh(), hardware=new Mesh(), lamps=new Mesh(), paint=v.paint;
  const rearR=.326, frontR=adv?.367:.365, axle=adv?.785:.735;
  const back=renderer.upload(wheel(rearR,adv?.143:.126,v.rim,.42,true));
  const front=renderer.upload(wheel(frontR,adv?.100:.089,v.rim,adv?.51:.64,false));
  const seatY=adv?.99:.95;
  const pipe=(a,b,r,c=silver)=>body.cylinder(a,b,r,r,c,9);
  engineHardware(hardware,adv,axle);
  for(const x of [-1,1]){
    const w=x*(.125);
    pipe([w,.56,-.24],[w,seatY-.04,.43],.025,alloy);

    body.box(x*(.22),.51,-.15,.13,.06,.25,seat);
  }
  if(adv){
    panels(body,[[-.13,.13,.83,1.00],[.08,.242,.83,1.112],[.30,.254,.77,1.145],[.55,.186,.80,1.08],[.69,.144,.86,1.005]],paint);
    panels(body,[[.48,.164,.94,1.17],[.63,.13,.96,1.202],[.715,.095,.98,1.167]],black);
    panels(body,[[.61,.133,.941,.999],[.82,.103,.914,.992],[1.00,.014,.924,.959]],paint);
    body.box(0,1.132,.698,.104,.055,.038,0x25313a);
    body.box(0,1.132,.721,.076,.032,.012,0xe6f5f6);
    body.box(0,1.067,.712,.095,.060,.022,0xe6f5f6);
    const windscreen=new Mesh();
    panels(windscreen,[[.542,.125,1.37,1.47],[.616,.149,1.21,1.41],[.667,.136,1.14,1.25]],0x455b69);
    body.data.push(...windscreen.data);
    panels(body,[[-.94,.103,.81,.919],[-.68,.155,.797,.94],[-.25,.177,.76,.91]],black);
    panels(body,[[-.85,.101,.935,.977],[-.56,.140,.925,1.018],[-.24,.140,.93,1.02],[.08,.109,.973,1.032]],seat);
    body.box(0,.419,.105,.36,.125,.41,0x5a626a);
    body.box(0,.647,.352,.31,.235,.076,black);
    for(const side of [-1,1]){
      const x=side*.255;
      body.quad([x,.934,.04],[x,.887,.066],[side*.195,.946,.482],[side*.208,.987,.442],0x263e66);
      body.quad([x,.882,.062],[x,.863,.09],[side*.206,.925,.423],[side*.213,.944,.394],0xb52338);
      pipe([side*.100,1.033,.627],[side*.176,1.011,.66],.014,black);
      body.box(side*.187,1.011,.663,.062,.031,.048,0xaeb6ba);
    }
  }else{
    panels(body,[[-.94,.073,.842,.876],[-.67,.104,.796,.865],[-.34,.138,.736,.878],[.05,.161,.73,.883],[.37,.143,.766,.894],[.49,.101,.824,.89]],paint);
    panels(body,[[-.93,.082,.862,.902],[-.63,.102,.858,.923],[-.29,.097,.851,.928],[.23,.078,.854,.928],[.40,.090,.841,.919]],seat);
    panels(body,[[-.48,.095,.664,.843],[-.22,.137,.652,.854],[.07,.126,.683,.813]],black);
    body.box(0,.386,.098,.272,.097,.35,0x939da1);
    for(const side of [-1,1]){
      body.quad([side*.164,.833,.002],[side*.163,.797,.016],[side*.146,.808,.339],[side*.146,.84,.356],0x202a39);
      body.quad([side*.164,.793,.063],[side*.162,.778,.095],[side*.15,.789,.271],[side*.151,.806,.249],0x355c72);
    }
  }
  rearTrim(body,hardware,lamps,adv);
  const exhaustX=-.22, exhaustY=adv?.763:.716;
  pipe([exhaustX,.56,.2],[exhaustX,exhaustY,-.55],.033,alloy);
  pipe([exhaustX,exhaustY,-.37],[exhaustX,exhaustY+.083,-.91],adv?.084:.071,adv?black:silver);
  pipe([exhaustX,exhaustY+.078,-.89],[exhaustX,exhaustY+.083,-.925],.051,alloy);
  const cap=[exhaustX,exhaustY+.083,-.932];
  hardware.cylinder([cap[0],cap[1],cap[2]+.025],cap,adv?.056:.048,adv?.045:.042,0x858d8f,16);
  hardware.cylinder([cap[0],cap[1],cap[2]+.002],[cap[0],cap[1],cap[2]-.004],.027,.025,0x181c1e,16);

  const forkX=adv?.105:.089;
  const tube=new Mesh(), slider=new Mesh(), swing=new Mesh();
  tube.cylinder([0,0,0],[0,1,0],.023,.023,silver,9);
  slider.cylinder([0,0,0],[0,1,0],.034,.036,adv?0xaa894f:black,9);
  swing.cylinder([0,0,0],[0,1,0],.034,.031,silver,8);
  const forkTube=renderer.upload(tube),forkSlider=renderer.upload(slider),swingArm=renderer.upload(swing);
  const hy=seatY+.21,hz=-axle+.31;
  if(adv){
    panels(bars,[[-.31,.104,.745,.784],[-.10,.101,.778,.826],[.13,.093,.775,.812],[.29,.068,.731,.77]],black);
    for(const side of [-1,1]){
      bars.box(side*.314,hy+.045,hz+.013,.172,.053,.038,black,side*.13);
      bars.cylinder([side*.37,hy+.035,hz-.073],[side*.38,hy+.043,hz+.014],.011,.010,0x343a3d,7);
    }
  }else{
    panels(bars,[[-.19,.088,.778,.828],[.01,.081,.805,.85],[.26,.077,.785,.832],[.44,.048,.759,.804]],paint);
    panels(bars,[[-.204,.091,.94,1.11],[-.128,.098,.915,1.137],[-.077,.077,.975,1.092]],paint);
    bars.cylinder([0,1.024,-.077],[0,1.024,-.055],.043,.04,black,18);
    bars.cylinder([0,1.024,-.053],[0,1.024,-.045],.030,.03,0xdcebf3,18);
  }
  bars.box(0,seatY+.09,-.215,.231,.048,.106,black);
  bars.cylinder([0,seatY+.09,-.20],[0,hy-.016,hz-.068],.032,.028,black,9);
  bars.cylinder([-.34,hy+.034,hz-.075],[.34,hy+.034,hz-.075],.021,.021,silver,9);
  bars.box(0,hy+.025,hz-.075,.093,.052,.063,black);
  for(const x of [-.30,.30]) bars.cylinder([x-.075,hy+.035,hz-.08],[x+.075,hy+.035,hz-.08],.035,.035,black,9);
  bars.box(0,hy+.02,hz+.055,adv?.212:.125,.067,.112,black);
  bars.box(0,hy+.058,hz+.055,adv?.177:.106,.009,.077,adv?0x304960:0x9dad9d);
  bars.box(0,hy+.064,hz+.056,adv?.111:.048,.003,.013,adv?0xdceaf4:0x36423b);
  for(const side of [-1,1]){
    bars.cylinder([side*.235,hy+.03,hz-.02],[side*.314,hy+.164,hz-.084],.008,.008,black,6);
    bars.ellipsoid(side*.321,hy+.173,hz-.09,.064,.031,.025,black,9,5);
    bars.ellipsoid(side*.321,hy+.173,hz-.105,.054,.022,.012,0xa9b9c7,9,5);
  }
  buildSeatedBody(rider,seatY,outfit);
  rider.ellipsoid(0,seatY+.64,-.04,.145,.153,.17,outfit.helmet);
  rider.ellipsoid(0,seatY+.635,.074,.133,.075,.074,0x283c56);
  rider.ellipsoid(0,seatY+.66,-.063,.149,.047,.15,outfit.stripe);
  for(const side of [-1,1]){
    const x=side*(.185);
    rider.cylinder([side*.111,seatY+.106,-.248],[x,seatY-.14,.16],.104,.084,outfit.trousers,10);
    rider.cylinder([x,seatY-.14,.16],[x,.51,-.15],.087,.055,outfit.trousers,10);
    rider.ellipsoid(x,.51,-.105,.066,.075,.125,black);
    const elbow=[side*.27,seatY+.26,-.03], hand=[side*.33,hy+.035,axle+hz-.075];
    rider.cylinder([side*.16,seatY+.43,-.13],elbow,.09,.072,outfit.sleeves,10);
    rider.cylinder(elbow,hand,.073,.045,outfit.sleeves,10);
    rider.ellipsoid(...hand,.056,.05,.054,black);
  }
  const whole=renderer.upload(body), person=renderer.upload(rider), steering=renderer.upload(bars);
  const metal=renderer.upload(hardware,5), runningLights=renderer.upload(lamps,6);
  return {
    seatY,draw(transform,steer,spin,showRider,suspension){
      const frontTravel=suspension?.front??0, rearTravel=suspension?.rear??0;
      const dip=(frontTravel+rearTravel)*.5;
      const pitch=Math.atan2(frontTravel-rearTravel,axle*2);
      const chassis=multiply(transform,pose(0,-dip,0,0,pitch));
      const head=multiply(chassis,pose(0,0,axle,steer));
      const frontAxle=multiply(transform,pose(0,0,axle,steer));
      renderer.draw(whole,chassis);
      renderer.draw(metal,chassis);
      renderer.draw(runningLights,chassis);
      renderer.draw(steering,head);
      renderer.draw(back,multiply(transform,pose(0,rearR,-axle,0,spin)));
      renderer.draw(front,multiply(frontAxle,pose(0,frontR,0,0,spin)));
      for(const side of [-1,1]){
        const x=side*forkX;
        const lower=transformPoint(frontAxle,[x,frontR-.015,.031]);
        const upper=transformPoint(head,[x,seatY+.12,-.235]);
        const collar=upper.map((value,i)=>value+(lower[i]-value)*.72);
        suspensionLink(renderer,forkTube,lower,upper);
        suspensionLink(renderer,forkSlider,collar,upper);
        suspensionLink(renderer,swingArm,transformPoint(transform,[side*.125,rearR,-axle]),
          transformPoint(chassis,[side*.125,.55,-.03]));
      }
      if(showRider) renderer.draw(person,chassis);
    },
    dispose(){for(const m of [whole,person,steering,front,back,forkTube,forkSlider,swingArm,metal,runningLights]) renderer.dispose(m)}
  };
}
