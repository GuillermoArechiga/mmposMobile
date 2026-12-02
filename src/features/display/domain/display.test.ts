/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { customerAnswerSchema, type CustomerSnapshot } from '../schemas.ts'
import { customerMoney, customerStateOf, languageOf, lineQuantityText, paidShowsChange, paymentRows } from './customer.ts'
import { methodCodes, oldestFirst, runningTotal, showsSales, statusCounts } from './summary.ts'

const parse = (snapshot: unknown): CustomerSnapshot => customerAnswerSchema.parse({ snapshot }).snapshot as CustomerSnapshot
const line = { id: 'l1', name: 'Taco', quantity: 2, total: 50 }

test('before the first sale, or with anything unknown, the customer sees the welcome screen', () => {
  assert.equal(customerStateOf(null), 'idle')
  assert.equal(customerStateOf(undefined), 'idle')
  assert.equal(customerStateOf(parse({ state: 'idle' })), 'idle')
  assert.equal(customerStateOf(parse({ state: 'refund', lines: [line] })), 'idle')
  assert.equal(customerAnswerSchema.parse({ snapshot: null }).snapshot, null)
})

test('a sale with no lines has nothing to show; otherwise cart, paying and paid are what the cashier says', () => {
  assert.equal(customerStateOf(parse({ state: 'cart', lines: [] })), 'idle')
  assert.equal(customerStateOf(parse({ state: 'paying' })), 'idle')
  assert.equal(customerStateOf(parse({ state: 'cart', lines: [line] })), 'cart')
  assert.equal(customerStateOf(parse({ state: 'paying', lines: [line] })), 'paying')
  assert.equal(customerStateOf(parse({ state: 'paid', total: 50, change: 10 })), 'paid')
})

test('the customer reads their own language and the main’s currency', () => {
  const es = parse({ state: 'paid', locale: 'es', currency: 'MXN', total: 1234.5 })
  assert.equal(languageOf(es), 'es')
  assert.match(customerMoney(es.total, es, 'en'), /1,234\.50/)
  assert.equal(languageOf(parse({ state: 'idle', locale: 'fr' })), null)
  assert.equal(languageOf(null), null)
  // The device's own language is only the fallback.
  assert.match(customerMoney(5, parse({ state: 'idle', currency: 'USD' }), 'en'), /\$5\.00/)
  // A currency code this device cannot format still shows a number, never a crash.
  assert.equal(customerMoney(5, parse({ state: 'idle', currency: 'NOT A CODE' }), 'en'), 'NOT A CODE 5.00')
})

test('quantities: whole units, or kilograms for a weighed product', () => {
  assert.equal(lineQuantityText({ quantity: 2, soldByWeight: false }), '× 2')
  assert.equal(lineQuantityText({ quantity: 0.35, soldByWeight: true }), '0.350 kg')
})

test('while paying: what is still due only when part was paid, what was handed over, the change', () => {
  const paying = (extra: object) => parse({ state: 'paying', lines: [line], total: 100, ...extra })
  assert.deepEqual(paymentRows(paying({ remaining: 100 })), [])
  assert.deepEqual(paymentRows(paying({ remaining: 40 })), [{ key: 'toPay', value: 40 }])
  assert.deepEqual(paymentRows(paying({ remaining: 100, received: 120, change: 20 })), [
    { key: 'received', value: 120 },
    { key: 'change', value: 20, strong: true }
  ])
  assert.deepEqual(paymentRows(paying({})), [])
})

test('once paid, change is only mentioned when there is some', () => {
  assert.equal(paidShowsChange(parse({ state: 'paid', change: 12.5 })), true)
  assert.equal(paidShowsChange(parse({ state: 'paid', change: 0 })), false)
  assert.equal(paidShowsChange(parse({ state: 'paid' })), false)
})

test('the main’s answer is read tolerantly', () => {
  const s = parse({
    state: 'cart',
    businessName: 'El Fénix',
    currency: 'MXN',
    locale: 'es',
    lines: [{ id: 'a', name: null, quantity: '3', soldByWeight: 1, total: '15.5' }],
    subtotal: '15.5',
    received: null,
    extra: 'ignored'
  })
  assert.equal(s.businessName, 'El Fénix')
  assert.equal(s.lines[0]?.name, '')
  assert.equal(s.lines[0]?.quantity, 3)
  assert.equal(s.lines[0]?.soldByWeight, true) // 1 / true / "1", as the main stores it
  assert.equal(s.lines[0]?.total, 15.5)
  assert.equal(s.subtotal, 15.5)
  assert.equal(s.discount, 0)
  assert.equal(s.received, null)
  assert.equal(s.change, null)
})

test('the POS summary counts each status, adds up the open orders and lists the oldest first', () => {
  const orders = [
    { id: 'a', status: 'BILLING', total: 100.1, createdAt: '2026-12-02T10:30:00Z' },
    { id: 'b', status: 'PENDING', total: 50.2, createdAt: '2026-12-02T10:10:00Z' },
    { id: 'c', status: 'PENDING', total: 0, createdAt: null },
    { id: 'd', status: 'WEIRD', total: 5, createdAt: '2026-12-02T10:20:00Z' }
  ]
  assert.deepEqual(statusCounts(orders), [
    { status: 'PENDING', count: 2 },
    { status: 'BILLING', count: 1 }
  ])
  assert.equal(runningTotal(orders), 155.3)
  assert.deepEqual(
    oldestFirst(orders).map((o) => o.id),
    ['c', 'b', 'd', 'a']
  )
  assert.deepEqual(statusCounts([]), [])
  assert.equal(runningTotal([]), 0)
  assert.equal(runningTotal([{ total: Number.NaN }]), 0)
})

test('a retail main that reports sales shows them; a restaurant or an older main keeps the order summary', () => {
  assert.equal(showsSales({ posType: 'RETAIL', sales: { count: 0 } }), true)
  assert.equal(showsSales({ posType: 'RESTAURANT', sales: { count: 3 } }), false)
  assert.equal(showsSales({ posType: null, sales: undefined }), false)
  assert.deepEqual(methodCodes('CASH,CARD'), ['CASH', 'CARD'])
  assert.deepEqual(methodCodes(null), [])
})
