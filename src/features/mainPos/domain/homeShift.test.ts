/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { describeShift, durationParts, greetingFor, licenceDaysLeft } from './homeShift.ts'

const NOW = Date.parse('2026-12-29T18:00:00Z')
const ago = (hours: number) => new Date(NOW - hours * 3_600_000).toISOString()

test('a shift is open, or stale once it passes a day', () => {
  assert.deepEqual(describeShift(null, NOW), { state: 'none' })
  assert.equal(describeShift({ openedAt: ago(5) }, NOW).state, 'open')
  assert.deepEqual({ ...describeShift({ openedAt: ago(50) }, NOW), openedAt: null }, { state: 'stale', days: 2, elapsed: 50 * 3_600_000, openedAt: null })
  // Without a time it is still an open shift.
  assert.equal(describeShift({}, NOW).state, 'open')
})

test('how long it has been open reads in its two largest units', () => {
  assert.deepEqual(durationParts(59 * 60_000), {
    unit: 'minutes',
    d: 0,
    h: 0,
    m: 59
  })
  assert.deepEqual(durationParts(125 * 60_000), {
    unit: 'hours',
    d: 0,
    h: 2,
    m: 5
  })
  assert.deepEqual(durationParts(50 * 3_600_000), {
    unit: 'days',
    d: 2,
    h: 2,
    m: 0
  })
  assert.equal(durationParts(-1).m, 0)
})

test('the greeting follows the clock, and the licence warns from two weeks before', () => {
  assert.deepEqual([greetingFor(11), greetingFor(12), greetingFor(17)], ['goodMorning', 'goodAfternoon', 'goodEvening'])
  assert.equal(licenceDaysLeft(ago(-24 * 14), NOW), 14)
  assert.equal(licenceDaysLeft(ago(-24 * 15), NOW), null)
  assert.equal(licenceDaysLeft(ago(48), NOW), null)
  assert.equal(licenceDaysLeft(null, NOW), null)
})
