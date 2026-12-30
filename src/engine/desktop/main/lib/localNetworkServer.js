// COPY of mmPosApp/src/main/lib/localNetworkServer.js (npm run engine). Do not edit here.
import http from '../../../platform/http.js'
import crypto from '../../../platform/crypto.js'
import { WebSocketServer } from '../../../platform/ws.js'
import { db } from '../../../platform/database.js'
import { ConfigService } from '../db/services/config.service.js'
import { onDisplayChange } from './displayChangeEmitter.js'
import { getCustomerSnapshot } from './customerSnapshot.js'
import { mainProof, tokenId } from './lanIdentity.js'
import { invokeLocalHandler } from '../../../platform/ipcRouter.js'
import {
  assignOrder,
  getKitchenBoard,
  kitchenStateOf,
  noteKitchenScreen,
  listStations,
  moveOrder,
  releaseOrder
} from '../db/services/kitchen.service.js'
import {
  mayUnlockHandheld,
  KITCHEN_STAFF_ROLES,
  PAIRING_ROLES,
  ROLE_HANDHELD,
  ROLE_INVENTORY,
  mayUnlockInventory,
  isInventoryOpenChannel,
  prepareInventoryArgs,
  ROLE_KITCHEN,
  ROLE_MANAGER,
  ROLE_TERMINAL,
  assertManagerMayEditUser,
  handheldStaffView,
  isHandheldOpenChannel,
  prepareHandheldArgs,
  isManagerWriteChannel,
  isRemoteChannelAllowed,
  prepareManagerArgs,
  resolvePairing,
  canSwitchRole,
  stripSecrets
} from './stationChannels.js'
import { decodeArgs } from './stationRpc.js'
import { readPhoto } from './photos/photoManager.js'

// The ports can be moved so the app tests (e2e/) never meet a real till on the same computer or network.
export const LOCAL_HTTP_PORT = Number(process.env.MMPOS_LAN_PORT) || 45678
/** Bumped when the LAN contract gains something a client may depend on (2: handheld role + staff sessions). */
// 2: staff sessions for the handheld. 3: the kitchen role (read-only kitchen display on a phone or tablet).
// 4: the display role and /display/customer (a phone or tablet as the customer screen or POS summary).
// 6: a linked phone changes mode without linking again (`/role`). 7: the inventory role (quick inventory on a phone).
// 8: product photos (`/photos/:id/<thumb|full>.webp`, and `photoId` in the menu).
// 5: kitchen stations (`/display/kitchen?station=`, `/kitchen/stations`) and taking an order with a PIN (`/kitchen/assign`).
// 9: the kitchen moves an order along without a PIN (`/kitchen/progress`), or one of its products (`itemId`); READY, weights in the board and
//    `kitchen` in an order (how far the kitchen is with it).
export const LAN_API_VERSION = 9
const WS_PATH = '/ws'
const BROADCAST_DEBOUNCE_MS = 200

const POS_ACTIVE_STATUSES = ['PENDING', 'IN_PROGRESS', 'SERVED', 'BILLING']

let server = null
let wss = null
let unsubscribeDisplayChange = null
let broadcastTimer = null
let pendingBroadcastKinds = new Set()
// True once the backend says another device became this location's main.
// While set, this device must not accept station writes (/rpc) or new
// pairings: terminals still connected to it would keep writing to a database
// that is no longer the location's source of truth.
let mainSuperseded = false
export function setMainSuperseded(value) {
  mainSuperseded = Boolean(value)
}
export const isMainSuperseded = () => mainSuperseded

const kitchenSockets = new Set()
const posSockets = new Set()
const customerSockets = new Set()

// ── Pairing PIN ─────────────────────────────────────────────────────────────

// `role` is the kind of PIN the admin generates: 'terminal' (a computer) or
// 'mobile' (a phone or tablet, which becomes the mode chosen in the app: mobile
// POS, kitchen or secondary display). The single-role kinds still work.
export function generatePairingPin(role = ROLE_TERMINAL) {
  const grantedRole = PAIRING_ROLES.includes(role) ? role : ROLE_TERMINAL
  const pin = String(Math.floor(100000 + Math.random() * 900000))
  const expiresAt = String(Date.now() + 5 * 60 * 1000)
  ConfigService.set('local_pairing_pin', pin)
  ConfigService.set('local_pairing_pin_expires_at', expiresAt)
  ConfigService.set('local_pairing_pin_role', grantedRole)
  return { pin, expiresAt: Number(expiresAt), role: grantedRole }
}

/** Withdraws the PIN waiting to be used (the admin cancelled linking): it no longer links anything. */
export function cancelPairingPin() {
  ConfigService.set('local_pairing_pin', '')
  ConfigService.set('local_pairing_pin_expires_at', '0')
  ConfigService.set('local_pairing_pin_role', '')
}

export function getLocalPairingPin() {
  const pin = ConfigService.get('local_pairing_pin')
  const expires = ConfigService.get('local_pairing_pin_expires_at')
  if (!pin || !expires || Date.now() > Number(expires)) return null
  const role = ConfigService.get('local_pairing_pin_role')
  return {
    pin,
    expiresAt: Number(expires),
    role: PAIRING_ROLES.includes(role) ? role : ROLE_TERMINAL
  }
}

// ── Auth ─────────────────────────────────────────────────────────────────────

function readPairedTerminals() {
  try {
    const paired = JSON.parse(ConfigService.get('local_paired_terminals') || '[]')
    return Array.isArray(paired) ? paired : []
  } catch {
    return []
  }
}

function writePairedTerminals(list) {
  ConfigService.set('local_paired_terminals', JSON.stringify(list))
}

// When each linked terminal last made an authenticated request (this run).
const terminalLastSeen = new Map() // token → ISO time

function isValidToken(token) {
  if (!token) return false
  const valid = readPairedTerminals().some((t) => t.token === token)
  if (valid) terminalLastSeen.set(token, new Date().toISOString())
  return valid
}

// ── Staff sessions on a phone ────────────────────────────────────────────────
// A handheld (mobile POS) or a quick-inventory phone unlocks with a staff PIN checked HERE; the session id
// it gets back (header x-staff-session) is bound to that phone's token, and
// every write it makes is attributed to that staff member on this main.

export const STAFF_SESSION_IDLE_MS = 15 * 60 * 1000
export const PIN_MAX_FAILURES = 5
export const PIN_LOCKOUT_MS = 60 * 1000

const staffSessions = new Map() // sessionId → { token, user, lastActiveAt }
const pinFailures = new Map() // device token → { count, lockedUntil }

function getStaffSession(token, sessionId) {
  const session = sessionId ? staffSessions.get(sessionId) : null
  if (!session || session.token !== token) return null
  if (Date.now() - session.lastActiveAt > STAFF_SESSION_IDLE_MS) {
    staffSessions.delete(sessionId)
    return null
  }
  session.lastActiveAt = Date.now()
  return session
}

function lockStaffOf(token) {
  for (const [id, session] of staffSessions) if (session.token === token) staffSessions.delete(id)
}

function endStaffSessionsFor(token) {
  lockStaffOf(token)
  pinFailures.delete(token)
}

function isPinLocked(token) {
  const lockedUntil = pinFailures.get(token)?.lockedUntil
  return Boolean(lockedUntil) && Date.now() < lockedUntil
}

/** Who may do what this device is asking and still has the PIN every administrator starts with. */
async function defaultPinPeople({ role, mayUnlock }) {
  const event = { stationRequest: true, role }
  const people = await invokeLocalHandler('user:defaultPinPeople', [], event)
  return people.filter((person) => mayUnlock(person.role))
}

/**
 * Checks a staff PIN typed on a linked device: lockout after repeated failures, the PIN of someone active at this main's
 * location (the lock screen's check), and that their role may do what the device is asking. Returns `{ ok: true, user }`
 * or `{ ok: false, error }` (PIN_LOCKED, INVALID_PIN, ROLE_NOT_ALLOWED, or PIN_IS_DEFAULT when they must choose their
 * own first: see replaceDefaultPin).
 */
async function checkStaffPin(token, pin, { role, mayUnlock }) {
  if (isPinLocked(token)) return { ok: false, error: 'PIN_LOCKED' }
  if (typeof pin !== 'string' || !/^\d{4,8}$/.test(pin)) return { ok: false, error: 'INVALID_PIN' }

  let user
  try {
    user = await invokeLocalHandler('user:validatePin', [{ pinHash: pin }], {
      stationRequest: true,
      role
    })
  } catch (err) {
    if (err?.message !== 'PIN_IS_DEFAULT') throw err
    const people = await defaultPinPeople({ role, mayUnlock })
    return { ok: false, error: people.length > 0 ? 'PIN_IS_DEFAULT' : 'ROLE_NOT_ALLOWED' }
  }
  if (!user) {
    const count = (pinFailures.get(token)?.count ?? 0) + 1
    pinFailures.set(
      token,
      count >= PIN_MAX_FAILURES
        ? { count: 0, lockedUntil: Date.now() + PIN_LOCKOUT_MS }
        : { count, lockedUntil: null }
    )
    return { ok: false, error: count >= PIN_MAX_FAILURES ? 'PIN_LOCKED' : 'INVALID_PIN' }
  }
  pinFailures.delete(token)
  if (!mayUnlock(user.role)) return { ok: false, error: 'ROLE_NOT_ALLOWED' }
  return { ok: true, user }
}

/** The phone modes a staff PIN unlocks: who may, what needs no PIN, and how a call is pinned to that person. */
const STAFF_PIN_MODES = {
  [ROLE_HANDHELD]: {
    mayUnlock: mayUnlockHandheld,
    isOpenChannel: isHandheldOpenChannel,
    prepareArgs: prepareHandheldArgs
  },
  [ROLE_INVENTORY]: {
    mayUnlock: mayUnlockInventory,
    isOpenChannel: isInventoryOpenChannel,
    prepareArgs: prepareInventoryArgs
  }
}

/** PIN unlock on a phone. Returns `{ ok, result | error }` (errors: checkStaffPin's). */
async function unlockStaff(token, pin, role) {
  const checked = await checkStaffPin(token, pin, {
    role,
    mayUnlock: STAFF_PIN_MODES[role].mayUnlock
  })
  if (!checked.ok) return checked

  const session = crypto.randomBytes(24).toString('hex')
  const view = handheldStaffView(checked.user)
  staffSessions.set(session, { token, user: view, lastActiveAt: Date.now() })
  return { ok: true, result: { session, user: view, idleMs: STAFF_SESSION_IDLE_MS } }
}

/** Someone with the default PIN says who they are and chooses their own, which unlocks the phone. Throws setPin's errors. */
async function replaceDefaultPin(token, { userId, pin }, role) {
  if (isPinLocked(token)) return { ok: false, error: 'PIN_LOCKED' }
  const people = await defaultPinPeople({ role, mayUnlock: STAFF_PIN_MODES[role].mayUnlock })
  if (!people.some((person) => person.id === userId)) return { ok: false, error: 'INVALID_PIN' }
  await invokeLocalHandler('user:replaceDefaultPin', [{ userId, pin }], {
    stationRequest: true,
    role
  })
  return unlockStaff(token, pin, role)
}

export function __resetStaffSessionsForTest() {
  staffSessions.clear()
  pinFailures.clear()
}

function socketsForToken(token) {
  return [...kitchenSockets, ...posSockets, ...customerSockets].filter(
    (ws) => ws.terminalToken === token
  )
}

/** A linked device counts as connected while it holds a live socket or talked to this main this recently. */
export const ONLINE_WINDOW_MS = 90 * 1000

function isTerminalOnline(token) {
  if (socketsForToken(token).length > 0) return true
  const seen = Date.parse(terminalLastSeen.get(token) ?? '')
  return Number.isFinite(seen) && Date.now() - seen <= ONLINE_WINDOW_MS
}

// ── Linked terminals (main device: Settings → Device) ───────────────────────

/** Terminals linked to this main over the LAN. Tokens never leave this module. */
export function listPairedTerminals() {
  return readPairedTerminals().map((t) => ({
    deviceId: t.deviceId,
    deviceName: t.deviceName || 'Terminal',
    role: t.role ?? ROLE_TERMINAL,
    pairedAt: t.pairedAt ?? null,
    lastSeenAt: terminalLastSeen.get(t.token) ?? null,
    connected: isTerminalOnline(t.token)
  }))
}

export const MAX_TERMINAL_NAME_LENGTH = 60

/**
 * Renames a linked terminal (the label the admin sees in the list). Returns
 * the cleaned name, or null if no such terminal. Throws NAME_REQUIRED /
 * NAME_TOO_LONG. The name is kept if the terminal links again.
 */
export function renamePairedTerminal(deviceId, name) {
  const clean = String(name ?? '')
    .replace(/\s+/g, ' ')
    .trim()
  if (!clean) throw new Error('NAME_REQUIRED')
  if (clean.length > MAX_TERMINAL_NAME_LENGTH) throw new Error('NAME_TOO_LONG')
  const list = readPairedTerminals()
  const target = list.find((t) => t.deviceId === deviceId)
  if (!target) return null
  target.deviceName = clean
  target.customName = true
  writePairedTerminals(list)
  return clean
}

/**
 * Unlinks a terminal: its token stops working immediately (every LAN request
 * and the live push), so it can't read or write through this main anymore.
 */
export function revokePairedTerminal(deviceId) {
  const list = readPairedTerminals()
  const removed = list.filter((t) => t.deviceId === deviceId)
  if (!removed.length) return false
  writePairedTerminals(list.filter((t) => t.deviceId !== deviceId))
  for (const { token } of removed) {
    terminalLastSeen.delete(token)
    endStaffSessionsFor(token)
    for (const ws of socketsForToken(token)) {
      try {
        ws.close(4001, 'UNPAIRED')
      } catch {
        /* already closed */
      }
    }
  }
  return true
}

// ── DB queries ───────────────────────────────────────────────────────────────

function getActiveLocationId() {
  try {
    return db.get(`SELECT locationId FROM device LIMIT 1`)?.locationId ?? null
  } catch {
    return null
  }
}

function buildInClause(values) {
  return values.map(() => '?').join(', ')
}

const RECENT_SALES_LIMIT = 20

/**
 * What the shift has sold: the money taken (payments of orders not canceled, as the shift page adds it up), how many
 * orders are paid, and the latest of them. A retail sale is paid on the spot, so it never shows as an active order.
 */
function queryShiftSales(shiftId) {
  const taken = db.get(
    `SELECT COALESCE(SUM(p.amount), 0) AS total
     FROM order_payment p
     JOIN "order" o ON o.id = p.orderId
     WHERE o.shiftId = ? AND o.status != 'CANCELED' AND o.deletedAt IS NULL AND p.deletedAt IS NULL`,
    [shiftId]
  )
  const paid = db.get(
    `SELECT COUNT(*) AS count FROM "order"
     WHERE shiftId = ? AND status IN ('PAID', 'COMPLETED') AND deletedAt IS NULL`,
    [shiftId]
  )
  const recent = db.all(
    `SELECT o.id, o.total, COALESCE(o.paidAt, o.updatedAt) AS paidAt,
            (SELECT COUNT(*) FROM order_item oi WHERE oi.orderId = o.id AND oi.isActive = 1) AS itemCount,
            (SELECT GROUP_CONCAT(DISTINCT p.method) FROM order_payment p
              WHERE p.orderId = o.id AND p.deletedAt IS NULL) AS methods
     FROM "order" o
     WHERE o.shiftId = ? AND o.status IN ('PAID', 'COMPLETED') AND o.deletedAt IS NULL
     ORDER BY COALESCE(o.paidAt, o.updatedAt) DESC
     LIMIT ${RECENT_SALES_LIMIT}`,
    [shiftId]
  )
  return {
    count: Number(paid?.count ?? 0),
    total: Math.round(Number(taken?.total ?? 0) * 100) / 100,
    recent
  }
}

/** This device's POS type and its business's currency, so a display formats money like the till does. */
function queryPosProfile() {
  const row = db.get(
    `SELECT d.posType, b.currency, b.language
     FROM device d
     LEFT JOIN business b ON b.id = d.businessId
     LIMIT 1`
  )
  return {
    posType: row?.posType ?? null,
    currency: row?.currency ?? null,
    language: row?.language ?? null
  }
}

function queryPosState() {
  const locationId = getActiveLocationId()
  const statuses = POS_ACTIVE_STATUSES
  const inClause = buildInClause(statuses)

  const params = locationId ? [...statuses, locationId] : [...statuses]
  const locationFilter = locationId ? 'AND o.locationId = ?' : ''

  const orders = db.all(
    `SELECT o.id, o.tableId, o.status, o.subtotal, o.tax, o.total, o.discount,
            o.createdAt, o.updatedAt,
            t.name AS tableName,
            (SELECT COUNT(*) FROM order_item oi WHERE oi.orderId = o.id AND oi.isActive = 1) AS itemCount
     FROM "order" o
     LEFT JOIN restaurant_table t ON t.id = o.tableId
     WHERE o.status IN (${inClause})
       AND o.deletedAt IS NULL
       ${locationFilter}
     ORDER BY o.createdAt ASC`,
    params
  )

  const shiftParams = locationId ? [locationId] : []
  const shiftFilter = locationId ? 'AND s.locationId = ?' : ''
  // openingCash lives on shift_cash_session (one row per shift), not on shift.
  const shift = db.get(
    `SELECT s.id, s.locationId, s.status, cs.openingCash, s.openedAt, s.createdAt, s.updatedAt
     FROM shift s
     LEFT JOIN shift_cash_session cs ON cs.shiftId = s.id AND cs.deletedAt IS NULL
     WHERE s.status = 'OPEN' AND s.deletedAt IS NULL ${shiftFilter}
     ORDER BY s.openedAt DESC
     LIMIT 1`,
    shiftParams
  )

  return {
    orders: orders.map((order) => ({ ...order, kitchen: kitchenStateOf(order.id) })),
    shift: shift ?? null,
    sales: shift ? queryShiftSales(shift.id) : null,
    ...queryPosProfile(),
    timestamp: Date.now()
  }
}

// ── HTTP helpers ─────────────────────────────────────────────────────────────

function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = ''
    req.on('data', (chunk) => (raw += chunk))
    req.on('end', () => {
      try {
        resolve(JSON.parse(raw || '{}'))
      } catch {
        reject(new Error('Invalid JSON'))
      }
    })
    req.on('error', reject)
  })
}

function send(res, status, data) {
  res.setHeader('Content-Type', 'application/json')
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Headers', 'x-local-token, x-staff-session, content-type')
  res.writeHead(status)
  res.end(JSON.stringify(data))
}

const PHOTO_PATH = /^\/photos\/([^/]+)\/(thumb|full)\.webp$/

/** A photo's bytes. Never cached by the asking device: linked devices keep photos in memory only. */
function sendPhoto(res, { bytes, type }) {
  res.setHeader('Content-Type', type)
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.writeHead(200)
  res.end(bytes)
}

// ── Request router ───────────────────────────────────────────────────────────

export async function handleRequest(req, res) {
  const { pathname, searchParams } = new URL(req.url, 'http://localhost')

  if (req.method === 'OPTIONS') {
    res.setHeader('Access-Control-Allow-Origin', '*')
    res.setHeader('Access-Control-Allow-Headers', 'x-local-token, x-staff-session, content-type')
    res.writeHead(204)
    res.end()
    return
  }

  // device_fallback_id is only ever set when machineIdSync() fails (see
  // getDeviceIdentifier() in index.js) — on a normal machine it's never set,
  // so read the device's real identifier straight from its own row instead.
  const selfDevice = db.get(`SELECT deviceIdentifier, id, name, posType FROM device LIMIT 1`)
  const deviceId = selfDevice?.deviceIdentifier ?? selfDevice?.id ?? 'unknown'
  const deviceName = selfDevice?.name || 'Main POS'

  // GET /health — unauthenticated
  if (req.method === 'GET' && pathname === '/health') {
    // A linked device checking on this main sends its token: that counts it as connected, even on a screen that asks
    // for nothing else (a phone choosing its mode, or locked).
    isValidToken(req.headers?.['x-local-token'])
    // posType lets a terminal offer the kitchen display only for restaurants.
    send(res, 200, {
      ok: true,
      deviceId,
      deviceName,
      posType: selfDevice?.posType ?? null,
      role: 'main_server',
      apiVersion: LAN_API_VERSION
    })
    return
  }

  // POST /pair — validates pairing PIN, returns session token
  if (req.method === 'POST' && pathname === '/pair') {
    if (mainSuperseded) {
      send(res, 409, { ok: false, error: 'MAIN_SUPERSEDED' })
      return
    }
    try {
      const body = await readBody(req)
      const pinEntry = getLocalPairingPin()
      if (!pinEntry || body.pin !== pinEntry.pin) {
        send(res, 401, { ok: false, error: 'INVALID_PIN' })
        return
      }
      // The kind of PIN and what the device says it is decide its role (see resolvePairing). A refusal does not use
      // the PIN up.
      const granted = resolvePairing(pinEntry.role, { client: body.client, wants: body.wants })
      if (granted.error) {
        send(res, 403, { ok: false, error: granted.error })
        return
      }
      ConfigService.set('local_pairing_pin', '')
      ConfigService.set('local_pairing_pin_expires_at', '0')
      ConfigService.set('local_pairing_pin_role', '')

      const token = crypto.randomBytes(32).toString('hex')
      const previous = readPairedTerminals().find((t) => t.deviceId === body.deviceId)
      const updated = readPairedTerminals().filter((t) => t.deviceId !== body.deviceId)
      updated.push({
        deviceId: body.deviceId,
        // A name the admin chose survives re-linking the same terminal.
        deviceName: previous?.customName ? previous.deviceName : body.deviceName || 'Terminal',
        ...(previous?.customName ? { customName: true } : {}),
        // What this pairing granted (a re-link takes the new role).
        role: granted.role,
        token,
        pairedAt: Date.now()
      })
      writePairedTerminals(updated)

      send(res, 200, { ok: true, token, serverDeviceId: deviceId })
    } catch {
      send(res, 400, { ok: false, error: 'BAD_REQUEST' })
    }
    return
  }

  // POST /locate — a linked device that lost this main (its IP changed) asks "is it you?" without sending its token
  // (see lanIdentity.js). The proof is bound to the address the question arrived on.
  if (req.method === 'POST' && pathname === '/locate') {
    let body
    try {
      body = await readBody(req)
    } catch {
      send(res, 400, { ok: false, error: 'BAD_REQUEST' })
      return
    }
    const { id, nonce } = body ?? {}
    const entry = readPairedTerminals().find((t) => tokenId(t.token) === id)
    const address = req.socket?.localAddress?.replace(/^::ffff:/, '')
    if (!entry || !address || typeof nonce !== 'string' || !/^[a-f0-9]{32,64}$/.test(nonce)) {
      send(res, 404, { ok: false, error: 'NOT_FOUND' })
      return
    }
    send(res, 200, { ok: true, proof: mainProof(entry.token, nonce, address) })
    return
  }

  // All display endpoints require a valid token
  const token = req.headers['x-local-token']

  // POST /unpair — a linked terminal unlinks itself (its token is forgotten).
  if (req.method === 'POST' && pathname === '/unpair') {
    const entry = isValidToken(token) && readPairedTerminals().find((t) => t.token === token)
    if (!entry) {
      send(res, 401, { ok: false, error: 'UNAUTHORIZED' })
      return
    }
    revokePairedTerminal(entry.deviceId)
    send(res, 200, { ok: true })
    return
  }

  // POST /role {wants} — a linked phone was set to another mode: it gets that role, keeping its link.
  if (req.method === 'POST' && pathname === '/role') {
    if (!isValidToken(token)) {
      send(res, 401, { ok: false, error: 'UNAUTHORIZED' })
      return
    }
    let body
    try {
      body = await readBody(req)
    } catch {
      send(res, 400, { ok: false, error: 'BAD_REQUEST' })
      return
    }
    const list = readPairedTerminals()
    const entry = list.find((t) => t.token === token)
    if (!canSwitchRole(entry?.role, body?.wants)) {
      send(res, 403, { ok: false, error: 'ROLE_NOT_ALLOWED' })
      return
    }
    if (entry.role !== body.wants) {
      entry.role = body.wants
      writePairedTerminals(list)
      // Whoever was unlocked on the old mode is not carried over; wrong-PIN counts are, so switching resets nothing.
      lockStaffOf(token)
    }
    send(res, 200, { ok: true, role: entry.role })
    return
  }

  // POST /rpc — a paired cashier station runs one allowlisted IPC channel
  // against this device's database (see stationChannels.js / ipcRouter.js).
  if (req.method === 'POST' && pathname === '/rpc') {
    if (!isValidToken(token)) {
      send(res, 401, { ok: false, error: 'UNAUTHORIZED' })
      return
    }
    let body
    try {
      body = await readBody(req)
    } catch {
      send(res, 400, { ok: false, error: 'BAD_REQUEST' })
      return
    }
    if (mainSuperseded) {
      send(res, 409, { ok: false, error: 'MAIN_SUPERSEDED' })
      return
    }
    // The token's role (set by the PIN it paired with) decides which channels it may call.
    const paired = readPairedTerminals().find((t) => t.token === token)
    const role = paired?.role ?? ROLE_TERMINAL

    // Staff sessions on a phone: unlock with a PIN checked here, lock to end it.
    const staffMode = STAFF_PIN_MODES[role]
    if (staffMode && body?.channel === 'staff:unlock') {
      const first = Array.isArray(body.args) ? body.args[0] : null
      send(res, 200, await unlockStaff(token, first?.pin, role))
      return
    }
    // Without a session: whoever asks is at a locked phone.
    if (staffMode && body?.channel === 'staff:defaultPinPeople') {
      const people = await defaultPinPeople({ role, mayUnlock: staffMode.mayUnlock })
      send(res, 200, { ok: true, result: people })
      return
    }
    if (staffMode && body?.channel === 'staff:replaceDefaultPin') {
      const first = Array.isArray(body.args) ? body.args[0] : null
      const answer = await replaceDefaultPin(token, first ?? {}, role).catch((err) => ({
        ok: false,
        error: err?.message || 'Request failed'
      }))
      send(res, 200, answer)
      return
    }
    if (staffMode && body?.channel === 'staff:lock') {
      const sessionId = req.headers['x-staff-session']
      if (getStaffSession(token, sessionId)) staffSessions.delete(sessionId)
      send(res, 200, { ok: true, result: { ok: true } })
      return
    }

    if (!isRemoteChannelAllowed(role, body?.channel)) {
      send(res, 403, { ok: false, error: 'CHANNEL_NOT_ALLOWED' })
      return
    }
    try {
      let args = decodeArgs(body.args, body.undefinedIndexes)
      if (staffMode && !staffMode.isOpenChannel(body.channel)) {
        // Every call except the lock screen's needs an unlocked staff member.
        const staff = getStaffSession(token, req.headers['x-staff-session'])
        if (!staff) {
          send(res, 423, { ok: false, error: 'STAFF_LOCKED' })
          return
        }
        args = staffMode.prepareArgs(body.channel, args, staff.user, {
          locationId: getActiveLocationId()
        })
      }
      if (role === ROLE_MANAGER) {
        // A manager phone acts as the user signed in on this main, with credential fields fixed here.
        const actor = ConfigService.getSession()?.user ?? null
        args = prepareManagerArgs(body.channel, args, actor)
        await assertManagerMayEditUser(body.channel, args, actor, (id) =>
          db.get(`SELECT id, role FROM "user" WHERE id = ? AND deletedAt IS NULL`, [id])
        )
        if (isManagerWriteChannel(body.channel)) {
          console.info(
            `[manager] ${paired?.customName || paired?.deviceName || 'phone'} → ${body.channel}`
          )
        }
      }
      let result = await invokeLocalHandler(body.channel, args, { stationRequest: true, role })
      if (role === ROLE_MANAGER || staffMode) result = stripSecrets(result)
      send(res, 200, { ok: true, result })
    } catch (err) {
      // Handler errors travel back as data so the station re-throws the same
      // message the renderer would have seen locally.
      send(res, 200, { ok: false, error: err?.message || 'Request failed' })
    }
    return
  }
  // GET /photos/:id/<thumb|full>.webp — a product photo this main has.
  const photoPath = req.method === 'GET' && PHOTO_PATH.exec(pathname)
  if (photoPath) {
    if (!isValidToken(token)) {
      send(res, 401, { ok: false, error: 'UNAUTHORIZED' })
      return
    }
    const photo = await readPhoto(photoPath[1], photoPath[2])
    if (photo) sendPhoto(res, photo)
    else send(res, 404, { ok: false, error: 'NOT_FOUND' })
    return
  }

  if (req.method === 'GET' && pathname.startsWith('/display/')) {
    if (!isValidToken(token)) {
      send(res, 401, { ok: false, error: 'UNAUTHORIZED' })
      return
    }

    // The kitchen board; `?station=<id>` limits it to what that station prepares (no station: the whole kitchen).
    if (pathname === '/display/kitchen') {
      noteKitchenScreen()
      const stationId = searchParams.get('station') || null
      const orders = getKitchenBoard({ locationId: getActiveLocationId(), stationId })
      const { language } = queryPosProfile()
      send(res, 200, { ok: true, orders, stationId, language, timestamp: Date.now() })
      return
    }

    // What the customer screen shows right now (idle / cart / paying / paid), or null before the first sale.
    if (pathname === '/display/customer') {
      send(res, 200, { ok: true, snapshot: getCustomerSnapshot(), timestamp: Date.now() })
      return
    }

    if (pathname === '/display/pos-state') {
      const state = queryPosState()
      send(res, 200, { ok: true, ...state })
      return
    }

    // Legacy /display/state for backwards compatibility
    if (pathname === '/display/state') {
      send(res, 200, { ok: true, state: { timestamp: Date.now() } })
      return
    }
  }

  // ── Kitchen stations and taking an order (the kitchen display) ──────────────
  if (pathname.startsWith('/kitchen/')) {
    if (!isValidToken(token)) {
      send(res, 401, { ok: false, error: 'UNAUTHORIZED' })
      return
    }

    // The stations a kitchen display can choose from (empty: one kitchen).
    if (req.method === 'GET' && pathname === '/kitchen/stations') {
      const stations = listStations().map(({ id, name, isDefault }) => ({ id, name, isDefault }))
      send(res, 200, { ok: true, stations })
      return
    }

    // Start preparing, ready, delivered, or one step back. No PIN: whoever is at the kitchen's screen, which is a
    // phone or tablet in that mode, or a computer linked as a second screen.
    if (req.method === 'POST' && pathname === '/kitchen/progress') {
      const role = readPairedTerminals().find((t) => t.token === token)?.role ?? ROLE_TERMINAL
      if (role !== ROLE_KITCHEN && role !== ROLE_TERMINAL) {
        send(res, 403, { ok: false, error: 'FORBIDDEN' })
        return
      }
      let body
      try {
        body = await readBody(req)
      } catch {
        send(res, 400, { ok: false, error: 'BAD_REQUEST' })
        return
      }
      send(
        res,
        200,
        moveOrder({
          orderId: String(body?.orderId ?? ''),
          stationId: body?.stationId ? String(body.stationId) : null,
          itemId: body?.itemId ? String(body.itemId) : null,
          quantity: Number(body?.quantity) || null,
          step: body?.step,
          from: body?.from ?? null
        })
      )
      return
    }

    // Phones of version 8 and before: a cook takes (or lets go of) an order with their own PIN, which says who.
    if (
      req.method === 'POST' &&
      (pathname === '/kitchen/assign' || pathname === '/kitchen/release')
    ) {
      const paired = readPairedTerminals().find((t) => t.token === token)
      if (paired?.role !== ROLE_KITCHEN) {
        send(res, 403, { ok: false, error: 'FORBIDDEN' })
        return
      }
      let body
      try {
        body = await readBody(req)
      } catch {
        send(res, 400, { ok: false, error: 'BAD_REQUEST' })
        return
      }
      const checked = await checkStaffPin(token, body?.pin, {
        role: ROLE_KITCHEN,
        mayUnlock: (staffRole) => KITCHEN_STAFF_ROLES.includes(staffRole)
      })
      if (!checked.ok) {
        send(res, 200, checked)
        return
      }
      const act = pathname === '/kitchen/assign' ? assignOrder : releaseOrder
      send(res, 200, {
        ...act({
          orderId: String(body?.orderId ?? ''),
          stationId: body?.stationId ? String(body.stationId) : null,
          user: checked.user
        })
      })
      return
    }
  }

  send(res, 404, { ok: false, error: 'NOT_FOUND' })
}

// ── WebSocket push (kitchen/POS display live updates) ───────────────────────

function socketSetForKind(kind) {
  if (kind === 'kitchen') return [kitchenSockets]
  if (kind === 'pos') return [posSockets]
  if (kind === 'customer') return [customerSockets]
  return [kitchenSockets, posSockets, customerSockets]
}

function flushBroadcast() {
  broadcastTimer = null
  const kinds = pendingBroadcastKinds
  pendingBroadcastKinds = new Set()

  const payload = JSON.stringify({ type: 'refetch' })
  for (const kind of kinds) {
    for (const set of socketSetForKind(kind)) {
      for (const ws of set) {
        try {
          ws.send(payload)
        } catch (err) {
          console.warn('Display push send failed:', err.message)
        }
      }
    }
  }
}

function scheduleBroadcast(kind) {
  pendingBroadcastKinds.add(kind)
  if (broadcastTimer) return
  broadcastTimer = setTimeout(flushBroadcast, BROADCAST_DEBOUNCE_MS)
}

export function attachWebSocketServer(httpServer) {
  wss = new WebSocketServer({ noServer: true })

  httpServer.on('upgrade', (req, socket, head) => {
    const { pathname } = new URL(req.url, 'http://localhost')
    if (pathname !== WS_PATH) {
      socket.destroy()
      return
    }

    const token = req.headers['x-local-token']
    if (!isValidToken(token)) {
      socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n')
      socket.destroy()
      return
    }

    const requested = req.headers['x-display-type']
    const displayType = requested === 'pos' || requested === 'customer' ? requested : 'kitchen'

    wss.handleUpgrade(req, socket, head, (ws) => {
      const set =
        displayType === 'pos'
          ? posSockets
          : displayType === 'customer'
            ? customerSockets
            : kitchenSockets
      // Lets "unlink" drop this terminal's live connection right away.
      ws.terminalToken = token
      set.add(ws)
      ws.on('close', () => set.delete(ws))
      ws.on('error', () => set.delete(ws))
    })
  })

  unsubscribeDisplayChange = onDisplayChange(({ kind }) => scheduleBroadcast(kind))
}

export function detachWebSocketServer() {
  if (broadcastTimer) {
    clearTimeout(broadcastTimer)
    broadcastTimer = null
  }
  pendingBroadcastKinds = new Set()

  if (unsubscribeDisplayChange) {
    unsubscribeDisplayChange()
    unsubscribeDisplayChange = null
  }

  for (const set of [kitchenSockets, posSockets, customerSockets]) {
    for (const ws of set) {
      try {
        ws.terminate()
      } catch {
        // already closed
      }
    }
    set.clear()
  }

  if (wss) {
    try {
      wss.close()
    } catch {
      // already closed
    }
    wss = null
  }
}

// ── Server lifecycle ─────────────────────────────────────────────────────────

export function startLocalServer() {
  if (server) return

  server = http.createServer((req, res) => {
    handleRequest(req, res).catch((err) => {
      console.error('Local server request error:', err.message)
      try {
        send(res, 500, { ok: false, error: 'INTERNAL_ERROR' })
      } catch {
        // response may already be sent
      }
    })
  })

  attachWebSocketServer(server)

  server.listen(LOCAL_HTTP_PORT, '0.0.0.0', () => {
    console.log(`🌐 Local network server on :${LOCAL_HTTP_PORT}`)
  })

  server.on('error', (err) => {
    console.error('Local server error:', err.message)
  })
}

export function stopLocalServer() {
  detachWebSocketServer()

  if (server) {
    server.close()
    server = null
  }
}
