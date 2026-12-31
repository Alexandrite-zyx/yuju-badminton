// 离线分享图。过长的赛程先等比缩小，仍无法清晰阅读时交给 CSV。
function poster(kind){
  const isElo=kind==='elo',board=isElo||kind==='rank', {matches,players,settings:s}=state
  const joint=isElo&&isJoint(s)
  const p=plan(players.length,s),done=matches.filter(m=>m.score).length
  const rounds=range(p.rounds).map(r=>matches.filter(m=>m.r===r).sort((a,b)=>a.c-b.c))
  const paced=!board&&(s.flex>0||typeof hasPace==='function'&&hasPace(s))&&p.slots?.length>=p.rounds
  const overtime=s.flex>0?Math.max(0,p.minutes-s.duration):0
  const names=new Map(players.map(p=>[p.id,p.name]))
  const ratings=board?null:openingRatings(players)
  const periods=board?[]:s.periods||[]
  const periodHeight=periods.length?Math.ceil(periods.length/3)*54+14:0
  const infoHeight=periodHeight+(overtime?68:0)
  const top=418+infoHeight,footer=96,gap=22,head=84
  const row=board?Math.max(isElo?94:86,Math.ceil((1120-top-head-footer)/players.length)):
    Math.max(108,Math.ceil((1120-top-footer-(head+10+gap)*rounds.length+gap)/matches.length))
  const sideSize=m=>Math.max(m.a.length,m.b.length)
  const triples=matches.filter(m=>sideSize(m)>2).length
  const scheduleTitle=triples?(triples===matches.length?'3v3 赛程表':'双打与 3v3 赛程'):'双打赛程表'
  // Give only the longer lineups extra vertical space; retain all names in roster order.
  const fixtureHeight=m=>sideSize(m)>2?Math.max(row,52+38*sideSize(m)):row
  const blockHeight=list=>head+10+list.reduce((h,m)=>h+fixtureHeight(m),0)
  const H=top+footer+(board?head+row*players.length:
    rounds.reduce((sum,list)=>sum+blockHeight(list)+gap,0)-gap)
  const scale=Math.min(1,14000/H)
  if(scale<2/3)throw Error('赛程太长，无法生成清晰的单张长图。请改用 CSV 导出。')

  const canvas=document.createElement('canvas')
  canvas.width=Math.round(1080*scale)
  canvas.height=Math.ceil(H*scale)
  const ctx=canvas.getContext('2d',{alpha:false})
  if(!ctx)throw Error('此设备无法生成长图，请改用 CSV 导出。')
  ctx.scale(canvas.width/1080,canvas.height/H)
  const ink='#132f2a',green='#05765a',dim='#526e67',rule='#dcece6',pale='#e2f7ee'
  function rect(x,y,w,h,color,r=0){
    ctx.fillStyle=color
    if(!r)return ctx.fillRect(x,y,w,h)
    ctx.beginPath()
    ctx.moveTo(x+r,y)
    ctx.arcTo(x+w,y,x+w,y+h,r)
    ctx.arcTo(x+w,y+h,x,y+h,r)
    ctx.arcTo(x,y+h,x,y,r)
    ctx.arcTo(x,y,x+w,y,r)
    ctx.fill()
  }
  function font(size,weight){
    ctx.font=weight+' '+size+'px Arial,"PingFang SC","Microsoft YaHei","Noto Sans CJK SC",sans-serif'
  }
  const width=text=>ctx.measureText(text).width
  function label(value,x,y,size,weight,color,max,align='center'){
    let text=String(value).trim()
    font(size,weight)
    if(width(text)>max){
      font(Math.max(20,Math.floor(size*max/width(text))),weight)
      const chars=Array.from(text)
      if(width(text)>max){
        const end=chars.splice(-2).join('')
        while(chars.length&&width(chars.join('')+'…'+end)>max)chars.pop()
        text=chars.join('')+'…'+end
      }
    }
    ctx.fillStyle=color
    ctx.textAlign=align
    ctx.textBaseline='middle'
    ctx.fillText(text,x,y,max)
  }
  function card(y,h){
    rect(36,y+4,1008,h,'#d6eee4',25)
    rect(36,y,1008,h,'white',25)
  }
  function bird(x,y,size){
    ctx.save()
    ctx.translate(x,y)
    ctx.rotate(Math.PI*.23)
    ctx.scale(size/42,size/42)
    ctx.translate(-21,-21)
    ctx.fillStyle='white'
    ctx.fill(new Path2D('M8.5 12Q7 6 12 6h2.5L18 23h-4zm8-6h9L22 23h-2zm11 0H30q5 0 3.5 6L28 23h-4zM14.5 27.5h13a6.5 6.5 0 0 1-13 0'))
    rect(13.5,24,15,2.4,'#c2fb64',1)
    ctx.restore()
  }
  rect(0,0,1080,H,'#eaf8f2')
  const bg=ctx.createLinearGradient(0,0,1080,330)
  bg.addColorStop(0,'#033e34')
  bg.addColorStop(.65,'#05674d')
  bg.addColorStop(1,'#159267')
  rect(0,0,1080,330,bg)
  ctx.save()
  ctx.beginPath()
  ctx.rect(0,0,1080,330)
  ctx.clip()
  for(let i=0;i<11;i++){
    ctx.beginPath()
    ctx.moveTo(215+i*44,326)
    ctx.quadraticCurveTo(796,256+i*8,1160,-132+i*26)
    ctx.lineWidth=i===4?12:2
    ctx.strokeStyle=i===4?'#ceff6eaf':'#cefda968'
    ctx.stroke()
  }
  const image=document.querySelector('.bird img')
  if(image?.complete&&image.naturalWidth&&image.src.startsWith('data:image/')){
    ctx.drawImage(image,736,20,324,204)
  }else bird(902,124,270)
  ctx.restore()
  rect(48,34,56,56,'#07936b',16)
  bird(76,62,54)
  label('羽局',118,64,39,700,'white',84,'left')
  rect(226,46,2,32,'#7db5a5')
  label(isElo?'个人 Elo 实力榜':board?'个人排行榜':scheduleTitle,253,64,32,600,'#d6fdb1',296,'left')
  label(s.title,47,151,59,700,'white',712,'left')
  const status=done===0?'尚未开赛':done===matches.length?'最终排名':'暂定排名'
  const sub=isElo?ratingLabel(s):board?status+' · 按'+orders[order]+'排序':preferenceLabel(s)+' · '+courtLabel(s)
  label(sub+' · 已完成 '+done+' / '+matches.length+' 场',51,218,29,500,'#ddf9f0',685,'left')
  card(266,130+infoHeight)
  const values=[
    [36,370,s.flex>0?'场地预约':'活动时间',s.start+' – '+time(s,s.duration)],
    [406,208,'参赛人数',players.length+' 人'],
    [614,208,'总轮数',p.rounds+' 轮'],
    [822,222,'每人场数',p.games+' 场']
  ]
  for(const [x,w,title,value] of values){
    if(x>36)rect(x,296,2,70,rule)
    label(title,x+w/2,304,26,500,dim,w-28)
    label(value,x+w/2,357,39,700,ink,w-32)
  }
  if(periods.length){
    rect(62,392,956,2,rule)
    periods.forEach(({start,end,courts},i)=>{
      const columns=Math.min(3,periods.length-i+i%3),w=976/columns
      const x=52+(i%3)*w,y=402+Math.floor(i/3)*54
      const clock=t=>(t<s.start?'次日 ':'')+t
      const until=start<s.start?end:clock(end)
      rect(x+5,y,w-10,46,pale,10)
      label(clock(start)+'–'+until+' · '+courts+' 片',x+w/2,y+24,26,600,green,w-32)
    })
  }

  if(overtime){
    const y=392+periodHeight
    rect(62,y,956,56,'#fff1da',12)
    label('预约至 '+time(s,s.duration)+' · 预计 '+time(s,p.minutes)+' 结束 · 超出 '+overtime+' 分钟，请确认场地',540,y+29,26,600,'#86510d',924)
  }

  function team(list,x,y,won){
    const col=won?green:ink
    if(list.length>2){
      const avg=Math.round(list.reduce((sum,id)=>sum+ratings.get(id),0)*10/list.length)/10
      const start=y-19*list.length
      font(31,600)
      ctx.fillStyle=col;ctx.textAlign='center';ctx.textBaseline='middle'
      list.forEach((id,i)=>ctx.fillText(names.get(id),x,start+i*38,322))
      label('Elo 均分 '+avg,x,start+list.length*38,24,500,dim,312)
      return
    }
    const [a,b]=list.map(id=>names.get(id)),avg=teamMean(list,ratings)
    font(34,600)
    const wa=width(a),wb=width(b),size=Math.min(40,Math.floor(row*.25))
    if(row>125||wa+wb>287){
      const offset=Math.min(row*.29,52)
      label(a,x,y-offset,size,600,col,322)
      label(b,x,y,size,600,col,322)
      label('Elo 均分 '+avg,x,y+offset,24,500,dim,312)
    }else{
      const split=x+(wa-wb)/2
      label(a,split-17,y-17,34,600,col,wa+1,'right')
      label('/',split,y-17,29,500,'#87a59c',26)
      label(b,split+17,y-17,34,600,col,wb+1,'left')
      label('Elo 均分 '+avg,x,y+22,25,500,dim,312)
    }
  }
  function schedule(){
    let y=top
    rounds.forEach((list,r)=>{
      const h=blockHeight(list)
      card(y,h)
      rect(61,y+17,153,50,green,13)
      label('第 '+(r+1)+' 轮',137,y+43,29,700,'white',140)
      const start=roundTime(r,s,p),restWidth=paced?338:568
      if(paced){
        const end=roundEnd(r,s,p)
        label(start+'–'+(start.startsWith('次日')?end.slice(-5):end),234,y+44,33,700,ink,264,'left')
        rect(514,y+22,140,43,pale,11)
        label(p.slots[r].play+' 分钟',584,y+44,25,600,green,124)
      }else label(start,236,y+44,36,700,ink,197,'left')
      const used=new Set(list.flatMap(ids))
      const rest=players.filter(p=>!used.has(p.id))
      if(!list.length)label('全员休息',1014,y+44,27,600,green,restWidth,'right')
      else if(rest.length){
        const names=rest.map(p=>p.name).join('、')
        font(25,500)
        const note=width(names)<restWidth-94?'休息　'+names:rest.length+' 人休息'
        label(note,1014,y+44,27,500,dim,restWidth,'right')
      }
      let line=y+head
      list.forEach(m=>{
        const {c,a,b,score}=m,height=fixtureHeight(m),size=sideSize(m)
        rect(62,line,956,2,rule)
        const cy=line+height/2+2
        line+=height
        const left=score&&score[0]>score[1],right=score&&score[1]>score[0]
        const stacked=size===2&&row>180,cx=stacked?540:596
        const tag=size===4?'3v3 轮换':size===3?'3v3':gameType(m,players)==='女双'?'女双':''
        const court=stacked?540:116,ty=stacked?cy-row*.30:cy-(size===4?36:tag?20:0)
        rect(court-57,ty-22,114,44,pale,11)
        label((c+1)+'号场',court,ty+1,28,600,green,102)
        if(tag)label(tag,court,ty+46,25,600,green,120)
        if(size===4)label('3 上 1 换',court,ty+81,23,500,dim,120)
        const by=stacked?cy+row*.08:cy
        team(a,cx-(stacked?276:245),by,left)
        team(b,cx+(stacked?276:245),by,right)
        if(score){
          rect(cx-77,by-24,154,48,'#e9f8ef',12)
          label(score.join(' : '),cx,by+1,32,700,green,143)
        }else label('VS',cx,by+1,28,700,'#66837a',120)
      })
      y+=h+gap
    })
  }
  function ranks(){
    card(top,head+row*players.length)
    const sortKey=isElo?'live':order
    const cols=isElo?[
      ['place','排名',96,76],['name','球员',163,196],['rating','开赛分',420,104],
      joint?['night','表现分',536,116]:['played','已赛',533,92],['win','胜',636,72],['loss','负',709,72],
      ['delta','变化',815,115],['live',joint?'长期分':'最新分',958,130]
    ]:[
      ['rank','排名',96,80],['name','球员',154,190],['played','已赛',391,74],
      ['win','胜',465,66],['loss','负',535,66],['rate','胜率',640,124],
      ['points','得分',754,94],['against','失分',856,94],['diff','净胜分',969,114]
    ]
    for(const [k,t,x,w] of cols){
      if(k===sortKey)rect(x-w/2,top+16,w,52,pale,12)
      label(t,x,top+44,27,600,k===sortKey?green:dim,w,k==='name'?'left':'center')
    }
    const rows=isElo?elo(state).rows:ranking(state,order)
    rows.forEach((p,i)=>{
      const y=top+head+row*i,cy=y+row/2+1
      rect(62,y,956,2,rule)
      const medal=[null,['#ffe8a8','#82540b'],['#e2eaf2','#455975'],['#ffe3cc','#934d21']][isElo?p.place:p.rank]
      if(medal)rect(69,cy-27,54,54,medal[0],27)
      for(const [k,,x,w] of cols){
        let v=p[k]
        if(k==='night')v=p.played?v.toFixed(1):'—'
        if(k==='rate')v=p.played?(100*p.rate).toFixed(1)+'%':'—'
        if(k==='diff'&&v>0)v='+'+v
        const place=k==='rank'||k==='place'
        const strong=k===sortKey||place||k==='name'
        const color=place&&medal?medal[1]:!p.played&&!isElo?dim:k===sortKey?green:ink
        if(k==='delta'){
          const bg=v>0?pale:v<0?'#fff0e8':'#f4f7f6',fg=v>0?green:v<0?'#aa4b28':dim
          rect(x-50,cy-24,100,48,bg,12)
          label(v>0?'+'+v:v,x,cy,30,600,fg,94)
          continue
        }
        if(k==='name'){
          font(25,700)
          if(width(v)>w){
            const chars=Array.from(v),mid=Math.ceil(chars.length/2)
            label(chars.slice(0,mid).join(''),x,cy-15,26,700,color,w,'left')
            label(chars.slice(mid).join(''),x,cy+15,26,700,color,w,'left')
          }else label(v,x,cy,34,700,color,w,'left')
        }else label(v,x,cy,k==='live'?38:34,strong?700:500,color,w)
      }
    })
  }
  if(board)ranks()
  else schedule()
  const tie=['win','diff','points'].filter(k=>order!==k).map(k=>orders[k]).join('、')
  const run=s.maxRun?' · 最多连打 '+s.maxRun+' 场':''
  const times=paced?matches.map(m=>p.slots[m.r].play):[s.play]
  const shortest=Math.min(...times),longest=Math.max(...times)
  const minutes=shortest===longest?shortest:shortest+'–'+longest
  const gaps=paced?p.slots.slice(1).map((x,r)=>x.offset-p.slots[r].offset-p.slots[r].play):[]
  const minGap=Math.min(...gaps),maxGap=Math.max(...gaps)
  const spacing=gaps.length?' · 轮间 '+(minGap===maxGap?minGap:minGap+'–'+maxGap)+' 分钟':paced?'':' · 间隔 ≥ '+s.gap+' 分钟'
  const note=joint?'按长期分排名，变化为长期分减去开赛分，同分并列。':isElo?'按最新分排名，变化为最新分减去开赛分，同分并列。':board?'同分依次比较'+tie+'，相同则并列':'每场 '+minutes+' 分钟'+spacing+run+' · 均分按开赛 Elo 计算'
  label(note,48,H-45,25,500,dim,718,'left')
  const now=new Date(),pad=n=>String(n).padStart(2,'0')
  const stamp=pad(now.getMonth()+1)+'/'+pad(now.getDate())+' '+pad(now.getHours())+':'+pad(now.getMinutes())
  label('生成于 '+stamp,1032,H-45,24,500,dim,250,'right')
  return canvas
}
