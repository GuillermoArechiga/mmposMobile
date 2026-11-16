/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { computeAdjustment, isLowStock, MOVEMENT_TYPE, parseQuantity, stockRowName } from './stock.ts'
import { filterStock } from './stockFilter.ts'

test('quantities accept a decimal comma or point, and nothing else', () => {
  assert.equal(parseQuantity('12,5'), 12.5)
  assert.equal(parseQuantity(' 3 '), 3)
  assert.equal(parseQuantity('-2'), -2)
  for (const bad of ['', 'abc', '1,2,3', '1e3', '.5', '5.']) assert.equal(parseQuantity(bad), null, bad)
})

test('restock adds, waste removes: the sign sent matches the movement type the main enforces', () => {
  assert.deepEqual(computeAdjustment('restock', '4', 10), { ok: true, delta: 4, resulting: 14 })
  assert.deepEqual(computeAdjustment('waste', '4', 10), { ok: true, delta: -4, resulting: 6 })
  assert.equal(MOVEMENT_TYPE.restock, 'RESTOCK')
  assert.equal(MOVEMENT_TYPE.waste, 'WASTE')
  assert.equal(MOVEMENT_TYPE.correct, 'ADJUSTMENT')
})

test('restock and waste reject zero and negative input (so the main never sees a wrong-way movement)', () => {
  for (const kind of ['restock', 'waste'] as const) {
    assert.deepEqual(computeAdjustment(kind, '0', 10), { ok: false, reason: 'invalid' })
    assert.deepEqual(computeAdjustment(kind, '-1', 10), { ok: false, reason: 'invalid' })
    assert.deepEqual(computeAdjustment(kind, 'x', 10), { ok: false, reason: 'invalid' })
  }
})

test('correct-to-count sends the difference, up or down, and can go below zero stock', () => {
  assert.deepEqual(computeAdjustment('correct', '7', 10), { ok: true, delta: -3, resulting: 7 })
  assert.deepEqual(computeAdjustment('correct', '12.5', 10), { ok: true, delta: 2.5, resulting: 12.5 })
  assert.deepEqual(computeAdjustment('correct', '0', -2), { ok: true, delta: 2, resulting: 0 })
})

test('counting the same number as the current stock is "no change", not a zero movement', () => {
  assert.deepEqual(computeAdjustment('correct', '10', 10), { ok: false, reason: 'zero' })
  assert.deepEqual(computeAdjustment('correct', '-1', 10), { ok: false, reason: 'invalid' })
})

test('decimal stock does not accumulate floating point noise', () => {
  const result = computeAdjustment('restock', '0.1', 0.2)
  assert.deepEqual(result, { ok: true, delta: 0.1, resulting: 0.3 })
})

test('low stock means at or below the minimum, and only when a minimum is set', () => {
  assert.equal(isLowStock({ quantity: 2, minStock: 2 }), true)
  assert.equal(isLowStock({ quantity: 3, minStock: 2 }), false)
  assert.equal(isLowStock({ quantity: -1, minStock: null }), false)
})

test('a variation row is named "item · variation"', () => {
  assert.equal(stockRowName({ itemName: 'Playera', variationName: 'Chica' }), 'Playera · Chica')
  assert.equal(stockRowName({ itemName: 'Café', variationName: null }), 'Café')
})

const row = (over: Partial<Parameters<typeof filterStock>[0][number]> = {}) => ({
  itemName: 'Café americano',
  variationName: null,
  categoryName: 'Bebidas',
  sku: 'CAF-01',
  barcode: '750123',
  quantity: 5,
  minStock: 2,
  itemActive: true,
  ...over
})

test('stock search ignores case and accents and also matches category, SKU and barcode', () => {
  const rows = [row(), row({ itemName: 'Té', categoryName: 'Infusiones', sku: null, barcode: null })]
  assert.equal(filterStock(rows, { search: 'CAFE', lowOnly: false }).length, 1)
  assert.equal(filterStock(rows, { search: 'infusion', lowOnly: false }).length, 1)
  assert.equal(filterStock(rows, { search: 'caf-01', lowOnly: false }).length, 1)
  assert.equal(filterStock(rows, { search: '750', lowOnly: false }).length, 1)
  assert.equal(filterStock(rows, { search: '', lowOnly: false }).length, 2)
})

test('stock filter: low-only keeps just the low rows, and inactive products never appear', () => {
  const rows = [row(), row({ quantity: 1 }), row({ itemActive: false, quantity: 0 })]
  assert.equal(filterStock(rows, { search: '', lowOnly: true }).length, 1)
  assert.equal(filterStock(rows, { search: '', lowOnly: false }).length, 2)
})
