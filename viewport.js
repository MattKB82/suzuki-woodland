// CSS dynamic viewport is authoritative; avoid stale visualViewport dimensions on iOS rotation.
export function fitViewport(root){
  let timers=[];
  function apply(){
    for(const key of ['width','height','left','top']) root.style.removeProperty('--view-'+key);
    const garage=document.getElementById('garage');
    if(garage) garage.scrollLeft=0;
  }
  function settle(){
    timers.forEach(clearTimeout);
    apply();
    timers=[80,250,600].map(ms=>setTimeout(apply,ms));
  }
  addEventListener('orientationchange',settle,{passive:true});
  addEventListener('resize',settle,{passive:true});
  addEventListener('pageshow',settle,{passive:true});
  globalThis.visualViewport?.addEventListener('resize',settle,{passive:true});
  apply();
}
