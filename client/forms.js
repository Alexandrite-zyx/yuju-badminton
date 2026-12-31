function previewDraw(next,title='重排预览',edited=''){
 const a=stats(next),pl=plan(next.players.length,next.settings)
 const which=new Map(state.matches.map(m=>[mid(m),m]))
 const rows=next.matches.filter(m=>!which.has(mid(m))||checksum(m)!==checksum(which.get(mid(m)))||mid(m)===edited)
 const newlyEmpty=state.matches.filter(m=>!next.matches.some(n=>mid(n)===mid(m)))
 const oldScores=next.matches.filter(m=>m.score).length,locks=next.matches.filter(m=>m.lock&&!m.score).length
 if(state.liveStarts)next.liveStarts=copy(state.liveStarts)
 preview=next
 if(edited)rows.sort((a,b)=>Number(mid(b)===edited)-Number(mid(a)===edited))
 const line=(m,ps)=>m?esc(names(m.a,' / ',ps))+' <i>vs</i> '+esc(names(m.b,' / ',ps)):'空场'
 dialog(title,`<div class="hint">
 <b>${rows.length?'调整 '+rows.length+' 场':'对阵保持不变'} · 每人 ${pl.games} 场</b><br>保留 ${oldScores} 场已记分比赛，${locks} 场未赛对阵已锁定。${edited?'此次指定的场次已锁定。':''}</div>
 ${courtBreakdown(next.settings,pl,next.matches,true)}
 <p class="caption">${preferenceLabel(next.settings)} · ${drawDetails(next,pl)}</p>
 <div class="metrics"><div><b>${a.spread}</b>场内平均分差</div><div><b>${a.diff}</b>两队均分差</div><div><b>${a.rep}</b>搭档重复次数</div></div>
 ${rows.map(m=>`<div class="change"><h4>第 ${m.r+1} 轮 · ${m.c+1} 号场 ${mid(m)===edited?' · 本次指定':''}</h4>
 <div class="before">原　${line(which.get(mid(m)),state.players)}</div><div>新　${line(m,next.players)}</div></div>`).join('')}
 ${newlyEmpty.map(m=>`<div class="change"><h4>第 ${m.r+1} 轮 · ${m.c+1} 号场</h4><div class="before">原　${line(m,state.players)}</div><div>新　空场</div></div>`).join('')}`,
 btn('close','取消','','btn')+btn('apply','应用排阵','check','btn primary'),true)
}
function editMatch(id){
 const m=findMatch(id)
 if(m.score)return error('请先清除本场比分。')
 const same=state.matches.filter(x=>x.r===m.r&&mid(x)!==id)
 const tags=new Map(same.flatMap(x=>ids(x).map(p=>[p,x])))
 const slots=ids(m)
 const select=(pid,i)=>`<label>球员 ${i%m.a.length+1}<select id="pick${i}">${state.players.map(p=>{
  const k=tags.get(p.id),disabled=k&&required(k)
  return `<option value="${p.id}" ${selected(pid,p.id)} ${disabled?'disabled':''}>${esc(p.name)} · ${p.rating}${k?' · '+(k.c+1)+'号场'+(disabled?'已锁':'') :slots.includes(p.id)?'':' · 休息'}</option>`
 }).join('')}</select></label>`
 dialog(`修改对阵 · 第 ${m.r+1} 轮 ${m.c+1} 号场`,
 `<p class="tip">选择同场球员可互换位置。指定新球员后，系统会锁定本场并调整其他未锁定的比赛。</p>
 <div class="grid2">${['A 队','B 队'].map((label,index)=>`<div class="side"><h3>${label}</h3>${slots.slice(index*m.a.length,(index+1)*m.a.length).map((s,i)=>select(s,index*2+i)).join('')}</div>`).join('')}</div>`,
 foot('editPreview','预览重排','spark',id),true)
 $('error').insertAdjacentHTML('beforebegin','<label class="newRound lightEdit"><input id="minimal" type="checkbox" checked><div>尽量少改其他场次<span>优先局部换人。取消勾选可按当前偏好重新优化全部未锁定比赛。</span></div></label>')
 for(let i=0;i<slots.length;i++)$('pick'+i).onchange=e=>{
   let old=slots[i],v=e.target.value,j=slots.indexOf(v)
   if(j>=0){slots[j]=old;$('pick'+j).value=old}
   slots[i]=v
   for(let select of document.querySelectorAll('.side select'))for(let opt of select.options){
    if(!tags.has(opt.value)){
     const p=player(opt.value);opt.textContent=p.name+' · '+p.rating+(slots.includes(p.id)?'':' · 休息')
    }
   }
 }
}
function editPreview(id){
 const match=findMatch(id),slots=range(ids(match).length).map(i=>$('pick'+i).value)
 const fixed=state.matches.filter(m=>mid(m)!==id&&required(m))
 const change={...match,a:slots.slice(0,match.a.length),b:slots.slice(match.a.length),lock:true}
 if(checksum(match)===checksum(change)&&ids(match).join()===slots.join())return error('请先调整本场阵容。只需固定对阵时，可直接点锁形图标。')
 fixed.push(change)
 let local=null
 if($('minimal').checked){
   if(state.matches.some(m=>m.a.length>2)){
    const draft=copy(state)
    draft.matches[draft.matches.findIndex(m=>mid(m)===id)]=change
    try{local=validate(draft)}catch{}
   }else local=repair(state,change)
 }
 const next=local||generate(state.players,state.settings,fixed,undefined,state.matches)
 previewDraw(next,'智能改阵预览',id)
}
const strategies={balanced:'缩小两队平均 Elo 差距，允许强弱搭配。',similar:'让 Elo 相近的四人同场，再平衡两队实力。'}
function modePicker(s){
 const v=s.mode==='mixed'?'balanced':s.mode
 return `<div class="choice">${Object.entries(strategies).map(([k,t])=>`<label class="mode"><input name="mode" type="radio" value="${k}" ${v===k?'checked':''}><span><b>${modes[k]}</b>${t}</span></label>`).join('')}
 <label class="mode combine"><input id="sameType" type="checkbox" ${wantsType(s)?'checked':''}><span><b>混双优先</b>可与上方偏好同时使用。尽量混双对混双、男双对男双、女双对女双。</span></label>
 <label class="mode combine"><input id="fullCourts" type="checkbox" ${s.fullCourts!==false?'checked':''}><span><b>优先用满场地</b>在等场和连打上限内，尽量让各时段的场地同时开打。不满时轮换空场，取消勾选可均摊各轮场数。</span></label>
 <label class="mode combine"><input id="oneWomen" type="checkbox" ${s.oneWomen?'checked':''}><span><b>安排女双</b>至少需要 4 位女生。系统会保留已记分或锁定的女双对阵。</span></label></div>`
}
const pickedPreferences=()=>({mode:document.querySelector('#modal input[name=mode]:checked').value,sameType:!!$('sameType').checked,oneWomen:!!$('oneWomen').checked,fullCourts:$('fullCourts').checked!==false})
function smart(){
 const n=state.matches.filter(m=>!required(m)).length
 if(!n)return say('所有比赛均已锁定或记分。请先解锁未赛场次。')
 dialog('智能重排',`<p class="hint">将重新编排 ${n} 场比赛。保留 ${finished()} 场已记分比赛和 ${state.matches.length-n-finished()} 场手动锁定的比赛。</p>
 <h3 class="fieldTitle">排阵偏好</h3>${modePicker(state.settings)}<p class="caption">只采用本次开赛 Elo，实时分数不参与重排。保证每人等场，同轮只打一场。${state.settings.maxRun?`每人最多连打 ${state.settings.maxRun} 场。`:``}场地与休息限制可在「活动设置」中调整。</p>`,foot('smartPreview','预览重排','spark'))
}
function smartPreview(){
 const settings={...state.settings,...pickedPreferences()}
 previewDraw(generate(state.players,settings,state.matches.filter(required),undefined,state.matches))
}
function field(key,title,type,value,attrs=''){
 return `<label>${title}<input id="f-${key}" type="${type}" value="${esc(value)}" ${attrs}></label>`
}
function ratingExample(weight){
 return `例如开赛 1500 分、当晚表现 1600 分，长期 Elo 更新为 <b>${1500+weight}</b> 分。`
}
function ratingControls(s){
 const w=ratingWeight(s),joint=isJoint(s)
 return `<div class="ratingControls">
 <label class="ratingSelect"><b>评分方式</b><select id="f-ratingMode">${options({joint:'双打联合评分',classic:'经典 Elo'},joint?'joint':'classic')}</select></label>
 <div id="jointControls" ${joint?'':'hidden'}>
 <p>结合本次所有已记分比赛的搭档、对手与胜负，估算每个人的当晚表现。</p>
 <div class="ratingRange"><label for="f-ratingWeight"><b>长期分更新比例</b></label><output id="weightLabel" for="f-ratingWeight">${w}%</output></div>
 <input id="f-ratingWeight" type="range" min="0" max="100" step="1" value="${w}" aria-valuetext="${w}%">
 <div class="weightScale"><span>0% 保留开赛分</span><span>100% 采用表现分</span></div>
 <p id="weightExample">${ratingExample(w)}</p>
 </div>
 <p id="classicNote" ${joint?'hidden':''}>按赛程顺序逐场更新。双方均分相同时，胜方每人加 12 分，负方每人减 12 分。</p></div>`
}
function readRatings(){
 return {ratingMode:$('f-ratingMode').value,ratingWeight:$('f-ratingWeight').valueAsNumber}
}
function refreshRatings(){
 const s=readRatings(),joint=isJoint(s),w=ratingWeight(s)
 $('jointControls').hidden=!joint
 $('classicNote').hidden=joint
 $('weightLabel').textContent=w+'%'
 $('f-ratingWeight').setAttribute('aria-valuetext',w+'%')
 $('weightExample').innerHTML=ratingExample(w)
}
function bindRatingControls(){
 $('f-ratingMode').oninput=$('f-ratingWeight').oninput=e=>{
   // These fields don't affect capacity or the availability of pacing changes.
   e.stopPropagation()
   refreshRatings()
 }
}
function ratingSetup(){
 dialog('评分设置',ratingControls(state.settings)+
   '<p class="caption">应用后按本次已有比分重算实力榜，保留赛程、开赛分和手动指定的下次开赛分。历史活动不受影响。</p>',
   foot('saveRatingSetup','应用设置','check'))
 bindRatingControls()
}
function saveRatingSetup(){
 const settings={...state.settings,...readRatings()}
 commit({...state,settings},'已应用'+ratingLabel(settings)+'，赛程不变',true,true)
}
function getSettings(){
 const s={...pickedPreferences(),...readRatings(),trio:$('f-trio').value||'off'}
 for(const k of ['start','title','date'])s[k]=$('f-'+k).value.trim()
 for(const k of ['duration','play','gap','courts','target','maxRun'])s[k]=$('f-'+k).valueAsNumber
 if($('fixedFields').hidden)setPeriods(s,periodRows())
 s.flex=$('f-flex').valueAsNumber??0
 if(s.flex>0)$('f-fill').value='compact'
 return formPacing(s,$('f-fill').value)
}
function estimate(){
 const ps=tab==='players'&&draft?draft:state.players
 estimatePlan(ps.length,getSettings())
}
function settingsFields(s){
 return `<div class="grid2 eventIdentity">${field('title','活动名称','text',s.title,'maxlength="32"')}${field('date','活动日期','date',s.date||'')}</div>
 ${timedCourts(s)}
 <div class="grid3">
 ${field('play','单场用时（分钟）','number',s.play,'min="3" max="120"')}
 ${field('gap','轮间休息（分钟）','number',s.gap,'min="0" max="60"')}
 ${field('target','每人场数（0 尽量多排）','number',s.target,'min="0" max="60"')}
 </div>
 <label class="restOption"><span><b>允许延后（分钟）</b><small>填 0 不超过预约时间。填 1–30 可放宽最后一段的结束时间，仅用于多排比赛。</small></span><input id="f-flex" type="number" min="0" max="30" inputmode="numeric" aria-label="允许延后（分钟）" value="${s.flex??0}"></label>
 <label class="restOption"><span><b>最多连打场数</b><small>填 2 表示连打两场后至少休息一轮。填 0 不限制。</small></span><input id="f-maxRun" type="number" min="0" max="60" inputmode="numeric" aria-label="最多连打场数" value="${s.maxRun??0}"></label>
 <label class="trioPicker"><b>3v3 赛制</b><select id="f-trio" aria-label="3v3 赛制">${options(tripleModes,s.trio||'off')}</select><small>3v3 占用独立轮次，按一场计入总场数、排名和 Elo。其余轮次为双打。</small></label>
 <input type="hidden" id="f-fill" value="${paceMode(s.fill)}">
 <div id="estimate" aria-live="polite"></div>
 <h3 class="fieldTitle">排阵偏好</h3>${modePicker(s)}
 <h3 class="fieldTitle">实力分设置</h3>${ratingControls(s)}`
}
function settingsForm(){
 paceContext='edit';paceUndo=null
 const s=state.settings,dirty=tab==='players'&&draft&&JSON.stringify(draft)!==JSON.stringify(state.players)
 dialog('本次活动设置',`<div id="fields">
 ${dirty?'<p class="hint">保存时会同时应用新的球员名单。</p>':''}
 ${settingsFields(s)}
 </div>`,btn('history','历史活动','clock','plain push')+foot('saveSettings','保存并生成','check'),true)
 bindRatingControls()
 $('fields').oninput=e=>{if(e?.target)paceUndo=null;estimate()};estimate()
}
function updateEvent(ps,s,fresh=false){
 if(!s.title||!s.start)return error('请填写活动名称和开始时间。')
 const pl=plan(ps.length,s)
 if(pl.error)return error(pl.error)
 const priorResults=priorFromRoster(ps)
 ps=ps.map(({pendingPrior,...p})=>p)
 const rosterChanged=ps.length!==state.players.length||ps.some((p,i)=>p.id!==state.players[i].id)
 const past=plan(state.players.length,state.settings)
 const held=state.matches.filter(required)
 if(!fresh&&!rosterChanged){
  for(const m of held){
   if(m.r>=pl.rounds||m.c>=pl.slots[m.r].courts||m.a.length!==(pl.triples?.[m.r]?pl.teamSize:2)||roundTime(m.r,s,pl)!==roundTime(m.r,state.settings,past)||roundEnd(m.r,s,pl)!==roundEnd(m.r,state.settings,past))return error(`第 ${m.r+1} 轮 ${m.c+1} 号场已有比分或已锁定，无法保留原场地与时间。请调整设置，或另行发起活动。`)
  }
 }
 const changed=rosterChanged||ps.some(p=>p.gender!==player(p.id).gender||p.rating!==player(p.id).rating)||
  s.mode!==state.settings.mode||(s.trio||'off')!==(state.settings.trio||'off')||pl.sameType!==past.sameType||!!s.oneWomen!==!!state.settings.oneWomen||(s.fullCourts!==false)!==(state.settings.fullCourts!==false)||pl.maxRun!==past.maxRun||pl.games!==past.games||
  pl.counts.join()!==past.counts.join()||pl.triples?.join()!==past.triples?.join()||pl.capacities.join()!==past.capacities.join()||pl.breaks.join()!==past.breaks.join()
 const apply=f=>{
  const nextRoster=f||rosterChanged?carry(ps,state):{players:copy(ps),book:state.book||[]}
  const next=f||changed?generate(nextRoster.players,s,f?[]:held,undefined,f?[]:state.matches) : validate({settings:s,players:nextRoster.players,matches:state.matches})
  if(!f&&!rosterChanged&&state.liveStarts&&s.date===state.settings.date&&s.start===state.settings.start&&pl.rounds===past.rounds)next.liveStarts=copy(state.liveStarts)
  next.priorResults=priorResults
  next.book=nextRoster.book
  if(f)archivePrevious(next)
  if(f||rosterChanged)current=0
  tab='schedule';draft=null
  commit(next,changed||f?'已生成赛程，每人 '+pl.games+' 场':'活动已保存',true)
  window.scrollTo(0,0)
 }
 if((fresh||rosterChanged)&&state.matches.some(required)){
   ask('确认开始新活动',`名单有变动，原赛程和已录入的 ${finished()} 场比分会存入历史活动。新活动默认沿用最新 Elo。`,()=>apply(true),'归档并生成')
 }else apply(fresh)
}
function validateRoster(){
 const names=new Set(),known=tally(state)
 if(!num(draft.length,4,64))throw Error('请安排 4 至 64 名球员。')
 return draft.map((p,i)=>{
   const name=p.name.trim()
   if(!name)throw Error('请填写第 '+(i+1)+' 名球员的姓名。')
   if(names.has(name))throw Error(name+' 名字重复，请加昵称区分。')
   if(name.length>16)throw Error('球员姓名请控制在 16 个字符以内。')
   if(!num(p.rating,-50000,50000))throw Error(name+' 的初始 Elo 必须是整数。')
   names.add(name)
   if(!player(p.id)&&p.rating===1500&&!p.manual){
     const previous=known.get(name)||recordFor({name})
     if(previous)return {id:p.id,name,gender:p.gender,rating:previous.rating}
   }
   return {...p,name}
 })
}
function newPlayer(name='',gender='M',rating=1500){
 return {id:'u'+Date.now().toString(36)+Math.random().toString(36).slice(2,10),name,gender,rating}
}
function roster(){
 if(!draft)draft=copy(state.players)
 $('screen').innerHTML=`<div class="sectionTitle rosterHead"><h2>参赛球员</h2><span id="rosterCount" class="count">${draft.length} 人 · ${sexCount(draft)}</span><div class="actions">
 ${btn('bulk','批量录入','list','btn')}${btn('add','添加球员','plus','btn')}${btn('savePlayers','保存名单','check','btn primary')}</div></div>
 <p class="rosterTip">${finished()?'已记分，本次开赛 Elo 已锁定。可到「Elo 实力榜」调整下次活动的起始分。':'可直接修改开赛 Elo，普通新球员默认 1500 分。保存新分数会重新编排未锁定的场次。'} 改名保留原赛程。</p>
 <div id="roster">${draft.map((p,i)=>`<div class="entry" data-index="${i}"><small>${String(i+1).padStart(2,'0')}</small>
 <input aria-label="球员 ${i+1} 姓名" data-field="name" value="${esc(p.name)}" maxlength="16" placeholder="姓名">
 <select aria-label="球员 ${i+1} 性别" data-field="gender">${options({M:'男',F:'女'},p.gender)}</select>
 <input type="number" aria-label="球员 ${i+1} 开赛 Elo" data-field="rating" title="开赛 Elo" inputmode="numeric" step="1" value="${p.rating??''}" ${finished()&&player(p.id)?'disabled':''}>
 ${ib('remove','bin',i,'删除球员')}</div>`).join('')}</div>
 <div class="rowEnd">${btn('discard','还原名单','undo','plain')}${btn('add','添加球员','plus','btn')}${btn('savePlayers','保存名单','check','btn primary')}</div>`
 $('roster').oninput=e=>{
   const t=e.target,k=t.dataset.field
   if(!k)return
   const item=draft[Number(t.closest('.entry').dataset.index)]
   item[k]=k==='rating'?(t.value===''?null:+t.value):t.value
   if(k==='rating'&&!player(item.id))item.manual=true
   $('rosterCount').textContent=draft.length+' 人 · '+sexCount(draft)
 }
}
function bulk(){
 dialog('批量录入球员',`<p class="tip">可直接粘贴完整的「Elo 明细 CSV」或 Excel 表格，保留以往群赛成绩。也可每行填写姓名、性别、Elo，用空格或逗号分隔。只粘贴这三列会保留本机同名战绩，无法带入其他设备的历史。</p>
 <textarea id="batch" rows="8" placeholder="王林 男 1580&#10;陈琪 女 1620&#10;阿杰 男 1500&#10;小羽 女 1500"></textarea>
 <label class="newRound"><input id="replace" type="checkbox" checked>替换编辑中的名单</label>`,btn('priorOnly','只补战绩','','btn push')+foot('parse','填入名单','check'))
}
function priorFromRoster(players){
 const rows=players.filter(p=>p.pendingPrior?.name===p.name.trim()).map(p=>p.pendingPrior)
 return mergePrior(state.priorResults,normalizePrior(rows))
}
function parseBatch(){
 const known=tally(state)
 const items=parseRosterTable($('batch').value).map(({name,sex,value,prior})=>{
   const existing=known.get(name)||recordFor({name})
   const g=sex??existing?.gender??'男',v=value??existing?.rating??1500
   return {...newPlayer(name,['男','M'].includes(g.toUpperCase())?'M':'F',v),manual:value!==undefined,...prior?{pendingPrior:prior}:{}}
 })
 const list=($('replace').checked?[]:draft).concat(items)
 if(list.length>64)return error('最多支持 64 人。')
 draft=list;dismiss();roster();say('已填入名单，核对后请保存')
}
Object.assign(handlers,{
 edit:editMatch,editPreview,smart,smartPreview,
 apply:()=>commit(preview,'排阵已应用，可点撤销恢复',true),
 settings:settingsForm,ratingSetup,saveRatingSetup,
 saveSettings:()=>updateEvent(tab==='players'?validateRoster():state.players,getSettings()),
 bulk,parse:parseBatch,priorOnly:()=>previewPrior(parseRosterTable($('batch').value).flatMap(p=>p.prior?[p.prior]:[])),add:()=>{
   if(draft.length>=64)return say('最多支持 64 人')
   draft.push(newPlayer());roster();$('roster').lastElementChild.querySelector('input').focus()
 },
 remove:i=>{draft.splice(+i,1);roster()},
 discard:()=>{draft=null;roster()},
 savePlayers:()=>{
   const players=validateRoster()
   if(plan(players.length,state.settings).error)return settingsForm()
   updateEvent(players,state.settings)
 }
})
