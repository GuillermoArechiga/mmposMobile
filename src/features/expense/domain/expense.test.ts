/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { CATEGORIES, currentMonth, groupExpenses, groupOf, isMonth, nameAfterCategory, shiftMonth, toExpenseInput, validateExpenseForm } from './expenseUtils.ts'
import { breakEvenVerdict } from './breakEven.ts'
import type { BreakEven } from '../schemas.ts'

test('months step across year ends and validate their format', () => {
  assert.equal(currentMonth(new Date(2026, 10, 16)), '2026-11')
  assert.equal(shiftMonth('2026-12', 1), '2027-01')
  assert.equal(shiftMonth('2026-01', -1), '2025-12')
  assert.equal(shiftMonth('2026-05', 0), '2026-05')
  assert.equal(isMonth('2026-13'), false)
  assert.equal(isMonth('2026-02'), true)
  assert.equal(isMonth('26-02'), false)
})

test('maintenance, custom and unknown categories share the "other" colour group', () => {
  assert.equal(groupOf('RENT'), 'RENT')
  assert.equal(groupOf('MAINTENANCE'), 'OTHER')
  assert.equal(groupOf('CUSTOM'), 'OTHER')
  assert.equal(groupOf('WHATEVER'), 'OTHER')
  assert.equal(groupOf('DRAWER'), 'DRAWER')
  assert.equal(CATEGORIES.length, 10)
})

test('expenses group by colour, active only, largest first, with shares that add to 1', () => {
  const groups = groupExpenses([
    { category: 'RENT', isActive: true, amount: 600 },
    { category: 'MAINTENANCE', isActive: true, amount: 100 },
    { category: 'CUSTOM', isActive: true, amount: 100 },
    { category: 'LOAN', isActive: false, amount: 999 },
    { category: 'TAXES', isActive: true, amount: 0 }
  ])
  assert.deepEqual(groups.map((g) => [g.key, g.amount]), [['RENT', 600], ['OTHER', 200]])
  assert.equal(groups.reduce((s, g) => s + g.share, 0), 1)
  assert.deepEqual(groupExpenses([]), [])
})

const form = { category: 'RENT' as const, name: ' Renta ', amount: '12000,50', notes: ' ', effectiveFrom: '2026-11' }

test('an expense needs a name, a non-negative amount and a month', () => {
  assert.deepEqual(validateExpenseForm(form), {})
  assert.deepEqual(validateExpenseForm({ ...form, name: ' ', amount: '', effectiveFrom: 'x' }), { name: 'form.nameRequired', amount: 'form.amountInvalid', effectiveFrom: 'form.monthInvalid' })
  assert.deepEqual(validateExpenseForm({ ...form, amount: '-1' }), { amount: 'form.amountInvalid' })
  assert.deepEqual(validateExpenseForm({ ...form, amount: '0' }), {})
})

test('input: trimmed, decimal comma accepted, empty notes become null, id only when editing', () => {
  assert.deepEqual(toExpenseInput(form), { name: 'Renta', category: 'RENT', amount: 12000.5, notes: null, effectiveFrom: '2026-11' })
  assert.equal(toExpenseInput(form, 'e1').id, 'e1')
})

test('picking a category renames only while the name is still a preset label (or empty)', () => {
  const label = (c: string) => `L:${c}`
  assert.equal(nameAfterCategory('', 'SALARIES', label), 'L:SALARIES')
  assert.equal(nameAfterCategory('L:RENT', 'LOAN', label), 'L:LOAN')
  assert.equal(nameAfterCategory('Renta del local', 'LOAN', label), 'Renta del local')
  assert.equal(nameAfterCategory('L:RENT', 'CUSTOM', label), '')
})

const base: BreakEven = {
  month: '2026-11', isCurrentMonth: true, expensesTotal: 1000, fixedExpensesTotal: 800, drawerExpensesTotal: 200, drawerExpenseCount: 2, revenue: 500, grossProfit: 250, marginPct: 50,
  marginSource: 'MONTH', breakEvenRevenue: 2000, remainingRevenue: 1500, coveredPct: 25, profitAfterExpenses: -750, reached: false, daysInMonth: 30, daysElapsed: 15, daysRemaining: 15,
  dailyRevenueTarget: 66, requiredDailyRevenue: 100, averageDailyRevenue: 33, projectedRevenue: 1000, projectedProfit: -500, paidOrders: 10, averageTicket: 50, ordersNeeded: 30,
  costCoverage: 100, avgProfitPerUnit: 5, unitsToBreakEven: 200, productsMissingCost: 0, products: []
}

test('no expenses and no margin are their own states', () => {
  assert.equal(breakEvenVerdict(null), null)
  assert.deepEqual(breakEvenVerdict({ ...base, expensesTotal: 0 }), { kind: 'noExpenses' })
  assert.deepEqual(breakEvenVerdict({ ...base, breakEvenRevenue: null }), { kind: 'noMargin' })
})

test('this month, behind pace: warn, "behind", daily goal / orders / forecast tiles', () => {
  const v = breakEvenVerdict(base)
  assert.ok(v && v.kind === 'verdict')
  assert.equal(v.tone, 'warn')
  assert.equal(v.status, 'behind')
  assert.deepEqual(v.headline, { key: 'remaining', amount: 1500 })
  assert.equal(v.fill, 25)
  assert.equal(v.expected, 50)
  assert.equal(v.ahead, false)
  assert.deepEqual(v.tiles.map((t) => t.key), ['sold', 'daily', 'orders', 'forecast'])
  assert.equal(v.tiles[1].positive, false)
})

test('this month, projected to cover: on track', () => {
  const v = breakEvenVerdict({ ...base, projectedRevenue: 2500 })
  assert.ok(v && v.kind === 'verdict')
  assert.equal(v.status, 'onTrack')
  assert.equal(v.tone, 'good')
})

test('reached: covered, no daily goal or orders tiles', () => {
  const v = breakEvenVerdict({ ...base, reached: true, revenue: 2500, profitAfterExpenses: 250 })
  assert.ok(v && v.kind === 'verdict')
  assert.equal(v.status, 'covered')
  assert.deepEqual(v.headline, { key: 'covered', amount: 250 })
  assert.deepEqual(v.tiles.map((t) => t.key), ['sold', 'forecast'])
  assert.equal(v.fill, 100)
})

test('past months: missed (bad) or covered, with sold / needed / result tiles', () => {
  const missed = breakEvenVerdict({ ...base, isCurrentMonth: false, daysElapsed: 30 })
  assert.ok(missed && missed.kind === 'verdict')
  assert.equal(missed.status, 'missed')
  assert.equal(missed.tone, 'bad')
  assert.equal(missed.expected, null)
  assert.deepEqual(missed.tiles.map((t) => t.key), ['sold', 'needed', 'result'])
  const covered = breakEvenVerdict({ ...base, isCurrentMonth: false, daysElapsed: 30, reached: true, profitAfterExpenses: 90 })
  assert.ok(covered && covered.kind === 'verdict')
  assert.equal(covered.headline.key, 'pastCovered')
})

test('a future month with nothing yet is "upcoming" and has no tiles', () => {
  const v = breakEvenVerdict({ ...base, isCurrentMonth: false, daysElapsed: 0, revenue: 0 })
  assert.ok(v && v.kind === 'verdict')
  assert.equal(v.status, 'upcoming')
  assert.equal(v.tone, 'neutral')
  assert.deepEqual(v.tiles, [])
})
