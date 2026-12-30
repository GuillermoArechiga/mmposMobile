/**
 * Selling on this device: the calls the sales screens make, answered here the way a desktop main answers a paired
 * phone (its localNetworkServer.js): a staff PIN opens a session, and who is acting and where is decided here, never
 * by the screen.
 */
import { ADMIN_CALLS, answerOperation } from './admin.js'
import { invoke } from './platform/electron.js'
import { db } from './platform/database.js'
import { getTicketStyle, previewTicket, printTest, saveTicketStyle } from './platform/print.js'
import { cancelPairingPin, generatePairingPin, renamePairedTerminal, revokePairedTerminal } from './desktop/main/lib/localNetworkServer.js'
import { registerAreaIPC } from './desktop/main/db/ipc/area.ipc.js'
import { registerBusinessIPC } from './desktop/main/db/ipc/business.ipc.js'
import { registerCategoryIPC } from './desktop/main/db/ipc/category.ipc.js'
import { registerDeliveryPlatformIPC } from './desktop/main/db/ipc/deliveryPlatform.ipc.js'
import { registerInventoryIPC } from './desktop/main/db/ipc/inventory.ipc.js'
import { registerItemIPC } from './desktop/main/db/ipc/item.ipc.js'
import { registerOrderIPC } from './desktop/main/db/ipc/order.ipc.js'
import { registerPaymentMethodIPC } from './desktop/main/db/ipc/paymentMethod.ipc.js'
import { registerPhotoIPC } from './desktop/main/db/ipc/photo.ipc.js'
import { registerRestaurantTableIPC } from './desktop/main/db/ipc/restaurantTable.ipc.js'
import { registerShiftIPC } from './desktop/main/db/ipc/shift.ipc.js'
import { registerShiftExpenseIPC } from './desktop/main/db/ipc/shiftExpense.ipc.js'
import { registerUserIPC } from './desktop/main/db/ipc/user.ipc.js'
import { roleMay } from './desktop/main/db/services/permission.service.js'
import { DeviceService } from './desktop/main/db/services/device.service.js'
import { OrderService } from './desktop/main/db/services/order.service.js'
import { PrinterService } from './desktop/main/db/services/printer.service.js'
import { ShiftService } from './desktop/main/db/services/shift.service.js'
import { UserService } from './desktop/main/db/services/user.service.js'
import { kitchenStateOf } from './desktop/main/db/services/kitchen.service.js'
import { notifyDisplayChange, onDisplayChange } from './desktop/main/lib/displayChangeEmitter.js'
import { HANDHELD_STAFF_CHANNELS, handheldStaffView, mayUnlockHandheld, PAIRING_MOBILE, prepareHandheldArgs, ROLE_TERMINAL } from './desktop/main/lib/stationChannels.js'

registerAreaIPC()
registerBusinessIPC()
registerCategoryIPC()
registerDeliveryPlatformIPC()
registerInventoryIPC()
registerItemIPC()
registerOrderIPC()
registerPaymentMethodIPC()
registerPhotoIPC()
registerRestaurantTableIPC()
registerShiftIPC()
registerShiftExpenseIPC()
registerUserIPC()

// The desktop's limits for a paired phone.
export const STAFF_SESSION_IDLE_MS = 15 * 60 * 1000
export const PIN_MAX_FAILURES = 5
export const PIN_LOCKOUT_MS = 60 * 1000
/** Shifts per page of the history: the desktop's. */
const HISTORY_PAGE = 10
const ACTIVE_STATUSES = `('PENDING', 'IN_PROGRESS', 'SERVED', 'BILLING')`

const devices = new DeviceService()
const orders = new OrderService()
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

const ADMIN_ROLES = ['ADMIN', 'SUPER_ADMIN']

/** The people who work at this location, administrators included. */
const team = () =>
  db.all(
    `SELECT * FROM "user" WHERE isActive = 1 AND deletedAt IS NULL AND (locationId = ? OR locationId IS NULL) ORDER BY name ASC`,
    [devices.getSelf()?.locationId ?? null]
  )
const personView = ({ id, name, lastName, role }) => ({ id, name: [name, lastName].filter(Boolean).join(' '), role })

/** Who can sell here and still has the PIN every administrator starts with. */
const peopleWithDefaultPin = async () => (await users.peopleWithDefaultPin()).filter(({ role }) => mayUnlockHandheld(role))

/** Whose PIN this is. Throws PIN_LOCKED or INVALID_PIN, or PIN_IS_DEFAULT when it must be replaced first. */
async function whoHas(pin) {
  if (Date.now() < lockedUntil) throw new Error('PIN_LOCKED')
  let user
  try {
    user = await users.validatePin(String(pin ?? ''))
  } catch (err) {
    // Someone who cannot sell here would get a "choose your new PIN" page with nobody on it.
    if (err.message === 'PIN_IS_DEFAULT' && !(await peopleWithDefaultPin()).length) throw new Error('ROLE_NOT_ALLOWED')
    if (!['INVALID_PIN', 'PIN_REQUIRED'].includes(err.message)) throw err
    if (++failures < PIN_MAX_FAILURES) throw new Error('INVALID_PIN')
    failures = 0
    lockedUntil = Date.now() + PIN_LOCKOUT_MS
    throw new Error('PIN_LOCKED')
  }
  failures = 0
  return user
}

/** The first time someone unlocks with the default PIN: who they are, and the PIN that will be theirs from now on. */
async function replaceDefaultPin({ userId, pin }) {
  if (Date.now() < lockedUntil) throw new Error('PIN_LOCKED')
  if (!(await peopleWithDefaultPin()).some((person) => person.id === userId)) throw new Error('INVALID_PIN')
  await users.setPin({ userId, pin })
  return unlock(pin)
}

/** For what a locked till must not let anyone do, such as leaving the location without its main. */
async function checkAdminPin(pin) {
  const user = await whoHas(pin)
  if (!ADMIN_ROLES.includes(user.role)) throw new Error('ADMIN_PIN_REQUIRED')
  return true
}

/** An administrator who forgot their PIN. Only after the server accepted their account's password. */
export async function resetForgottenPin(userId, pin) {
  if (!team().some((user) => user.id === userId && ADMIN_ROLES.includes(user.role))) throw new Error('User not found')
  await users.setPin({ userId, pin })
  failures = 0
  lockedUntil = 0
}

/** Opens a session for whoever this PIN belongs to. Throws ROLE_NOT_ALLOWED, or what whoHas throws. */
async function unlock(pin) {
  const user = await whoHas(pin)
  if (!mayUnlockHandheld(user.role)) throw new Error('ROLE_NOT_ALLOWED')
  staff = handheldStaffView(user)
  lastActiveAt = Date.now()
  return { session: 'this-device', user: staff, idleMs: STAFF_SESSION_IDLE_MS }
}

/** The Shift pages show the sales of everybody. */
function onlyShiftStaff() {
  if (!['sell', 'shift', 'expenses'].some((permission) => roleMay(staff.role, permission))) throw new Error('FORBIDDEN')
}

/** The desktop's Shift page, with or without an open shift, and what still stops it from closing. */
async function shiftSummary(locationId) {
  onlyShiftStaff()
  const summary = await shifts.getSummary({ locationId })
  return { ...summary, pendingOrders: await shifts.getPendingOrderCount(summary.activeShift?.id) }
}

/** Choosing the printers, linking other devices and the staff's PINs. */
function onlySetup() {
  if (!roleMay(staff.role, 'setup')) throw new Error('FORBIDDEN')
}

/** Someone of this location's team. Only an administrator touches another administrator's PIN. */
function teamMember(userId) {
  onlySetup()
  const user = team().find(({ id }) => id === userId)
  if (!user) throw new Error('User not found')
  if (ADMIN_ROLES.includes(user.role) && !ADMIN_ROLES.includes(staff.role)) throw new Error('FORBIDDEN')
  return user
}

function staffPins() {
  onlySetup()
  return team().map((user) => {
    const isAdmin = ADMIN_ROLES.includes(user.role)
    // Without a PIN an administrator would get the default one again, and nobody removes the one they are using.
    return {
      ...personView(user),
      hasPin: Boolean(user.pinHash),
      canSet: !isAdmin || ADMIN_ROLES.includes(staff.role),
      canRemove: Boolean(user.pinHash) && !isAdmin && user.id !== staff.id
    }
  })
}

const PRINTER_TYPES = ['receipt', 'kitchen', 'label']
const DESIGN_KINDS = ['kitchen', 'bar', 'product', 'final', 'pre_check', 'shift_close']

/** Without an `id` it is a new one. A phone only reaches printers of its network, not USB, Bluetooth or the system's. */
function savePrinter({ id, name, station, type, address, port, paperWidth, copies, isDefault }) {
  if (!PRINTER_TYPES.includes(type) || !address) throw new Error('INVALID_REQUEST')
  const printer = { name, station, type, address, port, paperWidth, copies, isDefault, connection: 'network' }
  return id ? printers.updateLocal({ ...printer, id }) : printers.createLocal(printer)
}

const posType = () => devices.getSelf()?.posType ?? 'RETAIL'
function designKind(kind) {
  if (!DESIGN_KINDS.includes(kind)) throw new Error('INVALID_REQUEST')
  return kind
}


/** The open orders of Rappi and the other platforms, with their products. Shown even while the till is locked. */
async function deliveryOrders() {
  const open = orders.getActiveDeliveryOrders(devices.getSelf()?.locationId ?? null)
  return Promise.all(open.map(({ id }) => orders.getById(id)))
}

/** Of these orders, the numbers of those the platform canceled: whoever cancels or rejects here is recorded. */
const canceledByPlatform = (ids) =>
  ids
    .map((id) => db.get(`SELECT externalOrderId, status, canceledById FROM "order" WHERE id = ?`, [id]))
    .filter((order) => order?.status === 'CANCELED' && !order.canceledById)
    .map((order) => order.externalOrderId)

/** What only the main itself may do. */
const MAIN_CALLS = {
  // Answering a delivery order needs internet: the platform only knows the server.
  'delivery:unlinked': () => invoke('deliveryPlatform:listUnlinkedItems', []),
  'delivery:accept': (orderId) => invoke('deliveryPlatform:acceptOrder', [orderId]),
  'delivery:reject': (input) => invoke('deliveryPlatform:rejectOrder', [input]),
  'delivery:link': (input) => invoke('deliveryPlatform:linkItem', [input]),
  'shift:summary': (_, locationId) => shiftSummary(locationId),
  'shift:history': ({ page, from, to }, locationId) => {
    onlyShiftStaff()
    return shifts.getHistory(locationId, page, HISTORY_PAGE, { from, to })
  },
  // The desktop's `receive`: it only adds, and asks for that permission.
  'stock:receive': ({ items, note }, locationId) => invoke('inventory:receive', [{ items, locationId, note, userId: staff.id }]),
  'shift:printClose': ({ shiftId }) => invoke('shift:printClose', [shiftId]),
  'printer:list': () => printers.getAll(),
  'printer:save': (input) => {
    onlySetup()
    return savePrinter(input)
  },
  'printer:remove': ({ id }) => {
    onlySetup()
    return printers.deleteLocal(id)
  },
  'printer:toggle': ({ id, enabled }) => {
    onlySetup()
    return printers.toggle({ id, enabled })
  },
  'printer:setDefault': ({ id }) => {
    onlySetup()
    return printers.setDefault(id)
  },
  'printer:design': ({ kind }) => {
    onlySetup()
    return printers.getDesign(designKind(kind), posType())
  },
  'printer:saveDesign': ({ kind, design }) => {
    onlySetup()
    return printers.saveDesign(designKind(kind), posType(), design)
  },
  'printer:style': () => getTicketStyle(),
  'printer:saveStyle': (style) => {
    onlySetup()
    return saveTicketStyle(style)
  },
  // The ticket as it would print, with a design that is not saved yet.
  'printer:preview': ({ kind, design, style }) => {
    onlySetup()
    return previewTicket({ kind: designKind(kind), design, style, posType: posType(), operatorUserId: staff.id })
  },
  'printer:test': (input) => {
    onlySetup()
    return printTest(input)
  },
  // `computer`: another till, kitchen or customer screen running the desktop app. Otherwise a phone or tablet.
  'linked:newPin': ({ computer }) => {
    onlySetup()
    return generatePairingPin(computer ? ROLE_TERMINAL : PAIRING_MOBILE)
  },
  'staffPin:list': () => staffPins(),
  'staffPin:set': ({ userId, pin }) => users.setPin({ userId: teamMember(userId).id, pin }),
  'staffPin:remove': async ({ userId }) => {
    teamMember(userId)
    if (!staffPins().find(({ id }) => id === userId).canRemove) throw new Error('FORBIDDEN')
    await users.clearPin({ userId })
  },
  'linked:cancelPin': () => cancelPairingPin(),
  'linked:remove': ({ deviceId }) => {
    onlySetup()
    return revokePairedTerminal(deviceId)
  },
  'linked:rename': ({ deviceId, name }) => {
    onlySetup()
    return renamePairedTerminal(deviceId, name)
  },
  'shift:close': ({ shiftId, closingCash }) => invoke('shift:close', [{ shiftId, closingCash, userId: staff.id }]),
  'shiftExpense:add': ({ shiftId, amount, note }) => invoke('shiftExpense:add', [{ shiftId, amount, note, userId: staff.id }]),
  'shiftExpense:remove': ({ id }) => invoke('shiftExpense:remove', [{ id, userId: staff.id, userRole: staff.role }])
}

/** Someone is touching the screen: filling in a long form does not lock the till, though it asks the engine nothing. */
export function keepStaffSession() {
  if (staff && Date.now() - lastActiveAt <= STAFF_SESSION_IDLE_MS) lastActiveAt = Date.now()
}

/** Throws STAFF_LOCKED without a session, and counts as someone using the till. */
function touchSession() {
  if (staff && Date.now() - lastActiveAt > STAFF_SESSION_IDLE_MS) endStaffSession()
  if (!staff) throw new Error('STAFF_LOCKED')
  lastActiveAt = Date.now()
}

/** Products, inventory, reports and settings are the administrators', as on the desktop. */
async function asAdmin(action) {
  if (!ADMIN_ROLES.includes(staff.role)) throw new Error('FORBIDDEN')
  return action({ staff, locationId: devices.getSelf()?.locationId ?? null })
}

/** Answers one query of the admin pages (admin.js) with this device's own data. */
export async function askAdmin(operation, variables) {
  touchSession()
  const answer = await asAdmin((who) => answerOperation(operation, variables, who))
  // A new price or table has to reach the sale in progress and the linked devices.
  if (/^(Create|Update|Delete|Enable|Disable|Archive|Bulk|Link|Adjust|Batch|Init)/.test(operation)) notifyDisplayChange({ kind: 'both' })
  return answer
}

/** Answers one call of the sales screens. Throws STAFF_LOCKED without a session. */
export async function callPos(channel, args = []) {
  if (channel === 'staff:unlock') return unlock(args[0]?.pin)
  if (channel === 'staff:lock') return endStaffSession()
  // Without a session: whoever asks is at a locked till.
  if (channel === 'staff:defaultPinPeople') return peopleWithDefaultPin()
  if (channel === 'delivery:orders') return deliveryOrders()
  if (channel === 'delivery:canceled') return canceledByPlatform(args[0] ?? [])
  if (channel === 'staff:replaceDefaultPin') return replaceDefaultPin(args[0] ?? {})
  if (channel === 'staff:checkAdminPin') return checkAdminPin(args[0]?.pin)

  touchSession()
  const locationId = devices.getSelf()?.locationId ?? null
  if (Object.hasOwn(ADMIN_CALLS, channel)) {
    const answer = await asAdmin((who) => ADMIN_CALLS[channel](args[0] ?? {}, who))
    if (/^admin:(save|toggle|order|delete)/.test(channel)) notifyDisplayChange({ kind: 'both' })
    return answer
  }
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
  return { orders: orders.map((order) => ({ ...order, kitchen: kitchenStateOf(order.id) })) }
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
