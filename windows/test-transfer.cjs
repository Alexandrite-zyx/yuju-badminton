'use strict'
// Load both classic scripts in order. No network or real browser storage.
const assert = require('node:assert/strict')
const vm = require('node:vm')
const fs = require('node:fs')
const path = require('node:path')
const read = name => fs.readFileSync(path.join(__dirname, name), 'utf8')
const app = read('../dist/offline.html').split('<script>')[1].split('</script>')[0]
const bridge = read('Transfer.js')
const marker = '__YUJU_SNAPSHOT__'
assert.equal(bridge.split(marker).length, 2)
assert.doesNotMatch(bridge, /<\/script/i)
const encode = data => Buffer.from(JSON.stringify(data), 'utf8').toString('base64')
const copy = data => JSON.parse(JSON.stringify(data))
const key = app.match(/^const key\s*=\s*['"]([^'"]+)['"]/m)[1]

function phone(data, payload) {
  const nodes = new Map()
  function el(id) {
    if (!nodes.has(id)) nodes.set(id, {
      id, open: false, style: {}, innerHTML: '', textContent: '', value: '',
      showModal() { this.open = true }, close() { this.open = false },
      insertAdjacentHTML(where, html) { assert.equal(where, 'beforebegin'); this.before = html },
      querySelector() { return el('sub') }, scrollIntoView() {}, select() {}
    })
    return nodes.get(id)
  }
  const context = vm.createContext({
    console, atob, TextDecoder, clearTimeout() {}, setTimeout() {},
    document: {getElementById: el, addEventListener() {}, querySelector() { return {value:'similar'} }},
    window: {scrollTo() {}, addEventListener() {}, setInterval() {}},
    localStorage: {getItem: k => data.get(k), setItem: (k,v) => data.set(k,v)}
  })
  const run = source => vm.runInContext(source, context)
  run(app)
  const before = data.get(key)
  run(bridge.replace(marker, payload))
  assert.equal(data.get(key), before, 'the mobile app must wait for a choice')
  assert.match(el('screen').before, /data-action="backup"/)
  assert.match(el('phoneStorage').textContent, /不同步|不与电脑同步/)
  return {run, el, modal: el('modal'), get state() { return JSON.parse(data.get(key)) }}
}

const startup = phone(new Map(), '')
assert.equal(startup.modal.open, false)
const sender = copy(startup.state)
sender.settings.title = '周末 <球友> 🏸'
sender.settings.date = '2030-05-12'
sender.matches[0].score = [21, 15]
sender.overrides[sender.players[0].id] = 1688
sender.liveStarts = {0: Date.parse('2030-05-12T19:00:00+08:00')}
sender.history = [{private: '电脑历史不应传入'}]
sender.book = [{private: '电脑名单不应传入'}]
const payload = encode(sender)
const saved = new Map()
let p = phone(saved, payload)
assert.equal(p.modal.open, true)
assert.match(p.modal.innerHTML, /周末 &lt;球友&gt; 🏸/)
assert.match(p.modal.innerHTML, /继续手机原赛程/)
assert.match(p.modal.innerHTML, /载入本次活动/)
p.run('handlers.close()')
assert.equal(p.modal.open, false)
assert.deepEqual(p.state, startup.state)
p = phone(saved, payload)
p.run('handlers.phoneLoad()')
assert.equal(p.modal.open, false)
assert.deepEqual(p.state, {...sender, history: [], book: []})
const equal = phone(saved, payload)
equal.run('handlers.phoneLoad()')
assert.equal(equal.state.history.length, 0)

// Simulate locally recorded scores, a local known-player list, and one archive.
const phoneState = copy(p.state)
phoneState.matches[1].score = [10, 8]
phoneState.book = [{id:'local',name:'本机球友',gender:'M',rating:1570}]
phoneState.history = [{savedAt:new Date().toISOString(), players:startup.state.players,
  settings:startup.state.settings, matches:startup.state.matches}]
saved.set(key, JSON.stringify(phoneState))
p = phone(saved, payload)
assert.match(p.modal.innerHTML, /已记 2\//)
p.run('handlers.close()')
assert.deepEqual(p.state, phoneState)
p = phone(saved, payload)
p.run('handlers.phoneLoad()')
assert.deepEqual(p.state.book, phoneState.book)
assert.equal(p.state.history.length, 2)
assert.deepEqual(p.state.history[0].matches, phoneState.matches)
assert.deepEqual(p.state.history[1], phoneState.history[0])
assert.deepEqual(p.state.matches, sender.matches)
assert.equal(p.run('current'), sender.matches.find(m => !m.score).r)
assert.deepEqual(phone(saved, '').state, p.state)
for (const bad of ['?', encode({}), encode({...sender,matches:[]}),
  encode({...sender,overrides:{unknown:1600}}), encode({...sender,liveStarts:{bad:'date'}})]) {
  const failed = phone(saved, bad)
  assert.match(failed.modal.innerHTML, /无法载入电脑赛程/)
  assert.doesNotMatch(failed.modal.innerHTML, /data-action="phoneLoad"/)
  assert.deepEqual(failed.state, p.state)
}
console.log('PASS mobile transfer: empty, consent, UTF-8, local scores, archive, address book, reload, invalid input')
