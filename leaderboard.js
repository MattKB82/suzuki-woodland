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
  entries=[];
  constructor(course='forest'){
    this.key='serious-fun-real-v1-laps:'+course;
    try{this.entries=sortedScores(JSON.parse(localStorage.getItem(this.key)||'[]'))}catch{}
  }
  personal(name,bike){
    const target=scoreKey({name,bike});
    return this.entries.find(row=>scoreKey(row)===target)?.ms??null;
  }
  overall(bike){return this.entries.find(row=>row.bike===bike)?.ms??null}
  async refresh(){}
  async retry(){}
  async submit(row){
    this.entries=sortedScores([...this.entries,row]);
    try{
      localStorage.setItem(this.key,JSON.stringify(this.entries));
      return 'device';
    }catch{return 'session'}
  }
}
