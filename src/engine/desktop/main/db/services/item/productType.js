// COPY of mmPosApp/src/main/db/services/item/productType.js (npm run engine). Do not edit here.
// productType is the user's explicit choice of how a product is sold:
//   SINGLE    — sold with its own price/stock; any variation rows it still has
//               are kept in the database but ignored everywhere.
//   VARIATION — sold only through its variations; its own price is unused.
// inventoryMode is derived from it (never accepted from a client payload), so
// the two can never disagree about which stock row a sale resolves to.
const PRODUCT_TYPES = ['SINGLE', 'VARIATION']

export function _hasActiveVariations(variations) {
  return (variations || []).some((v) => v.isActive && !v.deletedAt)
}

// An explicit, valid type wins. Without one (a payload from a client or
// backend that predates the column) fall back to what the item already was,
// and for a brand-new item to what its variations imply.
export function _resolveProductType(requested, existingType, hasActiveVariations) {
  if (PRODUCT_TYPES.includes(requested)) return requested
  if (PRODUCT_TYPES.includes(existingType)) return existingType
  return hasActiveVariations ? 'VARIATION' : 'SINGLE'
}

export function _deriveInventoryMode(productType) {
  return productType === 'VARIATION' ? 'VARIATION' : 'ITEM'
}
