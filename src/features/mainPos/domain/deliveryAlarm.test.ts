import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ANSWER_WINDOW_MS, shouldRing } from './deliveryAlarm.ts'

const now = Date.parse('2026-12-28T12:00:00.000Z')
const order = (deliveryStatus: string, ageMs: number) => ({ deliveryStatus, createdAt: new Date(now - ageMs).toISOString() })

test('rings for a new order only while it can still be answered', () => {
  assert.equal(shouldRing([order('NEW', 1000)], now), true)
  assert.equal(shouldRing([order('ACCEPTED', 1000)], now), false)
  assert.equal(shouldRing([order('NEW', ANSWER_WINDOW_MS + 1)], now), false)
  assert.equal(shouldRing([], now), false)
})
