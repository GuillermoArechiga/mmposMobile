/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { chairPositions, contentBox, FLOOR_W, floorFor, hasPlan, parseLayout, planScale } from './floorPlan.ts'

const plan = JSON.stringify({
  v: 1,
  elements: [
    {
      id: 'z',
      kind: 'zone',
      x: 0,
      y: 0,
      w: 400,
      h: 300,
      r: 0,
      label: 'Terraza'
    },
    {
      id: 'e1',
      kind: 'table',
      tableId: 't1',
      shape: 'round',
      x: 100,
      y: 100,
      w: 80,
      h: 80,
      r: 0
    },
    { id: 'b', kind: 'bar', x: 400, y: 600, w: 300, h: 60, r: 0 },
    {
      id: 'gone',
      kind: 'table',
      tableId: 'deleted',
      x: 600,
      y: 100,
      w: 80,
      h: 80,
      r: 0
    }
  ]
})
const tables = [
  { id: 't1', seats: 4 },
  { id: 't2', seats: 1 }
]

test('reading a plan never throws and drops what cannot be drawn', () => {
  assert.deepEqual(parseLayout('oops'), { elements: [] })
  assert.deepEqual(parseLayout(null), { elements: [] })
  const read = parseLayout(
    JSON.stringify({
      elements: [{ kind: 'ufo' }, { kind: 'table' }, { kind: 'table', tableId: 'a', shape: 'hexagon' }, { kind: 'table', tableId: 'a' }]
    })
  )
  assert.equal(read.elements.length, 1)
  assert.equal(read.elements[0]?.shape, 'square')
  assert.equal(hasPlan(plan), true)
  assert.equal(hasPlan(null), false)
})

test('elements are kept on the floor', () => {
  const [wall] = parseLayout(
    JSON.stringify({
      elements: [{ id: 'w', kind: 'wall', x: 9999, y: -5, w: 99999, h: 0 }]
    })
  ).elements
  assert.ok(wall)
  assert.equal(wall.w, FLOOR_W)
  assert.equal(wall.x, 0)
  assert.equal(wall.y, 0)
  assert.ok(wall.h > 0)
})

test('the floor shows every table: deleted ones dropped, unplaced ones given a free spot', () => {
  const floor = floorFor(parseLayout(plan), tables)
  const placed = floor.filter((el) => el.kind === 'table').map((el) => el.tableId)
  assert.deepEqual(placed.sort(), ['t1', 't2'])
  const auto = floor.find((el) => el.tableId === 't2')
  assert.equal(auto?.shape, 'stool')
  // zones first, tables last
  assert.equal(floor[0]?.kind, 'zone')
  assert.equal(floor.at(-1)?.kind, 'table')
})

test('a phone shows the used part of the floor, never smaller than tappable', () => {
  const box = contentBox(floorFor(parseLayout(plan), tables))
  assert.equal(box.x, 0)
  assert.ok(box.w < FLOOR_W)
  assert.equal(contentBox([]).w, FLOOR_W)
  assert.equal(planScale({ x: 0, y: 0, w: 400, h: 300 }, 400), 1)
  assert.equal(planScale({ x: 0, y: 0, w: 1200, h: 800 }, 360), 0.6)
})

test('chairs: one per seat, none on a stool', () => {
  assert.equal(chairPositions('round', 80, 80, 6).length, 6)
  assert.equal(chairPositions('square', 80, 80, 4).length, 4)
  assert.equal(chairPositions('stool', 40, 40, 1).length, 0)
})
