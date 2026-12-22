import {clamp} from './render.js';

export class TouchRide {
  active=false;
  steer=0;
  throttle=0;
  drift=false;
  brake=0;

  constructor(panel,steering,drive){
    this.panel=panel;
    this.steering=steering;
    this.drive=drive;
    this.active=matchMedia('(pointer: coarse)').matches;
    this.show();
    // Hybrid laptops can switch to touch even if a mouse is their primary pointer.
    addEventListener('pointerdown',event=>{
      if(event.pointerType==='touch'&&!this.active){
        this.active=true;
        this.show();
      }
    },{passive:true});
    this.bind(steering,event=>{
      const bounds=steering.getBoundingClientRect();
      this.steer=clamp((bounds.left+bounds.width/2-event.clientX)/(bounds.width*.39),-1,1);
      steering.style.setProperty('--steer',(-this.steer*34)+'%');
    },()=>{
      this.steer=0;
      steering.style.setProperty('--steer','0%');
    });
    this.bind(drive,event=>{
      const bounds=drive.getBoundingClientRect();
      const position=clamp((event.clientY-bounds.top)/bounds.height,0,.999);
      this.setDrive(position<1/3?'go':position<2/3?'drift':'brake');
    },()=>this.setDrive(''));
  }

  show(){
    this.panel.hidden=!this.active;
    document.body.classList.toggle('touch-riding',this.active);
  }

  setDrive(zone){
    this.drive.dataset.zone=zone;
    this.throttle=Number(zone==='go'||zone==='drift');
    this.drift=zone==='drift';
    this.brake=Number(zone==='brake');
  }

  bind(pad,update,release){
    let pointer=null;
    pad.addEventListener('pointerdown',event=>{
      if(pointer!==null||event.button!==0) return;
      event.preventDefault();
      pointer=event.pointerId;
      pad.setPointerCapture(pointer);
      update(event);
    });
    pad.addEventListener('pointermove',event=>{
      if(event.pointerId===pointer) update(event);
    });
    for(const type of ['pointerup','pointercancel','lostpointercapture']){
      pad.addEventListener(type,event=>{
        if(event.pointerId!==pointer) return;
        pointer=null;
        release();
      });
    }
    pad.addEventListener('reset-pad',()=>{
      const previous=pointer;
      pointer=null;
      if(previous!==null&&pad.hasPointerCapture(previous)) pad.releasePointerCapture(previous);
      release();
    });
  }

  clear(){
    this.steering.dispatchEvent(new Event('reset-pad'));
    this.drive.dispatchEvent(new Event('reset-pad'));
  }
}
