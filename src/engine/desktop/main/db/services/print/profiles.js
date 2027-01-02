// COPY of mmPosApp/src/main/db/services/print/profiles.js (npm run engine). Do not edit here.
import { db } from '../../../../../platform/database.js'
import { TICKET_STYLE_KEY, normalizeTicketStyle } from '../ticketStyle.js'

export function getBusinessProfile() {
  try {
    return (
      db.get(
        `SELECT name, address, language, currency, ticketLogo
         FROM business
         WHERE deletedAt IS NULL
         ORDER BY updatedAt DESC, createdAt DESC
         LIMIT 1`
      ) ?? {}
    )
  } catch {
    return {}
  }
}

// The device's print style (spacing / size / font) — see ticketStyle.js.
export function getTicketStyle() {
  try {
    const row = db.get(`SELECT value FROM app_config WHERE key = ? LIMIT 1`, [TICKET_STYLE_KEY])
    return normalizeTicketStyle(row?.value ? JSON.parse(row.value) : {})
  } catch {
    return normalizeTicketStyle({})
  }
}

export function saveTicketStyle(style) {
  const next = normalizeTicketStyle(style)
  db.run(
    `INSERT INTO app_config (key, value, updatedAt) VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updatedAt = excluded.updatedAt`,
    [TICKET_STYLE_KEY, JSON.stringify(next), new Date().toISOString()]
  )
  return next
}

export function getBusinessCurrency() {
  return getBusinessProfile()?.currency ?? 'USD'
}

export function getLocationProfile(locationId) {
  if (!locationId) return null
  try {
    return (
      db.get(
        `SELECT name, address, city, state, zipCode, country, phone
         FROM location
         WHERE id = ? AND deletedAt IS NULL
         LIMIT 1`,
        [locationId]
      ) ?? null
    )
  } catch {
    return null
  }
}
