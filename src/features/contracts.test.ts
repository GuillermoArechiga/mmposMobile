/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { loginSchema, meSchema } from './auth/schemas.ts'
import { locationsResponseSchema } from './location/schemas.ts'
import { dayPaceSchema, productsResponseSchema, recentOrdersResponseSchema, reportResponseSchema, todayOrdersSchema } from './report/schemas.ts'
import { breakEvenResponseSchema, expenseHistorySchema, expensesResponseSchema } from './expense/schemas.ts'
import { ordersResponseSchema, shiftSummarySchema } from './order/schemas.ts'
import { mainStockSchema, movementsResponseSchema, quickSaveSchema, stockResponseSchema } from './inventory/schemas.ts'
import { usersResponseSchema } from './user/schemas.ts'
import { businessResponseSchema } from './business/schemas.ts'
import { itemsResponseSchema } from './item/schemas.ts'
import { menuItemSchema } from './pos/schemas.ts'
import { facturamaAccountResponseSchema, facturamaConnectionsResponseSchema, integrationCountriesSchema } from './integration/schemas.ts'
import { widgetTokenSchema } from './widget/schemas.ts'
import { accountDeletionSchema } from './settings/schemas.ts'

// What the cloud API answers for the queries the app sends (shapes from mmPosWeb/src/api/*.gql.js). The
// backend leaves fields null/absent often, so every case also checks the "sparse" answer still parses.

const user = {
  id: 'u1', name: 'Ana', lastName: null, email: 'a@x.mx', phone: '+5255', phonePrefix: '+52', role: 'ADMIN',
  businessId: 'b1', locationId: null, isActive: true, validated: true, createdAt: '1731772800000', updatedAt: 'x',
  business: { id: 'b1', name: 'El Fenix', address: null, language: 'es', currency: 'MXN', isActive: true }
}

test('login answer: tokens and the user with their business', () => {
  const { login } = loginSchema.parse({ login: { success: true, message: null, data: { accessToken: 'a', refreshToken: 'r', user } } })
  assert.equal(login.data?.user?.business?.currency, 'MXN')
  assert.equal(login.data?.user?.lastName, '')
})

test('login failure keeps the server code in message (INVALID_CREDENTIALS...)', () => {
  const { login } = loginSchema.parse({ login: { success: false, message: 'INVALID_CREDENTIALS', data: null } })
  assert.equal(login.success, false)
  assert.equal(login.message, 'INVALID_CREDENTIALS')
})

test('me answer', () => {
  assert.equal(meSchema.parse({ me: { success: true, message: null, data: user } }).me.data?.role, 'ADMIN')
})

test('locations', () => {
  const { locations } = locationsResponseSchema.parse({
    locations: [{ id: 'l1', businessId: 'b1', name: 'Centro', code: null, isActive: true, address: null, city: 'Monterrey', state: null, phone: null, createdAt: '1731772800000', updatedAt: '1731772800000' }]
  })
  assert.equal(locations[0].city, 'Monterrey')
  assert.deepEqual(locationsResponseSchema.parse({ locations: null }).locations, [])
})

const report = {
  range: { preset: 'today', groupBy: 'hour', startDate: '2026-11-16T06:00:00.000Z', endDate: '2026-11-17T06:00:00.000Z' },
  totals: { totalOrders: 5, paidOrders: 4, pendingOrders: 1, canceledOrders: 0, grossSales: 500, discounts: 20, tax: 0, netSales: 480, averageTicket: 120, largestTicket: 200 },
  profit: { itemRevenue: 480, totalCost: 200, grossProfit: 280, marginPct: 58.3, hasCost: true, unitsWithoutCost: 2, costedSalesPct: 92.5, drawerExpenses: 30, drawerExpenseCount: 1, netProfit: 250 },
  comparison: { netSalesChange: 10, orderCountChange: 0, averageTicketChange: 5, grossProfitChange: 1, netProfitChange: 2 },
  drawerExpenses: { total: 30, count: 1, items: [{ id: 'e', amount: 30, note: 'hielo', createdAt: '1731772800000', shiftId: 's', userName: 'Ana', locationName: 'Centro' }] },
  paymentMethods: [{ method: 'CASH', orderCount: 3, total: 300 }],
  salesTrend: [{ bucket: '09', orderCount: 1, netSales: 100, averageTicket: 100 }],
  topItems: [{ itemId: 'i', variationId: null, name: 'Café', categoryName: 'Bebidas', quantity: 3, netSales: 100, averagePrice: 33, itemRevenue: 100, totalCost: 30, grossProfit: 70, marginPct: 70, hasCost: true }],
  categorySales: [{ id: 'c', name: 'Bebidas', orderCount: 2, quantity: 3, netSales: 100 }],
  orderStatuses: [{ status: 'PAID', count: 4, total: 480 }],
  hourlySales: [{ hour: 9, label: '09:00', orderCount: 1, netSales: 100 }],
  staffSales: [{ id: 's', name: 'Ana', role: 'CASHIER', orderCount: 4, netSales: 480, averageTicket: 120 }],
  tableSales: [{ id: 't', name: 'Mesa 1', area: 'Salón', orderCount: 2, netSales: 200, averageTicket: 100 }],
  locationSales: [{ id: 'l', name: 'Centro', orderCount: 4, netSales: 480, averageTicket: 120 }],
  shiftSales: [{ id: 'sh', status: 'CLOSED', openedAt: '1731772800000', closedAt: '1731800000000', userName: 'Ana', locationName: 'Centro', totalOrders: 4, paidOrders: 4, netSales: 480, averageTicket: 120, cashSales: 300, cardSales: 180, walletSales: 0, otherSales: 0, openingCash: 500, closingCash: 770, difference: -30, expenses: 30 }],
  cancellations: { count: 1, amount: 50, byUser: [{ id: 'u', name: 'Ana', count: 1, total: 50 }], orders: [{ id: 'o', canceledAt: '1731772800000', total: 50, reason: null, canceledByName: 'Ana', userName: 'Beto', tableName: 'Mesa 2' }] },
  inventory: { trackedItems: 10, stockUnits: 100, lowStockCount: 1, inventoryValue: 900, lowStock: [{ id: 'i', name: 'Harina', locationName: 'Centro', quantity: 1, minStock: 5 }], reorderPriority: [{ id: 'i', name: 'Harina', locationName: 'Centro', quantity: 1, soldQty: 4, velocityPerDay: 1, daysRemaining: 1 }], deadStock: [{ id: 'd', name: 'Té', locationName: 'Centro', quantity: 9, value: 90 }] },
  catalog: { activeItems: 40, activeCategories: 5, activeUsers: 4, activeLocations: 1 }
}

test('report (full)', () => {
  const parsed = reportResponseSchema.parse({ report }).report
  assert.equal(parsed.totals.netSales, 480)
  assert.equal(parsed.shiftSales[0].difference, -30)
  assert.equal(parsed.cancellations.orders[0].reason, null)
  assert.equal(parsed.inventory.reorderPriority[0].daysRemaining, 1)
})

test('report from a business with no activity: every section sparse', () => {
  const parsed = reportResponseSchema.parse({ report: { totals: {} } }).report
  assert.equal(parsed.totals.netSales, 0)
  assert.equal(parsed.comparison, null)
  assert.equal(parsed.profit.hasCost, false)
  assert.deepEqual(parsed.paymentMethods, [])
  assert.deepEqual(parsed.cancellations, { count: 0, amount: 0, byUser: [], orders: [] })
  assert.equal(parsed.inventory.inventoryValue, 0)
})

test('day pace', () => {
  const hours = [{ hour: 9, label: '09:00', orderCount: 1, netSales: 100 }]
  const { dayPace } = dayPaceSchema.parse({ dayPace: { date: '2026-11-16', lastWeekDate: '2026-11-09', currentHour: 14, today: hours, yesterday: hours, lastWeek: null } })
  assert.equal(dayPace.currentHour, 14)
  assert.deepEqual(dayPace.lastWeek, [])
})

test('today orders feed', () => {
  const { recentOrders } = todayOrdersSchema.parse({
    recentOrders: { total: 1, items: [{ id: 'o', status: 'PAID', total: 100, reportedAt: null, createdAt: '1731772800000', tableName: 'Mesa 1', userName: 'Ana', paymentMethods: ['CASH'], items: [{ id: 'l', name: 'Café', variationName: null, quantity: 2, unitPrice: 50, total: 100, deletedAt: null }] }] }
  })
  assert.equal(recentOrders.items[0].items[0].total, 100)
})

test('expense break-even, and "no expenses" (null) is not an error', () => {
  const full = breakEvenResponseSchema.parse({ expenseBreakEven: { month: '2026-11', isCurrentMonth: true, expensesTotal: 1000, fixedExpensesTotal: 800, dailyRevenueTarget: 120.5, coveredPct: 40, reached: false } })
  assert.equal(full.expenseBreakEven?.dailyRevenueTarget, 120.5)
  assert.equal(full.expenseBreakEven?.breakEvenRevenue, null)
  assert.equal(breakEvenResponseSchema.parse({ expenseBreakEven: null }).expenseBreakEven, null)
})

// ── Orders, inventory, users, expenses, business, integrations ──────────────

test('orders grouped by shift (a "no shift" group has nulls everywhere)', () => {
  const { orders } = ordersResponseSchema.parse({
    orders: {
      groups: [
        { shiftId: null, shift: null, locationName: null, total: 10, orders: [{ id: 'o1', status: 'PAID', total: 10, createdAt: '1731772800000', restaurantTable: null, items: [{ id: 'l', name: 'Café', quantity: 1, unitPrice: 10, total: 10, isActive: 1 }], payments: [{ id: 'p', method: 'CASH', amount: 10 }] }] },
        { shiftId: 's1', shift: { id: 's1', status: 'CLOSED', openedAt: 'x', closedAt: 'y', openingCash: 500, closingCash: 480, difference: -20 }, locationName: 'Centro', total: 0, orders: [] }
      ],
      totalGroups: 2, totalOrders: 1, page: 1, limit: 10, pages: 1
    }
  })
  assert.equal(orders.groups[0].orders[0].items[0].isActive, true)
  assert.equal(orders.groups[1].shift?.difference, -20)
})

test('shift summary', () => {
  const { shiftSummary } = shiftSummarySchema.parse({
    shiftSummary: { shiftId: 's', status: 'OPEN', orderCount: 3, paidOrderCount: 2, sales: { total: 100, discount: 0, discountCount: 0, averageTicket: 50 }, payments: [{ method: 'CASH', amount: 100 }], paymentsTotal: 100,
      cash: { openingCash: 500, cashSales: 100, expenses: 0, expectedCash: 600, countedCash: null, difference: null }, expenses: [], canceled: { count: 0, total: 0 }, removed: { count: 0, total: 0 }, topProducts: [] }
  })
  assert.equal(shiftSummary.cash.countedCash, null)
})

test('inventory stock and movements', () => {
  const { inventoryStock } = stockResponseSchema.parse({ inventoryStock: [{ id: 'r', itemId: 'i', variationId: null, quantity: 2.5, minStock: null, itemName: 'Harina', itemActive: true, soldByWeight: true, locationId: 'l' }] })
  assert.equal(inventoryStock[0].soldByWeight, true)
  const m = movementsResponseSchema.parse({ inventoryMovements: { total: 1, movements: [{ id: 'm', type: 'SALE', quantity: -1, previousQuantity: 3, newQuantity: 2, itemName: 'Café', createdAt: 'x' }] } })
  assert.equal(m.inventoryMovements.movements[0].quantity, -1)
})

test('users (soft-deleted ones carry deletedAt)', () => {
  const { users } = usersResponseSchema.parse({ users: [{ id: 'u', name: 'Ana', lastName: null, email: null, phone: '555', phonePrefix: '+52', role: 'CASHIER', isActive: true, deletedAt: '1731772800000', business: { id: 'b', name: 'X' }, location: null }] })
  assert.equal(users[0].deletedAt, '1731772800000')
  assert.equal(users[0].lastName, '')
})

test('expenses, their history and the business', () => {
  const e = expensesResponseSchema.parse({ businessExpenses: { month: '2026-11', total: 1000, expenses: [{ id: 'e', name: 'Renta', category: 'RENT', amount: 1000, isActive: true, notes: null, effectiveFrom: '2026-11' }] } })
  assert.equal(e.businessExpenses.expenses[0].notes, null)
  const h = expenseHistorySchema.parse({ businessExpenseHistory: [{ id: 'h', action: 'UPDATED', name: 'Renta', category: 'RENT', amount: 1100, previousAmount: 1000, isActive: true, effectiveFrom: '2026-11', changedByName: null }] })
  assert.equal(h.businessExpenseHistory[0].previousAmount, 1000)
  assert.equal(businessResponseSchema.parse({ business: { id: 'b', name: 'El Fenix', language: 'es', currency: 'MXN', isActive: true } }).business?.currency, 'MXN')
})

test('catalog items with variations, report orders with audit logs and sold products', () => {
  const { items } = itemsResponseSchema.parse({ items: [{ id: 'i', name: 'Playera', price: 0, productType: 'VARIATION', isActive: true, locationIds: null, variations: [{ id: 'v', name: 'M', price: 99, isActive: true }], modifiers: [], recipes: [] }] })
  assert.equal(items[0].variations[0].price, 99)
  assert.deepEqual(items[0].locationIds, [])
  const r = recentOrdersResponseSchema.parse({ recentOrders: { total: 1, page: 1, limit: 30, pages: 1, items: [{ id: 'o', status: 'PAID', total: 5, tableName: 'M1', userName: 'Ana', paymentMethods: ['CASH'], items: [], auditLogs: [{ id: 'a', action: 'ORDER_PAID', diff: { status: { before: 'PENDING', after: 'PAID' } }, metadata: null, createdAt: 'x' }] }] } })
  assert.deepEqual(r.recentOrders.items[0].auditLogs[0].metadata, {})
  const p = productsResponseSchema.parse({ products: { total: 1, page: 1, limit: 20, pages: 1, items: [{ itemId: 'i', variationId: null, name: 'Café', categoryName: 'B', quantity: 3, netSales: 90, averagePrice: 30, itemRevenue: 90, totalCost: 30, grossProfit: 60, marginPct: 66, hasCost: true }] } })
  assert.equal(p.products.items[0].hasCost, true)
})

test('facturama connections', () => {
  const { facturamaConnections } = facturamaConnectionsResponseSchema.parse({ facturamaConnections: [{ id: 'c', locationId: 'l', environment: 'SANDBOX', expeditionPlace: '64000', isActive: true }] })
  assert.equal(facturamaConnections[0].environment, 'SANDBOX')
  assert.equal(facturamaConnections[0].storeUrl, null)
})

test('integration countries, the Facturama account', () => {
  assert.deepEqual(integrationCountriesSchema.parse({ integrationCountries: ['mexico'] }).integrationCountries, ['mexico'])
  const ok = facturamaAccountResponseSchema.parse({ facturamaAccount: { success: true, message: 'Account loaded', account: { rfc: 'EKU9003173C9', taxName: 'ESCUELA KEMPER URGATE', plan: 'API', remainingFolios: 99, expiresAt: '2027-01-01T00:00:00' } } })
  assert.equal(ok.facturamaAccount.account?.remainingFolios, 99)
  const unknown = facturamaAccountResponseSchema.parse({ facturamaAccount: { success: true, message: '', account: { rfc: null, taxName: null, plan: null, remainingFolios: null, expiresAt: null } } })
  assert.equal(unknown.facturamaAccount.account?.remainingFolios, null)
  assert.equal(facturamaAccountResponseSchema.parse({ facturamaAccount: { success: false, message: 'INVOICING_KEY_REJECTED', account: null } }).facturamaAccount.account, null)
})

test('the main’s quick inventory answers: a missing stock row means not tracked yet', () => {
  assert.equal(mainStockSchema.parse(null), null)
  assert.equal(mainStockSchema.parse(undefined), undefined)
  assert.equal(mainStockSchema.parse({ id: 'r', quantity: -2, version: 3 })?.quantity, -2)
  assert.deepEqual(quickSaveSchema.parse({ changed: false, quantity: null }), { changed: false })
})

test('widget key answer, given or refused', () => {
  assert.equal(widgetTokenSchema.parse({ createWidgetToken: { success: true, message: null, token: 'w' } }).createWidgetToken.token, 'w')
  assert.equal(widgetTokenSchema.parse({ createWidgetToken: { success: false, message: 'No business context', token: null } }).createWidgetToken.success, false)
})

test('account deletion answer, done or refused', () => {
  assert.equal(accountDeletionSchema.parse({ deleteMyAccount: { success: true, message: 'ACCOUNT_DELETED' } }).deleteMyAccount.success, true)
  assert.equal(accountDeletionSchema.parse({ deleteMyAccount: { success: false, message: 'LAST_ADMIN' } }).deleteMyAccount.message, 'LAST_ADMIN')
})

test('photos on products, variations and extras, from the cloud and from the main; none from an older main', () => {
  const photoId = 'a2a5e2f0-5c0e-4f5e-9a39-0c1d2e3f4a5b'
  const row = { id: 'i', name: 'Playera', price: 0, photoId, variations: [{ id: 'v', name: 'M', price: 99, isActive: true, photoId }], modifiers: [{ id: 'l', modifierId: 'm', isActive: true, modifier: { id: 'm', name: 'Queso', price: 5, isActive: true, photoId } }] }
  for (const item of [itemsResponseSchema.parse({ items: [row] }).items[0], menuItemSchema.parse(row)]) {
    assert.deepEqual([item.photoId, item.variations[0].photoId, item.modifiers[0].modifier?.photoId], [photoId, photoId, photoId])
  }
  const older = menuItemSchema.parse({ ...row, photoId: undefined, variations: [{ id: 'v', name: 'M' }] })
  assert.deepEqual([older.photoId, older.variations[0].photoId], [null, null])
})
