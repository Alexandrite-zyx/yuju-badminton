import { mkdirSync, readFileSync, writeFileSync, copyFileSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { runInNewContext } from 'node:vm'
import assert from 'node:assert/strict'

process.chdir(fileURLToPath(new URL('..', import.meta.url)))
const read = file => readFileSync('client/' + file, 'utf8').replaceAll('\r\n', '\n')
const styles = ['style', 'history', 'events', 'periods', 'recap', 'pace', 'live']
const modules = [
  'icons', 'scheduler', 'model', 'ratings', 'locked', 'women', 'triple-attendance',
  'triples', 'repair', 'app', 'live', 'live-view', 'pace', 'periods', 'prior-results', 'roster-table', 'forms', 'board',
  'events', 'history', 'poster', 'recap-model', 'recap-poster', 'recap', 'recap-detail', 'export'
]
const demo = Array.from({ length: 16 }, (_, i) => {
  const number = String(i + 1).padStart(2, '0')
  return { id: 'demo' + number, name: '球员' + number, gender: i % 4 === 2 ? 'F' : 'M', rating: 1575 - i * 10 }
})
const parts = modules.map(name => {
  const src = read(name + '.js')
  return name === 'ratings' ? 'const evidence=' + JSON.stringify(demo) + ';\n' + src : src
})
const engine = parts.slice(1, modules.indexOf('app')).join('\n;\n')
const draw = runInNewContext(engine + '\n;generate(defaultRoster(), initial, [], 1807).matches', {})
assert.equal(draw.length, 24)
const shuttle = Buffer.from(read('shuttle.svg')).toString('base64')
const shell = read('main.html')
  .replace('$STYLES', () => styles.map(name => read(name + '.css')).join('\n'))
  .replace('$SHUTTLE', () => '<img alt="" draggable="false" src="data:image/svg+xml;base64,' + shuttle + '">')
const code = 'const openingDraw=' + JSON.stringify(draw) + ';\n' + parts.join('\n;\n')
function build(path, key) {
  const html = shell.replace('$CODE', () => code.replace('const key=storageKey', "const key='" + key + "'"))
  assert.ok(html.includes("const key='" + key + "'"))
  writeFileSync(path, html)
  console.log('Built', path, Buffer.byteLength(html), 'bytes')
}
mkdirSync('dist', {recursive:true})
if (!existsSync('.openai/hosting.json')) copyFileSync('.openai/hosting.example.json', '.openai/hosting.json')
build('dist/offline.html', 'yuju:elo:2')
build('app/client.html', 'yuju:team:draft:1')
