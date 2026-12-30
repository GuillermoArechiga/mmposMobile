import { execFile } from 'node:child_process'
import { existsSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { API_URL, APP_ID, APP_PATH, BUILD_DIR, DEVICE_NAME, LAN_PORT, MOBILE_DIR } from './env.mjs'

const exec = promisify(execFile)
const run = (command, args, options = {}) => exec(command, args, { maxBuffer: 256 * 1024 * 1024, ...options })
export const simctl = async (...args) => (await run('xcrun', ['simctl', ...args])).stdout

const buildEnv = { ...process.env, EXPO_PUBLIC_MAIN_POS: '1', EXPO_PUBLIC_API_URL: API_URL, EXPO_PUBLIC_LAN_MAIN: `http://127.0.0.1:${LAN_PORT}`, LANG: 'en_US.UTF-8' }

/** The newest change in what is compiled into the app (not the TypeScript, which is bundled on every run). */
function newest(path) {
  if (!existsSync(path)) return 0
  const stat = statSync(path)
  if (!stat.isDirectory()) return stat.mtimeMs
  return Math.max(0, ...readdirSync(path).map((name) => newest(join(path, name))))
}

/** Compiles the app for the simulator, only when its native side changed. The first time takes several minutes. */
async function buildNative() {
  const inputs = ['ios/Podfile.lock', 'app.json', 'app.config.js', 'modules', 'targets']
  const built = existsSync(join(APP_PATH, 'MMPos')) ? statSync(join(APP_PATH, 'MMPos')).mtimeMs : 0
  if (built > Math.max(...inputs.map((path) => newest(join(MOBILE_DIR, path))))) return
  if (!existsSync(join(MOBILE_DIR, 'ios/MMPos.xcworkspace'))) {
    throw new Error('There is no native project yet. Run: EXPO_PUBLIC_MAIN_POS=1 npx expo prebuild --platform ios')
  }
  console.log('Compiling the app for the simulator (only when its native side changes)…')
  const args = ['-workspace', 'ios/MMPos.xcworkspace', '-scheme', 'MMPos', '-configuration', 'Release', '-sdk', 'iphonesimulator']
  const target = ['-destination', 'generic/platform=iOS Simulator', '-derivedDataPath', BUILD_DIR, 'ONLY_ACTIVE_ARCH=YES', `ARCHS=${process.arch === 'arm64' ? 'arm64' : 'x86_64'}`, 'build']
  try {
    await run('xcodebuild', [...args, ...target], { cwd: MOBILE_DIR, env: buildEnv })
  } catch (err) {
    const log = join(BUILD_DIR, 'failed.log')
    writeFileSync(log, `${err.stdout}\n${err.stderr}`)
    throw new Error(`The app did not compile. See ${log}`)
  }
}

/** Today's TypeScript into the compiled app. */
async function bundle() {
  const out = join(APP_PATH, 'main.jsbundle')
  const args = ['expo', 'export:embed', '--platform', 'ios', '--dev', 'false', '--bytecode', 'true', '--reset-cache', '--entry-file', 'node_modules/expo-router/entry.js']
  await run('npx', [...args, '--bundle-output', out, '--assets-dest', APP_PATH], { cwd: MOBILE_DIR, env: buildEnv })
  await run('codesign', ['--force', '--sign', '-', '--preserve-metadata=identifier,entitlements,flags', APP_PATH])
}

export async function buildApp() {
  await buildNative()
  await bundle()
}

/** The simulated iPhone, started. */
export async function bootDevice() {
  const { devices } = JSON.parse(await simctl('list', 'devices', 'available', '--json'))
  const device = Object.values(devices)
    .flat()
    .find((candidate) => candidate.udid === DEVICE_NAME || candidate.name === DEVICE_NAME)
  if (!device) throw new Error(`There is no simulator called "${DEVICE_NAME}". Set E2E_DEVICE to one from: xcrun simctl list devices`)
  if (device.state !== 'Booted') {
    const boot = () => simctl('boot', device.udid)
    // The first start after a while sometimes fails on Apple's side, and the next one works.
    await boot().catch(boot)
  }
  await simctl('bootstatus', device.udid)
  // The tip iOS shows once over a new keyboard.
  await simctl('spawn', device.udid, 'defaults', 'write', 'com.apple.keyboard.preferences', 'DidShowContinuousPathIntroduction', '-bool', 'true')
  return device.udid
}

/** As a phone that never had mmPOS: nothing saved, nothing in its keychain. */
export async function freshInstall(udid) {
  await simctl('terminate', udid, APP_ID).catch(() => {})
  // Left open by a link or by `sendToBackground`: iOS would offer to go back to it on top of the app.
  for (const other of ['com.apple.mobilesafari', 'com.apple.Preferences']) await simctl('terminate', udid, other).catch(() => {})
  await simctl('uninstall', udid, APP_ID).catch(() => {})
  await simctl('keychain', udid, 'reset')
  await simctl('install', udid, APP_PATH)
  await simctl('privacy', udid, 'grant', 'all', APP_ID).catch(() => {})
}
