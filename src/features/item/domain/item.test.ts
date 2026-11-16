/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { getActiveVariations, isVariationProduct, priceRange } from './itemType.ts'
import { emptyItemForm, formFromItem, toCreatePayload, toUpdatePayload, toVariationPayload, validateItemForm, validateVariationForm, withFlag } from './itemForm.ts'

test('the product type is an explicit choice; old items fall back to "has active variations"', () => {
  assert.equal(isVariationProduct({ productType: 'VARIATION' }), true)
  assert.equal(isVariationProduct({ productType: 'SINGLE', variations: [{ isActive: true }] }), false)
  assert.equal(isVariationProduct({ productType: null, variations: [{ isActive: true }] }), true)
  assert.equal(isVariationProduct({ productType: null, variations: [{ isActive: false }] }), false)
  assert.equal(isVariationProduct({}), false)
})

test('a SINGLE product ignores its inert variations; a VARIATION one counts only active ones', () => {
  const variations = [{ isActive: true, price: 10 }, { isActive: false, price: 99 }, { isActive: true, price: 30 }]
  assert.deepEqual(getActiveVariations({ productType: 'SINGLE', variations }), [])
  assert.equal(getActiveVariations({ productType: 'VARIATION', variations }).length, 2)
  assert.deepEqual(priceRange({ productType: 'VARIATION', variations }), { min: 10, max: 30 })
  assert.equal(priceRange({ productType: 'SINGLE', variations }), null)
})

test('variable price and sold-by-weight exclude each other', () => {
  const base = { ...emptyItemForm(), price: '35', soldByWeight: true }
  const variable = withFlag(base, 'variablePrice', true)
  assert.equal(variable.soldByWeight, false)
  assert.equal(variable.price, '0')
  const weight = withFlag({ ...emptyItemForm(), variablePrice: true }, 'soldByWeight', true)
  assert.equal(weight.variablePrice, false)
  assert.equal(withFlag(weight, 'soldByWeight', false).soldByWeight, false)
})

test('a name is always needed; a price unless it is typed at the till or set per variation', () => {
  assert.deepEqual(validateItemForm(emptyItemForm(), { priceRequired: true }), { name: 'errors.nameRequired', price: 'errors.priceRequired' })
  assert.deepEqual(validateItemForm(emptyItemForm(), { priceRequired: false }), { name: 'errors.nameRequired' })
  assert.deepEqual(validateItemForm({ ...emptyItemForm(), name: 'Café', price: '35,50', cost: 'x' }, { priceRequired: true }), { cost: 'variations.costInvalid' })
})

test('create payload: trimmed, numeric, SINGLE; cost optional', () => {
  assert.deepEqual(toCreatePayload({ ...emptyItemForm(), name: ' Café ', price: '35,5', cost: '', sku: ' ', barcode: '75', categoryId: 'c1', trackInventory: true }), {
    name: 'Café', categoryId: 'c1', price: 35.5, cost: null, sku: null, barcode: '75', trackInventory: true, productType: 'SINGLE', variablePrice: false, soldByWeight: false
  })
})

test('update payload never carries cost or productType; a variation product saves price 0', () => {
  const values = { ...emptyItemForm(), name: 'Playera', price: '99', cost: '40' }
  const single = toUpdatePayload('i1', values, { variation: false })
  assert.equal(single.price, 99)
  assert.equal('cost' in single, false)
  assert.equal('productType' in single, false)
  assert.equal(toUpdatePayload('i1', values, { variation: true }).price, 0)
})

test('editing starts from the stored values (a variable-price item shows an empty price)', () => {
  const form = formFromItem({ name: 'Té', categoryId: null, price: 0, cost: null, sku: null, barcode: null, trackInventory: false, variablePrice: true, soldByWeight: false })
  assert.equal(form.price, '')
  assert.equal(form.cost, '')
})

test('variations need a name and a price; cost is optional; payload carries the item id only on create', () => {
  assert.deepEqual(validateVariationForm({ name: '', price: '', cost: '', sku: '', barcode: '' }), { name: 'variations.nameRequired', price: 'form.invalidPrice' })
  assert.deepEqual(validateVariationForm({ name: 'Grande', price: '45', cost: '', sku: '', barcode: '' }), {})
  assert.deepEqual(toVariationPayload({ name: ' Grande ', price: '45', cost: '20', sku: '', barcode: '' }, 'i1'), { itemId: 'i1', name: 'Grande', price: 45, cost: 20, sku: null, barcode: null })
  assert.equal('itemId' in toVariationPayload({ name: 'x', price: '1', cost: '', sku: '', barcode: '' }), false)
})
