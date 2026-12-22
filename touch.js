export class TouchRide {
  held=new Map();
  active=false;

  constructor(panel){
    this.panel=panel;
    this.active=matchMedia('(pointer: coarse)').matches;
    this.show();
    addEventListener('pointerdown',event=>{
      if(event.pointerType==='touch'&&!this.active){
        this.active=true;
        this.show();
      }
    },{capture:true,passive:true});
    for(const button of panel.querySelectorAll('[data-control]')){
      button.addEventListener('pointerdown',event=>{
        if(event.button!==0||this.held.has(event.pointerId)) return;
        event.preventDefault();
        button.setPointerCapture(event.pointerId);
        this.held.set(event.pointerId,button);
        button.dataset.held='true';
      });
      for(const type of ['pointerup','pointercancel','lostpointercapture']){
        button.addEventListener(type,event=>this.release(event.pointerId));
      }
    }
  }

  get steer(){return Number(this.down('left'))-Number(this.down('right'))}
  get throttle(){return Number(this.down('gas'))}
  get brake(){return Number(this.down('brake'))}
  get drift(){return this.down('drift')}

  down(control){
    for(const button of this.held.values()) if(button.dataset.control===control) return true;
    return false;
  }

  release(pointer){
    const button=this.held.get(pointer);
    if(!button) return;
    this.held.delete(pointer);
    if(!this.down(button.dataset.control)) delete button.dataset.held;
  }

  show(){
    this.panel.hidden=!this.active;
    document.body.classList.toggle('touch-riding',this.active);
  }

  clear(){
    for(const [pointer,button] of this.held){
      this.release(pointer);
      if(button.hasPointerCapture(pointer)) button.releasePointerCapture(pointer);
    }
  }
}
