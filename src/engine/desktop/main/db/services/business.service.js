// COPY of mmPosApp/src/main/db/services/business.service.js (npm run engine). Do not edit here.
import { db } from '../../../../platform/database.js'
import { now, nextVersion, addToOutbox } from './serviceUtils.js'
import { getBusinessLogo } from './businessLogo.js'
import { DEFAULT_CURRENCY, isCurrency } from '../../../shared/currencies.js'

function normalizeLanguage(language) {
  const value = String(language ?? '')
    .trim()
    .toLowerCase()

  if (['es', 'esp', 'es_mx', 'es-mx', 'spanish', 'espanol', 'español'].includes(value)) {
    return 'es'
  }

  if (['en', 'en_us', 'en-us', 'english'].includes(value)) {
    return 'en'
  }

  return 'en'
}

function normalizeCurrency(currency) {
  const value = String(currency ?? '')
    .trim()
    .toUpperCase()
  return isCurrency(value) ? value : DEFAULT_CURRENCY
}

function normalizeTimestamp(value) {
  if (!value) return now()
  if (value instanceof Date) return value.toISOString()
  return String(value)
}

const SENT_WHEN_CHANGED = ['ticketLogo', 'rolePermissions']

export class BusinessService {
  normalizeBusiness(business = {}) {
    return {
      ...business,
      name: business.name ?? null,
      address: business.address ?? null,
      language: normalizeLanguage(business.language),
      currency: normalizeCurrency(business.currency),
      // null = not given: an upsert keeps what the row already has.
      deductTaxFromProfit:
        business.deductTaxFromProfit === undefined || business.deductTaxFromProfit === null
          ? null
          : business.deductTaxFromProfit
            ? 1
            : 0,
      version: business.version ?? 1,
      deviceId: business.deviceId ?? null,
      deletedAt: business.deletedAt ?? null,
      createdAt: normalizeTimestamp(business.createdAt),
      updatedAt: normalizeTimestamp(business.updatedAt)
    }
  }

  async getById(id) {
    if (!id) return null
    return db.get(`SELECT * FROM business WHERE id = ? LIMIT 1`, [id])
  }

  upsert(input) {
    const business = this.normalizeBusiness(input)

    return db.run(
      `
      INSERT INTO business (
        id, name, address, language, currency, deductTaxFromProfit,
        version, deviceId, deletedAt, createdAt, updatedAt
      )
      VALUES (?, ?, ?, ?, ?, COALESCE(?, 1), ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        name      = excluded.name,
        address   = excluded.address,
        language  = excluded.language,
        currency  = excluded.currency,
        deductTaxFromProfit = CASE WHEN ? IS NULL THEN business.deductTaxFromProfit ELSE excluded.deductTaxFromProfit END,
        version   = excluded.version,
        deviceId  = excluded.deviceId,
        deletedAt = excluded.deletedAt,
        updatedAt = excluded.updatedAt
    `,
      [
        business.id,
        business.name,
        business.address,
        business.language,
        business.currency,
        business.deductTaxFromProfit,
        business.version,
        business.deviceId,
        business.deletedAt,
        business.createdAt,
        business.updatedAt,
        business.deductTaxFromProfit
      ]
    )
  }

  async update(input) {
    if (!input?.id) throw new Error('Business ID is required')

    const existing = await this.getById(input.id)
    const timestamp = now()
    const business = this.normalizeBusiness({
      ...existing,
      ...input,
      version: input.version ?? nextVersion(existing?.version),
      createdAt: existing?.createdAt ?? input.createdAt ?? timestamp,
      updatedAt: timestamp
    })

    // These are sent only by whoever changes them: this device's copy may be older than the server's.
    const changed = SENT_WHEN_CHANGED.filter((column) => input[column] !== undefined)
    if (input.ticketLogo && !getBusinessLogo(business)) throw new Error('BUSINESS_LOGO_INVALID')
    const outgoing = { ...business }
    for (const column of SENT_WHEN_CHANGED) if (!changed.includes(column)) delete outgoing[column]

    db.transaction(() => {
      this.upsert(business)
      for (const column of changed) {
        db.run(`UPDATE business SET ${column} = ? WHERE id = ?`, [business[column], business.id])
      }
      addToOutbox('business', 'UPDATE', outgoing)
    })()

    return business
  }
}
