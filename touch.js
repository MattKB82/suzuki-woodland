export class TouchRide {
  held=new Map();
  contacts=new Map();
  active=false;
  enabled=true;

  constructor(panel){
    this.panel=panel;
    try{this.enabled=localStorage.getItem('woodland-touch-controls')!=='hidden'}catch{}
    this.active=matchMedia('(pointer: coarse)').matches;
    this.show();
    addEventListener('pointerdown',event=>{
      if(event.pointerType==='touch'&&!this.active){
        this.active=true;
        this.show();
      }
    },{capture:true,passive:true});
    const nativeTouch='ontouchstart' in globalThis;
    for(const button of panel.querySelectorAll('[data-control]')){
      button.addEventListener('pointerdown',event=>{
        if(event.button!==0||(nativeTouch&&event.pointerType==='touch')) return;
        event.preventDefault();
        button.setPointerCapture(event.pointerId);
        this.press(event.pointerId,button);
      });
      button.addEventListener('pointermove',event=>this.move(event.pointerId,event.clientX,event.clientY));
      for(const type of ['pointerup','pointercancel','lostpointercapture']){
        button.addEventListener(type,event=>this.end(event.pointerId));
      }
      if(nativeTouch){
        button.addEventListener('touchstart',event=>{
          // Use the touch itself as the input, so Safari's long-press and
          // synthetic clicks can be cancelled without swallowing the control.
          if(event.cancelable) event.preventDefault();
          for(const finger of Array.from(event.changedTouches)) this.press('touch:'+finger.identifier,button);
        },{passive:false});
        button.addEventListener('touchmove',event=>{
          if(event.cancelable) event.preventDefault();
          for(const finger of Array.from(event.changedTouches)) this.move('touch:'+finger.identifier,finger.clientX,finger.clientY);
        },{passive:false});
        for(const type of ['touchend','touchcancel']){
          button.addEventListener(type,event=>{
            if(event.cancelable) event.preventDefault();
            for(const finger of Array.from(event.changedTouches)) this.end('touch:'+finger.identifier);
          },{passive:false});
        }
      }
    }
  }

  press(pointer,button){
    this.contacts.set(pointer,button);
    this.hold(pointer,button);
  }

  move(pointer,x,y){
    const button=this.contacts.get(pointer);
    if(!button) return;
    const rect=button.getBoundingClientRect();
    if(x>=rect.left&&x<rect.right&&y>=rect.top&&y<rect.bottom) this.hold(pointer,button);
    else this.release(pointer);
  }

  end(pointer){
    this.contacts.delete(pointer);
    this.release(pointer);
  }

  hold(pointer,button){
    if(this.held.has(pointer)) return;
    this.held.set(pointer,button);
    button.dataset.held='true';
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

  toggle(){
    this.enabled=!this.enabled;
    this.clear();
    this.show();
    try{localStorage.setItem('woodland-touch-controls',this.enabled?'shown':'hidden')}catch{}
  }

  show(){
    this.panel.hidden=!(this.active&&this.enabled);
    document.body.classList.toggle('touch-hidden',!this.enabled);
    document.body.classList.toggle('touch-riding',this.active);
  }

  clear(){
    for(const [pointer,button] of this.contacts){
      this.end(pointer);
      if(typeof pointer==='number'&&button.hasPointerCapture(pointer)) button.releasePointerCapture(pointer);
    }
  }
}

// Safari can still issue native gestures and selection events on a long hold.
export function protectRideSurface(surface,isRiding){
  const prevent=event=>{if(isRiding()&&event.cancelable) event.preventDefault()};
  for(const type of ['contextmenu','selectstart','dblclick','gesturestart','gesturechange','gestureend']){
    surface.addEventListener(type,prevent,{capture:true,passive:false});
  }
  surface.addEventListener('touchmove',event=>{
    if(event.touches.length>1) prevent(event);
  },{passive:false});

  let previousTap=null;
  surface.addEventListener('touchend',event=>{
    if(!isRiding()||event.defaultPrevented||event.touches.length||event.changedTouches.length!==1){
      previousTap=null;
      return;
    }
    const {clientX,clientY}=event.changedTouches[0];
    const now=event.timeStamp;
    const button=event.target.closest?.('button');
    if(!button||(previousTap&&now-previousTap.at<350&&
      Math.hypot(clientX-previousTap.x,clientY-previousTap.y)<27)){
      prevent(event);
      previousTap=null;
      return;
    }
    previousTap={at:now,x:clientX,y:clientY};
  },{passive:false});
}
