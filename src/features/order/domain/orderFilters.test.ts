/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cancelable, EMPTY_RANGE, filterGroups, localDay, presetOf, rangeForPreset, shortId, withBound } from './orderFilters.ts'
import { pageWindow } from '../../../shared/ui/pageWindow.ts'
import { BALANCED, cashResult, paymentRows } from './shiftCash.ts'
import type { Order, ShiftGroup } from '../schemas.ts'

const NOW = new Date(2026, 10, 16, 10, 0) // 16 Nov 2026, local

const order = (over: Partial<Order>): Order => ({
  id: 'abc', locationId: null, shiftId: null, status: 'PAID', subtotal: 0, tax: 0, discount: 0, total: 10, notes: null, createdAt: null, paidAt: null,
  canceledAt: null, cancelReason: null, paymentMethod: null, restaurantTable: null, items: [], payments: [], ...over
})
const group = (orders: Order[]): ShiftGroup => ({ shiftId: 's', shift: null, locationName: null, total: 0, orders })

test('local days are YYYY-MM-DD in the local calendar', () => {
  assert.equal(localDay(0, NOW), '2026-11-16')
  assert.equal(localDay(-1, NOW), '2026-11-15')
  assert.equal(localDay(-16, NOW), '2026-10-31')
})

test('presets round-trip with their ranges; anything else is "custom"', () => {
  assert.equal(presetOf(EMPTY_RANGE, NOW), 'all')
  assert.equal(presetOf(rangeForPreset('today', EMPTY_RANGE, NOW), NOW), 'today')
  assert.equal(presetOf(rangeForPreset('yesterday', EMPTY_RANGE, NOW), NOW), 'yesterday')
  assert.equal(presetOf({ startDate: '2026-11-01', endDate: '2026-11-10' }, NOW), 'custom')
  assert.deepEqual(rangeForPreset('all', { startDate: 'x', endDate: 'y' }, NOW), EMPTY_RANGE)
  // Switching to "range" keeps what was chosen, or starts from today.
  assert.deepEqual(rangeForPreset('custom', { startDate: '2026-11-01', endDate: '2026-11-03' }, NOW), { startDate: '2026-11-01', endDate: '2026-11-03' })
  assert.deepEqual(rangeForPreset('custom', EMPTY_RANGE, NOW), { startDate: '2026-11-16', endDate: '2026-11-16' })
})

test('a range stays ordered whichever bound moves', () => {
  const r = { startDate: '2026-11-05', endDate: '2026-11-10' }
  assert.deepEqual(withBound(r, 'startDate', '2026-11-12'), { startDate: '2026-11-12', endDate: '2026-11-12' })
  assert.deepEqual(withBound(r, 'endDate', '2026-11-01'), { startDate: '2026-11-01', endDate: '2026-11-01' })
  assert.deepEqual(withBound(EMPTY_RANGE, 'startDate', '2026-11-05'), { startDate: '2026-11-05', endDate: '2026-11-05' })
  assert.equal(withBound(r, 'startDate', ''), r)
})

test('cancel is allowed only while the shift is open (or, with no shift, while unpaid)', () => {
  assert.equal(cancelable({ status: 'PAID' }, { status: 'OPEN' }), true)
  assert.equal(cancelable({ status: 'PAID' }, { status: 'CLOSED' }), false)
  assert.equal(cancelable({ status: 'CANCELED' }, { status: 'OPEN' }), false)
  assert.equal(cancelable({ status: 'PENDING' }, null), true)
  assert.equal(cancelable({ status: 'PAID' }, null), false)
})

test('search matches the order id or the table; status narrows; empty groups vanish', () => {
  const groups = [
    group([order({ id: 'AAA111', status: 'PAID', restaurantTable: { id: 't', name: 'Mesa 4' } }), order({ id: 'BBB222', status: 'CANCELED' })]),
    group([order({ id: 'CCC333', status: 'PENDING' })])
  ]
  assert.deepEqual(filterGroups(groups, { search: '', status: 'ALL' }).map((g) => g.visible.length), [2, 1])
  assert.deepEqual(filterGroups(groups, { search: 'mesa', status: 'ALL' }).map((g) => g.visible.map((o) => o.id)), [['AAA111']])
  assert.deepEqual(filterGroups(groups, { search: 'ccc', status: 'ALL' }).map((g) => g.visible.map((o) => o.id)), [['CCC333']])
  assert.deepEqual(filterGroups(groups, { search: '', status: 'CANCELED' }).map((g) => g.visible.map((o) => o.id)), [['BBB222']])
})

test('the pager shows first, last and neighbours with gaps', () => {
  assert.deepEqual(pageWindow(1, 3), [1, 2, 3])
  assert.deepEqual(pageWindow(5, 10), [1, null, 4, 5, 6, null, 10])
  assert.deepEqual(pageWindow(1, 10), [1, 2, null, 10])
})

test('cash verdicts match the POS ticket', () => {
  assert.equal(cashResult({ status: 'OPEN', closingCash: null, difference: null }), 'open')
  assert.equal(cashResult({ status: 'CLOSED', closingCash: null, difference: null }), 'notCounted')
  assert.equal(cashResult({ status: 'CLOSED', closingCash: 100, difference: BALANCED / 2 }), 'balanced')
  assert.equal(cashResult({ status: 'CLOSED', closingCash: 100, difference: -5 }), 'short')
  assert.equal(cashResult({ status: 'CLOSED', closingCash: 100, difference: 5 }), 'over')
})

test('payment rows: cash and card always, others only when used, unknown methods last', () => {
  assert.deepEqual(paymentRows([{ method: 'WALLET', amount: 5 }, { method: 'CRYPTO', amount: 1 }]), [
    { method: 'CASH', amount: 0 },
    { method: 'CARD', amount: 0 },
    { method: 'WALLET', amount: 5 },
    { method: 'CRYPTO', amount: 1 }
  ])
})

test('short ids', () => {
  assert.equal(shortId('3f9a21bc-1111-2222'), '#3f9a21bc')
})
