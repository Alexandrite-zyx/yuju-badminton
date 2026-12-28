const liveLabels={upcoming:'尚未开赛',steady:'节奏正好',ahead:'进度提前',behind:'需要加速',expired:'已到截止时间',finished:'全部完赛'}
function liveStatus(v){
 if(v.status==='steady'&&v.drift>1)return '时间够用'
 if(v.status==='behind'&&v.intermediate)return '本时段需加速'
 return liveLabels[v.status]
}
function liveDuration(minutes){
 const n=Math.max(0,Math.round(minutes))
 return n<60?n+' 分钟':Math.floor(n/60)+' 小时'+(n%60?' '+n%60+' 分钟':'')
}
function liveAdvice(v){
 const stamp=t=>liveClockTime(v,t)
 if(v.status==='upcoming'){
  const wait=Math.ceil((v.start-v.nowMs)/liveMinute)
  return wait>=1440?'活动定于 '+liveDay(v.start)+' '+liveHM(v.start)+' 开始。':'距开赛还有 '+liveDuration(wait)+'。'
 }
 if(v.status==='expired')return '还有 '+v.remaining+' 轮未记完。请核对比分及场地时间。'
 if(v.status==='finished')return v.eta?'所有场次均已记分，时间取最后一场首次记分的时刻。':'所有场次均已记分。'
 if(v.skipped)return '后续轮次已有比分，请先核对第 '+(v.round+1)+' 轮是否漏记。'
 if(v.risk){
  const when=stamp(v.risk.stop)
  if(v.intermediate&&v.risk.stop<=v.nowMs)return '上一段场地已到期，仍有比赛未记分。请核对比分和可用场地。'
  const why=(v.intermediate?'本段场地 '+when+' 到期，预计超出 ':'预计比截止时间晚 ')+v.risk.over+' 分钟。'
  if(!v.target||v.target<3)return why+'请核对是否漏记，或确认场地能否延时。'
  if(v.remainingToCutoff===1)return why+'本轮争取在 '+when+' 前结束。'
  if(v.playedMinutes>=v.target)return why+'本轮尽快收尾，后续每轮尽量在 '+v.target+' 分钟内打完。'
  return why+'从本轮起，每轮尽量在 '+v.target+' 分钟内打完，轮间照常休息。'
 }
 const early=v.drift<=-2?'比原计划提前 '+(-v.drift)+' 分钟。':v.drift>1?'比原计划慢 '+v.drift+' 分钟。':''
 const extra=Math.round((v.eta-v.booking)/liveMinute)
 if(extra>0)return early+'预计比预约晚 '+extra+' 分钟，在允许延后范围内，请确认场地。'
 const left=Math.round((v.booking-v.eta)/liveMinute)
 return early+(left>0?'预计还余 '+liveDuration(left)+'，保持当前节奏即可。':'预计刚好按时打完，保持当前节奏即可。')
}
function liveHeading(v){
 if(v.status==='finished')return '已完赛'
 if(v.status==='upcoming')return '待开赛'
 if(v.status==='expired')return '待补记'
 return finished()?'进行中':'待记分'
}
function livePanel(v){
 const running=!!v.begin,complete=v.status==='finished',expired=v.status==='expired'
 const target=complete?'最后记分':expired?'截止时间':running?'预计结束':'计划结束'
 const finalTime=expired?v.deadline:v.eta
 const detail=running?`第 ${v.round+1} 轮 · 已记 ${v.reported}/${v.parallel} 场 · 还剩 ${v.remaining} 轮`:complete?'已完成 '+finished()+' 场':'计划 '+liveHM(v.start)+' 开始'
 const jump=running&&v.round!==current?btn('round','查看第 '+(v.round+1)+' 轮','','plain',v.round):''
 const warnings=[]
 if(running&&!v.skipped){
  if(v.waiting)warnings.push('第 '+(v.round+1)+' 轮预计 '+liveClockTime(v,v.begin)+' 开打')
  else if(v.stale)warnings.push('本轮仍有比分未录入，如已打完请及时记分')
  if(v.legacy)warnings.push('上一轮缺少记分时间，暂按计划估算')
 }
 const advisory=liveAdvice(v)
 return `<div class="liveBar ${v.status}${v.skipped?' incomplete':''}">
 <div class="liveHeader">
  <span class="liveBadge">${v.skipped?'待核对':liveStatus(v)}</span>
  <div class="liveTimes"><span>现在 <b>${liveHM(v.nowMs)}</b></span><span>${target} <b>${finalTime?liveClockTime(v,finalTime):'—'}</b></span>${running?'<span>距截止 '+Math.ceil((v.deadline-v.nowMs)/liveMinute)+' 分钟</span>':''}</div>
  <div class="liveCounts">${detail}</div>
  ${btn('liveInfo',running?'详情与校准':'进度说明','info','plain liveInfoButton')}
 </div>
 <div class="liveMessage"><span>${advisory}</span>${jump}</div>
 ${warnings.length?'<div class="liveFoot">'+warnings.join(' · ')+'</div>':''}
 </div>`
}
function refreshLive(){
 if(tab!=='schedule'||document.hidden||!$('liveClock'))return
 const v=liveProgress(state)
 const box=$('liveClock'),html=livePanel(v)
 if(box.liveHTML!==html){
  const action=box.contains?.(document.activeElement)?document.activeElement.dataset?.action:null
  box.innerHTML=html
  box.liveHTML=html
  if(action==='liveInfo'||action==='round')box.querySelector('[data-action="'+action+'"]')?.focus({preventScroll:true})
 }
 if($('eventStatus'))$('eventStatus').textContent=liveHeading(v)
}
function liveInfo(){
 const v=liveProgress(state),s=state.settings
 const t=x=>liveClockTime(v,x)
 const metric=(label,value)=>`<div><span>${label}</span><b>${value}</b></div>`
 const method=v.sampleCount>=2?'按最近 '+v.sampleCount+' 个有效轮次的节奏估算，保留计划中的轮休和换场时间。':'可用的完整轮次不足，先按计划时长、轮休和实际记分进度估算。'
 const metrics=metric('设备时间',liveDay(v.nowMs)+' '+liveHM(v.nowMs))+metric('原计划结束',t(v.planned))+
  metric('预约结束',t(v.booking))+(s.flex?metric('允许延后至',t(v.deadline)):'')+
  (v.begin?metric('剩余比赛',v.remaining+' 轮（含当前轮）')+metric('预计结束',t(v.eta))+
   metric('本轮预计结束',v.stale?'已超过预计用时':t(v.firstEnd)):'')
 const calibration=v.begin?`<div class="liveAdjust">
 <h3>校准第 ${v.round+1} 轮</h3>
 <p>${v.manual?'已手动设置':'推算'}开打时间为 ${t(v.begin)}。提前开打、迟到或集中补分时，可填实际开打时间。</p>
 <div class="liveTimeInput"><label>实际开打时间<input id="actualStart" type="time" value="${liveHM(Math.min(v.nowMs,Math.max(v.segmentStart,v.begin)))}"></label>${btn('liveNow','填入现在','clock','btn')}</div>
 <small>只能填写本轮所在时段内已过去的时间。校准只影响预估。</small></div>`:''
 dialog('实时进度',`<div class="liveMetrics">${metrics}</div><p class="hint">${liveAdvice(v)}</p>${calibration}
 <p class="caption">${v.undated?'本活动未填日期，按本机日期推算。':''}同轮多片场同时打，最后一场首次保存比分时算该轮结束。改分不改变这个时间。${v.begin?method:''}比分补录较晚时，预计结束时间也可能偏晚。</p>`,
 v.begin?(v.manual?btn('liveReset','恢复自动','','plain push',v.round):'')+foot('liveApply','保存校准','check',v.round):btn('close','知道了','','btn primary'))
}
function calibrateRound(id,reset){
 const v=liveProgress(state)
 if(!v.begin||v.round!==Number(id))return error('当前轮次或场地时间已变化，请关闭后重试。')
 const starts={...state.liveStarts}
 if(reset)delete starts[v.round]
 else{
  const clock=$('actualStart').value
  if(!validClock(clock))return error('请填写本轮实际开打时间。')
  const stamp=v.start+((clockMinutes(clock)-clockMinutes(state.settings.start)+1440)%1440)*liveMinute
  if(stamp<v.segmentStart||stamp>=v.segmentEnd||stamp>v.nowMs)return error('请选择本时段内已过去的时间。')
  if(v.beforeFirstScore!==null&&stamp>v.beforeFirstScore)return error('开打时间不能晚于本轮第一场记分时间。')
  starts[v.round]=stamp
 }
 state.liveStarts=starts
 save();dismiss();refreshLive()
 say(reset?'已恢复自动估算':'已校准第 '+(v.round+1)+' 轮开打时间')
}
Object.assign(handlers,{
 liveInfo,liveNow:()=>{$('actualStart').value=liveHM(Date.now())},
 liveApply:id=>calibrateRound(id,false),liveReset:id=>calibrateRound(id,true)
})
// Refresh only this panel, never a score field, dialog or saved draw.
if(typeof window!=='undefined'&&typeof window.setInterval==='function'){
 window.setInterval(refreshLive,10000)
 document.addEventListener('visibilitychange',refreshLive)
 window.addEventListener('pageshow',refreshLive)
 window.addEventListener('focus',refreshLive)
}
