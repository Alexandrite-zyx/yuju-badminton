// Scratch state is kept separate until the organizer confirms the new schedule.
let proposal=null
function checkState(data){
 validate(data)
 checkArchives(data)
 data.priorResults=normalizePrior(data.priorResults??[])
 if(data.settings.date&&(typeof data.settings.date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(data.settings.date)||!Number.isFinite(Date.parse(data.settings.date))||new Date(data.settings.date).toISOString().slice(0,10)!==data.settings.date))throw Error('活动日期错误。')
 if(data.book!=null&&(!Array.isArray(data.book)||data.book.some(p=>!p||!num(p.rating,-50000,50000)||!['M','F'].includes(p.gender)||typeof p.name!=='string'||!p.name.trim()||p.name.length>16||typeof p.id!=='string'||!/^[a-zA-Z0-9_-]{1,40}$/.test(p.id))))throw Error('历史名单无效。')
 if(data.overrides!=null&&(typeof data.overrides!=='object'||Array.isArray(data.overrides)||Object.entries(data.overrides).some(([id,v])=>!data.players.some(p=>p.id===id)||!num(v,-50000,50000))))throw Error('自定义分数无效。')
 return data
}
function archivePrevious(next){
 next.history=[snapshotOf(state),...(state.history||[])]
 next.overrides={}
 return next
}
function localDate(){
 const d=new Date()
 return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')
}
function launch(){
 const known=tally(state)
 const source=tab==='players'&&draft?validateRoster():state.players
 const entries=source.map(p=>{
   const old=player(p.id)
   const value=old&&old.rating===p.rating?nextRating(state,p,sheet):p.rating
   return {...p,rating:value,baseline:old?sheet.pts.get(p.id):value,selected:true}
 })
 for(const p of known.values()){
   if(entries.some(x=>x.name===p.name||x.id===p.id))continue
   entries.push({...p,baseline:p.rating,selected:false})
 }
 const date=localDate()
 proposal={settings:{maxRun:2,sameType:true,...state.settings,title:'羽毛球轮转赛',date,target:0,flex:0,fill:'compact',ratingMode:initial.ratingMode,ratingWeight:initial.ratingWeight},entries}
 delete proposal.settings.hold
 eventSettings()
}
function steps(step){
 return `<div class="steps">${['场地与时间','参赛名单','确认赛程'].map((label,i)=>`<span class="${step===i?'active':''}"><b>${i+1}</b>${label}</span>`).join('')}</div>`
}
function selectedEntries(){
 return proposal.entries.filter(p=>p.selected)
}
function estimateEvent(){
 estimatePlan(selectedEntries().length,getSettings())
}
function eventSettings(){
 paceContext='new';paceUndo=null
 dialog('发起活动',`${steps(0)}<div id="fields">${settingsFields(proposal.settings)}</div>`,foot('choosePlayers','选择球员','users'),true)
 bindRatingControls()
 $('fields').oninput=e=>{if(e?.target)paceUndo=null;estimateEvent()}
 estimateEvent()
}
function choosePlayers(){
 const s=getSettings()
 const bad=timingError(s)
 if(bad)return error(bad)
 if(!s.title||!s.date||!/^\d{4}-\d{2}-\d{2}$/.test(s.date))return error('请填写活动名称和日期。')
 proposal.settings=s
 selectList()
}
function listSummary(){
 const ps=selectedEntries()
 $('headcount').textContent=ps.length+' 人 · '+sexCount(ps)
 estimatePlan(ps.length,proposal.settings,'list')
}
function selectList(){
 paceContext='list';paceUndo=null
 const all=proposal.entries
 dialog('发起活动',`${steps(1)}
 <p class="tip">勾选出场球员。默认沿用上次结算分，可直接改为想用的 Elo。取消勾选可让球员本次休息。</p>
 <div class="lineupTools"><strong id="headcount"></strong>${btn('eventAll','全选','','plain','all')}${btn('eventAll','清空选择','','plain','none')}${btn('eventAdd','添加','plus','plain')}</div>
 <div id="estimate"></div>
 <div class="peopleCols"><span>参加</span><span>姓名</span><span>性别</span><span>开赛 Elo</span></div>
 <div id="participants">${all.map((p,i)=>`<div data-index="${i}" class="pickPerson ${p.selected?'':'off'}">
 <label class="pickBox"><input type="checkbox" aria-label="选择球员 ${i+1}" data-pick="selected" ${p.selected?'checked':''}></label>
 <input aria-label="姓名 ${i+1}" data-pick="name" maxlength="16" placeholder="姓名" value="${esc(p.name)}">
 <select aria-label="性别 ${i+1}" data-pick="gender">${options({M:'男',F:'女'},p.gender)}</select>
 <input aria-label="开赛 Elo ${i+1}" data-pick="rating" type="number" inputmode="numeric" step="1" value="${p.rating??''}" class="${p.rating!==p.baseline?'custom':''}"></div>`).join('')}</div>
 <div class="lineupBottom">${btn('eventAdd','添加球员','plus','btn')}</div>`,
 btn('eventSettings','上一步','','btn')+btn('eventDraw','生成预览','spark','btn primary'),true)
 $('participants').oninput=e=>{
   const t=e.target,k=t.dataset.pick
   if(!k)return
   const line=t.closest('.pickPerson'),p=all[Number(line.dataset.index)]
   p[k]=k==='selected'?t.checked:k==='rating'?(Number.isFinite(t.valueAsNumber)?t.valueAsNumber:null):t.value
   if(k==='rating')t.classList.toggle('custom',p.rating!==p.baseline)
   if(k==='selected'){line.classList.toggle('off',!t.checked);paceUndo=null}
   listSummary()
 }
 listSummary()
}
function proposalData(){
 const players=selectedEntries().map(({id,name,gender,rating})=>({id,name:name.trim(),gender,rating}))
 const seen=new Set(),pl=plan(players.length,proposal.settings)
 if(pl.error)throw Error(pl.error)
 for(const [i,p] of players.entries()){
   if(!p.name||p.name.length>16)throw Error('请填写第 '+(i+1)+' 名入选球员的姓名。')
   if(seen.has(p.name))throw Error(p.name+' 重复，请用昵称区分。')
   if(!num(p.rating,-50000,50000))throw Error('请为 '+p.name+' 输入整数 Elo。')
   seen.add(p.name)
 }
 const result=generate(players,copy(proposal.settings))
 result.priorResults=priorFromRoster(selectedEntries())
 const joined=new Set(players.map(p=>p.id))
 result.book=[...tally(state).values()].filter(p=>!joined.has(p.id)&&!seen.has(p.name))
 return result
}
function eventDraw(){
 const next=proposalData()
 proposal.next=next
 const s=next.settings,pl=plan(next.players.length,s),summary=stats(next)
 dialog('发起活动',`${steps(2)}
 <div class="nextTitle"><h3>${esc(s.title)}</h3><p>${esc(s.date)}　${pl.overrun?'预约 ':''}${s.start} – ${time(s,s.duration)} · ${courtLabel(s)}</p></div>
 ${periodSummary(s)}
 ${courtBreakdown(s,pl,next.matches)}
 <div class="hint"><b>${next.players.length} 人 · ${pl.rounds} 轮 · 共 ${pl.total} 场 · 每人 ${pl.games} 场</b><br>${preferenceLabel(s)} · 两队平均相差 ${summary.diff} 分 · 重复搭档 ${summary.rep} 次<br>${drawDetails(next,pl)}<br>${paceSummary(s,pl)} · 预计 ${time(s,pl.minutes)} 结束${overrunNotice(s,pl)}</div>
 <p class="caption">本次采用<strong>${ratingLabel(s)}</strong>。确认后，「${esc(state.settings.title)}」和已录入的 ${finished()} 场比分将存入历史活动。新赛程按所选 Elo 固定，记分不会自动改阵。</p>
 <div class="planPreview">${range(pl.rounds).map(r=>`<div class="oneRound"><h4>第 ${r+1} 轮　${hasPace(s)||s.flex?slotLabel(r,s,pl)+' · '+pl.slots[r].play+' 分钟':roundTime(r,s,pl)}　${next.matches.some(m=>m.r===r)?'用场 '+next.matches.filter(m=>m.r===r).length+'/'+pl.slots[r].courts+' 片':'全员休息'}</h4>${next.matches.filter(m=>m.r===r).map(m=>`<div><small>${m.c+1} 号场${m.a.length>2?'<br>3v3':gameType(m,next.players)==='女双'?'<br>女双':''}</small><span>${esc(names(m.a,' / ',next.players))}</span><i>VS</i><span>${esc(names(m.b,' / ',next.players))}</span></div>`).join('')}</div>`).join('')}</div>`,
 btn('eventDraw','换一版','refresh','plain push')+btn('eventRoster','上一步','','btn')+btn('eventStart','确认发起','check','btn primary'),true)
}
function eventStart(){
 if(!proposal?.next)return
 const next=archivePrevious(proposal.next)
 checkState(next);tab='schedule';draft=null;current=0;proposal=null
 commit(next,'新活动已生成，原活动已归档',true)
 window.scrollTo(0,0)
}
function tune(id){
 const p=sheet.byId.get(id),locked=!!finished()
 const value=locked?nextRating(state,p,sheet):p.rating
 dialog(p.name+' · 调整 Elo',`<div class="hint">${locked?'本次活动已记分。这里指定的数值只用于下次活动，不改变当前对阵、比分或实时 Elo。':'保存后更新本次开赛分，已有对阵保持不变。若希望重新配对，可在赛程中手动选择「智能重排」。'}</div>
 <div class="editScore">${field('elo',locked?'下次活动起始 Elo':'本次开赛 Elo','number',value,'inputmode="numeric" step="1"')}</div>
 <div class="tuneFooter"><span>本次开赛 ${p.rating}　最新 ${p.live}</span>${locked?btn('autoRate','恢复自动继承','refresh','plain',id):''}</div>`,
 foot('saveRate','保存调整','check',id))
 $('f-elo').select()
}
function saveRate(id,clear=false){
 const data=copy(state),rating=clear?sheet.pts.get(id):$('f-elo').valueAsNumber
 if(!num(rating,-50000,50000))return error('请填写有效的整数 Elo。')
 data.overrides??={}
 if(clear)delete data.overrides[id]
 else if(finished())data.overrides[id]=rating
 else{
   data.players.find(p=>p.id===id).rating=rating
   delete data.overrides[id]
 }
 commit(data,clear?'下次将继承最新 Elo':finished()?'已指定下次开赛分，本次赛程不变':'开赛分已调整，对阵不变')
}
Object.assign(handlers,{
 launch,eventSettings,choosePlayers,eventRoster:selectList,eventDraw,eventStart,
 eventAdd:()=>{
   if(selectedEntries().length>=64)return error('最多选择 64 人。')
   proposal.entries.push({...newPlayer(),baseline:1500,selected:true})
   selectList()
   $('participants').lastElementChild.querySelector('[data-pick="name"]').focus()
 },
 eventAll:id=>{for(const p of proposal.entries)p.selected=id==='all';selectList()},
 tune,saveRate,autoRate:id=>saveRate(id,true)
})
