/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { emptyLocationForm, formFromLocation, toLocationInput, validateLocationForm } from './locationForm.ts'

test('a location needs a name; the code is optional', () => {
  assert.deepEqual(validateLocationForm(emptyLocationForm()), { name: 'errors.nameRequired' })
  assert.deepEqual(validateLocationForm({ name: '   ', code: 'X', country: '' }), { name: 'errors.nameRequired' })
  assert.deepEqual(validateLocationForm({ name: 'Centro', code: '', country: '' }), {})
})

test('input is trimmed and an empty code becomes null', () => {
  assert.deepEqual(toLocationInput({ name: '  Main   Branch ', code: ' ', country: '' }), { name: 'Main Branch', code: null, country: null })
  assert.deepEqual(toLocationInput({ name: 'Main', code: ' MAIN ', country: 'MX' }), { name: 'Main', code: 'MAIN', country: 'MX' })
})

test('editing starts from the stored values', () => {
  assert.deepEqual(formFromLocation({ name: 'Centro', code: null, country: 'Mexico' }), { name: 'Centro', code: '', country: 'Mexico' })
})
