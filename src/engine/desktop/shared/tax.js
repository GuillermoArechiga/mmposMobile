// COPY of mmPosApp/src/shared/tax.js (npm run engine). Do not edit here.
const isSet = (value) => value !== null && value !== undefined

/**
 * The tax a sale uses. The owner can type it on the web for the business, and differently for one location;
 * each of the two values comes from the closest place that sets it, else from the till's own setting.
 */
export function resolveTax({ location, business, till }) {
  const typed = (key) => [location, business].map((row) => row?.[key]).find(isSet)
  const rate = typed('taxRate')
  const inclusive = typed('pricesIncludeTax')

  return {
    taxRate: isSet(rate) ? Number(rate) || 0 : till.taxRate,
    taxInclusive: isSet(inclusive) ? Boolean(inclusive) : till.taxInclusive,
    rateManaged: isSet(rate),
    modeManaged: isSet(inclusive)
  }
}
