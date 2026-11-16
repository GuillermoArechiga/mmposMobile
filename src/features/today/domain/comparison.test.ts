/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { activeHours, changeTone } from './comparison.ts'
import { DEFAULT_PERIOD, PERIODS, PERIOD_LABEL_KEY, isLivePeriod } from './periods.ts'
import { resources } from '../../../i18n/resources.ts'

test('growth is success, decline is error, flat or unknown is neutral', () => {
  assert.equal(changeTone(12.5), 'success')
  assert.equal(changeTone(-3), 'error')
  assert.equal(changeTone(0), 'neutral')
  assert.equal(changeTone(null), 'neutral')
  assert.equal(changeTone(Number.NaN), 'neutral')
})

test('the hourly chart drops empty hours at both ends but keeps gaps inside', () => {
  const hours = Array.from({ length: 24 }, (_, hour) => ({ hour, netSales: [9, 10, 13].includes(hour) ? 100 : 0 }))
  assert.deepEqual(
    activeHours(hours).map((h) => h.hour),
    [9, 10, 11, 12, 13]
  )
  assert.deepEqual(activeHours(hours.map((h) => ({ ...h, netSales: 0 }))), [])
})

test('every period has a label in both languages, and only "today" auto-refreshes', () => {
  assert.ok(PERIODS.includes(DEFAULT_PERIOD))
  for (const period of PERIODS) {
    const [ns, key] = PERIOD_LABEL_KEY[period].split(':')
    for (const lang of ['es', 'en'] as const) {
      assert.ok((resources[lang][ns as 'common'] as Record<string, string>)[key], `${lang} ${period}`)
    }
  }
  assert.deepEqual(PERIODS.filter(isLivePeriod), ['today'])
})
