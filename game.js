import {Renderer,Mesh,colour,pose,mix,clamp} from './render.js?v=2';
import {fitViewport} from './viewport.js';
import {tracks,makeTrack} from './tracks.js?v=7';
import {vehicles,buildVehicle} from './vehicles.js?v=7';
import {RideSound} from './sound.js?v=7';
import {Leaderboard,riderName} from './leaderboard.js?v=5';
import {TouchRide,protectRideSurface} from './touch.js?v=3';
import {buildCrashRider,startCrash,stepCrash,drawCrashRider,CRASH_SECONDS} from './crash.js';
import {buildSpectators,moveSpectators,drawSpectators} from './spectators.js';
import {spawn,stepRide,LapTimer,TrackLimits,angle,recoveryPoint,RESET_PENALTY,CUT_PENALTY} from './physics.js?v=7';
import {makeSuspension,stepSuspension} from './suspension.js';
import {RaceController,actions,buttonName,navigateMenu} from './controller.js';

const el=id=>document.getElementById(id);
fitViewport(document.documentElement);
const vehicleButtons=vehicles.map((vehicle,i)=>{
  const button=document.createElement('button');
  const name=document.createElement('strong');
  const type=document.createElement('small');
  name.textContent=vehicle.name;
  type.textContent=vehicle.kind==='de'?'Adventure twin':'Dual-sport';
  button.append(name,type);
  button.addEventListener('click',()=>selectVehicle(i));
  el('vehicles').append(button);
  return button;
});
const sound=new RideSound();
const controller=new RaceController();
const limits=new TrackLimits();
const board=new Leaderboard();
const touch=new TouchRide(el('touch-pads'));
const nameField=el('rider-name');
const boardDialog=el('leaderboard');
const boardStatus=el('board-status');
let boardBike=0, riderDisplay='', sessionBest=null;
let stoppedFor=0, recoveryArmed=false, peopleMesh, crashMesh, crash=null;
let suspension=makeSuspension();
try{nameField.value=localStorage.getItem('suzuki-woodland-rider')||''}catch{}
const time=t=>Number.isFinite(t)&&t>=0?(() => {
  const ms=Math.round(t*1000);
  return String(Math.floor(ms/60000)).padStart(2,'0')+':'+String(Math.floor(ms/1000)%60).padStart(2,'0')+'.'+String(ms%1000).padStart(3,'0');
})():'—';

let renderer,circuit,trackMesh,vehicleMesh,shadow,rider,timer;
let vehicleIndex=0, screen='garage', firstPerson=false;
protectRideSurface(el('game-viewport'),()=>screen==='riding');
let noticeUntil=0, cameraYaw=0, eye, off=false;
const map=el('map').getContext('2d');
const keys=new Set();
const resetButton=el('track-reset');
const resetHoldSeconds=1;
let resetPointer=null, resetHeldFor=0, resetLatched=false;
const attributes=[
  ['Speed','max',[35,42,48,52]],
  ['Acceleration','power',[8,8.8,9.3,10]],
  ['Agility','agility',[.87,.93,.99,1.09]],
  ['Tarmac grip','road',[.89,.95,1.03,1.11]],
  ['Off-road grip','dirt',[.76,.84,1.04,1.14]],
];
const stats=attributes.map(([name,key,thresholds])=>{
  const label=document.createElement('dt');
  const value=document.createElement('dd');
  label.textContent=name;
  el('vehicle-stats').append(label,value);
  return {key,thresholds,value};
});
const track=()=>tracks[0], vehicle=()=>vehicles[vehicleIndex];
const displayMs=ms=>time(ms===null?null:ms/1000);
const showNotice=(message,seconds=2.2)=>{
  el('notice').textContent=message;
  noticeUntil=performance.now()+seconds*1000;
};
function buildCircuit() {
  circuit=makeTrack(track());
  trackMesh=renderer.upload(circuit.mesh);
  el('circuit-meta').textContent='Gravel · '+Math.round(circuit.length)+' m · '+(circuit.gates.length-1)+' checkpoints';
  el('checkpoints').max=circuit.gates.length-1;
}
function updateGarage(){
  el('vehicle-note').textContent=vehicle().colourway+' · '+vehicle().note;
  for(const {key,thresholds,value} of stats){
    const stars=1+thresholds.filter(min=>vehicle()[key]>=min).length;
    value.textContent='★'.repeat(stars)+'☆'.repeat(5-stars);
    value.setAttribute('aria-label',stars+' out of 5 stars');
  }
  updateGarageScores();
}
function selectVehicle(i){
  if(!renderer) return;
  vehicleIndex=i;
  vehicleButtons.forEach((button,index)=>button.setAttribute('aria-pressed',String(index===i)));
  vehicleMesh?.dispose();
  vehicleMesh=buildVehicle(renderer,vehicle());
  updateGarage();
}
function updateGarageScores(){
  el('garage-best').textContent=displayMs(board.personal(riderName(nameField.value),vehicle().id));
  el('overall-best').textContent=displayMs(board.overall(vehicle().id));
  el('overall-label').textContent=board.shared===null?'DEVICE BEST':'OVERALL BEST';
  el('garage-board-status').textContent=board.shared===null?'Shared scores unavailable · device scores shown':'Shared leaderboard connected';
}
const boardButtons=vehicles.map((bike,index)=>{
  const button=document.createElement('button');
  button.type='button';
  button.textContent=bike.name;
  button.onclick=()=>{boardBike=index;renderBoard()};
  el('board-bikes').append(button);
  return button;
});
function renderBoard(){
  const bike=vehicles[boardBike];
  boardButtons.forEach((button,index)=>button.setAttribute('aria-pressed',String(index===boardBike)));
  boardStatus.textContent=board.shared===null?'Shared scores unavailable · device scores shown':'Shared leaderboard · fastest lap per rider';
  el('board-personal').textContent='Your best · '+displayMs(board.personal(riderName(nameField.value),bike.id));
  const body=el('board-rows');
  body.replaceChildren();
  const entries=board.entries.filter(row=>row.bike===bike.id).slice(0,50);
  for(const [i,row] of entries.entries()){
    const entry=document.createElement('tr');
    for(const value of [i+1,row.name,displayMs(row.ms)]){
      const cell=document.createElement('td');
      cell.textContent=String(value);
      entry.append(cell);
    }
    body.append(entry);
  }
  if(!entries.length){
    const row=document.createElement('tr'), cell=document.createElement('td');
    cell.colSpan=3;
    cell.textContent='No times submitted yet';
    row.append(cell);
    body.append(row);
  }
}
async function refreshScores(){
  await board.refresh(riderName(nameField.value));
  updateGarageScores();
  if(boardDialog.open) renderBoard();
}
async function openBoard(useCurrentBike=true){
  if(useCurrentBike) boardBike=vehicleIndex;
  renderBoard();
  if(!boardDialog.open) boardDialog.showModal();
  await refreshScores();
}
el('open-board').onclick=()=>openBoard();
el('close-board').onclick=()=>boardDialog.close();
nameField.addEventListener('input',()=>{
  nameField.setCustomValidity('');
  el('name-error').hidden=true;
  updateGarageScores();
});
nameField.addEventListener('change',refreshScores);
el('entry').addEventListener('submit',event=>{event.preventDefault();start()});

const options=el('options');
const bindingRows=actions.map(([key,label])=>{
  const term=document.createElement('dt'),value=document.createElement('dd'),button=document.createElement('button');
  term.textContent=label;
  button.type='button';
  button.onclick=()=>{
    controller.listening=key;
    el('binding-status').textContent='Press a controller button for '+label+'.';
  };
  value.append(button);
  el('controller-bindings').append(term,value);
  return {key,button};
});
function updateOptions(){
  for(const {key,button} of bindingRows) button.textContent=buttonName(controller.bindings[key]);
  el('steering-stick').textContent='Steering · '+(controller.steering==='right'?'Right stick':'Left stick');
  el('menu-music').textContent='Menu music · '+(sound.music?'On':'Off');
  el('menu-music').setAttribute('aria-pressed',String(sound.music));
  updateGarageAudio();
}
function clearBindingPrompt(){
  controller.listening=null;
  el('binding-status').textContent='';
}
function openOptions(){
  sound.unlock();
  clearBindingPrompt();
  updateOptions();
  options.showModal();
}
el('open-options').onclick=el('pause-options').onclick=openOptions;
el('close-options').onclick=()=>options.close();
options.addEventListener('close',clearBindingPrompt);
el('default-bindings').onclick=()=>{controller.reset();clearBindingPrompt();updateOptions()};
el('steering-stick').onclick=()=>{
  controller.steering=controller.steering==='left'?'right':'left';
  controller.save();
  updateOptions();
};
el('menu-music').onclick=()=>{sound.toggleMusic();sound.unlock().then(updateOptions)};
function updateGarageAudio(){
  const button=el('garage-audio');
  const ready=sound.context?.state==='running';
  button.textContent=!ready||sound.muted?'Enable audio':sound.music?'Music on':'Music off';
  button.setAttribute('aria-pressed',String(ready&&!sound.muted&&sound.music));
}
function unlockAudio(){
  if(sound.muted||sound.context?.state==='running') return;
  sound.unlock().then(updateGarageAudio);
}
for(const type of ['click','touchend','keydown']){
  addEventListener(type,unlockAudio,{passive:true});
}
el('garage-audio').onclick=()=>{
  if(sound.muted){
    sound.muted=false;
    el('sound').textContent='Mute';
    el('sound').setAttribute('aria-pressed','false');
  }else if(sound.context?.state==='running') sound.toggleMusic();
  else if(!sound.music) sound.toggleMusic();
  sound.unlock().then(updateOptions);
};

function start(){
  if(!renderer||screen!=='garage') return;
  if(boardDialog.open||options.open) return;
  riderDisplay=riderName(nameField.value);
  if(!riderDisplay){
    el('name-error').hidden=false;
    nameField.focus();
    return;
  }
  try{localStorage.setItem('suzuki-woodland-rider',riderDisplay)}catch{}
  sound.unlock();
  sessionBest=null;
  el('submit-status').textContent='Times are saved automatically at the finish.';
  firstPerson=false;
  restart();
}
function restart(){
  if(!renderer||!riderDisplay||options.open) return;
  keys.clear();
  touch.clear();
  screen='riding';
  el('game-viewport').classList.add('ride-active');
  rider=null;
  clearResetHold();
  setCrash(null);
  el('garage').hidden=true;
  el('hud').hidden=false;
  el('overlay').hidden=true;
  timer=new LapTimer(circuit.gates,track().width);
  placeRider(recoveryPoint(circuit,timer));
  rider.launchLocked=true;
  showNotice('Cross the start line');
  el('session-label').textContent='TIME TRIAL · '+track().name;
}
function placeRider(point){
  const points=rider?.points??0, launchLocked=rider?.launchLocked??false;
  rider=spawn(point,0);
  rider.points=points;
  rider.launchLocked=launchLocked;
  cameraYaw=rider.yaw; eye=null; off=false;
  recoveryArmed=false; stoppedFor=0;
  suspension=makeSuspension();
  limits.clear();
}
function recover(message='Track reset'){
  placeRider(recoveryPoint(circuit,timer));
  timer.addResetPenalty();
  showNotice(message+' · +'+RESET_PENALTY+' seconds');
}
function setCrash(value){
  crash=value;
  el('touch-pads').dataset.crash=String(Boolean(value));
  resetButton.disabled=Boolean(value);
}
function beginCrash(speed){
  setCrash(startCrash(rider,vehicleMesh.seatY,speed,track().height));
  clearResetHold();
  touch.clear();
  stoppedFor=0;
  eye=null;
  sound.cue('impact',speed);
  showNotice('Crash · resetting to track',CRASH_SECONDS+.15);
}
function updateAutomaticReset(dt){
  if(Math.abs(rider.speed)>.35){
    recoveryArmed=true;
    stoppedFor=0;
  }else if(!resetLatched&&recoveryArmed){
    stoppedFor+=dt;
    if(stoppedFor>=5) recover('Auto reset');
  }
}
function clearResetHold(){
  resetPointer=null;
  resetHeldFor=0;
  resetLatched=false;
}
function updateResetHold(held,dt){
  if(!held){
    resetHeldFor=0;
    resetLatched=false;
  }else if(!resetLatched){
    resetHeldFor+=dt;
    if(resetHeldFor>=resetHoldSeconds){
      recover();
      resetLatched=true;
    }
  }
  resetButton.style.setProperty('--hold',Math.min(1,resetHeldFor/resetHoldSeconds)*100+'%');
}
function pause(){
  if(screen==='garage'||options.open) return;
  screen=screen==='riding'?'paused':'riding';
  el('game-viewport').classList.toggle('ride-active',screen==='riding');
  el('overlay').hidden=screen!=='paused';
  keys.clear();
  clearResetHold();
  touch.clear();
  if(screen==='paused'){
    el('session-best').textContent=time(sessionBest);
    el('resume').focus();
  }
  else el('pause').blur();
}
function camera(){
  firstPerson=!firstPerson; eye=null;
  showNotice(firstPerson?'First person':'Chase camera',1.1);
}
function quit(){
  setCrash(null);
  touch.clear();
  screen='garage';keys.clear();
  el('game-viewport').classList.remove('ride-active');
  clearResetHold();
  el('hud').hidden=true;el('overlay').hidden=true;el('garage').hidden=false;
  updateGarage();updateGarageAudio();el('start').focus();
}
el('touch-camera').onclick=camera;
el('restart').onclick=restart;
addEventListener('online',async()=>{
  await board.retry();
  refreshScores();
});
el('sound').onclick=()=>{
  sound.muted=!sound.muted;
  el('sound').textContent=sound.muted?'Unmute':'Mute';
  el('sound').setAttribute('aria-pressed',String(sound.muted));
  if(!sound.muted) sound.unlock();
};
el('pause').onclick=el('resume').onclick=pause;
el('quit').onclick=quit;
resetButton.addEventListener('pointerdown',e=>{
  if(e.button!==0||screen!=='riding'||crash) return;
  if(e.pointerType==='touch'){
    recover();
    return;
  }
  resetPointer=e.pointerId;
  resetButton.setPointerCapture(e.pointerId);
});
for(const event of ['pointerup','pointercancel','lostpointercapture']){
  resetButton.addEventListener(event,e=>{if(e.pointerId===resetPointer) resetPointer=null});
}
for(const event of ['keydown','keyup']){
  resetButton.addEventListener(event,e=>{
    if(e.code!=='Enter'&&e.code!=='Space') return;
    e.preventDefault();
    e.stopPropagation();
    if(screen==='riding'){
      if(event==='keydown') keys.add('KeyR');
      else keys.delete('KeyR');
    }
  });
}
resetButton.addEventListener('blur',()=>keys.delete('KeyR'));

const handled=new Set(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space','KeyC','KeyR','KeyF','Escape','KeyB']);
addEventListener('keydown',e=>{
  if(screen==='garage'||options.open||!handled.has(e.code)) return;
  e.preventDefault();
  if(e.code==='Escape'&&!e.repeat){pause();return}
  if(screen!=='riding') return;
  if(!e.repeat&&sound.context?.state!=='running') sound.unlock();
  keys.add(e.code);
  if(e.code==='KeyC'&&!e.repeat) camera();
  if(e.code==='KeyF'&&!e.repeat) restart();
});
addEventListener('keyup',e=>keys.delete(e.code));
addEventListener('blur',()=>{if(screen==='riding')pause();keys.clear()});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&screen==='riding')pause()});
function input(){
  const pad=Array.from(navigator.getGamepads?.()??[]).find(Boolean);
  const state=controller.sample(pad);
  if(options.open){
    if(controller.listening){
      const index=state.pressed.findIndex(Boolean);
      if(index>=0){controller.remap(controller.listening,index);clearBindingPrompt();updateOptions()}
    }else if(state.pressed[1]) options.close();
    else navigateMenu(options,state.nav,state.pressed[0]);
  }else if(boardDialog.open){
    if(state.pressed[1]) boardDialog.close();
    else navigateMenu(boardDialog,state.nav,state.pressed[0]);
  }else if(screen==='garage'){
    navigateMenu(el('garage'),state.nav,state.pressed[0]);
  }else if(screen==='paused'){
    if(state.pressed[1]||state.hit('pause')) pause();
    else navigateMenu(el('overlay'),state.nav,state.pressed[0]);
  }else{
    if(state.hit('pause')) pause();
    else if(state.hit('restart')) restart();
    else if(state.hit('camera')) camera();
  }
  const left=keys.has('KeyA')||keys.has('ArrowLeft'),right=keys.has('KeyD')||keys.has('ArrowRight');
  return {
    reset:keys.has('KeyR')||state.down('reset')||resetPointer!==null,
    steer:clamp(Number(left)-Number(right)-state.steer+touch.steer,-1,1),
    brake:Math.max(state.level('brake'),touch.brake,Number(keys.has('KeyS')||keys.has('ArrowDown'))),
    throttle:Math.max(state.level('throttle'),touch.throttle,Number(keys.has('KeyW')||keys.has('ArrowUp'))),
    drift:touch.drift||keys.has('Space')||state.down('drift'),
    behind:keys.has('KeyB')||state.down('behind'),
  };
}
function tick(control,dt){
  const prev={x:rider.x,z:rider.z};
  const impactSpeed=Math.abs(rider.speed), wasAirborne=rider.airborne;
  const verticalSpeed=rider.verticalSpeed;
  off=stepRide(rider,control,vehicle(),track(),circuit,dt);
  if(rider.impact){
    beginCrash(impactSpeed);
    return;
  }
  const landingSpeed=wasAirborne&&!rider.airborne?Math.max(0,-verticalSpeed):0;
  if(landingSpeed>.75) sound.cue('land');
  stepSuspension(suspension,rider,control,dt,landingSpeed);
  if(timer.start!==null&&!timer.invalid){
    const outcome=limits.check(circuit,track().width,prev,rider,dt);
    if(outcome==='invalid'){
      timer.invalidate('MAJOR CORNER CUT');
      showNotice('Major corner cut · lap invalid');
    }else if(outcome==='penalty'){
      timer.penalty+=CUT_PENALTY;
      showNotice('Corner cut · +'+CUT_PENALTY+' seconds');
    }
  }
  const result=timer.tick(prev,rider,dt);
  if(result) sound.cue(result.type);
  if(result?.type==='lap'){
    const row={bike:vehicle().id,name:riderDisplay,ms:Math.round(result.time*1000)};
    const status=el('submit-status');
    status.textContent='Lap saved · syncing score…';
    board.submit(row).then(result=>{
      if(riderDisplay!==row.name||vehicle().id!==row.bike) return;
      status.textContent=result==='shared'?'Lap synced to the leaderboard.':
        result==='device'?'Lap saved on this device · sync pending.':'Lap kept for this session · sync pending.';
      updateGarageScores();
      if(boardDialog.open) renderBoard();
    });
    if(sessionBest===null||result.time<sessionBest){
      sessionBest=result.time;
      showNotice('Session best · '+time(result.time),3);
    }else showNotice('Lap complete · '+time(result.time),3);
    limits.clear();
  } else if(result?.type==='start'){limits.clear();showNotice('Lap 1')}
  else if(result?.type==='missed'){limits.clear();showNotice(result.reason,3)}
}
function drawMap(s){
  const center=90,scale=.51;
  map.clearRect(0,0,180,130);
  map.beginPath();
  circuit.points.forEach((p,i)=>map[i?'lineTo':'moveTo'](center-p.x*scale,65+p.z*scale));
  map.closePath();map.strokeStyle='#a9c3df';map.lineWidth=2.5;map.stroke();
  const gate=circuit.gates[timer.expected];
  map.fillStyle='#71b0ff';
  map.fillRect(center-gate.x*scale-3,62+gate.z*scale,6,6);
  map.fillStyle='#ffd94d';map.beginPath();map.arc(center-s.x*scale,65+s.z*scale,3.6,0,2*Math.PI);map.fill();
}
function updateHUD(now){
  el('lap-time').textContent=time(timer.current);
  el('last-time').textContent=time(timer.last);
  el('best-time').textContent=time(sessionBest);
  el('gate').textContent=timer.invalid?timer.invalidReason+' · Lap invalid':timer.start===null?'Waiting for start':('Lap '+(timer.laps+1)+' · '+(timer.expected?'Checkpoint '+timer.expected+'/'+(circuit.gates.length-1):'Finish line'));
  const checkpoints=el('checkpoints');
  checkpoints.hidden=timer.start===null||timer.invalid;
  checkpoints.value=timer.expected===0?circuit.gates.length-1:timer.expected-1;
  el('penalty').hidden=timer.penalty===0;
  el('penalty').textContent='PENALTY +' + timer.penalty + ' s';
  const notice=el('auto-reset');
  notice.hidden=stoppedFor<2;
  if(!notice.hidden){
    el('auto-reset-count').textContent='Auto reset in '+Math.ceil(5-stoppedFor);
    el('auto-reset-hint').textContent=touch.active?'Tap Reset to Track to recover now':'Hold R to reset now';
  }
  const rpm=Math.abs(rider.speed)/vehicle().max*5.74;
  el('mph').textContent=Math.round(Math.abs(rider.speed)*2.236936);
  el('gear').textContent=rider.speed<0?'R':Math.min(6,1+Math.floor(rpm));
  el('rpm').style.setProperty('--rpm',Math.min(100,30+(rpm%1)*70)+'%');
  el('points').textContent=Math.floor(rider.points).toLocaleString('en-GB');
  el('slide').textContent=rider.slide?'CONTROLLED DRIFT ×'+Math.min(3,1+rider.combo*.4).toFixed(1):crash?'RESETTING TO TRACK':off?'OFF TRACK · SLOWDOWN':rider.airLift>.09?'AIRBORNE':'';
  if(now>=noticeUntil) el('notice').textContent='';
  drawMap(rider);
}
function render(now,dt,behind=false){
  const garage=screen==='garage';
  const s=garage?spawn(circuit.points[10],0):rider;
  const ground=track().height(s.x,s.z)+.19, rideY=(s.rideY??ground-.19)+.19, sx=Math.sin(s.yaw), cz=Math.cos(s.yaw);
  const cockpit=firstPerson&&!behind&&!crash;
  const movement=garage||crash?null:suspension;
  const bodyDip=movement?(movement.front+movement.rear)*.5:0;
  let cam,target,fov=.96;
  if(garage){
    const grade=(track().height(s.x+sx,s.z+cz)-track().height(s.x-sx,s.z-cz))*.5;
    s.pitch=-Math.atan(grade);
    const orbit=s.yaw-1.28+Math.sin(now*.00022)*.19;
    const distance=4.8;
    cam=[s.x-Math.sin(orbit)*distance,ground+1.58,s.z-Math.cos(orbit)*distance];
    target=[s.x+Math.cos(orbit)*1.43,ground+.77,s.z-Math.sin(orbit)*1.43];
    fov=.8;
  } else if(cockpit){
    cam=[s.x-sx*.24,rideY+vehicleMesh.seatY+.47-bodyDip*.65,s.z-cz*.24];
    target=[s.x+sx*14,cam[1]-1.92-s.pitch*10,s.z+cz*14];
    fov=1.10+rider.speed*.002;
  } else {
    cameraYaw+=angle(s.heading-cameraYaw)*(1-Math.exp(-dt*5));
    const a=cameraYaw+(behind&&!crash?Math.PI:0),fx=Math.sin(a),fz=Math.cos(a),distance=4.5+s.speed*.035;
    cam=[s.x-fx*distance,rideY+2.42+s.speed*.012-bodyDip*.2,s.z-fz*distance];
    target=[s.x+fx*2.4,rideY+.98,s.z+fz*2.4];
    if(crash){
      const torso=crash.points[1];
      target=[mix(s.x,torso.x,.65),mix(ground+.55,torso.y,.70),mix(s.z,torso.z,.65)];
    }
  }
  if(!garage&&!cockpit){
    eye=eye?eye.map((v,i)=>mix(v,cam[i],1-Math.exp(-dt*14))):cam;
    cam=eye;
    cam[1]=Math.max(cam[1],track().height(cam[0],cam[2])+1.35);
  } else eye=null;
  renderer.begin(cam,target,fov,colour(track().sky),cockpit?s.lean*.24:0);
  renderer.draw(trackMesh);
  drawSpectators(renderer,peopleMesh,circuit.spectators,s,track().height,now);
  renderer.draw(shadow,pose(s.x,ground+.019,s.z,s.yaw,s.pitch));
  const fall=crash?1-Math.exp(-crash.time*6):0;
  const roll=crash?mix(s.lean,crash.side*1.42,fall):s.lean;
  vehicleMesh.draw(pose(s.x,rideY+fall*.19,s.z,s.yaw,s.pitch,roll),s.steer*.3,s.spin,!garage&&!cockpit&&!crash,movement);
  if(crash) drawCrashRider(renderer,crashMesh,crash,s.yaw);
}
let last=0, accumulator=0;
const fixed=1/120;
function frame(now){
  const dt=clamp((now-(last||now))/1000,0,.12);last=now;
  const control=input();
  if(screen==='riding'){
    accumulator+=dt;
    while(accumulator>=fixed){
      if(crash){
        stepCrash(crash,fixed,track().height);
        if(crash.time>=CRASH_SECONDS){
          setCrash(null);
          recover('Crash recovery');
        }
      }else{
        updateResetHold(control.reset,fixed);
        tick(resetLatched?{...control,throttle:0,brake:0}:control,fixed);
        if(!crash) updateAutomaticReset(fixed);
      }
      moveSpectators(circuit.spectators,rider,fixed);
      accumulator-=fixed;
    }
    updateHUD(now);
  }else accumulator=0;
  sound.frame(screen==='riding',rider,vehicle(),resetLatched||crash?0:control.throttle,off,screen==='garage');
  if(screen!=='paused') render(now,dt,control.behind);
  requestAnimationFrame(frame);
}
try{
  renderer=new Renderer(el('world'));
  const shadowShape=new Mesh();
  for(let i=0;i<24;i++){
    const point=k=>[Math.sin(k*Math.PI/12)*.63,0,Math.cos(k*Math.PI/12)*1.12];
    shadowShape.tri([0,0,0],point(i),point(i+1),0x32342e);
  }
  shadow=renderer.upload(shadowShape);
  peopleMesh=buildSpectators(renderer);
  crashMesh=buildCrashRider(renderer);
  buildCircuit();selectVehicle(0);
  board.retry().then(refreshScores);
  el('start').disabled=false;
  requestAnimationFrame(frame);
}catch(error){
  el('error').hidden=false;
  el('error').textContent=error.message;
  console.error(error);
}
