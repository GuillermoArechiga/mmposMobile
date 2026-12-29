/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { getActiveVariations, isVariationProduct, priceRange } from './itemType.ts'
import { costChange, costToConfirm, emptyItemForm, emptyStock, formFromItem, isDuplicateIngredient, parseStock, toCreatePayload, toggleLocation, toUpdatePayload, validModifier, toVariationPayload, validateItemForm, validateVariationForm, withFlag } from './itemForm.ts'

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
    name: 'Café', categoryId: 'c1', price: 35.5, cost: null, sku: null, barcode: '75', trackInventory: true, productType: 'SINGLE', variablePrice: false, soldByWeight: false, locationIds: []
  })
})

test('a new variation product carries no price, cost, codes or till pricing of its own', () => {
  const p = toCreatePayload({ ...emptyItemForm(), name: 'Playera', price: '99', cost: '40', sku: 'S1', variablePrice: true, locationIds: ['l1'] }, 'VARIATION')
  assert.equal(p.productType, 'VARIATION')
  assert.equal(p.price, 0)
  assert.equal(p.cost, null)
  assert.equal(p.sku, null)
  assert.equal(p.variablePrice, false)
  assert.deepEqual(p.locationIds, ['l1'])
})

test('update payload never carries cost or productType; a variation product keeps its stored price', () => {
  const values = { ...emptyItemForm(), name: 'Playera', price: '99', cost: '40' }
  const single = toUpdatePayload('i1', values, { variation: false })
  assert.equal(single.price, 99)
  assert.equal('cost' in single, false)
  assert.equal('productType' in single, false)
  assert.equal('price' in toUpdatePayload('i1', values, { variation: true }), false)
  assert.deepEqual(toUpdatePayload('i1', { ...values, locationIds: ['a'] }, { variation: false }).locationIds, ['a'])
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

test('locations toggle on and off; none means every location', () => {
  assert.deepEqual(toggleLocation([], 'a'), ['a'])
  assert.deepEqual(toggleLocation(['a', 'b'], 'a'), ['b'])
})

test('starting stock: blank quantity is 0, blank min/max are null, typos are rejected', () => {
  assert.deepEqual(parseStock(emptyStock()), { quantity: 0, minStock: null, maxStock: null })
  assert.deepEqual(parseStock({ quantity: '12,5', minStock: '2', maxStock: '' }), { quantity: 12.5, minStock: 2, maxStock: null })
  assert.equal(parseStock({ quantity: 'x', minStock: '', maxStock: '' }), null)
  assert.equal(parseStock({ quantity: '1', minStock: '-1', maxStock: '' }), null)
})

test('a cost change is confirmable only when it is a new number ≥ 0 (rounded to cents)', () => {
  assert.equal(costToConfirm('30', 30), null)
  assert.equal(costToConfirm('', 30), null)
  assert.equal(costToConfirm('-1', 30), null)
  assert.equal(costToConfirm('31.456', 30), 31.46)
  assert.equal(costToConfirm('5', null), 5)
})

test('cost history: previous → current for the product never picks up a variation entry', () => {
  const history = [
    { variationId: 'v1', cost: 12, previousCost: 10 },
    { variationId: null, cost: 30, previousCost: 25 }
  ]
  assert.deepEqual(costChange(history, null, 30), { previous: 25, current: 30 })
  assert.deepEqual(costChange(history, 'v1', 12), { previous: 10, current: 12 })
  assert.deepEqual(costChange([], null, 7), { previous: null, current: 7 })
})

test('the printer of a product is only sent by a main POS', () => {
  const values = { ...emptyItemForm(), name: 'Taco', price: '20', printerId: 'p1' }
  assert.equal('printerId' in toCreatePayload(values), false)
  assert.equal('printerId' in toUpdatePayload('i1', values, { variation: false }), false)
  assert.equal(toCreatePayload(values, 'SINGLE', { printer: true }).printerId, 'p1')
  assert.equal(toUpdatePayload('i1', { ...values, printerId: null }, { variation: false, printer: true }).printerId, null)
})

test('recipes reject the same ingredient + variation twice', () => {
  const rows = [{ ingredientId: 'i1', ingredientVariationId: null }, { ingredientId: 'i2', ingredientVariationId: 'v1' }]
  assert.equal(isDuplicateIngredient(rows, 'i1', null), true)
  assert.equal(isDuplicateIngredient(rows, 'i2', 'v2'), false)
})

test('a modifier needs a name and a real price (empty is not 0)', () => {
  assert.equal(validModifier('Extra queso', '15'), true)
  assert.equal(validModifier('Extra queso', ''), false)
  assert.equal(validModifier(' ', '5'), false)
})
