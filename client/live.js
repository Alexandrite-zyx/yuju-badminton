// All times are from the device's local clock. A score timestamp marks
// when the result was reported. It is not an automatic stopwatch.
const liveMinute=60000
const liveStamp=t=>Number.isSafeInteger(t)&&t>0&&t<8640000000000000
const liveHM=t=>{
 const d=new Date(t)
 return [d.getHours(),d.getMinutes()].map(n=>String(n).padStart(2,'0')).join(':')
}
const liveDay=t=>{
 const d=new Date(t)
 return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')
}
function liveClockTime(v,stamp){
 const date=liveDay(stamp),day=liveDay(v.start)
 return (date>day?'次日 ':date<day?'前日 ':'')+liveHM(stamp)
}
function liveStartDate(data,now){
 const s=data.settings
 if(s.date)return new Date(s.date+'T'+s.start+':00').getTime()
 // Legacy undated events use the day of the first report or today's date.
 const anchors=data.matches.filter(m=>m.score&&liveStamp(m.finishedAt)&&m.finishedAt<=now).map(m=>m.finishedAt)
 const ref=anchors.length?Math.min(...anchors):now
 const start=new Date(liveDay(ref)+'T'+s.start+':00')
 if(start.getTime()>ref&&clockMinutes(s.start)+s.duration+(s.flex||0)>=1440){
  const prev=new Date(start)
  prev.setDate(prev.getDate()-1)
  if(ref<=prev.getTime()+(s.duration+(s.flex||0)+60)*liveMinute)return prev.getTime()
 }
 return start.getTime()
}
function liveProgress(data,nowMs=Date.now(),pl=plan(data.players.length,data.settings)){
 const s=data.settings,M=liveMinute,start=liveStartDate(data,nowMs)
 const at=m=>start+m*M,offset=t=>(t-start)/M
 const now=offset(nowMs),limit=s.duration+(s.flex||0)
 const windows=segments(s),rows=pl.slots.map((slot,r)=>({...slot,r,games:[],due:slot.offset+slot.play,
  w:windows.findIndex((p,i)=>slot.offset>=p.from&&slot.offset<p.to+(i===windows.length-1?(s.flex||0):0))}))
 for(const m of data.matches)rows[m.r].games.push(m)
 const rounds=rows.filter(r=>r.games.length)
 const valid=t=>liveStamp(t)&&t>=start&&t<=nowMs
 for(const r of rounds){
  r.scored=r.games.filter(m=>m.score)
  r.done=r.games.length===r.scored.length
  const stamps=r.scored.map(m=>m.finishedAt).filter(valid)
  r.end=r.done&&stamps.length===r.games.length?offset(Math.max(...stamps)):null
  r.first=stamps.length?offset(Math.min(...stamps)):null
  const anchor=data.liveStarts?.[r.r]
  r.manual=valid(anchor)&&anchor>=at(windows[r.w].from)&&anchor<at(windows[r.w].to+(r.w===windows.length-1?(s.flex||0):0))?offset(anchor):null
 }
 const pending=rounds.filter(r=>!r.done),first=pending[0],last=rounds.at(-1)
 const base={start,nowMs,booking:at(s.duration),deadline:at(limit),planned:at(pl.minutes),
  remaining:pending.length,round:first?.r??-1,eta:at(pl.minutes),lateMinutes:0,
  reported:first?.scored.length||0,parallel:first?.games.length||0,undated:!s.date}
 if(!first){
  const validEnds=rounds.every(r=>r.end!==null)
  return {...base,status:'finished',eta:validEnds?at(Math.max(...rounds.map(r=>r.end))):null}
 }
 if(now<0)return {...base,status:'upcoming'}
 if(now>=limit)return {...base,status:'expired',eta:null}
 // Retain the planned changeovers, byes and mandatory breaks. An unbooked
 // gap is a start-time floor, not a second delay after a late finish.
 function gap(a,b){
  let g=s.gap
  for(let i=a.r+1;i<b.r;i++)if(!rows[i].games.length)g+=rows[i].play+s.gap
  if(a.w===b.w){
   const played=rounds.filter(x=>x.r>a.r&&x.r<b.r&&x.done).reduce((v,x)=>v+x.play+s.gap,0)
   return Math.max(g,b.offset-a.due-played)
  }
  if(pl.breaks[b.r])g=Math.max(g,s.play+2*s.gap)
  return g
 }
 const idx=rounds.indexOf(first),prev=rounds[idx-1]
 const skipped=rounds.some(x=>x.r>first.r&&x.scored.length)
 const samples=[]
 for(let i=0;i<idx;i++){
  const a=rounds[i-1],b=rounds[i]
  if(b.end===null)continue
  let begin=b.manual
  if(begin===null&&a&&a.end!==null&&a.w===b.w&&a.r+1===b.r)begin=a.end+gap(a,b)
  // Ignore backfilled results, long interruptions, and the first round
  // when no actual start was provided. They would bias the whole forecast.
  if(begin===null||b.first<begin)continue
  const k=(b.end-begin)/b.play
  if(k>=.45&&k<=1.8)samples.push(k)
 }
 const recent=samples.slice(-3).sort((a,b)=>a-b)
 let factor=1
 if(recent.length>=2)factor=recent.length===2?(recent[0]+recent[1])/2:recent[1]
 const floor=windows[first.w].from
 const auto=prev&&prev.end!==null?Math.max(floor,prev.end+gap(prev,first)):first.offset
 const begin=first.manual??auto
 const stale=now>begin+first.play*factor+1
 const cutoff=w=>w===windows.length-1?limit:windows[w].to
 function forecastAt(cap=Infinity){
  let end=begin,risk=null,previous=null,firstEnd=begin
  for(const r of pending){
   const t=previous?Math.max(windows[r.w].from,end+gap(previous,r)):begin
   end=t+Math.min(cap,r.play*factor)
   if(!previous)firstEnd=end=Math.max(now,end)
   const over=Math.round(end-cutoff(r.w))
   if(over>0&&(!risk||r.w===risk.w))risk={w:r.w,over,stop:at(cutoff(r.w)),r:r.r}
   previous=r
  }
  return {end,risk,firstEnd}
 }
 const {end,risk,firstEnd}=forecastAt()
 const drift=Math.round(end-pl.minutes),lateMinutes=Math.max(0,Math.round(end-limit))
 let target=null
 if(risk){
  // Find the most generous whole-minute cap that meets every cutoff
  // without asking the players to sacrifice their changeover time.
  let lo=1,hi=Math.ceil(Math.max(...pending.map(r=>r.play*factor)))
  while(lo<=hi){
   const cap=Math.floor((lo+hi)/2)
   if(forecastAt(cap).risk)hi=cap-1
   else {target=cap;lo=cap+1}
  }
 }
 const until=risk?risk.w:windows.length-1
 return {...base,status:risk?'behind':drift<=-2?'ahead':'steady',eta:at(end),lateMinutes,
  firstEnd:at(firstEnd),drift,stale,skipped,begin:at(begin),manual:first.manual!==null,
  sampleCount:recent.length,factor,target,risk,legacy:!!prev&&prev.end===null,
  remainingToCutoff:pending.filter(x=>x.w<=until).length,
  segmentEnd:at(cutoff(first.w)),segmentStart:at(floor),intermediate:!!risk&&risk.w<windows.length-1,
  lastRound:last.r,waiting:now<begin,playedMinutes:Math.max(0,now-begin),
  beforeFirstScore:first.first!==null?at(first.first):null}
}
