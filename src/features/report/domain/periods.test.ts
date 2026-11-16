/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { REPORT_PERIODS, REPORT_PERIOD_LABEL_KEY, isOverviewPeriod, sharePercent } from './periods.ts'
import { resources } from '../../../i18n/resources.ts'

test('every report period has a label in both languages', () => {
  for (const period of REPORT_PERIODS) {
    const [ns, key] = REPORT_PERIOD_LABEL_KEY[period].split(':')
    for (const lang of ['es', 'en'] as const) {
      assert.ok((resources[lang][ns as 'common'] as Record<string, string>)[key], `${lang} ${period}`)
    }
  }
})

test('reports extend the overview periods', () => {
  assert.equal(isOverviewPeriod('today'), true)
  assert.equal(isOverviewPeriod('year'), false)
  assert.ok(REPORT_PERIODS.includes('lastMonth'))
})

test('share of sales is a percent clamped to 0–100 with one decimal', () => {
  assert.equal(sharePercent(25, 200), 12.5)
  assert.equal(sharePercent(5, 0), 0)
  assert.equal(sharePercent(300, 200), 100)
  assert.equal(sharePercent(-5, 200), 0)
})
