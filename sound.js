// Generic browser audio. All engines and effects are synthesised in real time.
export class RideSound {
  context = null;
  muted = false;
  nextImpact = 0;

  unlock() {
    if(this.muted) return;
    if(!this.context){
      const Context=globalThis.AudioContext||globalThis.webkitAudioContext;
      if(!Context) return;
      try {this.setup(new Context())}
      catch {return}
    }
    if(this.context.state==='suspended') this.context.resume().catch(()=>{});
  }

  setup(ctx){
    const master=ctx.createGain();
    master.gain.value=0;
    master.connect(ctx.destination);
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
    Object.assign(this,{context:ctx,master,engineLevel,engine,harmonic,filter,tyre,road});
  }

  frame(active,rider,vehicle,throttle=0,offTrack=false){
    if(!this.context) return;
    const now=this.context.currentTime;
    const set=(param,value,lag=.07)=>param.setTargetAtTime(value,now,lag);
    set(this.master.gain,active&&!this.muted?.72:0,.035);
    if(!active) return;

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
    set(this.tyre.frequency,rider.slide?2250:offTrack?380:640+speed*24);
    set(this.road.gain,Math.min(.093,speed*(offTrack?.0030:.0026))+(rider.slide?.125:0));
  }

  cue(type,strength=1) {
    if(!this.context||this.muted||this.context.state!=='running') return;
    const ctx=this.context, now=ctx.currentTime;
    if(type==='impact'){
      if(now<this.nextImpact) return;
      this.nextImpact=now+.38;
      this.tone(86,33,.155,.095*Math.max(.22,Math.min(1,strength/16)),'triangle',now);
    } else if(type==='gate'){
      this.tone(660,770,.09,.043,'sine',now);
    } else if(type==='lap'){
      this.tone(523,523,.10,.052,'sine',now);
      this.tone(784,882,.17,.065,'sine',now+.095);
    } else if(type==='missed'){
      this.tone(310,208,.21,.040,'triangle',now);
    }
  }

  tone(from,to,duration,volume,wave,at){
    const ctx=this.context;
    const oscillator=ctx.createOscillator(), gain=ctx.createGain();
    oscillator.type=wave;
    oscillator.frequency.setValueAtTime(from,at);
    oscillator.frequency.exponentialRampToValueAtTime(to,at+duration);
    gain.gain.setValueAtTime(.0001,at);
    gain.gain.linearRampToValueAtTime(volume,at+.013);
    gain.gain.exponentialRampToValueAtTime(.0001,at+duration);
    oscillator.connect(gain).connect(this.master);
    oscillator.start(at);
    oscillator.stop(at+duration+.022);
    oscillator.onended=()=>{oscillator.disconnect();gain.disconnect()};
  }
}
