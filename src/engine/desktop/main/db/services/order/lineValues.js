// COPY of mmPosApp/src/main/db/services/order/lineValues.js (npm run engine). Do not edit here.
import { db } from '../../../../../platform/database.js'
import { checkLineQuantity, checkUnitPrice } from '../../../../shared/orderEntryLimits.js'

// Backstop for every path that writes an order line (POS, local network
// clients, IPC): a scanned barcode must never become a quantity or a price.
export function assertLineValues({ quantity, unitPrice } = {}) {
  if (quantity !== undefined && quantity !== null) {
    const problem = checkLineQuantity(quantity)
    if (problem === 'tooLarge')
      throw new Error('Quantity is too large — check it was not a scanned barcode')
    if (problem) throw new Error('Invalid quantity')
  }
  if (unitPrice !== undefined && unitPrice !== null) {
    const problem = checkUnitPrice(unitPrice)
    if (problem === 'tooLarge')
      throw new Error('Price is too large — check it was not a scanned barcode')
    if (problem) throw new Error('Invalid price')
  }
}

// Snapshot cost for a new order item — preferring the sold variation's own
// cost override (when set) over the item's catalog cost — so profit
// calculations stay accurate even if the cost changes later.
export function resolveOrderItemCost({ itemId, variationId }) {
  if (variationId) {
    const variation = db.get(`SELECT cost FROM item_variation WHERE id = ?`, [variationId])
    if (variation?.cost != null) return variation.cost
  }
  const catalogItem = db.get(`SELECT cost FROM item WHERE id = ?`, [itemId])
  return catalogItem?.cost ?? null
}

// soldByWeight is item-level only (mutually exclusive with variations —
// see ItemService), so no variation override to check, unlike cost above.
export function resolveOrderItemSoldByWeight(itemId) {
  const catalogItem = db.get(`SELECT soldByWeight FROM item WHERE id = ?`, [itemId])
  return catalogItem?.soldByWeight ? 1 : 0
}
