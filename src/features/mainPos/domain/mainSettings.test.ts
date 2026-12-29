/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { MainTable } from '../schemas.ts'
import { cashCountOf, countResult, dayBounds } from './shiftHistory.ts'
import { inOrder, moveBy, nextTableName, NO_AREA, tableGroups } from './tableList.ts'

const table = (id: string, name: string, more: Partial<MainTable> = {}): MainTable => ({
  id,
  name,
  seats: 4,
  areaId: null,
  position: null,
  isActive: true,
  deletedAt: null,
  ...more
})

test('tables come by area in the chosen order, the ones off the POS last, and loose ones only if there are any', () => {
  const areas = [
    { id: 'b', name: 'Barra', position: 2 },
    { id: 's', name: 'Salón', position: 1 }
  ]
  const tables = [
    table('10', 'Mesa 10', { areaId: 's' }),
    table('2', 'Mesa 2', { areaId: 's' }),
    table('1', 'Mesa 1', { areaId: 's', position: 1, isActive: false }),
    table('x', 'Mesa 9', { deletedAt: '2026-01-01' })
  ]
  const shape = (rows: MainTable[]) => tableGroups(rows, areas).map((g) => [g.id, g.active.map((t) => t.id), g.inactive.map((t) => t.id)])
  assert.deepEqual(shape(tables), [
    ['s', ['2', '10'], ['1']],
    ['b', [], []]
  ])
  // Its area was deleted: it is loose, not lost.
  assert.deepEqual(shape([table('z', 'Mesa 3', { areaId: 'gone' })]).at(-1), [NO_AREA, ['z'], []])
  assert.deepEqual(
    inOrder([table('b', 'B', { position: 2 }), table('a', 'A', { position: 1 })]).map((t) => t.id),
    ['a', 'b']
  )
})

test('moving goes one place and stops at the ends', () => {
  assert.deepEqual(moveBy(['a', 'b', 'c'], 'b', -1), ['b', 'a', 'c'])
  assert.deepEqual(moveBy(['a', 'b', 'c'], 'c', 1), ['a', 'b', 'c'])
  assert.deepEqual(moveBy(['a'], 'nope', 1), ['a'])
})

test('a new table is named after the highest one', () => {
  assert.equal(nextTableName('Mesa', []), 'Mesa 1')
  assert.equal(nextTableName('Mesa', [{ name: 'mesa 4' }, { name: 'Mesa 11' }, { name: 'Mesa alta' }, { name: 'Barra 30' }]), 'Mesa 12')
})

test('the count of a closed shift is what it saved; an old or open one is worked out', () => {
  const shift = {
    status: 'CLOSED',
    totals: {
      cash: 200,
      total: 300,
      orderCount: 3,
      paidOrderCount: 3,
      byMethod: {}
    },
    expenses: { total: 50, items: [] }
  }
  const drawer = {
    openingCash: 100,
    closingCash: 240,
    expectedCash: null,
    cashSales: null,
    withdrawals: null,
    difference: null
  }
  assert.deepEqual(cashCountOf({ ...shift, cashSession: drawer }), {
    opening: 100,
    cashSales: 200,
    expenses: 50,
    expected: 250,
    counted: 240,
    difference: -10
  })
  assert.equal(
    cashCountOf({
      ...shift,
      cashSession: { ...drawer, expectedCash: 245, difference: -5 }
    }).difference,
    -5
  )
  const open = cashCountOf({
    ...shift,
    status: 'OPEN',
    cashSession: { ...drawer, closingCash: null }
  })
  assert.deepEqual([open.counted, open.difference, open.expected], [null, null, 250])
  assert.deepEqual([countResult(0.004), countResult(-1), countResult(1)], ['exact', 'short', 'over'])
})

test('a day is from midnight to midnight here, also across the end of a month', () => {
  const { from, to } = dayBounds('2026-12-31')
  assert.deepEqual([new Date(from).getHours(), new Date(to).getDate(), new Date(to).getFullYear()], [0, 1, 2027])
})
