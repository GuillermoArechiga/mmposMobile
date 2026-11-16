/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { defaultDeviceName, sanitizePin, validateLinkForm } from './linkForm.ts'
import { resources } from '../../../i18n/resources.ts'

test('a complete form has no errors', () => {
  assert.deepEqual(validateLinkForm({ address: '192.168.0.232', pin: '123456', deviceName: 'iPhone' }), {})
})

test('each wrong field is reported on its own, with a translated message', () => {
  const errors = validateLinkForm({ address: 'no way', pin: '12', deviceName: '  ' })
  assert.deepEqual(Object.keys(errors).sort(), ['address', 'deviceName', 'pin'])
  for (const key of Object.values(errors)) {
    for (const lang of ['es', 'en'] as const) {
      assert.ok((resources[lang].link as Record<string, string>)[key as string], `${lang} ${key}`)
    }
  }
})

test('the PIN field keeps only digits, at most six', () => {
  assert.equal(sanitizePin('12a3-45 678'), '123456')
  assert.equal(sanitizePin(''), '')
})

test('the default device name comes from the platform', () => {
  assert.equal(defaultDeviceName('ios'), 'iPhone')
  assert.equal(defaultDeviceName('android'), 'Android')
})
