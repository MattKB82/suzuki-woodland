import {clamp} from './render.js?v=070';

export function makeSuspension(){
  return {front:0,rear:0,frontSpeed:0,rearSpeed:0,distance:0};
}

// Presentation only. The lap and contact solver still use the unmodified wheel plane.
export function stepSuspension(state,rider,control,dt,landingSpeed=0){
  const speed=Math.abs(rider.speed);
  state.distance+=speed*dt;
  const texture=Math.min(1,speed*.06);
  const frontBump=(Math.sin(state.distance*4.9)*.008+Math.sin(state.distance*9.2)*.004)*texture;
  const rearBump=(Math.sin((state.distance-1.5)*4.9)*.009+Math.sin((state.distance-1.5)*9.2)*.004)*texture;
  const onGround=!rider.airborne;
  if(landingSpeed>0){
    state.frontSpeed+=Math.min(4.8,landingSpeed*1.04);
    state.rearSpeed+=Math.min(3.1,landingSpeed*.68);
  }
  const frontTarget=onGround?frontBump+control.brake*.075-control.throttle*.013:-.035;
  const rearTarget=onGround?rearBump+control.throttle*.034-control.brake*.017:-.028;
  spring(state,'front',frontTarget,.17,dt);
  spring(state,'rear',rearTarget,.15,dt);
}
function spring(state,part,target,travel,dt){
  const velocity=part+'Speed';
  state[velocity]+=((target-state[part])*245-state[velocity]*20)*dt;
  const compression=state[part]+state[velocity]*dt;
  state[part]=clamp(compression,-.049,travel);
  if(state[part]!==compression) state[velocity]=0;
}
