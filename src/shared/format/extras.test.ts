import assert from 'node:assert/strict'
import { test } from 'node:test'
import { extrasText } from './extras.ts'

test('extras: the paid ones with their price, "NO" for what was left out', () => {
  const money = (n: number) => `$${n.toFixed(2)}`
  const extras = [
    { name: 'Queso extra', action: 'NORMAL', price: 12 },
    { name: 'Salsa', action: 'EXTRA', price: 0 },
    { name: 'Cebolla', action: 'NO', price: 0 }
  ]
  assert.equal(extrasText(extras, money), 'Queso extra +$12.00, Salsa, NO Cebolla')
  assert.equal(extrasText([], money), '')
})
