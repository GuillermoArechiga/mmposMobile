/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { addActionFor, asksPrice, filterMenu, isSellable, isUnitPrice, posKind, weightToQuantity } from './menu.ts'
import { areItemsLocked, changeFor, evenShares, heldSales, heldTables, isCancelReasonValid, kitchenSent, kitchenStages, lineTotal, orderForTable, quickCashAmounts, remainingDue, tableStatus } from './orderRules.ts'

const item = (over: Partial<Parameters<typeof isSellable>[0]> = {}) => ({
  id: 'i1',
  name: 'Café americano',
  sku: 'CAF-1',
  barcode: '750100',
  isActive: true,
  deletedAt: null,
  categoryId: 'c1',
  productType: 'SINGLE',
  variablePrice: false,
  soldByWeight: false,
  locationIds: [] as string[],
  variations: [] as { id: string; isActive: boolean; price: number }[],
  modifiers: [] as {
    isActive: boolean
    modifier: { isActive: boolean } | null
  }[],
  ...over
})

test('the main decides restaurant or retail; anything else is retail', () => {
  assert.equal(posKind('RESTAURANT'), 'restaurant')
  assert.equal(posKind('restaurant'), 'restaurant')
  assert.equal(posKind('RETAIL'), 'retail')
  assert.equal(posKind(null), 'retail')
})

test('sellable: active, at this location (or everywhere), variation products need a live variation', () => {
  assert.equal(isSellable(item(), 'L1'), true)
  assert.equal(isSellable(item({ locationIds: ['L2'] }), 'L1'), false)
  assert.equal(isSellable(item({ isActive: false }), 'L1'), false)
  assert.equal(
    isSellable(
      item({
        productType: 'VARIATION',
        variations: [{ id: 'v', isActive: false, price: 1 }]
      }),
      'L1'
    ),
    false
  )
})

test('menu search ignores accents and matches SKU or barcode', () => {
  const items = [item(), item({ id: 'i2', name: 'Té', sku: null, barcode: null, categoryId: 'c2' })]
  assert.deepEqual(
    filterMenu(items, {
      locationId: 'L1',
      categoryId: null,
      search: 'cafe'
    }).map((i) => i.id),
    ['i1']
  )
  assert.deepEqual(
    filterMenu(items, {
      locationId: 'L1',
      categoryId: null,
      search: '750100'
    }).map((i) => i.id),
    ['i1']
  )
  assert.deepEqual(
    filterMenu(items, { locationId: 'L1', categoryId: 'c2', search: '' }).map((i) => i.id),
    ['i2']
  )
})

test('tapping a product: weigh, type a price, choose options, or add', () => {
  assert.equal(addActionFor(item({ soldByWeight: true })), 'weight')
  assert.equal(addActionFor(item({ variablePrice: true })), 'price')
  assert.equal(
    addActionFor(
      item({
        productType: 'VARIATION',
        variations: [{ id: 'v', isActive: true, price: 30 }]
      })
    ),
    'options'
  )
  // An item with modifiers but no variations can still get its modifiers (the desktop cannot).
  assert.equal(addActionFor(item({ modifiers: [{ isActive: true, modifier: { isActive: true } }] })), 'options')
  assert.equal(addActionFor(item()), 'direct')
})

test('an open-price product with extras asks for its price with them: its own is only a placeholder', () => {
  const service = item({ variablePrice: true, modifiers: [{ isActive: true, modifier: { isActive: true } }] })
  assert.equal(addActionFor(service), 'options')
  assert.equal(asksPrice(service), true)
  assert.equal(asksPrice(item()), false)
  assert.equal(asksPrice(item({ variablePrice: true, productType: 'VARIATION', variations: [{ id: 'v', isActive: true, price: 30 }] })), false)
  assert.equal(isUnitPrice(null), false)
  assert.equal(isUnitPrice(250), true)
  assert.equal(isUnitPrice(7501000000001), false)
})

test('weighed sales: grams or an amount of money become kilograms', () => {
  assert.equal(weightToQuantity({ mode: 'grams', value: 250, pricePerKg: 100 }), 0.25)
  assert.equal(weightToQuantity({ mode: 'amount', value: 50, pricePerKg: 200 }), 0.25)
  // Asking for 20.00 charges 20.00, whatever the weight comes to.
  assert.equal(Math.round((weightToQuantity({ mode: 'amount', value: 20, pricePerKg: 333 }) ?? 0) * 333 * 100), 2000)
  assert.equal(weightToQuantity({ mode: 'grams', value: 0, pricePerKg: 100 }), null)
  assert.equal(weightToQuantity({ mode: 'amount', value: 10, pricePerKg: 0 }), null)
})

test('managers cancel and edit billed orders; others cannot', () => {
  assert.equal(areItemsLocked('BILLING', false), true)
  assert.equal(areItemsLocked('BILLING', true), false)
  assert.equal(areItemsLocked('IN_PROGRESS', false), false)
})

test('table status comes from its newest active order', () => {
  const orders = [
    {
      id: 'a',
      tableId: 't1',
      status: 'IN_PROGRESS',
      createdAt: '2026-12-01T10:00:00Z'
    },
    {
      id: 'b',
      tableId: 't1',
      status: 'BILLING',
      createdAt: '2026-12-01T11:00:00Z'
    },
    {
      id: 'c',
      tableId: 't2',
      status: 'PAID',
      createdAt: '2026-12-01T11:00:00Z'
    }
  ]
  assert.equal(orderForTable(orders, 't1')?.id, 'b')
  assert.equal(tableStatus(orderForTable(orders, 't1')), 'BILLING')
  assert.equal(tableStatus(orderForTable(orders, 't2')), 'FREE')
  assert.equal(tableStatus({ status: 'SERVED' }), 'HOLD')
})

test('retail held sales are table-less orders on hold, newest first', () => {
  const orders = [
    { id: 'a', tableId: null, status: 'SERVED', createdAt: '1' },
    { id: 'b', tableId: null, status: 'IN_PROGRESS', createdAt: '2' },
    { id: 'c', tableId: null, status: 'SERVED', createdAt: '3' },
    { id: 'd', tableId: 't1', status: 'SERVED', createdAt: '4' }
  ]
  assert.deepEqual(
    heldSales(orders).map((o) => o.id),
    ['c', 'a']
  )
})

test('pending orders are the tables on hold, last touched first', () => {
  const orders = [
    { id: 'a', tableId: 't1', status: 'SERVED', createdAt: '1', updatedAt: '5' },
    { id: 'b', tableId: 't2', status: 'SERVED', createdAt: '2', updatedAt: '9' },
    { id: 'c', tableId: 't3', status: 'BILLING', createdAt: '3', updatedAt: '9' },
    { id: 'd', tableId: null, status: 'SERVED', createdAt: '4', updatedAt: '9' }
  ]
  assert.deepEqual(
    heldTables(orders).map((o) => o.id),
    ['b', 'a']
  )
})

test('money: what is left to pay, line totals with modifiers, cash shortcuts and change', () => {
  assert.equal(remainingDue({ total: 100, payments: [{ amount: 30.5 }] }), 69.5)
  assert.equal(remainingDue({ total: 100, payments: [{ amount: 120 }] }), 0)
  assert.equal(lineTotal({ unitPrice: 50, quantity: 2, modifiers: [{ price: 10 }] }), 120)
  assert.deepEqual(quickCashAmounts(87), [87, 90, 100, 200])
  assert.deepEqual(quickCashAmounts(0), [])
  assert.equal(changeFor(100, 87), 13)
})

test('even split adds up exactly, the last share takes the remainder', () => {
  const shares = evenShares(100, 3)
  assert.deepEqual(shares, [33.33, 33.33, 33.34])
  assert.equal(Math.round(shares.reduce((a, b) => a + b, 0) * 100) / 100, 100)
})

test('a cancel needs a real reason', () => {
  assert.equal(isCancelReasonValid('no'), false)
  assert.equal(isCancelReasonValid('Cliente se fue'), true)
})

test('a line says what was already sent to print, and what is left', () => {
  assert.equal(kitchenSent({ quantity: 2, sentQuantity: 0 }), null)
  assert.deepEqual(kitchenSent({ quantity: 3, sentQuantity: 2 }), { sent: 2, total: 3, complete: false })
  assert.equal(kitchenSent({ quantity: 1, sentQuantity: 2 })?.complete, true)
})

test('a table tells what is ready, preparing and delivered, the ready first', () => {
  assert.deepEqual(kitchenStages(null), [])
  assert.deepEqual(kitchenStages({ pending: 0, preparing: 2, ready: 1, delivered: 3 }), [
    { stage: 'ready', count: 1 },
    { stage: 'preparing', count: 2 },
    { stage: 'delivered', count: 3 }
  ])
})
