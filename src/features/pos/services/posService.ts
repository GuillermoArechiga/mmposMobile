import { z } from 'zod'
import { AppError, toAppError } from '../../../shared/api/errors.ts'
import { list } from '../../../shared/api/schema.ts'
import { rpc } from '../../../shared/lan/rpc.ts'
import { useStaffSession } from '../../../shared/lan/staffSession.ts'
import {
  areaSchema,
  categorySchema,
  contextSchema,
  findByCodeSchema,
  menuItemSchema,
  orderSchema,
  paymentMethodSchema,
  personSchema,
  posStateSchema,
  priceCheckSchema,
  shiftSchema,
  stockLeftSchema,
  tableSchema,
  unlockSchema,
  type Order
} from '../schemas.ts'

const order = { schema: orderSchema }

/**
 * Everything the handheld POS does, as calls to the main device's /rpc (D19). Who is acting is never sent: the main
 * stamps the staff member unlocked with `unlock` on every write. Channel names and payloads are the desktop POS's
 * (mmPosApp renderer pos/restaurant/services/orderService.js).
 */
export const posService = {
  context: () => rpc.call('station:getContext', [], { schema: contextSchema }),

  /** Opens a staff session on the main with this person's PIN. */
  async unlock(pin: string) {
    try {
      const { session, user, idleMs } = await rpc.call('staff:unlock', [{ pin }], { schema: unlockSchema })
      useStaffSession.getState().start(session, { ...user, lastName: user.lastName ?? null })
      return { idleMs }
    } catch (err) {
      const e = toAppError(err)
      if (e.code === 'VALIDATION') {
        if (e.serverMessage === 'PIN_LOCKED') throw new AppError('STAFF_PIN_LOCKED')
        if (e.serverMessage === 'PIN_IS_DEFAULT') throw new AppError('STAFF_PIN_DEFAULT')
        if (e.serverMessage === 'ROLE_NOT_ALLOWED') throw new AppError('STAFF_ROLE')
        throw new AppError('STAFF_PIN_WRONG')
      }
      throw e
    }
  },

  /** Who still has the PIN every administrator starts with, of those who may unlock this device. */
  defaultPinPeople: () => rpc.call('staff:defaultPinPeople', [], { schema: list(personSchema) }),
  /** Gives that person their own PIN and unlocks with it. */
  async replaceDefaultPin(userId: string, pin: string) {
    const { session, user } = await rpc.call('staff:replaceDefaultPin', [{ userId, pin }], { schema: unlockSchema })
    useStaffSession.getState().start(session, { ...user, lastName: user.lastName ?? null })
  },

  /** Ends the session here right away; telling the main is best effort (it expires idle sessions anyway). */
  lock(by: 'idle' | 'user' = 'user') {
    const hadSession = Boolean(useStaffSession.getState().session)
    if (hadSession) void rpc.call('staff:lock').catch(() => {})
    useStaffSession.getState().end(by)
  },

  // ── catalog + floor ─────────────────────────────────────────────────────
  menu: () =>
    rpc.call('item:getAll', [{ activeOnly: true }], {
      schema: list(menuItemSchema)
    }),
  categories: () => rpc.call('category:getAll', [], { schema: list(categorySchema) }),
  areas: (locationId: string) =>
    rpc.call('area:getAll', [{ locationId, activeOnly: true }], {
      schema: list(areaSchema)
    }),
  tables: (locationId: string) =>
    rpc.call('table:getAll', [{ locationId, activeOnly: true }], {
      schema: list(tableSchema)
    }),
  paymentMethods: () => rpc.call('paymentMethod:getAll', [], { schema: list(paymentMethodSchema) }),
  findByCode: (code: string, locationId: string | null) =>
    rpc.call('item:findByCode', [{ code, locationId, activeOnly: true }], {
      schema: findByCodeSchema
    }),
  /** Prices for a scanned code or typed text. Only reads: no order is opened. */
  checkPrice: (query: string, locationId: string | null) => rpc.call('item:checkPrice', [{ query, locationId }], { schema: priceCheckSchema }),

  stockLeft: (itemId: string, variationId: string | null, locationId: string) =>
    rpc.call('inventory:getStockForItem', [{ itemId, variationId, locationId }], { schema: stockLeftSchema }),

  // ── shift + live state ──────────────────────────────────────────────────
  activeShift: (locationId: string) =>
    rpc.call('shift:getActive', [{ locationId }], {
      schema: shiftSchema.nullish()
    }),
  openShift: (locationId: string, openingCash: number) =>
    rpc.call('shift:open', [{ locationId, openingCash }], {
      schema: shiftSchema
    }),
  /** The location's active orders (light) and open shift, for tables and held sales. */
  state: () => rpc.get('/display/pos-state', { schema: posStateSchema }),

  // ── orders (every write answers the full order) ─────────────────────────
  getOrder: (orderId: string) => rpc.call('order:getById', [orderId], { schema: orderSchema.nullish() }),
  createOrder: (input: { locationId: string; shiftId: string; tableId: string | null }) => rpc.call('order:create', [input], order),
  addItem: (input: { orderId: string; itemId: string; variationId: string | null; unitPrice: number; quantity: number; modifiers: { modifierId: string; action: 'NORMAL'; price: number }[] }) =>
    rpc.call('order:addItem', [input], order),
  setQuantity: (orderId: string, lineId: string, quantity: number) => rpc.call('order:updateItem', [{ id: lineId, orderId, quantity }], order),
  removeLine: (lineId: string) => rpc.call('order:removeItem', [{ id: lineId }], order),
  /** Hold (SERVED), back to the kitchen flow (IN_PROGRESS) or cancel with a reason. */
  setStatus: (orderId: string, status: 'SERVED' | 'IN_PROGRESS' | 'CANCELED', cancelReason?: string) =>
    rpc.call('order:updateStatus', [{ orderId, status, ...(cancelReason ? { cancelReason } : {}) }], order),
  requestBill: (orderId: string) => rpc.call('order:requestBill', [{ orderId }], order),
  applyDiscount: (orderId: string, discount: number) => rpc.call('order:applyDiscount', [{ orderId, discount }], order),
  addPayment: (orderId: string, method: string, amount: number) => rpc.call('order:addPayment', [{ orderId, method, amount }], order),

  /** What is ready went to the table: one line, or (null) all that is ready. */
  deliver: (orderId: string, orderItemId: string | null) => rpc.call('order:deliver', [{ orderId, orderItemId }], order),

  // ── printing on the main's printers ─────────────────────────────────────
  /** `failed`: the printers that did not print it. A main from before does not say. */
  printKitchen: (orderId: string) => rpc.call('order:printKitchen', [orderId], { schema: z.object({ failed: z.array(z.string()).default([]) }) }),
  printReceipt: (orderId: string) => rpc.call('order:printReceipt', [{ orderId }], { schema: z.unknown() }),
  printPreTicket: (orderId: string) => rpc.call('order:printPreTicket', [{ orderId }], { schema: z.unknown() })
}

export type { Order }
