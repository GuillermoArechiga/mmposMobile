/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { pinRecoveryFor } from './pinRecovery.ts'

test('a locked main always offers a way in, whatever the account is doing', () => {
  assert.equal(pinRecoveryFor('signedIn', 'ADMIN'), 'reset')
  assert.equal(pinRecoveryFor('signedIn', 'CASHIER'), 'notAdmin')
  assert.equal(pinRecoveryFor('signedOut', null), 'login')
  assert.equal(pinRecoveryFor('unreachable', null), 'offline')
  assert.equal(pinRecoveryFor('loading', null), 'wait')
})
