// Keep the game in the visible part of the page after rotation, browser chrome
// changes, or a visual-viewport pan. CSS handles the device's safe-area insets.
export function fitViewport(root){
  const visible=globalThis.visualViewport;
  if(!visible) return;
  let pending=false;
  function apply(){
    pending=false;
    if(visible.width<1||visible.height<1) return;
    root.style.setProperty('--view-width',Math.floor(visible.width)+'px');
    root.style.setProperty('--view-height',Math.floor(visible.height)+'px');
    root.style.setProperty('--view-left',visible.offsetLeft+'px');
    root.style.setProperty('--view-top',visible.offsetTop+'px');
  }
  function queue(){
    if(pending) return;
    pending=true;
    requestAnimationFrame(apply);
  }
  visible.addEventListener('resize',queue,{passive:true});
  visible.addEventListener('scroll',queue,{passive:true});
  addEventListener('resize',queue,{passive:true});
  apply();
}
