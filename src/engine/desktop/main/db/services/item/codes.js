// COPY of mmPosApp/src/main/db/services/item/codes.js (npm run engine). Do not edit here.
import { db } from '../../../../../platform/database.js'

// sku/barcode identify a single sellable unit across the whole local catalog
// (one business per device), so they must be unique across BOTH item and
// item_variation — not just within one table — or barcode scans would be
// ambiguous. excludeItemId/excludeVariationId let an update skip its own row.
function findSkuBarcodeConflict(
  column,
  value,
  { excludeItemId = null, excludeVariationId = null } = {}
) {
  if (!value) return null

  const itemMatch = db.get(
    `SELECT id FROM item WHERE ${column} = ? COLLATE NOCASE AND deletedAt IS NULL AND id != ? LIMIT 1`,
    [value, excludeItemId ?? '']
  )
  if (itemMatch) return itemMatch

  return db.get(
    `SELECT id FROM item_variation WHERE ${column} = ? COLLATE NOCASE AND deletedAt IS NULL AND id != ?
       AND itemId NOT IN (SELECT id FROM item WHERE archivedAt IS NOT NULL) LIMIT 1`,
    [value, excludeVariationId ?? '']
  )
}

export function assertSkuBarcodeUnique({
  sku,
  barcode,
  excludeItemId = null,
  excludeVariationId = null
} = {}) {
  const opts = { excludeItemId, excludeVariationId }
  if (sku && findSkuBarcodeConflict('sku', sku, opts)) {
    throw new Error('SKU already exists')
  }
  if (barcode && findSkuBarcodeConflict('barcode', barcode, opts)) {
    throw new Error('Barcode already exists')
  }
}

// The product's own codes, as a starting point for "no two of my rows share a
// code". A VARIATION product's own codes are inert — hidden in the form, never
// matched by a scan, and ignored by the server when it checks that product's
// variations — so they must not reject a variation that carries the same code.
export function _ownCodes(productType, code) {
  return new Set(productType !== 'VARIATION' && code ? [code.toLowerCase()] : [])
}
