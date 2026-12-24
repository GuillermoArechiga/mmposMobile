/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { findDuplicate } from './duplicates.ts'

const off = { id: 'off', name: 'Choco Roles Piña', isActive: false, barcode: null, variations: [{ barcode: '75002275' }] }
const deleted = { id: 'deleted', name: 'Maverick', isActive: false, barcode: '123', deletedAt: '2026-09-17', variations: [] }
const items = [off, deleted]

test('nothing matching is not a duplicate', () => {
  assert.equal(findDuplicate(items, { name: 'Gansito', barcode: '999', sku: '' }), null)
})

test('a turned off product holds its name, in any case', () => {
  assert.deepEqual(findDuplicate(items, { name: ' choco roles piña ' }), { item: off, field: 'name' })
})

test('a variation barcode leads to the product that owns it', () => {
  assert.deepEqual(findDuplicate(items, { name: 'Otro', variations: [{ barcode: '75002275' }] }), { item: off, field: 'barcode' })
  assert.deepEqual(findDuplicate(items, { name: 'Otro', barcode: '75002275' }), { item: off, field: 'barcode' })
})

test('a deleted product keeps its name (the server does) but frees its codes', () => {
  assert.equal(findDuplicate(items, { name: 'maverick' })?.field, 'name')
  assert.equal(findDuplicate(items, { name: 'Otro', barcode: '123' }), null)
})

import { findCodeConflicts } from './duplicates.ts'

const catalog = [
  { id: 'a', name: 'Shirt', sku: 'SH-1', barcode: '111', variations: [{ id: 'a1', name: 'Large', sku: 'SH-L', barcode: '222' }] },
  { id: 'b', name: 'Gone', barcode: '333', deletedAt: '2026-01-01', variations: [] },
  { id: 'c', name: 'Archived', archivedAt: '2026-01-01', variations: [{ id: 'c1', name: 'Old', barcode: '444' }] }
]

test('a code held by a product or by a variation is reported with the owner', () => {
  assert.deepEqual(findCodeConflicts(catalog, { barcode: '111' }), { barcode: 'Shirt' })
  assert.deepEqual(findCodeConflicts(catalog, { barcode: '222', sku: ' sh-1 ' }), { barcode: 'Shirt · Large', sku: 'Shirt' })
})

test('deleted products and archived products\' variations free their codes', () => {
  assert.deepEqual(findCodeConflicts(catalog, { barcode: '333' }), {})
  assert.deepEqual(findCodeConflicts(catalog, { barcode: '444' }), {})
})

test('a product\'s own codes do not clash with its own variations, nor a variation with itself', () => {
  assert.deepEqual(findCodeConflicts(catalog, { barcode: '111' }, { itemId: 'a' }), {})
  assert.deepEqual(findCodeConflicts(catalog, { barcode: '222' }, { itemId: 'a', variationId: 'a1' }), {})
  assert.deepEqual(findCodeConflicts(catalog, { barcode: '222' }, { itemId: 'a' }), { barcode: 'Shirt · Large' })
})

test('codes held by siblings that are not saved yet are reported too', () => {
  assert.deepEqual(findCodeConflicts([], { barcode: '9' }, { others: [{ name: 'Small', barcode: '9' }] }), { barcode: 'Small' })
  assert.deepEqual(findCodeConflicts([], { barcode: '' }, { others: [{ name: 'Small', barcode: '' }] }), {})
})
