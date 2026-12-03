/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cellWidth, columnsFor, EXPANDED_MIN, gutterFor, hasSidebar, isSplit, MEDIUM_MIN, SPLIT_MIN, windowClassFor } from './windowClass.ts'

test('phones are compact; small tablets and iPad portrait medium; big tablets and iPad landscape expanded', () => {
  // Real devices (dp): iPhone SE / 15 / Pro Max, Android phone, 7" tablet, iPad mini, iPad 10.9" portrait / landscape, iPad Pro 12.9", 10" Android
  assert.equal(windowClassFor(320), 'compact')
  assert.equal(windowClassFor(390), 'compact')
  assert.equal(windowClassFor(430), 'compact')
  assert.equal(windowClassFor(599), 'compact')
  assert.equal(windowClassFor(600), 'medium')
  assert.equal(windowClassFor(744), 'medium') // iPad mini portrait
  assert.equal(windowClassFor(820), 'medium') // iPad Air portrait
  assert.equal(windowClassFor(834), 'medium') // iPad Pro 11" portrait
  assert.equal(windowClassFor(840), 'expanded')
  assert.equal(windowClassFor(1024), 'expanded') // iPad landscape
  assert.equal(windowClassFor(1366), 'expanded') // iPad Pro 12.9" landscape
  assert.equal(windowClassFor(1280), 'expanded') // 10" Android landscape
})

test('a bad width never breaks the layout', () => {
  assert.equal(windowClassFor(Number.NaN), 'compact')
  assert.equal(windowClassFor(0), 'compact')
  assert.equal(columnsFor(Number.NaN, 160, 12), 1)
  assert.equal(columnsFor(0, 160, 12), 1)
  assert.equal(columnsFor(300, 0, 12), 1)
  assert.equal(isSplit(Number.NaN), false)
})

test('the thresholds line up: the sidebar needs a tablet, the split POS fits an iPad portrait', () => {
  assert.ok(MEDIUM_MIN < SPLIT_MIN && SPLIT_MIN < EXPANDED_MIN)
  assert.equal(isSplit(699), false)
  assert.equal(isSplit(SPLIT_MIN), true)
  assert.equal(isSplit(744), true)
  assert.equal(hasSidebar(834), false)
  assert.equal(hasSidebar(1024), true)
})

test('the page margin grows with the screen', () => {
  assert.equal(gutterFor('compact', 16), 16)
  assert.equal(gutterFor('medium', 16), 24)
  assert.equal(gutterFor('expanded', 16), 32)
})

test('grid columns: two on a phone, more on a tablet, capped', () => {
  // A 358 dp phone column (390 minus gutters), tiles of at least 150 with 12 between.
  assert.equal(columnsFor(358, 150, 12), 2)
  assert.equal(columnsFor(320, 150, 12), 2) // the narrowest phones still fit two
  assert.equal(columnsFor(300, 150, 12), 1) // narrower than that: one column rather than squeezed tiles
  assert.equal(columnsFor(776, 150, 12), 4) // iPad portrait page
  assert.equal(columnsFor(776, 150, 12, 3), 3) // capped (six KPI tiles read best as 3 + 3)
  assert.equal(columnsFor(1040, 150, 12), 6)
  assert.equal(columnsFor(100, 150, 12), 1)
})

test('cells fill the row exactly, never overflowing it', () => {
  for (const width of [320, 358, 700, 776, 1040]) {
    for (const columns of [1, 2, 3, 4, 6]) {
      const cell = cellWidth(width, columns, 12)
      assert.ok(cell * columns + 12 * (columns - 1) <= width, `${width} / ${columns}`)
      assert.ok(cell >= 0)
    }
  }
  assert.equal(cellWidth(358, 2, 12), 173)
  assert.equal(cellWidth(-5, 2, 12), 0)
})
