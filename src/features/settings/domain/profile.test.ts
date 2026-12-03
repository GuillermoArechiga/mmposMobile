/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { initialsOf } from './profile.ts'

test('initials come from the name, then the email, then a question mark', () => {
  assert.equal(initialsOf({ name: 'ana', lastName: 'lópez' }), 'AL')
  assert.equal(initialsOf({ name: 'Ana', lastName: '' }), 'A')
  assert.equal(initialsOf({ name: '', lastName: '', email: 'zoe@x.mx' }), 'Z')
  assert.equal(initialsOf(null), '?')
})
