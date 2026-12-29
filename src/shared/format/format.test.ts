/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { formatDate, formatMoney, formatNumber, formatPercent, formatSignedPercent, formatTime } from './format.ts'

test('money has two decimals, the business currency and a true minus sign', () => {
  assert.equal(formatMoney(1234.5, 'en', 'USD'), '$1,234.50')
  assert.equal(formatMoney(-5, 'en', 'USD'), '−$5.00')
  assert.match(formatMoney(1234.5, 'es', 'MXN'), /1,234\.50/)
  assert.equal(formatMoney(null, 'en', 'USD'), '$0.00')
  assert.equal(formatMoney(Number.NaN, 'en', 'USD'), '$0.00')
})

test('money is written the way its currency\'s country does, in either language', () => {
  for (const lang of ['es', 'en'] as const) {
    assert.equal(formatMoney(1234, lang, 'MXN'), '$1,234.00')
    assert.equal(formatMoney(1234, lang, 'USD'), '$1,234.00')
  }
  assert.equal(formatMoney(1234.5, 'es', 'GBP'), '£1,234.50')
  assert.equal(formatMoney(12345.5, 'en', 'EUR'), '€12,345.50')
})

test('numbers and percents follow the language', () => {
  assert.equal(formatNumber(1234.567, 'en', 2), '1,234.57')
  assert.equal(formatNumber(2, 'en', 3), '2')
  assert.equal(formatPercent(12.34, 'en'), '12.3%')
})

test('signed percents always show a sign (+ or a true minus)', () => {
  assert.equal(formatSignedPercent(12.5, 'en'), '+12.5%')
  assert.equal(formatSignedPercent(-3, 'en'), '−3%')
  assert.equal(formatSignedPercent(0, 'en'), '+0%')
})

test('missing or invalid dates render as a dash, never "Invalid Date"', () => {
  assert.equal(formatDate(null, 'es'), '—')
  assert.equal(formatTime('not a date', 'es'), '—')
  assert.notEqual(formatDate('2026-11-16T10:00:00Z', 'es'), '—')
})
