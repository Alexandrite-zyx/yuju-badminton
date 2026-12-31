// npm test runs against a new in-memory SQLite database.
// Uses the production API and SQL migrations against isolated in-memory SQLite.
// The test origin is inert: all requests go straight to a function, not fetch().
import { DatabaseSync } from 'node:sqlite'
import { readFileSync, readdirSync } from 'node:fs'
import { compileFunction, runInNewContext } from 'node:vm'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { roomApi } from '../app/room-api.mjs'

const here = name => new URL(name, import.meta.url)
const read = name => readFileSync(here(name), 'utf8')
const migrations = readdirSync(here('../drizzle/')).filter(f => f.endsWith('.sql')).sort()
assert(migrations.length, 'No SQL migrations found')

function memoryDB(t) {
  const sqlite = new DatabaseSync(':memory:')
  t.after(() => sqlite.close())
  for (const file of migrations) {
    for (const sql of read('../drizzle/' + file).split('--> statement-breakpoint')) {
      if (sql.trim()) sqlite.exec(sql)
    }
  }
  function prepare(sql, args = []) {
    const stmt = sqlite.prepare(sql)
    const execute = () => {
      const results = stmt.all(...args)
      const {changes, last_row_id} = sqlite.prepare('SELECT changes() AS changes, last_insert_rowid() AS last_row_id').get()
      return { success: true, results, meta: { changes, last_row_id } }
    }
    return {
      bind: (...bindings) => prepare(sql, bindings),
      async first(column) {
        const row = stmt.get(...args)
        if (!row) return null
        return column ? row[column] : row
      },
      async all() {return execute()},
      async run() {return execute()},
      execute,
    }
  }
  return {
    prepare,
    async batch(stmts) {
      sqlite.exec('BEGIN')
      try {
        const results = stmts.map(s => s.execute())
        sqlite.exec('COMMIT')
        return results
      } catch (e) {
        sqlite.exec('ROLLBACK')
        throw e
      }
    },
  }
}

const bundle = read('../app/client.html').split('<script>')[1].split('</script>')[0]
const engine = bundle.split("const key='yuju:team:draft:1'")[0]
const example = JSON.parse(runInNewContext(engine +
  '\n;JSON.stringify(validate({players:defaultRoster(),settings:initial,matches:openingDraw,overrides:{}}))', {}))
const owner = 'test-organizer-a', other = 'test-organizer-b'
const demo = title => {
  const data = structuredClone(example)
  data.settings.title = title
  return data
}
const slot = m => m.r + '-' + m.c
const game = (room, key) => room.data.matches.find(m => slot(m) === key)
const points = (room, key) => game(room,key).score ?? null
const post = (access, match, score, rev = 0) => ({ action:'score', ...access, match, score, rev })

function client(t) {
  const db = memoryDB(t)
  async function request(body, userId = null) {
    const request = new Request('https://example.org/api/room', {
      method:'POST', headers:{ Origin:'https://example.org', 'Content-Type':'application/json' },
      body:JSON.stringify(body),
    })
    const response = await roomApi(request, db, userId)
    assert(response instanceof Response)
    const text = await response.text()
    const result = text ? JSON.parse(text) : {}
    assert(response.status < 500, body.action + ' unexpected server error: ' + text.slice(0,160))
    return {ok:response.ok, status:response.status, result}
  }
  async function ok(body,userId) {
    const reply = await request(body,userId)
    assert(reply.ok, body.action + ' expected success, got ' + reply.status + ' ' + JSON.stringify(reply.result).slice(0,160))
    return reply.result
  }
  async function deny(body,userId) {
    const reply = await request(body,userId)
    assert(reply.status >= 400 && reply.status < 500, body.action + ' should be denied')
    assert(!reply.result.data, 'Denied request exposed event data')
  }
  return { request, ok, deny,
    create: (title = '周末轮转赛',userId = owner) => ok({action:'create',data:demo(title)},userId),
    watch: token => ok({action:'get',token}),
    manage: id => ok({action:'get',id},owner),
  }
}

test('Trial is anonymous, accepts no shared data and works in the existing scheduler',async t=>{
  const {ok,watch,deny}=client(t)
  const result=await ok({action:'trial',data:{players:[{name:'BAD'}]}})
  assert.equal(result.trial,true)
  assert.equal(result.data.settings.ratingMode,'joint')
  assert.equal(result.data.settings.ratingWeight,50)
  assert(!JSON.stringify(result).includes('BAD'))
  runInNewContext(engine+';validate(current)',{current:result.data})
  const n=await ok(post({token:result.token},'0-0',[21,15]))
  assert.equal(n.rev,2)
  assert.deepEqual(points(await watch(result.token),'0-0'),[21,15])
  await deny({action:'lock',token:result.token,locked:true})
})

test('A shared event keeps its rating rule through scoring and corrections, including legacy events',async t=>{
  const {ok,watch,manage}=client(t)
  const measure = data => JSON.parse(runInNewContext(engine +
    '\n;JSON.stringify({rule:ratingLabel(eventData.settings),rows:elo(validate(eventData)).rows})',{eventData:data}))
  const original = demo('匿名积分赛')
  delete original.settings.ratingMode
  delete original.settings.ratingWeight
  for(const [options,label] of [
    [{},'经典 Elo'],
    [{ratingMode:'classic',ratingWeight:31},'经典 Elo'],
    [{ratingMode:'joint'},'双打联合评分 · 50%'],
    ...[0,37,100].map(ratingWeight=>[{ratingMode:'joint',ratingWeight},'双打联合评分 · '+ratingWeight+'%'])
  ]){
    const data=structuredClone(original)
    Object.assign(data.settings,options)
    const {id,token}=await ok({action:'create',data},owner)
    const key=slot(data.matches[0])
    const result=await ok({...post({token},key,[21,14]),settings:{ratingMode:'joint',ratingWeight:77}})
    data.matches[0].score=[21,14]
    const expected=measure(data)
    assert.equal(expected.rule,label)
    assert.equal(expected.rows.some(p=>p.delta!==0),options.ratingWeight!==0)
    for(const view of [result,await watch(token),await manage(id)]){
      assert.deepEqual(view.data.settings,data.settings)
      assert.deepEqual(measure(view.data),expected)
    }
    await ok(post({id},key,[14,21],1),owner)
    data.matches[0].score=[14,21]
    assert.deepEqual(measure((await watch(token)).data),measure(data))
    await ok(post({id},key,null,2),owner)
    const cleared=await watch(token)
    assert.deepEqual(cleared.data.settings,data.settings)
    assert(measure(cleared.data).rows.every(p=>p.delta===0))
  }
})

test('The room API rejects unknown modes and invalid percentages without publishing',async t=>{
  const {ok,deny}=client(t)
  for(const invalid of [
    ...['',null,1,{},'unknown'].map(ratingMode=>({ratingMode})),
    ...[-1,101,50.5,null,'50',false,{}].map(ratingWeight=>({ratingMode:'joint',ratingWeight}))
  ]){
    const data=demo('匿名校验')
    Object.assign(data.settings,invalid)
    await deny({action:'create',data},owner)
  }
  assert.deepEqual((await ok({action:'list'},owner)).rooms,[])
})

test('The host publishes, views and copies a fixed joint rating without publishing local history',async t=>{
  const {request,watch,ok}=client(t)
  const data=demo('匿名共享')
  Object.assign(data.settings,{ratingMode:'joint',ratingWeight:37})
  data.priorResults=[{name:data.players[0].name,totals:[5,3,17]}]
  let saved=JSON.stringify(data), published
  const nodes=new Map()
  const el=id=>{
    if(!nodes.has(id))nodes.set(id,{
      style:{},classList:{contains:()=>false,toggle(){}},querySelector:el,
      showModal(){this.open=true},close(){this.open=false},scrollIntoView(){}
    })
    return nodes.get(id)
  }
  const storage={getItem:k=>k==='yuju:team:draft:1'?saved:null,setItem(k,v){if(k==='yuju:team:draft:1')saved=v}}
  const fetchRoom=async(url,options)=>{
    assert.equal(url,'/api/room')
    const body=JSON.parse(options.body)
    if(body.action==='create')assert(!body.data.priorResults)
    const reply=await request(body,owner)
    if(body.action==='create')published=reply.result
    return Response.json(reply.result,{status:reply.status})
  }
  // Exercise the production handlers with a local API, no real DOM or polling timers.
  const start=compileFunction(bundle+'\n;'+read('../app/shared.js')+
    '\n;return {handlers,get rows(){return sheet.rows},get confirmCopy(){return afterConfirm}}',
    ['document','window','location','history','localStorage','fetch','setInterval'])
  const app=start({getElementById:el,body:el('body'),querySelector:el,addEventListener(){}},
    {scrollTo(){},addEventListener(){},setInterval(){}},{origin:'https://example.org',replace(){}},
    {replaceState(){}},storage,fetchRoom,()=>{})
  const h=app.handlers
  await h.startShared()
  assert.match(el('modal').innerHTML,/双打联合评分 · 37%/)
  await h.createShared()
  assert.equal(el('body').className,'sharedRoom teamOwner')
  assert.equal(h.ratingSetup,h.teamInfo)
  assert.equal(h.saveRatingSetup,h.teamInfo)
  const {token}=published
  const m=data.matches[0]
  await ok(post({token},slot(m),[21,10]))
  await h.syncNow()
  h.pickMe(m.a[0])
  assert.match(el('screen').innerHTML,/双打联合评分 · 37%/)
  assert.doesNotMatch(el('screen').innerHTML,/NaN|undefined/)
  h.useTeam()
  await app.confirmCopy()
  const copy=JSON.parse(saved)
  assert.deepEqual(copy.settings,data.settings)
  assert.deepEqual(copy.priorResults,data.priorResults)
  assert(!Object.hasOwn((await watch(token)).data,'priorResults'))
  assert.deepEqual(copy.history[0].settings,data.settings)
  assert.deepEqual(JSON.parse(runInNewContext(engine+';JSON.stringify(elo(validate(eventData)).rows)',{eventData:copy})),app.rows)
})

test('Only signed-in hosts create and list their own events; guest access stays room-specific',async t => {
  const {ok,deny,create,watch,manage} = client(t)
  await deny({action:'create',data:example})
  const a = await create('甲组轮转赛')
  const b = await create('乙组轮转赛', other)
  assert(a.id && a.token && b.id && b.token)
  assert.notEqual(a.id,b.id)
  assert.notEqual(a.token,b.token)
  assert.deepEqual((await ok({action:'list'},owner)).rooms.map(x=>[x.id,x.title]), [[a.id,'甲组轮转赛']])
  assert.deepEqual((await ok({action:'list'},other)).rooms.map(x=>[x.id,x.title]), [[b.id,'乙组轮转赛']])
  await deny({action:'get',id:a.id})
  await deny({action:'get',id:a.id},other)
  await deny({action:'get',token:a.id})
  await deny({action:'get'})
  const visitor = await watch(a.token)
  assert.equal(visitor.data.settings.title,'甲组轮转赛')
  assert(!visitor.token && !JSON.stringify(visitor).includes(owner))
  assert.equal((await manage(a.id)).token,a.token)
  await deny(post({id:a.id},'0-0',[21,15]),other)
  await ok(post({token:a.token},'0-0',[21,15]))
  assert.equal(points(await watch(b.token),'0-0'),null)
})

test('Independent courts save concurrently; 16 clients see the same draw, score, and Elo',async t => {
  const {ok,create,watch,manage} = client(t)
  const room = await create()
  const {id,token} = room
  const games = room.data.matches.slice(0,3)
  const scores = [[21,15],[10,15],[10,8]]
  await Promise.all(games.map((m,i) => ok(post({token},slot(m),scores[i]))))
  const master = await manage(id)
  assert(master.rev >= room.rev+3)
  const views = await Promise.all(Array.from({length:16},() => watch(token)))
  for (const view of views) {
    assert.equal(view.rev,master.rev)
    assert.deepEqual(view.data.matches,master.data.matches)
    assert.deepEqual(view.data.matches.map(({r,c,a,b})=>({r,c,a,b})),example.matches.map(({r,c,a,b})=>({r,c,a,b})))
  }
  for (const [i,m] of games.entries()) {
    const stored = game(master,slot(m))
    assert.deepEqual(stored.score,scores[i])
    assert.equal(stored.rev,1)
    assert(Number.isSafeInteger(stored.finishedAt) && stored.finishedAt > 0)
  }
  const stats = view => JSON.parse(runInNewContext(engine +
    '\n;JSON.stringify(elo(validate(eventData)).rows)', {eventData:view.data}))
  const rows = stats(master)
  assert.equal(rows.reduce((sum,p)=>sum+p.played,0),12)
  assert.equal(rows.reduce((sum,p)=>sum+p.win,0),6)
  assert.equal(rows.reduce((sum,p)=>sum+p.delta,0),0)
  assert.deepEqual(stats(views[0]),rows)
})

test('Competing first submissions choose a single result; only host can correct or clear it',async t => {
  const {ok,deny,request,create,watch} = client(t)
  const {id,token} = await create()
  const scores = [[21,8],[9,21],[15,10],[8,10]]
  const attempts = await Promise.all(scores.map(sc => request(post({token},'0-0',sc))))
  assert.equal(attempts.filter(r=>r.ok).length,1)
  const first = await watch(token)
  assert.deepEqual(points(first,'0-0'), scores[attempts.findIndex(r=>r.ok)])
  assert.equal(game(first,'0-0').rev,1)
  await deny(post({token},'0-0',[21,19],1))
  await deny(post({token},'0-0',null,1))
  await deny(post({id},'0-0',[21,19],0),owner)
  await ok(post({id},'0-0',[21,19],1),owner)
  const fixed = await watch(token)
  assert.deepEqual(points(fixed,'0-0'),[21,19])
  assert.equal(game(fixed,'0-0').rev,2)
  assert.equal(game(fixed,'0-0').finishedAt,game(first,'0-0').finishedAt)
  await deny(post({id},'0-0',null,1),owner)
  await ok(post({id},'0-0',null,2),owner)
  const cleared = game(await watch(token),'0-0')
  assert(!cleared.score && !cleared.finishedAt)
  assert.equal(cleared.rev,3)
  await deny(post({token},'0-0',[21,19],0))
  await ok(post({token},'0-0',[15,10],3))
  assert.deepEqual(points(await watch(token),'0-0'),[15,10])
})

test('Scores and match revisions are validated without changing any saved result',async t => {
  const {deny,create,watch} = client(t)
  const {token} = await create()
  const before = await watch(token)
  for (const score of [[0,0],[-1,1],[10.5,10],[1000,2],[21,'15'],[10],[10,0,11],[],{}]) {
    await deny(post({token},'0-0',score))
  }
  for (const rev of [2,-1,0.25,'0',null]) await deny(post({token},'0-0',[21,18],rev))
  await deny(post({token},'99-99',[21,18]))
  const after = await watch(token)
  assert.equal(after.rev,before.rev)
  assert.deepEqual(after.data,before.data)
})

test('Host can lock, reopen, rotate invite, and delete; old links lose both read and write access',async t => {
  const {ok,deny,create,watch,manage} = client(t)
  const {id,token} = await create()
  for (const action of ['lock','rotate','delete']) {
    await deny({action,id,locked:true},other)
    await deny({action,token,locked:true})
  }
  await ok({action:'lock',id,locked:true},owner)
  assert.equal((await watch(token)).locked,true)
  await deny(post({token},'0-0',[15,7]))
  await ok({action:'lock',id,locked:false},owner)
  assert.equal((await watch(token)).locked,false)
  await ok(post({token},'0-0',[15,7]))
  await ok({action:'rotate',id},owner)
  const fresh = (await manage(id)).token
  assert(fresh && fresh!==token)
  await deny({action:'get',token})
  await deny(post({token},'0-1',[15,9]))
  assert.deepEqual(points(await watch(fresh),'0-0'),[15,7])
  await ok(post({token:fresh},'0-1',[15,9]))
  await ok({action:'delete',id},owner)
  await deny({action:'get',token:fresh})
  await deny({action:'get',id},owner)
  await deny(post({token:fresh},'0-2',[21,12]))
  assert.equal((await ok({action:'list'},owner)).rooms.length,0)
})

test('Polling only returns a changed snapshot when necessary, and still checks invite access',async t => {
  const {ok,deny,create} = client(t)
  const {id,token,rev} = await create()
  const poll = since => ({action:'get',token,since})
  const same = await ok(poll(rev))
  assert(same.unchanged && !same.data)
  await ok(post({token},'0-0',[21,13]))
  const next = await ok(poll(rev))
  assert(next.rev > rev)
  assert.deepEqual(points(next,'0-0'),[21,13])
  assert((await ok(poll(next.rev))).unchanged)
  const locked = await ok({action:'lock',id,locked:true},owner)
  assert((await ok(poll(next.rev))).locked)
  const fresh = await ok({action:'rotate',id},owner)
  assert(fresh.rev > locked.rev)
  await deny(poll(fresh.rev))
})

test('Variable courts, women’s doubles, 3v3 and prior scores survive publishing without private history',async t => {
  const {ok,deny,watch} = client(t)
  const options = {duration:180,maxRun:2,sameType:true,oneWomen:true,fullCourts:true,trio:'partial',target:4,
    periods:[{start:'19:00',end:'20:00',courts:3},{start:'20:00',end:'22:00',courts:2}]}
  const data = JSON.parse(runInNewContext(engine +
    '\n;JSON.stringify(generate(defaultRoster(),{...initial,...options},[],1234))', {options}))
  const trio = data.matches.find(m=>m.a.length===3)
  const ordinary = data.matches.find(m=>m.a.length===2)
  assert(trio && ordinary)
  const stamp = Date.parse('2026-12-28T19:14:00+08:00')
  Object.assign(ordinary,{score:[21,18],finishedAt:stamp,lock:true})
  data.liveStarts = {0:stamp-13*60*1000}
  data.history = [{private:'test-previous-activity'}]
  data.priorResults = [{name:'test-prior-results',one:[1,5,3,8]}]
  data.book = [{private:'test-address-book'}]
  data.players[0].bio = 'test-private-notes'
  const {token} = await ok({action:'create',data},owner)
  const view = await watch(token)
  assert.doesNotMatch(JSON.stringify(view),/test-previous-activity|test-address-book|test-private-notes|test-prior-results/)
  assert.deepEqual(view.data.settings,data.settings)
  assert.deepEqual(view.data.liveStarts,data.liveStarts)
  assert.equal(game(view,slot(ordinary)).finishedAt,stamp)
  assert.equal(game(view,slot(ordinary)).lock,true)
  assert.deepEqual(points(view,slot(ordinary)),[21,18])
  await deny(post({token},slot(ordinary),[10,7],game(view,slot(ordinary)).rev))
  await ok(post({token},slot(trio),[15,11]))
  const updated = await watch(token)
  const stats = JSON.parse(runInNewContext(engine +
    '\n;JSON.stringify(elo(validate(eventData)).rows)', {eventData:updated.data}))
  assert.equal(stats.reduce((sum,p)=>sum+p.played,0),10)
  assert.equal(stats.reduce((sum,p)=>sum+p.win,0),5)
})
