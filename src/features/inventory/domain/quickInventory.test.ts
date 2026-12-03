/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseCost, planQuickSave, previewDelta, quickAmount, resolveScannedEntry, startingAmount } from './quickInventory.ts'
import { entryTitle, restockEntries, type RestockEntry } from './restock.ts'

const entry = (over: Partial<RestockEntry>): RestockEntry => ({ key: 'k', itemId: 'i', variationId: null, itemName: 'Café', variationName: null, categoryName: null, soldByWeight: false, barcode: null, sku: null, ...over })

test('a scanned code picks the entry whose own barcode or SKU matches, even with siblings in the results', () => {
  const entries = [entry({ key: 'a', variationId: 'v1', variationName: 'S', barcode: '111' }), entry({ key: 'b', variationId: 'v2', variationName: 'M', barcode: '222' }), entry({ key: 'c', variationId: 'v3', variationName: 'L', sku: 'SKU-L' })]
  assert.equal(resolveScannedEntry('222', entries)?.key, 'b')
  assert.equal(resolveScannedEntry('SKU-L', entries)?.key, 'c')
})

test('no exact match: a single result still wins, otherwise the person picks; nothing found is null', () => {
  assert.equal(resolveScannedEntry('999', [entry({ key: 'only', barcode: '123' })])?.key, 'only')
  assert.equal(resolveScannedEntry('999', [entry({ key: 'a', barcode: '1' }), entry({ key: 'b', barcode: '2' })]), null)
  assert.equal(resolveScannedEntry('999', []), null)
  assert.equal(resolveScannedEntry('1', [entry({ key: 'a', barcode: '1' }), entry({ key: 'b', barcode: '1' })]), null)
})

test('restock entries carry the barcode and SKU of the item or of each variation', () => {
  const entries = restockEntries([
    { id: 'a', name: 'Plain', isActive: true, barcode: '100', sku: 'P', variations: [], recipes: [] },
    { id: 'b', name: 'Shirt', isActive: true, inventoryMode: 'VARIATION', barcode: 'ignored', variations: [{ id: 'v1', name: 'S', barcode: '200', sku: 'SH-S' }], recipes: [] }
  ])
  assert.deepEqual(entries.map((e) => [e.barcode, e.sku]), [['100', 'P'], ['200', 'SH-S']])
  assert.equal(entryTitle(entries[1]), 'Shirt · S')
  assert.equal(entryTitle(entries[0]), 'Plain')
})

test('adjust starts from the current count (in the chosen unit for weighed items), add starts blank', () => {
  assert.equal(startingAmount('add', 12, false, 'kg'), '')
  assert.equal(startingAmount('adjust', 12, false, 'kg'), '12')
  assert.equal(startingAmount('adjust', 0.25, true, 'g'), '250')
  assert.equal(startingAmount('adjust', 0.25, true, 'kg'), '0.25')
  assert.equal(startingAmount('adjust', null, false, 'kg'), '')
})

test('amounts are read in the stored unit; empty or junk is NaN; costs ignore empty, junk and negatives', () => {
  assert.equal(quickAmount('500', true, 'g'), 0.5)
  assert.equal(quickAmount('2', false, 'kg'), 2)
  assert.ok(Number.isNaN(quickAmount('  ', false, 'kg')))
  assert.ok(Number.isNaN(quickAmount('abc', false, 'kg')))
  assert.equal(parseCost('12.5'), 12.5)
  assert.equal(parseCost('0'), 0)
  assert.equal(parseCost(''), null)
  assert.equal(parseCost('-1'), null)
  assert.equal(parseCost('x'), null)
})

test('saving: add restocks; adjust sets the total by the difference, starts untracked stock, or does nothing', () => {
  assert.deepEqual(planQuickSave({ mode: 'add', amount: 5, current: 10 }), { kind: 'restock', quantity: 5 })
  assert.deepEqual(planQuickSave({ mode: 'add', amount: 5, current: null }), { kind: 'restock', quantity: 5 })
  assert.deepEqual(planQuickSave({ mode: 'add', amount: 0, current: 10 }), { kind: 'invalid' })
  assert.deepEqual(planQuickSave({ mode: 'adjust', amount: 7, current: 10 }), { kind: 'adjust', quantity: -3 })
  assert.deepEqual(planQuickSave({ mode: 'adjust', amount: 12.5, current: 10 }), { kind: 'adjust', quantity: 2.5 })
  assert.deepEqual(planQuickSave({ mode: 'adjust', amount: 10, current: 10 }), { kind: 'none' })
  assert.deepEqual(planQuickSave({ mode: 'adjust', amount: 4, current: null }), { kind: 'init', quantity: 4 })
  assert.deepEqual(planQuickSave({ mode: 'adjust', amount: 0, current: 10 }), { kind: 'adjust', quantity: -10 })
  assert.deepEqual(planQuickSave({ mode: 'adjust', amount: -1, current: 10 }), { kind: 'invalid' })
  assert.deepEqual(planQuickSave({ mode: 'adjust', amount: Number.NaN, current: 10 }), { kind: 'invalid' })
})

test('the preview shows the change a save would cause', () => {
  assert.equal(previewDelta({ mode: 'add', amount: 3, current: 1 }), 3)
  assert.equal(previewDelta({ mode: 'adjust', amount: 4, current: 10 }), -6)
  assert.equal(previewDelta({ mode: 'adjust', amount: 10, current: 10 }), null)
  assert.equal(previewDelta({ mode: 'adjust', amount: 4, current: null }), 4)
  assert.equal(previewDelta({ mode: 'add', amount: Number.NaN, current: 1 }), null)
})
