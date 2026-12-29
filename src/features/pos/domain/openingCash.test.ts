/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { amountOf, digitsOf, pressAmount, splitAmount } from './openingCash.ts'

const type = (keys: string) => [...keys].reduce(pressAmount, '')

test('digits fill from the cents, and a scanned barcode never fits', () => {
  assert.equal(amountOf(type('50000')), 500)
  assert.equal(amountOf(type('0005')), 0.05)
  assert.equal(amountOf(''), 0)
  assert.equal(pressAmount('500', 'back'), '50')
  assert.equal(pressAmount('500', 'clear'), '')
  assert.equal(amountOf(type('7501055300001')), 750105.53)
  assert.equal(amountOf(digitsOf(1500)), 1500)
})

test('the cents are split from the amount in any currency', () => {
  assert.deepEqual(splitAmount('$1,250.00'), { whole: '$1,250', cents: '.00' })
  assert.deepEqual(splitAmount('1.250,00 €'), { whole: '1.250', cents: ',00 €' })
  assert.deepEqual(splitAmount('$1.250'), { whole: '$1.250', cents: '' })
})
