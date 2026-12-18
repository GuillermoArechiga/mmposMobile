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
