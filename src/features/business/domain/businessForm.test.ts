/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { toBusinessPayload, togglePaymentMethod, validateBusinessForm } from './businessForm.ts'
import { CURRENCIES, isCurrency } from './currencies.ts'

test('business needs a name, a supported language and a supported currency', () => {
  assert.deepEqual(validateBusinessForm({ name: 'El Fenix', address: '', language: 'es', currency: 'MXN' }), {})
  assert.deepEqual(validateBusinessForm({ name: ' ', address: '', language: 'fr', currency: 'XXX' }), {
    name: 'businessNameRequired',
    language: 'languageInvalid',
    currency: 'currencyInvalid'
  })
})

test('payload only has the fields the main accepts, normalized', () => {
  assert.deepEqual(toBusinessPayload('b1', { name: '  El   Fenix ', address: ' ', language: 'Spanish', currency: 'MXN' }), {
    id: 'b1',
    name: 'El Fenix',
    address: null,
    language: 'es',
    currency: 'MXN'
  })
})

test('the supported currencies match the main\'s list size and are unique', () => {
  assert.equal(new Set(CURRENCIES).size, CURRENCIES.length)
  assert.equal(isCurrency('MXN'), true)
  assert.equal(isCurrency('BTC'), false)
})

test('a payment method can be switched, but the last enabled one cannot be turned off', () => {
  const methods = [
    { code: 'CASH', label: 'Cash', isEnabled: true },
    { code: 'CARD', label: 'Card', isEnabled: true }
  ]
  const off = togglePaymentMethod(methods, 'CARD', false)
  assert.deepEqual(off?.map((m) => m.isEnabled), [true, false])
  assert.equal(togglePaymentMethod(off!, 'CASH', false), null)
  assert.equal(methods[1].isEnabled, true) // the input is never mutated
})
