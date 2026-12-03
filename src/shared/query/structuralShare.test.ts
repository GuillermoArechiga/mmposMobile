/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { replaceEqualDeep } from './structuralShare.ts'

test('an identical answer returns the previous object itself (nothing redraws)', () => {
  const prev = { page: 1, groups: [{ id: 'g', orders: [{ id: 'a', total: 5 }] }] }
  const next = JSON.parse(JSON.stringify(prev))
  assert.equal(replaceEqualDeep(prev, next), prev)
})

test('one change keeps every untouched part by reference', () => {
  const prev = { items: [{ id: 'a', price: 1 }, { id: 'b', price: 2 }], total: 2 }
  const next = { items: [{ id: 'a', price: 1 }, { id: 'b', price: 3 }], total: 2 }
  const out = replaceEqualDeep(prev, next)
  assert.notEqual(out, prev)
  assert.equal(out.items[0], prev.items[0])
  assert.notEqual(out.items[1], prev.items[1])
  assert.deepEqual(out, next)
})

test('added, removed and renamed keys or items are changes', () => {
  assert.deepEqual(replaceEqualDeep([1, 2], [1, 2, 3]), [1, 2, 3])
  const a = [{ id: 1 }]
  assert.deepEqual(replaceEqualDeep(a, [{ id: 1 }, { id: 2 }]), [{ id: 1 }, { id: 2 }])
  assert.deepEqual(replaceEqualDeep([1, 2, 3], [1, 2]), [1, 2])
  assert.deepEqual(replaceEqualDeep({ a: 1, b: 2 }, { a: 1, c: 2 }), { a: 1, c: 2 })
  assert.deepEqual(replaceEqualDeep({ a: 1 }, { a: 1, b: undefined }), { a: 1, b: undefined })
})

test('primitives, nulls and type changes simply take the new value', () => {
  assert.equal(replaceEqualDeep(1, 2), 2)
  assert.equal(replaceEqualDeep(null, 'x'), 'x')
  assert.deepEqual(replaceEqualDeep({ a: [1] }, { a: { 0: 1 } }), { a: { 0: 1 } })
  assert.equal(replaceEqualDeep(null, null), null)
})
