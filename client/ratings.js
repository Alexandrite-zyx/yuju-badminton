function defaultRoster(){
 return evidence.map(({id,name,gender,rating})=>({id,name,gender,rating})).sort((a,b)=>b.rating-a.rating)
}
const recordFor=p=>evidence.find(x=>x.name===p.name)
const signed=x=>x>0?'+'+x:String(x)
const teamMean=(team,values)=>team.reduce((total,id)=>total+values.get(id),0)/team.length
function odds(first,second){return 1/(1+10**((second-first)/400))}
// A missing mode identifies events saved before joint ratings were introduced.
const isJoint=s=>s?.ratingMode==='joint'
const ratingWeight=s=>Number.isInteger(s?.ratingWeight)&&s.ratingWeight>=0&&s.ratingWeight<=100?s.ratingWeight:50
const ratingLabel=s=>isJoint(s)?'双打联合评分 · '+ratingWeight(s)+'%':'经典 Elo'
const jointGain=m=>2*90**2*(Math.LN10/400)/m.a.length

// Bradley–Terry MAP with independent N(0, 90²) long-term and event offsets.
// Their sum has variance 2×90². Fit that sum once, then apply the chosen share.
function fitNight(opening,matches){
 const games=matches.filter(m=>m.score).map(m=>({
   a:m.a,b:m.b,won:Number(m.score[0]>m.score[1]),gain:jointGain(m)
 }))
 const night=new Map(opening),offset=new Map()
 if(!games.length)return night
 // For team means, a Hessian row contributes at most gain × ln(10)/800
 // per appearance (p(1-p) ≤ 1/4). Bound the step even for very long events.
 for(const g of games)for(const id of ids(g))offset.set(id,(offset.get(id)||0)+g.gain)
 const upper=1+Math.max(...offset.values())*Math.LN10/800
 const step=2/(1+upper)
 for(let iteration=0;iteration<50*upper;iteration++){
   for(const id of offset.keys())offset.set(id,0)
   for(const g of games){
     const move=g.gain*(g.won-odds(teamMean(g.a,night),teamMean(g.b,night)))
     for(const id of g.a)offset.set(id,offset.get(id)+move)
     for(const id of g.b)offset.set(id,offset.get(id)-move)
   }
   let error=0
   for(const [id,change] of offset){
     const value=night.get(id),residual=opening.get(id)+change-value
     error=Math.max(error,Math.abs(residual))
     night.set(id,value+step*residual)
   }
   if(error<1e-9)return night
 }
 throw Error('联合评分未收敛，请检查参赛名单和比分。')
}
function elo(data){
 const pts=new Map(data.players.map(p=>[p.id,p.rating]))
 const byId=new Map(data.players.map(p=>[p.id,{...p,live:p.rating,delta:0,played:0,win:0,loss:0}]))
 const log=new Map()
 const matches=data.matches.slice().sort((a,b)=>a.r-b.r||a.c-b.c)
 const joint=isJoint(data.settings),share=ratingWeight(data.settings)/100
 // Classic Elo replays integer transfers in schedule order. Joint estimates
 // use the same fitted ratings for every game and leave pts frozen until done.
 const values=joint?fitNight(pts,matches):pts
 for(const m of matches){
   const before=ids(m).map(id=>pts.get(id))
   const left=teamMean(m.a,values),right=teamMean(m.b,values)
   const expected=odds(left,right)
   const residual=m.score?Number(m.score[0]>m.score[1])-expected:0
   const move=joint?(share&&jointGain(m)*residual*share):Math.round(24*residual)
   if(m.score){
     for(const [side,team] of [m.a,m.b].entries())for(const id of team){
       const p=byId.get(id),delta=side?-move:move
       p.played++;p[m.score[side]>m.score[1-side]?'win':'loss']++
       if(!joint){p.delta+=delta;p.live+=delta;pts.set(id,p.live)}
     }
   }
   log.set(mid(m),{left,right,expected,move,before})
 }
 if(joint)for(const p of byId.values()){
   p.night=values.get(p.id)
   p.live=Math.round(p.rating+share*(p.night-p.rating))
   p.delta=p.live-p.rating
   pts.set(p.id,p.live)
 }
 const rows=[...byId.values()].sort((a,b)=>b.live-a.live)
 rows.forEach((p,i)=>p.place=i&&rows[i-1].live===p.live?rows[i-1].place:i+1)
 return {byId,rows,log,pts}
}
function nextRating(data,p,current){
 return Object.hasOwn(data.overrides||{},p.id)?data.overrides[p.id]:current.pts.get(p.id)
}
function tally(data,current=elo(data)){
 const people=data.players.map(p=>({id:p.id,name:p.name,gender:p.gender,rating:nextRating(data,p,current)}))
 return new Map([...(data.book||[]),...people].map(p=>[p.name,p]))
}
function carry(ps,data){
 const current=elo(data),book=tally(data,current)
 const latest=current.byId
 const next=ps.map(p=>{
   const old=latest.get(p.id)
   if(old)return {...p,rating:p.rating===old.rating?book.get(old.name).rating:p.rating}
   return {...p}
 })
 for(const p of next){
   const old=latest.get(p.id)
   if(old&&old.name!==p.name)book.delete(old.name)
   book.delete(p.name)
 }
 return {players:next,book:[...book.values()]}
}
