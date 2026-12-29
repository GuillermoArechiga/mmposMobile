/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ALL_CATEGORIES, categoryCounts, filterItems, NO_CATEGORY, statusCounts, isSoldAt } from './itemFilters.ts'

const items = [
  { id: 'a', isActive: true, categoryId: 'drinks' },
  { id: 'b', isActive: true, categoryId: 'food' },
  { id: 'c', isActive: false, categoryId: 'drinks' },
  { id: 'd', isActive: true, categoryId: null }
]

test('products filter by status and category; "no category" is its own choice', () => {
  const ids = (status: 'active' | 'off', categoryId: string) => filterItems(items, { status, categoryId }).map((i) => i.id)
  assert.deepEqual(ids('active', ALL_CATEGORIES), ['a', 'b', 'd'])
  assert.deepEqual(ids('active', 'drinks'), ['a'])
  assert.deepEqual(ids('off', 'drinks'), ['c'])
  assert.deepEqual(ids('active', NO_CATEGORY), ['d'])
})

test('each picker counts what it would show given the other filter', () => {
  assert.deepEqual(statusCounts(items, ALL_CATEGORIES), { active: 3, off: 1 })
  assert.deepEqual(statusCounts(items, 'drinks'), { active: 1, off: 1 })
  const active = categoryCounts(items, 'active')
  assert.deepEqual([active[ALL_CATEGORIES], active.drinks, active.food, active[NO_CATEGORY]], [3, 1, 1, 1])
  assert.equal(categoryCounts(items, 'off').food, undefined)
})

test('a location sells its own products and the ones of every location', () => {
  const sold = (locationIds: string[], locationId: string | null) => isSoldAt({ locationIds }, locationId)
  assert.deepEqual([sold([], 'a'), sold(['a'], 'a'), sold(['b'], 'a'), sold(['b'], null)], [true, true, false, true])
})
