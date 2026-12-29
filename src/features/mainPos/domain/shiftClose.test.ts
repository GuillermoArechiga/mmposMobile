/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cloudState } from './cloudState.ts'
import { canRemoveExpense, cashDifference, expectedCash, isExpenseAmount } from './shiftClose.ts'

test('the drawer should hold the starting cash plus cash sales, minus what was taken out', () => {
  assert.equal(expectedCash({ openingCash: 500, cashSales: 120.1, expenses: 20.2 }), 599.9)
  assert.deepEqual(cashDifference(599.9, 599.9), { kind: 'exact', amount: 0 })
  assert.deepEqual(cashDifference(590, 599.9), { kind: 'short', amount: 9.9 })
  assert.deepEqual(cashDifference(600, 599.9), { kind: 'over', amount: 0.1 })
})

test('an expense is removed by who wrote it down or an administrator, and a scanned barcode is not an amount', () => {
  const expense = { userId: 'ana' }
  assert.equal(canRemoveExpense(expense, { id: 'ana', role: 'CASHIER' }), true)
  assert.equal(canRemoveExpense(expense, { id: 'luis', role: 'MANAGER' }), false)
  assert.equal(canRemoveExpense(expense, { id: 'luis', role: 'ADMIN' }), true)
  assert.equal(canRemoveExpense(expense, null), false)
  assert.deepEqual([null, 0, 50, 7501055300000].map(isExpenseAmount), [false, false, true, false])
})

test('the cloud colour asks for help only when someone must act', () => {
  const fine = { signedOut: false, problem: null, blocked: 0, lastSyncAt: 1 }
  assert.equal(cloudState(fine), 'ok')
  assert.equal(cloudState({ ...fine, lastSyncAt: null }), 'waiting')
  assert.equal(cloudState({ ...fine, problem: 'offline' }), 'waiting')
  assert.equal(cloudState({ ...fine, problem: 'subscription' }), 'attention')
  assert.equal(cloudState({ ...fine, blocked: 2 }), 'attention')
  assert.equal(cloudState({ ...fine, signedOut: true }), 'attention')
})
