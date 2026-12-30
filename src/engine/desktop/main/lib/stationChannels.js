// COPY of mmPosApp/src/main/lib/stationChannels.js (npm run engine). Do not edit here.
/**
 * Cashier station routing table.
 *
 * A cashier station is a paired terminal (device_role = 'terminal') whose
 * display type is 'cashier': it runs the normal POS screens, but every read
 * and write goes to the MAIN device's database over the LAN (POST /rpc on the
 * main's local server). The station keeps no business data of its own.
 *
 * - REMOTE  → executed on the main device (also the main's /rpc allowlist).
 * - LOCAL   → always executed on the station itself (its own config, printers,
 *             pairing, app updates).
 * - anything else is refused on a station: the station is POS-only, so admin
 *   areas (inventory edits, users, settings, reports, cloud sync) stay on the
 *   main device.
 */
import { ConfigService } from '../db/services/config.service.js'
import { permissionsFor, roleMay } from '../db/services/permission.service.js'

export const CASHIER_DISPLAY_TYPE = 'cashier'
export const DISPLAY_TYPE_CONFIG_KEY = 'secondary_display_type'

export function isCashierStation() {
  return (
    ConfigService.get('device_role') === 'terminal' &&
    ConfigService.get(DISPLAY_TYPE_CONFIG_KEY) === CASHIER_DISPLAY_TYPE
  )
}

export const STATION_REMOTE_CHANNELS = new Set([
  // Station bootstrap + ticket data (registered by station.ipc.js on the main)
  'station:getContext',
  'print:getCustomerTicketPayload',
  'print:getShiftClosePayload',

  // Device identity: a station sells as the main's device/location/posType
  'db:device:get',
  'device:getSelf',

  // Orders (sell, tables, payments). Kitchen tickets print on the main.
  'order:create',
  'order:getById',
  'order:addItem',
  'order:updateItem',
  'order:removeItem',
  'order:requestBill',
  'order:addPayment',
  'order:updateStatus',
  'order:applyDiscount',
  'order:recalculate',
  'order:calculateEvenSplit',
  'order:calculateItemSplit',
  'order:getAdjustments',
  'order:getAuditLogs',
  'order:getUpdatedSince',
  'order:getActive',
  'order:getActiveDeliveryOrders',
  'order:deliver',
  'order:printKitchen',

  // Answering delivery orders (Rappi)
  'deliveryPlatform:acceptOrder',
  'deliveryPlatform:rejectOrder',
  'deliveryPlatform:listUnlinkedItems',
  'deliveryPlatform:linkItem',

  // Catalog (read-only)
  'item:getAll',
  'item:getById',
  'item:getPage',
  'item:findByCode',
  'item:checkPrice',
  'item:searchMenu',
  'item:listModifiers',
  'photo:status',
  'category:getAll',
  'category:getById',
  'inventory:getStock',
  'inventory:getStockForItem',
  'inventory:getLowStock',
  'inventory:receive',

  // Restaurant floor (read-only)
  'area:getAll',
  'area:getById',
  'table:getAll',
  'table:getAreas',
  'table:getById',

  // Shared location shift + drawer expenses
  'shift:getActive',
  'shift:getById',
  'shift:getAll',
  'shift:getHistory',
  'shift:getSummary',
  'shift:open',
  'shift:close',
  'shiftExpense:add',
  'shiftExpense:list',
  'shiftExpense:remove',

  // Lock screen / staff (read + PIN/RFID checks, and replacing the default PIN with one's own)
  'user:getActive',
  'user:getAll',
  'user:getById',
  'user:getByPin',
  'user:getByRfid',
  'user:hasPins',
  'user:hasRfids',
  'user:validatePin',
  'user:defaultPinPeople',
  'user:replaceDefaultPin',
  'user:validateRfid',

  // Business context
  'business:getById',
  'location:getAll',
  'location:getById',
  'subscription:getActive',
  'subscription:getAll',
  'paymentMethod:getAll',

  // Electronic invoices for station sales
  'facturama:isActiveForLocation',
  'facturama:getInvoiceForOrder',
  'facturama:getInvoicesForOrders',
  'facturama:sendInvoice',
  'facturama:createInvoice',
  'facturama:getCustomerByRfc',
  'facturama:getDeviceIntegration',
  'facturama:listConnections'
])

// ── Manager (mobile "manage my business") ────────────────────────────────────
// A manager is a paired phone/tablet whose PIN was generated for the manager
// role by an admin on this main. It reads reports, shifts, products and stock
// and may adjust stock; it cannot sell, and cashier stations cannot call any
// of the manager-only channels (reports, product list) either.
export const ROLE_TERMINAL = 'terminal'
export const ROLE_MANAGER = 'manager'
export const ROLE_HANDHELD = 'handheld'
// A phone or tablet used as a kitchen display (the mobile app's "Cocina" mode): it only reads the kitchen board
// (/display/kitchen and its live updates). It can call no /rpc channel at all.
export const ROLE_KITCHEN = 'kitchen'
// A phone or tablet used as a secondary display (the mobile app's "Pantalla" mode): the customer-facing screen (cart,
// total, change) or the POS summary. Read-only like the kitchen: it can call no /rpc channel.
export const ROLE_DISPLAY = 'display'
// A phone or tablet used for quick inventory (the mobile app's "Inventario rápido" mode): it finds a product and adds
// stock or records a count, and nothing else. Every change needs the PIN of someone who may do it.
export const ROLE_INVENTORY = 'inventory'
// A PIN-only kind, never a device's role: "a phone or tablet". The mobile app says which of these it was set up as
// and that is the role it gets. The manager role is deliberately not among them.
export const PAIRING_MOBILE = 'mobile'
export const MOBILE_PAIRING_ROLES = [ROLE_HANDHELD, ROLE_KITCHEN, ROLE_DISPLAY, ROLE_INVENTORY]
export const PAIRING_ROLES = [
  PAIRING_MOBILE,
  ROLE_TERMINAL,
  ROLE_MANAGER,
  ROLE_HANDHELD,
  ROLE_KITCHEN,
  ROLE_DISPLAY,
  ROLE_INVENTORY
]

/**
 * A linked phone or tablet may change between the phone modes without linking again (a phone-or-tablet PIN could have
 * given it any of them). It can never become a manager or a till this way, and those cannot become a phone mode.
 */
export const canSwitchRole = (from, to) =>
  MOBILE_PAIRING_ROLES.includes(from) && MOBILE_PAIRING_ROLES.includes(to)

/**
 * What a device pairing with a PIN of kind `pinKind` becomes: `{ role }`, or `{ error }` (the PIN stays valid).
 * `client` is 'mobile' for the phone app; `wants` is the mode the phone was set up as.
 */
export function resolvePairing(pinKind, { client, wants } = {}) {
  if (pinKind === PAIRING_MOBILE) {
    if (client !== 'mobile') return { error: 'PIN_FOR_PHONE' }
    return MOBILE_PAIRING_ROLES.includes(wants) ? { role: wants } : { error: 'PIN_WRONG_KIND' }
  }
  // A phone cannot be a till or display: refused so the phone can say which PIN to make. (Older phones send no
  // client.)
  if (client === 'mobile' && pinKind === ROLE_TERMINAL) return { error: 'PIN_FOR_COMPUTER' }
  // A PIN made for one kind is refused to a phone set up as another, instead of linking a device that could not do
  // its job.
  if (wants && wants !== pinKind) return { error: 'PIN_WRONG_KIND' }
  return { role: pinKind }
}

/**
 * What a manager phone (the "manage my business" mobile app) may do on this
 * main device: the same areas the web admin covers. It never gets raw access to
 * credentials (see stripSecrets / prepareManagerArgs below), accounts' passwords
 * are not created or changed from a phone, and every write is attributed to the
 * user signed in on this main, not to anything the phone claims.
 */
export const MANAGER_READ_CHANNELS = [
  // Context + identity
  'station:getContext',
  'db:device:get',
  'device:getSelf',
  'business:getById',
  'location:getAll',
  'location:getById',
  'paymentMethod:getAll',

  // Sales mirror (computed on this main from its own database)
  'report:getSummary',
  'report:getOrders',
  'report:getProducts',
  'order:getById',
  'order:getAuditLogs',

  // Shifts ("Ver turno" uses the close-report data) and drawer expenses
  'shift:getActive',
  'shift:getById',
  'shift:getHistory',
  'shift:getSummary',
  'print:getShiftClosePayload',
  'shiftExpense:list',

  // Catalog
  'item:getPage',
  'item:getAll',
  'item:getById',
  'item:listModifiers',
  'item:getCostHistory',
  'category:getAll',
  'category:getById',

  // Inventory
  'inventory:getStock',
  'inventory:getStockForItem',
  'inventory:getLowStock',
  'inventory:listMovements',

  // Floor + team (user rows are stripped of credentials before they leave)
  'table:getAll',
  'table:getAreas',
  'area:getAll',
  'user:getAll',
  'user:getById'
]

export const MANAGER_WRITE_CHANNELS = [
  // Catalog
  'item:create',
  'item:update',
  'item:delete',
  'category:create',
  'category:update',
  'category:delete',
  'category:toggle',

  // Inventory (movements only; quantity is derived)
  'inventory:adjust',
  'inventory:initStock',
  'inventory:updateThresholds',

  // Cash drawer
  'shiftExpense:add',
  'shiftExpense:remove',

  // Locations, business, payment methods
  'location:createLocal',
  'location:updateLocal',
  'location:toggle',
  'business:update',
  'paymentMethod:update',

  // Team (no password changes and no account creation from a phone)
  'user:updateLocal',
  'user:setPin',
  'user:clearPin',
  'user:softDelete'
]

export const MANAGER_REMOTE_CHANNELS = new Set([
  ...MANAGER_READ_CHANNELS,
  ...MANAGER_WRITE_CHANNELS
])

export const isManagerWriteChannel = (channel) => MANAGER_WRITE_CHANNELS.includes(channel)

const SECRET_KEYS = new Set([
  'passwordHash',
  'pinHash',
  'rfidCode',
  'twoFactorSecret',
  'password',
  'accessToken',
  'refreshToken'
])

/** Deep copy of `value` without credential fields (applied to every manager answer). */
export function stripSecrets(value) {
  if (Array.isArray(value)) return value.map(stripSecrets)
  if (value && typeof value === 'object') {
    const out = {}
    for (const [key, inner] of Object.entries(value)) {
      if (!SECRET_KEYS.has(key)) out[key] = stripSecrets(inner)
    }
    return out
  }
  return value
}

const pick = (source, keys) =>
  Object.fromEntries(keys.filter((k) => source && k in source).map((k) => [k, source[k]]))

const omit = (source, keys) =>
  Object.fromEntries(Object.entries(source ?? {}).filter(([k]) => !keys.includes(k)))

// Roles a phone may assign. Only admins have login credentials (email + password); every other
// role is PIN-only staff, so ADMIN (and the platform's SUPER_ADMIN) are never granted from a phone.
const ASSIGNABLE_ROLES = ['MANAGER', 'CASHIER', 'WAITER', 'ACCOUNTER', 'CHEF', 'KITCHEN_HELPER']

/**
 * Normalizes the arguments of a manager's write before it reaches the handler:
 * fields that carry identity or credentials are fixed here (`actor` is the user
 * signed in on this main), and handlers that take free-form objects only see
 * the fields a phone is meant to edit. Returns the args to run, or throws.
 */
export function prepareManagerArgs(channel, args = [], actor = null) {
  const first = args[0]
  const actorId = actor?.id ?? null
  const actorRole = actor?.role ?? null
  const rest = args.slice(1)

  switch (channel) {
    case 'user:updateLocal': {
      const input = first?.input ?? first
      const safe = pick(input, [
        'id',
        'name',
        'lastName',
        'phone',
        'phonePrefix',
        'email',
        'role',
        'locationId'
      ])
      if ('role' in safe && !ASSIGNABLE_ROLES.includes(safe.role))
        throw new Error('Role not allowed')
      return [{ input: safe, actingUserId: actorId }, ...rest]
    }
    case 'user:softDelete':
      return [{ id: first?.id, actingUserId: actorId }, ...rest]
    case 'shiftExpense:add':
      return [{ ...pick(first, ['shiftId', 'amount', 'note']), userId: actorId }, ...rest]
    case 'shiftExpense:remove':
      return [{ id: first?.id, userId: actorId, userRole: actorRole }, ...rest]
    case 'inventory:adjust':
      return [
        {
          ...pick(first, [
            'itemId',
            'variationId',
            'locationId',
            'type',
            'quantity',
            'reason',
            'movementDate'
          ]),
          userId: actorId
        },
        ...rest
      ]
    case 'inventory:initStock':
      return [
        {
          ...pick(first, [
            'itemId',
            'variationId',
            'locationId',
            'quantity',
            'minStock',
            'maxStock'
          ]),
          userId: actorId
        },
        ...rest
      ]
    case 'business:update':
      return [
        pick(first, [
          'id',
          'name',
          'address',
          'language',
          'currency',
          'deductTaxFromProfit',
          'ticketLogo'
        ]),
        ...rest
      ]
    case 'paymentMethod:update':
      return [
        Array.isArray(first) ? first.map((m) => pick(m, ['code', 'label', 'isEnabled'])) : first,
        ...rest
      ]
    case 'location:createLocal':
    case 'location:updateLocal':
      return [
        pick(first, [
          'id',
          'name',
          'code',
          'address',
          'city',
          'state',
          'zipCode',
          'country',
          'phone',
          'timezone'
        ]),
        ...rest
      ]
    case 'item:create':
    case 'item:update':
      // Sync bookkeeping is the main's business, never a phone's.
      return [omit(first, ['version', 'deviceId', 'deletedAt', 'createdAt', 'updatedAt']), ...rest]
    case 'user:setPin':
      return [{ userId: first?.userId, pin: first?.pin }, ...rest]
    case 'user:clearPin':
      return [typeof first === 'string' ? first : first?.userId, ...rest]
    default:
      return args
  }
}

// ── Handheld (mobile POS: waiter / second till on a phone) ───────────────────
// A handheld is a paired phone that sells: the restaurant or retail POS of this
// main, run by whichever staff member unlocked it with their PIN. Unlike a
// desktop cashier station it never says who is acting: the PIN opens a staff
// session HERE (localNetworkServer staff:unlock) and every write is stamped
// with that staff member, whatever the phone sends. Answers never carry
// credentials (stripSecrets).

/** Who may unlock a handheld, if the business lets their role do anything there (ACCOUNTER cannot). */
export const HANDHELD_STAFF_ROLES = ['ADMIN', 'SUPER_ADMIN', 'MANAGER', 'CASHIER', 'WAITER']

/** Who can take an order on a kitchen display (by their own PIN): the cooks. A chef can also take over or release anyone's. */
export const KITCHEN_STAFF_ROLES = ['CHEF', 'KITCHEN_HELPER']
export const CHEF_ROLE = 'CHEF'

/** Callable before anyone unlocks: what the lock screen needs (business name, POS type). */
export const HANDHELD_OPEN_CHANNELS = ['station:getContext', 'device:getSelf']

/** Callable only with an unlocked staff session. */
export const HANDHELD_STAFF_CHANNELS = [
  // Catalog + floor
  'business:getById',
  'paymentMethod:getAll',
  'item:getAll',
  'item:getById',
  'item:findByCode',
  'item:checkPrice',
  'item:searchMenu',
  'item:listModifiers',
  'category:getAll',
  'inventory:getStock',
  'inventory:getStockForItem',
  'inventory:getLowStock',
  'inventory:quickSave',
  'table:getAll',
  'table:getAreas',
  'area:getAll',
  // Shift
  'shift:getActive',
  'shift:open',
  // Orders
  'order:getById',
  'order:create',
  'order:addItem',
  'order:updateItem',
  'order:removeItem',
  'order:requestBill',
  'order:addPayment',
  'order:updateStatus',
  'order:applyDiscount',
  'order:deliver',
  // Printing on this main's printers (a phone has none)
  'order:printKitchen',
  'order:printReceipt',
  'order:printPreTicket'
]

export const HANDHELD_REMOTE_CHANNELS = new Set([
  ...HANDHELD_OPEN_CHANNELS,
  ...HANDHELD_STAFF_CHANNELS
])

export const isHandheldOpenChannel = (channel) => HANDHELD_OPEN_CHANNELS.includes(channel)

/**
 * Normalizes a handheld's arguments before the handler runs: who is acting
 * (`staff`, from the PIN session on this main) and where (`locationId`, this
 * main's location) are fixed here; free-form payloads keep only the fields a
 * POS sends. Returns the args to run.
 */
export function prepareHandheldArgs(channel, args = [], staff, { locationId = null } = {}) {
  const first = args[0]
  const rest = args.slice(1)
  const actor = { userId: staff.id, userRole: staff.role }
  const orderIdOf = (value) => (typeof value === 'string' ? value : value?.orderId)
  const here = (value) => locationId ?? value ?? null

  switch (channel) {
    case 'shift:open':
      return [
        { locationId: here(first?.locationId), openingCash: first?.openingCash, userId: staff.id },
        ...rest
      ]
    case 'order:create':
      return [
        { ...pick(first, ['shiftId', 'tableId']), locationId: here(first?.locationId), ...actor },
        ...rest
      ]
    case 'order:addItem':
      return [
        {
          ...pick(first, [
            'orderId',
            'itemId',
            'variationId',
            'unitPrice',
            'quantity',
            'modifiers',
            'notes'
          ]),
          ...actor
        },
        ...rest
      ]
    case 'order:updateItem':
      return [{ ...pick(first, ['id', 'orderId', 'quantity', 'unitPrice']), ...actor }, ...rest]
    case 'order:removeItem':
      return [{ id: typeof first === 'string' ? first : first?.id, ...actor }, ...rest]
    case 'order:requestBill':
      return [{ orderId: orderIdOf(first), ...actor }, ...rest]
    case 'order:addPayment':
      return [{ ...pick(first, ['orderId', 'method', 'amount']), ...actor }, ...rest]
    case 'order:deliver':
      return [pick(first, ['orderId', 'orderItemId'])]
    case 'order:applyDiscount':
      return [{ ...pick(first, ['orderId', 'discount']), ...actor }, ...rest]
    case 'order:updateStatus': {
      const next = { ...pick(first, ['orderId', 'status', 'cancelReason']), ...actor }
      // The canceller is whoever is unlocked, never a role the phone claims.
      if (first?.status === 'CANCELED') {
        next.canceledById = staff.id
        next.cancellerRole = staff.role
      }
      return [next, ...rest]
    }
    case 'inventory:getStockForItem':
      return [{ ...first, locationId: here(first?.locationId) }, ...rest]
    case 'inventory:quickSave':
      return prepareInventoryArgs(channel, args, staff, { locationId })
    case 'order:printReceipt':
    case 'order:printPreTicket':
      return [{ orderId: orderIdOf(first), operatorUserId: staff.id }, ...rest]
    default:
      return args
  }
}

/** The staff member a handheld session acts as: only what a POS needs to show, never credentials. */
export const handheldStaffView = (user) => ({
  ...pick(user, ['id', 'name', 'lastName', 'role', 'locationId', 'businessId']),
  permissions: permissionsFor(user.role)
})

/** There must be something this role may do on the phone's screens, or unlocking would lead nowhere. */
export const mayUnlockHandheld = (role) =>
  HANDHELD_STAFF_ROLES.includes(role) &&
  ['sell', 'receiveStock'].some((permission) => roleMay(role, permission))

// ── Quick inventory (a phone that adds stock and records counts) ─────────────
// The same staff PIN session as the handheld, for people who may change stock.

export const mayUnlockInventory = (role) =>
  ['receiveStock', 'adjustStock'].some((permission) => roleMay(role, permission))

export const INVENTORY_OPEN_CHANNELS = ['station:getContext', 'device:getSelf']

export const INVENTORY_STAFF_CHANNELS = [
  'item:searchMenu',
  'inventory:getStockForItem',
  'inventory:quickSave'
]

export const INVENTORY_REMOTE_CHANNELS = new Set([
  ...INVENTORY_OPEN_CHANNELS,
  ...INVENTORY_STAFF_CHANNELS
])

export const isInventoryOpenChannel = (channel) => INVENTORY_OPEN_CHANNELS.includes(channel)

/** Like prepareHandheldArgs: who and where are fixed here (a location the phone names is ignored). */
export function prepareInventoryArgs(channel, args = [], staff, { locationId = null } = {}) {
  const first = args[0]

  switch (channel) {
    case 'item:searchMenu':
      return [{ search: String(first?.search ?? ''), locationId, activeOnly: true, limit: 50 }]
    case 'inventory:getStockForItem':
      return [{ ...pick(first, ['itemId', 'variationId']), locationId }]
    case 'inventory:quickSave':
      return [
        {
          ...pick(first, ['itemId', 'variationId', 'mode', 'quantity', 'cost', 'reason']),
          locationId,
          userId: staff.id
        }
      ]
    default:
      return args
  }
}

/** Is `channel` callable over /rpc by a terminal paired with `role`? */
export function isRemoteChannelAllowed(role, channel) {
  if (role === ROLE_KITCHEN || role === ROLE_DISPLAY) return false
  if (role === ROLE_MANAGER) return MANAGER_REMOTE_CHANNELS.has(channel)
  if (role === ROLE_HANDHELD) return HANDHELD_REMOTE_CHANNELS.has(channel)
  if (role === ROLE_INVENTORY) return INVENTORY_REMOTE_CHANNELS.has(channel)
  return STATION_REMOTE_CHANNELS.has(channel)
}

const STATION_LOCAL_PREFIXES = [
  'localNet:',
  'printer:',
  'appUpdate:',
  'db:config:',
  'db:setup:',
  // The station's own second monitor (customer display)
  'customerDisplay:'
]

export function isStationRemoteChannel(channel) {
  return STATION_REMOTE_CHANNELS.has(channel)
}

/** 'remote' | 'local' | 'blocked' for a channel invoked on a cashier station. */
export function stationRouteFor(channel) {
  if (STATION_REMOTE_CHANNELS.has(channel)) return 'remote'
  if (STATION_LOCAL_PREFIXES.some((prefix) => channel.startsWith(prefix))) return 'local'
  return 'blocked'
}

const PRIVILEGED_ROLES = ['ADMIN', 'SUPER_ADMIN']

/** The user a team-management write is about (null for other channels). */
function targetUserId(channel, args) {
  const first = args[0]
  switch (channel) {
    case 'user:updateLocal':
      return (first?.input ?? first)?.id ?? null
    case 'user:softDelete':
      return first?.id ?? null
    case 'user:setPin':
      return first?.userId ?? null
    case 'user:clearPin':
      return typeof first === 'string' ? first : (first?.userId ?? null)
    default:
      return null
  }
}

/**
 * Last checks before a manager's team write runs, against the real rows:
 * a phone cannot edit the account signed in on this main, nor any admin account
 * (the only ones with login credentials): only PIN-only staff are managed from a phone. `getUser(id)` returns `{ id, role } | null`.
 */
export async function assertManagerMayEditUser(channel, args, actor, getUser) {
  const target = targetUserId(channel, args)
  if (!target) return
  if (actor?.id && target === actor.id) throw new Error('Edit your own account on the main device')
  const user = await getUser(target)
  if (!user) throw new Error('User not found')
  // Admins are the only accounts with credentials: they are managed on the main device or the web.
  if (PRIVILEGED_ROLES.includes(user.role))
    throw new Error('Admin accounts are managed on the main device')
}
