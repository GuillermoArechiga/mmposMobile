// COPY of mmPosApp/src/main/db/services/quickInventory.service.js (npm run engine). Do not edit here.
import { db } from '../../../../platform/database.js'
import { InventoryService } from './inventory.service.js'
import { ItemService } from './item.service.js'

export const QUICK_COUNT_REASON = 'Physical count'
const REASON_MAX = 200
const round = (n) => Math.round(n * 100000) / 100000

/**
 * Quick inventory from a phone: one product at a time. "add" puts stock in; "set" makes the count what was just
 * counted. The difference is worked out HERE, from the count as it is at this moment, so a sale rung up while the
 * person was typing is not undone. An optional new cost is saved in the same transaction.
 */
export class QuickInventoryService {
  constructor({ inventory = new InventoryService(), items = new ItemService() } = {}) {
    this.inventory = inventory
    this.items = items
  }

  save({
    itemId,
    locationId,
    variationId = null,
    mode,
    quantity,
    cost = null,
    reason = null,
    userId = null
  } = {}) {
    if (!locationId) throw new Error('This main device has no location')
    if (mode !== 'add' && mode !== 'set') throw new Error('Invalid mode')
    if (!Number.isFinite(quantity) || (mode === 'add' ? quantity <= 0 : quantity < 0))
      throw new Error('Invalid quantity')
    if (cost !== null && (!Number.isFinite(cost) || cost < 0)) throw new Error('Invalid cost')

    const item = itemId ? this.items.getById(itemId) : null
    if (!item || item.deletedAt) throw new Error('Item not found')
    if (variationId && !item.variations.some((v) => v.id === variationId))
      throw new Error('Variation not found')
    // A row on the wrong side of single/variation is unreachable by any sale: never add stock to one.
    this.inventory._assertVariationMatchesMode(itemId, variationId)
    if (item.recipes.length > 0)
      throw new Error('This item is a combo and cannot track its own stock')

    const target = { itemId, locationId, variationId }
    const note = typeof reason === 'string' ? reason.trim().slice(0, REASON_MAX) || null : null

    return db.transaction(() => {
      const stockChanged =
        mode === 'add'
          ? this._add(target, quantity, note, userId)
          : this._set(target, quantity, note, userId)
      const costChanged = cost === null ? false : this._saveCost(item, variationId, cost)
      return {
        changed: stockChanged || costChanged,
        quantity: this.inventory.getStockForItem(target)?.quantity ?? null
      }
    })()
  }

  _add(target, quantity, reason, userId) {
    this.inventory.adjust({ ...target, type: 'RESTOCK', quantity, reason, userId })
    return true
  }

  _set(target, quantity, reason, userId) {
    const row = this.inventory.getStockForItem(target)
    if (!row) {
      this.inventory.initStock({ ...target, quantity, userId })
      return true
    }
    const delta = round(quantity - Number(row.quantity))
    if (delta === 0) return false
    this.inventory.adjust({
      ...target,
      type: 'ADJUSTMENT',
      quantity: delta,
      reason: reason ?? QUICK_COUNT_REASON,
      userId
    })
    return true
  }

  _saveCost(item, variationId, cost) {
    if (variationId) return this.items.updateVariationCost({ itemId: item.id, variationId, cost })
    if (item.cost !== null && Number(item.cost) === cost) return false
    this.items.update({ id: item.id, cost })
    return true
  }
}
