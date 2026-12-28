import assert from 'node:assert/strict'
import { test } from 'node:test'
import { staffMay, staffReceives } from './staffPermissions.ts'

const person = (role: string, permissions?: string[]) => ({
  id: 'u',
  name: 'Ana',
  lastName: null,
  role,
  locationId: null,
  permissions
})

test('what the main says decides, whatever the role', () => {
  const cashier = person('CASHIER', ['sell', 'discount', 'receiveStock'])
  assert.equal(staffMay(cashier, 'discount'), true)
  assert.equal(staffMay(cashier, 'charge'), false)
  assert.equal(staffMay(person('MANAGER', ['sell']), 'cancelOrder'), false)
  assert.equal(staffReceives(cashier), true)
  assert.equal(staffReceives(person('WAITER', ['sell'])), false)
})

test('a main of an older version keeps its fixed rules, without receiving goods in the sales screens', () => {
  assert.equal(staffMay(person('CASHIER'), 'charge'), true)
  assert.equal(staffMay(person('CASHIER'), 'discount'), false)
  assert.equal(staffMay(person('MANAGER'), 'adjustStock'), true)
  assert.equal(staffReceives(person('MANAGER')), false)
  assert.equal(staffMay(null, 'sell'), false)
})
