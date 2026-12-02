/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mainItemSchema } from '../schemas.ts'
import { toMainEntries } from './mainEntries.ts'

// Rows as the main's SQLite answers them: 0/1 flags, nulls, many columns the app ignores.
const rows = [
  { id: 'a', name: 'Soda', isActive: 1, inventoryMode: 'ITEM', soldByWeight: 0, trackInventory: 1, barcode: '750', sku: null, categoryName: 'Drinks', variations: [], recipes: [], price: 25 },
  { id: 'b', name: 'Shirt', isActive: 1, inventoryMode: 'VARIATION', soldByWeight: 0, trackInventory: 0, categoryName: null, variations: [{ id: 'm', name: 'M', isActive: 1, barcode: '1' }, { id: 's', name: 'S', isActive: 0 }], recipes: [] },
  { id: 'c', name: 'Combo', isActive: 1, inventoryMode: 'ITEM', trackInventory: 0, variations: [], recipes: [{ ingredientId: 'a' }] }
]

test('the main’s products become one entry per sellable unit, with category and the inventory switch', () => {
  const entries = toMainEntries(rows.map((row) => mainItemSchema.parse(row)))
  assert.deepEqual(
    entries.map((e) => [e.key, e.categoryName, e.untracked, e.barcode]),
    [
      ['a', 'Drinks', false, '750'],
      ['b:m', null, true, '1']
    ]
  )
})
