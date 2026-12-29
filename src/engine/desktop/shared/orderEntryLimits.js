// COPY of mmPosApp/src/shared/orderEntryLimits.js (npm run engine). Do not edit here.
// Sanity limits for what a cashier can put on one order line. Shared by the
// main process (enforced on every add/update) and the renderer (friendly
// message before saving).
//
// Barcode scanners "type" their digits followed by Enter into whatever input
// has focus. With the weight dialog open, a scan landed in the grams field and
// was saved as 6,030,004,221,571 kg of Bistec (El Fenix, 2026-10-23). Any
// EAN/UPC code has at least 8 digits, so these caps catch every scan while
// staying far above real sales.
export const MAX_LINE_QUANTITY = 9999 // units, or kg for items sold by weight
export const MAX_UNIT_PRICE = 999999

// Returns null when fine, otherwise 'invalid' or 'tooLarge'.
export function checkLineQuantity(value) {
  const n = Number(value)
  if (!Number.isFinite(n) || n <= 0) return 'invalid'
  return n > MAX_LINE_QUANTITY ? 'tooLarge' : null
}

export function checkUnitPrice(value) {
  const n = Number(value)
  if (!Number.isFinite(n) || n < 0) return 'invalid'
  return n > MAX_UNIT_PRICE ? 'tooLarge' : null
}

// Cash taken from the drawer during a shift. No real expense is this large, but
// a barcode scanned into the amount field always is.
export const MAX_EXPENSE_AMOUNT = 99999

export function checkExpenseAmount(value) {
  const n = Number(value)
  if (!Number.isFinite(n) || n <= 0) return 'invalid'
  return n > MAX_EXPENSE_AMOUNT ? 'tooLarge' : null
}
