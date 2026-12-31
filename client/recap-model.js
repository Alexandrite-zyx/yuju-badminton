// Difficulty and predictions always use opening ratings, even in a live recap.
function eventRecap(data){
 const {players,matches,settings}=data
 const ratings=openingRatings(players),ledger=elo(data),joint=isJoint(settings)
 const baseline=players.reduce((s,p)=>s+p.rating,0)/players.length
 const schedule=settings.flex>0||settings.fill==='play'||settings.fill==='rest'?plan(players.length,settings):undefined
 const slots=schedule?schedule.slots:timeline(settings)
 const rows=ranking(data,'win').map(p=>{
  const {live,night}=ledger.byId.get(p.id)
  return {...p,live,delta:live-p.rating,...(joint?{night}:{}),games:[]}
 })
 const byId=new Map(rows.map(p=>[p.id,p]))
 const report={baseline,done:0,total:matches.length,close:0,upsets:0,margin:0,rows,byId,schedule,
  joint,rule:ratingLabel(settings),weight:joint?ratingWeight(settings):null}
 const fixtures=matches.slice().sort((a,b)=>a.r-b.r||a.c-b.c)
 for(const m of fixtures){
  const teams=[m.a,m.b],means=teams.map(t=>teamMean(t,ratings)),type=gameType(m,players)
  const chances=[odds(means[0],means[1]),odds(means[1],means[0])]
  const scored=!!m.score,margin=scored?Math.abs(m.score[0]-m.score[1]):null
  const close=scored&&margin<=2
  if(scored){
   report.done++
   report.margin+=margin
   if(close)report.close++
   if(chances[m.score[0]>m.score[1]?0:1]<=.45)report.upsets++
  }
  for(const [side,team] of teams.entries()){
   const chance=chances[side],other=1-side,oppMean=means[other]
   const won=scored?m.score[side]>m.score[other]:null
   const log=ledger.log.get(mid(m)),move=scored?log.move*(side?-1:1):null
   for(const [index,id] of team.entries()){
    const partners=team.filter(x=>x!==id),partner=partners[0],mate=teamMean(partners,ratings)
    const burden=100*odds(oppMean,(baseline+mate*partners.length)/team.length)
    byId.get(id).games.push({
     id:mid(m),r:m.r,c:m.c,type,offset:slots[m.r].offset,partner,partners,mate,others:teams[other].slice(),
     oppMean,ownMean:means[side],chance,burden,scored,won,close,underdog:chance<=.45,
     points:scored?m.score[side]:null,against:scored?m.score[other]:null,
     move,after:scored&&!joint?log.before[side*team.length+index]+move:null
    })
   }
  }
 }
 report.avgMargin=report.done?report.margin/report.done:null
 report.complete=report.done===report.total
 // Keep scheduled projections, including byes, separate from played results.
 function summarize(games){
  const n=games.length,sum=k=>games.reduce((a,x)=>a+x[k],0)
  const mean=k=>n?sum(k)/n:null
  let last=null,run=0,maxRun=0,minRest=null
  for(const g of games){
   const rest=last?g.offset-last.offset-(slots[last.r].play??settings.play):null
   if(last)minRest=minRest===null?rest:Math.min(minRest,rest)
   run=last&&g.r===last.r+1&&slots[g.r].reset!==true?run+1:1
   maxRun=Math.max(maxRun,run)
   last=g
  }
  return {count:n,expected:n?sum('chance'):null,expectedRate:mean('chance'),difficulty:mean('burden'),
   mateAvg:mean('mate'),oppAvg:mean('oppMean'),maxRun,minRest,
   mates:new Set(games.flatMap(g=>g.partners)).size,opponents:new Set(games.flatMap(g=>g.others)).size,
   underdogs:games.filter(g=>g.underdog).length}
 }
 for(const p of rows){
  const played=p.games.filter(g=>g.scored)
  // A joint fit has one settlement, with no intermediate rating trajectory.
  if(joint&&played.length)played.at(-1).after=p.live
  Object.assign(p,summarize(played))
  p.plan=summarize(p.games)
  p.surplus=p.played?p.win-p.expected:null
  p.avgDiff=p.played?p.diff/p.played:null
  p.pointRate=p.played?p.points/(p.points+p.against):null
  p.closeGames=played.filter(g=>g.close).length
  p.closeWins=played.filter(g=>g.close&&g.won).length
  p.upsets=played.filter(g=>g.underdog&&g.won).length
  p.streak=0
  let run=0
  for(const g of p.games){
   run=g.won?run+1:0
   p.streak=Math.max(p.streak,run)
  }
  p.splits=[]
  for(const label of ['男双','女双','混双','自由双打','3v3','3v3 轮换']){
   const group=played.filter(g=>g.type===label)
   if(group.length)p.splits.push({label,played:group.length,win:group.filter(g=>g.won).length,
    diff:group.reduce((n,g)=>n+g.points-g.against,0)})
  }
 }
 return report
}
