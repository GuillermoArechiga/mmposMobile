// COPY of mmPosApp/src/main/db/services/paymentMethod.service.js (npm run engine). Do not edit here.
import { db } from '../../../../platform/database.js'
import { DEFAULT_PAYMENT_LABELS } from '../../../shared/paymentLabels.js'

const CONFIG_KEY = 'payment_methods'

const DEFAULTS = Object.entries(DEFAULT_PAYMENT_LABELS).map(([code, label]) => ({
  code,
  label,
  isEnabled: code !== 'ONLINE'
}))

function parseStored(raw) {
  try {
    const parsed = JSON.parse(raw)
    if (Array.isArray(parsed) && parsed.length) return parsed
  } catch {
    // fall through to defaults
  }
  return null
}

export class PaymentMethodService {
  getAll() {
    const row = db.get(`SELECT value FROM app_config WHERE key = ? LIMIT 1`, [CONFIG_KEY])
    return parseStored(row?.value) ?? DEFAULTS
  }

  update(methods) {
    if (!Array.isArray(methods) || !methods.length) throw new Error('Invalid payload')
    db.run(
      `INSERT INTO app_config (key, value, updatedAt) VALUES (?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updatedAt = excluded.updatedAt`,
      [CONFIG_KEY, JSON.stringify(methods), new Date().toISOString()]
    )
    return methods
  }
}
