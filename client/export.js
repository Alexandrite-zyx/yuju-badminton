function exportMenu(){
 dialog('导出与备份',`<h3 class="fieldTitle">分享给球友</h3><div class="exportGrid">
 ${btn('poster','赛程长图','photo','btn','schedule')}${btn('poster','排名长图','trophy','btn','rank')}
 ${btn('csv','赛程 CSV','calendar','btn','schedule')}${btn('csv','排名 CSV','list','btn','rank')}
 ${btn('poster','Elo 长图','chart','btn','elo')}${btn('csv','Elo 明细 CSV','list','btn','elo')}
 ${finished()?btn('rcImage','复盘长图','pulse','btn','now')+btn('rcCSV','复盘 CSV','download','btn','now'):''}
 </div><h3 class="fieldTitle">活动数据</h3>
 <div class="exportGrid">${btn('backup','下载备份','download','btn')}${btn('restore','恢复备份','refresh','btn')}</div>
 <p class="caption">备份包含当前和历史活动、球员名单及自定义 Elo。换设备或更换文件时，在新版羽局中选择「恢复备份」。</p>`)
}
function download(data,file,title=state.settings.title){
 const a=document.createElement('a')
 a.download=title.replace(/[\\/:*?"<>|]/g,'_')+'-'+file
 const url=typeof data==='string'?data:URL.createObjectURL(data)
 a.href=url;document.body.appendChild(a);a.click();a.remove()
 if(typeof data!=='string')setTimeout(()=>URL.revokeObjectURL(url),20000)
}
function sharePoster(kind){
 const title=kind==='elo'?'Elo 实力榜':kind==='rank'?'个人排名':'轮转赛程',src=poster(kind).toDataURL('image/png')
 if(src.length<40)throw Error('生成图片失败，请改用 CSV 导出。')
 dialog(title+'长图',`<p class="tip">可长按图片保存，或点击下方按钮下载。</p><img id="shareImg" alt="${title}">`,
 btn('export','返回','','btn')+btn('image','下载长图','download','btn primary',title))
 $('shareImg').src=src
}
function scheduleRows({settings:s,players,matches}){
 const size=Math.max(...matches.map(m=>m.a.length)),team=t=>range(size).map(i=>t+'队球员'+(i+1))
 const columns=t=>range(size).map(i=>names.get(t[i])||'')
 const rows=[['轮次','开始时间','场地','类型',...team('A'),...team('B'),'A队得分','B队得分','本轮休息','本轮用场数','最多连打场数','排阵偏好']]
 const names=new Map(players.map(p=>[p.id,p.name]))
 const pl=plan(players.length,s)
 const paced=(s.flex>0||typeof hasPace==='function'&&hasPace(s))&&pl.slots?.length>=pl.rounds
 if(paced)rows[0].push('结束时间','本轮时长（分钟）')
 for(let r=0;r<pl.rounds;r++){
   const games=matches.filter(m=>m.r===r).sort((a,b)=>a.c-b.c)
   const playing=new Set(games.flatMap(ids))
   const rest=players.filter(p=>!playing.has(p.id)).map(p=>p.name).join('、')
   const head=[r+1,roundTime(r,s,pl)],tail=[rest,games.length,s.maxRun||'不限',preferenceLabel(s)]
   if(paced)tail.push(roundEnd(r,s,pl),pl.slots[r].play)
   if(!games.length)rows.push([...head,'','全员休息',...columns([]),...columns([]),'','',...tail])
   for(const m of games)rows.push([...head,m.c+1,gameType(m,players),...columns(m.a),...columns(m.b),...(m.score||['','']),...tail])
 }
 return rows
}
function downloadCSV(kind){
 const board=kind==='rank'
 const rows=kind==='elo'?[['排名','姓名','性别','开赛 Elo','已赛','胜','负','变化','最新 Elo','以往群赛胜场','以往群赛负场','以往群赛胜分合计',
   '首次名次','首次胜','首次负','首次胜分','第二次名次','第二次胜','第二次负','第二次胜分','第二次组别','评分模式','更新比例','当晚表现分'],
   ...sheet.rows.map(p=>[p.place,p.name,p.gender==='F'?'女':'男',p.rating,p.played,p.win,p.loss,p.delta,p.live,...priorColumns(p),
     ...isJoint(state.settings)?['双打联合评分',ratingWeight(state.settings)+'%',p.played?p.night.toFixed(1):'']:['经典 Elo','','']])]:board?[['排名','球员','已赛','胜场','负场','胜率','得分','失分','净胜分'],...ranking(state,order).map(p=>[p.rank,p.name,p.played,p.win,p.loss,p.played?(p.rate*100).toFixed(1)+'%':'—',p.points,p.against,p.diff])]:
 scheduleRows(state)
 download(csvBlob(rows),kind==='elo'?'Elo明细.csv':board?'个人排名.csv':'全部赛程.csv')
}
function csvBlob(rows){
 const cell=x=>'"'+(typeof x==='string'&&/^[\s]*[=+@-]/.test(x)?"'":'')+String(x).replace(/"/g,'""')+'"'
 return new Blob(['\uFEFF'+rows.map(row=>row.map(cell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'})
}
$('priorFile').onchange=async e=>{
 const file=e.target.files[0]
 if(!file)return
 e.target.value=''
 try{
   if(file.size>16e6)throw Error('文件超过 16 MB。')
   const content=(await file.text()).trimStart()
   if(content.startsWith('{')){
     const raw=JSON.parse(content)
     if(raw.format==='yuju-prior-results'&&raw.version===1)return previewPrior(raw.players)
     if(Array.isArray(raw.data?.priorResults))return previewPrior(raw.data.priorResults)
     throw Error('这份备份没有以往群赛成绩，请选择战绩补录文件或 Elo 明细 CSV。')
   }
   previewPrior(parseRosterTable(content).flatMap(p=>p.prior?[p.prior]:[]))
 }catch(err){error(err instanceof SyntaxError?'无法读取战绩文件，请重新选择。':err.message)}
}
$('file').onchange=async e=>{
 const file=e.target.files[0]
 if(!file)return
 e.target.value=''
 try{
   if(file.size>16e6)throw Error()
   const raw=JSON.parse(await file.text())
   if(raw.format==='yuju-prior-results'&&raw.version===1)return previewPrior(raw.players)
   if(raw.version===1){
     for(const p of raw.data.players){
       p.rating=recordFor(p)?.rating??1500
       delete p.level
     }
   }else if(![2,3].includes(raw.version))throw Error()
   raw.data.book??=[]
   raw.data.history??=[]
   raw.data.overrides??={}
   const data=checkState(raw.data)
   data.priorResults=mergePrior(state.priorResults,data.priorResults)
   ask('恢复活动备份',`载入「${data.settings.title}」，共 ${data.players.length} 人、${data.matches.length} 场，已记分 ${data.matches.filter(m=>m.score).length} 场。本机当前赛程、历史活动和编辑中的名单会被替换。以往群赛成绩按姓名合并保留。${raw.version===1?'旧版备份中的已知姓名按预设 Elo 导入，其他人从 1500 分开始。':''}`,()=>{
     tab='schedule';current=0;draft=null
     commit(data,'备份已恢复',true)
   },'确认恢复')
 }catch{error('无法读取活动。请选择从羽局下载的有效 JSON 备份。')}
}
Object.assign(handlers,{
 priorImport:()=>$('priorFile').click(),export:exportMenu,poster:sharePoster,csv:downloadCSV,image:name=>download($('shareImg').src,name+'.png'),
 backup:()=>download(new Blob([JSON.stringify({version:3,data:state})],{type:'application/json'}),'Elo活动备份.json'),
 restore:()=>$('file').click()
})
state=readData()
current=state.matches.find(m=>!m.score)?.r||0
if(stored)save()
render()
