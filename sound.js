// Generic browser audio. All engines and effects are synthesised in real time.
export class RideSound {
  context = null;
  muted = false;
  nextImpact = 0;
  music = true;
  musicStep = 0;
  nextNote = null;

  constructor(){
    try{this.music=localStorage.getItem('woodland-menu-music')!=='off'}catch{}
  }
  toggleMusic(){
    this.music=!this.music;
    try{localStorage.setItem('woodland-menu-music',this.music?'on':'off')}catch{}
  }
  menuMusic(now){
    const melody=[329.63,392,440,392,293.66,349.23,440,349.23,261.63,329.63,392,329.63,293.66,349.23,440,493.88];
    const bass=[110,98,130.81,146.83];
    if(this.nextNote!==null&&now<this.nextNote) return;
    const step=this.musicStep++%melody.length;
    this.tone(melody[step],melody[step],.29,step%2===0?.105:.069,'triangle',now,this.musicBus);
    if(step%4===0){
      const root=bass[step/4];
      this.tone(root,root,.79,.14,'triangle',now,this.musicBus);
      this.tone(root*2,root*2,.66,.053,'sine',now+.045,this.musicBus);
    }
    this.nextNote=now+.235;
  }

  async unlock() {
    if(this.muted) return;
    if(!this.context){
      const Context=globalThis.AudioContext||globalThis.webkitAudioContext;
      if(!Context) return;
      try {this.setup(new Context())}
      catch {return}
    }
    if(this.context.state!=='running'&&this.context.state!=='closed'){
      try{await this.context.resume()}catch{}
    }
  }

  setup(ctx){
    const master=ctx.createGain();
    master.gain.value=0;
    master.connect(ctx.destination);
    const musicBus=ctx.createGain();
    musicBus.gain.value=0;
    musicBus.connect(master);
    const filter=ctx.createBiquadFilter();
    filter.type='lowpass';
    filter.frequency.value=220;
    const engineLevel=ctx.createGain();
    engineLevel.gain.value=0;
    filter.connect(engineLevel).connect(master);

    const engine=ctx.createOscillator();
    const harmonic=ctx.createOscillator();
    const overtone=ctx.createGain();
    engine.type='triangle';
    harmonic.type='sawtooth';
    overtone.gain.value=.24;
    engine.connect(filter);
    harmonic.connect(overtone).connect(filter);
    engine.start();
    harmonic.start();

    const noise=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate);
    const samples=noise.getChannelData(0);
    let bed=0, grit=0;
    for(let i=0;i<samples.length;i++){
      bed=bed*.71+(Math.random()*2-1)*.29;
      grit=Math.random()<.009?Math.random()*.85:grit*.89;
      samples[i]=bed*.72+(Math.random()*2-1)*grit;
    }
    const texture=ctx.createBufferSource();
    texture.buffer=noise;
    texture.loop=true;
    const tyre=ctx.createBiquadFilter();
    tyre.type='bandpass';
    tyre.frequency.value=690;
    tyre.Q.value=.54;
    const road=ctx.createGain();
    road.gain.value=0;
    texture.connect(tyre).connect(road).connect(master);
    texture.start();

    // Separate gravel-scrape loop with irregular sharp grains under the slide.
    const skidBuffer=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate);
    const skidSamples=skidBuffer.getChannelData(0);
    let pulse=0;
    for(let i=0;i<skidSamples.length;i++){
      pulse=Math.random()<.012?.55+Math.random()*.45:pulse*.962;
      const chatter=.55+.4*Math.sin(i/ctx.sampleRate*Math.PI*26);
      skidSamples[i]=(Math.random()*2-1)*(.14+chatter*pulse*.86);
    }
    const skidSource=ctx.createBufferSource();
    skidSource.buffer=skidBuffer;
    skidSource.loop=true;
    const skidFilter=ctx.createBiquadFilter();
    skidFilter.type='highpass';
    skidFilter.frequency.value=1300;
    const skidLevel=ctx.createGain();
    skidLevel.gain.value=0;
    skidSource.connect(skidFilter).connect(skidLevel).connect(master);
    skidSource.start();
    Object.assign(this,{context:ctx,master,musicBus,engineLevel,engine,harmonic,filter,tyre,road,skidLevel,skidFilter});
  }

  frame(active,rider,vehicle,throttle=0,offTrack=false,inMenu=false){
    if(!this.context) return;
    const now=this.context.currentTime;
    const set=(param,value,lag=.07)=>param.setTargetAtTime(value,now,lag);
    const playMusic=inMenu&&this.music&&!this.muted&&this.context.state==='running';
    set(this.master.gain,(!this.muted&&(active||playMusic))?.83:0,.035);
    set(this.musicBus.gain,playMusic?1:0,.045);
    if(!active){
      set(this.engineLevel.gain,0);
      set(this.road.gain,0);
      set(this.skidLevel.gain,0);
      if(playMusic) this.menuMusic(now);
      else this.nextNote=null;
      return;
    }
    this.nextNote=null;

    const speed=Math.abs(rider.speed);
    const drive=speed/vehicle.max*5.74;
    const gear=Math.min(5,Math.floor(drive));
    const load=Math.min(1,throttle);
    const motor=vehicle.kind==='de';
    const frequency=(motor?38:22)+(drive-gear)*50+load*13+gear*2.7;
    set(this.engine.frequency,frequency,.11);
    set(this.harmonic.frequency,frequency*(motor?2.21:1.98),.11);
    set(this.filter.frequency,(motor?165:107)+frequency*3+load*305);
    set(this.engineLevel.gain,.046+load*.095);
    const corner=(!rider.airborne&&!offTrack&&speed>4)?Math.abs(rider.steer):0;
    set(this.tyre.frequency,offTrack?380:530+speed*13+corner*210);
    set(this.road.gain,rider.airborne?0:Math.min(.11,speed*(offTrack?.0030:.0026)+corner*.037));
    const skidding=rider.slide&&!rider.airborne;
    set(this.skidFilter.frequency,1450+speed*39);
    set(this.skidLevel.gain,skidding?Math.min(.66,.24+speed*.019):0,.035);
  }

  cue(type,strength=1) {
    if(!this.context||this.muted||this.context.state!=='running') return;
    const ctx=this.context, now=ctx.currentTime;
    if(type==='impact'){
      if(now<this.nextImpact) return;
      this.nextImpact=now+.38;
      this.tone(86,33,.155,.095*Math.max(.22,Math.min(1,strength/16)),'triangle',now);
    } else if(type==='land'){
      this.tone(135,51,.12,.077,'triangle',now);
    } else if(type==='gate'){
      this.tone(660,770,.09,.043,'sine',now);
    } else if(type==='lap'){
      this.tone(523,523,.10,.052,'sine',now);
      this.tone(784,882,.17,.065,'sine',now+.095);
    } else if(type==='missed'){
      this.tone(310,208,.21,.040,'triangle',now);
    }
  }

  tone(from,to,duration,volume,wave,at,destination=this.master){
    const ctx=this.context;
    const oscillator=ctx.createOscillator(), gain=ctx.createGain();
    oscillator.type=wave;
    oscillator.frequency.setValueAtTime(from,at);
    oscillator.frequency.exponentialRampToValueAtTime(to,at+duration);
    gain.gain.setValueAtTime(.0001,at);
    gain.gain.linearRampToValueAtTime(volume,at+.013);
    gain.gain.exponentialRampToValueAtTime(.0001,at+duration);
    oscillator.connect(gain).connect(destination);
    oscillator.start(at);
    oscillator.stop(at+duration+.022);
    oscillator.onended=()=>{oscillator.disconnect();gain.disconnect()};
  }
}
