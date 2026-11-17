/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { pickableLocations, showsPicker, showsSearch, effectiveLocationId } from './pickerFilter.ts'

const loc = (id: string, name: string, over: Partial<{ code: string | null; city: string | null; isActive: boolean }> = {}) => ({ id, name, code: null, city: null, isActive: true, ...over })

test('active locations sorted by name; a turned-off one stays only while it is selected', () => {
  const all = [loc('b', 'Norte'), loc('a', 'Centro'), loc('c', 'Vieja', { isActive: false })]
  assert.deepEqual(pickableLocations(all, null, '').map((l) => l.id), ['a', 'b'])
  assert.deepEqual(pickableLocations(all, 'c', '').map((l) => l.id), ['a', 'b', 'c'])
})

test('search ignores case and accents and also matches code and city', () => {
  const all = [loc('a', 'Monterrey Centro', { code: 'MTY1', city: 'Monterrey' }), loc('b', 'Guadalajara', { city: 'Zapopan' }), loc('c', 'Querétaro')]
  assert.deepEqual(pickableLocations(all, null, 'queretaro').map((l) => l.id), ['c'])
  assert.deepEqual(pickableLocations(all, null, 'mty').map((l) => l.id), ['a'])
  assert.deepEqual(pickableLocations(all, null, 'zapo').map((l) => l.id), ['b'])
})

test('the picker hides with one location; the search shows only for long lists', () => {
  assert.equal(showsPicker([{ isActive: true }]), false)
  assert.equal(showsPicker([{ isActive: true }, { isActive: false }]), false)
  assert.equal(showsPicker([{ isActive: true }, { isActive: true }]), true)
  assert.equal(showsSearch(6), false)
  assert.equal(showsSearch(7), true)
})

test('one-location screens use the chosen location, or the only active one; several and "All" means pick', () => {
  const one = [{ id: 'a', isActive: true }, { id: 'old', isActive: false }]
  const two = [{ id: 'a', isActive: true }, { id: 'b', isActive: true }]
  assert.equal(effectiveLocationId(one, null), 'a')
  assert.equal(effectiveLocationId(two, null), null)
  assert.equal(effectiveLocationId(two, 'b'), 'b')
  assert.equal(effectiveLocationId([], null), null)
})
