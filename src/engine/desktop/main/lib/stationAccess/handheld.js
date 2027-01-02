// COPY of mmPosApp/src/main/lib/stationAccess/handheld.js (npm run engine). Do not edit here.
import { permissionsFor, roleMay } from '../../db/services/permission.service.js'
import { pick } from './payload.js'
import { prepareInventoryArgs } from './inventory.js'

// ── Handheld (mobile POS: waiter / second till on a phone) ───────────────────
// A handheld is a paired phone that sells: the restaurant or retail POS of this
// main, run by whichever staff member unlocked it with their PIN. Unlike a
// desktop cashier station it never says who is acting: the PIN opens a staff
// session HERE (localNetworkServer staff:unlock) and every write is stamped
// with that staff member, whatever the phone sends. Answers never carry
// credentials (stripSecrets).

/** Who may unlock a handheld, if the business lets their role do anything there (ACCOUNTER cannot). */
export const HANDHELD_STAFF_ROLES = ['ADMIN', 'SUPER_ADMIN', 'MANAGER', 'CASHIER', 'WAITER']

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
