/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { KNOWN_STATUSES, matchesFilter, shortOrderId, statusLabelKey, statusTone } from './orderStatus.ts'
import { resources } from '../../../i18n/resources.ts'

test('filters group the POS statuses the way people talk about them', () => {
  assert.equal(matchesFilter('PAID', 'paid'), true)
  assert.equal(matchesFilter('COMPLETED', 'paid'), true)
  assert.equal(matchesFilter('CANCELED', 'canceled'), true)
  assert.equal(matchesFilter('SERVED', 'open'), true)
  assert.equal(matchesFilter('BILLING', 'open'), true)
  assert.equal(matchesFilter('PAID', 'open'), false)
  assert.equal(matchesFilter('CANCELED', 'paid'), false)
  assert.equal(matchesFilter('ANYTHING', 'all'), true)
})

test('tones: paid is success, canceled error, open warning, unknown neutral', () => {
  assert.equal(statusTone('PAID'), 'success')
  assert.equal(statusTone('CANCELED'), 'error')
  assert.equal(statusTone('IN_PROGRESS'), 'warning')
  assert.equal(statusTone('NEW_STATUS'), 'neutral')
})

test('every known status has a translation; an unknown one falls back to its raw code', () => {
  for (const status of KNOWN_STATUSES) {
    const key = statusLabelKey(status)
    assert.ok(key, status)
    for (const lang of ['es', 'en'] as const) {
      assert.ok((resources[lang].orders.status as Record<string, string>)[status], `${lang} ${status}`)
    }
  }
  assert.equal(statusLabelKey('SOMETHING_NEW'), null)
})

test('order numbers are the last six characters of the id, upper-cased', () => {
  assert.equal(shortOrderId('2b798a26-041a-4eed-82e5-b323aa8d2641'), '8D2641')
  assert.equal(shortOrderId('abc'), 'ABC')
})
