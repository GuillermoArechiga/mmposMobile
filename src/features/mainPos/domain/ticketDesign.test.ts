/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { kindsFor, sectionsFor, TICKET_KINDS } from './ticketDesign.ts'

test('each kind of till designs its own tickets, and a shop is never asked about tables', () => {
  assert.deepEqual(kindsFor('RETAIL'), ['product', 'final', 'shift_close'])
  assert.ok(!kindsFor('RESTAURANT').includes('product'))
  const toggles = (posType: 'RETAIL' | 'RESTAURANT') => TICKET_KINDS.flatMap((kind) => sectionsFor(kind, posType).flatMap((section) => section.toggles))
  assert.ok(!toggles('RETAIL').includes('showTableName'))
  assert.ok(toggles('RESTAURANT').includes('showTableName'))
})

test('a product label only has its header; the others end with their footer', () => {
  assert.deepEqual(sectionsFor('product', 'RETAIL'), [{ id: 'header', toggles: [] }])
  for (const kind of kindsFor('RESTAURANT')) assert.equal(sectionsFor(kind, 'RESTAURANT').at(-1)?.id, 'footer')
})
