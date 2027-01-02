// COPY of mmPosApp/src/main/db/services/report/range.js (npm run engine). Do not edit here.
import { ORDER_DATE, PAID_ORDER, realOrderCondition } from './sql.js'
import { startOfLocalDay, addDays, addMonths, dateInputToLocalStart } from './values.js'

/** Which orders a report is about. */
export const reportRange = {
  resolveRange(filters = {}) {
    const now = new Date()
    const today = startOfLocalDay(now)
    const preset = filters.preset || '30d'
    let start
    let end

    if (preset === 'today') {
      start = today
      end = addDays(today, 1)
    } else if (preset === 'yesterday') {
      start = addDays(today, -1)
      end = today
    } else if (preset === '7d') {
      start = addDays(today, -6)
      end = addDays(today, 1)
    } else if (preset === 'thisMonth') {
      start = new Date(today.getFullYear(), today.getMonth(), 1)
      end = addMonths(start, 1)
    } else if (preset === 'lastMonth') {
      end = new Date(today.getFullYear(), today.getMonth(), 1)
      start = addMonths(end, -1)
    } else if (preset === 'year') {
      start = new Date(today.getFullYear(), 0, 1)
      end = addDays(today, 1)
    } else if (preset === 'custom') {
      start = dateInputToLocalStart(filters.startDate, addDays(today, -29))
      end = addDays(dateInputToLocalStart(filters.endDate, today), 1)

      if (end <= start) {
        end = addDays(start, 1)
      }
    } else {
      start = addDays(today, -29)
      end = addDays(today, 1)
    }

    const diffDays = Math.max(1, Math.ceil((end - start) / 86400000))
    const requestedGroup = filters.groupBy || (diffDays > 92 ? 'month' : 'day')
    // A single day of data is too little to show as a day-by-day trend — group
    // by hour instead so today/yesterday reveal the time-of-day pattern.
    const groupBy =
      preset === 'today' || preset === 'yesterday'
        ? 'hour'
        : requestedGroup === 'month' || diffDays > 120
          ? 'month'
          : 'day'

    return {
      preset,
      groupBy,
      start,
      end,
      startDate: start.toISOString(),
      endDate: end.toISOString(),
      diffDays
    }
  },

  orderWhere({ range, locationId, salesOnly = false }) {
    const clauses = [
      'o.deletedAt IS NULL',
      realOrderCondition('o'),
      `datetime(${ORDER_DATE}) >= datetime(?)`,
      `datetime(${ORDER_DATE}) < datetime(?)`
    ]
    const params = [range.startDate, range.endDate]

    if (locationId) {
      clauses.push('o.locationId = ?')
      params.push(locationId)
    }

    if (salesOnly) {
      clauses.push(PAID_ORDER)
    }

    return {
      sql: clauses.join('\n        AND '),
      params
    }
  },

  previousRange(range) {
    const start = new Date(range.start)
    const end = new Date(range.end)
    const durationMs = end.getTime() - start.getTime()
    const previousEnd = new Date(start)
    const previousStart = new Date(start.getTime() - durationMs)

    return {
      ...range,
      start: previousStart,
      end: previousEnd,
      startDate: previousStart.toISOString(),
      endDate: previousEnd.toISOString()
    }
  }
}
