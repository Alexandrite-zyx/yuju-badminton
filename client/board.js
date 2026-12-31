const hue=n=>n>0?'up':n<0?'down':'neutral'
function forecast(m){
 const a=$('score0').valueAsNumber,b=$('score1').valueAsNumber
 const possible=num(a,0,999)&&num(b,0,999)&&a!==b
 if(isJoint(state.settings)){
   const chance=Math.round(100*odds(teamMean(m.a,opening),teamMean(m.b,opening)))
   let preview='输入最终比分，预览本场球员的长期 Elo。'
   if(possible){
     const next=elo({...state,matches:state.matches.map(g=>mid(g)===mid(m)?{...g,score:[a,b]}:g)})
     preview='保存后的长期 Elo（相对当前）'+
       '<div class="ratingForecast">'+[m.a,m.b].map(team=>'<div>'+team.map(id=>{
         const p=next.byId.get(id),delta=p.live-sheet.pts.get(id)
         return `<div>${esc(p.name)} <b>${p.live}</b> <span class="${hue(delta)}">(${signed(delta)})</span></div>`
       }).join('')+'</div>').join('')+'</div>'
   }
   $('outcome').innerHTML=`按开赛分预计胜率 ${chance}% / ${100-chance}%<br>${preview}`
   return
 }
 const {expected,left,right}=sheet.log.get(mid(m))
 const chance=Math.round(expected*100)
 const delta=Math.round(24*((a>b?1:0)-expected))
 $('outcome').innerHTML=`赛前均分　${Number(left.toFixed(1))} 对 ${Number(right.toFixed(1))}　·　预计胜率 ${chance}% / ${100-chance}%<br><b>${possible?`左队每人 ${signed(delta)} 分　右队每人 ${signed(-delta)} 分`:'输入最终比分后可预览本场 Elo 变化'}</b>`
}
function shortRecord(result){
 if(!result)return '—'
 const [place,w,l,d,g]=result
 return `${g?g+' 组 · ':''}第 ${place} 名　${w} 胜 ${l} 负　胜分 ${signed(d)}`
}
function strengthTable(){
 const rows=sheet.rows,joint=isJoint(state.settings)
 const stage=finished()?'实时更新':'开赛分'
 $('screen').innerHTML=`<div class="sectionTitle rosterHead"><h2>Elo 实力榜</h2><span class="count">${stage}</span><div class="actions">${btn('priorImport','导入战绩','download','btn evidenceCol')}${btn('method','评分规则','info','btn')}${btn('poster','导出长图','photo','btn primary','elo')}</div></div>
 <div class="ratingBar"><div><strong>${ratingLabel(state.settings)}</strong><small>${joint?'按长期 Elo 排名，默认带入下次活动。':'按赛程顺序逐场更新，每场系数 24。'}</small></div>${btn('ratingSetup','评分设置','settings','btn')}</div>
 <p class="rosterTip">${finished()?'点姓名查看个人实力记录。「本次排名」可查看胜场榜。':'按开赛分排序。点姓名可查看群赛记录或调整 Elo。'}</p>
 <div class="tablewrap power"><table><thead><tr><th>排名</th><th>球员</th><th>${joint?'长期 Elo':'最新 Elo'}</th><th>本次变化</th>${joint?'<th>当晚表现</th>':''}<th>开赛分</th><th>本次胜负</th><th class="evidenceCol">以往群赛</th><th>详情</th></tr></thead>
 <tbody>${rows.map(p=>{
   const bg=priorFor(p)
   return `<tr><td><b class="place p${p.place}">${p.place}</b></td><td><button class="person" data-action="detail" data-id="${p.id}">${avatar(p)}<span><strong>${esc(p.name)}</strong></span></button></td>
   <td><button class="totalElo" data-action="detail" data-id="${p.id}">${p.live}</button></td>
   <td class="${hue(p.delta)}">${signed(p.delta)}</td>${joint?'<td>'+(p.played?p.night.toFixed(1):'—')+'</td>':''}<td>${p.rating}</td><td>${p.played?p.win+' 胜 '+p.loss+' 负':'—'}</td>
   <td class="evidenceCol">${bg?bg.wins+' 胜 '+bg.losses+' 负':'暂无记录'}</td><td>${btn('detail','查看记录','','plain',p.id)}</td></tr>`
 }).join('')}</tbody></table></div>
 <p class="caption">点球员姓名可调整 Elo。首次记分后，本次排阵固定使用开赛分，手动调整只影响下一次活动。</p>`
}
function method(){
 dialog('Elo 评分规则',`<div class="help">
 <div class="hint">本次采用 <b>${ratingLabel(state.settings)}</b>。只看胜负，分差用于本次排名。未打的比赛请留空。</div>
 <h3>双打联合评分</h3>
 <p>以开赛分为起点，综合本次所有已记分比赛，同时估算每个人的当晚表现。搭档、对手在其他场次的表现也会影响估算。赛程顺序和录分顺序不影响最终结果。</p>
 <div class="hint formula">长期 Elo = 开赛分 + 更新比例 ×（当晚表现分 − 开赛分）<br>按未取整的表现分计算，最后四舍五入到整数。</div>
 <p>${ratingExample(isJoint(state.settings)?ratingWeight(state.settings):50)}${isJoint(state.settings)?'当前比例为 '+ratingWeight(state.settings)+'%。':'示例采用默认的 50%。'}每场分摊会随其他比分重算，展示值保留一位小数。</p>
 <h3>经典 Elo</h3>
 <p>按赛程顺序计算每场的赛前队伍均分和胜率。每人变动为 24 ×（胜负结果 − 预计胜率），胜记 1，负记 0，逐场取整。均分相同时胜方每人加 12 分，负方每人减 12 分。</p>
 <h3>共同规则</h3>
 <p>队伍实力取成员均分，3v3 轮换按每队 4 人计算。设对方均分减本方均分为 D，本方胜率为 1 ÷（1 + 10<sup>D / 400</sup>）。联合评分用当晚表现分拟合各场胜率，人数越多，单场分到每个人的权重越小。</p>
 <p>新球员默认 1500 分。记分、改分和清除比分都会重算实力榜。本次赛程和智能重排始终用开赛分，下次活动默认继承结算后的 Elo，可逐人覆盖。</p>
 </div>`,'',true)
}
function detail(id){
 const p=sheet.byId.get(id),bg=priorFor(p)
 const joint=isJoint(state.settings)
 const rounds=state.matches.filter(m=>m.score&&ids(m).includes(id)).sort((a,b)=>a.r-b.r)
 dialog(`${p.name} · 实力记录`,`<div class="metrics entryMetrics"><div><b>${p.rating}</b>开赛 Elo</div><div><b class="${hue(p.delta)}">${signed(p.delta)}</b>本次变化</div><div><b>${p.live}</b>${joint?'长期 Elo':'最新 Elo'}</div></div>
 ${joint?`<div class="hint"><b>${ratingLabel(state.settings)}</b>　当晚表现 ${p.played?p.night.toFixed(1):'—'}<br>按开赛分到表现分的差值更新长期分。逐场分摊随全部比分重算，合计后取整。</div>`:''}
 <div class="help">
 ${bg?`<h3>以往群赛 · ${bg.wins} 胜 ${bg.losses} 负</h3>
 ${bg.totals?`<p>累计胜分 ${signed(bg.diff)} · 原表仅有汇总</p>`:`
 <div class="record"><span>未分组</span><b>${shortRecord(bg.one)}</b></div>
 <div class="record"><span>分组赛</span><b>${shortRecord(bg.two)}</b></div>
 `}`:''}
 <h3>本次比赛 · ${p.win} 胜 ${p.loss} 负</h3>
 ${Object.hasOwn(state.overrides||{},id)?`<p>下次活动已手动指定为 ${state.overrides[id]} 分。</p>`:''}
 ${rounds.length?rounds.map(m=>{
 const info=sheet.log.get(mid(m)),left=m.a.includes(id),move=left?info.move:-info.move
 const base=info.before[ids(m).indexOf(id)],pair=(left?m.a:m.b).filter(x=>x!==id)
 const rivals=left?m.b:m.a
 return `<div class="historyRow"><div><b>第 ${m.r+1} 轮　${(left?m.score:m.score.slice().reverse()).join(' : ')}</b>
 <small>搭档 ${esc(names(pair))}　对手 ${esc(names(rivals))}</small></div>
 <div><b class="${hue(move)}">${signed(joint?Number(move.toFixed(1)):move)}</b><small>${joint?'本场分摊':base+' → '+(base+move)}</small></div></div>`
 }).join(''):'<p>还没有记分。比赛结束后，这里会显示对手、搭档和每场 Elo 变化。</p>'}
 </div>`,btn('method','评分规则','','plain push')+btn('tune','调整 Elo','edit','btn',id)+btn('personal','个人赛程','calendar','btn primary',id),true)
}
Object.assign(handlers,{method,detail})
