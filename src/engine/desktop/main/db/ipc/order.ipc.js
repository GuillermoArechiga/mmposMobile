// COPY of mmPosApp/src/main/db/ipc/order.ipc.js (npm run engine). Do not edit here.
import { ipcMain } from '../../../../platform/electron.js'
import { assertMay } from '../services/permission.service.js'
import { OrderService } from '../services/order.service.js'
import { PrintService } from '../../../../platform/print.js'
import { kitchenStateOf, moveOrder } from '../services/kitchen.service.js'
import { notifyDisplayChange } from '../../lib/displayChangeEmitter.js'

const service = new OrderService()
const printService = new PrintService()

function resolveOrderReferences(payload = {}) {
  const { userId, shiftId, tableId } = payload

  if (!userId) throw new Error('userId is required')
  if (!shiftId) throw new Error('shiftId is required')

  const user = service.getExistingUser(userId)
  if (!user) throw new Error('User not found in local database. Please sync users first.')

  const shift = service.getExistingShift(shiftId)
  if (!shift)
    throw new Error('Shift not found in local database. Please open or sync the shift first.')

  const locationId = payload.locationId ?? shift.locationId
  if (!locationId) throw new Error('locationId is required')

  const location = service.getExistingLocation(locationId)
  if (!location)
    throw new Error('Location not found in local database. Please sync locations first.')

  if (locationId !== shift.locationId) {
    throw new Error('Order location must match the active shift location.')
  }

  if (tableId) {
    const table = service.getExistingTable(tableId)
    if (!table) throw new Error('Table not found in local database. Please sync tables first.')
    if (table.locationId !== locationId) {
      throw new Error('Order table must belong to the same location as the active shift.')
    }
  }

  return { ...payload, locationId, userId, shiftId, tableId: tableId ?? null }
}

// How far the kitchen is with it. Added here and not in the service, whose orders are also what is synced.
const withKitchen = (order) =>
  order?.items ? { ...order, kitchen: kitchenStateOf(order.id) } : order

export function registerOrderIPC() {
  ipcMain.handle('order:create', async (_, payload) => {
    try {
      assertMay(payload, 'sell')
      return await service.createOrder(resolveOrderReferences(payload))
    } catch (err) {
      console.error('order:create error', err)
      throw new Error(err.message)
    }
  })

  ipcMain.handle('order:getById', async (_, id) => {
    try {
      if (!id) throw new Error('Order ID required')
      return withKitchen(await service.getById(id))
    } catch (err) {
      console.error('order:getById error', err)
      throw new Error(err.message)
    }
  })

  ipcMain.handle('order:addItem', async (_, payload) => {
    try {
      if (!payload?.orderId) throw new Error('orderId required')
      assertMay(payload, 'sell')
      const result = withKitchen(await service.addItem(payload))

      // Fire-and-forget: print the new item to its configured printer
      if (payload.itemId) {
        const [line] = await service.findMatchingOrderItems(payload).catch(() => [])
        printService
          .printOrderItem({
            orderId: payload.orderId,
            itemId: payload.itemId,
            orderItemId: line?.id,
            quantity: payload.quantity ?? 1,
            notes: payload.notes ?? null
          })
          .catch((err) => console.error('[Print] addItem trigger failed:', err.message))
      }

      return result
    } catch (err) {
      console.error('order:addItem error', err)
      throw new Error(err.message)
    }
  })

  ipcMain.handle('order:updateItem', async (_, payload) => {
    try {
      if (!payload?.id) throw new Error('Item ID required')
      return withKitchen(await service.updateItem(payload))
    } catch (err) {
      console.error('order:updateItem error', err)
      throw new Error(err.message)
    }
  })

  ipcMain.handle('order:removeItem', async (_, payload) => {
    try {
      const id = typeof payload === 'string' ? payload : payload?.id
      if (!id) throw new Error('Item ID required')
      return withKitchen(
        await service.removeItem(id, { userId: payload?.userId, userRole: payload?.userRole })
      )
    } catch (err) {
      console.error('order:removeItem error', err)
      throw new Error(err.message)
    }
  })

  ipcMain.handle('order:requestBill', async (event, payload) => {
    try {
      if (!payload?.orderId) throw new Error('orderId required')
      const order = withKitchen(await service.requestBill(payload))
      // Fire-and-forget pre-ticket print. A cashier station prints its own
      // pre-ticket on its printer (stationOverrides.js), so skip it here; a
      // handheld (phone) has no printer, so its pre-ticket prints on this main.
      if (!event?.stationRequest || event.role === 'handheld') {
        printService
          .printPreTicket(payload.orderId, { operatorUserId: payload.userId ?? null })
          .catch((err) => console.error('[Print] pre-ticket trigger failed:', err.message))
      }
      return order
    } catch (err) {
      console.error('order:requestBill error', err)
      throw new Error(err.message)
    }
  })

  ipcMain.handle('order:printPreTicket', async (_, payload) => {
    const orderId = typeof payload === 'string' ? payload : payload?.orderId
    if (!orderId) return { ok: false }
    try {
      await printService.printPreTicket(orderId, {
        operatorUserId: payload?.operatorUserId ?? null
      })
    } catch (err) {
      console.error('[Print] order:printPreTicket suppressed:', err.message)
    }
    return { ok: true }
  })

  ipcMain.handle('order:getAdjustments', async (_, orderId) => {
    try {
      if (!orderId) throw new Error('orderId required')
      return service.getAdjustments(orderId)
    } catch (err) {
      console.error('order:getAdjustments error', err)
      throw new Error(err.message)
    }
  })

  ipcMain.handle('order:getAuditLogs', async (_, filters = {}) => {
    try {
      return service.getAuditLogs(filters)
    } catch (err) {
      console.error('order:getAuditLogs error', err)
      throw new Error(err.message)
    }
  })

  ipcMain.handle('order:addPayment', async (_, payload) => {
    try {
      assertMay(payload, 'charge')
      if (!payload?.orderId) throw new Error('orderId required')
      return withKitchen(await service.addPayment(payload))
    } catch (err) {
      console.error('order:addPayment error', err)
      throw new Error(err.message)
    }
  })

  ipcMain.handle('order:updateStatus', async (_, payload) => {
    try {
      if (!payload?.orderId || !payload?.status) {
        throw new Error('Invalid payload')
      }

      return withKitchen(
        await service.updateStatus({
          orderId: payload.orderId,
          status: payload.status,
          cancelReason: payload.cancelReason ?? null,
          canceledById: payload.canceledById ?? null,
          cancellerRole: payload.cancellerRole ?? null,
          userId: payload.userId ?? null,
          userRole: payload.userRole ?? null
        })
      )
    } catch (err) {
      console.error('order:updateStatus error', err)
      throw new Error(err.message)
    }
  })

  ipcMain.handle('order:applyDiscount', async (_, payload) => {
    try {
      if (!payload?.orderId) throw new Error('orderId required')
      return withKitchen(await service.applyDiscount(payload))
    } catch (err) {
      console.error('order:applyDiscount error', err)
      throw new Error(err.message)
    }
  })

  ipcMain.handle('order:recalculate', async (_, orderId) => {
    try {
      if (!orderId) throw new Error('orderId required')
      await service.recalculate(orderId)
      // recalculate() alone doesn't go through logOrderAudit(), so it needs
      // its own display-refresh hook.
      notifyDisplayChange({ kind: 'both' })
      return withKitchen(await service.getById(orderId))
    } catch (err) {
      console.error('order:recalculate error', err)
      throw new Error(err.message)
    }
  })

  ipcMain.handle('order:calculateEvenSplit', (_, payload) => {
    try {
      return service.calculateEvenSplit(payload?.orderId, payload?.numWays)
    } catch (err) {
      throw new Error(err.message)
    }
  })

  ipcMain.handle('order:calculateItemSplit', async (_, payload) => {
    try {
      return await service.calculateItemSplit(payload?.orderId, payload?.groups ?? [])
    } catch (err) {
      throw new Error(err.message)
    }
  })

  ipcMain.handle('order:printKitchen', async (_, orderId) => {
    if (!orderId) return { ok: false }
    try {
      // The till says which printers did not answer: nobody else would tell the kitchen.
      const { failed = [] } = (await printService.printKitchenOrder(orderId)) ?? {}
      return { ok: true, failed }
    } catch (err) {
      console.error('[Print] order:printKitchen suppressed:', err.message)
      return { ok: true, failed: [] }
    }
  })

  // What is ready was taken to the table: one line of the order, or (without one) everything that is ready.
  ipcMain.handle('order:deliver', async (_, { orderId, orderItemId } = {}) => {
    if (!orderId) throw new Error('orderId required')
    const moved = moveOrder({ orderId, itemId: orderItemId ?? null, step: 'deliver' })
    if (!moved.ok) throw new Error(moved.error)
    return withKitchen(await service.getById(orderId))
  })

  ipcMain.handle('order:printReceipt', async (_, payload) => {
    const orderId = typeof payload === 'string' ? payload : payload?.orderId
    if (!orderId) return { ok: false }
    try {
      await printService.printReceipt(orderId, {
        operatorUserId: payload?.operatorUserId ?? null
      })
    } catch (err) {
      console.error('[Print] order:printReceipt suppressed:', err.message)
    }
    return { ok: true }
  })

  ipcMain.handle('order:getUpdatedSince', async (_, since) => {
    try {
      return service.getUpdatedSince(since || '1970-01-01')
    } catch (err) {
      console.error('order:getUpdatedSince error', err)
      throw new Error(err.message)
    }
  })

  ipcMain.handle('order:getActive', async (_, locationId) => {
    try {
      return (await service.getActive(locationId)).map(withKitchen)
    } catch (err) {
      console.error('order:getActive error', err)
      throw new Error(err.message)
    }
  })

  ipcMain.handle('order:getActiveDeliveryOrders', async (_, locationId) => {
    try {
      return service.getActiveDeliveryOrders(locationId)
    } catch (err) {
      console.error('order:getActiveDeliveryOrders error', err)
      throw new Error(err.message)
    }
  })
}
