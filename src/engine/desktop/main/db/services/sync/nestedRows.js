// COPY of mmPosApp/src/main/db/services/sync/nestedRows.js (npm run engine). Do not edit here.
import { db } from '../../../../../platform/database.js'
import { withUnsentPhotos } from '../photo.service.js'
import { hasPendingOutboxForRow, writeRowsToSQLite } from './localRows.js'

// Sentinel: the incoming ingredientVariationId can't be pointed at any local
// item_variation row, so the recipe must be skipped rather than written dangling.
const UNRESOLVED_VARIATION = Symbol('UNRESOLVED_VARIATION')

/**
 * Maps a downloaded recipe's ingredientVariationId onto the LOCAL
 * item_variation id, using the remap built while writing this batch's
 * variations (a variation that already existed locally keeps its own id, so the
 * backend id in the recipe payload can point at nothing).
 *
 * Returns null when the recipe pins no variation, the local id when it
 * resolves, and UNRESOLVED_VARIATION when no such local row exists.
 */
function resolveLocalIngredientVariationId(rawId, variationIdRemap) {
  if (!rawId) return null

  const mapped = variationIdRemap.get(rawId) ?? rawId
  const exists = db.get(`SELECT id FROM item_variation WHERE id = ? LIMIT 1`, [mapped])
  return exists ? mapped : UNRESOLVED_VARIATION
}

/** What comes inside each downloaded order: its products, their extras and its payments. */
export function writeOrderLines(orders) {
  const orderItems = []
  const modifiers = []
  const payments = []

  for (const order of orders) {
    for (const item of order.items ?? order.orderItems ?? []) {
      const itemFlat = {
        ...item,
        orderId: item.orderId ?? order.id
      }
      delete itemFlat.modifiers
      delete itemFlat.orderItemModifiers
      delete itemFlat.item
      delete itemFlat.variation
      delete itemFlat.name
      delete itemFlat.variationName

      orderItems.push(itemFlat)

      for (const modifier of item.modifiers ?? item.orderItemModifiers ?? []) {
        const modifierFlat = {
          ...modifier,
          orderItemId: modifier.orderItemId ?? item.id,
          orderId: item.orderId ?? order.id
        }
        delete modifierFlat.modifier
        delete modifierFlat.name

        modifiers.push(modifierFlat)
      }
    }

    for (const payment of order.payments ?? []) {
      payments.push({
        ...payment,
        orderId: payment.orderId ?? order.id
      })
    }
  }

  if (orderItems.length) {
    // Don't let the server restore an item that was locally soft-deleted.
    // This guards the window between a successful upload (outbox cleared) and the
    // backend confirming the deletion in its next download response.
    const writableItems = orderItems.filter((item) => {
      if (!item.id) return true
      const local = db.get(`SELECT deletedAt FROM order_item WHERE id = ? LIMIT 1`, [item.id])
      return !(local?.deletedAt && !item.deletedAt)
    })
    writeRowsToSQLite('order_item', writableItems, {
      outboxTables: ['order'],
      payloadIdColumn: 'orderId'
    })
  }
  if (modifiers.length) {
    writeRowsToSQLite('order_item_modifier', modifiers, {
      outboxTables: ['order'],
      payloadIdColumn: 'orderId'
    })
  }
  if (payments.length) {
    writeRowsToSQLite('order_payment', payments, {
      outboxTables: ['order'],
      payloadIdColumn: 'orderId'
    })
  }
}

const isoDate = (value) => (value instanceof Date ? value.toISOString() : value)

/** The cash count inside each downloaded shift. */
export function writeCashSessions(shifts) {
  const sessions = []
  for (const shift of shifts) {
    const cs = shift.cashSession
    if (!cs) continue
    sessions.push({
      id: cs.id,
      shiftId: shift.id,
      openingCash: cs.openingCash ?? null,
      closingCash: cs.closingCash ?? null,
      expectedCash: cs.expectedCash ?? null,
      difference: cs.difference ?? null,
      cashSales: cs.cashSales ?? null,
      cardSales: cs.cardSales ?? null,
      walletSales: cs.walletSales ?? null,
      otherSales: cs.otherSales ?? null,
      withdrawals: cs.withdrawals ?? null,
      deposits: cs.deposits ?? null,
      openedAt: isoDate(cs.openedAt),
      closedAt: isoDate(cs.closedAt) ?? null,
      notes: cs.notes ?? null,
      version: cs.version ?? 1,
      deviceId: cs.deviceId ?? null,
      deletedAt: cs.deletedAt ?? null,
      createdAt: isoDate(cs.createdAt),
      updatedAt: isoDate(cs.updatedAt)
    })
  }
  // A device that downloaded a shift before its cash session reached the
  // server holds a PLACEHOLDER session (repairShiftCashSessions) under its own
  // id. The real one arrives under the owning device's id, and shiftId is
  // UNIQUE — so the placeholder must give way or the whole batch throws.
  // While this device has an unsent change for the shift, its own session is
  // the newer truth: then the incoming one is skipped instead.
  const conflicting = db.prepare(
    `SELECT id FROM shift_cash_session WHERE shiftId = ? AND id <> ? LIMIT 1`
  )
  const removeConflicting = db.prepare(
    `DELETE FROM shift_cash_session WHERE shiftId = ? AND id <> ?`
  )
  const options = { outboxTables: ['shift'], payloadIdColumn: 'shiftId' }
  const writable = sessions.filter((s) => {
    if (!conflicting.get(s.shiftId, s.id)) return true
    if (hasPendingOutboxForRow(s, options)) return false
    removeConflicting.run(s.shiftId, s.id)
    return true
  })
  if (writable.length) {
    writeRowsToSQLite('shift_cash_session', writable, options)
  }
}

/** What comes inside each downloaded product: its variations, extras and recipe. */
export function writeItemParts(items) {
  const variations = []
  const modifierMap = new Map()
  const itemModifiers = []
  const recipes = []
  // Backend variation id → the local id it was reconciled to (a variation
  // created locally keeps its own id, matched by (itemId, name) below).
  const variationIdRemap = new Map()

  // Variations are collected AND written first so recipe rows can resolve —
  // and verify — their ingredientVariationId against the local table,
  // including the variations arriving in this same batch.
  for (const item of items) {
    for (const v of item.variations || []) {
      const vFlat = { ...v }
      delete vFlat.modifiers
      const existingVar = db.get(
        `SELECT id FROM item_variation WHERE itemId = ? AND name = ? LIMIT 1`,
        [vFlat.itemId, vFlat.name]
      )
      const localId = existingVar?.id ?? vFlat.id
      if (vFlat.id && localId !== vFlat.id) variationIdRemap.set(vFlat.id, localId)
      variations.push({ ...vFlat, id: localId })
    }
  }

  if (variations.length) {
    writeRowsToSQLite('item_variation', withUnsentPhotos('item_variation', variations), {
      outboxTables: ['item'],
      payloadIdColumn: 'itemId'
    })
  }

  // item_recipe has a partial unique index on (itemId, ingredientId) WHERE
  // ingredientVariationId IS NULL. Forcing an unresolvable pin to null (below)
  // can collide with that index two ways: another recipe in THIS batch also
  // downgrading to null for the same (itemId, ingredientId), or an already
  // -written, genuinely unpinned recipe for the same pair that has nothing to
  // do with this one. Either would throw SQLITE_CONSTRAINT_UNIQUE with no
  // per-row try/catch, aborting the whole batch transaction — permanently,
  // since the same batch is re-fetched and re-fails identically forever.
  // Tracked per download call since recipes are only bulk-written once, after
  // this whole loop.
  const claimedNullRecipeKeys = new Map()

  for (const item of items) {
    for (const r of item.recipes || []) {
      // The backend sends recipes flat (`recipes: true`, no nested ingredient
      // variation), so the incoming ingredientVariationId is a BACKEND id. It
      // must be remapped to the local variation id, and it must actually
      // exist locally — FKs are off during download, so a dangling reference
      // would be written silently and simply never match at deduction time.
      const resolved = resolveLocalIngredientVariationId(r.ingredientVariationId, variationIdRemap)

      // Skipping the row outright used to drop it forever: lastPull still
      // advances past this batch, and nothing guarantees the ingredient's
      // own item.updatedAt changes to bring it back into a later batch — so
      // the recipe (ingredient + quantity) could vanish silently and
      // permanently. Writing it with no variation pin instead keeps the
      // recipe functional (stock still deducts from the ingredient item,
      // just not a specific variation of it) and is self-healing: the same
      // recipe id/version comes down again on the next sync once the
      // ingredient variation exists locally, and the unconditional
      // `>=`-version upsert below re-resolves it correctly then.
      const unresolved = resolved === UNRESOLVED_VARIATION
      if (unresolved) {
        console.warn(
          `⚠️ Recipe ${r.id} for item ${item.id}: ingredient variation ${r.ingredientVariationId} not yet local — writing without a variation pin until it resolves`
        )
      }
      const ingredientVariationId = unresolved ? null : resolved

      if (ingredientVariationId === null) {
        const nullKey = `${item.id}:${r.ingredientId}`
        const claimedBy = claimedNullRecipeKeys.get(nullKey)
        if (claimedBy && claimedBy !== r.id) {
          console.warn(
            `⚠️ Skipping recipe ${r.id} for item ${item.id}: another recipe (${claimedBy}) in this batch already claims ingredient ${r.ingredientId} with no variation pin — would violate the local unique index`
          )
          continue
        }
        claimedNullRecipeKeys.set(nullKey, r.id)
      }

      const existingRecipe = db.get(
        `SELECT id FROM item_recipe WHERE itemId = ? AND ingredientId = ? AND ingredientVariationId IS ? LIMIT 1`,
        [item.id, r.ingredientId, ingredientVariationId]
      )

      // An unresolved pin must never silently steal an unrelated existing
      // no-pin recipe's row — only reuse it when it's genuinely this same
      // recipe id being re-synced.
      if (unresolved && existingRecipe && existingRecipe.id !== r.id) {
        console.warn(
          `⚠️ Skipping recipe ${r.id} for item ${item.id}: ingredient variation ${r.ingredientVariationId} not yet local, and a different no-pin recipe already exists for ingredient ${r.ingredientId}`
        )
        continue
      }

      recipes.push({
        ...r,
        id: existingRecipe?.id ?? r.id,
        itemId: item.id,
        ingredientVariationId
      })
    }

    for (const im of item.modifiers || []) {
      const { modifier, ...imFlat } = im
      let resolvedModId = imFlat.modifierId

      if (modifier) {
        const existingMod = db.get(`SELECT id FROM modifier WHERE name = ? LIMIT 1`, [
          modifier.name
        ])
        resolvedModId = existingMod?.id ?? modifier.id
        // An extra comes inside every product that uses it: the newest copy counts.
        const other = modifierMap.get(resolvedModId)
        if (!other || Number(modifier.version ?? 1) > Number(other.version ?? 1)) {
          modifierMap.set(resolvedModId, { ...modifier, id: resolvedModId })
        }
      }

      const existingIm = db.get(
        `SELECT id FROM item_modifier WHERE itemId = ? AND modifierId = ? LIMIT 1`,
        [item.id, resolvedModId]
      )
      itemModifiers.push({
        ...imFlat,
        id: existingIm?.id ?? imFlat.id,
        itemId: item.id,
        modifierId: resolvedModId
      })
    }
  }

  if (modifierMap.size) {
    writeRowsToSQLite('modifier', withUnsentPhotos('modifier', [...modifierMap.values()]))
  }
  if (itemModifiers.length) {
    writeRowsToSQLite('item_modifier', itemModifiers, {
      outboxTables: ['item'],
      payloadIdColumn: 'itemId'
    })
  }
  if (recipes.length) {
    writeRowsToSQLite('item_recipe', recipes, {
      outboxTables: ['item'],
      payloadIdColumn: 'itemId'
    })
  }
}
