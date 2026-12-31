const $=id=>document.getElementById(id)
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const copy=o=>JSON.parse(JSON.stringify(o)), range=n=>Array.from({length:n},(_,i)=>i)
const modes={similar:'近分对抗',balanced:'两队均衡',mixed:'混双优先'}
const orders={win:'胜场',diff:'净胜分',rate:'胜率',points:'总得分'}
const initial={title:'周末羽毛球轮转赛',start:'19:00',duration:120,play:13,gap:2,courts:3,target:0,mode:'similar',ratingMode:'joint',ratingWeight:50}
const mid=m=>m.r+'-'+m.c, ids=m=>m.a.concat(m.b)
const num=(x,a,b)=>Number.isInteger(x)&&x>=a&&x<=b
const asTime=t=>[Math.floor(t/60)%24,t%60].map(x=>String(x).padStart(2,'0')).join(':')
function time(s,minutes=0){
  let [h,m]=s.start.split(':').map(Number), t=h*60+m+minutes
  return (t>=1440?'次日 ':'')+asTime(t)
}
const validClock=t=>typeof t==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(t)
const clockMinutes=t=>Number(t.slice(0,2))*60+Number(t.slice(3))
const wantsType=s=>s.sameType===true||s.mode==='mixed'
function preferenceLabel(s){
 return (s.mode==='mixed'?modes.mixed:modes[s.mode]+(s.sameType?' + 混双优先':''))+(s.oneWomen?' · 安排女双':'')
}
function courtLabel(s){
 const min=s.periods?Math.min(...s.periods.map(p=>p.courts)):s.courts
 return (min===s.courts?min:min+'–'+s.courts)+' 片场地'
}
function segments(s){
 if(s.periods===undefined)return [{from:0,to:s.duration,courts:s.courts}]
 const rows=s.periods
 if(!Array.isArray(rows)||!num(rows.length,1,60))throw Error('请设置 1 至 60 个场地时段。')
 const result=[]
 for(const [i,row] of rows.entries()){
   if(!validClock(row?.start)||!validClock(row.end)||!num(row.courts,1,12))throw Error(`请填写第 ${i+1} 段的起止时间和场地数（1–12 片）。`)
   const offset=t=>(clockMinutes(t)-clockMinutes(rows[0].start)+1440)%1440
   const from=offset(row.start),to=offset(row.end)
   if(to<=from||to>720)throw Error(`请检查第 ${i+1} 段的起止时间，整场活动须在 12 小时内结束。`)
   const last=result.at(-1)
   if(last&&from<last.to)throw Error(`第 ${i+1} 段与前一段重叠或顺序有误。请按时间先后填写各段可用的总场地数。`)
   result.push({from,to,courts:row.courts})
 }
 return result
}
function setPeriods(s,periods){
 s.periods=periods
 s.start=periods[0]?.start||''
 s.courts=Math.max(...periods.map(p=>p.courts))
 try{s.duration=segments(s).at(-1).to}catch{s.duration=NaN}
 return s
}
function timingError(s){
 if(s.periods!==undefined){
  try{
   const parts=segments(s)
   if(s.start!==s.periods[0].start||s.duration!==parts.at(-1).to||s.courts!==Math.max(...parts.map(p=>p.courts)))return '场地时段与活动时间不符。'
  }catch(e){return e.message}
 }
 if(!validClock(s.start))return '请填写开始时间。'
 if(!num(s.courts,1,12)||!num(s.duration,5,720)||!num(s.play,3,120)||!num(s.gap,0,60)||!num(s.target,0,60))return '场地 1–12 片，总时长 5–720 分钟，单场 3–120 分钟，轮间休息 0–60 分钟，每人 0–60 场。请填写整数。'
 if(s.maxRun!==undefined&&!num(s.maxRun,0,60))return '最多连打场数需为 0 至 60 的整数，0 表示不限。'
 if(s.flex!==undefined&&!num(s.flex,0,30))return '结束时间可放宽 0 至 30 分钟，请填写整数。'
 if(s.flex&&hasPace(s))return '弹性结束用于增加场次，请保留原单场时长和轮间休息。'
 if(s.fill!==undefined&&!['compact','play','rest'].includes(s.fill))return '请选择有效的时间分配方式。'
 if(s.hold!==undefined&&(!hasPace(s)||!Array.isArray(s.hold)||s.hold.length>60||s.hold.some(x=>!num(x?.offset,0,720)||!num(x.play,3,120))))return '保留的轮次时间无效。'
 if(s.trio!==undefined&&!['off','all','partial','rotate'].includes(s.trio))return '请检查 3v3 赛制。'
 if(s.fullCourts!==undefined&&typeof s.fullCourts!=='boolean')return '请检查场地使用偏好。'
 if(s.oneWomen!==undefined&&typeof s.oneWomen!=='boolean')return '请检查「安排女双」选项。'
 if(s.sameType!==undefined&&typeof s.sameType!=='boolean')return '请检查混双偏好。'
}
// A slot is usable only when a whole game fits into a booking. Carry over
// the changeover interval at boundaries, even if bookings touch.
function timeline(s){
 const slots=[],stride=s.play+s.gap
 let next=0
 const windows=segments(s)
 // Extra time is an explicit scheduling limit, never a change to the booking.
 // Intermediate court changes and gaps remain hard boundaries.
 for(const p of windows){
   const until=p.to+(p===windows.at(-1)?(s.flex||0):0)
   next=Math.max(next,p.from)
   while(next+s.play<=until&&slots.length<60){
     slots.push({offset:next,play:s.play,courts:p.courts,reset:slots.length>0&&next-slots.at(-1).offset>=2*stride})
     next+=stride
   }
 }
 return slots
}
const hasPace=s=>s.fill==='play'||s.fill==='rest'
function roundClock(r,s,pl){
 if(pl?.slots)return pl.slots[r]
 if(hasPace(s)&&typeof state!=='undefined'&&s===state?.settings)return plan(state.players.length,s).slots[r]
 return timeline(s)[r]
}
const roundTime=(r,s=state.settings,pl)=>time(s,roundClock(r,s,pl).offset)
function roundEnd(r,s=state.settings,pl){
 const slot=roundClock(r,s,pl)
 return time(s,slot.offset+slot.play)
}
// Each window of L+1 rounds can contain at most n*L appearances.
// Filling the earliest free slots gives a maximum prefix: moving a match
// later cannot free more than one later slot. A repeated player cycle
// realizes these counts exactly, since no window exceeds L full cycles.
function restCapacity(caps,breaks,n,L){
 if(!L)return caps.slice()
 const result=[],ceiling=Math.floor(n*L/4)
 let running=0,start=0
 for(let i=0;i<caps.length;i++){
  if(breaks[i]){start=i;running=0}
  if(i-start>L)running-=result[start++]
  const count=Math.min(caps[i],ceiling-running)
  result.push(count)
  running+=count
 }
 return result
}
function smoothRounds(counts,caps,breaks,n,L){
 const bound=Math.floor(n*L/4)
 const safe=r=>{
  let from=r,end=r
  while(from>0&&r-from<L&&!breaks[from])from--
  while(end+1<counts.length&&end-r<L&&!breaks[end+1])end++
  let sum=0
  for(let i=from;i<=end;i++){
   sum+=counts[i]
   if(i-from>L)sum-=counts[i-L-1]
   if(sum>bound)return false
  }
  return true
 }
 for(let pass=0;pass<12;pass++){
  let changed=false
  for(let j=counts.length-1;j>=0;j--){
   if(counts[j]>=caps[j])continue
   for(let i=0;i<counts.length;i++){
    if(counts[i]<=counts[j]+1)continue
    counts[i]--;counts[j]++
    if(safe(j)){changed=true;break}
    counts[i]++;counts[j]--
   }
  }
  if(!changed)break
 }
}
// Among equally short plans with the same number of appearances, keep
// rounds active and favour filling all courts, especially in larger windows.
// A state only needs the remaining match count and the last L seat counts.
const packedCache=new Map()
function packedCounts(n,p){
 const {rounds:R,counts,capacities:caps,breaks,triples,teamSize,total}=p
 const L=p.maxRun&&p.maxRun<R?p.maxRun:0
 if(counts.every((k,i)=>k===caps[i]||triples?.[i]))return counts
 const key=JSON.stringify([n,L,total,counts,caps,breaks,triples,teamSize])
 if(packedCache.has(key))return packedCache.get(key).slice()
 const min=counts.every(Boolean)?1:0,lower=[...counts,0],upper=[...counts,0]
 for(let i=R-1;i>=0;i--){
  lower[i]=(triples?.[i]?counts[i]:i===R-1?1:min)+lower[i+1]
  upper[i]=(triples?.[i]?counts[i]:caps[i])+upper[i+1]
 }
 let states=new Map([['',{left:total,history:[],score:0,prev:-1}]]),budget=24000
 for(let r=0;r<R;r++){
  const next=new Map(),cap=caps[r],trio=triples?.[r],width=trio?teamSize*2:4
  const boundary=!r||breaks[r]||caps[r-1]!==cap
  for(const parent of states.values()){
   const h=breaks[r]?[]:parent.history
   const seats=L?Math.floor((n*L-h.reduce((a,b)=>a+b,0))/width):cap
   const high=Math.min(trio?counts[r]:cap,seats,parent.left-lower[r+1])
   const low=Math.max(trio?counts[r]:r===R-1?1:min,parent.left-upper[r+1])
   for(let c=high;c>=low;c--){
    if(--budget<0)return counts
    const full=c===cap,history=L?h.concat(c*width).slice(-L):[],left=parent.left-c
    const id=left+'|'+history.join(',')+'|'+Number(full)
    // Scarce high-capacity periods take precedence. Break ties at the
    // start of each period, then space partial rounds apart.
    const score=parent.score-(c?0:1e10)+(full?cap*cap*1e6:0)
      +(boundary?c*10000:0)+(parent.prev!==Number(full)?1000:0)-(cap-c)**2-r*c
    if(next.has(id)&&next.get(id).score>=score)continue
    next.set(id,{left,history,score,prev:Number(full),c,parent})
   }
  }
  if(!next.size)return counts
  states=next
 }
 let node=null
 for(const v of states.values())if(!node||v.score>node.score)node=v
 const result=counts.slice()
 for(let r=R-1;r>=0;r--){result[r]=node.c;node=node.parent}
 if(packedCache.size>=96)packedCache.clear()
 packedCache.set(key,result.slice())
 return result
}
function plan(n,s){
 let pl=basePlan(n,s)
 if(pl.error)return pl
 if(s.flex&&pl.minutes>s.duration){
  const strict=basePlan(n,{...s,flex:0})
  if(!strict.error&&strict.games>=pl.games)pl=strict
 }
 // Keep the exact round profile of archived 3v3 draws created before this option.
 if(s.fullCourts===true||(!pl.triples&&s.fullCourts!==false))pl.counts=packedCounts(n,pl)
 pl.baseMinutes=pl.minutes
 pl.slots=timeline(s).slice(0,pl.rounds)
 if(hasPace(s)){
  const slots=spreadTime(s,pl)
  if(!slots)return {error:'当前时段无法保留已记分或锁定的轮次。请恢复原活动时间、场地或场数。'}
  pl.slots=slots
  pl.minutes=slots.at(-1).offset+slots.at(-1).play
 }
 pl.overrun=Math.max(0,pl.minutes-s.duration)
 return pl
}
// Keep each round's capacity and the original rest constraints. A change
// in the pace alone must never change the draw, the score or the Elo ledger.
function spreadTime(s,pl){
 const periods=segments(s),start=s.hold?.length||0,playMode=s.fill==='play'
 if(start>pl.rounds)return null
 const minGap=r=>pl.breaks[r]?s.play+2*s.gap:s.gap
 function layout(extra){
  const slots=[]
  let w=0,end=0
  for(let r=0;r<pl.rounds;r++){
   const fixed=s.hold?.[r]
   const play=fixed?fixed.play:s.play+(playMode&&pl.counts[r]?extra:0)
   const earliest=r?end+minGap(r):0
   if(fixed&&fixed.offset<earliest)return null
   const begin=fixed?fixed.offset:Math.max(earliest,r&&!playMode?end+s.gap+extra:0)
   while(w<periods.length){
    const p=periods[w]
    if(p.courts>=pl.capacities[r]&&Math.max(begin,p.from)+play<=p.to)break
    w++
   }
   if(w>=periods.length)return null
   const offset=Math.max(begin,periods[w].from)
   if(fixed&&fixed.offset!==offset)return null
   slots.push({offset,play,courts:periods[w].courts,reset:pl.breaks[r],window:w})
   end=offset+play
  }
  return slots
 }
 // Earliest placement is monotone in the uniform increase. Where minutes
 // don't divide evenly, apportion the remainder within each booking.
 let lo=0,hi=playMode?120-s.play:60-s.gap,slots=layout(0)
 if(!slots)return null
 while(lo<hi){
  const mid=Math.ceil((lo+hi)/2),trial=layout(mid)
  if(trial){lo=mid;slots=trial}else hi=mid-1
 }
 for(let i=start;i<pl.rounds;){
  let j=i+1
  while(j<pl.rounds&&slots[j].window===slots[i].window)j++
  const end=j<pl.rounds?Math.min(periods[slots[i].window].to,slots[j].offset-minGap(j)):periods[slots[i].window].to
  let left=end-slots[j-1].offset-slots[j-1].play
  const pads=range(j-i).map(k=>{
   const r=i+k
   if(playMode)return pl.counts[r]?120-slots[r].play:0
   if(!r||r===i&&i>start&&j-i>1)return 0
   return Math.max(0,60-(slots[r].offset-slots[r-1].offset-slots[r-1].play))
  })
  const adds=pads.map(()=>0)
  while(left>0){
   const eligible=range(j-i).filter(k=>pads[k]>adds[k])
   if(!eligible.length)break
   const grant=left
   for(const [t,k] of eligible.entries()){
    const v=Math.min(pads[k]-adds[k],Math.floor((t+1)*grant/eligible.length)-Math.floor(t*grant/eligible.length))
    adds[k]+=v;left-=v
   }
  }
  let delay=0
  for(let k=i;k<j;k++){
   if(playMode){slots[k].offset+=delay;slots[k].play+=adds[k-i]}
   delay+=adds[k-i]
   if(!playMode)slots[k].offset+=delay
  }
  i=j
 }
 return slots
}
function basePlan(n,s){
 if(!num(n,4,64))return {error:'请安排 4 至 64 名球员。'}
 const error=timingError(s)
 if(error)return {error}
 const slots=timeline(s),limit=slots.length,courts=Math.min(s.courts,Math.floor(n/4))
 if(s.trio&&s.trio!=='off')return triplePlan(n,s,slots)
 const caps=slots.map(x=>Math.min(x.courts,courts)),breaks=slots.map(x=>x.reset)
 const step=n%2?4:n%4?2:1,maxRun=s.maxRun||0
 const usable=restCapacity(caps,breaks,n,maxRun)
 const quota=v=>step*Math.floor(4*v.reduce((a,b)=>a+b,0)/(n*step))
 const max=quota(usable),unrestricted=quota(caps)
 let note=''
 if(max<unrestricted){
  let relax=maxRun+1
  while(relax<limit&&quota(restCapacity(caps,breaks,n,relax))<unrestricted)relax++
  note=`最多连打 ${maxRun} 场时，每人最多 ${max} 场。将上限调至 ${relax} 场可排到每人 ${unrestricted} 场。`
 }
 if(!max)return {max,step,error:`${n} 人等场需要每人至少 ${step} 场。${note||'当前时段不足，请延长场地时间、缩短单场或增加场地。'}`}
 const games=s.target||max
 if(games%step)return {max,step,error:`每场双打需要 4 人。${n} 人参赛时，每人场数须为 ${step} 的倍数，可改为 ${max} 场。`}
 if(games>max)return {max,step,error:`每人 ${games} 场超出当前安排。${note||'按可用场地与时间，每人最多 '+max+' 场（最多 60 轮）。'}`}
 const total=n*games/4,counts=[]
 let left=total
 for(const v of usable){
  const count=Math.min(left,v)
  counts.push(count);left-=count
  if(!left)break
 }
 const rounds=counts.length,capacities=caps.slice(0,rounds)
 if(maxRun)smoothRounds(counts,capacities,breaks,n,maxRun)
 return {rounds,games,total,courts,minutes:slots[rounds-1].offset+s.play,max,step,limit,capacities,counts,breaks:breaks.slice(0,rounds),maxRun,sameType:wantsType(s),unrestricted,note}
}
function longestRun(matches,pl){
 const last=new Map(),run=new Map()
 let max=0
 for(const m of matches.slice().sort((a,b)=>a.r-b.r)){
  for(const id of ids(m)){
   const next=last.get(id)===m.r-1&&!pl.breaks[m.r]?run.get(id)+1:1
   last.set(id,m.r);run.set(id,next)
   max=Math.max(next,max)
  }
 }
 return max
}
function validate(state){
  const {players,settings:s,matches}=state
  if((s?.ratingMode!==undefined&&!['joint','classic'].includes(s.ratingMode))||
     (s?.ratingWeight!==undefined&&!num(s.ratingWeight,0,100)))throw Error('评分模式或更新比例无效，请选择 0 到 100 的整数百分比。')
  if(!Array.isArray(players)||!Array.isArray(matches)||typeof s?.title!=='string'||!s.title.trim()||s.title.length>32||!Object.hasOwn(modes,s.mode)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(s.start))throw Error('活动信息不完整。')
  const party=new Set(), counts=new Map(), used=new Set(),places=new Set()
  if(state.book&&!Array.isArray(state.book))throw Error('历史球员数据不完整。')
  for(let p of players){
    if(typeof p.name!=='string'||!p.name.trim()||p.name.length>16||party.has(p.name.trim())||typeof p.id!=='string'||!/^[a-zA-Z0-9_-]{1,40}$/.test(p.id)||counts.has(p.id)||!num(p.rating,-50000,50000)||!['M','F'].includes(p.gender))throw Error('请检查姓名、Elo 分和性别，重名可加昵称区分。')
    party.add(p.name.trim());counts.set(p.id,0)
  }
  const pl=plan(players.length,s)
  if(pl.error)throw Error(pl.error)
  if(matches.length!==pl.total)throw Error('总场数无法匹配，请重新编排。')
  const triplePlayers=new Set(),roundCounts=range(pl.rounds).map(()=>0)
  for(let m of matches){
    if(!num(m.r,0,pl.rounds-1)||!num(m.c,0,pl.slots[m.r].courts-1)||places.has(mid(m))||![m.a,m.b].every(t=>Array.isArray(t)&&t.length===(pl.triples?.[m.r]?pl.teamSize:2)))throw Error('场地或轮次冲突。')
    if(m.score&&(!Array.isArray(m.score)||m.score.length!==2||!m.score.every(x=>num(x,0,999))||m.score[0]===m.score[1]))throw Error('比分格式不正确。')
    places.add(mid(m))
    roundCounts[m.r]++
    if(m.a.length>2)for(const id of ids(m)){
     if(triplePlayers.has(id))throw Error('每位球员在同次活动中最多参加 1 场 3v3。')
     triplePlayers.add(id)
    }
    for(let id of ids(m)){
      const key=m.r+'/'+id
      if(!counts.has(id)||used.has(key))throw Error(`第 ${m.r+1} 轮有球员冲突，请调整后重试。`)
      used.add(key); counts.set(id,counts.get(id)+1)
    }
  }
  if([...counts.values()].some(x=>x!==pl.games))throw Error('无法满足全员等场，请减少锁定后重试。')
  if(pl.triples&&roundCounts.some((v,i)=>v!==pl.counts[i]))throw Error('3v3 与双打场次分配不符合本次计划。')
  if(s.oneWomen&&matches.filter(m=>gameType(m,players)==='女双').length!==1)throw Error('当前赛程与「安排女双」设置不符，请调整对阵或取消勾选。')
  if(pl.maxRun&&longestRun(matches,pl)>pl.maxRun)throw Error('有球员超过最多连打 '+pl.maxRun+' 场的限制，请调整锁定场次或放宽限制。')
  return state
}
// Only the event's opening ratings drive the draw. Scores lock a fixture in
// place but its outcome has no bearing on the remaining pairings.
const openingRatings=players=>new Map(players.map(p=>[p.id,p.rating]))
function rotationAttendance(players,pl,seed){
 let z=(Number(seed)>>>0)||1
 function shuffle(xs){
  for(let i=xs.length-1;i>0;i--){
   z=(Math.imul(z,1664525)+1013904223)>>>0
   const j=Math.floor(z/4294967296*(i+1))
   ;[xs[i],xs[j]]=[xs[j],xs[i]]
  }
  return xs
 }
 const n=players.length
 let cycle=shuffle(players.slice())
 if(pl.sameType&&n%2===0){
   const f=cycle.filter(p=>p.gender==='F'),m=cycle.filter(p=>p.gender==='M')
   if(f.length%2===0){
     cycle=[]
     const count=f.length
     let carry=2*(z%(n/2))
     for(let i=0;i<n;i+=2){
      carry+=count
      const group=carry>=n?f:m
      cycle.push(group.pop(),group.pop())
      if(carry>=n)carry-=n
     }
   }
 }
 let pos=0
 return pl.counts.map(k=>range(4*k).map(()=>cycle[pos++%n].id))
}
// Rotate unused court numbers. Keep all pinned fixtures, including any
// previously scored ones, on the original court in the original round.
function assignCourts(data,pl,fixed){
 const pins=new Set(fixed.map(mid)),used=range(data.settings.courts).map(()=>0),last=used.map(()=>-1)
 const opportunities=used.map((_,c)=>pl.slots.filter(w=>w.courts>c).length)
 const rows=range(pl.rounds).map(()=>[])
 for(const m of data.matches)rows[m.r].push(m)
 const matches=[]
 for(const [r,row] of rows.entries()){
  const pinned=row.filter(m=>pins.has(mid(m))||required(m))
  const movable=row.filter(m=>!pins.has(mid(m))&&!required(m))
  const free=range(pl.slots[r].courts).filter(c=>!pinned.some(m=>m.c===c))
  const chosen=free.sort((a,b)=>used[a]-used[b]||opportunities[a]-opportunities[b]||last[a]-last[b]||a-b).slice(0,movable.length)
  // Retain existing assignments that are in the selected set.
  const extras=chosen.filter(c=>!movable.some(m=>m.c===c))
  const planned=pinned.concat(movable.map(m=>chosen.includes(m.c)?m:{...m,c:extras.shift()}))
  for(const m of planned.sort((a,b)=>a.c-b.c)){
   used[m.c]++;last[m.c]=r;matches.push(m)
  }
 }
 return validate({...data,matches})
}
function generate(players,settings,fixed=[],seed=Math.floor(Math.random()*2e9)+1,prior=[]){
  const pl=plan(players.length,settings)
  if(pl.error)throw Error(pl.error)
  for(const m of fixed)if(!num(m.r,0,pl.rounds-1)||!num(m.c,0,pl.slots[m.r].courts-1))throw Error(`第 ${m.r+1} 轮 ${m.c+1} 号场已锁定或记分，新时段无法保留它。请调整场地或时间。`)
  const solve=(fixtures,drawSeed)=>solveFixtures(players,settings,pl,fixtures,drawSeed,prior)
  const result=settings.oneWomen?reserveWomen(players,settings,pl,fixed,seed,prior,solve):solve(fixed,seed)
  return assignCourts(result,pl,fixed)
}
function solveFixtures(players,settings,pl,fixed,seed,prior){
  if(pl.triples)return solveTriples(players,settings,{...pl,noExtraWomen:!!settings.oneWomen},fixed,seed,prior)
  const config={players,rounds:pl.rounds,courts:settings.courts,games:pl.games,mode:settings.mode,fixed:copy(fixed),seed}
  if(settings.periods||pl.maxRun)config.capacities=pl.slots.map(w=>w.courts)
  if(settings.fullCourts!==false)config.preferredCounts=pl.counts
  if(pl.sameType)config.sameType=true
  if(settings.oneWomen)config.noExtraWomen=true
  if(pl.maxRun||settings.oneWomen&&pl.sameType){
   if(pl.maxRun&&longestRun(fixed,pl)>pl.maxRun)throw Error('已记分或锁定的比赛让球员连续上场超过 '+pl.maxRun+' 场。请放宽上限或调整锁定。')
   const attendance=fixed.length?solveLockedAttendance(players,pl.maxRun?pl:{...pl,maxRun:pl.rounds},fixed,seed,prior):rotationAttendance(players,pl,seed)
   if(!attendance&&pl.maxRun)throw Error('未找到能同时保留锁定对阵、全员等场和连打上限的安排。请调整锁定场次、延长时间或放宽上限。')
   if(attendance)Object.assign(config,{attendance,allowAttendanceSwaps:true,maxRun:pl.maxRun,breaks:pl.breaks})
  }
  const result=Rota.solve(config)
  if(result.error)throw Error(result.error)
  const held=new Map(fixed.map(m=>[mid(m),m]))
  const matches=result.matches.map(m=>held.get(mid(m))||{r:m.r,c:m.c,a:m.a,b:m.b}).sort((a,b)=>a.r-b.r||a.c-b.c)
  if(fixed.some(m=>!matches.some(x=>mid(m)===mid(x))))throw Error('锁定场次超出新赛程，请先调整锁定。')
  return validate({settings,players,matches})
}
const required=m=>!!(m.lock||m.score)
const checksum=m=>[m.a.slice().sort().join(','),m.b.slice().sort().join(',')].sort().join('|')
function stats(data){
  const pts=openingRatings(data.players)
  let diff=0,rep=0,mixed=0,spread=0,max=0
  const teams=new Set()
  for(const m of data.matches){
    const values=ids(m).map(id=>pts.get(id))
    const gap=Math.abs(teamMean(m.a,pts)-teamMean(m.b,pts))
    diff+=gap; max=Math.max(max,gap);spread+=Math.max(...values)-Math.min(...values)
    for(const t of [m.a,m.b])for(let i=0;i<t.length;i++)for(let j=i+1;j<t.length;j++){
      const pair=[t[i],t[j]].sort().join(',')
      if(teams.has(pair))rep++
      teams.add(pair)
    }
    if(gameType(m,data.players)==='混双')mixed++
  }
  return {diff:(diff/data.matches.length).toFixed(1),spread:(spread/data.matches.length).toFixed(1),max,rep,mixed}
}
function tripleSummary(data,pl){
 if(!pl.triples)return ''
 const selected=new Set(data.matches.filter(m=>m.a.length>2).flatMap(ids))
 const skip=data.players.filter(p=>!selected.has(p.id))
 const rounds=range(pl.rounds).filter(i=>pl.triples[i]).map(i=>`第 ${i+1} 轮（${roundTime(i,data.settings,pl)}）`).join('、')
 return `<br>3v3 在${rounds}。${skip.length?'只打双打的球员有 '+skip.map(p=>esc(p.name)).join('、')+'。':'每人参与 1 场。'}${pl.teamSize===4?'每队 4 人，场上 3 人。建议每 4 分按名单顺序轮换 1 人，全队共享本场结果。':''}`
}
function drawDetails(data,pl=plan(data.players.length,data.settings)){
 const counts={'混双':0,'男双':0,'女双':0,'自由双打':0,'3v3':0,'3v3 轮换':0}
 for(const m of data.matches)counts[gameType(m,data.players)]++
 const text=Object.entries(counts).filter(([k,v])=>v).map(([k,v])=>k+' '+v+' 场').join(' · ')
 const rest='最长连打 '+longestRun(data.matches,pl)+' 场'+(pl.maxRun?'（上限 '+pl.maxRun+' 场）':'')
 const women=data.settings.oneWomen&&data.matches.find(m=>gameType(m,data.players)==='女双')
 const location=women?`<br>女双在第 ${women.r+1} 轮 · ${roundTime(women.r,data.settings,pl)} · ${women.c+1} 号场`:''
 const tripleInfo=tripleSummary(data,pl)
 return `${rest}<br>${text}${location}${tripleInfo}${pl.sameType&&counts['自由双打']?'<br>自由双打为双方男女组合不同的场次。':''}`
}
function ranking(data,order='win'){
  const table=new Map(data.players.map(p=>[p.id,{...p,played:0,win:0,loss:0,points:0,against:0,diff:0,rate:0}]))
  for(const m of data.matches)if(m.score){
    for(const [i,t] of [m.a,m.b].entries())for(const id of t){
      const a=table.get(id),f=m.score[i],v=m.score[1-i]
      a.played++;a[f>v?'win':'loss']++;a.points+=f;a.against+=v;a.diff+=f-v;a.rate=a.win/a.played
    }
  }
  const by=(a,b)=>(!!b.played-!!a.played)||b[order]-a[order]||b.win-a.win||b.diff-a.diff||b.points-a.points
  const rows=[...table.values()].sort(by)
  rows.forEach((p,i)=>p.rank=!p.played?'—':i&&by(rows[i-1],p)===0?rows[i-1].rank:i+1)
  return rows
}
function gameType(m,players=state.players){
 if(m.a.length>2)return m.a.length===4?'3v3 轮换':'3v3'
 const women=t=>t.filter(id=>players.find(p=>p.id===id).gender==='F').length
 const a=women(m.a),b=women(m.b)
 return a===b?['男双','混双','女双'][a]:'自由双打'
}
