/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { validateCategoryName } from './categoryName.ts'

const existing = [{ id: 'a', name: 'Bebidas' }, { id: 'b', name: 'Postres' }]

test('names are trimmed and squashed; empty is refused', () => {
  assert.deepEqual(validateCategoryName('  Platos   fuertes ', existing, null), { ok: true, name: 'Platos fuertes' })
  assert.deepEqual(validateCategoryName('   ', existing, null), { ok: false, error: 'categoryNameRequired' })
})

test('duplicates ignore case, but renaming a category to its own name is fine', () => {
  assert.deepEqual(validateCategoryName('bebidas', existing, null), { ok: false, error: 'categoryNameTaken' })
  assert.deepEqual(validateCategoryName('BEBIDAS', existing, 'a'), { ok: true, name: 'BEBIDAS' })
  assert.deepEqual(validateCategoryName('Bebidas', existing, 'b'), { ok: false, error: 'categoryNameTaken' })
})
