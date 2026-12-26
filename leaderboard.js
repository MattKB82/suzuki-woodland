let configRequest;
function loadScoresConfig(){
  configRequest??=import('./config.js').then(module=>module.scoresConfig??{}).catch(()=>({}));
  return configRequest;
}

export function riderName(value){
  const name=value.normalize('NFKC').trim().replace(/\s+/g,' ');
  return /^[\p{L}\p{M}\p{N} ._'’-]{1,24}$/u.test(name)?name:'';
}
const scoreKey=row=>row.bike+'\n'+row.name.toLowerCase();
function sortedScores(rows){
  const best=new Map();
  for(const row of rows){
    if(!row||!['4s','800de'].includes(row.bike)||typeof row.name!=='string'||!riderName(row.name)||
      !Number.isInteger(row.ms)||row.ms<12000||row.ms>3600000) continue;
    const key=scoreKey(row);
    if(!best.has(key)||row.ms<best.get(key).ms) best.set(key,row);
  }
  return [...best.values()].sort((a,b)=>a.ms-b.ms);
}
export class Leaderboard {
  shared=null;
  local=[];
  pending=[];
  sending=new Set();
  requestId=0;
  constructor(course='forest'){
    this.course=course;
    this.woodland=course==='forest';
    const suffix=this.woodland?'v2':'course-v1:'+course;
    this.tableKey='suzuki-woodland-scores-'+suffix;
    this.pendingKey='suzuki-woodland-pending-'+suffix;
    try{this.local=sortedScores(JSON.parse(localStorage.getItem(this.tableKey)||'[]'))}catch{}
    try{this.pending=sortedScores(JSON.parse(localStorage.getItem(this.pendingKey)||'[]'))}catch{}
  }
  get entries(){return this.shared??this.local}
  personal(name,bike){
    const needle=scoreKey({name,bike});
    const best=sortedScores([...this.entries,...this.local]).find(row=>scoreKey(row)===needle)?.ms??null;
    return best??this.legacyDeviceBest(name,bike);
  }
  legacyDeviceBest(name,bike){
    if(this.woodland||!name) return null;
    try{
      const key=JSON.stringify([this.course,bike,name.toLowerCase()]);
      const ms=Number(localStorage.getItem('woodland-extra-best:'+key));
      if(Number.isInteger(ms)&&ms>0) return ms;
    }catch{}
    return null;
  }
  overall(bike){return this.entries.find(row=>row.bike===bike)?.ms??null}
  async rpc(submit,body){
    const newCourse=['hamamatsu','greenlane-v2'].includes(this.course);
    const action=newCourse?(submit?'sfr_new_course_submit':'sfr_new_course_board'):this.woodland
      ?(submit?'woodland_submit_v2':'woodland_board_v2')
      :(submit?'woodland_course_submit':'woodland_course_board');
    if(!this.woodland) body={...body,p_course:this.course};
    if(!['http:','https:'].includes(location.protocol)) throw Error('Shared leaderboard not configured');
    const {projectUrl,publishableKey}=await loadScoresConfig();
    if(!projectUrl||typeof publishableKey!=='string'||!publishableKey.startsWith('sb_publishable_')){
      throw Error('Shared leaderboard not configured');
    }
    const url=new URL(projectUrl);
    if(url.protocol!=='https:'||!url.hostname.endsWith('.supabase.co')) throw Error('Invalid Supabase project URL');
    const response=await fetch(new URL('/rest/v1/rpc/'+action,url),{
      method:'POST',cache:'no-store',signal:AbortSignal.timeout(4500),keepalive:submit,
      headers:{apikey:publishableKey,'Content-Type':'application/json'},
      body:JSON.stringify(body),
    });
    if(!response.ok) throw Error('Score server unavailable');
    return response;
  }
  async fetch(name=''){
    const response=await this.rpc(false,{p_name:name});
    const data=await response.json();
    if(!Array.isArray(data.entries)) throw Error('Invalid leaderboard');
    return sortedScores(data.entries);
  }
  async refresh(name='',{keepOnFailure=false}={}){
    const id=++this.requestId;
    const result=await this.fetch(name).catch(()=>null);
    if(id===this.requestId&&(result!==null||!keepOnFailure)) this.shared=result;
  }
  async flush(row){
    const key=scoreKey(row);
    if(this.sending.has(key)) return false;
    this.sending.add(key);
    try{
      // A better lap can finish while the previous request is in flight.
      for(;;){
        const next=this.pending.find(item=>scoreKey(item)===key);
        if(!next) return true;
        await this.rpc(true,{p_bike:next.bike,p_name:next.name,p_ms:next.ms});
        this.pending=this.pending.filter(item=>scoreKey(item)!==key||item.ms<next.ms);
        this.save(this.pendingKey,this.pending);
      }
    }catch{return false}
    finally{this.sending.delete(key)}
  }
  async retry(){
    await Promise.all(this.pending.map(row=>this.flush(row)));
  }
  save(key,rows){
    try{localStorage.setItem(key,JSON.stringify(rows));return true}catch{return false}
  }
  async submit(row){
    this.local=sortedScores([...this.local,row]);
    this.pending=sortedScores([...this.pending,row]);
    const stored=this.save(this.tableKey,this.local);
    this.save(this.pendingKey,this.pending);
    const sent=await this.flush(row);
    if(!sent) return stored?'device':'session';
    this.shared=sortedScores([...(this.shared??[]),row]);
    await this.refresh(row.name,{keepOnFailure:true});
    return 'shared';
  }
}
