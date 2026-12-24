/**
 * Selling on this device: the calls the sales screens make, answered here the way a desktop main answers a paired
 * phone (its localNetworkServer.js): a staff PIN opens a session, and who is acting and where is decided here, never
 * by the screen.
 */
import { invoke } from './platform/electron.js'
import { db } from './platform/database.js'
import { printTest } from './platform/print.js'
import { cancelPairingPin, generatePairingPin, revokePairedTerminal } from './desktop/main/lib/localNetworkServer.js'
import { registerAreaIPC } from './desktop/main/db/ipc/area.ipc.js'
import { registerBusinessIPC } from './desktop/main/db/ipc/business.ipc.js'
import { registerCategoryIPC } from './desktop/main/db/ipc/category.ipc.js'
import { registerInventoryIPC } from './desktop/main/db/ipc/inventory.ipc.js'
import { registerItemIPC } from './desktop/main/db/ipc/item.ipc.js'
import { registerOrderIPC } from './desktop/main/db/ipc/order.ipc.js'
import { registerPaymentMethodIPC } from './desktop/main/db/ipc/paymentMethod.ipc.js'
import { registerRestaurantTableIPC } from './desktop/main/db/ipc/restaurantTable.ipc.js'
import { registerShiftIPC } from './desktop/main/db/ipc/shift.ipc.js'
import { registerShiftExpenseIPC } from './desktop/main/db/ipc/shiftExpense.ipc.js'
import { registerUserIPC } from './desktop/main/db/ipc/user.ipc.js'
import { DeviceService } from './desktop/main/db/services/device.service.js'
import { PrinterService } from './desktop/main/db/services/printer.service.js'
import { ShiftService } from './desktop/main/db/services/shift.service.js'
import { UserService } from './desktop/main/db/services/user.service.js'
import { onDisplayChange } from './desktop/main/lib/displayChangeEmitter.js'
import { HANDHELD_STAFF_CHANNELS, HANDHELD_STAFF_ROLES, handheldStaffView, PAIRING_MOBILE, prepareHandheldArgs } from './desktop/main/lib/stationChannels.js'

registerAreaIPC()
registerBusinessIPC()
registerCategoryIPC()
registerInventoryIPC()
registerItemIPC()
registerOrderIPC()
registerPaymentMethodIPC()
registerRestaurantTableIPC()
registerShiftIPC()
registerShiftExpenseIPC()
registerUserIPC()

// The desktop's limits for a paired phone.
export const STAFF_SESSION_IDLE_MS = 15 * 60 * 1000
export const PIN_MAX_FAILURES = 5
export const PIN_LOCKOUT_MS = 60 * 1000
const ACTIVE_STATUSES = `('PENDING', 'IN_PROGRESS', 'SERVED', 'BILLING')`

const devices = new DeviceService()
const shifts = new ShiftService()
const users = new UserService()
const printers = new PrinterService()

let staff = null
let lastActiveAt = 0
let failures = 0
let lockedUntil = 0

export function endStaffSession() {
  staff = null
}

/** Opens a session for whoever this PIN belongs to. Throws PIN_LOCKED, INVALID_PIN or ROLE_NOT_ALLOWED. */
async function unlock(pin) {
  if (Date.now() < lockedUntil) throw new Error('PIN_LOCKED')
  const user = /^\d{4,8}$/.test(String(pin ?? '')) ? await users.getByPin(String(pin)) : null
  if (!user) {
    if (++failures < PIN_MAX_FAILURES) throw new Error('INVALID_PIN')
    failures = 0
    lockedUntil = Date.now() + PIN_LOCKOUT_MS
    throw new Error('PIN_LOCKED')
  }
  failures = 0
  if (!HANDHELD_STAFF_ROLES.includes(user.role)) throw new Error('ROLE_NOT_ALLOWED')
  staff = handheldStaffView(user)
  lastActiveAt = Date.now()
  return { session: 'this-device', user: staff, idleMs: STAFF_SESSION_IDLE_MS }
}

/** The shift as the closing screen needs it: what the drawer should hold, and what still stops it from closing. */
async function shiftSummary(locationId) {
  const shift = await shifts.getActive({ locationId })
  if (!shift) return null
  const openedBy = db.get(`SELECT name, lastName FROM "user" WHERE id = ?`, [shift.userId])
  return {
    shift,
    openedBy: openedBy ? [openedBy.name, openedBy.lastName].filter(Boolean).join(' ') : null,
    totals: await shifts.getPaymentTotals(shift.id),
    expenses: shifts.getExpenses(shift.id),
    pendingOrders: await shifts.getPendingOrderCount(shift.id)
  }
}

/** Who may choose the printers and link other devices. */
export const SETUP_ROLES = ['MANAGER', 'ADMIN', 'SUPER_ADMIN']

function onlyManagers() {
  if (!SETUP_ROLES.includes(staff.role)) throw new Error('FORBIDDEN')
}

/** The printer in use for 'receipt' or 'kitchen': products are not assigned to printers here, so there is one of each. */
const printerFor = (type) =>
  db.get(`SELECT * FROM printer WHERE type = ? AND isActive = 1 AND deletedAt IS NULL ORDER BY isDefault DESC, createdAt DESC LIMIT 1`, [type]) ?? null

const PRINTER_TYPES = ['receipt', 'kitchen']

function savePrinter({ type, address, port, paperWidth }) {
  if (!PRINTER_TYPES.includes(type)) throw new Error('INVALID_REQUEST')
  const existing = printerFor(type)
  const printer = { type, name: address, address, port, paperWidth, connection: 'network', isDefault: type === 'receipt' }
  return existing ? printers.updateLocal({ ...printer, id: existing.id }) : printers.createLocal(printer)
}

/** What only the main itself may do. */
const MAIN_CALLS = {
  'shift:summary': (_, locationId) => shiftSummary(locationId),
  'shift:printClose': ({ shiftId }) => invoke('shift:printClose', [shiftId]),
  'printer:list': () => PRINTER_TYPES.map(printerFor).filter(Boolean),
  'printer:save': (input) => {
    onlyManagers()
    return savePrinter(input)
  },
  'printer:remove': ({ type }) => {
    onlyManagers()
    const printer = printerFor(type)
    return printer && printers.deleteLocal(printer.id)
  },
  'printer:test': (input) => {
    onlyManagers()
    return printTest(input)
  },
  // Only phones and tablets: a computer finds its main by a broadcast that a phone is not allowed to send.
  'linked:newPin': () => {
    onlyManagers()
    return generatePairingPin(PAIRING_MOBILE)
  },
  'linked:cancelPin': () => cancelPairingPin(),
  'linked:remove': ({ deviceId }) => {
    onlyManagers()
    return revokePairedTerminal(deviceId)
  },
  'shift:close': ({ shiftId, closingCash }) => invoke('shift:close', [{ shiftId, closingCash, userId: staff.id }]),
  'shiftExpense:add': ({ shiftId, amount, note }) => invoke('shiftExpense:add', [{ shiftId, amount, note, userId: staff.id }]),
  'shiftExpense:remove': ({ id }) => invoke('shiftExpense:remove', [{ id, userId: staff.id, userRole: staff.role }])
}

/** Answers one call of the sales screens. Throws STAFF_LOCKED without a session. */
export async function callPos(channel, args = []) {
  if (channel === 'staff:unlock') return unlock(args[0]?.pin)
  if (channel === 'staff:lock') return endStaffSession()

  if (staff && Date.now() - lastActiveAt > STAFF_SESSION_IDLE_MS) endStaffSession()
  if (!staff) throw new Error('STAFF_LOCKED')
  lastActiveAt = Date.now()
  const locationId = devices.getSelf()?.locationId ?? null
  if (Object.hasOwn(MAIN_CALLS, channel)) return MAIN_CALLS[channel](args[0] ?? {}, locationId)
  if (!HANDHELD_STAFF_CHANNELS.includes(channel)) throw new Error('CHANNEL_NOT_ALLOWED')
  return invoke(channel, prepareHandheldArgs(channel, args, staff, { locationId }))
}

/** The location's orders in progress, for the tables and the sales on hold (the desktop's /display/pos-state). */
export function posState() {
  const orders = db.all(
    `SELECT o.id, o.tableId, o.status, o.total, o.createdAt, o.updatedAt, t.name AS tableName,
            (SELECT COUNT(*) FROM order_item oi WHERE oi.orderId = o.id AND oi.isActive = 1) AS itemCount
     FROM "order" o LEFT JOIN restaurant_table t ON t.id = o.tableId
     WHERE o.status IN ${ACTIVE_STATUSES} AND o.deletedAt IS NULL AND o.locationId = ?
     ORDER BY o.createdAt ASC`,
    [devices.getSelf()?.locationId ?? null]
  )
  return { orders }
}

export function hasOpenShift(locationId) {
  return Boolean(db.get(`SELECT id FROM shift WHERE locationId = ? AND status = 'OPEN' AND deletedAt IS NULL LIMIT 1`, [locationId]))
}

export { onPrintProblems, printProblems, retryPrints, forgetPrintProblems } from './platform/print.js'

/** Runs `listener` after an order or the shift changes. Returns how to stop. */
export const onPosChange = (listener) =>
  onDisplayChange(({ kind }) => {
    // What the customer's screen shows comes from the sale itself.
    if (kind !== 'customer') listener()
  })
