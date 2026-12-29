import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { dayToIso, localDay } from './day.ts'

process.env.TZ = 'America/Mexico_City'

// 7 in the evening in Mexico is already the next day in UTC.
const evening = () => new Date('2026-12-25T01:00:00.000Z')

describe('local days', () => {
  it('today is the day on this calendar, not the UTC one', () => {
    assert.equal(localDay(evening()), '2026-12-24')
  })

  it('today is stored as the current moment, another day at its noon', () => {
    assert.equal(dayToIso('2026-12-24', evening()), '2026-12-25T01:00:00.000Z')
    assert.equal(dayToIso('2026-12-20', evening()), '2026-12-20T18:00:00.000Z')
    assert.equal(dayToIso('', evening()), null)
  })
})
