#!/usr/bin/env node
/**
 * The desktop's sales engine (mmPosApp: orders, shifts, stock, catalog, sync and its database schema), copied into
 * src/engine/desktop so a main POS on a phone follows the very same rules (D33). Never edit the copy: change the
 * desktop, then run this again. Only the imports change: the database, ids, password hashing, events and the server
 * connection come from src/engine/platform.
 *
 *   npm run engine         copy from ../mmPosApp
 *   npm run engine:check   fail if the copy was edited by hand; warn if the desktop has moved on
 */
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const SOURCE = process.env.MMPOS_APP_SRC || join(ROOT, '../mmPosApp/src')
const OUT = join(ROOT, 'src/engine/desktop')
const PLATFORM = join(ROOT, 'src/engine/platform')
const MANIFEST = join(OUT, 'manifest.json')

const ENTRY_POINTS = [
  'area', 'business', 'category', 'config', 'databaseMaintenance', 'device', 'inventory', 'item', 'location', 'order',
  'kitchen', 'outbox', 'paymentMethod', 'priceCheck', 'report', 'restaurantTable', 'shift', 'shiftExpense', 'subscription', 'sync', 'user'
].map((name) => `main/db/services/${name}.service.js`)

/** The calls the sales screens make, here and on linked devices (their checks included), and who may make them. */
const CALLS = ['area', 'business', 'category', 'deliveryPlatform', 'facturama', 'inventory', 'item', 'location', 'order', 'paymentMethod', 'photo', 'restaurantTable', 'shift', 'shiftExpense', 'station', 'subscription', 'user'].map((name) => `main/db/ipc/${name}.ipc.js`)
ENTRY_POINTS.push(...CALLS, 'main/lib/stationChannels.js')
// Every ticket is written by the desktop's own formatter; platform/print.js only changes how it reaches the printer.
ENTRY_POINTS.push('main/db/services/print.service.js', 'main/db/services/printer.service.js')

// The logo of the tickets comes out the same whichever app it was chosen in.
ENTRY_POINTS.push('shared/ticketLogoImage.js')

// What each role may do, for the manager's Permissions page.
ENTRY_POINTS.push('shared/rolePermissions.js')

// What other devices linked to this main ask it, and what the customer's screen shows.
ENTRY_POINTS.push('main/lib/localNetworkServer.js', 'main/lib/customerSnapshot.js', 'renderer/src/app/customerDisplay/customerDisplaySnapshot.js')

/** What the phone answers for itself, by package name or by desktop file. */
const REPLACED = {
  crypto: 'crypto.js',
  'node:crypto': 'crypto.js',
  events: 'events.js',
  bcryptjs: 'bcrypt.js',
  electron: 'electron.js',
  net: 'desktopOnly.js',
  'node:fs/promises': 'desktopOnly.js',
  http: 'http.js',
  ws: 'ws.js',
  'main/lib/ipcRouter.js': 'ipcRouter.js',
  'main/lib/mainLocator.js': 'desktopOnly.js',
  exceljs: 'exceljs.js',
  qrcode: 'desktopOnly.js',
  'main/lib/graphqlClient.js': 'graphqlClient.js',
  'main/db/services/print.service.js': 'print.js',
  'main/db/database.js': 'database.js',
  'main/lib/restClient.js': 'restClient.js',
  'main/lib/photos/photoStore.js': 'photoStore.js',
  'main/lib/photos/photoApi.js': 'photoApi.js'
}

const IMPORT = /(\bfrom\s+|^import\s+)(['"])([^'"]+)\2/gm
const posix = (path) => path.split(sep).join('/')
const sha = (text) => createHash('sha256').update(text).digest('hex')

/** Every copied file as { 'main/db/...': text }, following imports from the entry points. */
export function buildEngine(source = SOURCE) {
  const files = {}
  const visit = (path) => {
    if (path in files) return
    files[path] = '' // claimed before following imports: the desktop has import cycles
    const from = join(OUT, dirname(path))
    const next = []
    const text = readFileSync(join(source, path), 'utf8').replace(IMPORT, (whole, keyword, quote, spec) => {
      const target = spec.startsWith('.') ? posix(join(dirname(path), spec)) : spec
      const replacement = REPLACED[target]
      if (replacement) return `${keyword}${quote}${posix(relative(from, join(PLATFORM, replacement)))}${quote}`
      if (!spec.startsWith('.')) throw new Error(`${path} imports "${spec}": add it to src/engine/platform`)
      next.push(target)
      return whole
    })
    // Node has Buffer everywhere; a phone does not.
    const buffer = /\bBuffer\./.test(text) ? `import { Buffer } from '${posix(relative(from, join(PLATFORM, 'buffer.js')))}'\n` : ''
    files[path] = `// COPY of mmPosApp/src/${path} (npm run engine). Do not edit here.\n${buffer}${text}`
    next.forEach(visit)
  }
  ENTRY_POINTS.forEach(visit)
  const schema = readFileSync(join(source, 'main/db/schema.sql'), 'utf8')
  files['schema.js'] = `// COPY of mmPosApp/src/main/db/schema.sql (npm run engine). Do not edit here.\nexport default ${JSON.stringify(schema)}\n`
  return files
}

function copied(dir = OUT) {
  if (!existsSync(dir)) return []
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name)
    return statSync(full).isDirectory() ? copied(full) : [posix(relative(OUT, full))]
  })
}

/** Files changed, missing or added by hand since the copy was made. */
export function editedByHand() {
  const manifest = JSON.parse(readFileSync(MANIFEST, 'utf8'))
  const present = copied().filter((path) => path !== 'manifest.json')
  const names = new Set([...present, ...Object.keys(manifest)])
  return [...names].filter((path) => !present.includes(path) || sha(readFileSync(join(OUT, path), 'utf8')) !== manifest[path])
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--check')) {
    const edited = editedByHand()
    if (edited.length) {
      console.error(`src/engine/desktop was edited by hand (change mmPosApp, then npm run engine):\n  ${edited.join('\n  ')}`)
      process.exit(1)
    }
    if (existsSync(SOURCE)) {
      const manifest = JSON.parse(readFileSync(MANIFEST, 'utf8'))
      const now = buildEngine()
      const names = new Set([...Object.keys(now), ...Object.keys(manifest)])
      const behind = [...names].filter((path) => !now[path] || sha(now[path]) !== manifest[path])
      if (behind.length) console.warn(`The desktop's engine changed since it was copied (npm run engine to update):\n  ${behind.join('\n  ')}`)
    }
    console.log('src/engine/desktop is an unedited copy')
  } else {
    const files = buildEngine()
    rmSync(OUT, { recursive: true, force: true })
    for (const [path, text] of Object.entries(files)) {
      mkdirSync(dirname(join(OUT, path)), { recursive: true })
      writeFileSync(join(OUT, path), text)
    }
    const manifest = Object.fromEntries(Object.keys(files).sort().map((path) => [path, sha(files[path])]))
    writeFileSync(MANIFEST, JSON.stringify(manifest, null, 2) + '\n')
    console.log(`copied ${Object.keys(files).length} files from ${posix(relative(ROOT, SOURCE))}`)
  }
}
