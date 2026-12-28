const tripleModes={off:'仅双打',partial:'标准 3v3 · 余下球员补双打',rotate:'全员轮换 · 每队 4 人，3 上 1 换',all:'全员标准 3v3 · 每人一次'}
function triplePlan(n,s,slots){
 const teamSize=s.trio==='rotate'?4:3,width=teamSize*2
 if(s.trio==='rotate'&&n%8)return {error:'全员轮换需要每 8 人一场。请将人数调整为 8 的倍数，或选标准 3v3 补双打。'}
 if(s.trio==='all'&&n%6)return {error:'全员标准 3v3 需要 6 的倍数。当前 '+n+' 人，可改用补双打或全员轮换。'}
 if(n<width)return {error:'每场至少需要 '+width+' 位球员，请添加球员或改为仅双打。'}
 const target=Math.floor(n/width),limit=slots.length,cap=Math.min(s.courts,Math.floor(n/4))
 const breaks=slots.map(x=>x.reset),maxRun=s.maxRun||0
 const avail=slots.map(x=>Math.min(cap,x.courts))
 const variants=[]
 for(let t=target;t>=1;t--){
  if(t!==target&&s.trio!=='partial')break
  const values=range(limit).map(x=>x+1).filter(g=>(n*g-width*t)%4===0&&n*g>=width*t)
  if(!values.length)continue
  variants.push({t,values})
 }
 if(!variants.length)return {error:'当前人数无法兼顾 3v3 每人至多一次和全员等场。请调整人数、延长活动或改用其他模式。'}
 const L=maxRun||limit+1,span=range(limit).map(()=>[]),bound=Math.floor(n*L)
 for(let r=0,start=0;r<limit;r++){
  if(breaks[r])start=r
  if(r-start<L)continue
  const w=range(L+1).map(i=>r-L+i)
  for(const i of w)span[i].push(w)
 }
 let best=null,upper=0
 for(const {t,values} of variants){
  // Reserve the fewest whole rounds for the 3v3 block. Leave the rest for
  // doubles. Each full L+1-round window may use at most n*L player places.
  for(let first=0;first<limit;first++){
   let left=t
   const counts=range(limit).map(()=>0),triples=counts.map(()=>false)
   for(let r=first;r<limit&&left;r++){
    counts[r]=Math.min(left,slots[r].courts)
    triples[r]=true
    left-=counts[r]
   }
   if(left)continue
   const seats=counts.map(c=>width*c)
   const room=r=>{
    let free=avail[r]*4-seats[r]
    for(const w of span[r])free=Math.min(free,bound-w.reduce((v,j)=>v+seats[j],0))
    return Math.max(0,Math.floor(free/4))
   }
   for(let r=0;r<limit;r++)if(!triples[r])seats[r]=4*room(r)
   const available=seats.reduce((v,x)=>v+x,0)
   const feasible=values.filter(g=>g*n<=available&&(!s.oneWomen||g*n>width*t))
   if(!feasible.length)continue
   const max=feasible.at(-1)
   upper=Math.max(upper,max)
   const games=s.target||max
   if(!feasible.includes(games))continue
   let doubles=(games*n-width*t)/4
   for(let r=0;r<limit;r++)if(!triples[r]){
    counts[r]=Math.min(doubles,seats[r]/4)
    seats[r]=4*counts[r]
    doubles-=counts[r]
   }
   const rounds=counts.findLastIndex(x=>x>0)+1
   // Spread free courts where this improves the rest pattern.
   for(let j=rounds-1;j>=0;j--)if(!triples[j]){
    for(let i=0;i<rounds;i++)if(!triples[i]&&counts[i]>counts[j]+1){
     seats[i]-=4
     if(room(j)){counts[i]--;counts[j]++;seats[j]+=4}
     else seats[i]+=4
    }
   }
   const quality=games*1e5+t*1000-rounds*10-counts.slice(0,rounds).filter(c=>!c).length*5-Math.abs(first-(rounds-1)/2)/limit
   if(best&&quality<=best.quality)continue
   const missing=n-width*t
   const note=teamSize===4?`${t} 场 3v3 轮换，每人参与 1 场。每队 4 人，场上 3 人，轮换 1 人。`:
    `${t} 场标准 3v3，${t*6} 人各打 1 场。${missing?missing+' 人只打双打，个人总场数相同。':'全员各参加一次。'}`
   best={quality,rounds,games,total:(n*games-t*width)/4+t,courts:cap,minutes:slots[rounds-1].offset+s.play,
    max,limit,capacities:avail.slice(0,rounds),counts:counts.slice(0,rounds),breaks:breaks.slice(0,rounds),maxRun,
    sameType:wantsType(s),triples:triples.slice(0,rounds),tripleCount:t,teamSize,note}
  }
  if(best)break
 }
 if(!best)return {error:upper?`当前模式无法安排每人 ${s.target} 场。可以改为每人 ${upper} 场，或填 0 自动计算。`:'场地、休息与人数限制下没有足够的轮次。请延长时间、调整连打上限或减少赛制要求。'}
 return best
}
// Search all team splits of each group, then improve swaps across courts.
function tripleTeams(people,size,ratings,mode,sameType,gender,seed){
 let z=seed>>>0
 const random=()=>((z=(Math.imul(1664525,z)+1013904223)>>>0)/4294967296)
 const width=size*2,groups=[],order=people.slice()
 for(let i=order.length-1;i>0;i--){
  const j=Math.floor(random()*(i+1))
  ;[order[i],order[j]]=[order[j],order[i]]
 }
 if(mode==='similar')order.sort((a,b)=>ratings.get(a)-ratings.get(b))
 const masks=range(1<<width).filter(i=>(i&1)&&i.toString(2).split('1').length===size+1)
 function split(list){
  const values=list.map(id=>ratings.get(id)),total=values.reduce((s,v)=>s+v,0)
  const women=list.map(id=>Number(gender.get(id)==='F')),numWomen=women.reduce((a,b)=>a+b,0)
  const span=Math.max(...values)-Math.min(...values)
  let best=Infinity,choice=0
  for(const mask of masks){
   let sum=0,w=0
   for(let j=0;j<width;j++)if(mask&(1<<j)){sum+=values[j];w+=women[j]}
   const cost=Math.abs(2*sum-total)/size+(sameType?90:0)*Math.abs(2*w-numWomen)
   if(cost<best){best=cost;choice=mask}
  }
  return {list,cost:best+(mode==='similar'?.25:.01)*span,a:list.filter((_,i)=>choice&(1<<i)),b:list.filter((_,i)=>!(choice&(1<<i)))}
 }
 while(order.length)groups.push(split(order.splice(0,width)))
 for(let turn=0;turn<3&&groups.length>1;turn++){
  let better=false
  for(let i=0;i<groups.length;i++)for(let j=i+1;j<groups.length;j++){
   for(let a=0;a<width;a++)for(let b=0;b<width;b++){
    const x=groups[i].list.slice(),y=groups[j].list.slice()
    ;[x[a],y[b]]=[y[b],x[a]]
    const X=split(x),Y=split(y)
    if(X.cost+Y.cost<groups[i].cost+groups[j].cost-.0001){groups[i]=X;groups[j]=Y;better=true}
   }
  }
  if(!better)break
 }
 return groups
}
function solveTriples(players,s,pl,fixed,seed,prior){
 const n=players.length
 for(const m of fixed)if(m.a.length!==(pl.triples[m.r]?pl.teamSize:2))throw Error('第 '+(m.r+1)+' 轮已锁定或记分，无法在此轮更换赛制。')
 const rows=solveTripleAttendance(players,pl,fixed,seed,prior)
 if(!rows)throw Error('未找到满足 3v3、等场、锁定与休息要求的排法。请调整每人场数、连打上限或锁定场次。')
 const ratings=openingRatings(players),gender=new Map(players.map(p=>[p.id,p.gender]))
 const matches=[],doubleRows=[],toLocal=new Map()
 for(let r=0;r<pl.rounds;r++){
  if(!pl.triples[r]){toLocal.set(r,doubleRows.length);doubleRows.push(r);continue}
  const locks=fixed.filter(m=>m.r===r),pinned=new Set(locks.flatMap(ids))
  const groups=tripleTeams(rows[r].filter(id=>!pinned.has(id)),pl.teamSize,ratings,s.mode,pl.sameType,gender,seed+r)
  matches.push(...locks)
  for(let c=0;groups.length&&c<pl.capacities[r];c++){
   if(locks.some(m=>m.c===c))continue
   const {a,b}=groups.shift()
   matches.push({r,c,a,b})
  }
 }
 if(pl.total>pl.tripleCount){
  const held=fixed.filter(m=>!pl.triples[m.r])
  const locks=held.map(m=>({...m,r:toLocal.get(m.r)})),attendance=doubleRows.map(r=>rows[r])
  const perPlayerGames=players.map(p=>attendance.filter(row=>row.includes(p.id)).length)
  const result=Rota.solve({players,rounds:doubleRows.length,courts:s.courts,games:pl.games,
    capacities:doubleRows.map(r=>pl.slots[r].courts),mode:s.mode,sameType:pl.sameType,
    fixed:locks,seed,attendance,perPlayerGames,noExtraWomen:!!s.oneWomen})
  if(result.error)throw Error(result.error)
  for(const m of result.matches){
   const r=doubleRows[m.r]
   matches.push(held.find(x=>x.r===r&&x.c===m.c)||{r,c:m.c,a:m.a,b:m.b})
  }
 }
 matches.sort((a,b)=>a.r-b.r||a.c-b.c)
 if(fixed.some(m=>!matches.some(k=>mid(k)===mid(m)&&checksum(k)===checksum(m))))throw Error('无法保留现有锁定对阵。')
 return validate({settings:s,players,matches})
}
