// Only one activity is shared. No cross-room directory or browser backups on the server.
const headers = {'cache-control':'private, no-store','x-content-type-options':'nosniff','referrer-policy':'no-referrer'}
const reply = (v,status=200) => Response.json(v,{status,headers})
const fail = (msg,status=400) => reply({error:msg},status)
const randomKey = size => Array.from(crypto.getRandomValues(new Uint8Array(size)),b=>b.toString(16).padStart(2,'0')).join('')
const range=(x,min,max)=>Number.isInteger(x)&&x>=min&&x<=max
const goodScore=s=>Array.isArray(s)&&s.length===2&&s[0]!==s[1]&&s.every(p=>range(p,0,999))
const text=(s,n)=>typeof s==='string'&&s.length<=n&&s.trim()!==''&&!/[\u0000-\u001f]/.test(s)
const keyPattern=/^[a-zA-Z0-9_-]{1,40}$/
const take=(obj,keys)=>Object.fromEntries(keys.split(' ').filter(k=>Object.hasOwn(obj,k)).map(k=>[k,obj[k]]))
function cleanEvent(e){
  const check=ok=>{if(!ok)throw Error('invalid')}
  const s=take(e.settings,'title date start mode duration play gap courts target flex maxRun fill trio oneWomen sameType fullCourts ratingMode ratingWeight')
  const time=x=>typeof x==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(x)
  check(text(s.title,32)&&time(s.start)&&['similar','mixed','balanced'].includes(s.mode))
  check(!s.date||typeof s.date==='string'&&/^\d{4}-\d\d-\d\d$/.test(s.date)&&new Date(s.date).toISOString().slice(0,10)===s.date)
  for(const [k,v] of Object.entries({courts:[1,12],duration:[5,720],play:[3,120],gap:[0,60],target:[0,60]}))check(range(s[k],...v))
  if(s.maxRun!==undefined)check(range(s.maxRun,0,60))
  if(s.flex!==undefined)check(range(s.flex,0,30))
  if(s.fill!==undefined)check(['compact','play','rest'].includes(s.fill))
  if(s.trio!==undefined)check(['off','all','partial','rotate'].includes(s.trio))
  // Preserve absent fields for rooms created before joint ratings were available.
  if('ratingMode' in s)check(['joint','classic'].includes(s.ratingMode))
  if('ratingWeight' in s)check(range(s.ratingWeight,0,100))
  for(const k of ['oneWomen','sameType','fullCourts'])if(k in s)check(typeof s[k]==='boolean')
  if(e.settings.periods!==undefined){
    check(Array.isArray(e.settings.periods)&&range(e.settings.periods.length,1,60))
    s.periods=e.settings.periods.map(p=>{check(time(p.start)&&time(p.end)&&range(p.courts,1,12));return take(p,'start end courts')})
  }
  if(e.settings.hold!==undefined){
    check(Array.isArray(e.settings.hold)&&range(e.settings.hold.length,0,60))
    s.hold=e.settings.hold.map(p=>{check(range(p.offset,0,720)&&range(p.play,3,120));return take(p,'offset play')})
  }
  const seen=new Set(),counts=new Map(),slots=new Set(),playing=new Set()
  check(Array.isArray(e.players)&&range(e.players.length,4,64)&&Array.isArray(e.matches)&&range(e.matches.length,1,720))
  const players=e.players.map(({id,name,gender,rating})=>{
    check(typeof id==='string'&&keyPattern.test(id)&&!counts.has(id)&&text(name,16)&&!seen.has(name.trim()))
    check(['M','F'].includes(gender)&&range(rating,-50000,50000))
    counts.set(id,0);seen.add(name.trim())
    return {id,name,gender,rating}
  })
  const matches=e.matches.map(({r,c,a,b,score,lock,finishedAt})=>{
    const mid=r+'-'+c
    check(range(r,0,59)&&range(c,0,s.courts-1)&&!slots.has(mid))
    slots.add(mid)
    check(Array.isArray(a)&&Array.isArray(b)&&range(a.length,2,4)&&a.length===b.length)
    for(const i of [...a,...b]){
      const place=r+'/'+i
      check(counts.has(i)&&!playing.has(place))
      counts.set(i,counts.get(i)+1);playing.add(place)
    }
    const m={r,c,a,b,rev:0}
    if(lock===true)m.lock=true
    if(score!=null){
      check(goodScore(score));m.score=score
      if(range(finishedAt,1,8640000000000000))m.finishedAt=finishedAt
    }
    return m
  })
  check(new Set(counts.values()).size===1)
  const data={players,settings:s,matches,overrides:{},book:[],history:[]}
  if(e.liveStarts!=null)data.liveStarts=Object.fromEntries(Object.entries(e.liveStarts).filter(([r,n])=>matches.some(m=>String(m.r)===r)&&range(n,1,8640000000000000)))
  return data
}
const demoOwner=':yuju:device-test:'
function sample(){
  const players=Array.from({length:16},(_,i)=>({id:'demo'+(i+1),name:'球员'+String(i+1).padStart(2,'0'),gender:i%4===3?'F':'M',rating:1575-10*i}))
  const matches=[]
  for(let r=0;r<3;r++)for(let c=0;c<4;c++){
    const x=players.slice(4*c,4*c+4).map(p=>p.id)
    const other=x.splice(1+r,1)
    matches.push({r,c,a:[x.shift(),...other],b:x})
  }
  return cleanEvent({players,matches,settings:{title:'跨设备测试 · 匿名赛程',start:'19:00',duration:45,play:13,gap:2,courts:4,target:3,mode:'similar',ratingMode:'joint',ratingWeight:50}})
}
const view=(r,host)=>({id:r.id,rev:r.rev,locked:!!r.locked,updated:r.updated,data:JSON.parse(r.event),...(r.owner===demoOwner?{trial:true}:{}),...(host?{token:r.token}:{})})
const unavailable=()=>fail('活动不存在或邀请链接已更换，请向发起人索取新链接。',404)
const restricted=()=>fail('此操作仅限活动发起人。',403)
const login=()=>fail('请登录发起活动时使用的账号。',401)
export async function roomApi(request,db,userId){
  try{
    const origin=request.headers.get('origin')
    if(request.method!=='POST'||!/^application\/json(?:;|$)/i.test(request.headers.get('content-type')||''))return fail('请求格式错误。',415)
    if(request.headers.get('sec-fetch-site')==='cross-site'||(origin&&new URL(origin).host!==new URL(request.url).host))return restricted()
    if(Number(request.headers.get('content-length'))>512000)return fail('赛程过大。',413)
    let body
    try{
      const reader=request.body.getReader(),decoder=new TextDecoder()
      let length=0,raw=''
      for(;;){
        const {value,done}=await reader.read()
        if(done)break
        length+=value.length
        if(length>512000){await reader.cancel();return fail('赛程过大。',413)}
        raw+=decoder.decode(value,{stream:true})
      }
      body=JSON.parse(raw+decoder.decode())
    }catch{return fail('请检查请求格式。')}
    if(!body||typeof body!=='object')return fail('请求格式错误。')
    const {action,id,token}=body
    if(action==='list'){
      if(!userId)return login()
      const rows=await db.prepare('SELECT id,title,locked,updated FROM rooms WHERE owner=? ORDER BY updated DESC LIMIT 100').bind(userId).all()
      return reply({rooms:rows.results})
    }
    if(action==='trial'){
      // The only anonymous creation is a short-lived fixed example. No user content accepted.
      const data=sample(), now=Date.now()
      const row={id:randomKey(16),owner:demoOwner,token:randomKey(24),title:data.settings.title,event:JSON.stringify(data),rev:1,locked:0,updated:now}
      await db.prepare('DELETE FROM rooms WHERE owner=? AND updated<?').bind(demoOwner,now-86400000).run()
      const result=await db.prepare('INSERT INTO rooms (id, owner, token, title, event, rev, locked, updated) SELECT ?,?,?,?,?,1,0,? WHERE (SELECT COUNT(*) FROM rooms WHERE owner=?)<100')
        .bind(row.id,demoOwner,row.token,row.title,row.event,now,demoOwner).run()
      if(!result.meta.changes)return fail('测试名额暂满，请稍后重试。',429)
      return reply(view(row,true))
    }
    if(action==='create'){
      if(!userId)return login()
      let data
      try{data=cleanEvent(body.data)}catch{return fail('活动资料无效，请检查球员、场次、比分和评分设置。')}
      const row={id:randomKey(16),token:randomKey(24),title:data.settings.title,event:JSON.stringify(data),rev:1,locked:0,updated:Date.now()}
      const result=await db.prepare('INSERT INTO rooms (id, owner, token, title, event, rev, locked, updated) SELECT ?,?,?,?,?,1,0,? WHERE (SELECT COUNT(*) FROM rooms WHERE owner=?)<100')
        .bind(row.id,userId,row.token,row.title,row.event,row.updated,userId).run()
      if(!result.meta.changes)return fail('最多保留 100 场活动，请先备份并删除旧活动。',409)
      return reply(view(row,true))
    }
    const host=!token
    if(host&&!userId)return login()
    if(host?typeof id!=='string'||!/^[a-f0-9]{32}$/.test(id):typeof token!=='string'||!/^[a-f0-9]{48}$/.test(token))return unavailable()
    const access=host?'id=? AND owner=?':'token=?'
    const keys=host?[id,userId]:[token]
    if(!['score','get','lock','rotate','delete'].includes(action))return fail('操作无效。')
    if(!host&&!['get','score'].includes(action))return restricted()
    if(action==='delete'){
      const deleted=await db.prepare('DELETE FROM rooms WHERE id=? AND owner=?').bind(id,userId).run()
      return deleted.meta.changes?reply({ok:true}):unavailable()
    }
    // Commit to the observed room revision only. An unrelated match may win the
    // race, so reload before retrying and compare the edited fixture's own rev.
    for(let attempt=0;attempt<10;attempt++){
      const row=await db.prepare('SELECT * FROM rooms WHERE '+access).bind(...keys).first()
      if(!row||row.owner===demoOwner&&(host||Date.now()-row.updated>86400000))return unavailable()
      if(action==='get')return body.since===row.rev?reply({unchanged:true,rev:row.rev}):reply(view(row,host))
      if(action==='lock'){
        if(typeof body.locked!=='boolean')return fail('请选择记分状态。')
        row.locked=body.locked?1:0
      }else if(action==='rotate'){
        row.token=randomKey(24)
      }else{
        if(row.locked)return fail('已暂停记分，请联系发起人。',423)
        if(body.score!==null&&!goodScore(body.score))return fail('双方比分需为 0 到 999 的整数，不能平分。')
        if(body.score===null&&!host)return restricted()
        const data=JSON.parse(row.event),match=data.matches.find(m=>m.r+'-'+m.c===body.match)
        if(!match)return fail('未找到该场比赛。')
        if(match.rev!==body.rev)return fail('这场比分已更新，请查看最新比分。',409)
        if(match.score&&!host)return restricted()
        if(body.score===null){
          delete match.score;delete match.finishedAt
        }else{
          if(!match.score)match.finishedAt=Date.now()
          match.score=body.score
        }
        match.rev++
        row.event=JSON.stringify(data)
      }
      row.updated=Date.now()
      const result=await db.prepare('UPDATE rooms SET event=?, rev=rev+1, token=?, locked=?, updated=? WHERE '+access+' AND rev=?')
        .bind(row.event,row.token,row.locked,row.updated,...keys,row.rev).run()
      if(result.meta.changes){row.rev++;return reply(view(row,host))}
    }
    return fail('同时提交的人较多，请刷新后重试。',409)
  }catch{return fail('暂时无法连接活动数据库，请稍后重试。',503)}
}
