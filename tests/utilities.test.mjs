import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { seedRating } from '../client/seed-rating.mjs'

test('Grouped history adjusts initial Elo separately from the live match ledger', () => {
  assert.equal(seedRating().rating, 1500)
  assert.equal(seedRating([null], 45).rating, 1545)
  assert.equal(seedRating([[2, 5, 3, 14], [3, 5, 3, 16, 'A']], 45).rating, 1590)
  assert.equal(seedRating([[1, 30, 0, 88]]).history, 80)
  assert.equal(seedRating([[9, 0, 30, -88]]).history, -80)
})

const js = readFileSync(new URL('../app/invite-qr.js', import.meta.url), 'utf8')
const qr = runInNewContext(js + '\n;inviteQR')
test('Invitation QR checks byte capacity and encodes a known sample', () => {
  for (const bad of ['', '中文', 'x'.repeat(135)]) assert.throws(() => qr(bad), /ASCII/)
  assert.match(qr('x'.repeat(134)), /<svg/)
  const svg = qr('https://example.org/#join=' + '1'.repeat(48))
  const grid = new Array(41 * 41).fill('0')
  for (const [, xs, ys, ws, back] of svg.matchAll(/M(\d+) (\d+)h(\d+)v1H(\d+)Z/g)) {
    assert.equal(xs, back)
    const x = Number(xs) - 4, y = Number(ys) - 4, w = Number(ws)
    assert.ok(x >= 0 && x + w <= 41 && y >= 0 && y < 41)
    grid.fill('1', y * 41 + x, y * 41 + x + w)
  }
  // Reference digests from qrcode-terminal's byte-mode encoder, version 6-L.
  // Any of the eight valid masks produces the same decoded URL.
  const digests = [
    '741b29d4100eebeb26d871ec72d9a1ce173995a42a475ae7e9bd001730fbcc63',
    '8b191c783f45a2e374f2c70ad7af34bac85db215054ac53e65afdb7acae3d336',
    '5bb13fb0c0d9b07013dfc3c1ac4020201c898f2c3519ddfbb5880269d019e1dd',
    '6e68e05f31051de9a8d9da844bf9c3f51a2af109f75309b9b00de537531f8304',
    '95ab0884c3f70df9480bf939a36a2d01a9b84b8c911bfedfe2f1ac73b437f4ea',
    '2d77a9d9ed94697cb79913ec6d233a7a7be176bd4144b0e825c316d541b5a647',
    '220d0b28c831142c66880c406415a3905002356e11ca8ba7533cb5250b7a5041',
    '39fd764377397ed954922f53e26968b114bd057848f8005e277d7217eb920067'
  ]
  assert.ok(digests.includes(createHash('sha256').update(grid.join('')).digest('hex')))
})
