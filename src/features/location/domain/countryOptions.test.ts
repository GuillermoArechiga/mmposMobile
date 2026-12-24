/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { countryCode, countryOptions } from './countryOptions.ts'

test('free text from the desktop becomes the code of the same country', () => {
  for (const value of ['MX', 'mx', 'Mexico', ' México ']) assert.equal(countryCode(value), 'MX')
  assert.equal(countryCode('Estados Unidos'), 'US')
  assert.equal(countryCode(''), '')
  assert.equal(countryCode('Atlantis'), 'Atlantis')
})

test('options are named in the app language and keep an unknown stored value', () => {
  assert.ok(countryOptions('es', '').some((o) => o.value === 'MX' && o.label === 'México'))
  assert.equal(countryOptions('en', 'Atlantis')[0].value, 'Atlantis')
})
