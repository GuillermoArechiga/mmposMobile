// COPY of mmPosApp/src/main/db/services/saleAmounts.js (npm run engine). Do not edit here.
import { ConfigService } from './config.service.js'

/** The business's tax setting: the rate, and whether the prices typed on products already contain it. */
export function getTaxConfig() {
  const taxRate = parseFloat(ConfigService.get('default_tax_rate') ?? 0) || 0
  const taxInclusive = (ConfigService.get('tax_inclusive') ?? '1') === '1'
  return { taxRate, taxInclusive }
}

/** What a line costs before and after tax. The one rule for both a sale and a price check. */
export function calcItemAmounts(unitPrice, quantity, modifiersTotal, taxRate) {
  const { taxInclusive } = getTaxConfig()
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
