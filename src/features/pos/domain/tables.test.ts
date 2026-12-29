/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { areasOf, buildFloor, busyByArea, countByStatus, elapsedLabel, filterFloor, pickArea, TABLE_STATUSES } from './tables.ts'

const NOW = new Date('2026-12-02T12:00:00Z').getTime()
const ago = (minutes: number) => new Date(NOW - minutes * 60000).toISOString()

test('time open: minutes, then hours and minutes, then days', () => {
  assert.equal(elapsedLabel(ago(0), NOW), '<1 min')
  assert.equal(elapsedLabel(ago(1), NOW), '1 min')
  assert.equal(elapsedLabel(ago(59), NOW), '59 min')
  assert.equal(elapsedLabel(ago(60), NOW), '1 h')
  assert.equal(elapsedLabel(ago(65), NOW), '1 h 05 min')
  assert.equal(elapsedLabel(ago(23 * 60 + 59), NOW), '23 h 59 min')
  assert.equal(elapsedLabel(ago(24 * 60), NOW), '1 d')
  assert.equal(elapsedLabel(ago(3 * 24 * 60 + 600), NOW), '3 d')
})

test('time open never goes negative, and a bad date says nothing', () => {
  assert.equal(elapsedLabel(new Date(NOW + 5 * 60000).toISOString(), NOW), '<1 min')
  assert.equal(elapsedLabel(null, NOW), null)
  assert.equal(elapsedLabel(undefined, NOW), null)
  assert.equal(elapsedLabel('', NOW), null)
  assert.equal(elapsedLabel('not a date', NOW), null)
})

const tables = [
  { id: 't1', isActive: true, areaName: 'Patio' },
  { id: 't2', isActive: true, areaName: 'Patio' },
  { id: 't3', isActive: true, areaName: 'Interior' },
  { id: 't4', isActive: true, areaName: null },
  { id: 'off', isActive: false, areaName: 'Patio' }
]
const orders = [
  { id: 'o2', tableId: 't2', status: 'IN_PROGRESS', createdAt: ago(30) },
  { id: 'o3', tableId: 't3', status: 'BILLING', createdAt: ago(90) },
  { id: 'old', tableId: 't1', status: 'PAID', createdAt: ago(300) }
]

test('the floor lists the active tables with the order on each and its status', () => {
  const floor = buildFloor(tables, orders)
  assert.deepEqual(
    floor.map((f) => [f.table.id, f.status, f.order?.id ?? null]),
    [
      ['t1', 'FREE', null], // a paid order no longer holds the table
      ['t2', 'OCCUPIED', 'o2'],
      ['t3', 'BILLING', 'o3'],
      ['t4', 'FREE', null]
    ]
  )
})

test('counts every status, including the ones with no tables', () => {
  assert.deepEqual(countByStatus(buildFloor(tables, orders)), {
    FREE: 2,
    OCCUPIED: 1,
    HOLD: 0,
    BILLING: 1
  })
  assert.deepEqual(TABLE_STATUSES, ['FREE', 'OCCUPIED', 'HOLD', 'BILLING'])
})

test('filters by area and status, each optional', () => {
  const floor = buildFloor(tables, orders)
  const ids = (area: string | null, status: Parameters<typeof filterFloor>[1]['status']) => filterFloor(floor, { area, status }).map((f) => f.table.id)
  assert.deepEqual(ids(null, null), ['t1', 't2', 't3', 't4'])
  assert.deepEqual(ids('Patio', null), ['t1', 't2'])
  assert.deepEqual(ids(null, 'FREE'), ['t1', 't4'])
  assert.deepEqual(ids('Patio', 'FREE'), ['t1'])
  assert.deepEqual(ids('', null), ['t4']) // tables without an area
  assert.deepEqual(ids(null, 'HOLD'), [])
})

test('each area says how many of its tables are taken', () => {
  assert.deepEqual(busyByArea(buildFloor(tables, orders)), { Patio: { taken: 1, total: 2 }, Interior: { taken: 1, total: 1 }, '': { taken: 0, total: 1 } })
})

test('areas are alphabetical with "no area" last', () => {
  assert.deepEqual(areasOf(buildFloor(tables, orders)), ['Interior', 'Patio', ''])
})

test('there is no "all areas" view: the chosen area, else the first, else nothing', () => {
  const areas = ['Interior', 'Patio', '']
  assert.equal(pickArea(areas, null), 'Interior')
  assert.equal(pickArea(areas, 'Patio'), 'Patio')
  assert.equal(pickArea(areas, ''), '')
  // A chosen area that no longer exists falls back to the first.
  assert.equal(pickArea(areas, 'Terraza'), 'Interior')
  assert.equal(pickArea([], null), null)
})
