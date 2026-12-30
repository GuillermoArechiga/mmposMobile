// COPY of mmPosApp/src/shared/paymentTiles.js (npm run engine). Do not edit here.
// Payment totals for the shift cards and the printed shift-close ticket: Cash and Card get their own card, every
// other payment method is summed into a single "Others" card, so the row never
// grows past three no matter how many methods the business turns on.
//
// Follows Settings → Payments: a disabled method is hidden unless the shift
// actually took money with it (the cards must always add up to the total).

import { paymentLabel } from './paymentLabels.js'

export const OTHERS = 'OTHERS'
const MAIN = ['CASH', 'CARD']

/**
 * @param {object} totals  getPaymentTotals() result — uses `byMethod`
 * @param {Array}  methods configured methods ({ code, label, isEnabled })
 * @param {{ labelOf?: (code: string) => string, othersLabel?: string }} options
 * @returns {Array<{ code: string, label: string, amount: number, includes?: string[],
 *   breakdown?: Array<{ code: string, label: string, amount: number }> }>}
 *   `includes` names the methods summed into Others; `breakdown` adds each amount.
 */
export function buildPaymentTiles(totals = {}, methods = [], options = {}) {
  const { labelOf = (code) => code, othersLabel = OTHERS } = options
  const byMethod = totals?.byMethod ?? {}
  const amountOf = (code) => Number(byMethod[code] ?? 0)
  const methodOf = (code) => methods.find((m) => m.code === code)
  const nameOf = (code) => paymentLabel(methodOf(code) ?? { code }, labelOf)
  // Before the methods load (or if none are configured) only Cash and Card
  // count as active; anything else shows up only when it has money.
  const isActive = (code) =>
    methods.length ? Boolean(methodOf(code)?.isEnabled) : MAIN.includes(code)
  const shown = (code) => isActive(code) || amountOf(code) > 0

  const tiles = MAIN.filter(shown).map((code) => ({
    code,
    label: nameOf(code),
    amount: amountOf(code)
  }))

  // Configured order first, then any code that only exists in the payments.
  const otherCodes = [...new Set([...methods.map((m) => m.code), ...Object.keys(byMethod)])].filter(
    (code) => !MAIN.includes(code) && shown(code)
  )

  if (otherCodes.length) {
    tiles.push({
      code: OTHERS,
      label: othersLabel,
      amount: otherCodes.reduce((sum, code) => sum + amountOf(code), 0),
      includes: otherCodes.map(nameOf),
      breakdown: otherCodes.map((code) => ({ code, label: nameOf(code), amount: amountOf(code) }))
    })
  }
  return tiles
}
