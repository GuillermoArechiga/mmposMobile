/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { folioLevel, LOW_FOLIOS } from './folios.ts'

test('warns when few invoices are left, and never about an unknown balance', () => {
  assert.equal(folioLevel(null), 'ok')
  assert.equal(folioLevel(LOW_FOLIOS + 1), 'ok')
  assert.equal(folioLevel(LOW_FOLIOS), 'low')
  assert.equal(folioLevel(0), 'empty')
})
