/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { expeditionPlaceError } from './facturamaForm.ts'

test('the expedition place is a five digit zip code', () => {
  assert.equal(expeditionPlaceError(' 64000 '), null)
  assert.equal(expeditionPlaceError(' '), 'errors.expeditionPlaceRequired')
  assert.equal(expeditionPlaceError('640'), 'errors.zipCodeInvalid')
})
