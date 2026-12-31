/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { methodsToCharge } from './payMethods.ts'

const spanish = (code: string) => ({ CASH: 'Efectivo', CARD: 'Tarjeta' })[code] ?? code

test('a method is offered by the name the business gave it, and one never renamed by its translation', () => {
  const methods = [
    { code: 'CASH', label: 'Cash', isEnabled: true },
    { code: 'CARD', label: ' Terminal BBVA ', isEnabled: true },
    { code: 'WALLET', label: 'Wallet', isEnabled: false },
    { code: 'OTHER', label: '', isEnabled: true }
  ]
  assert.deepEqual(methodsToCharge(methods, spanish), [
    { code: 'CASH', label: 'Efectivo' },
    { code: 'CARD', label: 'Terminal BBVA' },
    { code: 'OTHER', label: 'OTHER' }
  ])
})
