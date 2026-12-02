/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { kitchenBoardSchema } from '../schemas.ts'
import { minutesOpen, modifierText, quantityText, shortId, splitBoard, urgencyFor } from './kitchen.ts'

const NOW = new Date('2026-12-02T12:00:00Z').getTime()
const ago = (minutes: number) => new Date(NOW - minutes * 60000).toISOString()
const order = (id: string, status: string, createdAt: string | null) => ({ id, status, createdAt, tableName: null, notes: null, items: [] })

test('time waited: whole minutes, never negative, never NaN', () => {
  assert.equal(minutesOpen(ago(0), NOW), 0)
  assert.equal(minutesOpen(ago(7), NOW), 7)
  assert.equal(minutesOpen(ago(95), NOW), 95)
  assert.equal(minutesOpen(new Date(NOW + 5 * 60000).toISOString(), NOW), 0) // a clock a little ahead of the main's
  assert.equal(minutesOpen(null, NOW), 0)
  assert.equal(minutesOpen('not a date', NOW), 0)
})

test('urgency follows the desktop: ok under 10 minutes, late from 10, overdue from 20', () => {
  assert.equal(urgencyFor(0), 'ok')
  assert.equal(urgencyFor(9), 'ok')
  assert.equal(urgencyFor(10), 'late')
  assert.equal(urgencyFor(19), 'late')
  assert.equal(urgencyFor(20), 'overdue')
  assert.equal(urgencyFor(300), 'overdue')
})

test('the board has two columns, the order that waited longest first, and ignores anything else', () => {
  const board = splitBoard([
    order('new-2', 'PENDING', ago(2)),
    order('cook-1', 'IN_PROGRESS', ago(12)),
    order('new-1', 'PENDING', ago(9)),
    order('paid', 'PAID', ago(60)),
    order('cook-2', 'IN_PROGRESS', ago(30))
  ])
  assert.deepEqual(
    board.pending.map((o) => o.id),
    ['new-1', 'new-2']
  )
  assert.deepEqual(
    board.inProgress.map((o) => o.id),
    ['cook-2', 'cook-1']
  )
  assert.deepEqual(splitBoard([]), { pending: [], inProgress: [] })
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
  assert.equal(quantityText(2), '2×')
  assert.equal(quantityText(0.5), '0.5×')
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
