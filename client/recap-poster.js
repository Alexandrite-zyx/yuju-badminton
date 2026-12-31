// The poster reads only the requested event, including when viewing an archive.
function recapPoster(data,report){
 const {settings:s}=data,{rows,done,total,close,upsets}=report
 const canvas=document.createElement('canvas')
 const W=1080,top=470,head=82,row=88
 const end=top+head+row*rows.length,H=end+284
 canvas.width=W;canvas.height=H
 const ctx=canvas.getContext('2d',{alpha:false})
 if(!ctx)throw Error('此设备无法生成长图，请改用 CSV 导出。')
 const ink='#132f2a',dim='#526e67',green='#05765a',pale='#e1f7ed',white='#ffffff',line='#dcece6'
 const dash='—'
 const font=(size,weight=500)=>{ctx.font=weight+' '+size+'px Arial,"PingFang SC","Microsoft YaHei","Noto Sans CJK SC",sans-serif'}
 function text(value,x,y,size,width,color=ink,weight=500,align='center'){
  const v=String(value)
  font(size,weight)
  const measured=ctx.measureText(v).width
  if(measured>width)font(Math.max(20,Math.floor(size*width/measured)),weight)
  ctx.textAlign=align;ctx.textBaseline='middle';ctx.fillStyle=color
  ctx.fillText(v,x,y,width)
 }
 function box(x,y,w,h,color,r=0){
  ctx.fillStyle=color
  if(!r)return ctx.fillRect(x,y,w,h)
  ctx.beginPath()
  ctx.moveTo(x+r,y)
  ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r)
  ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r)
  ctx.fill()
 }
 function bird(x,y,size){
  ctx.save()
  ctx.translate(x,y);ctx.rotate(Math.PI*.23);ctx.scale(size/42,size/42);ctx.translate(-21,-21)
  ctx.fillStyle=white
  ctx.fill(new Path2D('M8.5 12Q7 6 12 6h2.5L18 23h-4zm8-6h9L22 23h-2zm11 0H30q5 0 3.5 6L28 23h-4zM14.5 27.5h13a6.5 6.5 0 0 1-13 0'))
  box(13.5,24,15,2.4,'#c2fb64',1)
  ctx.restore()
 }
 function titleOrName(value,x,cy,w,large,small,shift,color){
  font(large*.78,700)
  if(ctx.measureText(value).width<=w)return text(value,x,cy,large,w,color,700,'left')
  const pieces=Array.from(value),split=Math.ceil(pieces.length/2)
  text(pieces.slice(0,split).join(''),x,cy-shift,small,w,color,700,'left')
  text(pieces.slice(split).join(''),x,cy+shift,small,w,color,700,'left')
 }
 function signedNumber(v,digits=0){
  const n=Number(v.toFixed(digits))
  return (n>0?'+':'')+n.toFixed(digits)
 }

 box(0,0,W,H,'#eaf8f2')
 const bg=ctx.createLinearGradient(0,0,W,364)
 bg.addColorStop(0,'#033e34');bg.addColorStop(.7,'#05674d');bg.addColorStop(1,'#159267')
 box(0,0,W,364,bg)
 ctx.save();ctx.beginPath();ctx.rect(0,0,W,364);ctx.clip()
 for(let i=0;i<10;i++){
  ctx.beginPath();ctx.moveTo(284+i*49,365)
  ctx.quadraticCurveTo(808,268+i*7,1160,-105+i*24)
  ctx.lineWidth=i===4?12:2;ctx.strokeStyle=i===4?'#ceff6eaf':'#cefda95e';ctx.stroke()
 }
 const image=document.querySelector('.bird img')
 if(image?.complete&&image.naturalWidth&&image.src.startsWith('data:image/'))ctx.drawImage(image,740,26,324,204)
 else bird(892,136,272)
 ctx.restore()
 box(48,34,56,56,'#07936b',16);bird(76,62,54)
 text('羽局',118,64,39,84,white,700,'left')
 box(226,46,2,32,'#7db5a5')
 text('赛后复盘',251,64,32,151,'#d6fdb1',600,'left')
 const final=done===total&&done>0
 box(414,40,154,46,final?'#c8f773':'#ffedc6',22)
 text(final?'已完赛':done?'阶段统计':'尚未记分',491,64,25,130,final?'#144c2d':'#825012',700)
 titleOrName(s.title,47,157,695,58,40,24,white)
 const times=report.schedule?.overrun?'预约至 '+time(s,s.duration)+' · 预计 '+time(s,report.schedule.minutes)+' 结束':s.start+' – '+time(s,s.duration)
 const meta=[s.date,times,rows.length+' 人参赛'].filter(Boolean)
 text(meta.join('   ·   '),51,239,29,698,'#dff9ee',500,'left')
 box(36,286,1008,168,'#d6eee4',25);box(36,282,1008,168,white,25)
 const stats=[
  ['已记分',done+' / '+total+' 场',final?'全部比分已录入':'仅统计已记分场次'],
  ['胶着场次',done?close+' 场':dash,'双方分差 ≤ 2 分'],
  ['逆势获胜',done?upsets+' 场':dash,'获胜方开赛胜率 ≤ 45%']
 ]
 stats.forEach(([label,v,note],i)=>{
  const x=204+336*i
  if(i)box(x-169,312,2,106,line)
  text(label,x,319,28,306,dim,600)
  text(v,x,370,43,310,i?ink:green,700)
  text(note,x,419,24,314,dim)
 })

 box(36,top+4,1008,end-top+10,'#d6eee4',24)
 box(36,top,1008,end-top+10,white,24)
 const columns=[
  ['排名',79,70],['球员',135,170],['胜–负',355,92],['净胜分',456,98],
  ['赛程难度',589,144],['预期胜场',731,118],['超预期',854,110],['Elo 变化',974,120]
 ]
 columns.forEach(([v,x,w],i)=>text(v,x,top+44,26,w,i===4||i===6?green:dim,600,i===1?'left':'center'))
 const medal=[null,['#ffe8a8','#82540b'],['#e2eaf2','#455975'],['#ffe3cc','#934d21']]
 rows.forEach((p,i)=>{
  const y=top+head+i*row,cy=y+row/2+1,active=p.played>0
  const badge=active&&medal[p.rank]
  box(56,y,968,2,line)
  if(badge)box(53,cy-26,52,52,badge[0],26)
  text(active?p.rank:dash,79,cy,32,66,badge?badge[1]:dim,700)
  titleOrName(p.name,135,cy,164,34,26,16,active?ink:dim)
  if(!active){
   for(const [,x,w] of columns.slice(2))text(dash,x,cy,29,w,'#95a8a1')
   return
  }
  text(p.win+'–'+p.loss,355,cy,32,92,ink,700)
  text(signedNumber(p.diff),456,cy,30,98)
  text(p.difficulty.toFixed(1)+'%',589,cy-9,30,140,green,700)
  box(531,cy+14,116,8,'#dceee7',4)
  const bar=Math.round(116*p.difficulty/100)
  if(bar)box(531,cy+14,bar,8,'#24a77d',Math.min(bar/2,4))
  box(588,cy+11,2,14,'#254c43')
  text(p.expected.toFixed(1),731,cy,31,114)
  const score=signedNumber(p.surplus,1)
  const [bg,fg]=+score>0?[pale,green]:+score<0?['#fff0e8','#a34c28']:['#f2f5f4',dim]
  box(796,cy-25,116,50,bg,12)
  text(score,854,cy,31,110,fg,700)
  text(signedNumber(p.delta),974,cy,30,110,p.delta>0?green:ink,600)
 })
 const notes=[
  ['赛程难度','把本人的开赛 Elo 换成全员均分，搭档和对手不变。'],
  ['','对方平均胜率越高，赛程越难。短线标记 50%。'],
  ['预期胜场','根据双方开赛 Elo 估算己方每场胜率，再加总。'],
  ['超预期','实际胜场减去预期胜场。评分采用'+report.rule+'。']
 ]
 notes.forEach(([title,body],i)=>{
  const y=end+61+i*42
  text(title,55,y,27,135,green,700,'left')
  text(body,214,y,27,809,ink,500,'left')
 })
 box(55,end+220,970,2,'#cde4da')
 text('依次按胜场、净胜分、总得分排名。场次较少时，数据仅供参考。',55,end+253,25,970,dim,500,'left')
 return canvas
}
