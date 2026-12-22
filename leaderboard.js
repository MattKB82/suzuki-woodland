import {scoresConfig} from './config.js';

const tableKey='suzuki-woodland-scores-v1';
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
  requestId=0;
  constructor(){
    try{this.local=sortedScores(JSON.parse(localStorage.getItem(tableKey)||'[]'))}catch{}
  }
  get entries(){return this.shared??this.local}
  personal(name,bike){
    const needle=scoreKey({name,bike});
    return sortedScores([...this.entries,...this.local]).find(row=>scoreKey(row)===needle)?.ms??null;
  }
  overall(bike){return this.entries.find(row=>row.bike===bike)?.ms??null}
  async rpc(action,body){
    const {projectUrl,publishableKey}=scoresConfig;
    if(!['http:','https:'].includes(location.protocol)||!projectUrl||!publishableKey.startsWith('sb_publishable_')){
      throw Error('Shared leaderboard not configured');
    }
    const url=new URL(projectUrl);
    if(url.protocol!=='https:'||!url.hostname.endsWith('.supabase.co')) throw Error('Invalid Supabase project URL');
    const response=await fetch(new URL('/rest/v1/rpc/'+action,url),{
      method:'POST',cache:'no-store',signal:AbortSignal.timeout(4500),
      headers:{apikey:publishableKey,'Content-Type':'application/json'},
      body:JSON.stringify(body),
    });
    if(!response.ok) throw Error('Score server unavailable');
    return response;
  }
  async fetch(name=''){
    const response=await this.rpc('woodland_board',{p_name:name});
    const data=await response.json();
    if(!Array.isArray(data.entries)) throw Error('Invalid leaderboard');
    return sortedScores(data.entries);
  }
  async refresh(name=''){
    const id=++this.requestId;
    const result=await this.fetch(name).catch(()=>null);
    if(id===this.requestId) this.shared=result;
  }
  async submit(row){
    this.local=sortedScores([...this.local,row]);
    let stored=false;
    try{localStorage.setItem(tableKey,JSON.stringify(this.local));stored=true}catch{}
    const id=++this.requestId;
    try{
      await this.rpc('woodland_submit',{p_bike:row.bike,p_name:row.name,p_ms:row.ms});
    }catch{
      if(id===this.requestId) this.shared=null;
      return stored?'device':'session';
    }
    const result=await this.fetch(row.name).catch(()=>null);
    if(id===this.requestId){
      this.shared=result??sortedScores([...(this.shared??[]),row]);
    }
    return 'shared';
  }
}
