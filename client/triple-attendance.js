// Whole rounds use either doubles or the special group size. Attendance is
// counted per person (including a rotating fourth), independently of teams.
function solveTripleAttendance(players,pl,fixed=[],seed=1,prior=[]){
 const {rounds:R,games:G,counts,triples,breaks=[],sameType,noExtraWomen}=pl
 const N=players.length,L=Math.min(pl.maxRun||R,R),size=pl.teamSize===4?4:3
 const rounds=range(R),people=range(N),idx=new Map(players.map((p,i)=>[p.id,i]))
 const width=r=>triples[r]?size:2
 const seats=rounds.map(r=>counts[r]*2*width(r))
 const capacity=r=>pl.capacities?.[r]??pl.courts??counts[r]
 const sum=xs=>xs.reduce((a,b)=>a+b,0)
 if(!R||!N||idx.size!==N||G>R||sum(seats)!==N*G||
    rounds.some(r=>!Number.isInteger(counts[r])||counts[r]<0||counts[r]>capacity(r)||seats[r]>N)||
    sum(seats.filter((_,r)=>triples[r]))>N)return null
 const pinned=rounds.map(()=>new Set()),places=new Set(),special=new Set()
 for(const m of fixed){
  if(!pinned[m.r]||!Number.isInteger(m.c)||m.c<0||m.c>=(pl.slots?.[m.r]?.courts??capacity(m.r))||places.has(mid(m))||
     m.a.length!==width(m.r)||m.b.length!==width(m.r))return null
  places.add(mid(m))
  for(const id of ids(m)){
   const i=idx.get(id)
   if(i===undefined||pinned[m.r].has(i)||triples[m.r]&&special.has(i))return null
   pinned[m.r].add(i)
   if(triples[m.r])special.add(i)
  }
  if(pinned[m.r].size>seats[m.r])return null
 }
 const female=i=>players[i].gender==='F'
 const pinWomen=pinned.map(row=>[...row].filter(female).length)
 const free=seats.map((s,r)=>s-pinned[r].size)
 const needsMen=r=>noExtraWomen&&!triples[r]
 function legal(rows){
  const games=new Uint8Array(N),runs=new Uint8Array(N),once=new Set()
  for(const r of rounds){
   const row=new Set(rows[r])
   if(rows[r].length!==seats[r]||row.size!==seats[r]||row.has(undefined))return false
   for(const i of pinned[r])if(!row.has(i))return false
   if(needsMen(r)&&rows[r].filter(female).length-pinWomen[r]>3*free[r]/4)return false
   for(const i of people){
    if(breaks[r]||!row.has(i))runs[i]=0
    if(!row.has(i))continue
    if(++runs[i]>L||triples[r]&&once.has(i))return false
    if(triples[r])once.add(i)
    games[i]++
   }
  }
  return games.every(v=>v===G)
 }
 const asIds=rows=>rows.map(row=>row.map(i=>players[i].id))
 const old=rounds.map(()=>[])
 if(Array.isArray(prior)){
  for(const m of prior)if(old[m.r])for(const id of ids(m))old[m.r].push(idx.get(id))
  if(legal(old))return asIds(old)
 }
 let z=seed>>>0
 const rand=()=>((z=(Math.imul(z,1664525)+1013904223)>>>0)/4294967296)
 // Try equal-gender attendance pairs first. These are not playing partners.
 // Only pair people with identical locks. Fall back to individuals if needed.
 const paired=[],buckets=new Map()
 if(sameType&&N%2===0){
  for(const i of people){
   const k=players[i].gender+rounds.map(r=>+pinned[r].has(i)).join('')
   if(!buckets.has(k))buckets.set(k,[])
   buckets.get(k).push(i)
  }
  for(const group of buckets.values()){
   while(group.length>=2){
    const a=group.pop(),b=group.splice(Math.floor(rand()*group.length),1)[0]
    paired.push([a,b])
   }
  }
 }
 function search(units,reverse,limit){
  const order=reverse?rounds.slice().reverse():rounds
  const n=units.length,step=units[0].length,all=range(n)
  const women=units.map(group=>Number(female(group[0]))),nWomen=sum(women)
  const slots=order.map(r=>seats[r]/step),tr=order.map(r=>+!!triples[r])
  const reset=order.map(r=>!!breaks[r+(reverse?1:0)])
  const available=order.map(r=>seats[r]>pinned[r].size)
  const tripleLeft=new Uint16Array(R+1)
  for(let t=R-1;t>=0;t--)tripleLeft[t]=tripleLeft[t+1]+tr[t]*slots[t]
  // Each L+1 window needs at least one bye per player. Once the spare
  // byes are exhausted, anyone already rested must play the rest of it.
  const spans=rounds.map(()=>[])
  for(let t=0,start=0;t<R;t++){
   if(reset[t])start=t
   if(t-start<L)continue
   let spare=n*L
   for(let j=t-L;j<=t;j++)spare-=slots[j]
   if(spare<0)return null
   for(let j=t-L;j<=t;j++){
    spans[j].push([j-t+L,spare])
    spare-=n-slots[j]
   }
  }
  // Suffix DP for each distinct lock pattern. For a given incoming run,
  // keep separate maxima for exactly zero or one future special appearance.
  // Every intermediate total is reachable by omitting unlocked doubles.
  const profiles=new Map()
  const spec=units.map(([i])=>{
   const pattern=order.map(r=>+pinned[r].has(i)).join('')
   if(profiles.has(pattern))return profiles.get(pattern)
   const high=range(R+1).map(()=>new Int16Array((L+1)*2).fill(-1000))
   const low=new Uint8Array(R+1),pin=order.map(r=>pinned[r].has(i)||seats[r]===N)
   for(let h=0;h<=L;h++)high[R][2*h]=0
   for(let t=R-1;t>=0;t--){
    low[t]=low[t+1]+Number(pin[t]&&!tr[t])
    for(let h=0;h<=L;h++){
     const run=reset[t]?0:h
     for(let q=0;q<=1;q++){
      const skip=pin[t]?-1000:high[t+1][q]
      const play=run<L&&q>=tr[t]&&(pin[t]||available[t])?1+high[t+1][2*(run+1)+q-tr[t]]:-1000
      high[t][2*h+q]=Math.max(skip,play)
     }
    }
   }
   const table={high,low,pin,key:profiles.size}
   profiles.set(pattern,table)
   return table
  })
  // A bitmask tells whether this player can complete the schedule with
  // no special appearance left (1), exactly one (2), or either (3).
  function options(i,t,run,left,used){
   const {high,low}=spec[i],next=high[t]
   return Number(left>=low[t]&&left<=next[2*run])|
     (!used&&left>low[t]&&left<=next[2*run+1]?2:0)
  }
  const rows=rounds.map(()=>[]),dead=rounds.map(()=>new Set())
  const left=new Uint8Array(n).fill(G),used=new Uint8Array(n),streak=new Uint8Array(n)
  let budget=limit
  function draw(t){
   if(t===R)return left.every(v=>!v)
   if(--budget<0)return false
   const r=order[t],row=rows[r],before=streak.slice()
   let must=0
   for(const [width,spare] of spans[t]){
    let more=spare
    for(const i of all)if(streak[i]<width)more++
    if(more<0)return false
    if(!more)must=Math.max(must,width)
   }
   const choices=[],signature=[]
   let forced=0,possible=0
   for(const i of all){
    const run=reset[t]?0:streak[i],{pin,key}=spec[i]
    const skip=run>=must&&!pin[t]?options(i,t+1,0,left[i],used[i]):0
    let play=run<L&&(!tr[t]||!used[i])&&(pin[t]||available[t])?
     options(i,t+1,run+1,left[i]-1,used[i]||tr[t]):0
    if(tr[t]&&play)play=2
    const mask=skip|play
    if(!mask)return false
    if(mask===2)forced++
    if(mask&2)possible++
    let state=((key*(G+1)+left[i])*(L+1)+run)*2+used[i]
    if(noExtraWomen)state=state*2+women[i]
    signature.push(state)
    choices.push({i,skip,play,state,run,mask})
   }
   if(forced>tripleLeft[t]||possible<tripleLeft[t])return false
   const key=signature.sort((a,b)=>a-b).join(',')
   if(dead[t].has(key))return false
   row.length=0
   const candidates=[]
   for(const {i,skip,play,state,run,mask} of choices){
    const allowed=mask!==3?mask:forced===tripleLeft[t]?1:possible===tripleLeft[t]?2:3
    if(!(skip&allowed)){
     if(!(play&allowed))return false
     row.push(i)
    }else if(play&allowed){
     const keep=old[r].includes(units[i][0])
     const points=5*left[i]-1.6*run-2*spec[i].low[t+1]+(keep?4:0)+rand()
     candidates.push({i,state,points})
    }
   }
   const open=slots[t]-row.length
   if(open<0||open>candidates.length)return false
   candidates.sort((a,b)=>b.points-a.points)
   const freeWomen=()=>step*row.reduce((v,i)=>v+women[i],0)-pinWomen[r]
   if(sameType||needsMen(r)){
    // An even number of women in the unlocked seats permits like-for-like
    // teams. Keep at least one man per free court when extra WD is forbidden.
    const scores=[[0],[0]],forcedWomen=freeWomen()
    for(const {i,points} of candidates){
     const a=scores[women[i]]
     a.push(a[a.length-1]+points)
    }
    let take=-1,best=-Infinity
    for(let k=0;k<=open;k++){
     if(k>=scores[1].length||open-k>=scores[0].length)continue
     const f=forcedWomen+k*step
     if(needsMen(r)&&f>3*free[r]/4)continue
     const diff=Math.abs(f-free[r]*nWomen/n)
     const loss=(f%2)*(tr[t]?12:1000)+diff*1.8+Math.max(0,2*f-free[r])*4
     const score=scores[1][k]+scores[0][open-k]-(sameType?loss:0)
     if(score>best){best=score;take=k}
    }
    if(take<0)return false
    const quota=[open-take,take]
    for(const c of candidates)c.preferred=Number(quota[women[c.i]]-- > 0)
    candidates.sort((a,b)=>b.preferred-a.preferred)
   }
   // Players in one group have identical hard constraints. Branch on how
   // many play, rather than on every permutation of the same assignment.
   const byState=new Map()
   for(const [j,{i,state}] of candidates.entries()){
    if(!byState.has(state))byState.set(state,{members:[],goal:0})
    const group=byState.get(state)
    group.members.push(i)
    if(j<open)group.goal++
   }
   const groups=[...byState.values()]
   function choose(k,want,remaining){
    if(!want){
     if(needsMen(r)&&freeWomen()>3*free[r]/4){budget--;return false}
     streak.fill(0)
     for(const i of row){streak[i]=reset[t]?1:before[i]+1;left[i]--;used[i]+=tr[t]}
     if(draw(t+1))return true
     for(const i of row){left[i]++;used[i]-=tr[t]}
     streak.set(before)
     return false
    }
    const {members,goal}=groups[k],len=members.length
    const lo=Math.max(0,want-(remaining-len)),hi=Math.min(len,want)
    const first=Math.max(lo,Math.min(hi,goal))
    for(let d=0;d<=hi-lo&&budget>0;d++){
     for(const take of d?[first-d,first+d]:[first]){
      if(take<lo||take>hi)continue
      row.push(...members.slice(0,take))
      if(choose(k+1,want-take,remaining-len))return true
      row.length-=take
     }
    }
    return false
   }
   if(choose(0,open,candidates.length))return true
   dead[t].add(key)
   return false
  }
  if(!draw(0))return null
  const result=rows.map(row=>row.flatMap(i=>units[i]))
  return legal(result)?asIds(result):null
 }
 if(paired.length*2===N){
  const pairDraw=search(paired,false,1200)||search(paired,true,1200)
  if(pairDraw)return pairDraw
 }
 const singles=people.map(i=>[i])
 return search(singles,false,4500)||search(singles,true,4500)
}
