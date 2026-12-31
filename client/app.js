const key=storageKey
let sheet,opening
let stored=true, state, tab='schedule', current=0, order='win', undoState=null, draft=null, timer, preview=null, afterConfirm
function readData(){
  try{
    const data=localStorage.getItem(key)
    if(data)return checkState({history:[],overrides:{},book:[],...JSON.parse(data)})
  }catch(e){stored=false}
  return validate({players:defaultRoster(),settings:copy(initial),matches:copy(openingDraw),priorResults:[],book:[],history:[],overrides:{}})
}
function save(){
  try{localStorage.setItem(key,JSON.stringify(state));stored=true}catch(e){stored=false}
}
function say(text){
  clearTimeout(timer)
  $('notice').textContent=text
  $('notice').className='show'
  timer=setTimeout(()=>$('notice').className='',2900)
}
const player=id=>state.players.find(p=>p.id===id)
const findMatch=id=>state.matches.find(m=>mid(m)===id)
const finished=()=>state.matches.filter(m=>m.score).length
const names=(ids,sep=' / ',players=state.players)=>ids.map(id=>players.find(p=>p.id===id)?.name).join(sep)
function btn(action,label,ic='',cls='',id='',hint=''){
  return `<button type="button" data-action="${action}" data-id="${esc(id)}" class="${cls}" ${hint?'title="'+esc(hint)+'" aria-label="'+esc(hint)+'"':''}>${ic?icon(ic):''}${label?'<span>'+label+'</span>':''}</button>`
}
const ib=(act,ic,id,hint,cls='')=>btn(act,'',ic,'ib '+cls,id,hint)
const selected=(x,y)=>x===y?'selected':''
const options=(o,v)=>Object.entries(o).map(([id,name])=>`<option value="${esc(id)}" ${selected(String(v),id)}>${esc(name)}</option>`).join('')
icons.chart='<path d="M4 3v17h17M8 15v-3m5 3V8m5 7V4"/>'
const tabs={schedule:['赛程对阵','calendar'],players:['参赛球员','users'],strength:['Elo 实力榜','chart'],rank:['本次排名','trophy'],recap:['赛后复盘','pulse']}
const sexCount=ps=>ps.filter(p=>p.gender==='M').length+' 男 · '+ps.filter(p=>p.gender==='F').length+' 女'
function render(){
 sheet=elo(state)
 opening=openingRatings(state.players)
 const {settings:s,players:ps,matches}=state
 const pl=plan(ps.length,s), done=finished(),total=matches.length
 current=Math.max(0,Math.min(current,pl.rounds-1))
 $('nav').innerHTML=Object.entries(tabs).map(([k,[t,ic]])=>btn('tab',t,ic,k===tab?'active':'',k)).join('')
 $('tools').innerHTML=btn('export','导出','export','btn compact','','导出与备份')+btn('settings','活动设置','settings','btn compact','','活动设置')+btn('launch','发起活动','plus','btn primary')
 const meta=[['clock',(pl.overrun?'预约 ':'')+s.start+' – '+time(s,s.duration)],['users',ps.length+' 人 <em>（'+sexCount(ps)+'）</em>'],['court',courtLabel(s)],['racket','每人 '+pl.games+' 场']]
 $('summary').innerHTML=`<div class="hero-title"><h1>${esc(s.title)}</h1><span class="status" id="eventStatus">${liveHeading(liveProgress(state,Date.now(),pl))}</span></div>
 <div class="meta">${meta.map(([ic,t])=>`<span>${icon(ic,18)}${t}</span>`).join('')}</div>
 <div class="progress"><span>比赛进度</span><div class="track"><div style="width:${done/total*100}%"></div></div><span><b>${done}</b> / ${total} 场</span>${s.date?'<span class="eventDate">'+esc(s.date)+'</span>':''}</div>`
 $('footer').innerHTML=`<div>${icon(stored?'saved':'info',16)}${stored?'已保存至本机':'无法保存，请导出备份'}</div><div>${btn('history','历史活动','clock','plain')}${btn('help','排阵说明','info','plain')}</div>`
 if(tab==='schedule')schedule()
 if(tab==='players')roster()
 if(tab==='strength')strengthTable()
 if(tab==='rank')leaderboard()
 if(tab==='recap')$('screen').innerHTML=rcPanel()
}
function avatar(p){
 let i=state.players.findIndex(a=>a.id===p.id)
 const color=p.gender==='F'?['peach','pink','lilac','peach'][(i+1)%4]:['mint','sky','sand','lilac','ice','sky','mint','sand'][i%8]
 return `<span class="avatar ${color}" aria-hidden="true">${esc(/^球员\d{2}$/.test(p.name)?p.name.slice(-2):Array.from(p.name)[0].toUpperCase())}</span>`
}
function person(id,small=false,points=opening.get(id)){
 const p=player(id)
 return `<button class="person" data-action="personal" data-id="${id}" title="查看${esc(p.name)}的赛程">${avatar(p)}<span><strong>${esc(p.name)}</strong>${small?'':`<small>Elo ${points}</small>`}</span></button>`
}
function card(m){
 const id=mid(m),type=gameType(m),sc=m.score
 const info=sheet.log.get(id),joint=isJoint(state.settings)
 const move=joint?Number(info.move.toFixed(1)):info.move
 const a=teamMean(m.a,opening),b=teamMean(m.b,opening),fmt=x=>Number(x.toFixed(1))
 const p=Math.round(100*odds(a,b))
 return `<article class="courtCard ${m.a.length>2?'trioCard':''}">
 <div class="cardTop">${icon('court',21)}<h3>${m.c+1} 号场</h3><span class="tag ${type==='混双'?'mix':''}">${type}</span>
 <div class="actions">${sc?`<span class="scored">${icon('check',15)}已结束</span>`:ib('lock',m.lock?'lock':'unlock',id,m.lock?'解锁本场':'锁定本场',m.lock?'locked':'')+ib('edit','edit',id,'修改对阵')}</div></div>
 <div class="teams">${[m.a,m.b].map(team=>'<div class="team">'+team.map(pid=>person(pid)).join('')+'</div>').join(sc?`<div class="scoreline"><b class="${sc[0]>sc[1]?'win':''}">${sc[0]}</b> : <b class="${sc[1]>sc[0]?'win':''}">${sc[1]}</b></div>`:'<span class="vs">VS</span>')}</div>
 <div class="compare">${sc?`<b class="${hue(move)}">${signed(move)}</b><span>${joint?'本场每人分摊':'每人 Elo 变化'}</span><b class="${hue(-move)}">${signed(-move)}</b>`:`<span>均分 ${fmt(a)}</span><strong title="按两队平均 Elo 估算的胜率">${p}% <i>·</i> ${100-p}%</strong><span>均分 ${fmt(b)}</span>`}</div>
 ${m.a.length===4?'<p class="trioHelp">首发前三人。总分每增加 4 分，两队各换 1 人。第 4 人先上，按 1、2、3、4 的顺序轮休。</p>':''}
 ${btn('score',sc?'修改比分':'录入比分',sc?'edit':'score','btn scoreBtn '+(sc?'replay':''),id)}</article>`
}
function courtBreakdown(s,pl,matches,open=false){
 const rows=range(pl.rounds).map(()=>[])
 for(const m of matches)rows[m.r].push(m.c)
 const active=rows.filter((ms,r)=>ms.length===pl.slots[r].courts).length
 const usage=range(s.courts).map(c=>matches.filter(m=>m.c===c).length)
 const summary=usage.every(x=>x===usage[0])?'每片 '+usage[0]+' 场':'各场地使用次数'
 const ranges=segments(s).map((p,i)=>{
  const rounds=range(pl.rounds).filter(r=>pl.slots[r].offset>=p.from&&pl.slots[r].offset<p.to+(p.to===s.duration?(s.flex||0):0))
  const used=rounds.reduce((v,r)=>v+rows[r].length,0)
  const full=rounds.filter(r=>rows[r].length===p.courts).length
  const label=time(s,p.from)+'–'+time(s,p.to).replace(time(s,p.from).startsWith('次日')?'次日 ':'','')
  return `<div><b>${label} · ${p.courts} 片</b><span>${rounds.length?used+' 场 · '+full+'/'+rounds.length+' 轮满场':'此段未排比赛'}</span></div>`
 }).join('')
 const slots=pl.slots.reduce((a,t)=>a+t.courts,0)
 const detail=pl.triples?'3v3 采用独立轮次，非满场时轮换使用场地。':
   matches.length*4/pl.games+' 人 × 每人 '+pl.games+' 场 ÷ 4 = '+matches.length+' 场双打。'
 const spare=slots-matches.length
 return `<details class="courtBreak" ${open?'open':''}><summary>${icon('court',16)}场地使用 <strong>${active}/${pl.rounds} 轮满场 · ${summary}</strong></summary>
 <div class="courtStats">${ranges}</div><div class="courtTotals">${usage.map((x,c)=>'<span>'+(c+1)+' 号场 <b>'+x+' 场</b></span>').join('')}</div>
 ${spare?'<p>'+detail+'按预约片数，这 '+pl.rounds+' 轮共有 '+slots+' 个场位，空出 '+spare+' 个。空场可自由练习。</p>':''}</details>`
}
function schedule(){
 const pl=plan(state.players.length,state.settings), games=state.matches.filter(m=>m.r===current),playing=new Set(games.flatMap(ids)),rest=state.players.filter(p=>!playing.has(p.id))
 const s=state.settings,left=remainingMinutes(s,pl)
 const finishedAll=finished()===state.matches.length
 const available=pl.slots[current].courts,unused=range(available).filter(c=>!games.some(m=>m.c===c)).map(c=>c+1)
 const occupancy=unused.length?unused.join('、')+' 号场空闲，可自由练习':'本轮 '+available+' 片场地全部使用'
 const progress=liveProgress(state,Date.now(),pl)
 const timing=`<div class="nowTime">${icon('clock',17)}<strong>第 ${current+1} 轮 · 计划 ${slotLabel(current,s,pl)}</strong>
 <span>${games.length?'单场':'休息'} ${pl.slots[current].play} 分钟${current+1<pl.rounds?' · 下轮计划 '+roundTime(current+1,s,pl)+' 开始':''}</span>
 ${!finishedAll?btn('planTime',left>=5&&!hasPace(s)?'查看加场方案':'调整时间','settings','plain'):''}</div>`
 const rounds=range(pl.rounds).map(r=>{
   const ms=state.matches.filter(m=>m.r===r)
   return `<button data-action="round" data-id="${r}" class="round ${current===r?'selected':''}" aria-pressed="${r===current}"><strong>第 ${r+1} 轮${pl.triples?.[r]?' · 3v3':''}${ms.length&&ms.every(m=>m.score)?icon('check',15):''}</strong><small>${roundTime(r,s,pl)}${ms.length?' · '+ms.length+'/'+pl.slots[r].courts+' 片':' · 休息'}</small></button>`
 }).join('')
 $('screen').innerHTML=`<div class="sectionTitle"><h2>比赛轮次</h2><span class="count">共 ${pl.rounds} 轮</span><button class="policy" data-action="smart">${preferenceLabel(state.settings)}</button>
 <div class="actions">${undoState?ib('undo','undo','','撤销上次排阵'):''}${btn('all','全部赛程','list','btn')}${finished()===state.matches.length?btn('tab','赛后复盘','pulse','btn primary','recap'):btn('smart','智能重排','spark','btn primary')}</div></div>
 ${periodSummary(state.settings)}
 ${pl.triples?'<div class="trioPlan">'+tripleSummary(state,pl).slice(4)+'</div>':''}
 <div class="rounds" id="rounds">${rounds}</div>
 ${pl.overrun?`<span class="lateNotice">预约至 ${time(s,s.duration)} · 预计 ${time(s,pl.minutes)} 结束，比预约晚 ${pl.overrun} 分钟。${!finishedAll?'请确认场地可用。':''}</span>`:''}
 <div id="liveClock" role="region" aria-label="实时进度">${livePanel(progress)}</div>${timing}
 <div class="courtBrief"><span>${occupancy}</span>${courtBreakdown(s,pl,state.matches)}</div>
 ${games.length?`<div class="cards">${games.map(card).join('')}</div>`:'<div class="hint">本轮全员休息。请选择下一轮查看对阵。</div>'}
 <div class="bench"><div class="benchTitle">${icon('coffee',20)}本轮休息 <small>${rest.length} 人</small></div><div class="benchPlayers">${rest.length?rest.map(p=>person(p.id,true)).join(''):'全员上场'}</div></div>
 <p class="freezeNote">${icon('lock',15)}本次排阵固定使用开赛 Elo，记分不改变赛程。</p>`
 const el=$('rounds'),focus=el.querySelector('.selected')
 el.scrollLeft=focus.offsetLeft-(el.clientWidth-focus.offsetWidth)/2
}
function leaderboard(){
 const rows=ranking(state,order)
 $('screen').innerHTML=`<div class="sectionTitle"><h2>个人排名</h2><div class="actions"><label class="inline">排序方式<select id="order">${options(orders,order)}</select></label></div></div>
 <div class="tablewrap"><table><thead><tr><th>排名</th><th>球员</th><th>已赛</th><th>胜场</th><th>负场</th><th>胜率</th><th>得分</th><th>失分</th><th>净胜分</th></tr></thead>
 <tbody>${rows.map(p=>`<tr><td><b class="place p${p.rank}">${p.rank}</b></td><td>${person(p.id,true)}</td><td>${p.played}</td><td>${p.win}</td><td>${p.loss}</td><td>${p.played?(p.rate*100).toFixed(1)+'%':'—'}</td><td>${p.points}</td><td>${p.against}</td><td class="${p.diff>0?'win':''}">${p.diff>0?'+':''}${p.diff}</td></tr>`).join('')}</tbody></table></div>
 <p class="caption">${finished()?'已计入 '+finished()+' 场比赛。':'录入比分后自动排名。'}按${[...new Set([orders[order],'胜场','净胜分','总得分'])].join('、')}从高到低排序，相同则并列。未出场球员暂不排名。</p>`
 $('order').onchange=e=>{order=e.target.value;leaderboard()}
}
function dialog(title,body,foot='',wide=false){
 const el=$('modal')
 el.className=wide?'wide':''
 el.innerHTML=`<div class="dialogHead"><h2 id="modalTitle">${esc(title)}</h2>${ib('close','x','','关闭')}</div><div class="dialogBody">${body}<div id="error" role="alert"></div></div>${foot?'<div class="dialogFoot">'+foot+'</div>':''}`
 if(!el.open)el.showModal()
 el.querySelector('.dialogBody').scrollTop=0
}
function dismiss(){ $('modal').close() }
function error(message){
 if($('modal').open){
  $('error').textContent=message
  $('error').scrollIntoView({block:'nearest'})
 }else say(message)
}
const foot=(action,text,ic='',id='')=>btn('close','取消','','btn')+btn(action,text,ic,'btn primary',id)
function ask(title,text,action,ok='确认'){
 afterConfirm=action
 dialog(title,`<p class="ask">${esc(text)}</p>`,foot('confirm',ok))
}
function commit(data,message,canUndo=false,requireSave=false){
 if(!Object.hasOwn(data,'priorResults'))data.priorResults=state.priorResults||[]
 if(!Object.hasOwn(data,'book'))data.book=state.book||[]
 if(!Object.hasOwn(data,'history'))data.history=state.history||[]
 if(!Object.hasOwn(data,'overrides'))data.overrides=state.overrides||{}
 validate(data)
 if(requireSave){
   try{localStorage.setItem(key,JSON.stringify(data));stored=true}
   catch{return error('本机存储空间不足，未保存。请先备份。')}
 }
 undoState=canUndo?state:null
 state=data
 if(!requireSave)save()
 dismiss();render();say(message)
}
function toTab(k){
 if(tab==='players'&&draft&&JSON.stringify(draft)!==JSON.stringify(state.players)){
   ask('球员名单尚未保存','离开将丢弃刚才对名单的修改。',()=>{draft=null;toTab(k)},'放弃修改')
   return
 }
 tab=k;draft=null;render();window.scrollTo(0,0)
}
const scorePresets=[21,15,10]
function scoreForm(id){
 const m=findMatch(id)
 dialog(`第 ${m.r+1} 轮 · ${m.c+1} 号场 · ${gameType(m)}`,`<div class="scoreForm">${[m.a,m.b].map((team,i)=>`<div class="scoreSide"><strong>${esc(names(team))}</strong>
 <input type="number" aria-label="${i?'右':'左'}队比分" id="score${i}" inputmode="numeric" min="0" max="999" placeholder="0" value="${m.score?.[i]??''}">
 <div class="scorePresets" role="group" aria-label="${i?'右':'左'}队快捷填分">${scorePresets.map(n=>`<button type="button" id="preset-${i}-${n}" data-action="setScore" data-id="${i}-${n}" aria-label="${i?'右':'左'}队 ${n} 分" aria-controls="score${i}" aria-pressed="false">${n}</button>`).join('')}</div>
 <div>${ib('decrement','minus',i,'减 1 分')}${ib('increment','plus',i,'加 1 分')}</div></div>`).join('<strong class="colon">:</strong>')}</div><div id="outcome" class="hint"></div><p class="caption">${isJoint(state.settings)?ratingLabel(state.settings)+'。保存后结合全部比分重算，其他球员的长期分也可能变化。':'经典 Elo 按赛前两队均分逐场更新。'}保存后锁定本场，已排好的其他对阵不变。</p>`,
 (m.score?btn('unscore','清除比分','','plain danger push',id):'')+foot('scoreSave','保存比分','check',id))
 function refreshScores(){
  for(const i of [0,1])for(const n of scorePresets){
   $('preset-'+i+'-'+n).ariaPressed=String($('score'+i).valueAsNumber===n)
  }
  $('error').textContent=''
  forecast(m)
 }
 for(const i of [0,1])$('score'+i).oninput=refreshScores
 refreshScores()
 if(!window.matchMedia?.('(pointer: coarse)').matches)$('score0').select()
}
function changeScore(id,clear=false){
 const next=copy(state), m=next.matches.find(x=>mid(x)===id)
 if(clear){delete m.score;delete m.finishedAt}
 else{
  const sc=[0,1].map(i=>$('score'+i).valueAsNumber)
  if(!sc.every(x=>num(x,0,999)))return error('请填写双方得分，使用 0 至 999 的整数。')
  if(sc[0]===sc[1])return error('比分不能相同，请填入决胜后的比分。')
  if(!m.score)m.finishedAt=Date.now()
  m.score=sc
 }
 current=m.r
 const complete=!clear&&finished()<next.matches.length&&next.matches.every(x=>x.score)
 if(complete)tab='recap'
 commit(next,complete?'全部比分已保存，赛后复盘已生成':clear?'已清除比分，Elo 已重算':'本次排名和 Elo 已更新')
 if(complete)window.scrollTo(0,0)
}
function listGames(filter=''){
 const pl=plan(state.players.length,state.settings)
 const list=state.matches.filter(m=>!filter||ids(m).includes(filter))
 const data=filter?ranking(state).find(p=>p.id===filter):null
 $('gamesList').innerHTML=(data?`<p class="hint">共 ${list.length} 场 · 已赛 ${data.played} 场 · ${data.win} 胜 ${data.loss} 负 · 净胜 ${data.diff} 分<br>最新 Elo ${sheet.pts.get(filter)}　${btn('detail','查看实力记录','chart','plain',filter)}</p>`:'')+list.map(m=>`<button class="fixture" data-action="score" data-id="${mid(m)}">
 <span class="fixtureHead">第 ${m.r+1} 轮 · ${hasPace(state.settings)||state.settings.flex?slotLabel(m.r,state.settings,pl):roundTime(m.r,state.settings,pl)} · ${m.c+1} 号场 · ${gameType(m)} ${required(m)?icon('lock',14):''}</span>
 <span class="fixtureData"><b>${esc(names(m.a))}</b><strong>${m.score?.join(' : ')||'VS'}</strong><b>${esc(names(m.b))}</b></span></button>`).join('')
}
function overview(filter=''){
 dialog('全部赛程',`<div class="listFilter"><select id="filter" aria-label="按球员筛选"><option value="">全部球员</option>${options(Object.fromEntries(state.players.map(p=>[p.id,p.name])),filter)}</select><span>点选比赛可记分</span></div><div id="gamesList"></div>`,'',true)
 listGames(filter)
 $('filter').onchange=e=>listGames(e.target.value)
}
function help(){
 const s=state.settings,pl=plan(state.players.length,s),a=stats(state)
 dialog('排阵说明',`<div class="help"><h3>本次安排 · ${preferenceLabel(s)}</h3><p>${paceSummary(s,pl)}。共 ${pl.rounds} 轮、${pl.total} 场，每人 ${pl.games} 场，预计 ${time(s,pl.minutes)} 结束。</p>
 ${periodSummary(s)}
 <h3>实时进度怎么看</h3><p>赛程页按设备的本地日期和时间自动更新。每轮以最后一场保存比分的时间为准，结合最近几轮用时推算完赛时间。预计超过场地时段或允许延后的上限时，会提示加速。实际开打有偏差时可在「详情与校准」中修正。提示不会改动对阵、比赛时长或 Elo。</p>
 <h3>如何保证公平</h3><p>每轮每人最多上场一次，所有人总场数相等。近分对抗优先安排实力相近的四个人，再缩小两队均分差，尽量轮换搭档、分散休息。性别不影响 Elo。勾选混双优先后，尽量让双方的男女组合一致，人数或锁定阵容受限时可能有自由双打。</p>
 <p>${drawDetails(state,pl)}<br>连打达到上限后至少休息一轮。两个时段的开赛时间若相隔至少两个完整轮次，也视为休息过一轮。</p>
 <p>双方均分平均相差 ${a.diff} 分，四人最高分与最低分平均相差 ${a.spread} 分，搭档重复 ${a.rep} 次。</p>
 <h3>开赛 Elo 和最新 Elo</h3><p>赛程卡片和智能重排始终按本次开赛分计算。记分、改分和清除比分只影响成绩及实时实力榜，不改变轮次、搭档、对手或场地。下一次发起活动时才会使用更新后的分数。</p>
 <h3>如何改阵</h3><p>点场地右上角的编辑图标调整四名球员。选择同场球员可互换位置，选择其他球员后系统会重新安排余下比赛。已记分和上锁的比赛不会改变。</p>
 <h3>为什么有的轮次会空场？</h3><p>每轮显示实际用场数和可用场地数。每场双打需要 4 人，全员等场和连打上限可能使部分场地空闲。勾选「优先用满场地」后，系统会优先让多片场地同时开打，并轮换使用空闲场地。在赛程页点「场地使用」可查看各时段用场情况。</p>
 <h3>如何多排比赛</h3><p>「每人场数」填 0，系统按设定的单场时长和轮间休息尽量多排，保证每人等场并遵守连打上限。填入具体场数时，系统会列出可选的加场方案。已锁定或记分的比赛保留原时间。</p>
 <p>「允许延后」填 0 表示不超过预约时间。填 1–30 分钟可在最后一段增加比赛，需自行确认场地可用。只有选择「单场减 1 分钟」或「其他时间安排」才会改变单场或休息时长。</p>
 <h3>女双与 3v3</h3><p>在「活动设置」中勾选「安排女双」，需至少 4 位女生参赛。3v3 为独立轮次，使用相同的单场时间。补双打模式下每人最多参加 1 场 3v3，余下球员只打双打。全员标准模式要求人数为 6 的倍数。轮换模式要求 8 的倍数，每队 4 人轮换上场。</p>
 <h3>赛后复盘</h3><p>最后一场记分后自动汇总战绩。可点击「赛后复盘」查看赛程难度、超出预期的胜场和个人逐场记录，历史活动也能复盘。</p>
 <h3>保存与分享</h3><p>数据仅保存在当前浏览器。换设备或开始新活动前，请在「导出」中备份。群内分享可选择赛程长图。</p></div>`)
}
const handlers={
 tab:toTab,round:id=>{current=+id;schedule()},all:()=>overview(),personal:overview,
 close:dismiss,confirm:()=>{dismiss();afterConfirm()},score:scoreForm,scoreSave:changeScore,
 setScore:id=>{
  const [side,points]=id.split('-').map(Number)
  if(![0,1].includes(side)||!scorePresets.includes(points))return
  const input=$('score'+side)
  input.value=points
  input.oninput()
 },
 unscore:id=>ask('清除本场比分','个人排名会重新计算，手动锁定状态将保留。',()=>changeScore(id,true),'清除'),
 lock:id=>{
  const m=findMatch(id)
  if(m.score)return
  m.lock=!m.lock;undoState=null;save();render();say(m.lock?'已锁定，智能重排会保留本场':'已解锁本场')
 },
 undo:()=>commit(undoState,'已撤销上次调整'),
 help
}
for(const [action,delta] of [['increment',1],['decrement',-1]])handlers[action]=i=>{
 const e=$('score'+i);e.value=Math.min(999,Math.max(0,(e.valueAsNumber||0)+delta));e.oninput()
}
document.addEventListener('click',e=>{
 const b=e.target.closest('button[data-action]')
 if(!b)return
 const {action,id}=b.dataset
 try{handlers[action](id)}catch(ex){error(ex.message);console.warn(ex)}
})
document.addEventListener('keydown',e=>{
 if(e.key==='Enter'&&$('modal').open&&e.target.matches('#score0,#score1')){
  e.preventDefault()
  if(e.target.id==='score0')$('score1').select()
  else $('modal').querySelector('[data-action="scoreSave"]').click()
 }
})
