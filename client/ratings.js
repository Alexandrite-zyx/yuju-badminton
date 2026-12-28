function defaultRoster(){
 return evidence.map(({id,name,gender,rating})=>({id,name,gender,rating})).sort((a,b)=>b.rating-a.rating)
}
const recordFor=p=>evidence.find(x=>x.name===p.name)
const signed=x=>x>0?'+'+x:String(x)
const teamMean=(team,values)=>team.reduce((total,id)=>total+values.get(id),0)/team.length
function odds(first,second){return 1/(1+10**((second-first)/400))}
// Replay in fixed match order. Integer transfers keep the combined rating constant.
function elo(data){
 const pts=new Map(data.players.map(p=>[p.id,p.rating]))
 const byId=new Map(data.players.map(p=>[p.id,{...p,live:p.rating,delta:0,played:0,win:0,loss:0}]))
 const log=new Map()
 for(const m of data.matches.slice().sort((a,b)=>a.r-b.r||a.c-b.c)){
   const before=ids(m).map(id=>pts.get(id))
   const left=teamMean(m.a,pts),right=teamMean(m.b,pts)
   const expected=odds(left,right)
   const move=m.score?Math.round(24*((m.score[0]>m.score[1]?1:0)-expected)):0
   if(m.score){
     for(const [side,team] of [m.a,m.b].entries())for(const id of team){
       const p=byId.get(id),delta=side?-move:move
       p.played++;p[m.score[side]>m.score[1-side]?'win':'loss']++
       p.delta+=delta;p.live+=delta;pts.set(id,p.live)
     }
   }
   log.set(mid(m),{left,right,expected,move,before})
 }
 const rows=[...byId.values()].sort((a,b)=>b.live-a.live)
 rows.forEach((p,i)=>p.place=i&&rows[i-1].live===p.live?rows[i-1].place:i+1)
 return {byId,rows,log,pts}
}
function nextRating(data,p,current){
 return Object.hasOwn(data.overrides||{},p.id)?data.overrides[p.id]:current.pts.get(p.id)
}
function tally(data){
 const current=elo(data)
 const people=data.players.map(p=>({id:p.id,name:p.name,gender:p.gender,rating:nextRating(data,p,current)}))
 return new Map([...(data.book||[]),...people].map(p=>[p.name,p]))
}
function carry(ps,data){
 const book=tally(data)
 const latest=elo(data).byId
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
