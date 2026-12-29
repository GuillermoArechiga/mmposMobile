/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { favoriteLocation, parseFavorites, sectionLocation } from './sectionLocation.ts'

const base = { locations: [{ id: 'a' }, { id: 'b' }], own: null, chosen: {}, favorites: {} }

test('each section keeps its own location and opens with its favorite', () => {
  const state = { ...base, favorites: { reports: 'a' }, chosen: { items: 'b' } }
  assert.deepEqual([sectionLocation(state, 'reports'), sectionLocation(state, 'items'), sectionLocation(state, 'inventory')], ['a', 'b', null])
})

test('choosing "all" wins over the favorite until the app opens again', () => {
  const state = { ...base, favorites: { reports: 'a' }, chosen: { reports: null } }
  assert.equal(sectionLocation(state, 'reports'), null)
  assert.equal(favoriteLocation(state, 'reports'), 'a')
})

test('a location that no longer exists counts as all; before the list arrives it is trusted', () => {
  const state = { ...base, favorites: { reports: 'gone' } }
  assert.equal(sectionLocation(state, 'reports'), null)
  assert.equal(sectionLocation({ ...state, locations: [] }, 'reports'), 'gone')
})

test('a main POS is always on its own location', () => {
  assert.equal(sectionLocation({ ...base, own: 'a', chosen: { reports: 'b' }, favorites: { reports: 'b' } }, 'reports'), 'a')
})

test('damaged saved favorites are ignored', () => {
  assert.deepEqual([parseFavorites(null), parseFavorites('{'), parseFavorites('null'), parseFavorites('{"reports":1,"items":"a","x":"b"}')], [{}, {}, {}, { items: 'a' }])
})
