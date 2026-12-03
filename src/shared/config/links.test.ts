/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { legalUrl, supportMailUrl } from './links.ts'

test('legal pages open in the language of the app', () => {
  assert.equal(legalUrl('privacy', 'es-MX'), 'https://mmpos.cc/privacy?lang=es')
  assert.equal(legalUrl('support', 'en'), 'https://mmpos.cc/support?lang=en')
  assert.equal(legalUrl('terms', 'fr'), 'https://mmpos.cc/terms?lang=en')
})

test('the support message keeps spaces, accents and line breaks', () => {
  const url = supportMailUrl('Cerrar mi negocio', 'Café & más\nGracias')
  assert.ok(url.startsWith('mailto:support@novacoders.cc?subject=Cerrar%20mi%20negocio&body='))
  assert.equal(decodeURIComponent(url.split('body=')[1]), 'Café & más\nGracias')
})
