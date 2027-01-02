// COPY of mmPosApp/src/main/db/services/item/lookups.js (npm run engine). Do not edit here.
import { db } from '../../../../../platform/database.js'
import { InventoryService } from '../inventory.service.js'

export const inventoryService = new InventoryService()

// Empty locationIds ('[]', the default) means visible everywhere — only a non-empty list narrows an item to
// specific locations.
export const SOLD_AT_LOCATION = `(
        json_array_length(i.locationIds) = 0
        OR EXISTS (SELECT 1 FROM json_each(i.locationIds) WHERE value = ?)
      )`

export function getCategory(categoryId) {
  if (!categoryId) return null
  return db.get(`SELECT * FROM category WHERE id = ?`, [categoryId]) ?? null
}
