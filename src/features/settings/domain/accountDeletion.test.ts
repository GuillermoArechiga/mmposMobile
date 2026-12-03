/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { canDeleteOwnAccount, deletionRefusal } from './accountDeletion.ts'

test('each refusal of the server has its own message, anything else is a plain failure', () => {
  assert.equal(deletionRefusal('INVALID_PASSWORD'), 'wrongPassword')
  assert.equal(deletionRefusal('LAST_ADMIN'), 'lastAdmin')
  assert.equal(deletionRefusal('USER_NOT_FOUND'), 'failed')
})

test('everyone who signs in may delete their account, except the platform administrator', () => {
  assert.equal(canDeleteOwnAccount('ADMIN'), true)
  assert.equal(canDeleteOwnAccount('SUPER_ADMIN'), false)
  assert.equal(canDeleteOwnAccount(null), false)
})
