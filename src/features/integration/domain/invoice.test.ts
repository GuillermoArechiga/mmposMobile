/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { emptyReceiver, invoiceConfigured, invoiceView, isInvoiceable, normalizeRfc, receiverInput, validateReceiver } from './invoice.ts'
import { CFDI_USE_OPTIONS, FISCAL_REGIME_OPTIONS } from './satCatalogs.ts'

test('only paid orders can be invoiced, and only where an active account exists for the location', () => {
  assert.equal(isInvoiceable('PAID'), true)
  assert.equal(isInvoiceable('COMPLETED'), true)
  assert.equal(isInvoiceable('PENDING'), false)
  const connections = [{ locationId: 'a', isActive: true }, { locationId: 'b', isActive: false }]
  assert.equal(invoiceConfigured(connections, 'a'), true)
  assert.equal(invoiceConfigured(connections, 'b'), false)
  assert.equal(invoiceConfigured(connections, 'c'), false)
})

test('the sheet follows the invoice state', () => {
  assert.equal(invoiceView(null, true), 'loading')
  assert.equal(invoiceView({ status: 'STAMPED' }, false), 'stamped')
  assert.equal(invoiceView({ status: 'CANCELED' }, false), 'terminal')
  assert.equal(invoiceView({ status: 'EXPIRED' }, false), 'terminal')
  assert.equal(invoiceView(null, false), 'form')
  assert.equal(invoiceView({ status: 'PENDING' }, false), 'form')
  assert.equal(invoiceView({ status: 'ERROR' }, false), 'form') // retry
  assert.equal(invoiceView({ status: 'STAMPED' }, true), 'stamped')
})

test('a receiver needs every fiscal field; the email is optional but must look like one', () => {
  assert.equal(Object.keys(validateReceiver(emptyReceiver())).sort().join(), 'cfdiUse,fiscalRegime,name,rfc,taxZipCode'.split(',').filter((k) => k !== 'cfdiUse').sort().join())
  const ok = { rfc: 'xaxx010101000', name: 'Ana', cfdiUse: 'G03', fiscalRegime: '601', taxZipCode: '64000', email: '' }
  assert.deepEqual(validateReceiver(ok), {})
  assert.deepEqual(validateReceiver({ ...ok, email: 'nope' }), { email: 'invoice.emailInvalid' })
})

test('no RFC → generic receiver (null); with RFC the fields are cleaned', () => {
  assert.equal(receiverInput(false, emptyReceiver()), null)
  assert.deepEqual(receiverInput(true, { rfc: ' xaxx010101000 ', name: ' Ana ', cfdiUse: 'G03', fiscalRegime: '601', taxZipCode: ' 64000', email: ' ' }), { rfc: 'XAXX010101000', name: 'Ana', cfdiUse: 'G03', fiscalRegime: '601', taxZipCode: '64000', email: null })
  assert.equal(normalizeRfc(' ab '), 'AB')
})

test('SAT catalogs include the default use (G03) and the regimes of individuals and companies', () => {
  assert.ok(CFDI_USE_OPTIONS.some((o) => o.value === 'G03'))
  assert.ok(FISCAL_REGIME_OPTIONS.some((o) => o.value === '601'))
  assert.ok(FISCAL_REGIME_OPTIONS.some((o) => o.value === '626'))
})
