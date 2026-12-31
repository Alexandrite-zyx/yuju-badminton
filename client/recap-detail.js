function rcIndividual(key,id){
 const data=rcEvent(key),r=eventRecap(data),p=r.byId.get(id)
 if(!p)throw Error('未找到该球员。')
 const played=!!p.played,ref=played?p:p.plan,personName=k=>esc(r.byId.get(k).name)
 const games=p.games.filter(g=>!played||g.scored)
 const tough=games.reduce((a,b)=>a.chance<=b.chance?a:b)
 const field=(title,value)=>`<div><small>${title}</small><b>${value}</b></div>`
 const performance=played?`<b>${p.win} 胜 ${p.loss} 负</b>，预期 ${rcNum(p.expected,2)} 胜，${Math.abs(p.surplus)<.005?'符合预期':(p.surplus>0?'多赢':'少赢')+' '+rcNum(Math.abs(p.surplus),2)+' 场'}。`:
  `全程共安排 ${p.plan.count} 场，预计获胜 ${rcNum(p.plan.expected,2)} 场。`
 const why=`第 ${tough.r+1} 轮与${tough.partners.map(personName).join("、")}搭档时，开赛胜率最低，为 ${rcPct(tough.chance)}${tough.scored?'，最终 '+tough.points+' 比 '+tough.against+(tough.won?' 获胜':' 失利'):''}。`
 const summary=`<div class="rcChooser"><select id="rcChoose" aria-label="切换复盘球员">${r.rows.map(x=>`<option value="${x.id}" ${selected(x.id,id)}>${esc(x.name)}</option>`).join('')}</select>
 <span>${played?'计入 '+p.played+' / '+p.games.length+' 场':'尚未记分 · 赛前预览'}</span></div>
 <div class="rcPersonal"><div class="rcHeroStats">
 ${field(played?'赛程难度':'预计难度',rcLevel(ref.difficulty))}
 ${field(played?'胜率':'预计胜率',rcPct(played?p.rate:ref.expectedRate))}
 ${field(played?'Elo 变化':'开赛 Elo',played?signed(p.delta):p.rating)}
 </div><p>${performance}${why}</p></div>
 ${r.joint&&played?`<h3>${r.rule}</h3>
 <div class="rcMini">${field('开赛分',p.rating)}${field('表现分',rcNum(p.night))}${field('长期分',p.live)}</div>
 <p class="rcNote">表现分与开赛分的差额按 ${r.weight}% 计入长期分。每次修改比分，都会重新估算整场活动的表现。</p>`:''}
 <h3>搭档、对手与休息</h3>
 <div class="rcMini">
 ${field('搭档均分',rcNum(ref.mateAvg))}${field('对手均分',rcNum(ref.oppAvg))}${field('本人预计胜率',rcPct(ref.expectedRate))}
 ${field('搭档 / 对手',ref.mates+' / '+ref.opponents+' 人')}${field('最长连打',ref.maxRun+' 场')}${field('最短休息',rcNumber(ref.minRest,'分钟'))}
 </div><p class="rcNote">难度按全员平均 Elo 替换本人后估算。休息时间按计划估算。</p>`
 const extra=played?`<h3>得分与关键场次</h3>
 <div class="rcMini">
 ${field('胶着胜 / 场',rcRatio(p.closeWins,p.closeGames))}${field('逆势胜 / 场',rcRatio(p.upsets,p.underdogs))}${field('最长连胜',p.streak+' 场')}
 ${field('得 / 失分',p.points+' / '+p.against)}${field('场均净胜',rcCell(p,'avgDiff'))}${field('得分占比',rcPct(p.pointRate))}
 </div><div class="rcSplits">${p.splits.map(x=>`<span><b>${x.label}</b> ${x.win} 胜 ${x.played-x.win} 负 · 净胜 ${signed(x.diff)} 分</span>`).join('')}</div>`:''
 const fixtures=p.games.map(g=>{
   const flag=g.scored?(g.won?'胜':'负'):'待赛'
   const when=roundTime(g.r,data.settings,r.schedule)+(r.schedule?'–'+roundEnd(g.r,data.settings,r.schedule):'')
   const change=!g.scored?'':r.joint?'分摊 '+rcDelta(g.move,1):
    'Elo '+g.after+' ('+signed(g.move)+')'
   return `<div class="rcGame">
    <div><span>第 ${g.r+1} 轮 · ${when} · ${g.c+1} 号场 · ${g.type}</span>
    <strong class="${!g.scored?'':g.won?'up':'down'}">${g.scored?g.points+' : '+g.against+'　':''}${flag}</strong></div>
    <div><b>搭档　${g.partners.map(personName).join("、")}</b><b>对手　${g.others.map(personName).join(' / ')}</b></div>
    <div><span>本队开赛胜率 ${rcPct(g.chance)}　难度 ${rcLevel(g.burden)}</span><span>${change}</span></div>
    ${g.close||g.won&&g.underdog?`<div class="rcBadges">${g.close?'<small>胶着场</small>':''}${g.won&&g.underdog?'<small>逆势胜</small>':''}</div>`:''}</div>`
 }).join('')
 const form=`<div class="rcForm">${p.games.map(g=>`<span title="第 ${g.r+1} 轮" class="${!g.scored?'':g.won?'rcWon':'rcLost'}">${!g.scored?'·':g.won?'胜':'负'}</span>`).join('')}</div>`
 const note=r.joint&&played?'<p class="rcNote">分摊表示每场比赛对本次长期分变化的贡献。各场显示 1 位小数，实际按总变化统一取整。</p>':''
 dialog('个人复盘',`<div class="rcDetail">${summary}${extra}<h3>逐场表现</h3>${note}${form}${fixtures}${rcRules(r)}</div>`,
 btn('rcReturn','返回复盘','undo','btn',key),true)
 $('rcChoose').onchange=e=>rcIndividual(key,e.target.value)
}
function rcCsvRows(r){
 const header=['胜场排名','球员','已记分场数','胜场','负场','胜率','得分','失分','净胜分','场均净胜','得分占比','赛程难度','搭档平均 Elo','对手平均 Elo','本人预计胜率','预期胜场','实际减预期','胶着场数','胶着胜场','低胜率场数（≤45%）','逆势胜场','最长连胜','最长连打','最短计划休息（分钟）','不同搭档人数','不同对手人数','开赛 Elo','当前 Elo','Elo 变化','男双胜/场','混双胜/场','女双胜/场','自由双打胜/场','3v3胜/场','3v3轮换胜/场']
 const round=v=>v==null?'':Number(v.toFixed(3))
 const rule=[r.joint?'双打联合评分':r.rule,r.joint?r.weight+'%':'']
 return [[...header,'评分算法','更新比例','表现分'],...r.rows.map(p=>{
   if(!p.played)return [...header.map((_,i)=>({1:p.name,2:0,26:p.rating,27:p.live}[i]??'')),...rule,'']
   const split=k=>p.splits.find(x=>x.label===k)
   return [p.rank,p.name,p.played,p.win,p.loss,rcPct(p.rate),p.points,p.against,p.diff,round(p.avgDiff),rcPct(p.pointRate),rcLevel(p.difficulty),round(p.mateAvg),round(p.oppAvg),rcPct(p.expectedRate),round(p.expected),round(p.surplus),p.closeGames,p.closeWins,p.underdogs,p.upsets,p.streak,p.maxRun,p.minRest??'',p.mates,p.opponents,p.rating,p.live,p.delta,
    ...['男双','混双','女双','自由双打','3v3','3v3 轮换'].map(k=>split(k)?split(k).win+' 胜 / '+split(k).played+' 场':''),
    ...rule,r.joint?round(p.night):'']
 })]
}
function rcShare(key,picture){
 const data=rcEvent(key),r=eventRecap(data)
 if(!r.done)return error('还没有已记分的比赛。保存比分后即可导出复盘。')
 const label=(r.complete?'赛后':'阶段')+'复盘'
 if(!picture)return download(csvBlob(rcCsvRows(r)),label+'.csv',data.settings.title)
 const src=recapPoster(data,r).toDataURL('image/png')
 if(src.length<40)throw Error('长图生成失败，请尝试导出 CSV。')
 dialog(label+'长图',`<p class="tip">${r.complete?'已包含全部 '+r.total+' 场比赛。':'仅统计已记分的 '+r.done+' 场比赛。'}可长按图片保存。</p><img id="shareImg" alt="${label}长图">`,
 btn('rcReturn','返回','','btn',key)+btn('rcDownload','下载长图','download','btn primary',key))
 $('shareImg').src=src
}
Object.assign(handlers,{
 rcPlayer:id=>rcIndividual(...id.split('/')),
 rcImage:key=>rcShare(key,true),rcCSV:key=>rcShare(key,false),
 rcDownload:key=>download($('shareImg').src,'活动复盘.png',rcEvent(key).settings.title)
})
