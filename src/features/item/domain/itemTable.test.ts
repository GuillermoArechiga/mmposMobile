/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { itemSchema } from '../schemas.ts'
import { itemTableRows } from './itemTable.ts'

const item = (fields: object) => itemSchema.parse({ id: 'i1', name: 'Playera', price: 20, cost: 12, isActive: true, productType: 'SINGLE', ...fields })
const brief = (items: ReturnType<typeof item>[]) => itemTableRows(items).map((r) => [r.key, r.variationName, r.price, r.cost, r.margin])

test('a single product is one row, even with variations left from before', () => {
  const variations = [{ id: 'v1', name: 'Chica', price: 5, isActive: true }]
  assert.deepEqual(brief([item({ variations })]), [['i1', null, 20, 12, 8]])
  assert.equal(itemTableRows([item({ soldByWeight: true })])[0].perKg, true)
})

test('a product with variations is a row per active one, with its own data or the product\'s', () => {
  const variations = [
    { id: 'v1', name: 'Chica', price: 15, cost: 5, isActive: true, photoId: 'own' },
    { id: 'v2', name: 'Grande', price: 30, cost: null, isActive: true },
    { id: 'v3', name: 'Vieja', price: 1, isActive: false }
  ]
  const shirt = item({ productType: 'VARIATION', photoId: 'shared', variations })
  assert.deepEqual(brief([shirt]), [
    ['v1', 'Chica', 15, 5, 10],
    ['v2', 'Grande', 30, 12, 18]
  ])
  assert.deepEqual(itemTableRows([shirt]).map((r) => [r.itemId, r.variationId, r.photoId]), [
    ['i1', 'v1', 'own'],
    ['i1', 'v2', 'shared']
  ])
})

test('without a fixed price or a cost there is no margin', () => {
  assert.deepEqual(brief([item({ variablePrice: true })]), [['i1', null, null, 12, null]])
  assert.deepEqual(brief([item({ cost: null })]), [['i1', null, 20, null, null]])
})
