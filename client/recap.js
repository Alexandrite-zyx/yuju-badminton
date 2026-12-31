icons.pulse='<path d="M3 4v16h18M6 13l4-4 4 3 6-7m-5 0h5v5"/>'
const rcEvent=key=>key==='now'?state:state.history[Number(key)]
const rcNum=(v,digits=1)=>v==null?'—':v.toFixed(digits)
const rcPct=v=>v==null?'—':rcNum(100*v)+'%'
const rcDelta=(v,digits=2)=>{
 if(v==null)return '—'
 const rounded=Number(v.toFixed(digits))
 return (rounded>0?'+':'')+rcNum(rounded,digits)
}
const rcRatio=(w,n)=>n?w+' / '+n:'—'
const rcLevel=x=>x==null?'—':rcNum(x)+'%'
const rcTone=x=>x==null||Math.abs(x)<.005?'neutral':hue(x)
const rcNumber=(v,unit)=>v==null?'—':v+' '+unit
const rcStage=r=>r.complete?'已完赛':r.done?'阶段统计':'赛前预览'
const rcTabs={result:'综合表现',load:'难度与休息',clutch:'关键场次',plan:'完整赛程'}
const rcFields={
 result:['rank','record','rate','difficulty','expected','surplus','diff','delta'],
 load:['difficulty','oppAvg','mateAvg','expectedRate','mates','opponents','maxRun','minRest'],
 clutch:['closeGames','upsets','streak','avgDiff','pointRate','points','against'],
 plan:['difficulty','expected','expectedRate','oppAvg','mateAvg','mates','opponents','maxRun','minRest']
}
const rcHead={rank:'名次',record:'胜 / 负',rate:'胜率',difficulty:'赛程难度',expected:'预期胜场',surplus:'超出预期',diff:'净胜分',delta:'Elo 变化',night:'表现分',live:'长期分',oppAvg:'对手均分',mateAvg:'搭档均分',expectedRate:'预计胜率',mates:'搭档人数',opponents:'对手人数',maxRun:'最长连打',minRest:'最短休息',closeGames:'胶着胜 / 场',upsets:'逆势胜 / 场',streak:'最长连胜',avgDiff:'场均净胜',pointRate:'得分占比',points:'得分',against:'失分'}
const rcDefault=section=>section==='result'?'rank':section==='clutch'?'closeGames':'difficulty'
const rcMenus=new Map()
function rcRules(report){
 return `<details class="rcRules"><summary>${icon('info',16)}如何理解赛程难度和超出预期</summary>
 <p><b>赛程难度</b>　把每位球员换成同一位基准球员（全员开赛 Elo 平均 ${rcNum(report.baseline)} 分），保留当场搭档和对手。用对方的预计胜率取平均。50% 表示势均力敌，越高越难。搭档强可以抵消一部分对手的优势。</p>
 <p><b>预期胜场</b>　换回球员本人的开赛 Elo。将每一场本队的预计胜率加起来。例如两场胜率分别为 60% 和 50%，预期就是 1.10 胜。赢了 2 场即超出预期 0.90 场。</p>
 <p>两队均分为各自全队开赛 Elo 的平均值。3v3 轮换按每队 4 人计，每场搭档均分按本人以外的队员计算。本队胜率 = 1 ÷ (1 + 10<sup>（对方均分 − 本队均分）÷ 400</sup>)。难度和预期都使用开赛分。</p>
 <p><b>${report.rule}</b>　${report.joint?'综合已记分比赛的搭档、对手和胜负，估算每个人的表现分。表现分与开赛分的差额按更新比例折算，统一取整后计入长期分。':'按赛程顺序逐场更新 Elo。'}分差不影响评分。分数变化和超出预期的排序可能不同。</p>
 <p><b>胶着场</b>　终场分差不超过 2 分。<b>逆势胜</b>　开赛胜率不高于 45% 仍然获胜。分母分别为符合条件的场次。得分占比按本队得分除以双方总分计算。</p>
 <p>成绩只统计已记分的场次，未记分的比赛会中断连胜和连打统计。「完整赛程」按所有已排场次估算。最短休息按计划开赛时间与上场预计结束时间计算。比赛成绩由队员共同取得，场次较少时请结合逐场数据判断。</p></details>`
}
function rcHighlights(r,key){
 const completed=r.done>0
 const all=completed?r.rows.filter(p=>p.played):r.rows
 const val=(p,k)=>(completed?p:p.plan)[k]
 const leading=k=>{
  const best=Math.max(...all.map(p=>val(p,k)))
  return all.filter(p=>Math.abs(val(p,k)-best)<1e-8)
 }
 const namesOf=xs=>xs.length===all.length?'全部相同':xs.length>2?esc(xs[0].name)+'等 '+xs.length+' 人':xs.map(p=>esc(p.name)).join('、')
 const top=leading('difficulty'),hard=top[0],metric=completed?hard:hard.plan
 const card=(ic,title,main,value,foot,id='')=>`<${id?'button':'div'} class="rcHighlight" ${id?'type="button" data-action="rcPlayer" data-id="'+key+'/'+id+'"':''}>
 <span class="rcSmall">${icon(ic,17)}${title}</span><div><strong>${main}</strong><b>${value}</b></div><small>${foot}</small></${id?'button':'div'}>`
 const first=card('pulse',completed?'赛程难度最高':'预计赛程难度最高',namesOf(top),rcLevel(metric.difficulty),
 top.length===1?'对手均分 '+rcNum(metric.oppAvg)+' · 搭档均分 '+rcNum(metric.mateAvg):'以相同的基准实力比较赛程',top.length===1?hard.id:'')
 if(!completed){
  const longest=Math.max(...r.rows.map(p=>p.plan.maxRun))
  const lowest=Math.min(...r.rows.map(p=>p.plan.mates))
  return first+card('racket','每人安排',metric.count+' 场',r.total+' 场合计','每人至少搭档 '+lowest+' 人')+
   card('coffee','最长连续上场',longest+' 场','','按已排轮次计算，记分后可复盘实际表现')
 }
 const ahead=leading('surplus'),best=ahead[0]
 const second=best.surplus>=.005?card('spark','超出预期最多',namesOf(ahead),rcDelta(best.surplus)+' 胜',
  ahead.length===1?'实际 '+best.win+' 胜 · 预期 '+rcNum(best.expected,2)+' 胜':'按实际胜场减预期胜场计算',ahead.length===1?best.id:''):
  card('spark','胜场表现','符合预期','','所有人的实际胜场都接近预期')
 return first+second+card('score','关键场次','胶着 '+r.close+' 场','逆势胜 '+r.upsets+' 场','已记分 '+r.done+' 场 · 场均分差 '+rcNum(r.avgMargin)+' 分')
}
function rcMeter(v){
 if(v==null)return '—'
 const high=v>=50,w=Math.min(Math.abs(v-50)*2.5,50)
 return `<span class="rcMeter"><span>${rcLevel(v)}</span><span class="rcScale" aria-hidden="true"><i style="left:${high?50:50-w}%;width:${w}%" class="${high?'rcHigh':'rcLow'}"></i></span></span>`
}
function rcCell(p,k){
 switch(k){
  case 'rank':return `<b class="place p${p.rank}">${p.rank}</b>`
  case 'record':return p.win+' / '+p.loss
  case 'difficulty':return rcMeter(p.difficulty)
  case 'expected':return rcNum(p.expected,2)
  case 'surplus':return `<b class="${rcTone(p.surplus)}">${rcDelta(p.surplus)}</b>`
  case 'diff':case 'delta':return `<span class="${hue(p[k])}">${signed(p[k])}</span>`
  case 'rate':case 'pointRate':case 'expectedRate':return rcPct(p[k])
  case 'closeGames':return rcRatio(p.closeWins,p.closeGames)
  case 'upsets':return rcRatio(p.upsets,p.underdogs)
  case 'maxRun':return p.maxRun+' 场'
  case 'minRest':return rcNumber(p.minRest,'分钟')
  case 'avgDiff':return (p.avgDiff>0?'+':'')+rcNum(p.avgDiff)
  case 'oppAvg':case 'mateAvg':case 'night':return rcNum(p[k])
  default:return p[k]
 }
}
function rcGrid(r,key){
 const {section,sort,asc}=rcMenus.get(key)
 const forecast=section==='plan',cols=section==='result'&&r.joint?[...rcFields.result,'night','live']:rcFields[section]
 const value=p=>forecast?p.plan:p
 const sortValue=p=>!forecast&&!p.played?null:value(p)[{closeGames:'closeWins',record:'win'}[sort]||sort]
 const rows=r.rows.slice().sort((a,b)=>{
  const x=sortValue(a),y=sortValue(b)
  if(x==null||y==null)return Number(x==null)-Number(y==null)
  return (asc?1:-1)*(x-y)
 })
 const tips={
  result:r.rule+'。超出预期 = 实际胜场 − 预期胜场。'+(r.joint?'Elo 变化为长期分减去开赛分。':'正数表示赢得比开赛 Elo 预测的更多。'),
  load:'难度越高，代表同一位基准球员遇到的挑战越大。休息时间按场次计划估算。',
  clutch:'胶着场的分差不超过 2 分。逆势场的开赛胜率不超过 45%。分子是胜场数，分母是这类比赛的场数。',
  plan:'包含所有已排场次。赛程难度以全员平均 Elo 作比较基准，预计胜率使用本人开赛分。'
 }
 return `<div class="rcBar"><div class="rcTabs">${Object.entries(rcTabs).filter(([k])=>r.done||k==='plan').map(([k,title])=>`<button type="button" data-action="rcSection" data-id="${key}/${k}" aria-pressed="${k===section}">${title}</button>`).join('')}</div>
 <span>${forecast?'全部 '+r.total+' 场':'已记分 '+r.done+' / '+r.total+' 场'}</span></div>
 <p class="rcNote">${tips[section]}</p>
 <div class="rcScroll"><table class="rcTable"><thead><tr><th scope="col">球员</th>${cols.map(k=>`<th scope="col" aria-sort="${k===sort?asc?'ascending':'descending':'none'}"><button type="button" data-action="rcSort" data-id="${key}/${k}">${rcHead[k]}<i>${sort===k?asc?'↑':'↓':'↕'}</i></button></th>`).join('')}</tr></thead><tbody>
 ${rows.map(p=>`<tr><td><button class="rcName" data-action="rcPlayer" data-id="${key}/${p.id}"><b>${esc(p.name)}</b><span aria-hidden="true">›</span></button></td>${cols.map(k=>`<td>${!forecast&&!p.played?'—':rcCell(value(p),k)}</td>`).join('')}</tr>`).join('')}
 </tbody></table></div><p class="rcLegend">点击姓名查看逐场分析，点击列名排序。难度条中线为 50%，每侧最多显示 20 个百分点。${forecast?'':'「—」表示暂无对应场次。'}</p>`
}
function rcPanel(key='now',reset=true){
 const data=rcEvent(key),r=eventRecap(data),archive=key!=='now'
 if(reset||!rcMenus.has(key)){
  const section=r.done?'result':'plan'
  rcMenus.set(key,{section,sort:rcDefault(section),asc:!!r.done})
 }
 const scope=!r.done?'还没有比分。先看看完整赛程的难度，录入比分后将自动生成比赛分析。':
  !r.complete?'本次尚有 '+(r.total-r.done)+' 场未记分。当前只统计已记分的比赛，各人场数可能不同。':''
 return `<div class="rcShell">
 <div class="rcTitle"><h2>${archive?esc(data.settings.title):'赛后复盘'}</h2><span class="rcStage">${rcStage(r)}</span>
 <div class="rcActions">${r.done?btn('rcCSV','导出 CSV','download','btn',key)+btn('rcImage','复盘长图','photo','btn primary',key):archive?'':btn('all','录入比分','score','btn primary')}</div></div>
 ${scope?`<p class="rcScope">${scope}</p>`:''}
 <div class="rcHighlights">${rcHighlights(r,key)}</div>
 ${rcRules(r)}
 <div class="rcTableBox" id="rcBox-${key}">${rcGrid(r,key)}</div></div>`
}
function rcArchive(key,reset=true){
 dialog('历史活动 · 赛后复盘',rcPanel(key,reset),btn('pastStandings','返回历史排名','list','btn',key),true)
 $('modal').className='wide rcWide'
}
function rcReturn(key){
 if(key==='now')dismiss()
 else rcArchive(key,false)
}
function rcSwitch(id,byColumn){
 const [key,k]=id.split('/'),view=rcMenus.get(key)
 if(byColumn){
   view.asc=view.sort===k?!view.asc:k==='rank'||k==='minRest'
   view.sort=k
 }else{
   view.section=k;view.sort=rcDefault(k);view.asc=view.sort==='rank'
 }
 const box=$('rcBox-'+key),left=box.querySelector('.rcScroll').scrollLeft
 box.innerHTML=rcGrid(eventRecap(rcEvent(key)),key)
 if(byColumn)box.querySelector('.rcScroll').scrollLeft=left
}
Object.assign(handlers,{
 rcSort:id=>rcSwitch(id,true),rcSection:id=>rcSwitch(id,false),rcArchive:key=>rcArchive(key),rcReturn
})
