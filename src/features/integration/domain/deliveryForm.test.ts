/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { emptyDeliveryForm, platformLabel, PLATFORMS, toCreateInput, toUpdateInput, validateDeliveryForm, webhookUrl } from './deliveryForm.ts'

test('only Rappi is available; unknown platforms show their code', () => {
  assert.deepEqual(PLATFORMS.filter((p) => p.available).map((p) => p.value), ['RAPPI'])
  assert.equal(platformLabel('UBER_EATS'), 'Uber Eats')
  assert.equal(platformLabel('X'), 'X')
})

test('the webhook URL is on the API host, not under /graphql', () => {
  assert.equal(webhookUrl('https://mmpos.novacoders.cc/', 'RAPPI'), 'https://mmpos.novacoders.cc/webhooks/rappi/orders')
  assert.equal(webhookUrl('http://x:4100', 'NOPE'), 'http://x:4100')
})

test('create needs a location and a store id; edit only the store id', () => {
  assert.deepEqual(validateDeliveryForm(emptyDeliveryForm(), 'create'), { locationId: 'errors.locationRequired', externalStoreId: 'errors.storeIdRequired' })
  assert.deepEqual(validateDeliveryForm({ ...emptyDeliveryForm(), externalStoreId: '1' }, 'edit'), {})
})

test('create input: blank credentials travel as null', () => {
  assert.deepEqual(toCreateInput({ ...emptyDeliveryForm(), locationId: 'l', externalStoreId: ' 100 ', clientId: '', clientSecret: 's' }, 'RAPPI', 'b'), { businessId: 'b', locationId: 'l', platform: 'RAPPI', externalStoreId: '100', credentials: { clientId: null, clientSecret: 's' } })
})

test('update input: only retyped credential fields are sent, none at all when both are blank', () => {
  const base = { ...emptyDeliveryForm(), externalStoreId: '100' }
  assert.deepEqual(toUpdateInput('c', base), { id: 'c', externalStoreId: '100' })
  assert.deepEqual(toUpdateInput('c', { ...base, clientSecret: 'new' }), { id: 'c', externalStoreId: '100', credentials: { clientSecret: 'new' } })
  assert.deepEqual(toUpdateInput('c', { ...base, clientId: 'a', clientSecret: 'b' }).credentials, { clientId: 'a', clientSecret: 'b' })
})

test("Rappi's webhook secret is sent only when typed", () => {
  const typed = { ...emptyDeliveryForm(), externalStoreId: '100', webhookSecret: ' one, two ' }
  assert.equal(toUpdateInput('c', typed).webhookSecret, 'one, two')
  assert.equal(toCreateInput(typed, 'RAPPI', 'b').webhookSecret, 'one, two')
  assert.equal('webhookSecret' in toUpdateInput('c', emptyDeliveryForm()), false)
})
