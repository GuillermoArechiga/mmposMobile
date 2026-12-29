/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { defaultWeightUnit, formatKgAs, toKg } from './weightUnits.ts'
import { countDelta, countLow, countOut, filterStock, formatDelta, isLowStock, isOutOfStock, lowStockItems, parseCount, parseThreshold, statusCounts, stockAmount, stockStatus } from './stock.ts'
import { costLines, lineQtyKg, resultingQty, restockEntries, sameUnit, toBatchItems, validLines, type RestockLine } from './restock.ts'
import { formatMovementQty, groupByDay, localDayOf, movementDirection, movementsPage, movementsPages, systemReasonKey } from './movements.ts'

test('weights are typed in g or kg but always stored in kg', () => {
  assert.equal(toKg('250', 'g'), 0.25)
  assert.equal(toKg('1.5', 'kg'), 1.5)
  assert.ok(Number.isNaN(toKg('abc', 'g')))
  assert.equal(formatKgAs(0.25, 'g'), '250')
  assert.equal(formatKgAs(1.23456, 'kg'), '1.235')
  assert.equal(defaultWeightUnit(0.4), 'g')
  assert.equal(defaultWeightUnit(2), 'kg')
  assert.equal(defaultWeightUnit(0), 'kg')
})

test('status: out at or below zero, low at or below the minimum (when one is set)', () => {
  assert.equal(isOutOfStock({ quantity: 0, minStock: 5 }), true)
  assert.equal(isLowStock({ quantity: 0, minStock: 5 }), false) // out wins
  assert.equal(isLowStock({ quantity: 5, minStock: 5 }), true)
  assert.equal(isLowStock({ quantity: 5, minStock: null }), false)
  assert.equal(stockStatus({ quantity: 9, minStock: 5 }), 'ok')
  assert.equal(countLow([{ quantity: 1, minStock: 2 }, { quantity: 0, minStock: 2 }, { quantity: 9, minStock: 2 }]), 1)
  assert.equal(countOut([{ quantity: 1, minStock: 2 }, { quantity: -3, minStock: null }]), 1)
})

const row = (itemName: string, variationName: string | null, locationId: string | null, quantity = 5, minStock: number | null = 2) => ({ itemName, variationName, locationId, quantity, minStock })

test('stock filters: search by name, low / out; all-locations rows are grouped by product', () => {
  const stock = [row('Zeta', null, 'b'), row('Alfa', null, 'b', 1), row('Alfa', null, 'a', 0), row('Alfa', 'Grande', 'a')]
  assert.equal(filterStock(stock, { search: 'alf', status: 'all' }).length, 3)
  assert.equal(filterStock(stock, { search: '', status: 'low' }).length, 1)
  assert.equal(filterStock(stock, { search: '', status: 'out' }).length, 1)
  const grouped = filterStock(stock, { search: '', status: 'all', locationName: (id) => (id === 'a' ? 'Centro' : 'Norte') })
  assert.deepEqual(grouped.map((r) => `${r.itemName}|${r.variationName ?? ''}|${r.locationName}`), ['Alfa||Centro', 'Alfa||Norte', 'Alfa|Grande|Centro', 'Zeta||Norte'])
})

test('counting: the delta is counted − current, rounded; invalid counts give nothing', () => {
  assert.equal(parseCount('7', false, 'kg'), 7)
  assert.equal(parseCount('500', true, 'g'), 0.5)
  assert.ok(Number.isNaN(parseCount('', false, 'kg')))
  assert.ok(Number.isNaN(parseCount('-1', false, 'kg')))
  assert.equal(countDelta(7, 10), -3)
  assert.equal(countDelta(0.3, 0.1), 0.2)
  assert.equal(countDelta(Number.NaN, 1), null)
  assert.equal(formatDelta(2, false, 'kg'), '+2')
  assert.equal(formatDelta(-0.25, true, 'g'), '−250 g')
  assert.equal(parseThreshold('', false, 'kg'), null)
  assert.equal(parseThreshold('250', true, 'g'), 0.25)
})

const item = (over: Record<string, unknown>) => ({ id: 'i', name: 'Café', isActive: true, inventoryMode: 'ITEM', soldByWeight: false, variations: [], recipes: [], ...over }) as Parameters<typeof restockEntries>[0][number]

test('restock search: one entry per sellable unit; combos and off products are excluded', () => {
  const entries = restockEntries([
    item({ id: 'a', name: 'Plain' }),
    item({ id: 'b', name: 'Shirt', inventoryMode: 'VARIATION', variations: [{ id: 'v1', name: 'S' }, { id: 'v2', name: 'M', isActive: false }] }),
    item({ id: 'c', name: 'Combo', recipes: [{}] }),
    item({ id: 'd', name: 'Off', isActive: false }),
    item({ id: 'e', name: 'Flour', soldByWeight: true })
  ])
  assert.deepEqual(entries.map((e) => e.key), ['a', 'b:v1', 'e'])
  assert.equal(entries[2].soldByWeight, true)
  assert.equal(entries[1].variationName, 'S')
})

const line = (over: Partial<RestockLine>): RestockLine => ({ key: 'k', lineId: 'l', itemId: 'i', variationId: null, itemName: 'x', variationName: null, categoryName: null, soldByWeight: false, currentQty: 10, qty: '', qtyUnit: 'kg', cost: '', date: '2026-11-16', ...over })

test('restock lines: weighed lines convert to kg; only lines with quantity are sent', () => {
  assert.equal(lineQtyKg(line({ soldByWeight: true, qty: '500', qtyUnit: 'g' })), 0.5)
  const lines = [line({ qty: '3' }), line({ lineId: 'm', qty: '' }), line({ lineId: 'n', qty: '0' }), line({ lineId: 'o', itemId: 'j', qty: '2', soldByWeight: true, qtyUnit: 'g', cost: '12.5' })]
  assert.equal(validLines(lines).length, 2)
  assert.deepEqual(toBatchItems(lines).map((i) => [i.itemId, i.quantity]), [['i', 3], ['j', 0.002]])
  assert.deepEqual(costLines(lines).map((l) => l.itemId), ['j'])
  assert.equal(resultingQty(line({ qty: '3' })), 13)
  assert.equal(resultingQty(line({ qty: '3', currentQty: null })), null)
  assert.equal(sameUnit({ itemId: 'a', variationId: null }, { itemId: 'a', variationId: null }), true)
  assert.equal(sameUnit({ itemId: 'a', variationId: null }, { itemId: 'a', variationId: 'v' }), false)
})

test('movement quantities take their sign from the stored value', () => {
  assert.equal(formatMovementQty(-1), '−1')
  assert.equal(formatMovementQty(5), '+5')
  assert.equal(formatMovementQty(0), '0')
  assert.equal(systemReasonKey('Initial stock'), 'systemReasons.initialStock')
  assert.equal(systemReasonKey(' Order canceled '), 'systemReasons.orderCanceled')
  assert.equal(systemReasonKey('Merma de hielo'), null)
  assert.equal(systemReasonKey(null), null)
  assert.equal(movementsPages(41), 3)
  assert.equal(movementsPages(0), 1)
  assert.equal(movementsPage(40), 3)
})

test('quantities read with their unit: weighed in g below 1 kg and kg above; counts plain', () => {
  assert.deepEqual(stockAmount(12, false), { amount: 12, unit: null })
  assert.deepEqual(stockAmount(0.25, true), { amount: 250, unit: 'g' })
  assert.deepEqual(stockAmount(1.5, true), { amount: 1.5, unit: 'kg' })
  assert.deepEqual(stockAmount(0, true), { amount: 0, unit: 'kg' })
  assert.deepEqual(stockAmount(-0.2, true), { amount: -200, unit: 'g' })
})

test('the status tiles count all, low and out', () => {
  const rows = [{ quantity: 0, minStock: 2 }, { quantity: 1, minStock: 2 }, { quantity: 9, minStock: 2 }, { quantity: 5, minStock: null }]
  assert.deepEqual(statusCounts(rows), { all: 4, low: 1, out: 1 })
})

test('movements group by local day in order, and read as in, out or none', () => {
  const at = (d: number, h: number) => new Date(2026, 10, d, h).toISOString()
  const groups = groupByDay([{ createdAt: at(16, 20) }, { createdAt: at(16, 8) }, { createdAt: at(15, 23) }, { createdAt: null }])
  assert.deepEqual(groups.map((g) => [g.day, g.rows.length]), [['2026-11-16', 2], ['2026-11-15', 1], ['', 1]])
  assert.equal(localDayOf('nope'), '')
  assert.deepEqual([movementDirection(3), movementDirection(-1), movementDirection(0)], ['in', 'out', 'none'])
})

test('the stock list is searched by name, variation or code', () => {
  const entry = { itemName: 'Playera', variationName: 'Azul', locationId: null, quantity: 5, minStock: null, sku: 'PL-1', barcode: '750' }
  const found = (search: string) => filterStock([entry], { search, status: 'all' }).length
  assert.deepEqual(['playe', 'AZUL', 'pl-1', '750', 'roja'].map(found), [1, 1, 1, 1, 0])
})

test('the low stock notice names what is at its minimum or gone, the emptiest first, and nothing turned off', () => {
  const entry = (itemName: string, quantity: number, minStock: number | null, itemActive = true) => ({ itemName, quantity, minStock, itemActive })
  const stock = [entry('Justo', 5, 5), entry('Agotado', 0, 2), entry('Sin mínimo', 0, null), entry('Apagado', 0, 2, false), entry('Bien', 9, 5)]
  assert.deepEqual(
    lowStockItems(stock).map((e) => e.itemName),
    ['Agotado', 'Justo']
  )
})

test('a decimal comma is a decimal point, also in a cost', () => {
  assert.deepEqual([parseCount('1,5', false, 'kg'), parseCount('250,5', true, 'g'), parseThreshold('2,5', false, 'kg')], [1.5, 0.2505, 2.5])
  const line: RestockLine = { key: 'a', lineId: 'a', itemId: 'a', variationId: null, itemName: 'A', variationName: null, categoryName: null, soldByWeight: false, currentQty: 1, qty: '2,5', qtyUnit: 'kg', cost: '9,5', date: '2026-12-29' }
  assert.deepEqual([resultingQty(line), costLines([line]).length], [3.5, 1])
  assert.equal(costLines([{ ...line, cost: '' }]).length, 0)
})
