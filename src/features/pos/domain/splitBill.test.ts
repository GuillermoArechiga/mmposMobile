/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { guestTotals, splitRows } from './splitBill.ts'

const line = (over: object = {}) => ({ id: 'l1', name: 'Café', variationName: null, quantity: 1, unitPrice: 50, soldByWeight: false, isActive: true, modifiers: [] as { price: number }[], ...over })

test('each unit can go to someone else; a weighed product and a removed line cannot be split', () => {
  const rows = splitRows([line({ quantity: 2, modifiers: [{ price: 10 }] }), line({ id: 'l2', name: 'Queso', quantity: 1.5, soldByWeight: true, unitPrice: 100 }), line({ id: 'l3', isActive: false })])
  assert.deepEqual(
    rows.map((row) => [row.key, row.amount, row.weight]),
    [
      ['l1:0', 60, null],
      ['l1:1', 60, null],
      ['l2:0', 150, 1.5]
    ]
  )
})

test('people share tax and discount, and add up to the total exactly', () => {
  const rows = splitRows([line({ quantity: 3, unitPrice: 33.33 })])
  const totals = guestTotals(rows, { 'l1:0': 0, 'l1:1': 1, 'l1:2': 2 }, 3, 100)
  assert.equal(Math.round(totals.reduce((a, b) => a + b, 0) * 100), 10000)
  assert.deepEqual(guestTotals(rows, { 'l1:0': 1 }, 2, 100), [0, 33.33])
  assert.deepEqual(guestTotals([], {}, 2, 0), [0, 0])
})
