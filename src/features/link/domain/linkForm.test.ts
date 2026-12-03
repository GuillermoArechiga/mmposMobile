/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { defaultDeviceName, sanitizePin } from './linkForm.ts'

test('the PIN field keeps only digits, at most six', () => {
  assert.equal(sanitizePin('12a3-45 678'), '123456')
  assert.equal(sanitizePin(''), '')
})

test('the default device name comes from the platform', () => {
  assert.equal(defaultDeviceName('ios'), 'iPhone')
  assert.equal(defaultDeviceName('android'), 'Android')
})
