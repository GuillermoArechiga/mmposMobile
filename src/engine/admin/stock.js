import { db } from '../platform/database.js'
import { inventory, done } from './services.js'


export function stock(locationId) {
  const category = new Map(db.all(`SELECT id, categoryId FROM item`).map((item) => [item.id, item.categoryId]))
  return inventory.getStock({ locationId }).map(({ itemCost, itemPrice, variationCost, variationPrice, ...row }) => ({
    ...row,
    categoryId: category.get(row.itemId) ?? null,
    cost: row.variationId ? (variationCost ?? itemCost) : itemCost,
    price: row.variationId ? (variationPrice ?? itemPrice) : itemPrice
  }))
}

/** The rows on screen, as the desktop's ticket and spreadsheet want them. */
export function stockRows(ids, locationId) {
  const rows = new Map(inventory.getStock({ locationId }).map((row) => [row.id, row]))
  return ids.map((id) => rows.get(id)).filter(Boolean)
}

/** With the version the count was made on: if it was sold meanwhile the difference is wrong, and nothing is saved. */
export function adjustStock(input, { staff, locationId }) {
  const saved = inventory.adjust({ ...input, locationId, userId: staff.id })
  return saved?.conflict ? { success: false, message: 'STOCK_CHANGED' } : done
}
