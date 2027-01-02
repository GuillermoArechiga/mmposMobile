// COPY of mmPosApp/src/main/db/services/item/recipes.js (npm run engine). Do not edit here.
import { db } from '../../../../../platform/database.js'
import { now, newId } from '../serviceUtils.js'

/** What a product is made of. */
export const itemRecipes = {
  // An ingredient can't itself be a combo (have its own recipe), and a combo
  // can't also be used as someone else's ingredient — together these rule out
  // any cycle, so deduction/reversal never needs to recurse (see
  // inventory.service.js's recordOrderSale/reverseOrderSale).
  _assertValidRecipes(itemId, recipes = []) {
    const hasActiveRecipe = recipes.some((r) => r.ingredientId && !r.deletedAt)

    if (hasActiveRecipe) {
      const usedAsIngredient = db.get(
        `SELECT 1 FROM item_recipe WHERE ingredientId = ? AND deletedAt IS NULL LIMIT 1`,
        [itemId]
      )
      if (usedAsIngredient) {
        throw new Error(
          'This item is used as an ingredient elsewhere and cannot also have its own recipe'
        )
      }
    }

    for (const r of recipes) {
      if (!r.ingredientId || r.deletedAt) continue

      if (r.ingredientId === itemId) {
        throw new Error('An item cannot be its own recipe ingredient')
      }

      const ingredientHasRecipe = db.get(
        `SELECT 1 FROM item_recipe WHERE itemId = ? AND deletedAt IS NULL LIMIT 1`,
        [r.ingredientId]
      )
      if (ingredientHasRecipe) {
        throw new Error('A recipe ingredient cannot itself be a combo item')
      }
    }
  },

  _syncItemRecipes(itemId, recipes = [], { timestamp, deviceId } = {}) {
    const activeKeys = new Set()

    for (const recipe of recipes) {
      if (!recipe.ingredientId) continue

      const relation = {
        id: recipe.id ?? newId(),
        itemId,
        ingredientId: recipe.ingredientId,
        ingredientVariationId: recipe.ingredientVariationId ?? null,
        quantity: Number(recipe.quantity ?? 0),
        version: recipe.version ?? 1,
        deviceId: deviceId ?? recipe.deviceId ?? null,
        deletedAt: recipe.deletedAt ?? null,
        createdAt: recipe.createdAt ?? timestamp ?? now(),
        updatedAt: recipe.updatedAt ?? timestamp ?? now()
      }

      this._upsertItemRecipe(relation)
      if (!relation.deletedAt) {
        activeKeys.add(relation.id)
        activeKeys.add(`${itemId}:${relation.ingredientId}:${relation.ingredientVariationId ?? ''}`)
      }
    }

    const existing = db.all(
      `SELECT id, ingredientId, ingredientVariationId FROM item_recipe WHERE itemId = ? AND deletedAt IS NULL`,
      [itemId]
    )

    for (const rel of existing) {
      const key = `${itemId}:${rel.ingredientId}:${rel.ingredientVariationId ?? ''}`
      if (activeKeys.has(rel.id) || activeKeys.has(key)) continue
      db.run(`UPDATE item_recipe SET deletedAt=?, updatedAt=?, version=version+1 WHERE id=?`, [
        timestamp ?? now(),
        timestamp ?? now(),
        rel.id
      ])
    }
  },

  _upsertItemRecipe(r) {
    const existing = db.get(
      `SELECT id FROM item_recipe WHERE itemId = ? AND ingredientId = ? AND ingredientVariationId IS ? LIMIT 1`,
      [r.itemId, r.ingredientId, r.ingredientVariationId]
    )
    const id = existing?.id ?? r.id

    db.run(
      `
      INSERT INTO item_recipe (
        id, itemId, ingredientId, ingredientVariationId, quantity,
        version, deviceId, deletedAt, createdAt, updatedAt
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        ingredientId = excluded.ingredientId,
        ingredientVariationId = excluded.ingredientVariationId,
        quantity = excluded.quantity,
        version = excluded.version,
        deviceId = excluded.deviceId,
        deletedAt = excluded.deletedAt,
        updatedAt = excluded.updatedAt
      `,
      [
        id,
        r.itemId,
        r.ingredientId,
        r.ingredientVariationId,
        r.quantity,
        Number(r.version),
        r.deviceId,
        r.deletedAt,
        r.createdAt,
        r.updatedAt
      ]
    )
  }
}
