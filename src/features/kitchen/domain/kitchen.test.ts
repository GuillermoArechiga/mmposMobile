/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { kitchenBoardSchema, moveAnswerSchema, stationsAnswerSchema } from '../schemas.ts'
import {
  ALL_STATIONS,
  boardPath,
  initials,
  isRemoval,
  cardButton,
  comesInParts,
  itemMove,
  longestWait,
  minutesOpen,
  modifierText,
  quantityText,
  quantityWidth,
  resolveStation,
  shortId,
  splitBoard,
  splitItems,
  stationIdOf,
  urgencyFor,
  waitLabel
} from './kitchen.ts'

const NOW = new Date('2026-12-02T12:00:00Z').getTime()
const ago = (minutes: number) => new Date(NOW - minutes * 60000).toISOString()
const order = (id: string, status: string, createdAt: string | null) => ({ id, status, createdAt, readyAt: null, tableName: null, notes: null, items: [], assignedTo: null })

test('time waited: whole minutes, never negative, never NaN', () => {
  assert.equal(minutesOpen(ago(0), NOW), 0)
  assert.equal(minutesOpen(ago(7), NOW), 7)
  assert.equal(minutesOpen(ago(95), NOW), 95)
  assert.equal(minutesOpen(new Date(NOW + 5 * 60000).toISOString(), NOW), 0) // a clock a little ahead of the main's
  assert.equal(minutesOpen(null, NOW), 0)
  assert.equal(minutesOpen('not a date', NOW), 0)
})

test('the waiting time reads at a glance: minutes, then hours and minutes', () => {
  assert.equal(waitLabel(0), '<1 min')
  assert.equal(waitLabel(7), '7 min')
  assert.equal(waitLabel(59), '59 min')
  assert.equal(waitLabel(60), '1 h')
  assert.equal(waitLabel(65), '1 h 05 min')
  assert.equal(waitLabel(Number.NaN), '<1 min')
  assert.equal(waitLabel(-3), '<1 min')
})

test('the longest wait of a column is the number the kitchen watches', () => {
  assert.equal(longestWait([order('a', 'PENDING', ago(4)), order('b', 'PENDING', ago(18)), order('c', 'PENDING', null)], NOW), 18)
  assert.equal(longestWait([], NOW), 0)
})

test('urgency follows the desktop: ok under 10 minutes, late from 10, overdue from 20', () => {
  assert.equal(urgencyFor(0), 'ok')
  assert.equal(urgencyFor(9), 'ok')
  assert.equal(urgencyFor(10), 'late')
  assert.equal(urgencyFor(19), 'late')
  assert.equal(urgencyFor(20), 'overdue')
  assert.equal(urgencyFor(300), 'overdue')
})

test('the board has three columns, the order that waited longest first, and ignores anything else', () => {
  const board = splitBoard([
    order('new-2', 'PENDING', ago(2)),
    order('cook-1', 'IN_PROGRESS', ago(12)),
    order('new-1', 'PENDING', ago(9)),
    order('paid', 'PAID', ago(60)),
    order('done', 'READY', ago(15)),
    order('cook-2', 'IN_PROGRESS', ago(30))
  ])
  assert.deepEqual(
    board.PENDING.map((o) => o.id),
    ['new-1', 'new-2']
  )
  assert.deepEqual(
    board.IN_PROGRESS.map((o) => o.id),
    ['cook-2', 'cook-1']
  )
  assert.deepEqual(
    board.READY.map((o) => o.id),
    ['done']
  )
  assert.deepEqual(splitBoard([]), { PENDING: [], IN_PROGRESS: [], READY: [] })
})

test('splitting never changes the list it was given', () => {
  const orders = [order('b', 'PENDING', ago(1)), order('a', 'PENDING', ago(5))]
  splitBoard(orders)
  assert.deepEqual(
    orders.map((o) => o.id),
    ['b', 'a']
  )
})

test('the ticket reference, modifiers and quantities read like the desktop', () => {
  assert.equal(shortId('abcdef12-3456'), 'ABCDEF12')
  assert.equal(modifierText({ action: 'ADD', name: 'Extra queso' }), '+ Extra queso')
  assert.equal(modifierText({ action: 'NORMAL', name: 'Con hielo' }), '+ Con hielo')
  assert.equal(modifierText({ action: 'REMOVE', name: 'Sin cebolla' }), '✕ Sin cebolla')
  // The main stores a taken-out ingredient as NO, an addition as EXTRA.
  assert.equal(modifierText({ action: 'NO', name: 'Sin cebolla' }), '✕ Sin cebolla')
  assert.equal(modifierText({ action: 'EXTRA', name: 'Queso' }), '+ Queso')
  assert.equal(isRemoval('NO'), true)
  assert.equal(isRemoval('NORMAL'), false)
  assert.equal(quantityText(2), '2×')
  assert.equal(quantityText(1.2345), '1.23×')
})

test('the main’s answer is read tolerantly: missing fields get safe defaults, extra ones are ignored', () => {
  const board = kitchenBoardSchema.parse({
    ok: true,
    timestamp: 1,
    orders: [
      {
        id: 'o1',
        tableId: 't1',
        status: 'PENDING',
        notes: '',
        createdAt: '2026-12-02T11:50:00Z',
        tableName: 'Mesa 4',
        items: [
          { id: 'i1', quantity: '2', name: 'Taco', variationName: null, modifiers: [{ action: 'REMOVE', name: 'Cebolla' }] },
          { id: 'i2', quantity: 1, name: null }
        ]
      },
      { id: 'o2', status: 'IN_PROGRESS' }
    ]
  })
  assert.equal(board.orders.length, 2)
  const first = board.orders[0]
  assert.equal(first?.tableName, 'Mesa 4')
  assert.equal(first?.notes, null)
  assert.equal(first?.items[0]?.quantity, 2)
  assert.equal(first?.items[0]?.variationName, null)
  assert.deepEqual(first?.items[0]?.modifiers, [{ action: 'REMOVE', name: 'Cebolla' }])
  assert.equal(first?.items[1]?.name, '')
  assert.deepEqual(first?.items[1]?.modifiers, [])
  assert.deepEqual(board.orders[1]?.items, [])
  assert.equal(board.orders[1]?.createdAt, null)
})

const stations = [
  { id: 's1', name: 'Cocina 1', isDefault: true },
  { id: 's2', name: 'Barra', isDefault: false }
]

test('a kitchen with no stations is one kitchen: nothing to choose', () => {
  assert.deepEqual(resolveStation([], null), { kind: 'single' })
  assert.deepEqual(resolveStation([], 's1'), { kind: 'single' })
  assert.equal(stationIdOf({ kind: 'single' }), null)
})

test('with stations a display chooses one, or the whole kitchen, and is asked again if its station is gone', () => {
  assert.deepEqual(resolveStation(stations, null), { kind: 'choose' })
  assert.deepEqual(resolveStation(stations, 'deleted'), { kind: 'choose' })
  assert.deepEqual(resolveStation(stations, ALL_STATIONS), { kind: 'all' })
  const choice = resolveStation(stations, 's2')
  assert.deepEqual(choice, { kind: 'station', station: stations[1] })
  assert.equal(stationIdOf(choice), 's2')
  assert.equal(stationIdOf({ kind: 'all' }), null)
  assert.equal(stationIdOf({ kind: 'choose' }), null)
})

test('the board is asked for with the station, encoded', () => {
  assert.equal(boardPath(null), '/display/kitchen')
  assert.equal(boardPath('s1'), '/display/kitchen?station=s1')
  assert.equal(boardPath('a b&c'), '/display/kitchen?station=a%20b%26c')
})

test('a weight is said in grams or kilos, and every name of the card starts after the widest amount', () => {
  assert.equal(quantityText(0.35, true), '350 g')
  assert.equal(quantityText(1.25, true), '1.25 kg')
  assert.equal(quantityText(0.9999, true), '1 kg')
  const line = (quantity: number, soldByWeight: boolean) => ({ quantity, soldByWeight })
  assert.equal(quantityWidth([line(0.35, true), line(1, false)]), 5)
  assert.equal(quantityWidth([line(1, false)]), 2)
  assert.equal(quantityWidth([]), 2)
})

test('initials for the avatar', () => {
  assert.equal(initials('Luis Pérez'), 'LP')
  assert.equal(initials('ana'), 'A')
  assert.equal(initials('María del Carmen López'), 'ML')
  assert.equal(initials('  '), '?')
})

test('the main’s answers about stations and who has an order are read tolerantly', () => {
  const board = kitchenBoardSchema.parse({
    orders: [
      { id: 'o1', status: 'PENDING', assignedTo: { id: 'u1', name: 'Luis X', role: 'KITCHEN_HELPER', assignedAt: '2026-12-02T10:00:00Z' } },
      { id: 'o2', status: 'PENDING' }
    ]
  })
  assert.deepEqual(board.orders[0]?.assignedTo, { id: 'u1', name: 'Luis X', role: 'KITCHEN_HELPER', assignedAt: '2026-12-02T10:00:00Z' })
  assert.equal(board.orders[1]?.assignedTo, null)
  assert.deepEqual(stationsAnswerSchema.parse({ ok: true, stations: [{ id: 's1', name: 'Barra', isDefault: 1 }] }).stations, [{ id: 's1', name: 'Barra', isDefault: true }])
  assert.deepEqual(stationsAnswerSchema.parse({}).stations, [])
  assert.deepEqual(moveAnswerSchema.parse({ ok: true, status: 'READY' }), { ok: true, error: null, status: 'READY' })
  assert.equal(moveAnswerSchema.parse({ ok: false, error: 'ORDER_NOT_IN_KITCHEN' }).ok, false)
})

test('a tap on one product moves only that one, one at a time when there are several', () => {
  const item = (stage: string, quantity: number, soldByWeight = false) => ({ stage, quantity, soldByWeight })
  assert.deepEqual(itemMove(item('PENDING', 4), 'IN_PROGRESS'), { step: 'start', label: 'start' })
  assert.deepEqual(itemMove(item('IN_PROGRESS', 4), 'IN_PROGRESS'), { step: 'ready', label: 'ready' })
  assert.equal(itemMove(item('READY', 1), 'IN_PROGRESS').step, 'undo')
  assert.equal(itemMove(item('READY', 1), 'READY').step, 'deliver')
})

test('only several pieces being prepared can come out one at a time', () => {
  const item = (stage: string, quantity: number, soldByWeight = false) => ({ stage, quantity, soldByWeight })
  assert.equal(comesInParts(item('IN_PROGRESS', 4)), true)
  assert.equal(comesInParts(item('IN_PROGRESS', 1)), false)
  assert.equal(comesInParts(item('IN_PROGRESS', 1.25, true)), false)
  assert.equal(comesInParts(item('PENDING', 4)), false)
  assert.equal(comesInParts(item('READY', 4)), false)
})

test('what is done is apart from what is left, and the button says when it moves several products', () => {
  const items = [{ stage: 'READY' }, { stage: 'IN_PROGRESS' }, { stage: 'PENDING' }]
  assert.deepEqual(splitItems(items, 'IN_PROGRESS'), { left: [items[1], items[2]], done: [items[0]] })
  assert.deepEqual(splitItems([items[0]], 'READY'), { left: [items[0]], done: [] })
  assert.deepEqual([cardButton('PENDING', 3), cardButton('IN_PROGRESS', 1), cardButton('IN_PROGRESS', 2), cardButton('READY', 1), cardButton('READY', 2)], ['start', 'ready', 'allReady', 'deliver', 'allDelivered'])
})
