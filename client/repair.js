// Keep the edited fixture and solve only for the players it displaced.
// A null result leaves indirect exchanges to the full rotation engine.
function repair(data,change){
 try{
  const next=copy(data),{matches,players,settings}=next
  const target=matches.findIndex(m=>mid(m)===mid(change))
  if(target<0||matches[target].score||change.score)return null
  const prior=ids(matches[target]),after=ids(change)
  const roster=new Map(players.map(p=>[p.id,p]))
  if(after.length!==4||new Set(after).size!==4||after.some(id=>!roster.has(id)))return null
  const incoming=after.filter(id=>!prior.includes(id)),outgoing=prior.filter(id=>!after.includes(id))
  const n=incoming.length,round=change.r,mode=settings.mode
  matches[target]={...copy(change),lock:true}
  if(!n)return validate(next)

  const calendar=new Map(players.map(p=>[p.id,new Set()]))
  const partners=new Map(),opponents=new Map(),groups=new Map()
  const groupKey=xs=>xs.slice().sort().join(',')
  const key=(a,b)=>a<b?a+','+b:b+','+a
  function count(m,d){
   const g=groupKey(ids(m))
   groups.set(g,(groups.get(g)||0)+d)
   function bump(map,a,b){
    const k=key(a,b)
    map.set(k,(map.get(k)||0)+d)
   }
   for(const [a,b] of [m.a,m.b])bump(partners,a,b)
   for(const a of m.a)for(const b of m.b)bump(opponents,a,b)
  }
  matches.forEach((m,i)=>{
   count(m,1)
   if(i!==target)for(const id of ids(m))calendar.get(id).add(m.r)
  })
  const {rounds}=plan(players.length,settings)
  const rest=new Map()
  function spacing(id,r){
   if(r===round)return 0
   const k=id+'/'+r
   if(rest.has(k))return rest.get(k)
   const schedule=calendar.get(id),arriving=incoming.includes(id)
   let before=0,after=0,delta=0
   for(let t=0;t<rounds;t++){
    const original=t===round?!arriving:schedule.has(t)
    const edited=t===round?arriving:t===r?!arriving:original
    before=original?Math.max(0,before)+1:Math.min(0,before)-1
    after=edited?Math.max(0,after)+1:Math.min(0,after)-1
    delta+=Math.abs(after)-Math.abs(before)
   }
   rest.set(k,delta*1.8)
   return delta*1.8
  }
  function cost([a,b,c,d]){
   const p=[a,b,c,d].map(id=>roster.get(id))
   const mate=(i,j)=>partners.get(key(i,j))||0,opp=(i,j)=>Rota.foe(opponents.get(key(i,j))||0)
   return Rota.quality(mode,...p.map(x=>x.rating),...p.map(x=>Number(x.gender==='F')),
    mate(a,b)+mate(c,d),opp(a,c)+opp(a,d)+opp(b,c)+opp(b,d),groups.get(groupKey([a,b,c,d]))||0,!!settings.sameType)
  }

  // Up to four incoming and four outgoing players fit in two bit masks.
  // One court can resolve several exchanges, so choose the fewest courts
  // before comparing lineup quality. Each court may be selected only once.
  const all=(1<<n)-1,goal=all|(all<<n),dp=new Map([[0,{edits:[],penalty:0}]])
  const subsets=(xs,test)=>range(all).map(i=>i+1).map(mask=>({
    mask,list:xs.filter((id,i)=>mask&(1<<i))
  })).filter(s=>s.list.every(test))
  for(const [idx,m] of matches.entries()){
   if(idx===target||required(m))continue
   const group=ids(m)
   const ins=subsets(incoming,id=>group.includes(id)&&
     (m.r===round||!calendar.get(id).has(round)))
   if(!ins.length)continue
   const outs=subsets(outgoing,id=>!calendar.get(id).has(m.r))
   if(!outs.length)continue
   const previous=[...dp]
   count(m,-1)
   const old=cost(group)
   for(const a of ins)for(const b of outs){
    if(a.list.length!==b.list.length)continue
    const mask=a.mask|(b.mask<<n)
    let j=0
    const [w,x,y,z]=group.map(id=>a.list.includes(id)?b.list[j++]:id)
    const choices=[[w,x,y,z],[w,y,x,z],[w,z,y,x]]
    let best=Infinity,pair
    for(const team of choices){
     const value=cost(team)
     if(value<best){best=value;pair=team}
    }
    // Retain the original A/B sides where either orientation is equivalent.
    const kept=team=>Number(m.a.includes(team[0]))+Number(m.a.includes(team[1]))+
     Number(m.b.includes(team[2]))+Number(m.b.includes(team[3]))
    const flipped=pair.slice(2).concat(pair.slice(0,2))
    if(kept(flipped)>kept(pair))pair=flipped
    const penalty=best-old+[...a.list,...b.list].reduce((s,id)=>s+spacing(id,m.r),0)
    for(const [used,prev] of previous){
     if(used&mask)continue
     const id=used|mask,known=dp.get(id),length=prev.edits.length+1
     const score=prev.penalty+penalty
     if(known&&(known.edits.length<length||known.edits.length===length&&known.penalty<=score))continue
     dp.set(id,{edits:prev.edits.concat({idx,pair}),penalty:score})
    }
   }
   count(m,1)
  }
  const answer=dp.get(goal)
  if(!answer)return null
  for(const {idx,pair} of answer.edits){
   matches[idx].a=pair.slice(0,2)
   matches[idx].b=pair.slice(2)
  }
  return validate(next)
 }catch{return null}
}
