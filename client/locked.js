// A locked fixture fixes four appearances, not the rest of its round. Build a
// legal attendance matrix before the pairing optimizer assigns courts and teams.
function solveLockedAttendance(players,pl,fixed,seed,prior){
 const {rounds:R,games:G,total,capacities,counts,breaks=[],sameType}=pl
 const N=players.length,L=Math.min(pl.maxRun,R)
 const index=new Map(players.map((p,i)=>[p.id,i]))
 const held=range(R).map(()=>new Set()),places=new Set(),people=range(N)
 for(const m of fixed){
  if(!held[m.r]||m.c<0||m.c>=(pl.slots?.[m.r]?.courts??capacities[m.r])||places.has(mid(m)))return null
  places.add(mid(m))
  for(const id of ids(m)){
   const i=index.get(id)
   if(i===undefined||held[m.r].has(i))return null
   held[m.r].add(i)
  }
 }
 const legal=rows=>{
  const played=new Uint8Array(N),run=new Uint8Array(N)
  for(let r=0;r<R;r++){
   const row=rows[r],set=new Set(row)
   if(row.length%4||row.length>capacities[r]*4||set.size!==row.length||set.has(undefined))return false
   for(const i of held[r])if(!set.has(i))return false
   for(let i=0;i<N;i++){
    if(breaks[r]||!set.has(i))run[i]=0
    if(set.has(i)){
     played[i]++
     if(++run[i]>L)return false
    }
   }
  }
  return played.every(n=>n===G)
 }
 const asIds=rows=>rows.map(row=>row.map(i=>players[i].id))
 const old=range(R).map(()=>[])
 if(Array.isArray(prior)){
  for(const m of prior)if(old[m.r])for(const id of ids(m))old[m.r].push(index.get(id))
  if(legal(old)&&old.every((row,r)=>row.length===4*counts[r]))return asIds(old)
 }
 let random=seed>>>0
 const rand=()=>((random=(Math.imul(random,1664525)+1013904223)>>>0)/4294967296)

 // In any L+1 consecutive rounds, every player needs at least one bye.
 // Reserve locked matches first, then try different placements of spare courts.
 const base=held.map(row=>row.size/4),windows=[],cover=range(R).map(()=>[])
 const bound=Math.floor(N*L/4)
 for(let r=0,start=0;r<R;r++){
  if(breaks[r])start=r
  if(r-start<L)continue
  const window=range(L+1).map(k=>r-L+k)
  windows.push(window)
  for(const k of window)cover[k].push(window)
 }
 const sum=xs=>xs.reduce((s,v)=>s+v,0)
 const slack=(a,w)=>bound-w.reduce((s,r)=>s+a[r],0)
 const fits=a=>sum(a)===total&&a.every((v,r)=>v>=base[r]&&v<=capacities[r]&&Number.isInteger(v))&&windows.every(w=>slack(a,w)>=0)
 const profiles=[]
 function include(a){
  if(fits(a)&&!profiles.some(v=>v.every((n,r)=>n===a[r])))profiles.push(a)
 }
 include(counts)
 include(old.map(row=>row.length/4))
 const order=range(R)
 for(let k=0;k<12;k++){
  const a=base.slice()
  if(k!==1)a[R-1]=Math.max(1,a[R-1])
  let left=total-sum(a)
  for(const r of order){
   let add=Math.min(left,capacities[r]-a[r])
   for(const w of cover[r])add=Math.min(add,slack(a,w))
   if(add<0)break
   a[r]+=add
   left-=add
  }
  include(a)
  if(k===1)order.reverse()
  if(k>=2)for(let j=R-1;j>0;j--){
   const h=Math.floor(rand()*(j+1))
   ;[order[j],order[h]]=[order[h],order[j]]
  }
 }
 if(!profiles.length)return null

 // A full L+1 window has exactly one bye per player. Propagate the resulting
 // forced byes (and appearances) across overlapping windows before branching.
 const rules=new Map()
 function infer(profile){
  const marks=held.map(row=>Int8Array.from(people,i=>Number(row.has(i))))
  let changed=true
  function fill(cells,count){
   let yes=0,open=0
   for(const [r,i] of cells){
    yes+=Number(marks[r][i]>0)
    open+=Number(!marks[r][i])
   }
   if(count<yes||count>yes+open)return false
   if(open&&(yes===count||yes+open===count)){
    changed=true
    for(const [r,i] of cells)if(!marks[r][i])marks[r][i]=yes===count?-1:1
   }
   return true
  }
  const rows=range(R).map(r=>people.map(i=>[r,i]))
  const columns=people.map(i=>range(R).map(r=>[r,i]))
  while(changed){
   changed=false
   for(let r=0;r<R;r++)if(!fill(rows[r],4*profile[r]))return null
   for(let i=0;i<N;i++)if(!fill(columns[i],G))return null
   for(const w of windows){
    const byes=new Uint8Array(N)
    let extra=w.reduce((v,r)=>v-4*profile[r],N*L)
    if(!extra){
     // Sliding a saturated window by one round cannot add an appearance
     // for anyone unless their outgoing round was also an appearance.
     const a=w[0],b=w[L]
     for(const [outside,inside] of [[a-1,b],[b+1,a]]){
      if(outside<0||outside>=R||breaks[outside<a?a:outside])continue
      for(const i of people){
       if(marks[outside][i]>0&&marks[inside][i]<0)return null
       if(marks[outside][i]>0&&!marks[inside][i]){marks[inside][i]=1;changed=true}
       if(!marks[outside][i]&&marks[inside][i]<0){marks[outside][i]=-1;changed=true}
      }
     }
    }
    for(const i of people){
     let open=0,last
     for(const r of w){
      if(!marks[r][i]){open++;last=r}
      else if(marks[r][i]<0)byes[i]++
     }
     if(!byes[i]){
      if(!open)return null
      if(open===1){marks[last][i]=-1;changed=true}
     }else extra-=byes[i]-1
    }
    if(extra<0)return null
    if(!extra)for(const i of people)if(byes[i]){
     for(const r of w)if(!marks[r][i]){marks[r][i]=1;changed=true}
    }
   }
  }
  return marks
 }
 // Try both directions. For each player and possible current streak, the
 // suffix DP gives the exact maximum remaining appearances compatible with
 // all future locks. Dropping any unlocked appearance preserves feasibility.
 function search(profile,reverse,limit,attempt){
  if(!rules.has(profile))rules.set(profile,infer(profile))
  const marks=rules.get(profile)
  if(!marks)return null
  const order=range(R)
  if(reverse)order.reverse()
  const reset=order.map(r=>!!breaks[r+Number(reverse)])
  const locked=order.map(r=>held[r]),slots=order.map(r=>4*profile[r])
  const spans=order.map((r,t)=>cover[r].map(w=>{
   const start=t-(reverse?w[L]-r:r-w[0])
   // Extra byes remaining in this window, before crediting each player
   // who has already rested at least once in its finished portion.
   let spare=w.reduce((v,k)=>v-4*profile[k],N*L)
   for(let u=start;u<t;u++)spare-=N-slots[u]
   return [t-start,spare]
  }))
  const need=range(R+1).map(()=>new Uint8Array(N))
  const high=range(R+1).map(()=>new Int16Array(N*(L+1)))
  const pattern=range(R+1).map(()=>Array(N).fill(''))
  for(let t=R-1;t>=0;t--)for(const i of people){
   const mark=marks[order[t]][i],pin=mark>0,pos=i*(L+1)
   need[t][i]=need[t+1][i]+Number(pin)
   pattern[t][i]=mark?mark*(t+1)+','+pattern[t+1][i]:pattern[t+1][i]
   const skip=pin?-1000:high[t+1][pos]
   for(let prev=0;prev<=L;prev++){
    const run=reset[t]?0:prev
    const play=mark>=0&&run<L?1+high[t+1][pos+run+1]:-1000
    high[t][pos+prev]=Math.max(skip,play)
   }
  }
  const rows=range(R).map(()=>[])
  const left=new Int16Array(N).fill(G),streak=new Uint8Array(N)
  let budget=limit,branches=N*limit
  function draw(t){
   if(t===R)return left.every(x=>!x)
   if(--budget<0)return false
   const r=order[t],row=rows[r],optional=[],before=streak.slice()
   row.length=0
   let mustPlay=0
   for(const [width,spare] of spans[t]){
    let remaining=spare
    for(let i=0;i<N;i++)if(streak[i]<width)remaining++
    if(remaining<0)return false
    if(!remaining)mustPlay=Math.max(mustPlay,width)
   }
   if(reset[t])streak.fill(0)
   for(let i=0;i<N;i++){
    const pos=i*(L+1),mark=marks[r][i]
    const skip=streak[i]>=mustPlay&&mark<=0&&left[i]<=high[t+1][pos]&&left[i]>=need[t+1][i]
    const play=mark>=0&&streak[i]<L&&left[i]>need[t+1][i]&&left[i]-1<=high[t+1][pos+streak[i]+1]
    if(!skip){
     if(!play){streak.set(before);return false}
     row.push(i)
    }else if(play){
     const value=5*left[i]-1.5*streak[i]-2*need[t+1][i]+(attempt<2&&old[r].includes(i)?5:0)+rand()*(attempt<2?1:5)
     optional.push({i,value})
    }
   }
   const open=slots[t]-row.length
   if(open<0||open>optional.length){streak.set(before);return false}
   optional.sort((a,b)=>b.value-a.value)
   if(sameType&&open&&open<optional.length){
    const female=i=>players[i].gender==='F'
    const odd=(row.filter(female).length+optional.slice(0,open).filter(x=>female(x.i)).length-
     [...locked[t]].filter(female).length)%2
    if(odd){
     let a=-1,b=-1,loss=Infinity
     for(let j=open-1;j>=0;j--)for(let k=open;k<optional.length;k++){
      if(female(optional[j].i)===female(optional[k].i))continue
      const cost=optional[j].value-optional[k].value
      if(cost<loss){a=j;b=k;loss=cost}
      break
     }
     if(a>=0)[optional[a],optional[b]]=[optional[b],optional[a]]
    }
   }
   // Players with equal future constraints, remaining count and streak are
   // interchangeable for feasibility. Explore just one ordering per group.
   const seen=new Map(),previous=optional.map(({i},k)=>{
    const key=left[i]+'/'+streak[i]+'/'+pattern[t+1][i]
    const last=seen.get(key)
    seen.set(key,k)
    return last
   })
   const selected=new Uint8Array(optional.length)
   function choose(start,count){
    if(!count){
     streak.fill(0)
     for(const i of row){left[i]--;streak[i]=reset[t]?1:before[i]+1}
     if(draw(t+1))return true
     for(const i of row)left[i]++
     return false
    }
    for(let j=start;j<=optional.length-count&&budget>0&&--branches>0;j++){
     if(previous[j]!==undefined&&!selected[previous[j]])continue
     row.push(optional[j].i);selected[j]=1
     if(choose(j+1,count-1))return true
     row.pop();selected[j]=0
    }
    return false
   }
   if(choose(0,open))return true
   streak.set(before)
   return false
  }
  return draw(0)&&legal(rows)?rows:null
 }
 const attempts=Math.max(profiles.length*4,12)
 for(let k=0;k<attempts;k++){
  const outcome=search(profiles[(k>>1)%profiles.length],!!(k%2),Math.max(R*4,Math.floor(40000/attempts)),k)
  if(outcome)return asIds(outcome)
 }
 return null
}
