import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { compileFunction } from 'node:vm'

// Exercise the shipped single-file app, including its handler registration and
// initial render, without browser state, network requests or real timers.
const html = readFileSync(new URL('../dist/offline.html', import.meta.url), 'utf8')
const bundle = html.match(/<script>([\s\S]+?)<\/script>/)?.[1]
assert.ok(bundle, 'Run npm run build:client before the offline tests')
const start = compileFunction(bundle + `
;return {initial, defaultRoster, setPeriods, plan, generate, repair,
   gameType, ids, mid, required, elo, ranking, liveProgress, eventRecap,
   handlers, changeScore, priorFor, parseRosterTable, checkState, get proposal() { return proposal },
   capture(fn) { download = fn }, get state() { return state }}`,
  ['window', 'document', 'localStorage', 'setTimeout', 'clearTimeout'])

function boot(storage = new Map()) {
  const nodes = new Map()
  function el(id) {
    if (!nodes.has(id)) nodes.set(id, {
      id, style: {}, value: '', open: false, setAttribute(k,v) { this[k] = v },
      get valueAsNumber() { return this.value === '' ? NaN : Number(this.value) },
      showModal() { this.open = true }, close() { this.open = false },
      select() {}, scrollIntoView() {}, querySelector() { return el('child') },
    })
    return nodes.get(id)
  }
  const window = { scrollTo() {}, setInterval() {}, addEventListener() {} }
  const document = { getElementById: el, addEventListener() {}, querySelector: el }
  const localStorage = { getItem: k => storage.get(k), setItem: (k,v) => storage.set(k,v) }
  const app = start(window, document, localStorage, () => {}, () => {})
  return { app, el }
}

async function upload(fileInput, content) {
  await fileInput.onchange({target:{files:[{text:async()=>content}]}})
}
const priorFile = JSON.stringify({format:'yuju-prior-results',version:1,players:[
  {name:'球员01',one:[4,5,3,6],two:[4,3,5,-7,'A']},
  {name:'球员02',two:[5,3,5,-12,'B']},
  {name:'球员03',one:null,two:null}
]})

test('只补战绩可重入，保留现有比分、名单、开赛分和下次手动分',async()=>{
  const saved=new Map()
  const {app,el}=boot(saved)
  const p=app.state.players[0]
  app.state.matches[0].score=[21,18]
  app.state.overrides[p.id]=1700
  const before=structuredClone(app.state)
  for(const picker of ['priorFile','file']) {
    await upload(el(picker),priorFile)
    assert.match(el('modal').innerHTML,/当前名单匹配 2 人/)
    app.handlers.confirm()
    assert.deepEqual({...app.state,priorResults:[]},before)
    assert.equal(app.priorFor(p).wins,8)
    assert.equal(app.priorFor(p).losses,8)
    assert.equal(app.priorFor(p).diff,-1)
    assert.equal(app.state.priorResults.length,2)
    assert.match(el('screen').innerHTML,/8 胜 8 负/)
  }
  const again=boot(saved)
  again.app.handlers.detail(p.id)
  assert.match(again.el('modal').innerHTML,/A 组 · 第 4 名/)
  assert.equal(again.app.priorFor(p).wins,8)
  assert.equal(again.app.priorFor(app.state.players[2]),null)
})

test('完整 CSV、Excel 复制、JSON 换设备和重新录入三列都保留两次名次',async()=>{
  const {app,el}=boot()
  await upload(el('priorFile'),priorFile)
  app.handlers.confirm()
  let file
  app.capture(blob=>{file=blob})
  app.handlers.csv('elo')
  const csv=await file.text()
  const table=app.parseRosterTable(csv)
  assert.equal(table.length,16)
  assert.deepEqual(table[0].prior.two,[4,3,5,-7,'A'])
  assert.equal(table[1].prior.one,null)
  assert.equal(table[2].prior,undefined)
  const tsv=csv.replaceAll('"','').replaceAll(',','\t')
  assert.deepEqual(app.parseRosterTable(tsv),table)
  app.handlers.backup()
  const backup=await file.text()
  const restored=boot()
  await upload(restored.el('file'),backup)
  restored.app.handlers.confirm()
  assert.deepEqual(restored.app.state.priorResults,app.state.priorResults)
  const fresh=boot()
  for(const text of [csv,table.map(p=>[p.name,p.sex,p.value].join(' ')).join('\n')]){
    fresh.app.handlers.tab('players')
    fresh.el('replace').checked=true
    fresh.el('batch').value=text
    fresh.app.handlers.parse()
    fresh.app.handlers.savePlayers()
    assert.deepEqual(fresh.app.state.priorResults,app.state.priorResults)
    assert.ok(fresh.app.state.players.every(p=>!Object.hasOwn(p,'pendingPrior')))
  }
})

test('旧 CSV 汇总不会覆盖明细，历史为空不会拿本场胜负填充',async()=>{
  const {app,el}=boot()
  const old='1,球员01,男,1500,1,1,0,12,1512,8,8,-1'
  const p=app.state.players[0]
  await upload(el('priorFile'),old)
  app.handlers.confirm()
  assert.equal(app.priorFor(p).losses,8)
  assert.equal(app.priorFor(p).one,undefined)
  await upload(el('priorFile'),priorFile)
  app.handlers.confirm()
  await upload(el('priorFile'),old)
  app.handlers.confirm()
  assert.equal(app.priorFor(p).one[0],4)
  assert.equal(app.parseRosterTable('1,甲,男,1500,1,1,0,12,1512,,,')[0].prior,undefined)
  assert.throws(()=>app.parseRosterTable('甲 女 1300\n甲 男 1500'),/重复/)
  assert.throws(()=>app.parseRosterTable('甲,女,1500,-2,4,1'),/无效/)
  const before=structuredClone(app.state)
  await upload(el('priorFile'),priorFile.replace('"A"','"<svg>"'))
  assert.deepEqual(app.state,before)
})

// Check the actual fixtures independently of the planner's aggregate counts.
function checkSchedule(app, data, count) {
  const { settings, players, matches } = data
  const { slots } = app.plan(players.length, settings)
  const appearances = new Map(players.map(p => [p.id, []]))
  const occupied = new Set()
  for (const m of matches) {
    assert.ok(m.c >= 0 && m.c < slots[m.r].courts)
    assert.ok(!occupied.has(app.mid(m)), 'court double-booked')
    occupied.add(app.mid(m))
    for (const id of app.ids(m)) appearances.get(id).push(m.r)
  }
  for (const rounds of appearances.values()) {
    assert.equal(rounds.length, count)
    assert.equal(new Set(rounds).size, count, 'player double-booked')
    rounds.sort((a,b) => a-b)
    const limit = settings.maxRun
    if (limit) for (let i = limit; i < rounds.length; ++i) {
      assert.ok(rounds[i] - rounds[i-limit] > limit, 'too many consecutive matches')
    }
  }
}

test('15 人三片场在连打上限内首轮满场，安排混双和女双', () => {
  const { app } = boot()
  const players = app.defaultRoster()
  players.splice(players.findIndex(p => p.gender === 'M'), 1)
  const settings = { ...app.initial, play: 12, gap: 6, fullCourts: true,
    maxRun: 2, oneWomen: true, sameType: true }
  const data = app.generate(players, settings, [], 677)
  checkSchedule(app, data, 4)
  assert.equal(data.matches.filter(m => m.r === 0).length, 3)
  for (let c = 0; c < 3; c++) assert.equal(data.matches.filter(m => m.c === c).length, 5)
  const types = data.matches.map(m => app.gameType(m, players))
  assert.equal(types.filter(t => t === '女双').length, 1)
  assert.equal(types.filter(t => t === '混双').length, 6)
  assert.ok(!types.includes('自由双打'))
  assert.ok(app.plan(15, { ...settings, target: 5 }).error)
})

const periods = [
  { start: '19:00', end: '20:00', courts: 3 },
  { start: '20:00', end: '22:00', courts: 2 },
]

test('分时场地遵守预约边界和连打上限，拒绝时段重叠', () => {
  const { app } = boot()
  const players = app.defaultRoster()
  const settings = app.setPeriods({ ...app.initial, maxRun: 2 }, periods)
  const data = app.generate(players, settings, [], 677)
  checkSchedule(app, data, 6)
  for (const m of data.matches) {
    const start = m.r * (settings.play + settings.gap)
    const courtCount = start < 60 ? 3 : 2
    assert.ok(m.c < courtCount)
    assert.ok(start + settings.play <= (start < 60 ? 60 : 180))
  }
  assert.ok(data.matches.some(m => m.c === 2))
  const overlap = [periods[0], { ...periods[1], start: '19:59' }]
  assert.ok(app.plan(16, app.setPeriods({ ...settings }, overlap)).error)
})

for (const [mode, n, size, participants] of [
  ['all', 12, 3, 12], ['partial', 16, 3, 12], ['rotate', 16, 4, 16],
]) {
  test('3v3 ' + mode + ' 每人至多参加一次，整场轮转人人等场', () => {
    const { app } = boot()
    const players = app.defaultRoster().slice(0,n)
    const settings = app.setPeriods({ ...app.initial, maxRun: 2, trio: mode }, periods)
    if (mode === 'all') assert.ok(app.plan(16, settings).error)
    const data = app.generate(players, settings, [], 677)
    const games = app.plan(n, settings).games
    checkSchedule(app, data, games)
    const triples = data.matches.filter(m => m.a.length > 2)
    assert.ok(triples.every(m => m.a.length === size && m.b.length === size))
    const ids = triples.flatMap(app.ids)
    assert.equal(ids.length, participants)
    assert.equal(new Set(ids).size, participants)
    for (const m of data.matches) m.score = [21,19]
    const report = app.eventRecap(data)
    assert.ok(report.complete)
    assert.equal(report.close, data.matches.length)
    // Joint settlement conserves points before each player's final rounding.
    assert.ok(report.joint)
    assert.ok(Math.abs(report.rows.reduce((sum,p) => sum + (p.night-p.rating)/2, 0))<1e-7)
    assert.ok(report.rows.every(p => p.live===Math.round((p.rating+p.night)/2)))
    const classic = app.eventRecap({...data,settings:{...settings,ratingMode:'classic'}})
    assert.equal(classic.rows.reduce((sum,p) => sum + p.delta, 0), 0)
    assert.ok(report.rows.every(p => p.played === games && p.games.at(-1).after === p.live))
  })
}

function configureRating(el,mode,weight) {
  const select=el('f-ratingMode'),slider=el('f-ratingWeight')
  select.value=mode
  slider.value=String(weight)
  select.oninput({stopPropagation(){}})
  slider.oninput({stopPropagation(){}})
  assert.equal(el('jointControls').hidden,mode==='classic')
  assert.equal(el('classicNote').hidden,mode==='joint')
  assert.equal(el('weightLabel').textContent,weight+'%')
  assert.match(el('weightExample').innerHTML,new RegExp(String(1500+weight)))
}

test('实力榜切换算法和比例，重算不改变排阵、开赛分、历史或手动覆盖，预览与保存一致',async()=>{
  const storage=new Map()
  const {app,el}=boot(storage),h=app.handlers
  const m=app.state.matches[0],id=app.mid(m)
  assert.equal(app.state.settings.ratingMode,'joint')
  assert.equal(app.state.settings.ratingWeight,50)
  h.score(id)
  h.setScore('0-21')
  h.setScore('1-15')
  const preview=el('outcome').innerHTML
  assert.match(preview,/长期 Elo/)
  assert.ok(!m.score)
  h.scoreSave(id)
  const ratings=app.elo(app.state)
  for(const pid of app.ids(m))assert.ok(preview.includes('<b>'+ratings.pts.get(pid)+'</b>'))
  app.state.overrides[m.a[0]]=1620
  const before=structuredClone(app.state)
  h.tab('strength')
  assert.match(el('screen').innerHTML,/双打联合评分 · 50%/)
  assert.match(el('screen').innerHTML,/当晚表现/)
  for(const [mode,w] of [['joint',0],['joint',37],['classic',37],['joint',100]]){
    h.ratingSetup()
    configureRating(el,mode,w)
    h.saveRatingSetup()
    const stored=boot(storage).app.state
    assert.deepEqual(stored,{...before,settings:{...before.settings,ratingMode:mode,ratingWeight:w}})
    const row=app.elo(stored).byId.get(m.a[0])
    if(mode==='joint'){
      assert.equal(row.live,Math.round(row.rating+(row.night-row.rating)*w/100))
    }else{
      assert.equal(row.night,undefined)
      assert.doesNotMatch(el('screen').innerHTML,/当晚表现/)
    }
    let out
    app.capture(blob=>{out=blob})
    h.csv('elo')
    const csv=await out.text()
    assert.match(csv,/当晚表现分/)
    assert.equal(app.parseRosterTable(csv).find(p=>p.name===row.name).value,row.live)
    h.backup()
    const restored=boot()
    await upload(restored.el('file'),await out.text())
    restored.app.handlers.confirm()
    assert.deepEqual(restored.app.state,stored)
  }
  for(const field of [{ratingMode:'unknown'},{ratingWeight:-1},{ratingWeight:12.4},{ratingWeight:101}]){
    assert.throws(()=>app.checkState({...before,settings:{...before.settings,...field}}),/更新比例/)
  }
})

test('旧活动保持经典 Elo，新建默认联合 50%，上一步保留选择，按旧规则结转一次',()=>{
  const {app,el}=boot(),h=app.handlers
  const old=app.state
  delete old.settings.ratingMode
  delete old.settings.ratingWeight
  const m=old.matches[0]
  m.score=[21,10]
  old.overrides[m.a[0]]=1666
  h.tab('strength')
  assert.match(el('screen').innerHTML,/经典 Elo/)
  const previous=app.elo(old).pts.get(m.a[1])
  function fillFields(){
    for(const [k,v] of Object.entries(app.proposal.settings))el('f-'+k).value=String(v)
    el('f-trio').value='off'
    el('#modal input[name=mode]:checked').value='similar'
    el('fullCourts').checked=true
  }
  h.launch()
  assert.equal(app.proposal.settings.ratingMode,'joint')
  assert.equal(app.proposal.settings.ratingWeight,50)
  assert.equal(app.proposal.entries.find(p=>p.id===m.a[0]).rating,1666)
  assert.equal(app.proposal.entries.find(p=>p.id===m.a[1]).rating,previous)
  fillFields()
  configureRating(el,'joint',28)
  h.choosePlayers()
  assert.equal(app.proposal.settings.ratingWeight,28)
  h.eventSettings()
  assert.match(el('modal').innerHTML,/28%/)
  fillFields()
  h.choosePlayers()
  h.eventDraw()
  assert.match(el('modal').innerHTML,/双打联合评分 · 28%/)
  h.eventStart()
  assert.equal(app.state.settings.ratingWeight,28)
  assert.equal(app.state.players.find(p=>p.id===m.a[1]).rating,previous)
  assert.equal(app.eventRecap(app.state.history[0]).rule,'经典 Elo')
  assert.equal(app.elo(app.state.history[0]).pts.get(m.a[1]),previous)
})

test('快捷填分、平局拒绝、改分与撤销都可重载，Elo 和排名随结果重算', () => {
  const storage = new Map()
  const { app, el } = boot(storage)
  const before = structuredClone(app.state)
  const match = before.matches[0], id = app.mid(match)
  const player = match.a[0], initial = before.players.find(p => p.id === player).rating
  const { score, setScore, scoreSave } = app.handlers
  score(id)
  setScore('0-15')
  setScore('1-15')
  scoreSave(id)
  assert.match(el('error').textContent, /比分不能相同/)
  assert.deepEqual(structuredClone(app.state), before)
  setScore('0-21')
  scoreSave(id)
  assert.deepEqual([...app.state.matches[0].score], [21,15])
  assert.ok(app.elo(app.state).pts.get(player) > initial)
  const time = app.state.matches[0].finishedAt
  assert.ok(Number.isSafeInteger(time))
  score(id)
  setScore('0-10')
  setScore('1-15')
  scoreSave(id)
  const saved = boot(storage).app.state
  assert.equal(saved.matches[0].finishedAt, time)
  assert.ok(app.elo(saved).pts.get(player) < initial)
  const row = app.ranking(saved, 'win').find(p => p.id === player)
  assert.deepEqual([row.played, row.loss, row.diff], [1,1,-5])
  assert.deepEqual(structuredClone(saved.matches.slice(1)), before.matches.slice(1))
  app.changeScore(id, true)
  assert.deepEqual(structuredClone(boot(storage).app.state), before)
})

test('智能重排保留锁定与完赛场次，比赛胜负不影响开赛排阵', () => {
  const { app } = boot()
  function redraw(score) {
    const { players, settings, matches } = structuredClone(app.state)
    matches[0].score = score
    matches[1].lock = true
    const fixed = matches.filter(app.required)
    const data = app.generate(players, settings, fixed, 421, matches)
    assert.deepEqual(structuredClone(data.matches.filter(app.required)), fixed)
    assert.equal(app.repair(data, matches[0]), null)
    return data
  }
  const a = redraw([21,10]), b = redraw([10,21])
  const lineups = data => data.matches.map(m => [m.r,m.c,m.a,m.b])
  assert.notEqual(app.elo(a).pts.get(a.matches[0].a[0]), app.elo(b).pts.get(a.matches[0].a[0]))
  assert.deepEqual(lineups(a), lineups(b))
})

test('实时进度以同轮最后一片场为准，区分按时、提前和超时', () => {
  const { app } = boot()
  const settings = { ...app.initial, date: '2032-01-22', start: '19:00',
    duration: 58, courts: 3, play: 10, gap: 2, target: 5 }
  const data = app.generate(app.defaultRoster().slice(0,12), settings, [], 677)
  const at = minutes => new Date(2032,0,22,19,0).getTime() + minutes * 60000
  const progress = t => app.liveProgress(data, at(t))
  const score = (m,t) => Object.assign(m, { score: [21,15], finishedAt: at(t) })
  assert.equal(progress(-1).status,'upcoming')
  assert.equal(progress(58).status,'expired')
  const first = data.matches.filter(m => m.r === 0)
  score(first[0],7)
  score(first[1],9)
  assert.equal(progress(9).remaining,5)
  score(first[2],10)
  assert.equal(progress(10).status,'steady')
  assert.equal(progress(10).remaining,4)
  assert.equal(progress(10).eta,at(58))
  for (const [duration, expected] of [[6,'ahead'],[16,'behind'],[10,'steady']]) {
    const end = r => duration + r * (duration + settings.gap)
    for (const m of data.matches.filter(m => m.r < 3)) score(m, end(m.r))
    const report = progress(end(2))
    assert.equal(report.status,expected)
    assert.equal(report.lateMinutes > 0,expected === 'behind')
  }
  for (const m of data.matches) score(m,10 + 12 * m.r)
  assert.equal(progress(1440).status,'finished')
})
