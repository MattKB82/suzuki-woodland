// Existing engine and tyre audio, plus the supplied recordings.
const surfaceProfile={
  Gravel:[530,13,210,1,.54],
  Tarmac:[880,22,480,.57,1.4],
  Dirt:[340,17,280,1.2,.36],
  Mud:[190,7,95,1.08,.88],
};
const recordings={
  music:{file:'menu-music.mp3',level:.40,loop:true},
  click:{file:'menu-click.wav',level:.37},
  welcome1:{file:'welcome1.wav',level:.78},
  welcome2:{file:'welcome2.wav',level:.78},
  welcome3:{file:'welcome3.wav',level:.78},
  ready1:{file:'ready1.wav',level:.78},
  ready2:{file:'ready2.wav',level:.78},
};

const randomTake=(prefix,count)=>prefix+(1+Math.floor(Math.random()*count));
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));

export class RideSound {
  context = null;
  muted = false;
  nextImpact = 0;
  scene = 'garage';
  downloads = new Map();
  decoded = new Map();
  playing = new Map();
  requests = new Map();
  welcomeTimer = null;
  startRequest = null;

  preload(){
    if(!['http:','https:'].includes(location.protocol)) return;
    for(const [id,{file}] of Object.entries(recordings)){
      const url=new URL(file,import.meta.url);
      this.downloads.set(id,fetch(url).then(response=>{
        if(!response.ok) throw Error('Audio file unavailable');
        return response.arrayBuffer();
      }).catch(()=>null));
    }
  }

  buffer(id){
    if(!this.decoded.has(id)){
      const download=this.downloads.get(id);
      if(!download) return null;
      const ready=download.then(bytes=>bytes?this.context.decodeAudioData(bytes):null).catch(()=>null);
      this.decoded.set(id,ready);
    }
    return this.decoded.get(id);
  }

  stopRecording(id){
    this.requests.delete(id);
    const playing=this.playing.get(id);
    if(playing){
      this.playing.delete(id);
      playing.source.stop();
    }
  }

  async playRecording(id,take=id){
    if(this.muted||!this.context) return;
    if(id==='music'&&(this.scene!=='garage'||this.requests.has(id)||this.playing.has(id))) return;
    if(id==='ready'&&this.scene!=='riding') return;
    if(id==='welcome'&&this.scene!=='garage') return;
    if(id==='click'&&this.scene==='riding') return;
    this.stopRecording(id);
    const request={};
    this.requests.set(id,request);
    const buffer=await this.buffer(take);
    if(this.requests.get(id)!==request) return;
    this.requests.delete(id);
    if(!buffer||this.muted||this.context.state!=='running') return;
    const {loop,level}=recordings[take];
    const source=this.context.createBufferSource(), gain=this.context.createGain();
    source.buffer=buffer;
    source.loop=Boolean(loop);
    gain.gain.value=level;
    source.connect(gain).connect(this.recordingBus);
    let finish;
    const ended=new Promise(resolve=>{finish=resolve});
    const playback={source,gain,ended};
    this.playing.set(id,playback);
    source.onended=()=>{
      if(this.playing.get(id)===playback) this.playing.delete(id);
      source.disconnect();
      gain.disconnect();
      finish();
      if(id==='welcome'&&!this.playing.has('welcome')) this.setMusicLevel(recordings.music.level);
    };
    source.start();
    if(id==='music'){
      this.welcomeTimer=setTimeout(()=>{
        this.welcomeTimer=null;
        this.playRecording('welcome',randomTake('welcome',3));
      },3000);
    }
    if(id==='welcome') this.setMusicLevel(.15);
    return playback;
  }

  setMusicLevel(level){
    const music=this.playing.get('music');
    if(music) music.gain.gain.setTargetAtTime(level,this.context.currentTime,.06);
  }

  stopMenu(){
    clearTimeout(this.welcomeTimer);
    this.welcomeTimer=null;
    this.stopRecording('welcome');
    this.stopRecording('music');
  }

  setScene(scene){
    if(this.scene===scene) return;
    this.scene=scene;
    if(scene!=='garage') this.stopMenu();
    if(scene!=='riding'){
      this.startRequest=null;
      this.stopRecording('ready');
    }
    if(scene==='riding') this.stopRecording('click');
    if(scene==='garage'&&this.context?.state==='running') this.playRecording('music');
  }

  setMuted(value){
    this.muted=value;
    if(value){
      this.startRequest=null;
      this.stopMenu();
      this.stopRecording('ready');
      this.stopRecording('click');
    }
  }

  async announceStart(){
    const request={};
    this.startRequest=request;
    this.stopRecording('ready');
    const begin=async()=>{
      await this.unlock();
      if(this.startRequest===request&&this.scene==='riding'){
        return this.playRecording('ready',randomTake('ready',2));
      }
    };
    if(this.muted) return delay(650);
    let timeout;
    const playback=await Promise.race([
      begin().catch(()=>null),
      new Promise(resolve=>{timeout=setTimeout(()=>resolve(null),2200)}),
    ]).finally(()=>clearTimeout(timeout));
    if(this.startRequest!==request) return;
    if(playback) await playback.ended;
    else{
      this.startRequest=null;
      this.stopRecording('ready');
      await delay(650);
    }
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
    if(this.context.state==='running'&&this.scene==='garage') this.playRecording('music');
  }

  setup(ctx){
    const master=ctx.createGain();
    master.gain.value=0;
    master.connect(ctx.destination);
    const recordingBus=ctx.createGain();
    recordingBus.connect(ctx.destination);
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

    Object.assign(this,{context:ctx,master,recordingBus,engineLevel,engine,harmonic,filter,tyre,road});
  }

  frame(active,rider,vehicle,throttle=0,offTrack=false,surface='Gravel'){
    if(!this.context) return;
    const now=this.context.currentTime;
    const set=(param,value,lag=.07)=>param.setTargetAtTime(value,now,lag);
    const ridingLevel=this.playing.has('ready')?.39:.83;
    set(this.master.gain,(!this.muted&&active)?ridingLevel:0,.035);
    if(!active){
      set(this.engineLevel.gain,0);
      set(this.road.gain,0);
      return;
    }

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
    const drifting=rider.slide&&!rider.airborne&&!offTrack;
    const scrub=drifting?.017+corner*.006:0;
    // Rebalance the existing tyre signal to match each running surface.
    const [base,rate,edge,level,resonance]=surfaceProfile[surface]??surfaceProfile.Gravel;
    set(this.tyre.Q,resonance);
    set(this.tyre.frequency,offTrack?380:base+speed*rate+corner*edge+(drifting?115:0));
    set(this.road.gain,rider.airborne?0:Math.min(.14,(speed*(offTrack?.0030:.0026)+corner*.037+scrub)*level));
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
