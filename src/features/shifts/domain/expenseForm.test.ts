/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { MAX_EXPENSE_NOTE, validateExpense } from './expenseForm.ts'

test('a positive amount and a note are required', () => {
  assert.deepEqual(validateExpense('150,5', ' hielo  para  bar '), { ok: true, amount: 150.5, note: 'hielo para bar' })
  assert.deepEqual(validateExpense('0', 'x'), { ok: false, error: 'amountInvalid' })
  assert.deepEqual(validateExpense('abc', 'x'), { ok: false, error: 'amountInvalid' })
  assert.deepEqual(validateExpense('-5', 'x'), { ok: false, error: 'amountInvalid' })
  assert.deepEqual(validateExpense('10', '   '), { ok: false, error: 'noteRequired' })
})

test('amounts are rounded to cents and notes are capped', () => {
  const result = validateExpense('10.129', 'a'.repeat(MAX_EXPENSE_NOTE + 50))
  assert.equal(result.ok && result.amount, 10.13)
  assert.equal(result.ok && result.note.length, MAX_EXPENSE_NOTE)
})
