/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { handledBy, isUnfinished } from './shiftTeam.ts'

const order = (userName: string, paidAmount: number, status = 'PAID') => ({ userName, userLastName: 'Ruiz', paidAmount, status })

test('each person gets their own orders, never the canceled ones', () => {
  const orders = [order('Ana', 60), order('ANA', 15.5), order('Ana', 0, 'PENDING'), order('Ana', 40, 'CANCELED'), order('Luis', 90)]
  assert.deepEqual(handledBy({ name: 'Ana', lastName: 'Ruiz' }, orders), { count: 3, sold: 75.5 })
  assert.deepEqual(handledBy({ name: 'Eva', lastName: null }, orders), { count: 0, sold: 0 })
})

test('only an order still being sold can be canceled from the shift', () => {
  assert.deepEqual(['PENDING', 'IN_PROGRESS', 'SERVED', 'BILLING', 'PAID', 'CANCELED'].filter((status) => isUnfinished({ status })), ['PENDING', 'IN_PROGRESS', 'SERVED'])
})
