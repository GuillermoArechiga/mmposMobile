/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cashDifference, cashState, cashTone, expectedCash } from './cash.ts'

test('expected cash = opening + cash sales − drawer expenses (the POS rule)', () => {
  assert.equal(expectedCash({ opening: 500, cashSales: 1200.5, expenses: 150.25 }), 1550.25)
  assert.equal(expectedCash({ opening: 0.1, cashSales: 0.2, expenses: 0 }), 0.3)
})

test('difference is counted − expected, or unknown when nothing was counted', () => {
  assert.equal(cashDifference(1500, 1550.25), -50.25)
  assert.equal(cashDifference(null, 100), null)
  assert.equal(cashDifference(100, null), null)
})

test('state: open shifts have no verdict; closed ones are balanced, short or over', () => {
  assert.equal(cashState(true, -50), 'open')
  assert.equal(cashState(false, null), 'notCounted')
  assert.equal(cashState(false, 0), 'balanced')
  assert.equal(cashState(false, 0.001), 'balanced')
  assert.equal(cashState(false, -50), 'short')
  assert.equal(cashState(false, 12), 'over')
})

test('short is an error, over a warning, balanced a success — never colour alone (the label says it too)', () => {
  assert.equal(cashTone('short'), 'error')
  assert.equal(cashTone('over'), 'warning')
  assert.equal(cashTone('balanced'), 'success')
  assert.equal(cashTone('open'), 'neutral')
})
