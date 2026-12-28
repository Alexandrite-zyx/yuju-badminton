// Never point this helper at a remote D1 instance.
import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { projectRoot } from './sites-env.mjs'

const file = path => fileURLToPath(new URL(path, import.meta.url))
const config = file('../dist/server/wrangler.json')
if (!existsSync(config)) throw new Error('请先执行 npm run build。')

const result = spawnSync(process.execPath, [
  file('../node_modules/wrangler/bin/wrangler.js'), 'd1', 'migrations', 'apply', 'DB',
  '--config', config, '--local', '--persist-to', '.wrangler/state'
], { cwd: projectRoot, stdio: 'inherit' })
if (result.error) throw result.error
process.exitCode = result.status ?? 1
