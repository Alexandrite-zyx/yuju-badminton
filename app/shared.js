;(() => {
  'use strict'
  const route = /^#(join|host)=([a-f0-9]+)$/.exec(location.hash)
  let room = null, credential = null, blocked = false, loading = false, posting = false
  let playerId = '', latest = 0, edit = null, errorTime = false
  const isHost = () => !!credential?.id
  const api = async data => {
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 11000)
    try {
      const res = await fetch('/api/room', {method:'POST',headers:{'content-type':'application/json'},
        credentials:'same-origin',cache:'no-store',body:JSON.stringify(data),signal:controller.signal})
      const message = await res.json()
      if(!res.ok)throw Object.assign(Error(message.error || '操作失败，请重试。'),{status:res.status})
      return message
    } catch(e){
      if(e.status)throw e
      throw Error('网络暂时不可用，请检查连接后重试。')
    } finally {clearTimeout(timeout)}
  }
  const titleOf = data => '<div class="roomTitle"><strong>'+esc(data.settings.title)+'</strong><small>'+
    (data.settings.date?esc(data.settings.date)+'　':'')+data.players.length+' 人　·　已记 '+data.matches.filter(m=>m.score).length+' / '+data.matches.length+' 场</small>'+
    '<small>评分规则　'+esc(ratingLabel(data.settings))+'</small></div>'
  const localGet = k=>{try{return localStorage.getItem(k)}catch{return null}}
  const localSet = (k,v)=>{try{localStorage.setItem(k,v); return true}catch{return false}}
  const whoKey = ()=> 'yuju:player:'+room.id
  const at = n => new Date(n).toTimeString().slice(0,8)
  const safe = f => async (...args) => {try{await f(...args)}catch(e){error(e.message)}}
  const noDraft = () => {
    if(tab==='players'&&draft&&JSON.stringify(draft)!==JSON.stringify(state.players)){
      say('请先保存球员名单。');return false
    }
    return true
  }
  function loginPrompt(){
    dialog('登录后管理活动','<p class="ask">发起人用 ChatGPT 账号登录，换手机后也能找到自己的活动。登录后请再次点「开启多人记分」。群友凭邀请链接就能报分，无需登录。</p>'+
      (stored?'':'<p class="ask">当前浏览器无法保存草稿，请先导出备份。</p>')+
      '<div class="hint">想先试试两台手机能否同步？'+btn('trialTeam','用匿名赛程试用','','plain')+'，不上传你的名单。测试活动 24 小时无人记分即失效。</div>',
      btn('close','取消','','btn')+'<a target="_top" class="btn primary signIn" href="/signin-with-chatgpt?return_to=%2F">登录 ChatGPT</a>')
  }
  async function owned(){
    try{return await api({action:'list'})}
    catch(e){if(e.status===401){loginPrompt();return null}throw e}
  }
  async function roomsList(){
    if(!room&&!noDraft())return
    const result=await owned()
    if(!result)return
    const list=result.rooms.map(x=>'<button class="roomRow" data-action="openHost" data-id="'+x.id+'">'+
      '<span><b>'+esc(x.title)+'</b><small>更新于 '+new Date(x.updated).toLocaleString('zh-CN',{hour12:false})+'</small></span><em>'+(x.locked?'只读':'可记分')+'</em></button>').join('')
    dialog('我的共享活动',list||'<p class="ask">你还没有共享活动。在本机排好赛程后，点「开启多人记分」。</p>',
      btn('close','关闭','','btn')+(room?btn('homeDraft','返回本机排阵','calendar','btn primary'):''))
  }
  function openHost(id){location.href='/#host='+id}
  async function publish(){
    if(room||!noDraft())return
    const info=await owned()
    if(!info)return
    dialog('开启多人记分',titleOf(state)+
      '<p class="ask">共享后，对阵和评分规则固定。需要调整评分时，请先回到「Elo 实力榜」修改。</p>'+
      '<p class="ask">本次对阵、参赛名单、开赛 Elo、评分规则和已有比分将保存到云端。其他活动、以往群赛和本机球员库不会上传。</p>'+
      '<p class="hint">拿到链接的人都能查看本次全员战绩，给未记分的场次报分。只有你可以更正或清除已提交的比分。建议使用昵称。</p>',
      foot('createShared','创建共享活动','users'))
  }
  async function createShared(){
    if(room||posting)return
    posting=true
    const b=document.querySelector('[data-action="createShared"]')
    b.disabled=true;b.textContent='正在创建…'
    try{
      const {settings,players,matches,liveStarts}=state
      const data={settings,players:players.map(({id,name,gender,rating})=>({id,name,gender,rating})),matches,liveStarts}
      const res=await api({action:'create',data})
      credential={id:res.id}
      history.replaceState(null,'','/#host='+res.id)
      dismiss();join(res);invite()
    }catch(e){
      if(e.status===401)return loginPrompt()
      error(e.status?e.message:'未能确认创建结果。请先查看「我的活动」，以免重复创建。')
    }finally{posting=false;b.disabled=false;b.textContent='创建共享活动'}
  }
  async function trialTeam(){
    if(posting||room)return
    posting=true
    try{
      const res=await api({action:'trial'})
      credential={token:res.token}
      history.replaceState(null,'','/#join='+res.token)
      dismiss();join(res);invite()
    }finally{posting=false}
  }
  const guestLink = () => location.origin+'/#join='+(credential.token||room.token)
  function invite(){
    if(!isHost()&&!room.trial)return
    const link=guestLink()
    let qr=''
    try{qr=inviteQR(link)}catch{}
    dialog('邀请球友', '<div class="invite">'+titleOf(state)+qr+'<p>扫码或把下方链接发到群里</p>'+
      '<input readonly aria-label="球友邀请链接" id="inviteLink" value="'+esc(link)+'">'+
      '<p class="caption">'+(room.trial?'仅含匿名示例，可在另一台设备上试填比分。24 小时无人记分即失效。':'凭链接可查看全员数据'+(room.locked?'，活动当前只读':'、填报未记分的比赛')+'。请勿公开转发。可在「管理」中更换链接。')+'</p></div>',
      btn('close','完成','','btn')+btn('copyLink','复制邀请链接','copy','btn primary'))
    $('inviteLink').onclick=()=>$('inviteLink').select()
  }
  async function copyLink(){
    const value=$('inviteLink').value
    try{await navigator.clipboard.writeText(value)}catch{
      $('inviteLink').select();$('inviteLink').setSelectionRange(0,value.length)
      try{if(!document.execCommand('copy'))throw Error()}catch{return error('请长按选中的链接复制。')}
    }
    const b=document.querySelector('[data-action="copyLink"]')
    if(b)b.textContent='已复制，可发到群里'
  }
  function manage(){
    if(!isHost())return
    const item=(action,name,desc,ic,cls='')=>'<button class="roomOption '+cls+'" data-action="'+action+'">'+icon(ic,21)+'<span><b>'+name+'</b><small>'+desc+'</small></span></button>'
    dialog('管理共享活动',titleOf(state)+
      item('inviteTeam','邀请球友','查看二维码、复制活动链接','users')+
      item('toggleTeam',room.locked?'恢复记分':'暂停记分',room.locked?'恢复所有人的报分权限':'全员只读，赛后可保留成绩供大家查看',room.locked?'unlock':'lock')+
      item('useTeam','保存到本机排阵','复制最新成绩，方便下次使用更新后的 Elo','calendar')+
      item('backup','下载活动备份','保存本次赛程、比分、开赛 Elo 和评分规则','download')+
      item('roomsList','我的共享活动','查看或切换自己发起的比赛','list')+
      item('rotateTeam','更换邀请链接','原链接立即失效，需要重新邀请球友','refresh')+
      item('deleteTeam','删除云端活动','无法恢复，建议先下载备份','bin','danger'),
      btn('homeDraft','返回本机排阵','','btn push')+btn('close','关闭','','btn primary'))
  }
  function useTeam(){
    ask('保存到本机排阵','副本保留云端比分和评分规则（'+ratingLabel(state.settings)+'）。本机原赛程会归档，复制后两边独立记分。后续要继续多人记分，请从「我的活动」打开共享赛程。',safe(async()=>{
      const currentRoom=await api({action:'get',...credential})
      const prev=readData()
      const next=checkState({...currentRoom.data,priorResults:prev.priorResults,book:prev.book,history:[snapshotOf(prev),...prev.history]})
      if(!localSet(key,JSON.stringify(next)))return say('本机空间不足，请下载备份。')
      location.replace('/')
    }),'保存副本')
  }
  function newLink(){ask('更换邀请链接','原链接会立即失效，原有比分全部保留。需要把新链接发给群友。',()=>admin('rotate'),'确认更换')}
  function removeRoom(){
    ask('删除共享活动','将永久删除云端的「'+state.settings.title+'」和所有比分，所有手机上的链接都会失效。',()=>admin('delete'),'确认删除')
  }
  async function admin(action){
    if(!isHost()||posting)return
    posting=true
    try{
      const result=await api({...credential,action,locked:!room.locked})
      if(action==='delete'){location.replace('/');return}
      dismiss();accept(result)
      if(action==='rotate')invite()
      else say(room.locked?'已暂停记分，所有人只读':'已恢复记分')
    }catch(e){error(e.message)}finally{posting=false}
  }
  function statusLine(){
    const el=$('roomStatus')
    if(!el||!room)return
    el.classList.toggle('offline',!!errorTime)
    el.textContent=errorTime?'连接中断，正在重试':(room.locked?'只读':'已同步')+' · '+at(latest)
  }
  function top(){
    const el=$('syncTop')
    const right=(...a)=>btn(...a)
    if(!room){
      el.innerHTML='<div class="localBar"><div class="modeLabel">'+icon('calendar',20)+'<b>本机排阵</b><span>确认赛程后，邀请球友一起记分</span></div>'+
        '<div class="syncActions">'+right('restore','导入备份','download','plain')+right('roomsList','我的活动','list','plain')+right('startShared','开启多人记分','users','btn primary')+'</div></div>'
      return
    }
    const me=player(playerId)
    el.innerHTML='<div class="sharedBar"><div class="modeLabel">'+icon('users',20)+'<b>'+(isHost()?'发起人':'多人记分')+'</b>'+
        '<button id="roomStatus" data-action="syncNow" aria-label="刷新赛程"></button></div>'+
        '<div class="syncActions">'+(me?btn('tab',esc(me.name)+' · 我的赛程','','plain','mine'):btn('chooseMe','选择我的名字','','plain'))+
        ib('syncNow','refresh','','立即刷新')+'</div></div>'
    statusLine()
  }
  function sharedPanel(){
    if(!room)return
    $('tools').innerHTML=btn('export','导出','export','btn compact','','导出与备份')+
      (isHost()?btn('teamAdmin','管理','settings','btn')+btn('inviteTeam','邀请球友','users','btn primary'):
      room.trial?btn('inviteTeam','邀请试用','users','btn primary'):btn('teamInfo','记分说明','info','btn'))
    $('footer').innerHTML='<div>'+icon('saved',16)+'<span>云端记分 · 本次对阵已固定</span></div>'+
      '<div>'+btn('teamInfo','记分说明','info','plain')+(isHost()?btn('roomsList','我的活动','list','plain'):btn('homeDraft','返回首页','','plain'))+'</div>'
    if(tab==='mine')personalPanel()
    if(tab==='strength'){
      const tip=$('screen').querySelector('.rosterTip'),note=$('screen').querySelector('.tablewrap.power + .caption')
      if(tip)tip.textContent='点球员姓名查看搭档、对手和实力记录。'
      if(note)note.textContent='所有设备根据已提交的比分同步重算。本次对阵、开赛分和评分规则固定。'
    }
  }
  function teamInfo(){
    const rule=isJoint(state.settings)
      ? '根据已记分的比赛联合估计本次表现，按更新比例将表现分与开赛分的差额计入长期 Elo。'
      : '按轮次逐场重算 Elo。'
    dialog('多人记分说明','<div class="help"><h3>大家共用一份赛程</h3><p>前台页面约每 4 秒检查更新。点同步时间可手动刷新。请在网络正常时提交，以显示已同步为准。</p><h3>谁能记分</h3><p>持邀请链接的球友可查看全员成绩、填报未记分的比赛。选名字只用来筛选个人视图。比分以首次成功提交为准，改分或撤销请找发起人。</p><h3>'+esc(ratingLabel(state.settings))+'</h3><p>'+rule+'各设备共用同一规则，共享期间对阵和评分设置均已固定。</p></div>',btn('close','知道了','','btn primary'))
  }
  function chooseMe(){
    dialog('选择我的名字','<p class="caption">仅用于本机筛选赛程和数据，随时可以切换。</p><div class="teamNames">'+
      state.players.map(p=>'<button class="teamName '+(p.id===playerId?'selected':'')+'" data-action="pickMe" data-id="'+p.id+'">'+avatar(p)+'<span>'+esc(p.name)+'</span></button>').join('')+'</div>')
  }
  function pickMe(id){
    if(!player(id))return
    playerId=id;localSet(whoKey(),id);dismiss();toTab('mine')
  }
  function personalPanel(){
    const p=player(playerId)
    if(!p){
      $('screen').innerHTML='<div class="chooseBox"><h2>我的比赛</h2><p>选择名字，查看上场时间、个人成绩和 Elo。</p>'+btn('chooseMe','选择我的名字','users','btn primary')+'</div>'
      return
    }
    const power=sheet.byId.get(p.id),stats=ranking(state).find(x=>x.id===p.id)
    const games=state.matches.filter(m=>ids(m).includes(p.id)).sort((a,b)=>a.r-b.r)
    const next=games.find(m=>!m.score)
    const pl=plan(state.players.length,state.settings)
    const value=(name,v)=>'<div><strong>'+v+'</strong><small>'+name+'</small></div>'
    $('screen').innerHTML='<div class="myHead">'+avatar(p)+'<h2>'+esc(p.name)+'</h2>'+btn('chooseMe','切换球员','','plain')+
      '<div class="actions">'+btn('myDetail','个人复盘','pulse','btn')+'</div></div>'+
      '<div class="myStats">'+value('已赛 / 总场',stats.played+' / '+games.length)+value('胜 / 负',stats.win+' / '+stats.loss)+
      value('净胜分',signed(stats.diff))+value('最新 Elo',power.live)+'</div>'+
      '<p class="myRating"><span>'+esc(ratingLabel(state.settings))+'</span><span>开赛 '+p.rating+
        (isJoint(state.settings)&&power.played?'　表现 '+power.night.toFixed(1):'')+'　变化 '+signed(power.delta)+'</span></p>'+
      '<div class="myTip">'+icon(next?'clock':'check',19)+(next?'下一场待记分 · 第 '+(next.r+1)+' 轮　'+slotLabel(next.r,state.settings,pl)+'　'+(next.c+1)+' 号场':'你的比赛已全部记分')+'</div>'+
      '<div class="myGames">'+games.map(m=>{
        const left=m.a.includes(p.id), mates=(left?m.a:m.b).filter(x=>x!==p.id), others=left?m.b:m.a
        const score=m.score&&(left?m.score:m.score.slice().reverse())
        return '<button class="myRow '+(m===next?'next':'')+'" data-action="score" data-id="'+mid(m)+'">'+
          '<span><small>第 '+(m.r+1)+' 轮 · '+roundTime(m.r,state.settings,pl)+' · '+(m.c+1)+' 号场 · '+gameType(m)+'</small>'+
          '<b>搭档　'+esc(names(mates))+'</b><span>对手　'+esc(names(others))+'</span></span>'+
          '<strong class="'+(score&&score[0]<score[1]?'down':'')+'">'+(score?score.join(' : '):room.locked?'待赛':'录入比分')+'</strong></button>'
      }).join('')+'</div>'
  }
  const baseRender=render, baseCard=card
  render=()=>{
    baseRender()
    top();sharedPanel()
  }
  card=m=>{
    const html=baseCard(m)
    if(!room)return html
    if(room.locked||m.score&&!isHost())return html.replace('修改比分','查看比分').replace('录入比分','查看对阵')
    return html
  }
  const baseScore=handlers.score,baseSave=handlers.scoreSave,baseClear=handlers.unscore
  function showScore(id){
    if(!room)return baseScore(id)
    const m=findMatch(id)
    if(!m)return
    if(room.locked||m.score&&!isHost()){
      const text=m.score?'比分已确认。如需更正，请联系发起人。':'当前只读，发起人恢复记分后可提交比分。'
      dialog('第 '+(m.r+1)+' 轮 · '+(m.c+1)+' 号场',
        '<div class="scoreRead">'+[m.a,m.b].map((g,i)=>'<div><b>'+esc(names(g))+'</b><strong>'+(m.score?.[i]??'—')+'</strong></div>').join('')+'</div><p class="caption">'+esc(ratingLabel(state.settings))+'</p><p class="ask">'+text+'</p>',btn('close','关闭','','btn primary'))
      return
    }
    edit={id,rev:m.rev}
    baseScore(id)
    $('modal').querySelector('.caption').textContent=ratingLabel(state.settings)+'　'+(isHost()?'保存后将同步全员排名和 Elo，对阵不变。':'请核对左右两队和比分。提交后，只有发起人能更正。')
    $('modal').querySelector('[data-action="scoreSave"] span').textContent='提交比分'
  }
  async function scorePost(id,clear=false){
    if(posting||!edit||edit.id!==id)return
    const score=clear?null:[0,1].map(i=>$('score'+i).valueAsNumber)
    if(score&&!score.every(x=>num(x,0,999)))return error('请填写双方得分，使用 0 至 999 的整数。')
    if(score&&score[0]===score[1])return error('比分不能相同。')
    const button=$('modal').querySelector('[data-action="scoreSave"],[data-action="confirm"]')
    const before=button?.innerHTML
    if(button){button.disabled=true;button.textContent='提交中…'}
    posting=true
    try{
      const result=await api({...credential,action:'score',match:id,rev:edit.rev,score})
      if(button?.isConnected)dismiss()
      edit=null
      accept(result)
      say(clear?'已清除比分，全员成绩已更新':'已同步比分，全员成绩已更新')
    }catch(e){
      if([409,403,423].includes(e.status)){
        if(button?.isConnected)dismiss()
        await sync()
        const result=findMatch(id)?.score
        say((result?'最新比分 '+result.join(' : ')+'，':'')+e.message)
      }else if(e.status===404)failScreen(e)
      else error(e.status?e.message:'提交结果未确认，请检查网络，刷新核对后再试。')
    }finally{
      posting=false
      if(button?.isConnected){button.disabled=false;button.innerHTML=before}
    }
  }
  Object.assign(handlers,{
    roomsList:safe(roomsList),startShared:safe(publish),createShared:safe(createShared),openHost,trialTeam:safe(trialTeam),
    inviteTeam:invite,copyLink:safe(copyLink),teamAdmin:manage,teamInfo,chooseMe,pickMe,
    homeDraft:()=>location.assign('/'),useTeam,rotateTeam:newLink,deleteTeam:removeRoom,
    toggleTeam:()=>admin('lock'),syncNow:()=>sync(true),myDetail:()=>rcIndividual('now',playerId),
    score:showScore,scoreSave:id=>room?scorePost(id):baseSave(id),
    unscore:id=>room?dialog('清除本场比分','<p class="ask">清除后将重新计算排名和 Elo，群友可为本场重新报分。</p>',foot('eraseShared','清除比分','',id)):baseClear(id),
    eraseShared:id=>scorePost(id,true)
  })
  function accept(res){
    if(blocked)return
    latest=Date.now();errorTime=false
    if(res.unchanged||room&&res.rev<=room.rev){statusLine();return}
    const first=!room
    const value=checkState(res.data)
    const wasDone=room&&finished()===state.matches.length
    const left=document.querySelector('.tablewrap,.rcScroll')?.scrollLeft||0
    state=value;room=res
    if(first){
      playerId=localGet(whoKey())||''
      current=state.matches.find(m=>!m.score)?.r??0
      tab='schedule';draft=null;undoState=null
      const old={...tabs}
      for(const k of Object.keys(tabs))delete tabs[k]
      Object.assign(tabs,{schedule:old.schedule,mine:['我的比赛','racket'],rank:old.rank,strength:old.strength,recap:old.recap})
      document.body.className='sharedRoom'+(isHost()?' teamOwner':' teamGuest')
      document.title=state.settings.title+' · 羽局'
      // No local mutations in a shared room. The server independently enforces every write.
      for(const k of ['launch','settings','restore','priorImport','priorOnly','edit','tune','ratingSetup','saveRatingSetup','lock','smart','planTime','history','liveApply','liveReset','undo'])handlers[k]=teamInfo
      handlers.liveInfo=teamInfo
      $('file').disabled=true
      $('priorFile').disabled=true
      window.scrollTo(0,0)
    }
    const personalOpen=$('rcChoose')?.value,filterId=$('filter')?.value
    const view=rcMenus.get('now')
    render()
    if(view&&tab==='recap'){rcMenus.set('now',view);$('screen').innerHTML=rcPanel('now',false)}
    if(left){const table=document.querySelector('.tablewrap,.rcScroll');if(table)table.scrollLeft=left}
    if($('modal').open&&personalOpen)rcIndividual('now',personalOpen)
    if($('modal').open&&filterId!==undefined)listGames(filterId)
    if($('modal').open&&$('score0')&&edit){
      const outdated=room.locked||findMatch(edit.id)?.rev!==edit.rev
      const b=$('modal').querySelector('[data-action="scoreSave"]')
      if(b&&outdated){b.disabled=true;error('这一场已更新或暂停了记分。请关闭后重新查看。')}
    }
    if(!first&&!wasDone&&finished()===state.matches.length)say('全部比赛已结束，可查看赛后复盘。')
    if(!first&&$('modal').open&&$('inviteLink')&&$('inviteLink').value!==guestLink())invite()
  }
  function failScreen(e){
    blocked=true;dismiss()
    document.body.className='teamBoot'
    $('teamLoad').innerHTML='<strong>羽局</strong><p>'+esc(e.message)+'</p><div class="syncActions"><a class="btn signIn" href="/">返回首页</a>'+
      (e.status===401?'<a class="btn primary signIn" href="/signin-with-chatgpt?return_to='+encodeURIComponent('/'+location.hash)+'" target="_top">登录</a>':'<button class="btn primary" data-action="retryRoom">重新连接</button>')+'</div>'
  }
  handlers.retryRoom=()=>location.reload()
  async function sync(manual=false){
    if(!credential||blocked||loading)return
    loading=true
    try{
      const data=await api({action:'get',...credential,since:room?.rev})
      accept(data)
      if(manual)say('已同步最新赛程')
    }catch(e){
      if(!room||[401,403,404].includes(e.status))return failScreen(e)
      errorTime=true;statusLine()
      if(manual)say(e.message)
    }finally{loading=false}
  }
  function join(value){accept(value);watch()}
  function watch(){
    setInterval(()=>{if(!document.hidden&&!posting)sync()},4000)
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)sync()})
    window.addEventListener('pageshow',()=>sync())
    window.addEventListener('online',()=>sync())
  }
  window.addEventListener('hashchange',()=>location.reload())
  if(route){
    credential=route[1]==='host'?{id:route[2]}:{token:route[2]}
    sync();watch()
  }else if(document.body.classList.contains('teamBoot'))failScreen(Error('活动链接不完整，请向发起人重新索取。'))
  else top()
})()
