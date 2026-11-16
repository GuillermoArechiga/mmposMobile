/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { emptyProductForm, formFromProduct, toProductPayload, validateProductForm } from './productForm.ts'

const filled = { ...emptyProductForm(), name: '  Café  ', price: '35,50', cost: '12', sku: ' CAF ', barcode: '75', categoryId: 'c1', trackInventory: true }

test('a name and a valid price are required; cost is optional but must be a number if given', () => {
  assert.deepEqual(validateProductForm(emptyProductForm(), { pricing: true }), { name: 'nameRequired', price: 'priceInvalid' })
  assert.deepEqual(validateProductForm(filled, { pricing: true }), {})
  assert.deepEqual(validateProductForm({ ...filled, cost: 'abc' }, { pricing: true }), { cost: 'costInvalid' })
  assert.deepEqual(validateProductForm({ ...filled, cost: '' }, { pricing: true }), {})
})

test('a product with variations only needs a name (price lives on the variations)', () => {
  assert.deepEqual(validateProductForm({ ...emptyProductForm(), name: 'Playera' }, { pricing: false }), {})
})

test('create payload: trimmed text, numbers, 0/1 flags, SINGLE type', () => {
  assert.deepEqual(toProductPayload(filled, { pricing: true }), {
    name: 'Café',
    categoryId: 'c1',
    isActive: 1,
    price: 35.5,
    cost: 12,
    sku: 'CAF',
    barcode: '75',
    trackInventory: 1,
    soldByWeight: 0,
    productType: 'SINGLE'
  })
})

test('update payload carries the id and no productType (the main never lets an edit change it)', () => {
  const payload = toProductPayload({ ...filled, cost: '', sku: '' }, { id: 'p1', pricing: true })
  assert.equal(payload.id, 'p1')
  assert.equal('productType' in payload, false)
  assert.equal(payload.cost, null)
  assert.equal(payload.sku, null)
})

test('editing a product with variations never sends price, cost, stock or code fields', () => {
  const payload = toProductPayload(filled, { id: 'p1', pricing: false })
  assert.deepEqual(Object.keys(payload).sort(), ['categoryId', 'id', 'isActive', 'name'])
})

test('the form is filled from an existing product (null cost and codes become empty text)', () => {
  const form = formFromProduct({ name: 'Té', categoryId: null, price: 20, cost: null, sku: null, barcode: null, isActive: false, trackInventory: false, soldByWeight: true })
  assert.deepEqual(form, { name: 'Té', categoryId: null, price: '20', cost: '', sku: '', barcode: '', isActive: false, trackInventory: false, soldByWeight: true })
})
