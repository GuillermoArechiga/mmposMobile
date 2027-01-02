// COPY of mmPosApp/src/main/db/services/sync/aliasedRows.js (npm run engine). Do not edit here.
import { db } from '../../../../../platform/database.js'
import { movePhotoChange } from '../photo.service.js'
import { quoteIdent } from './localRows.js'
import { recomputeQuantitiesFromLedger } from './stockFromLedger.js'

// The server joined a row made here with one of the same name made elsewhere: every mention of our id becomes
// theirs. A row with a change still to be sent is left until the server has it.
const ALIASED = {
  category: { table: 'category', references: [['item', 'categoryId']] },
  area: { table: 'area', references: [['restaurant_table', 'areaId']] },
  table: {
    table: 'restaurant_table',
    references: [
      ['order', 'tableId'],
      ['order_audit_log', 'tableId']
    ]
  },
  variation: {
    table: 'item_variation',
    references: [
      ['order_item', 'variationId'],
      ['inventory_item', 'variationId'],
      ['inventory_movement', 'variationId'],
      ['item_cost_history', 'variationId'],
      ['item_recipe', 'ingredientVariationId']
    ]
  }
}

function mergeLocalRow({ entity, aliasId, canonicalId }) {
  const config = ALIASED[entity]
  if (!config) return
  const table = quoteIdent(config.table)
  if (!db.get(`SELECT id FROM ${table} WHERE id = ?`, [aliasId])) return
  if (db.get(`SELECT id FROM outbox WHERE id = ? AND processedAt IS NULL`, [aliasId])) return

  if (entity === 'variation') {
    // Both have stock in the same place: one row stays, and its count comes from the movements of both.
    db.run(
      `DELETE FROM inventory_item
       WHERE variationId = ? AND EXISTS (
         SELECT 1 FROM inventory_item kept
         WHERE kept.variationId = ? AND kept.locationId = inventory_item.locationId
           AND kept.itemId = inventory_item.itemId AND kept.deletedAt IS NULL)`,
      [aliasId, canonicalId]
    )
  }
  for (const [referencing, column] of config.references) {
    db.run(`UPDATE ${quoteIdent(referencing)} SET ${column} = ? WHERE ${column} = ?`, [
      canonicalId,
      aliasId
    ])
  }
  if (db.get(`SELECT id FROM ${table} WHERE id = ?`, [canonicalId])) {
    db.run(`DELETE FROM ${table} WHERE id = ?`, [aliasId])
  } else {
    db.run(`UPDATE ${table} SET id = ? WHERE id = ?`, [canonicalId, aliasId])
  }
  // Ids are UUIDs, so replacing the text inside what is waiting to be sent is safe.
  db.run(`UPDATE outbox SET payload = replace(payload, ?, ?) WHERE processedAt IS NULL`, [
    aliasId,
    canonicalId
  ])
  if (entity === 'variation') {
    movePhotoChange('item_variation', aliasId, canonicalId)
    recomputeQuantitiesFromLedger(
      db.all(`SELECT locationId, itemId, variationId FROM inventory_item WHERE variationId = ?`, [
        canonicalId
      ])
    )
  }
}

export function mergeAliasedRows(aliases = []) {
  if (!aliases.length) return
  db.exec('PRAGMA foreign_keys = OFF')
  try {
    db.transaction(() => aliases.forEach(mergeLocalRow))()
  } finally {
    db.exec('PRAGMA foreign_keys = ON')
  }
}
