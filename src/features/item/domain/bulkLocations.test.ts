/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { addPending, currentLocationsHint, toggleId } from './bulkLocations.ts'

test('toggling adds, then removes, keeping the order of the rest', () => {
  assert.deepEqual(toggleId(['a', 'b'], 'c'), ['a', 'b', 'c'])
  assert.deepEqual(toggleId(['a', 'b', 'c'], 'b'), ['a', 'c'])
  assert.deepEqual(toggleId([], 'a'), ['a'])
})

test('an item is added to the pending list only once', () => {
  const list = [{ id: 'a' }]
  assert.equal(addPending(list, { id: 'a' }).length, 1)
  assert.equal(addPending(list, { id: 'b' }).length, 2)
  assert.equal(list.length, 1) // never mutated
})

test('no locations means "everywhere"', () => {
  assert.deepEqual(currentLocationsHint([]), { key: 'bulkLocationsCurrentlyEverywhere', count: 0 })
  assert.deepEqual(currentLocationsHint(['a', 'b']), { key: 'bulkLocationsCurrentlyCount', count: 2 })
})
