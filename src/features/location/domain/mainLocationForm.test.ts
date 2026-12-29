/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mainLocationInput, mainLocationValues, validateMainLocation } from './mainLocationForm.ts'

const values = { ...mainLocationValues(null), name: ' Centro ' }

test('only the name is required; a coordinate must be a point on the map', () => {
  assert.deepEqual(validateMainLocation(mainLocationValues(null)), { name: 'errors.nameRequired' })
  assert.deepEqual(validateMainLocation(values), {})
  assert.deepEqual(validateMainLocation({ ...values, latitude: '91', longitude: 'x' }), { latitude: 'main.badCoordinate', longitude: 'main.badCoordinate' })
})

test('what is left empty is cleared, and a comma is a decimal point', () => {
  const input = mainLocationInput({ ...values, latitude: '19,4326', longitude: ' -99.1332 ', phone: ' ' })
  assert.deepEqual([input.name, input.latitude, input.longitude, input.phone, input.isActive], ['Centro', 19.4326, -99.1332, null, true])
  assert.equal(mainLocationInput(values).latitude, null)
})
