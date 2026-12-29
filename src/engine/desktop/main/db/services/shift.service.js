// COPY of mmPosApp/src/main/db/services/shift.service.js (npm run engine). Do not edit here.
import { db } from '../../../../platform/database.js'
import { now, nextVersion, addToOutbox, newId } from './serviceUtils.js'
import { getOrderAuditLogsByOrderId } from './orderAuditLogQuery.js'
import { notifyDisplayChange } from '../../lib/displayChangeEmitter.js'
import { ShiftExpenseService } from './shiftExpense.service.js'
import { OrderService } from './order.service.js'

const shiftExpenses = new ShiftExpenseService()
const orderService = new OrderService()

const OPEN_STATUSES = `('PENDING', 'IN_PROGRESS', 'SERVED', 'BILLING')`
// An order that has something on it: a product, or money already received.
const HAS_CONTENT = `(
  EXISTS (SELECT 1 FROM order_item oi WHERE oi.orderId = "order".id AND oi.isActive = 1 AND oi.deletedAt IS NULL)
  OR EXISTS (SELECT 1 FROM order_payment op WHERE op.orderId = "order".id AND op.deletedAt IS NULL)
)`

export class ShiftService {
  // Orders left empty (every product was removed) do not count: closing the shift cancels them.
  async getPendingOrderCount(shiftId) {
    if (!shiftId) return 0

    const row = await db.get(
      `
      SELECT COUNT(*) AS count
      FROM "order"
      WHERE shiftId = ?
        AND deletedAt IS NULL
        AND status IN ${OPEN_STATUSES}
        AND ${HAS_CONTENT}
      `,
      [shiftId]
    )

    return Number(row?.count ?? 0)
  }

  async cancelEmptyOrders(shiftId) {
    const empty = db.all(
      `SELECT id FROM "order"
       WHERE shiftId = ? AND deletedAt IS NULL AND status IN ${OPEN_STATUSES} AND NOT ${HAS_CONTENT}`,
      [shiftId]
    )
    for (const { id } of empty) await orderService.cancelIfEmpty(id)
  }

  async assertCanCloseShift(shiftId) {
    const pendingCount = await this.getPendingOrderCount(shiftId)

    if (pendingCount > 0) {
      throw new Error(
        `Cannot close shift with ${pendingCount} pending order${pendingCount === 1 ? '' : 's'}. Finish or cancel all orders before closing the shift.`
      )
    }
  }

  async getPaymentTotals(shiftId) {
    if (!shiftId) {
      return {
        cash: 0,
        card: 0,
        wallet: 0,
        other: 0,
        total: 0,
        byMethod: {},
        orderCount: 0,
        paidOrderCount: 0
      }
    }

    const payments = await db.all(
      `
      SELECT op.method, COALESCE(SUM(op.amount), 0) AS total
      FROM order_payment op
      INNER JOIN "order" o ON o.id = op.orderId
      WHERE o.shiftId = ?
        AND o.status != 'CANCELED'
        AND o.deletedAt IS NULL
        AND op.deletedAt IS NULL
      GROUP BY op.method
      `,
      [shiftId]
    )

    const orderStats = await db.get(
      `
      SELECT
        COUNT(*) AS orderCount,
        SUM(CASE WHEN status = 'PAID' THEN 1 ELSE 0 END) AS paidOrderCount
      FROM "order"
      WHERE shiftId = ?
        AND status != 'CANCELED'
        AND deletedAt IS NULL
      `,
      [shiftId]
    )

    const totals = {
      cash: 0,
      card: 0,
      wallet: 0,
      other: 0,
      total: 0,
      // Amount per payment method code (CASH, CARD, WALLET, ONLINE, OTHER...),
      // so the UI can show one card per configured method.
      byMethod: {},
      orderCount: Number(orderStats?.orderCount ?? 0),
      paidOrderCount: Number(orderStats?.paidOrderCount ?? 0)
    }

    for (const payment of payments) {
      const amount = Number(payment.total ?? 0)
      totals.total += amount
      totals.byMethod[payment.method] = (totals.byMethod[payment.method] ?? 0) + amount

      if (payment.method === 'CASH') totals.cash += amount
      else if (payment.method === 'CARD') totals.card += amount
      else if (payment.method === 'WALLET' || payment.method === 'ONLINE') totals.wallet += amount
      else totals.other += amount
    }

    return totals
  }

  async getRegisteredStaff({ locationId } = {}) {
    return db.all(
      `
      SELECT u.id, u.name, u.lastName, u.role, u.locationId
      FROM "user" u
      WHERE u.deletedAt IS NULL
        AND u.isActive = 1
        ${locationId ? 'AND (u.locationId IS NULL OR u.locationId = ?)' : ''}
      ORDER BY
        CASE u.role
          WHEN 'SUPER_ADMIN' THEN 1
          WHEN 'ADMIN' THEN 2
          WHEN 'MANAGER' THEN 3
          WHEN 'CASHIER' THEN 4
          WHEN 'WAITER' THEN 5
          WHEN 'CHEF' THEN 6
          WHEN 'KITCHEN_HELPER' THEN 7
          ELSE 8
        END,
        u.name ASC,
        u.lastName ASC
      `,
      locationId ? [locationId] : []
    )
  }

  async getOrdersForShift(shiftId) {
    if (!shiftId) return []

    const orders = await db.all(
      `
      SELECT
        o.id,
        o.status,
        o.subtotal,
        o.tax,
        o.discount,
        o.total,
        o.createdAt,
        o.updatedAt,
        o.paidAt,
        o.completedAt,
        o.canceledAt,
        o.cancelReason,
        o.canceledById,
        t.name AS tableName,
        u.name AS userName,
        u.lastName AS userLastName,
        COALESCE(SUM(op.amount), 0) AS paidAmount,
        GROUP_CONCAT(DISTINCT op.method) AS paymentMethods
      FROM "order" o
      LEFT JOIN restaurant_table t ON t.id = o.tableId
      LEFT JOIN "user" u ON u.id = o.userId
      LEFT JOIN order_payment op ON op.orderId = o.id AND op.deletedAt IS NULL
      WHERE o.shiftId = ?
        AND o.deletedAt IS NULL
      GROUP BY o.id
      ORDER BY COALESCE(o.paidAt, o.completedAt, o.updatedAt, o.createdAt) DESC
      `,
      [shiftId]
    )

    const orderIds = orders.map((order) => order.id)
    const [itemsByOrderId, auditByOrderId] = await Promise.all([
      this.getOrderItemsForOrders(orderIds),
      getOrderAuditLogsByOrderId(orderIds)
    ])

    return orders.map((order, index) => ({
      ...order,
      displayNumber: orders.length - index,
      total: Number(order.total ?? 0),
      paidAmount: Number(order.paidAmount ?? 0),
      paymentMethods: order.paymentMethods ? order.paymentMethods.split(',') : [],
      items: itemsByOrderId.get(order.id) ?? [],
      auditLogs: auditByOrderId.get(order.id) ?? []
    }))
  }

  async getOrderItemsForOrders(orderIds = []) {
    if (!orderIds.length) return new Map()

    const placeholders = orderIds.map(() => '?').join(',')
    const rows = await db.all(
      `
      SELECT
        oi.id,
        oi.orderId,
        oi.quantity,
        oi.unitPrice,
        oi.subtotal,
        oi.total,
        i.name AS itemName,
        iv.name AS variationName,
        GROUP_CONCAT(
          CASE
            WHEN m.name IS NULL THEN NULL
            WHEN oim.action = 'NORMAL' THEN m.name
            ELSE oim.action || ' ' || m.name
          END,
          ', '
        ) AS modifiers
      FROM order_item oi
      LEFT JOIN item i ON i.id = oi.itemId
      LEFT JOIN item_variation iv ON iv.id = oi.variationId
      LEFT JOIN order_item_modifier oim ON oim.orderItemId = oi.id AND oim.deletedAt IS NULL
      LEFT JOIN modifier m ON m.id = oim.modifierId
      WHERE oi.orderId IN (${placeholders})
        AND oi.deletedAt IS NULL
        AND oi.isActive = 1
      GROUP BY oi.id
      ORDER BY oi.createdAt ASC
      `,
      orderIds
    )

    return rows.reduce((map, row) => {
      const list = map.get(row.orderId) ?? []
      list.push({
        ...row,
        quantity: Number(row.quantity ?? 0),
        unitPrice: Number(row.unitPrice ?? 0),
        subtotal: Number(row.subtotal ?? 0),
        total: Number(row.total ?? 0),
        modifiers: row.modifiers || null
      })
      map.set(row.orderId, list)
      return map
    }, new Map())
  }

  async getSummary({ locationId }) {
    const location = locationId
      ? await db.get(`SELECT * FROM location WHERE id = ? AND deletedAt IS NULL LIMIT 1`, [
          locationId
        ])
      : null

    const activeShift = locationId ? await this.getActive({ locationId }) : null
    const openedBy = activeShift?.userId
      ? await db.get(
          `SELECT id, name, lastName, role FROM "user" WHERE id = ? AND deletedAt IS NULL LIMIT 1`,
          [activeShift.userId]
        )
      : null

    const totals = await this.getPaymentTotals(activeShift?.id)
    const staff = await this.getRegisteredStaff({ locationId })
    const orders = await this.getOrdersForShift(activeShift?.id)
    const expenses = this.getExpenses(activeShift?.id)

    return {
      location,
      activeShift,
      openedBy,
      totals,
      expenses,
      staff,
      orders
    }
  }

  // Cash taken from the drawer during a shift: { total, items }.
  getExpenses(shiftId) {
    return { total: shiftExpenses.total(shiftId), items: shiftExpenses.list(shiftId) }
  }

  async getById(id) {
    const shift = await db.get(`SELECT * FROM shift WHERE id = ? LIMIT 1`, [id])
    if (!shift) return null
    const cashSession = await db.get(`SELECT * FROM shift_cash_session WHERE shiftId = ?`, [id])
    return { ...shift, cashSession }
  }

  async getActive({ locationId }) {
    const shift = await db.get(
      `SELECT * FROM shift WHERE locationId = ? AND status = 'OPEN' AND deletedAt IS NULL LIMIT 1`,
      [locationId]
    )
    if (!shift) return null
    return this.getById(shift.id)
  }

  async getAll() {
    const shifts = await db.all(
      `SELECT * FROM shift WHERE deletedAt IS NULL ORDER BY openedAt DESC`
    )
    const result = []
    for (const s of shifts) {
      result.push(await this.getById(s.id))
    }
    return result
  }

  // `from`/`to` (ISO instants, the start and end of a local day computed by the
  // renderer) keep shifts that were open at any moment of that range — so a
  // night shift that crosses midnight shows on both days.
  async getHistory(locationId, page = 1, pageSize = 10, { from = null, to = null } = {}) {
    const clauses = ['deletedAt IS NULL']
    const baseArgs = []
    if (locationId) {
      clauses.push('locationId = ?')
      baseArgs.push(locationId)
    }
    if (from && to) {
      clauses.push('datetime(openedAt) < datetime(?)')
      clauses.push('(closedAt IS NULL OR datetime(closedAt) >= datetime(?))')
      baseArgs.push(to, from)
    }
    const where = clauses.join(' AND ')

    const countRow = await db.get(`SELECT COUNT(*) AS total FROM shift WHERE ${where}`, baseArgs)
    const total = Number(countRow?.total ?? 0)
    const totalPages = Math.max(1, Math.ceil(total / pageSize))
    const safePage = Math.min(Math.max(1, page), totalPages)
    const offset = (safePage - 1) * pageSize

    const rows = await db.all(
      `SELECT * FROM shift WHERE ${where} ORDER BY openedAt DESC LIMIT ? OFFSET ?`,
      [...baseArgs, pageSize, offset]
    )

    const items = []
    for (const s of rows) {
      const shift = await this.getById(s.id)
      const totals = await this.getPaymentTotals(s.id)
      const openedBy = s.userId
        ? await db.get(
            `SELECT id, name, lastName, role FROM "user" WHERE id = ? AND deletedAt IS NULL LIMIT 1`,
            [s.userId]
          )
        : null
      const orders = await this.getOrdersForShift(s.id)
      const expenses = this.getExpenses(s.id)
      items.push({ ...shift, totals, openedBy, orders, expenses })
    }

    return { items, total, page: safePage, pageSize, totalPages }
  }

  async upsertShift(shift) {
    await db.run(
      `
      INSERT INTO shift (id, locationId, userId, status, openedAt, closedAt,
        version, deviceId, deletedAt, createdAt, updatedAt)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        locationId = excluded.locationId,
        userId = excluded.userId,
        status = excluded.status,
        openedAt = excluded.openedAt,
        closedAt = excluded.closedAt,
        version = excluded.version,
        deviceId = excluded.deviceId,
        deletedAt = excluded.deletedAt,
        updatedAt = excluded.updatedAt
    `,
      [
        shift.id,
        shift.locationId,
        shift.userId,
        shift.status,
        shift.openedAt,
        shift.closedAt ?? null,
        shift.version ?? 1,
        shift.deviceId ?? null,
        shift.deletedAt ?? null,
        shift.createdAt,
        shift.updatedAt
      ]
    )
  }

  async upsertCashSession(session) {
    if (!session?.shiftId) return

    await db.run(
      `
      INSERT INTO shift_cash_session (
        id, shiftId,
        openingCash, closingCash, expectedCash, difference,
        cashSales, cardSales, walletSales, otherSales,
        withdrawals, deposits,
        openedAt, closedAt, notes,
        version, deviceId, deletedAt, createdAt, updatedAt
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        shiftId = excluded.shiftId,
        openingCash = excluded.openingCash,
        closingCash = excluded.closingCash,
        expectedCash = excluded.expectedCash,
        difference = excluded.difference,
        cashSales = excluded.cashSales,
        cardSales = excluded.cardSales,
        walletSales = excluded.walletSales,
        otherSales = excluded.otherSales,
        withdrawals = excluded.withdrawals,
        deposits = excluded.deposits,
        openedAt = excluded.openedAt,
        closedAt = excluded.closedAt,
        notes = excluded.notes,
        version = excluded.version,
        deviceId = excluded.deviceId,
        deletedAt = excluded.deletedAt,
        updatedAt = excluded.updatedAt
    `,
      [
        session.id ?? newId(),
        session.shiftId,
        session.openingCash ?? null,
        session.closingCash ?? null,
        session.expectedCash ?? null,
        session.difference ?? null,
        session.cashSales ?? null,
        session.cardSales ?? null,
        session.walletSales ?? null,
        session.otherSales ?? null,
        session.withdrawals ?? null,
        session.deposits ?? null,
        session.openedAt,
        session.closedAt ?? null,
        session.notes ?? null,
        session.version ?? 1,
        session.deviceId ?? null,
        session.deletedAt ?? null,
        session.createdAt,
        session.updatedAt
      ]
    )
  }

  async upsertFull(payload) {
    await this.upsertShift(payload)
    if (payload.cashSession) {
      await this.upsertCashSession(payload.cashSession)
    }
    return this.getById(payload.id)
  }

  async openShift({ locationId, userId, openingCash = 0 }) {
    const active = await this.getActive({ locationId })
    if (active) return active

    const id = newId()
    const cashSessionId = newId()
    const ts = now()

    const createShift = db.transaction(() => {
      db.run(
        `
        INSERT INTO shift (id, locationId, userId, status, openedAt, closedAt,
          version, deviceId, deletedAt, createdAt, updatedAt)
        VALUES (?, ?, ?, 'OPEN', ?, NULL, 1, NULL, NULL, ?, ?)
        `,
        [id, locationId, userId, ts, ts, ts]
      )

      db.run(
        `
        INSERT INTO shift_cash_session (
          id, shiftId, openingCash, closingCash, expectedCash, difference,
          cashSales, cardSales, walletSales, otherSales, withdrawals, deposits,
          openedAt, closedAt, notes, version, deviceId, deletedAt, createdAt, updatedAt
        )
        VALUES (?, ?, ?, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL,
          ?, NULL, NULL, 1, NULL, NULL, ?, ?)
        `,
        [cashSessionId, id, openingCash ?? 0, ts, ts, ts]
      )
    })

    createShift()

    const shift = await this.getById(id)
    addToOutbox('shift', 'OPEN', shift)
    notifyDisplayChange({ kind: 'pos' })
    return shift
  }

  async closeShift({ shiftId, closingCash = 0 }) {
    const ts = now()
    const shift = await this.getById(shiftId)
    if (!shift) throw new Error('Shift not found')
    if (shift.status !== 'OPEN') throw new Error('Shift is already closed')

    await this.assertCanCloseShift(shiftId)
    await this.cancelEmptyOrders(shiftId)
    // Another till may have added a product to one of them in the meantime.
    await this.assertCanCloseShift(shiftId)

    const totals = await this.getPaymentTotals(shiftId)
    const openingCash = Number(shift.cashSession?.openingCash ?? 0)
    const closing = Number(closingCash ?? 0)
    // Cash the cashier took out of the drawer during the shift (supplier,
    // ice...) is not in the drawer at closing, so it can't count as missing.
    const cashExpenses = shiftExpenses.total(shiftId)
    const expectedCash = openingCash + totals.cash - cashExpenses
    const difference = closing - expectedCash

    await db.run(
      `UPDATE shift SET status = 'CLOSED', closedAt = ?, updatedAt = ?, version = ? WHERE id = ?`,
      [ts, ts, nextVersion(shift.version), shiftId]
    )

    await db.run(
      `
      UPDATE shift_cash_session
      SET
        closingCash = ?,
        expectedCash = ?,
        difference = ?,
        cashSales = ?,
        cardSales = ?,
        walletSales = ?,
        otherSales = ?,
        withdrawals = ?,
        closedAt = ?,
        updatedAt = ?,
        version = ?
      WHERE shiftId = ?
      `,
      [
        closing,
        expectedCash,
        difference,
        totals.cash,
        totals.card,
        totals.wallet,
        totals.other,
        cashExpenses,
        ts,
        ts,
        nextVersion(shift.cashSession?.version),
        shiftId
      ]
    )

    const closed = await this.getById(shiftId)
    addToOutbox('shift', 'CLOSE', closed)
    notifyDisplayChange({ kind: 'pos' })
    return closed
  }

  async getUpdatedSince(since) {
    const shifts = await db.all(`SELECT * FROM shift WHERE updatedAt > ? ORDER BY updatedAt ASC`, [
      since
    ])
    const result = []
    for (const s of shifts) {
      result.push(await this.getById(s.id))
    }
    return result
  }
}
