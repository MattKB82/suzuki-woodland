const settingsKey='woodland-controller-v1';
export const actions=[
  ['throttle','Accelerate',7],['brake','Brake / reverse',6],['drift','Drift',0],
  ['camera','Change camera',3],['reset','Reset to track (hold)',2],
  ['restart','Quick restart',8],['pause','Pause / resume',9],['behind','Look behind',5],
];
const names=['A','B','X','Y','LB / L1','RB / R1','LT / L2','RT / R2','View / Share','Menu / Options',
  'Left stick click','Right stick click','D-pad up','D-pad down','D-pad left','D-pad right','Home'];
export const buttonName=index=>names[index]??'Button '+(index+1);
const defaults=()=>Object.fromEntries(actions.map(([key,,index])=>[key,index]));

export class RaceController {
  bindings=defaults();
  steering='left';
  previous=[];
  stickDirection=0;
  listening=null;

  constructor(){
    try{
      const saved=JSON.parse(localStorage.getItem(settingsKey)||'null');
      if(!saved) return;
      const values=actions.map(([key])=>saved.bindings?.[key]);
      if(values.every(v=>Number.isInteger(v)&&v>=0&&v<32)&&new Set(values).size===actions.length){
        this.bindings=Object.fromEntries(actions.map(([key],i)=>[key,values[i]]));
      }
      if(saved.steering==='right') this.steering='right';
    }catch{}
  }
  save(){
    try{localStorage.setItem(settingsKey,JSON.stringify({bindings:this.bindings,steering:this.steering}))}catch{}
  }
  reset(){this.bindings=defaults();this.steering='left';this.listening=null;this.save()}
  remap(key,index){
    const previous=this.bindings[key];
    const other=actions.find(([action])=>this.bindings[action]===index)?.[0];
    if(other) this.bindings[other]=previous;
    this.bindings[key]=index;
    this.listening=null;
    this.save();
  }
  sample(pad){
    const buttons=pad?.buttons??[];
    const held=buttons.map(b=>b.pressed||b.value>.55);
    const pressed=held.map((down,i)=>down&&!this.previous[i]);
    this.previous=held;
    const axis=pad?.axes[this.steering==='left'?0:2]??0;
    const menuX=pad?.axes[0]??0,menuY=pad?.axes[1]??0;
    const dominant=Math.abs(menuY)>Math.abs(menuX)?menuY:menuX;
    const stick=Math.abs(dominant)>.56?Math.sign(dominant):0;
    const nav=(pressed[12]||pressed[14]?-1:pressed[13]||pressed[15]?1:stick!==this.stickDirection?stick:0);
    this.stickDirection=stick;
    return {
      pressed,nav,
      hit:key=>Boolean(pressed[this.bindings[key]]),
      down:key=>Boolean(held[this.bindings[key]]),
      level:key=>buttons[this.bindings[key]]?.value??0,
      steer:Math.abs(axis)>.12?Math.sign(axis)*(Math.abs(axis)-.12)/.88:0,
    };
  }
}

export function navigateMenu(root,step,activate,cancel=false){
  const editing=root.querySelector('select[data-gamepad-editing]');
  if(editing){
    if(activate||cancel){
      delete editing.dataset.gamepadEditing;
    }else if(step){
      editing.selectedIndex=(editing.selectedIndex+step+editing.options.length)%editing.options.length;
      editing.dispatchEvent(new Event('change',{bubbles:true}));
    }
    return;
  }
  const choices=[...root.querySelectorAll('button,input,select,summary')].filter(
    node=>!node.disabled&&node.getClientRects().length>0
  );
  if(!choices.length) return;
  const current=choices.indexOf(document.activeElement);
  if(step) choices[current<0?(step>0?0:choices.length-1):(current+step+choices.length)%choices.length].focus();
  else if(activate&&current>=0){
    const choice=choices[current];
    if(choice.tagName==='SELECT'){
      choice.dataset.gamepadEditing='true';
      choice.addEventListener('blur',()=>delete choice.dataset.gamepadEditing,{once:true});
    }else choice.click();
  }
}
