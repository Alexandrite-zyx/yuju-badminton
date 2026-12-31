import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { compileFunction } from 'node:vm'

const source = ['model', 'ratings'].map(name =>
  readFileSync(new URL('../client/' + name + '.js', import.meta.url), 'utf8')
).join('\n;\n')
const { elo, carry, ratingLabel, ratingWeight } = compileFunction(
  source + '\n;return {elo,carry,ratingLabel,ratingWeight}'
)()
const players = (ratings = [1500, 1500, 1500, 1500]) =>
  ratings.map((rating, i) => ({ id: String(i), name: 'P' + i, rating }))
const game = (r, score, a = ['0', '1'], b = ['2', '3']) => ({ r, c: 0, score, a, b })
const joint = { ratingMode: 'joint' }
const close = (x, y) => assert.ok(Math.abs(x - y) < 1e-7, x + ' ≠ ' + y)

test('Missing mode and explicit classic both preserve K=24 schedule-order transfers', () => {
  const data = { players: players(), matches: [game(1, [15, 21]), game(0, [21, 10])] }
  const legacy = elo(data)
  assert.equal(ratingLabel(), '经典 Elo')
  assert.deepEqual(legacy, elo({ ...data, settings: { ratingMode: 'classic', ratingWeight: 0 } }))
  assert.deepEqual(legacy.log.get('1-0').before, [1512, 1512, 1488, 1488])
  assert.equal(legacy.log.get('1-0').move, -13)
  assert.deepEqual([...legacy.pts.values()], [1499, 1499, 1501, 1501])
})

test('All team sizes use mean strength, and the weight applies only after fitting', () => {
  assert.equal(ratingWeight(joint), 50)
  assert.equal(ratingLabel(joint), '双打联合评分 · 50%')
  for (const n of [2, 3, 4]) {
    const roster = players(Array(2 * n).fill(1500)), ids = roster.map(p => p.id)
    const matches = [game(0, [21, 17], ids.slice(0, n), ids.slice(n))]
    // For two equally rated teams, solve the one-dimensional MAP by bisection.
    const gain = 2 * 90 ** 2 * Math.log(10) / (400 * n)
    let lo = 0, hi = gain
    for (let i = 0; i < 50; i++) {
      const x = (lo + hi) / 2
      if (x < gain / (1 + 10 ** (2 * x / 400))) lo = x
      else hi = x
    }
    for (const weight of [0, 17, 50, 100]) {
      const settings = weight === 50 ? joint : { ...joint, ratingWeight: weight }
      const { byId, pts, log } = elo({ settings, players: roster, matches })
      close(log.get('0-0').move, lo * weight / 100)
      for (const [i, id] of ids.entries()) {
        const change = i < n ? lo : -lo
        const p = byId.get(id)
        close(p.night, 1500 + change)
        assert.equal(p.live, Math.round(1500 + change * weight / 100))
        assert.equal(pts.get(id), p.live)
        assert.equal(p.delta, p.live - 1500)
        assert.equal(p.place, i < n || weight === 0 ? 1 : n + 1)
      }
    }
  }
})

test('Joint residuals explain each unrounded update regardless of round order or score margin', () => {
  const matches = [
    game(0, [21, 14]), game(1, [12, 15], ['0', '2'], ['1', '3']),
    game(2, null), game(3, [21, 19], ['0', '3'], ['2', '1'])
  ]
  const data = { players: players([1637, 1492, 1550, 1390, 1510]), matches, settings: joint }
  const original = structuredClone(data)
  const { byId, log } = elo(data)
  assert.deepEqual(data, original)
  const reordered = matches.toReversed().map((m, r) => ({ ...m, r }))
  reordered[3].score = [10, 9]
  const again = elo({ ...data, matches: reordered })
  const mean = team => team.reduce((s, id) => s + byId.get(id).night, 0) / team.length
  const changes = new Map(data.players.map(p => [p.id, 0]))
  for (const { a, b, score, r } of matches) {
    const entry = log.get(r + '-0')
    assert.deepEqual(entry.before, [...a, ...b].map(id => byId.get(id).rating))
    close(entry.left, mean(a))
    close(entry.right, mean(b))
    close(entry.expected, 1 / (1 + 10 ** ((mean(b) - mean(a)) / 400)))
    const residual = score ? Number(score[0] > score[1]) - entry.expected : 0
    close(entry.move, residual * 90 ** 2 * Math.log(10) / 400 * 0.5)
    for (const id of a) changes.set(id, changes.get(id) + entry.move)
    for (const id of b) changes.set(id, changes.get(id) - entry.move)
  }
  for (const { id, rating, night } of byId.values()) {
    close(night, again.byId.get(id).night)
    close((night - rating) / 2, changes.get(id))
  }
  const p = byId.get('0')
  assert.deepEqual([p.win, p.loss, p.played], [2, 1, 3])
  assert.equal(byId.get('4').night, 1510)
})

test('Long events converge, score clearing recomputes from opening, overrides carry independently', () => {
  const matches = Array.from({ length: 60 }, (_, r) => game(r, r < 32 ? [21, 12] : [12, 21]))
  const data = { settings: joint, players: players(), matches, overrides: { 0: 1666 } }
  const { byId, pts } = elo(data)
  const x = byId.get('0').night - 1500
  close(x, (32 - 60 / (1 + 10 ** (-2 * x / 400))) * 90 ** 2 * Math.log(10) / 400)
  const next = carry(data.players, data).players
  assert.equal(next[0].rating, 1666)
  assert.equal(next[1].rating, pts.get('1'))
  assert.equal(pts.get('0'), pts.get('1'))
  for (const m of matches) m.score = null
  for (const p of elo(data).rows) assert.deepEqual([p.night, p.live, p.played], [1500, 1500, 0])
})
