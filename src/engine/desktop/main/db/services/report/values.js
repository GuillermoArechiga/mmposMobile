// COPY of mmPosApp/src/main/db/services/report/values.js (npm run engine). Do not edit here.
export const toNumber = (value) => Number(value ?? 0)

export const normalizeLimit = (value, fallback = 12, max = 50) => {
  const parsed = Number(value)
  if (!Number.isFinite(parsed) || parsed <= 0) return fallback
  return Math.min(Math.floor(parsed), max)
}

export const startOfLocalDay = (date) => {
  const next = new Date(date)
  next.setHours(0, 0, 0, 0)
  return next
}

export const addDays = (date, days) => {
  const next = new Date(date)
  next.setDate(next.getDate() + days)
  return next
}

export const addMonths = (date, months) => {
  const next = new Date(date)
  next.setMonth(next.getMonth() + months)
  return next
}

export const dateInputToLocalStart = (value, fallback) => {
  if (!value) return startOfLocalDay(fallback)

  const date = new Date(`${String(value).slice(0, 10)}T00:00:00`)
  if (Number.isNaN(date.getTime())) return startOfLocalDay(fallback)

  return date
}

export const roundMoney = (value) => Math.round((toNumber(value) + Number.EPSILON) * 100) / 100

export const localDateKey = (date) => {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate()
  ).padStart(2, '0')}`
}

export const percentChange = (current, previous) => {
  const curr = toNumber(current)
  const prev = toNumber(previous)
  if (prev === 0) return curr === 0 ? 0 : 100
  return roundMoney(((curr - prev) / Math.abs(prev)) * 100)
}

/** Which part of a list a page is, never past its last page. */
export function pageOf(countRow, page, pageSize) {
  const total = Number(countRow?.total ?? 0)
  const totalPages = Math.max(1, Math.ceil(total / pageSize))
  const safePage = Math.min(page, totalPages)
  return { total, totalPages, safePage, offset: (safePage - 1) * pageSize }
}
