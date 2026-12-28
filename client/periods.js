function periodInputs(rows){
 return rows.map((p,i)=>`<div class="slotRow">
 <input aria-label="第 ${i+1} 段开始时间" type="time" value="${esc(p.start)}">
 <input aria-label="第 ${i+1} 段结束时间" type="time" value="${esc(p.end)}">
 <input aria-label="第 ${i+1} 段场地数" type="number" inputmode="numeric" min="1" max="12" value="${Number.isFinite(p.courts)?p.courts:''}">
 ${rows.length>1?ib('removePeriod','bin',i,'删除第 '+(i+1)+' 段'):'<span></span>'}</div>`).join('')
}
function periodRows(){
 return [...$('slotRows').children].map(row=>{
  const [a,b,c]=row.querySelectorAll('input')
  return {start:a.value,end:b.value,courts:c.valueAsNumber}
 })
}
function timedCourts(s){
 const timed=!!s.periods
 return `<div class="booking">
 <div class="bookingHead"><h3>场地安排</h3><div class="bookingTabs">
 <button type="button" data-action="timeMode" data-id="fixed" id="fixedTab" aria-pressed="${!timed}">全程固定</button>
 <button type="button" data-action="timeMode" data-id="timed" id="timedTab" aria-pressed="${timed}">分时段场地</button></div></div>
 <div id="fixedFields" class="grid3" ${timed?'hidden':''}>
 ${field('start','开始时间','time',s.start)}
 ${field('duration','活动时长（分钟）','number',s.duration,'min="5" max="720"')}
 ${field('courts','场地数（片）','number',s.courts,'min="1" max="12"')}</div>
 <div id="timedFields" ${timed?'':'hidden'}>
 <div class="slotRow slotHead"><span>开始时间</span><span>结束时间</span><span>场地数</span><span></span></div>
 <div id="slotRows">${periodInputs(s.periods||[])}</div>
 <div class="slotActions">${btn('addPeriod','添加时段','plus','plain')}${btn('presetPeriods','套用 1 小时 3 片 + 2 小时 2 片','','plain')}</div>
 <p class="timeTip">按时间顺序填写各时段可用的总场地数。时段可间隔，不能重叠。前后时段不能跨段排赛，只有最后一段可放宽结束时间。</p>
 </div></div>`
}
function refreshEstimate(){
 $('error').textContent=''
 $('fields').oninput()
}
function writePeriods(rows){
 $('slotRows').innerHTML=periodInputs(rows)
 refreshEstimate()
}
function bookingShift(start,minutes){
 return asTime(clockMinutes(validClock(start)?start:'19:00')+minutes)
}
Object.assign(handlers,{
 timeMode:id=>{
  const timed=id==='timed'
  if(timed===$('fixedFields').hidden)return
  $('fixedFields').hidden=timed
  $('timedFields').hidden=!timed
  $('fixedTab').setAttribute('aria-pressed',String(!timed))
  $('timedTab').setAttribute('aria-pressed',String(timed))
  if(timed&&!$('slotRows').children.length){
   const start=$('f-start').value||'19:00',minutes=$('f-duration').valueAsNumber||120,courts=$('f-courts').valueAsNumber||2
   return writePeriods([{start,end:bookingShift(start,minutes),courts}])
  }
  refreshEstimate()
 },
 presetPeriods:()=>{
  const start=periodRows()[0]?.start||$('f-start').value||'19:00',end=bookingShift(start,60)
  writePeriods([{start,end,courts:3},{start:end,end:bookingShift(start,180),courts:2}])
 },
 addPeriod:()=>{
  const rows=periodRows()
  if(rows.length>=60)return error('最多设置 60 个时段。')
  const {end:start,courts}=rows.at(-1)
  if(!validClock(start))return error('请先填写上一段的结束时间。')
  writePeriods(rows.concat({start,end:bookingShift(start,60),courts:courts||2}))
  $('slotRows').lastElementChild.querySelector('input').focus()
 },
 removePeriod:id=>{
  const rows=periodRows()
  if(rows.length>1)writePeriods(rows.filter((_,i)=>i!==+id))
 }
})
function estimatePlan(n,s,where=paceContext){
 const pl=plan(n,s),block=$('estimate')
 $('error').textContent=''
 block.className='hint'+(pl.error?' warning':'')
 if(pl.error){
  block.textContent=pl.error;paceDraft=null
  const fixes=fitOptions(n,s,where)
  if(fixes)block.innerHTML=esc(pl.error)+fixes
  return
 }
 const left=remainingMinutes(s,pl)
 const spare=remainingMinutes(s,{minutes:pl.baseMinutes})
 const used=spare-left
 const full=pl.counts.filter((c,r)=>c===pl.slots[r].courts).length
 const occupancy=`<br>预计 ${full}/${pl.rounds} 轮用满场地${full===pl.rounds?'':'，其余轮次轮换用场'}`
 const info=pl.overrun?overrunNotice(s,pl):left?'，剩余 '+left+' 分钟。':'。'
 const label=`<br>${paceSummary(s,pl)}${hasPace(s)&&used>0&&s.target?' · 多利用 '+used+' 分钟':''}`
 block.innerHTML=`<strong>${n} 人 · ${pl.rounds} 轮 · 共 ${pl.total} 场 · 每人 ${pl.games} 场</strong><br>预计 ${time(s,pl.minutes)} 结束${info}${label}${occupancy}${pl.courts<s.courts?' 每轮最多用 '+pl.courts+' 片场。':''}${pl.note?'<br>'+pl.note:''}${paceOptions(n,s,pl,where)}`
}
function periodSummary(s){
 if(!s.periods)return ''
 const rows=segments(s)
 return `<div class="bookingSummary">${rows.map(p=>`<span>${time(s,p.from)}–${time(s,p.from).startsWith('次日')?time(s,p.to).slice(-5):time(s,p.to)}<b>${p.courts} 片</b></span>`).join('')}</div>`
}
