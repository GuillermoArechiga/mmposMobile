/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { LANGUAGES, normalizeLanguage, resolveLanguage } from './language.ts'

test('the supported languages are Spanish and English', () => {
  assert.deepEqual(
    LANGUAGES.map((l) => l.code),
    ['es', 'en']
  )
})

test('locale tags and names normalize to a supported code', () => {
  assert.equal(normalizeLanguage('es-MX'), 'es')
  assert.equal(normalizeLanguage('EN_us'), 'en')
  assert.equal(normalizeLanguage(' Spanish '), 'es')
  assert.equal(normalizeLanguage('English'), 'en')
  assert.equal(normalizeLanguage('fr'), null)
  assert.equal(normalizeLanguage(''), null)
  assert.equal(normalizeLanguage(undefined), null)
})

test('an explicit choice wins over the business, the business over the phone, the phone over Spanish', () => {
  assert.equal(resolveLanguage({ choice: 'en', business: 'es', device: 'es' }), 'en')
  assert.equal(resolveLanguage({ choice: null, business: 'en', device: 'es' }), 'en')
  assert.equal(resolveLanguage({ business: null, device: 'en-GB' }), 'en')
  assert.equal(resolveLanguage({ device: 'fr' }), 'es')
  assert.equal(resolveLanguage({}), 'es')
})

test('an unknown choice never blocks the next source', () => {
  assert.equal(resolveLanguage({ choice: 'fr', business: 'en' }), 'en')
})
