/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildPaceRows, changePct, goalProgress, hourWindow, peakHour, throughHour, type Pace } from './todayModel.ts'

const hours = (sales: Record<number, number>) =>
  Array.from({ length: 24 }, (_, hour) => ({ hour, label: `${hour}`, orderCount: sales[hour] ? 1 : 0, netSales: sales[hour] ?? 0 }))

const pace: Pace = { currentHour: 14, today: hours({ 10: 100, 12: 200 }), yesterday: hours({ 9: 50, 10: 100, 15: 400 }), lastWeek: hours({}) }

test('an unfinished day is compared with the same hours of the reference day, not its full total', () => {
  assert.equal(throughHour(pace.today, 14).sales, 300)
  assert.equal(throughHour(pace.yesterday, 14).sales, 150) // the 400 at 15:00 has not happened "yet"
  assert.equal(throughHour(pace.yesterday, 23).sales, 550)
})

test('change percent is null with nothing to compare, signed otherwise', () => {
  assert.equal(changePct(300, 150), 100)
  assert.equal(changePct(75, 150), -50)
  assert.equal(changePct(10, 0), null)
})

test('the chart window runs from just before the first sale to just after the last (or now)', () => {
  assert.deepEqual(hourWindow(pace), [8, 16])
  assert.deepEqual(hourWindow({ ...pace, today: hours({}), yesterday: hours({}) }), [8, 22]) // no sales anywhere
})

test('pace rows are running totals; today stops at the current hour', () => {
  const rows = buildPaceRows(pace)
  assert.equal(rows[0].label, '08:00')
  const at = (h: number) => rows.find((r) => r.hour === h)!
  assert.equal(at(12).today, 300)
  assert.equal(at(14).today, 300)
  assert.equal(at(15).today, null)
  assert.equal(at(15).yesterday, 550)
  assert.equal(at(10).lastWeek, 0)
})

test('the busiest hour', () => {
  assert.equal(peakHour(pace.today)?.hour, 12)
  assert.equal(peakHour(hours({})), null)
})

test('daily goal: progress is capped, and the colour says how it is going', () => {
  assert.deepEqual(goalProgress(500, 1000), { pct: 50, reached: false, tone: 'warning' })
  assert.deepEqual(goalProgress(100, 1000), { pct: 10, reached: false, tone: 'error' })
  assert.deepEqual(goalProgress(1500, 1000), { pct: 100, reached: true, tone: 'success' })
  assert.equal(goalProgress(10, 0).reached, false)
})
