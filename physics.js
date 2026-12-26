import {clamp, mix} from './render.js?v=100';
import {nearest} from './tracks.js?v=111';

export const angle = value => Math.atan2(Math.sin(value),Math.cos(value));
export const RESET_PENALTY = 5;
export const CUT_PENALTY = 3;

export function spawn(gate, distance=9) {
  return {x:gate.x-gate.dx*distance,z:gate.z-gate.dz*distance,
    yaw:Math.atan2(gate.dx,gate.dz),heading:Math.atan2(gate.dx,gate.dz),
    speed:0, steer:0,lean:0,pitch:0,slide:false,points:0,combo:0,spin:0,
    brakeHold:0,impact:false,launchLocked:false,rideY:null,verticalSpeed:0,airborne:false,airLift:0};
}

export function recoveryPoint(circuit,timer,rider){
  const {points,gates}=circuit;
  if(!timer) return nearest(points,rider.x,rider.z).near;
  const cleared=timer.start===null?0:(timer.expected||gates.length)-1;
  const index=points.indexOf(gates[cleared].base??gates[cleared]);
  const direction=timer.start===null?-1:1;
  const step=timer.start===null?3:2;
  if(points.open&&timer.start===null){return points.find(p=>p.s>=Math.max(0,gates[0].s-5))??points[0];}
  return points[points.open?Math.min(points.length-1,index+step):(index+direction*step+points.length)%points.length];
}

function blocksMovement(s,nextX,nextZ,oldYaw,vehicle,obstacles){
  const quad=vehicle.kind==='quad';
  const width=quad?.68:.30;
  const front=quad?.66:.79;
  const travel=Math.hypot(nextX-s.x,nextZ-s.z);
  for(const obstacle of obstacles){
    const limit=obstacle.radius+width+front+travel;
    if(Math.abs(obstacle.x-s.x)>limit||Math.abs(obstacle.z-s.z)>limit) continue;
    const radius=(obstacle.radius+width)**2;
    for(const offset of [-front,0,front]){
      const ax=s.x+Math.sin(oldYaw)*offset-obstacle.x;
      const az=s.z+Math.cos(oldYaw)*offset-obstacle.z;
      const bx=nextX+Math.sin(s.yaw)*offset-obstacle.x;
      const bz=nextZ+Math.cos(s.yaw)*offset-obstacle.z;
      const ux=bx-ax, uz=bz-az;
      const dot=ax*ux+az*uz;
      // Permit a chassis already touching an obstacle to move away.
      if(ax*ax+az*az<radius&&dot>=0) continue;
      const t=clamp(-dot/(ux*ux+uz*uz||1),0,1);
      if((ax+t*ux)**2+(az+t*uz)**2<radius) return true;
    }
  }
  return false;
}

export class TrackLimits {
  excursion=null;
  lastProgress=null;

  clear(){this.excursion=null;this.lastProgress=null}

  check(circuit,width,previous,rider,dt){
    const position=nearest(circuit.points,rider.x,rider.z);
    const depth=position.distance-width/2;
    if(depth<=.25&&!this.excursion){this.lastProgress=position.progress;return null}
    const trip=this.excursion??={start:this.lastProgress??position.progress,distance:0,time:0,depth:0,penalized:false};
    trip.distance+=Math.hypot(rider.x-previous.x,rider.z-previous.z);
    trip.time+=dt;
    trip.depth=Math.max(trip.depth,depth);
    const forward=((position.progress-trip.start+circuit.length*1.5)%circuit.length)-circuit.length/2;
    const skip=(forward>35&&forward>trip.distance*1.45+8)||(trip.depth>14&&trip.distance>18);
    const cut=trip.distance>12||(trip.depth>2.25&&trip.distance>4&&trip.time>.28);
    let outcome=null;
    if(skip) outcome='invalid';
    else if(cut&&!trip.penalized){trip.penalized=true;outcome='penalty'}
    if(depth<=.10){this.excursion=null;this.lastProgress=position.progress}
    return outcome;
  }
}

function stepAir(s,track,fromX,fromZ,dt){
  const floor=track.height(s.x,s.z);
  if(s.airborne&&!s.impact){
    s.verticalSpeed-=9.81*dt;
    const next=s.rideY+s.verticalSpeed*dt;
    if(next>floor){
      s.rideY=next;
      s.airLift=Math.max(s.airLift,next-floor);
      return;
    }
  }else if(!s.impact&&s.speed>=9&&track.takeoff?.(fromX,fromZ,s.x,s.z)){
    s.verticalSpeed=track.launchBoost?Math.min(2.9,s.speed*track.launchBoost):Math.min(1.25,s.speed*.075);
    s.rideY=floor;
    s.airborne=true;
    return;
  }
  s.rideY=floor;
  s.verticalSpeed=0;
  s.airborne=false;
  s.airLift=0;
}

export function stepRide(s,control,v,track,circuit,dt){
  const position=nearest(circuit.points,s.x,s.z);
  const off=position.distance>track.width/2;
  const fromX=s.x,fromZ=s.z;
  const floating=s.airborne;
  const grip=off?.31:(track.id==='hamamatsu'&&position.near.z>0?1:track.grip)*(track.surface==='Tarmac'||track.id==='hamamatsu'&&position.near.z>0?v.road:v.dirt);
  const top=v.max*(off?.29:(.72+.28*Math.min(1,grip)));
  const ratio=Math.max(0,s.speed)/top;
  const throttle=control.throttle>.06?control.throttle:0;
  if(throttle) s.launchLocked=false;
  const braking=control.brake>.1&&!s.launchLocked;
  s.brakeHold=braking&&!throttle&&s.speed<=0?s.brakeHold+dt:0;
  const oldYaw=s.yaw;
  const fx=Math.sin(s.heading),fz=Math.cos(s.heading);
  const slope=(track.height(s.x+fx,s.z+fz)-track.height(s.x-fx,s.z-fz))/2;
  const force=throttle*v.power*(floating?.16:1)*(1-.88*Math.min(1,ratio)**1.75)-
    control.brake*(floating?0:11+grip*4)-(.5+2.8*ratio**2)-(floating?0:slope*3.8)-(off?4.0:0);
  if(s.brakeHold>=.4){
    s.speed=Math.max(-4,s.speed-dt*(1.5+control.brake*2.5));
  }else if(s.speed<0){
    s.speed=Math.min(0,s.speed+dt*(5+throttle*5));
  }else if(s.speed>0||throttle){
    s.speed=clamp(s.speed+dt*(force-(control.drift&&!floating?1.9:0)),0,v.max*1.025);
  }
  if(off&&s.speed>top) s.speed=mix(s.speed,top,1-Math.exp(-dt*2.9));
  s.steer=mix(s.steer,control.steer,1-Math.exp(-dt*8));
  const skid=!floating&&control.drift&&s.speed>5;
  const assist=skid?1.42:1;
  const speed=Math.abs(s.speed);
  const turn=s.steer*v.agility*assist*Math.min(speed*.21,1.45)/(1+speed*.046)*Math.sign(s.speed)*(floating?.25:1);
  s.yaw+=turn*dt;
  const rotation=angle(s.yaw-s.heading);
  const response=skid?(1.12+grip*.45):(3.0+grip*3);
  s.heading+=clamp(rotation*response,-2.4,2.4)*dt;
  const motionYaw=s.speed<0?s.yaw:s.heading;
  const nextX=clamp(s.x+Math.sin(motionYaw)*s.speed*dt,-285,285);
  const nextZ=clamp(s.z+Math.cos(motionYaw)*s.speed*dt,-285,285);
  s.impact=s.speed!==0&&blocksMovement(s,nextX,nextZ,oldYaw,v,circuit.obstacles);
  if(s.impact){
    s.speed=0;
    s.yaw=oldYaw;
    s.heading=oldYaw;
  }else{
    s.x=nextX;
    s.z=nextZ;
  }
  stepAir(s,track,fromX,fromZ,dt);
  const slip=Math.abs(angle(s.yaw-s.heading));
  s.slide=skid&&!off&&!s.airborne&&s.speed>6&&slip>.075;
  s.combo=s.slide?s.combo+dt:0;
  if(s.slide) s.points+=slip*s.speed*dt*22*Math.min(3,1+s.combo*.4);
  const targetLean=clamp(-turn*speed*.038,-.49,.49)*(v.kind==='quad'?.24:1);
  s.lean=mix(s.lean,targetLean,1-Math.exp(-dt*6));
  const grade=(track.height(s.x+Math.sin(s.yaw),s.z+Math.cos(s.yaw))-
    track.height(s.x-Math.sin(s.yaw),s.z-Math.cos(s.yaw)))*.5;
  s.pitch=mix(s.pitch,s.airborne?-Math.atan2(s.verticalSpeed,Math.max(4,s.speed)):-Math.atan(grade)+(control.brake*.07-throttle*.024),1-Math.exp(-dt*6));
  s.spin=(s.spin+s.speed*dt/.34)%(Math.PI*2);
  return off;
}

function gateCrossing(gate,width,a,b){
  const prev=(a.x-gate.x)*gate.dx+(a.z-gate.z)*gate.dz;
  const next=(b.x-gate.x)*gate.dx+(b.z-gate.z)*gate.dz;
  if(prev>=0||next<0) return null;
  const f=-prev/(next-prev), x=mix(a.x,b.x,f), z=mix(a.z,b.z,f);
  return Math.abs((x-gate.x)*gate.dz-(z-gate.z)*gate.dx)<=width/2?f:null;
}

export class LapTimer {
  constructor(gates,width,resetOnMiss=false,open=false) {
    this.resetOnMiss=resetOnMiss; this.open=open; this.finished=false;
    this.gates=gates;
    this.width=width;
    this.expected=0;
    this.start=null;
    this.last=null;
    this.laps=0;
    this.elapsed=0;
    this.penalty=0;
    this.invalid=false;
    this.invalidReason='';
  }
  addResetPenalty(){this.penalty+=RESET_PENALTY}
  invalidate(reason){
    if(this.invalid) return false;
    this.invalid=true;
    this.invalidReason=reason;
    return true;
  }
  tick(a,b,dt){
    if(this.finished)return null;
    this.elapsed+=dt;
    const crossings=this.gates.flatMap((g,index)=>{
      if(this.start===null&&index!==0) return [];
      const f=gateCrossing(g,g.width??this.width,a,b);
      return f===null?[]:[{index,f}];
    }).sort((a,b)=>a.f-b.f);
    let event=null;
    for(const {index,f} of crossings){
      const at=this.elapsed-dt*(1-f);
      if(this.resetOnMiss&&this.start!==null&&index!==this.expected){
        if(index===0||this.expected!==0&&index>this.expected) return {type:'recovery'};
        continue;
      }
      if(index===0){
        if(this.start===null) event={type:'start'};
        else {
          if(this.expected!==0||this.invalid) event={type:'missed',reason:this.invalidReason||'CHECKPOINT MISSED'};
          else {
            this.last=at-this.start+this.penalty;
            this.laps++;
            event={type:'lap',time:this.last};
          }
          this.penalty=0;
        }
        this.start=at;
        this.expected=1;
        this.invalid=false;
        this.invalidReason='';
      }else if(!this.invalid){
        if(index===this.expected){
          if(this.open&&index===this.gates.length-1){this.last=at-this.start+this.penalty;this.finished=true;this.laps++;return {type:'lap',time:this.last};}
          this.expected=(this.expected+1)%this.gates.length;
          event={type:'gate'};
        }else {
          this.invalidate('CHECKPOINT MISSED');
          event={type:'missed',reason:this.invalidReason};
        }
      }
    }
    return event;
  }
  get current(){return this.finished?this.last:this.start===null?null:this.elapsed-this.start+this.penalty}
}
