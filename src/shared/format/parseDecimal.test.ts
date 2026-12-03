/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseDecimal } from './parseDecimal.ts'

test('accepts a decimal point or comma, trims spaces', () => {
  assert.equal(parseDecimal('35'), 35)
  assert.equal(parseDecimal(' 35.5 '), 35.5)
  assert.equal(parseDecimal('35,5'), 35.5)
  assert.equal(parseDecimal('0'), 0)
})

test('rejects anything that is not plainly a number (a typo is never saved as money)', () => {
  for (const bad of ['', ' ', 'abc', '1,000.50', '1e3', '.5', '5.', '--1', '1 2', '$5', '-3']) {
    assert.equal(parseDecimal(bad), null, bad)
  }
})

test('negatives only when asked', () => {
  assert.equal(parseDecimal('-3', { allowNegative: true }), -3)
  assert.equal(parseDecimal('-3'), null)
})
