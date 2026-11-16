/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { emptyLocationForm, toLocationPayload, validateLocationForm } from './locationForm.ts'

const existing = [
  { id: 'a', name: 'Centro', code: 'CEN' },
  { id: 'b', name: 'Norte', code: null }
]

test('name is required and unique ignoring case; the edited location does not clash with itself', () => {
  assert.deepEqual(validateLocationForm(emptyLocationForm(), existing, null), { name: 'locationNameRequired' })
  assert.deepEqual(validateLocationForm({ ...emptyLocationForm(), name: 'centro' }, existing, null), { name: 'locationNameTaken' })
  assert.deepEqual(validateLocationForm({ ...emptyLocationForm(), name: 'Centro' }, existing, 'a'), {})
})

test('codes are unique too, but optional', () => {
  assert.deepEqual(validateLocationForm({ ...emptyLocationForm(), name: 'Sur', code: 'cen' }, existing, null), { code: 'locationCodeTaken' })
  assert.deepEqual(validateLocationForm({ ...emptyLocationForm(), name: 'Sur', code: '' }, existing, null), {})
})

test('payload trims, turns blanks into null and carries the id only when editing', () => {
  const values = { ...emptyLocationForm(), name: '  Sur  ', city: ' Monterrey ', phone: '' }
  assert.deepEqual(toLocationPayload(values), { name: 'Sur', code: null, address: null, city: 'Monterrey', state: null, zipCode: null, country: null, phone: null })
  assert.equal(toLocationPayload(values, 'x').id, 'x')
})
