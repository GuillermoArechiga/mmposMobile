/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { pickLocationId } from './selectLocation.ts'

const locations = [{ id: 'a' }, { id: 'b' }, { id: 'c' }]

test('the location the manager last picked wins while it still exists', () => {
  assert.equal(pickLocationId(locations, 'b', 'c'), 'b')
})

test('a saved location that no longer exists falls back to the main device\'s own', () => {
  assert.equal(pickLocationId(locations, 'gone', 'c'), 'c')
})

test('then the first location; and none at all gives null', () => {
  assert.equal(pickLocationId(locations, null, 'gone'), 'a')
  assert.equal(pickLocationId([], 'a', 'b'), null)
})
