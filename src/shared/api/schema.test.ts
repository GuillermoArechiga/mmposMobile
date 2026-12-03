/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { z } from 'zod'
import { flag, list, nullableNum, num, optStr, page, str } from './schema.ts'

test('numbers: missing, null and junk become 0; numeric strings are accepted', () => {
  const schema = z.object({ n: num })
  assert.equal(schema.parse({ n: 5 }).n, 5)
  assert.equal(schema.parse({ n: '5.5' }).n, 5.5)
  assert.equal(schema.parse({ n: null }).n, 0)
  assert.equal(schema.parse({}).n, 0)
  assert.equal(schema.parse({ n: 'abc' }).n, 0)
})

test('nullable numbers keep "no value" distinct from zero', () => {
  const schema = z.object({ n: nullableNum })
  assert.equal(schema.parse({ n: null }).n, null)
  assert.equal(schema.parse({}).n, null)
  assert.equal(schema.parse({ n: 0 }).n, 0)
  assert.equal(schema.parse({ n: '' }).n, null)
})

test('the POS stores booleans as 0/1: every spelling reads as a boolean', () => {
  const schema = z.object({ f: flag })
  for (const yes of [true, 1, '1', 'true']) assert.equal(schema.parse({ f: yes }).f, true, String(yes))
  for (const no of [false, 0, '0', null, undefined, 'no']) assert.equal(schema.parse({ f: no }).f, false, String(no))
})

test('strings and lists tolerate null and absence', () => {
  const schema = z.object({ s: str, o: optStr, l: list(z.string()) })
  assert.deepEqual(schema.parse({}), { s: '', o: null, l: [] })
  assert.deepEqual(schema.parse({ s: 'a', o: '', l: ['x'] }), { s: 'a', o: null, l: ['x'] })
})

test('a paged envelope defaults its counters', () => {
  const parsed = page(z.object({ id: z.string() })).parse({ items: [{ id: 'a' }] })
  assert.deepEqual(parsed, { items: [{ id: 'a' }], total: 0, page: 0, pageSize: 0, totalPages: 0 })
})
