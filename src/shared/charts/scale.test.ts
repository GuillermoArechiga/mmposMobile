/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { donutSegments, bandX, linePath, nearestIndex, niceTicks, pointX, runs, visibleLabels } from './scale.ts'

test('axis maxima are round numbers that cover the data', () => {
  assert.deepEqual(niceTicks(0).ticks.slice(0, 2), [0, 0.25])
  const t = niceTicks(1830)
  assert.ok(t.max >= 1830 && t.ticks[0] === 0 && t.ticks.at(-1) === t.max)
  assert.deepEqual(niceTicks(100).ticks, [0, 25, 50, 75, 100])
  assert.deepEqual(niceTicks(9).ticks.slice(-1), [10])
})

test('points and bands are laid out evenly; a lone point is centred', () => {
  assert.equal(pointX(0, 5, 10, 100), 10)
  assert.equal(pointX(4, 5, 10, 100), 110)
  assert.equal(pointX(0, 1, 10, 100), 60)
  assert.equal(bandX(0, 4, 0, 100), 12.5)
  assert.equal(bandX(3, 4, 0, 100), 87.5)
})

test('a touch picks the nearest point or the band it is in, clamped to the plot', () => {
  assert.equal(nearestIndex(60, 5, 10, 100, false), 2)
  assert.equal(nearestIndex(-50, 5, 10, 100, false), 0)
  assert.equal(nearestIndex(999, 5, 10, 100, false), 4)
  assert.equal(nearestIndex(35, 4, 10, 100, true), 1)
  assert.equal(nearestIndex(10, 0, 10, 100, true), null)
})

test('gaps split a series so a line is drawn only where there is data', () => {
  assert.deepEqual(runs([1, 2, null, 4, undefined, 6, 7]).map((r) => r.map((p) => p.index)), [[0, 1], [3], [5, 6]])
  assert.deepEqual(runs([null, null]), [])
})

test('paths: straight segments, and a single point still draws', () => {
  assert.equal(linePath([]), '')
  assert.equal(linePath([{ x: 1, y: 2 }, { x: 3, y: 4 }]), 'M1.0 2.0 L3.0 4.0')
  assert.equal(linePath([{ x: 1, y: 2 }]), 'M1.0 2.0 L1.0 2.0')
})

test('long axes show about maxLabels labels', () => {
  assert.equal(visibleLabels(5, 7).every(Boolean), true)
  const shown = visibleLabels(24, 6).filter(Boolean).length
  assert.ok(shown >= 5 && shown <= 7, String(shown))
})

test('donut segments: one path per positive part, none for zero, a full single part still draws', () => {
  const parts = donutSegments([50, 0, 50], 80, 50, 2)
  assert.equal(parts[1], null)
  assert.ok(parts[0] && parts[2] && parts[0] !== parts[2])
  assert.ok(donutSegments([10], 80, 50, 2)[0]?.includes('A80 80'))
  assert.deepEqual(donutSegments([0, 0], 80, 50), [null, null])
})
