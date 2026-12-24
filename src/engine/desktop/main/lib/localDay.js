// COPY of mmPosApp/src/main/lib/localDay.js (npm run engine). Do not edit here.
/** A date as the calendar on this device shows it, YYYY-MM-DD. */
export const localDay = (date = new Date()) => {
  const pad = (n) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/**
 * The moment to store for a chosen day. Today is right now; any other day is its noon, so it stays
 * that day in every timezone nearby. Anything that is not a bare day is already a moment.
 */
export const dayToIso = (value, now = new Date()) => {
  if (!value) return null
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return new Date(value).toISOString()
  if (value === localDay(now)) return now.toISOString()
  const [year, month, day] = value.split('-').map(Number)
  return new Date(year, month - 1, day, 12).toISOString()
}
