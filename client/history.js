// Archive only the event itself. Copying the whole state would nest its previous archives.
function snapshotOf({settings,players,matches}){
 return copy({savedAt:new Date().toISOString(),settings,players,matches})
}
function checkArchives(data){
 if(data.history===undefined)return data
 if(!Array.isArray(data.history))throw Error('历史活动列表格式有误。')
 for(const event of data.history){
   if(typeof event?.savedAt!=='string'||!Number.isFinite(Date.parse(event.savedAt))||
      !/^\d{4}-\d{2}-\d{2}T/.test(event.savedAt))throw Error('历史活动缺少有效的归档时间。')
   const date=event.settings?.date
   if(date!=null&&date!==''&&(typeof date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(date)||
      !Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date))
     throw Error('历史活动日期有误。')
   validate(event)
 }
 return data
}
function archiveSummary({settings:s,players,matches,savedAt},pl){
 const when=s.date?esc(s.date)+'　'+(s.flex>0?'预约 ':'')+esc(s.start)+' – '+time(s,s.duration)
   :new Date(savedAt).toLocaleString('zh-CN',{year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'})+' 归档'
 let timing=''
 if(s.flex>0){
   const minutes=(pl||plan(players.length,s)).minutes
   const booking=s.date?'':'预约至 '+time(s,s.duration)+' · '
   const excess=minutes>s.duration?' · 超出预约 '+(minutes-s.duration)+' 分钟':''
   timing=`<small>${booking}预计 ${time(s,minutes)} 结束${excess}</small>`
 }
 return `<small>${when}</small>${timing}<span>${players.length} 人 · ${esc(courtLabel(s))} · 已记分 ${matches.filter(m=>m.score).length} / ${matches.length} 场</span><small>${ratingLabel(s)}</small>`
}
function archiveList(){
 const archive=state.history||[]
 if(!archive.length)return dialog('历史活动','<p class="hint">还没有历史活动。发起新活动后，可在这里查看往期对阵、比分和 Elo 变化。</p>')
 dialog('历史活动',archive.map((event,i)=>`<button class="archiveItem" data-action="pastStandings" data-id="${i}">
   <span class="archiveMeta"><b>${esc(event.settings.title)}</b>${archiveSummary(event)}</span><strong>查看</strong></button>`).join(''),'',true)
}
function archiveDetail(id,games){
 const event=state.history[Number(id)]
 const {settings:s,matches,players}=event
 const periods=(s.periods||[]).map(({start,end,courts})=>
   (start<s.start?'次日 ':'')+start+'–'+(start>=s.start&&end<s.start?'次日 ':'')+end+' '+courts+' 片').join('　')
 const pl=games||s.flex>0?plan(players.length,s):null
 const body=`<div class="archiveMeta">${archiveSummary(event,pl)}
 <small>${esc(preferenceLabel(s))}${s.maxRun?' · 最多连打 '+esc(s.maxRun)+' 场':''}</small>
 ${periods?`<small>${esc(periods)}</small>`:''}</div>
 <div class="archiveTabs">${btn('pastStandings','胜场排名','trophy','btn'+(games?'':' primary'),id)}
 ${btn('pastFixtures','逐场比分','score','btn'+(games?' primary':''),id)}${btn('rcArchive','赛后复盘','pulse','btn',id)}</div>`
 let content
 if(games){
   const team=t=>esc(names(t,' / ',players))
   const paced=(s.flex>0||typeof hasPace==='function'&&hasPace(s))&&pl.slots?.length>=pl.rounds
   content=range(pl.rounds).map(r=>{
     const games=matches.filter(m=>m.r===r).sort((a,b)=>a.c-b.c)
     const start=roundTime(r,s,pl),end=paced?roundEnd(r,s,pl):''
     const span=paced?`${start}–${start.startsWith('次日')?end.slice(-5):end} · ${pl.slots[r].play} 分钟`:start
     const heading=`第 ${r+1} 轮 · ${span}`
     if(!games.length)return `<div class="archiveGame"><span class="fixtureHead">${heading} · 全员休息</span></div>`
     return games.map(m=>`<div class="archiveGame">
       <span class="fixtureHead">${heading} · ${m.c+1} 号场</span>
       <div class="fixtureData"><b>${team(m.a)}</b><strong>${m.score?m.score.join(' : '):'未记分'}</strong><b>${team(m.b)}</b></div>
     </div>`).join('')
   }).join('')
 }else{
   const final=elo(event).pts
   const row=p=>`<div class="archiveRank"><span>${p.rank}</span><b>${esc(p.name)}</b><span>${p.win}–${p.loss}</span>
     <span>${signed(p.diff)}</span><span>${p.rating}</span><strong>${final.get(p.id)}</strong></div>`
   content=`<div class="archiveRank archiveLabels"><span>排名</span><span>球员</span><span>胜–负</span><span>净胜</span><span>开赛</span><span>赛后</span></div>
     ${ranking(event,'win').map(row).join('')}
     <p class="caption">只计入已保存的比分。${isJoint(s)?'赛后列为按本次更新比例折算的长期分。可在赛后复盘查看表现分。':'开赛和赛后两列为这次活动的 Elo 分数。'}</p>`
 }
 dialog(s.title,body+content,btn('history','返回历史活动','list','btn'),true)
}
Object.assign(handlers,{history:archiveList,pastStandings:id=>archiveDetail(id,false),pastFixtures:id=>archiveDetail(id,true)})
