// COPY of mmPosApp/src/main/lib/stationAccess/manager.js (npm run engine). Do not edit here.
import { pick, omit } from './payload.js'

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
