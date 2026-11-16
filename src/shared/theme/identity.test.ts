/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { hueFor, identityColors, initialsFor } from './identity.ts'

test('the same text always gets the same colour; different text usually differs', () => {
  assert.equal(hueFor('abc'), hueFor('abc'))
  assert.notEqual(hueFor('Centro'), hueFor('Norte'))
  assert.ok(hueFor('x'.repeat(500)) < 360)
})

test('colours are valid hex, with soft variants as 8-digit hex', () => {
  const c = identityColors('Centro')
  assert.match(c.accent, /^#[0-9a-f]{6}$/)
  assert.match(c.soft, /^#[0-9a-f]{8}$/)
  assert.match(c.ring, /^#[0-9a-f]{8}$/)
})

test('monograms', () => {
  assert.equal(initialsFor('Main Branch'), 'MB')
  assert.equal(initialsFor('centro'), 'CE')
  assert.equal(initialsFor('  '), '?')
})
