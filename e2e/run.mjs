// The phone app on a simulated iPhone, used like a person does. See e2e/README.md.
//   npm run test:e2e              every test
//   npm run test:e2e -- shift     only the files whose name has that
//   E2E_GREP=combo                only the stories whose title has that
import { spawn } from 'node:child_process'
import { mkdirSync, readdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { MOBILE_DIR, OUT_DIR, desktop } from './support/env.mjs'
import { bootDevice, buildApp } from './support/simulator.mjs'

const wanted = process.argv.slice(2)
const dir = join(MOBILE_DIR, 'e2e/tests')
const files = readdirSync(dir)
  .filter((name) => name.endsWith('.e2e.mjs') && (wanted.length === 0 || wanted.some((word) => name.includes(word))))
  .map((name) => join(dir, name))
if (files.length === 0) throw new Error(`No test matches: ${wanted.join(', ')}`)

rmSync(OUT_DIR, { recursive: true, force: true })
mkdirSync(OUT_DIR, { recursive: true })
const { startTestServer, buildApp: buildDesktop } = await desktop('globalSetup.mjs')
// The desktop till is only needed by the stories of linked phones; its build is emptied on every run.
const linked = files.some((file) => file.includes('linked'))
// One after the other: two builds at once are too much for a small computer.
const builds = [
  async () => {
    if (linked) await buildDesktop()
    if (!process.env.E2E_SKIP_BUILD) await buildApp()
  }
]
const stopServer = await startTestServer(builds)
let code = 1
const only = process.env.E2E_GREP ? [`--test-name-pattern=${process.env.E2E_GREP}`] : []
try {
  const udid = await bootDevice()
  const child = spawn(process.execPath, ['--test', '--test-isolation=none', '--test-force-exit', '--test-concurrency=1', '--test-reporter=spec', ...only, ...files], { stdio: 'inherit', env: { ...process.env, E2E_UDID: udid } })
  code = await new Promise((resolve) => child.on('exit', resolve))
} finally {
  await stopServer()
}
process.exit(code ?? 1)
