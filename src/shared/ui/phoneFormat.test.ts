/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { formatNational, maxDigits } from './phoneFormat.ts'

test('numbers are spaced as they are typed', () => {
  assert.equal(formatNational(''), '')
  assert.equal(formatNational('833'), '833')
  assert.equal(formatNational('8331'), '833 1')
  assert.equal(formatNational('8331234567'), '833 123 4567')
  assert.equal(formatNational('22223333'), '2222 3333')
  assert.equal(formatNational('833-123'), '833 123')
})

test('Mexico and the US are 10 digits; others up to 15', () => {
  assert.equal(maxDigits('+52'), 10)
  assert.equal(maxDigits('+1'), 10)
  assert.equal(maxDigits('+34'), 15)
})
