// Reserve one court for an all-women match for this draw only. A generated
// reservation is not a manual lock. A locked or scored match consumes it.
function reserveWomen(players,s,pl,fixed,seed,prior,solve){
 const female=players.filter(p=>p.gender==='F').sort((a,b)=>b.rating-a.rating)
 if(female.length<4)throw Error('安排女双至少需要 4 位女生。请调整参赛名单或取消勾选。')
 const held=fixed.filter(m=>gameType(m,players)==='女双')
 if(held.length>1)throw Error('已有多场女双记分或锁定，超出「安排女双」的场次上限。请调整锁定或取消勾选。')
 const men=players.length-female.length
 if(men*pl.games<pl.total-(pl.tripleCount||0)-1)throw Error('男生出场人次不足，女双场次会超出上限。请调整名单或场次，或取消勾选「安排女双」。')
 if(held.length)return solve(fixed,seed)
 const mids=new Set(fixed.map(mid)),byRound=range(pl.rounds).map(()=>new Set())
 for(const m of fixed)for(const id of ids(m))byRound[m.r].add(id)
 const rounds=range(pl.rounds).filter(r=>!pl.triples?.[r]&&pl.counts[r])
 const middle=(pl.rounds-1)/2
 rounds.sort((a,b)=>Math.abs(a-middle)-Math.abs(b-middle))
 const known=prior.find(m=>m.a.length===2&&ids(m).every(id=>female.some(p=>p.id===id)))
 if(known&&rounds.includes(known.r))rounds.unshift(...rounds.splice(rounds.indexOf(known.r),1))
 let attempts=0
 for(const r of rounds){
  const c=range(pl.capacities[r]).find(i=>!mids.has(r+'-'+i))
  if(c===undefined)continue
  const available=female.filter(p=>!byRound[r].has(p.id)&&fixed.filter(m=>ids(m).includes(p.id)).length<pl.games)
  if(available.length<4)continue
  const groups=range(available.length-3).map(i=>available.slice(i,i+4))
  const cost=g=>Math.abs(g[0].rating+g[3].rating-g[1].rating-g[2].rating)+
   (s.mode==='similar'?(g[0].rating-g[3].rating)*.45:0)
  groups.sort((a,b)=>cost(a)-cost(b))
  for(const group of groups.slice(0,4)){
   const [a,b,d,e]=group.map(p=>p.id)
   const match={r,c,a:[a,e],b:[b,d]}
   try{return solve(fixed.concat(match),seed+attempts)}
   catch(ex){
    if(!(ex instanceof Error)||ex instanceof TypeError||ex instanceof ReferenceError)throw ex
    if(++attempts>=24)break
   }
  }
  if(attempts>=24)break
 }
 throw Error('没有找到符合女双、等场和休息要求的空位。请检查已记分或锁定的比赛，或调整场次和时间。')
}
