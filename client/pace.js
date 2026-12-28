// The compact timetable stays available as a comparison. Each choice is
// re-evaluated against the actual roster, court windows, formats and rest rule.
let paceContext='new',paceDraft=null,paceUndo=null
function paceMode(value){return ['play','rest'].includes(value)?value:'compact'}
function heldPrefix(){
 if(paceContext!=='edit')return []
 const last=state.matches.reduce((v,m)=>required(m)?Math.max(v,m.r):v,-1)
 if(last<0)return []
 const pl=plan(state.players.length,state.settings)
 return pl.slots.slice(0,last+1).map(({offset,play})=>({offset,play}))
}
function pacedSettings(source,fill,hold=[]){
 const s={...source,fill:paceMode(fill)}
 delete s.hold
 if(hasPace(s)&&s.flex)s.flex=0
 if(hasPace(s)&&hold.length)s.hold=hold
 return s
}
function formPacing(s,fill){
 let hold=heldPrefix()
 if(paceContext==='edit'&&hasPace({fill})){
  // Reopening settings after scoring should not shift the unplayed rounds
  // by a minute when a remainder had previously been shared across rounds.
  const old=state.settings
  const same=['start','duration','play','gap','courts','target'].every(k=>old[k]===s[k])&&
   (old.trio||'off')===s.trio&&(old.maxRun||0)===s.maxRun&&old.fill===fill&&
   JSON.stringify(old.periods)===JSON.stringify(s.periods)
  if(same)hold=old.hold||[]
 }
 return pacedSettings(s,fill,hold)
}
function remainingMinutes(s,pl){
 return segments(s).reduce((total,p)=>total+Math.max(0,p.to-Math.max(p.from,pl.minutes)),0)
}
function minMaxMinutes(list){
 if(!list.length)return '—'
 const low=Math.min(...list),high=Math.max(...list)
 return (low===high?low:low+'–'+high)+' 分钟'
}
function minutesLabel(s,pl,from=0){
 return minMaxMinutes(pl.slots.filter((x,i)=>i>=from&&pl.counts[i]).map(x=>x.play))
}
function gapLabel(s,pl,from=0){
 const gaps=[]
 for(let i=Math.max(1,from);i<pl.rounds;i++){
  const last=pl.slots[i-1],now=pl.slots[i]
  gaps.push(now.offset-last.offset-last.play)
 }
 return minMaxMinutes(gaps)
}
function paceSummary(s,pl){
 if(!hasPace(s))return '单场 '+s.play+' 分钟 · 轮间 '+s.gap+' 分钟'
 return '单场 '+minutesLabel(s,pl)+(pl.rounds>1?' · 轮间 '+gapLabel(s,pl):'')
}
function slotLabel(r,s,pl){
 const start=roundTime(r,s,pl),end=roundEnd(r,s,pl)
 return start+'–'+(start.startsWith('次日')?end.slice(-5):end)
}
function timetablePreview(s,pl){
 const rows=pl.slots.map((slot,i)=>{
  const end=slot.offset+slot.play,next=pl.slots[i+1]
  const label=!pl.counts[i]?'全员休息':pl.triples?.[i]?'3v3':'双打'
  return `<div class="paceLine"><span>第 ${i+1} 轮${pl.triples?.[i]?' · 3v3':''}</span><b>${slotLabel(i,s,pl)}</b><span>${pl.counts[i]?pl.counts[i]+'/'+slot.courts+' 片 · '+slot.play+' 分':label}</span><span>${next?'休 '+(next.offset-end)+' 分':'结束'}</span></div>`
 }).join('')
 return `<details class="paceTimes"><summary>查看每轮起止时间</summary>${rows}</details>`
}
function overrunNotice(s,pl){
 if(!pl.overrun)return ''
 return `<span class="lateNotice">预约至 ${time(s,s.duration)}，预计晚 ${pl.overrun} 分钟。请确认最后一段场地可用至 ${time(s,pl.minutes)}。</span>`
}
function compatibleTimes(p,hold,locked){
 if(p.error||hold.length>p.rounds)return false
 if(!hold.every((slot,i)=>p.slots[i].offset===slot.offset&&p.slots[i].play===slot.play))return false
 return locked.every(m=>m.r<p.rounds&&m.c<p.slots[m.r].courts&&m.a.length===(p.triples?.[m.r]?p.teamSize:2))
}
// Always try more complete, equal appearances at the entered pace first.
// A later finish or a shorter game is a separately labelled, opt-in choice.
function paceVariants(n,s,hold=[],locked=[]){
 const choices={}
 const candidate=(settings)=>{
  const pl=plan(n,settings)
  if(compatibleTimes(pl,hold,locked))return {settings,pl}
 }
 for(const kind of ['compact','play','rest']){
  if(s.flex&&kind!=='compact')continue
  const item=candidate(pacedSettings(s,kind,hold))
  if(item)choices[kind]=item
 }
 const active=choices[paceMode(s.fill)]?.pl||choices.compact?.pl
 if(!active)return choices
 const auto=patch=>candidate(pacedSettings({...s,target:0,...patch},'compact'))
 const better=(x,games)=>x&&x.pl.games>games&&(x.pl.tripleCount||0)>=(active.tripleCount||0)
 const normal=s.target?auto({}):choices.compact
 if(better(normal,active.games))choices.more=normal
 const best=choices.more?.pl.games||active.games
 if(!s.flex){
  // Show a modest extension first. Only suggest a larger one if a long
  // unused tail cannot otherwise fit another full set of appearances.
  const spare=remainingMinutes(s,{minutes:active.baseMinutes})
  for(const flex of spare>=15?[10,30]:[10]){
   const trial=auto({flex})
   if(!better(trial,best)||!trial.pl.overrun)continue
   const exact=auto({flex:trial.pl.overrun})
   if(better(exact,best))choices.later=exact
   break
  }
  if(!hold.length&&s.play>=8&&(spare>=5||choices.later)){
   const short=auto({play:s.play-1})
   if(better(short,best))choices.shorter=short
  }
 }
 return choices
}
function gameOffers(choices,s,pl){
 const rows=[]
 let lateChoice=false
 for(const id of ['more','later','shorter']){
  const item=choices[id]
  if(!item)continue
  const {settings:t,pl:p}=item
  const late=p.overrun>0
  if(late)lateChoice=true
  const badge=late?'晚 '+p.overrun+' 分钟':id==='shorter'?'单场减 1 分钟':'预约内'
  const timeText=`${time(s,p.minutes)} 结束`
  const gain=pl?p.games-pl.games:0
  const title=`每人 ${p.games} 场`
  const action=late?'允许晚 '+p.overrun+' 分钟':id==='shorter'?'改为每场 '+t.play+' 分钟':'按原时长排'
  rows.push(`<button class="gameChoice ${late?'lateChoice':''}" type="button" data-action="applyPace" data-id="${id}">
  <span class="gameTag">${badge}</span><strong>${title}${gain>0?'<em>多打 '+gain+' 场</em>':''}</strong>
  <span>${p.rounds} 轮 · 共 ${p.total} 场</span><span>${timeText}</span>
  <b>${action} <span aria-hidden="true">→</span></b></button>`)
 }
 if(!rows.length)return ''
 const cap=pl?'尽量多排，保证每人场数相同':'可用的排法'
 return `<section class="gameOffer"><strong>${cap}</strong><div class="gameOptions">${rows.join('')}</div>
 <small>选择方案后，场数改为自动计算，轮间休息仍为 ${s.gap} 分钟。${lateChoice?'晚结束需确认场地可用。':''}</small></section>`
}
function fitOptions(n,s,where){
 if(timingError(s)||!num(n,4,64))return ''
 const hold=where==='edit'?heldPrefix():[],locked=where==='edit'?state.matches.filter(required):[]
 const choices={}
 const check=(target,flex)=>{
  const settings=pacedSettings({...s,target,flex},'compact')
  const pl=plan(n,settings)
  if(compatibleTimes(pl,hold,locked))return {settings,pl}
 }
 const normal=check(0,s.flex||0)
 if(normal)choices.more=normal
 const later=check(s.target,30)
 if(later&&later.pl.overrun>(s.flex||0)){
  const alternate=check(0,later.pl.overrun)
  if(alternate&&alternate.pl.games>(normal?.pl.games||0))choices.later=alternate
 }
 paceDraft={choices,where,n,s}
 return gameOffers(choices,s,null)
}
function paceOptions(n,s,pl,where){
 const hold=where==='edit'?heldPrefix():[]
 const choices=paceVariants(n,s,hold,where==='edit'?state.matches.filter(required):[])
 const selected=paceMode(s.fill)
 paceDraft={choices,where,n,s}
 if(pl.error)return ''
 if(choices[selected])choices[selected].pl=pl
 const rows=[]
 if(!s.flex&&hold.length<pl.rounds)for(const mode of ['compact','play','rest']){
  const choice=choices[mode]
  if(!choice)continue
  const p=choice.pl
  if(mode!=='compact'&&mode!==selected&&p.minutes<=p.baseMinutes)continue
  const name={compact:'保持原时长',play:'延长单场',rest:'增加休息'}[mode]
  const metric=mode==='rest'?'轮间 '+gapLabel(s,p,hold.length):'单场 '+minutesLabel(s,p,mode==='compact'?0:hold.length)
  rows.push(`<button type="button" data-action="applyPace" data-id="${mode}" aria-pressed="${mode===selected}"><span class="paceDot"></span><strong>${name}</strong><span>${metric}</span><b>${time(s,p.minutes)} 结束</b></button>`)
 }
 const offers=paceUndo?'':gameOffers(choices,s,pl)
 const undo=paceUndo?`<div class="gameUndo"><b>已改为每人 ${pl.games} 场</b>${btn('undoPace','撤回调整','undo','plain')}</div>`:''
 const status=hasPace(s)?'已选 · '+(s.fill==='play'?'延长单场':'增加休息'):'保留每人 '+pl.games+' 场'
 const caption=hold.length?'前 '+hold.length+' 轮保留原时间。':'仅调整每轮时间，场数不变。'
 const other=!paceUndo&&rows.length>1?`<details class="paceChoices" ${hasPace(s)?'open':''}><summary>${icon('clock',16)}其他时间安排 <span>${status}</span></summary><p>${caption}</p><div class="paceRows">${rows.join('')}</div></details>`:''
 const note=!s.target&&!hasPace(s)&&!paceUndo&&remainingMinutes(s,pl)>0?`<div class="paceNote">在当前时长和连打上限内，已尽量多排比赛。</div>`:''
 return note+offers+undo+other+timetablePreview(s,pl)
}
function setPaceFields(patch){
 const {where}=paceDraft
 if(where==='list'){
  proposal.settings=pacedSettings({...proposal.settings,...patch},patch.fill)
  listSummary()
 }else{
  for(const k of ['target','play','fill','flex'])$('f-'+k).value=patch[k]??(k==='fill'?'compact':0)
  $('fields').oninput()
 }
}
Object.assign(handlers,{
 applyPace:mode=>{
  const choice=paceDraft?.choices?.[mode]
  if(!choice)return
  const {s}=paceDraft
  if(['more','later','shorter'].includes(mode))paceUndo={play:s.play,target:s.target,fill:paceMode(s.fill),flex:s.flex||0}
  const {play,target,fill,flex=0}=choice.settings
  setPaceFields({play,target,fill,flex})
 },
 undoPace:()=>{
  if(!paceUndo)return
  const prev=paceUndo
  paceUndo=null
  setPaceFields(prev)
 },
 planTime:()=>{
  settingsForm()
  $('estimate').scrollIntoView({block:'center'})
 }
})
