/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Printer } from '../schemas.ts'
import { printerInput, printerProblems, printerValues } from './printerForm.ts'

const saved = { id: 'p1', name: 'Barra', station: 'Bar', type: 'kitchen', connection: 'network', address: '10.0.0.9', port: 9101, paperWidth: 58, copies: 2, isDefault: true, isActive: true } as Printer

test('a saved printer opens as it is, and saving it changes nothing', () => {
  const values = printerValues(saved)
  assert.equal(values.address, '10.0.0.9:9101')
  assert.deepEqual(printerProblems(values), {})
  const { id: _, connection: __, isActive: ___, ...rest } = saved
  assert.deepEqual(printerInput(values), rest)
})

test('a new one says what is missing and is not saved until it is there', () => {
  const values = printerValues(null)
  assert.deepEqual(printerProblems(values), { name: 'nameRequired', address: 'addressInvalid' })
  assert.equal(printerInput(values), null)
  assert.deepEqual(printerInput({ ...values, name: ' Caja ', address: '10.0.0.5' }), { address: '10.0.0.5', port: 9100, name: 'Caja', station: '', type: 'receipt', paperWidth: 80, copies: 1, isDefault: false })
})

test('one connected to a computer has to be given its address', () => {
  assert.equal(printerValues({ ...saved, connection: 'bluetooth', address: '00:11:22' }).address, '')
})
