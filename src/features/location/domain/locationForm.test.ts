/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { emptyLocationForm, formFromLocation, toLocationInput, validateLocationForm } from './locationForm.ts'

test('a location needs a name; the code is optional', () => {
  assert.deepEqual(validateLocationForm(emptyLocationForm()), { name: 'errors.nameRequired' })
  assert.deepEqual(validateLocationForm({ name: '   ', code: 'X' }), { name: 'errors.nameRequired' })
  assert.deepEqual(validateLocationForm({ name: 'Centro', code: '' }), {})
})

test('input is trimmed and an empty code becomes null', () => {
  assert.deepEqual(toLocationInput({ name: '  Main   Branch ', code: ' ' }), { name: 'Main Branch', code: null })
  assert.deepEqual(toLocationInput({ name: 'Main', code: ' MAIN ' }), { name: 'Main', code: 'MAIN' })
})

test('editing starts from the stored values', () => {
  assert.deepEqual(formFromLocation({ name: 'Centro', code: null }), { name: 'Centro', code: '' })
})
