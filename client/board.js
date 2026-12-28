const hue=n=>n>0?'up':n<0?'down':'neutral'
function forecast(m){
 const {expected,left,right}=sheet.log.get(mid(m))
 const a=$('score0').valueAsNumber,b=$('score1').valueAsNumber
 const chance=Math.round(expected*100)
 const possible=Number.isInteger(a)&&Number.isInteger(b)&&a!==b
 const delta=Math.round(24*((a>b?1:0)-expected))
 $('outcome').innerHTML=`赛前均分　${Number(left.toFixed(1))} 对 ${Number(right.toFixed(1))}　·　预计胜率 ${chance}% / ${100-chance}%<br><b>${possible?`左队每人 ${signed(delta)} 分　右队每人 ${signed(-delta)} 分`:'输入最终比分后可预览本场 Elo 变化'}</b>`
}
function shortRecord(result){
 if(!result)return '—'
 const [place,w,l,d,g]=result
 return `${g?g+' 组 · ':''}第 ${place} 名　${w} 胜 ${l} 负　胜分 ${signed(d)}`
}
function strengthTable(){
 const rows=sheet.rows
 const stage=finished()?'实时更新':'开赛分'
 $('screen').innerHTML=`<div class="sectionTitle rosterHead"><h2>Elo 实力榜</h2><span class="count">${stage}</span><div class="actions">${btn('priorImport','导入战绩','download','btn evidenceCol')}${btn('method','评分规则','info','btn')}${btn('poster','导出长图','photo','btn primary','elo')}</div></div>
 <p class="rosterTip">${finished()?'按最新实力分排序。点姓名查看逐场变化或点击「本次排名」查看胜场榜。':'按开赛分排序。点姓名可查看群赛记录或调整 Elo。'}</p>
 <div class="tablewrap power"><table><thead><tr><th>排名</th><th>球员</th><th>最新 Elo</th><th>本次变化</th><th>开赛分</th><th>本次胜负</th><th class="evidenceCol">以往群赛</th><th>详情</th></tr></thead>
 <tbody>${rows.map(p=>{
   const bg=priorFor(p)
   return `<tr><td><b class="place p${p.place}">${p.place}</b></td><td><button class="person" data-action="detail" data-id="${p.id}">${avatar(p)}<span><strong>${esc(p.name)}</strong></span></button></td>
   <td><button class="totalElo" data-action="detail" data-id="${p.id}">${p.live}</button></td>
   <td class="${hue(p.delta)}">${signed(p.delta)}</td><td>${p.rating}</td><td>${p.played?p.win+' 胜 '+p.loss+' 负':'—'}</td>
   <td class="evidenceCol">${bg?bg.wins+' 胜 '+bg.losses+' 负':'暂无记录'}</td><td>${btn('detail','查看记录','','plain',p.id)}</td></tr>`
 }).join('')}</tbody></table></div>
 <p class="caption">点球员姓名可调整 Elo。首次记分后，本次排阵固定使用开赛分，手动调整只影响下一次活动。</p>`
}
function method(){
 dialog('Elo 评分规则',`<div class="help">
 <h3>第一步　确认开赛分</h3>
 <p>新球员默认 1500 分。发起活动时可逐人调整开赛 Elo。</p>
 <h3>第二步　按每场结果更新</h3>
 <p>队伍的实力取全队赛前分的平均值。3v3 轮换时每队 4 人都记 1 场、共享胜负和 Elo 变化。设对方均分减本方均分为 D，则本方预计胜率为 1 ÷（1 + 10<sup>D / 400</sup>）。</p>
 <div class="hint formula">每人变动 = 24 ×（实际结果 − 预计胜率）<br>胜记 1，负记 0，结果取整。两队反向增减。</div>
 <p>双方均分相同时，赢家每人加 12 分，输家每人减 12 分。战胜更强的对手加分更多。比分差只影响本次排名，避免不同赛制干扰 Elo。</p>
 <h3>第三步　使用最新分</h3>
 <p>补录、改分、清除比分时按原先轮次重算 Elo。本次赛程和手动重排都固定使用开赛分。点「发起活动」时默认继承最新 Elo，可逐人覆盖。</p>
 </div>`,'',true)
}
function detail(id){
 const p=sheet.byId.get(id),bg=priorFor(p)
 const rounds=state.matches.filter(m=>m.score&&ids(m).includes(id)).sort((a,b)=>a.r-b.r)
 dialog(`${p.name} · 实力记录`,`<div class="metrics entryMetrics"><div><b>${p.rating}</b>开赛 Elo</div><div><b class="${hue(p.delta)}">${signed(p.delta)}</b>本次变化</div><div><b>${p.live}</b>最新 Elo</div></div>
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
 <div><b class="${hue(move)}">${signed(move)}</b><small>${base} → ${base+move}</small></div></div>`
 }).join(''):'<p>还没有记分。比赛结束后，这里会显示对手、搭档和每场 Elo 变化。</p>'}
 </div>`,btn('method','评分规则','','plain push')+btn('tune','调整 Elo','edit','btn',id)+btn('personal','个人赛程','calendar','btn primary',id),true)
}
Object.assign(handlers,{method,detail})
