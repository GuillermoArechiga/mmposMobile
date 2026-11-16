/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { stationContextSchema, locationsSchema } from './business/schemas.ts'
import { summarySchema } from './today/schemas.ts'
import { ordersPageSchema } from './orders/schemas.ts'
import { shiftCloseSchema, shiftsPageSchema } from './shifts/schemas.ts'
import { categoriesSchema } from './category/schemas.ts'
import { locationDetailsSchema } from './location/schemas.ts'
import { teamSchema } from './user/schemas.ts'
import { reportSchema } from './report/schemas.ts'
import { movementsSchema, productsPageSchema, stockSchema } from './products/schemas.ts'

// Trimmed copies of what a real main device answers (captured from mmPosApp's IPC handlers,
// with the POS's habits kept: 0/1 flags, nulls everywhere, extra fields we ignore).

test('station:getContext', () => {
  const ctx = stationContextSchema.parse({
    signedIn: true,
    user: { id: 'u1', name: 'Memo', lastName: 'A', role: 'ADMIN', businessId: 'b1', email: 'x@y.z' },
    business: { id: 'b1', name: 'El Fenix', language: 'es', currency: 'MXN', address: null },
    subscription: null,
    device: { id: 'd1', name: 'Caja', locationId: 'l1', type: null }
  })
  assert.equal(ctx.business?.currency, 'MXN')
  assert.equal(ctx.device?.locationId, 'l1')
  assert.equal(ctx.signedIn, true)
})

test('station:getContext when nobody is signed in on the main still parses', () => {
  const ctx = stationContextSchema.parse({ signedIn: false, user: null, business: null, subscription: null, device: null })
  assert.equal(ctx.user, null)
  assert.equal(ctx.business, null)
})

test('location:getAll', () => {
  const locations = locationsSchema.parse([{ id: 'l1', name: 'Centro', isActive: 1, createdAt: 'x' }])
  assert.deepEqual(locations, [{ id: 'l1', name: 'Centro', isActive: true }])
})

test('report:getSummary', () => {
  const summary = summarySchema.parse({
    range: { preset: 'today' },
    totals: { totalOrders: 3, paidOrders: 3, pendingOrders: 0, canceledOrders: 0, grossSales: 500, discounts: 0, tax: 0, netSales: 500, averageTicket: 166.67, largestTicket: 300 },
    profit: { grossProfit: 120, hasCost: true, drawerExpenses: 50, drawerExpenseCount: 1, netProfit: 70 },
    comparison: { previous: { netSales: 400 }, netSalesChange: 25, orderCountChange: 0, averageTicketChange: 5, grossProfitChange: 10, netProfitChange: 1 },
    paymentMethods: [{ method: 'CASH', orderCount: 2, total: 300 }],
    topItems: [{ itemId: 'i', name: 'Café', quantity: 4, netSales: 200, categoryName: 'x' }],
    hourlySales: [{ hour: 9, label: '9', orderCount: 1, netSales: 100 }],
    staffSales: [{ id: 's', name: 'Ana', role: 'CASHIER', orderCount: 3, netSales: 500, averageTicket: 166 }],
    inventory: { lowStockCount: 2, lowStock: [], reorderPriority: [], deadStock: [] },
    cancellations: { count: 0, amount: 0, byUser: [], orders: [] },
    tableSales: [],
    unknownFutureField: { a: 1 }
  })
  assert.equal(summary.totals.netSales, 500)
  assert.equal(summary.comparison?.netSalesChange, 25)
  assert.equal(summary.inventory.lowStockCount, 2)
})

test('report:getSummary from an older main that omits whole sections', () => {
  const summary = summarySchema.parse({ totals: { netSales: 10 } })
  assert.equal(summary.totals.netSales, 10)
  assert.equal(summary.comparison, null)
  assert.deepEqual(summary.paymentMethods, [])
  assert.equal(summary.profit.hasCost, false)
  assert.deepEqual(summary.cancellations, { count: 0, amount: 0 })
})

test('report:getOrders', () => {
  const result = ordersPageSchema.parse({
    total: 1,
    page: 1,
    pageSize: 30,
    totalPages: 1,
    items: [
      {
        id: 'o1',
        status: 'PAID',
        subtotal: 100,
        tax: 0,
        discount: 0,
        total: 100,
        reportedAt: '2026-11-16T10:00:00Z',
        createdAt: '2026-11-16T09:50:00Z',
        locationName: 'Centro',
        tableName: null,
        userName: 'Ana',
        paidAmount: 100,
        paymentMethods: ['CASH'],
        items: [{ id: 'l1', name: 'Café', variationName: null, quantity: 2, unitPrice: 50, total: 100, isActive: 1, deletedAt: null }],
        auditLogs: [{ id: 'a' }]
      }
    ]
  })
  assert.equal(result.items[0].items[0].isActive, true)
  assert.equal(result.items[0].tableName, null)
})

test('shift:getHistory', () => {
  const result = shiftsPageSchema.parse({
    total: 1,
    page: 1,
    pageSize: 20,
    totalPages: 1,
    items: [
      {
        id: 's1',
        locationId: 'l1',
        status: 'OPEN',
        openedAt: '2026-11-16T08:00:00Z',
        closedAt: null,
        cashSession: { openingCash: 500, closingCash: null, expectedCash: null, difference: null },
        totals: { cash: 300, card: 0, wallet: 0, other: 0, total: 300, byMethod: { CASH: 300 }, orderCount: 3, paidOrderCount: 3 },
        openedBy: { id: 'u', name: 'Ana', lastName: 'L', role: 'CASHIER' },
        orders: [],
        expenses: { total: 0, items: [] }
      }
    ]
  })
  assert.equal(result.items[0].cashSession?.openingCash, 500)
  assert.equal(result.items[0].cashSession?.closingCash, null)
})

test('print:getShiftClosePayload', () => {
  const { data } = shiftCloseSchema.parse({
    data: {
      expensesTotal: 0,
      expenses: [],
      totals: { cash: 300, card: 0, wallet: 0, other: 0, total: 300 },
      cashSession: { openingCash: 500, closingCash: null, expectedCash: null, difference: null },
      extras: {
        sales: { gross: 300, discount: 0, discountCount: 0, net: 300, tax: 0, paidCount: 3, averageTicket: 100 },
        topProducts: [{ name: 'Café', quantity: 2, total: 100 }],
        canceled: { count: 0, total: 0, orders: [] },
        removed: { count: 0, total: 0, lines: [] }
      },
      orderCount: 3,
      paidOrderCount: 3
    },
    business: { name: 'x' },
    design: {}
  })
  assert.equal(data.extras.sales.net, 300)
})

test('item:getPage', () => {
  const result = productsPageSchema.parse({
    total: 1,
    page: 1,
    pageSize: 40,
    totalPages: 1,
    counts: { active: 10, off: 2 },
    items: [
      { id: 'i1', name: 'Café', categoryName: 'Bebidas', price: 35, cost: null, sku: null, barcode: '75', isActive: 1, trackInventory: 1, soldByWeight: 0, productType: 'SINGLE', variations: [], modifiers: [], recipes: [] }
    ]
  })
  assert.equal(result.items[0].isActive, true)
  assert.equal(result.items[0].cost, null)
  assert.deepEqual(result.counts, { active: 10, off: 2 })
})

test('inventory:getStock and inventory:listMovements', () => {
  const stock = stockSchema.parse([
    { id: 'r1', itemId: 'i1', variationId: null, quantity: 3.5, minStock: null, maxStock: null, itemName: 'Harina', variationName: null, categoryName: 'Insumos', sku: null, barcode: null, itemActive: 1, soldByWeight: 1 }
  ])
  assert.equal(stock[0].soldByWeight, true)
  assert.equal(stock[0].minStock, null)

  const moves = movementsSchema.parse({
    movements: [{ id: 'm1', type: 'SALE', quantity: -2, previousQuantity: 5, newQuantity: 3, reason: null, createdAt: '2026-11-16T10:00:00Z', createdByName: 'Ana' }],
    total: 1,
    limit: 8,
    offset: 0
  })
  assert.equal(moves.movements[0].quantity, -2)
})

test('a payload of the wrong shape is rejected instead of rendering garbage', () => {
  assert.equal(ordersPageSchema.safeParse({ items: [{ status: 'PAID' }] }).success, false) // no id
  assert.equal(stockSchema.safeParse({ not: 'a list' }).success, false)
})

test('category:getAll', () => {
  assert.deepEqual(categoriesSchema.parse([{ id: 'c1', name: 'Bebidas', isActive: 1, version: 3 }]), [{ id: 'c1', name: 'Bebidas', isActive: true }])
})

test('location:getAll (all fields, nulls everywhere)', () => {
  const [location] = locationDetailsSchema.parse([
    { id: 'l1', name: 'Centro', code: null, isActive: 1, address: null, city: 'Monterrey', state: null, zipCode: null, country: null, phone: null, latitude: null, timezone: 'America/Monterrey' }
  ])
  assert.equal(location.city, 'Monterrey')
  assert.equal(location.code, null)
})

test('user:getAll as the main sends it to a manager (credentials already stripped)', () => {
  const [member] = teamSchema.parse([
    { id: 'u1', name: 'Ana', lastName: null, email: 'a@x.mx', phone: null, role: 'CASHIER', isActive: 1, locationId: 'l1', locationName: 'Centro', validated: 1 }
  ])
  assert.equal(member.lastName, '')
  assert.equal(member.isActive, true)
  assert.equal('pinHash' in member, false)
})

test('report:getSummary with the full report fields', () => {
  const report = reportSchema.parse({
    totals: { totalOrders: 2, paidOrders: 2, canceledOrders: 0, grossSales: 200, discounts: 10, tax: 0, netSales: 190, averageTicket: 95, largestTicket: 120 },
    profit: { grossProfit: 80, marginPct: 42.1, hasCost: true, drawerExpenses: 0, netProfit: 80 },
    comparison: { netSalesChange: 5, orderCountChange: 0, averageTicketChange: 5, grossProfitChange: 1, netProfitChange: 1 },
    paymentMethods: [], salesTrend: [{ bucket: '2026-11-16', orderCount: 2, netSales: 190, averageTicket: 95 }],
    topItems: [{ name: 'Café', categoryName: 'Bebidas', quantity: 3, netSales: 100, grossProfit: 40, marginPct: 40, hasCost: true }],
    categorySales: [{ id: 'c', name: 'Bebidas', orderCount: 2, quantity: 3, netSales: 100 }],
    locationSales: [], staffSales: [],
    inventory: { trackedItems: 5, stockUnits: 20, lowStockCount: 1, inventoryValue: 900, reorderPriority: [{ id: 'i', name: 'Harina', locationName: 'Centro', quantity: 2, value: 10, soldQty: 4, velocityPerDay: 1, daysRemaining: 2 }], deadStock: [{ id: 'd', name: 'Té', locationName: 'x', quantity: 9, value: 90, soldQty: 0, velocityPerDay: 0, daysRemaining: null }] },
    cancellations: { count: 0, amount: 0, byUser: [], orders: [] }
  })
  assert.equal(report.inventory.reorderPriority[0].daysRemaining, 2)
  assert.equal(report.inventory.deadStock[0].value, 90)
  assert.equal(report.topItems[0].marginPct, 40)
})
