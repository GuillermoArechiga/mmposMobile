/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { bucketLabel, buildRangeInput, defaultFilters, isReady, isSingleDay, mainFilters, patchFilters, rangeLabel, topHours } from './reportFilters.ts'
import { auditDiffEntries, auditOrderTotal, auditPayment, formatAuditValue, translatedLookup } from './audit.ts'

test('a custom range needs both days; presets are always ready', () => {
  assert.equal(isReady(defaultFilters), true)
  assert.equal(isReady({ ...defaultFilters, preset: 'custom' }), false)
  assert.equal(isReady({ ...defaultFilters, preset: 'custom', startDate: '2026-11-01', endDate: '2026-11-10' }), true)
})

test('the server query carries the time zone and only a custom range\'s days', () => {
  assert.deepEqual(buildRangeInput(defaultFilters, null, 'America/Monterrey'), { preset: 'today', timezone: 'America/Monterrey', locationId: undefined })
  assert.deepEqual(buildRangeInput({ ...defaultFilters, preset: 'custom', startDate: 'a', endDate: 'b' }, 'l1', 'UTC'), { preset: 'custom', timezone: 'UTC', locationId: 'l1', startDate: 'a', endDate: 'b' })
})

test('grouping goes in the question only where it can be chosen, and a single day has none', () => {
  assert.equal('groupBy' in buildRangeInput(defaultFilters, null, 'UTC'), false)
  assert.equal(buildRangeInput({ ...mainFilters, preset: 'year', groupBy: 'month' }, null, 'UTC').groupBy, 'month')
  assert.deepEqual((['today', 'yesterday', '7d', 'custom'] as const).map((preset) => isSingleDay({ preset })), [true, true, false, false])
})

test('a custom range stays ordered whichever bound moves', () => {
  const base = { ...defaultFilters, preset: 'custom' as const, startDate: '2026-11-05', endDate: '2026-11-10' }
  assert.equal(patchFilters(base, { startDate: '2026-11-12' }).endDate, '2026-11-12')
  assert.equal(patchFilters(base, { endDate: '2026-11-01' }).startDate, '2026-11-01')
  assert.equal(patchFilters(base, { limit: 20 }).limit, 20)
})

test('the range label shows the last INCLUDED day (the server end is exclusive)', () => {
  const fmt = (d: Date) => d.toISOString().slice(0, 10)
  assert.equal(rangeLabel({ startDate: '2026-11-01', endDate: '2026-11-17' }, (d) => `${d.getMonth() + 1}/${d.getDate()}`), '11/1 – 11/16')
  assert.equal(rangeLabel({ startDate: '2026-11-16', endDate: '2026-11-17' }, (d) => `${d.getMonth() + 1}/${d.getDate()}`), '11/16')
  assert.equal(rangeLabel({ startDate: null, endDate: null }, fmt), '')
  assert.equal(rangeLabel({ startDate: 'nope', endDate: 'x' }, fmt), '')
})

test('busiest hours: only hours with sales, best first', () => {
  assert.deepEqual(topHours([{ netSales: 0 }, { netSales: 5 }, { netSales: 9 }], 2), [{ netSales: 9 }, { netSales: 5 }])
  assert.equal(topHours([{ netSales: 0, orderCount: 1 }, { netSales: 0, orderCount: 0 }]).length, 1, 'orders not charged yet count')
})

test('trend buckets read as hours, months or days', () => {
  assert.equal(bucketLabel('09', 'en'), '09:00')
  assert.match(bucketLabel('2026-11', 'en'), /Nov/)
  assert.match(bucketLabel('2026-11-16', 'en'), /Nov/)
  assert.equal(bucketLabel('weird', 'en'), 'weird')
  assert.equal(bucketLabel('', 'en'), '')
})

test('audit: system fields are hidden, at most six changes shown', () => {
  const diff = { id: { before: 1, after: 2 }, status: { before: 'PENDING', after: 'PAID' }, total: { before: 1, after: 2 }, a: {}, b: {}, c: {}, d: {}, e: {} }
  const entries = auditDiffEntries(diff)
  assert.equal(entries.length, 6)
  assert.equal(entries.some(([f]) => f === 'id'), false)
  assert.deepEqual(auditDiffEntries(null), [])
})

test('audit values: statuses translated, fractions as money, lists as counts', () => {
  const input = { lookup: (k: string) => (k === 'status.PAID' ? 'Pagada' : null), money: (n: number) => `$${n.toFixed(2)}`, dateTime: () => '29 dic' }
  assert.equal(formatAuditValue('PAID', 'status', input), 'Pagada')
  assert.equal(formatAuditValue('NEW', 'status', input), 'NEW')
  assert.equal(formatAuditValue(3, 'quantity', input), '3')
  assert.equal(formatAuditValue(3.5, 'total', input), '$3.50')
  assert.equal(formatAuditValue(35, 'total', input), '$35.00')
  assert.equal(formatAuditValue('2026-12-30T03:08:58.537Z', 'paidAt', input), '29 dic')
  assert.equal(formatAuditValue([1, 2], null, input), '2')
  assert.equal(formatAuditValue(null, null, input), '-')
  assert.equal(translatedLookup('auditActions', 'ORDER_PAID', () => null, true), 'order paid')
  assert.equal(translatedLookup('auditActions', null, () => null), '-')
})

test('audit order total shows before → after only when it changed; payments come from metadata', () => {
  const money = (n: number) => `$${n}`
  assert.equal(auditOrderTotal({ orderTotal: { before: 10, after: 12 } }, money), '$10 -> $12')
  assert.equal(auditOrderTotal({ orderTotal: { before: 12, after: 12 } }, money), '$12')
  assert.equal(auditOrderTotal({}, money), null)
  assert.deepEqual(auditPayment('PAYMENT_ADDED', { payment: { method: 'CASH', amount: 5 } }), { method: 'CASH', amount: 5 })
  assert.equal(auditPayment('ORDER_PAID', { payment: { method: 'CASH', amount: 5 } }), null)
})
