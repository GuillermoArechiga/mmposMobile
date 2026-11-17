/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { acceptScan, cleanCode, DUPLICATE_SUPPRESS_MS, NO_SCAN, normalizeScan } from './scanPolicy.ts'

test('the first code is accepted and remembered; the same code again right away is ignored', () => {
  const first = acceptScan(NO_SCAN, '7501055300075', 10_000)
  assert.equal(first.accept, true)
  assert.deepEqual(first.next, { code: '7501055300075', at: 10_000 })
  const repeat = acceptScan(first.next, '7501055300075', 10_000 + DUPLICATE_SUPPRESS_MS - 1)
  assert.equal(repeat.accept, false)
  assert.equal(repeat.next, first.next)
})

test('the same code is accepted again after the pause, and a different code at once', () => {
  const first = acceptScan(NO_SCAN, 'A1', 0).next
  assert.equal(acceptScan(first, 'A1', DUPLICATE_SUPPRESS_MS).accept, true)
  assert.equal(acceptScan(first, 'B2', 10).accept, true)
})

test('codes are cleaned of whitespace and control characters; an empty one is dropped', () => {
  assert.equal(cleanCode(' 123\n'), '123')
  assert.equal(cleanCode('12\u00003'), '123')
  assert.equal(acceptScan(NO_SCAN, '  \n', 0).accept, false)
  assert.equal(acceptScan(NO_SCAN, ' 123\n', 0).next.code, '123')
})

test('an iOS EAN-13 with a leading 0 is the 12-digit UPC-A the label prints; real EAN-13s are untouched', () => {
  assert.equal(normalizeScan('ean13', '0012345678905'), '012345678905')
  assert.equal(normalizeScan('upc_a', '012345678905'), '012345678905')
  assert.equal(normalizeScan('ean13', '7501055300075'), '7501055300075')
  assert.equal(normalizeScan('code128', '0123456789012'), '0123456789012')
  assert.equal(normalizeScan('ean13', ' 0012345678905\n'), '012345678905')
})
