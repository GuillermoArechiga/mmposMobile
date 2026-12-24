/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { canChooseEnvironment, emptyFacturamaForm, toCreateInput, toUpdateInput, validateFacturamaForm } from './facturamaForm.ts'

const filled = { ...emptyFacturamaForm(), locationId: 'l1', expeditionPlace: ' 64000 ', user: ' u ', password: 'p' }

test('creating needs location, expedition place and both credentials', () => {
  assert.deepEqual(validateFacturamaForm(emptyFacturamaForm(), 'create'), { locationId: 'errors.locationRequired', expeditionPlace: 'errors.expeditionPlaceRequired', credentials: 'errors.credentialsRequired' })
  assert.deepEqual(validateFacturamaForm(filled, 'create'), {})
  assert.deepEqual(validateFacturamaForm({ ...filled, expeditionPlace: '640' }, 'create'), { expeditionPlace: 'errors.zipCodeInvalid' })
})

test('editing: credentials stay optional but only change as a pair', () => {
  const edit = { ...filled, user: '', password: '' }
  assert.deepEqual(validateFacturamaForm(edit, 'edit'), {})
  assert.deepEqual(validateFacturamaForm({ ...edit, user: 'u' }, 'edit'), { credentials: 'errors.credentialsBothRequired' })
  assert.deepEqual(validateFacturamaForm({ ...edit, password: 'p' }, 'edit'), { credentials: 'errors.credentialsBothRequired' })
  assert.deepEqual(validateFacturamaForm(filled, 'edit'), {})
})

test('only the platform super admin chooses sandbox vs production', () => {
  assert.equal(canChooseEnvironment('SUPER_ADMIN'), true)
  assert.equal(canChooseEnvironment('ADMIN'), false)
})

test('payloads: trimmed; an edit without new credentials never sends them; environment only if allowed', () => {
  assert.deepEqual(toCreateInput(filled, 'b1', false), { businessId: 'b1', locationId: 'l1', expeditionPlace: '64000', credentials: { user: 'u', password: 'p' } })
  assert.equal(toCreateInput(filled, 'b1', true).environment, 'PRODUCTION')
  assert.deepEqual(toUpdateInput('c1', { ...filled, user: '', password: '' }, false), { id: 'c1', expeditionPlace: '64000' })
  assert.deepEqual(toUpdateInput('c1', { ...filled, environment: 'PRODUCTION' }, true), { id: 'c1', environment: 'PRODUCTION', expeditionPlace: '64000', credentials: { user: 'u', password: 'p' } })
})
