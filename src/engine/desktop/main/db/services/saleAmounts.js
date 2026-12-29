// COPY of mmPosApp/src/main/db/services/saleAmounts.js (npm run engine). Do not edit here.
import { db } from '../../../../platform/database.js'
import { ConfigService } from './config.service.js'
import { resolveTax } from '../../../shared/tax.js'

/**
 * The tax setting for a sale at a location: the rate, and whether the prices typed on products already contain
 * it. What the owner typed on the web wins over this device's own setting (see resolveTax).
 */
export function getTaxConfig(locationId = null) {
  return resolveTax({
    business: db.get(
      `SELECT taxRate, pricesIncludeTax FROM business WHERE deletedAt IS NULL ORDER BY updatedAt DESC LIMIT 1`
    ),
    location: locationId
      ? db.get(`SELECT taxRate, pricesIncludeTax FROM location WHERE id = ?`, [locationId])
      : null,
    till: {
      taxRate: parseFloat(ConfigService.get('default_tax_rate') ?? 0) || 0,
      taxInclusive: (ConfigService.get('tax_inclusive') ?? '1') === '1'
    }
  })
}

/** What a line costs before and after tax. The one rule for both a sale and a price check. */
export function calcItemAmounts(unitPrice, quantity, modifiersTotal, { taxRate, taxInclusive }) {
  const base = (Number(unitPrice ?? 0) + Number(modifiersTotal ?? 0)) * Number(quantity ?? 1)
  if (!taxRate) return { subtotal: base, total: base }
  if (taxInclusive) {
    // entered price already contains tax: back-calculate pre-tax amount
    const total = base
    const subtotal = total / (1 + taxRate)
    return { subtotal, total }
  }
  // exclusive: tax added on top
  const subtotal = base
  const total = subtotal + subtotal * taxRate
  return { subtotal, total }
}
