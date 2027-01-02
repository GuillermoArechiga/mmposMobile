// COPY of mmPosApp/src/main/db/services/maintenance/stock.js (npm run engine). Do not edit here.
import { db } from '../../../../../platform/database.js'
import { now } from '../serviceUtils.js'
import { addMovement } from '../inventory/addMovement.js'

// The two partial unique indexes on inventory_item originally omitted
// `deletedAt IS NULL`, so a soft-deleted (retired) stock row kept occupying
// its (locationId, itemId[, variationId]) slot forever. initStock could
// then never create a replacement — adjust() threw a raw UNIQUE constraint
// error at the cashier and sales silently recorded no movement at all.
// Recreating them with the narrower predicate is strictly more permissive,
// so it can never fail on existing data.
export function letStockBeAddedAgain() {
  for (const [indexName, definition] of [
    [
      'idx_inventory_item_location_item_no_variation',
      `CREATE UNIQUE INDEX idx_inventory_item_location_item_no_variation
       ON inventory_item(locationId, itemId) WHERE variationId IS NULL AND deletedAt IS NULL`
    ],
    [
      'idx_inventory_item_location_item_variation',
      `CREATE UNIQUE INDEX idx_inventory_item_location_item_variation
       ON inventory_item(locationId, itemId, variationId) WHERE variationId IS NOT NULL AND deletedAt IS NULL`
    ]
  ]) {
    const current = db.get(`SELECT sql FROM sqlite_master WHERE type = 'index' AND name = ?`, [
      indexName
    ])?.sql
    if (current && !current.includes('deletedAt IS NULL')) {
      db.exec(`DROP INDEX IF EXISTS ${indexName}`)
      db.exec(definition)
      console.log(`✅ Migration: rebuilt ${indexName} to ignore soft-deleted rows`)
    }
  }
}

// inventory_item.quantity has to equal the sum of that row's movements — see
// the inventory_item entry in sync.service.js TABLES for why that is the
// whole of inventory's sync contract. The backend has always derived its copy
// that way, starting each row at 0 and applying deltas, so any row where the
// two disagree is a row whose count can never converge: the server insists on
// its ledger sum and this device insists on its stored number.
//
// Installs carry two kinds of that drift. Some rows have a ledger that is
// RIGHT and a stored number that is wrong, from downloads overwriting
// quantity before that was stopped. Others have a stored number that is right
// and a ledger that is INCOMPLETE — opening stock that was never written as a
// movement, so the ledger sums to 0 for an item that genuinely has 24 on the
// shelf. Nothing in the data distinguishes the two, and guessing wrong either
// invents stock or destroys it.
//
// So this reconciles in the only direction that is safe without a physical
// count: it leaves every stored quantity exactly as it is and writes ONE
// compensating ADJUSTMENT so the ledger explains that number. Counts on
// screen do not move, the movement history gains an auditable row saying what
// was assumed, and from here both sides derive the same total. A count that
// was already wrong stays wrong until somebody counts the shelf — but it now
// stays wrong in one place instead of drifting further every sync.
export function reconcileInventoryLedger() {
  // Only safe once the full movement history has been pulled at least once.
  // Before that a row's ledger looks empty simply because it hasn't arrived,
  // and reconciling would bake that gap in as a fake opening balance.
  const movementsEverPulled = db.get(
    `SELECT lastPull FROM sync_metadata WHERE tableName = 'inventory_movement' LIMIT 1`
  )?.lastPull
  if (!movementsEverPulled) return

  const drifted = db
    .all(
      `SELECT ii.id, ii.locationId, ii.itemId, ii.variationId,
              ii.quantity AS stored,
              COALESCE((
                SELECT SUM(im.quantity)
                FROM inventory_movement im
                WHERE im.locationId = ii.locationId
                  AND im.itemId = ii.itemId
                  AND im.variationId IS ii.variationId
                  AND im.deletedAt IS NULL
              ), 0) AS derived,
              i.name AS itemName
       FROM inventory_item ii
       LEFT JOIN item i ON i.id = ii.itemId
       WHERE ii.deletedAt IS NULL`
    )
    // Compared with a tolerance, never for exact equality. SQLite's NUMERIC
    // affinity stores a non-integer as a float, so summing a soldByWeight
    // item's movements lands fractions of a picogram away from the stored
    // count — a real 1.336…kg row came back 2.2e-16 off. This runs on EVERY
    // startup, so an exact test would treat that noise as drift and write a
    // fresh 2e-16 "reconciliation" movement (and outbox row) at every launch,
    // forever. The threshold sits far below any quantity a scale can weigh
    // and far above the noise.
    .filter((row) => Math.abs(Number(row.stored) - Number(row.derived)) > 1e-9)

  if (drifted.length === 0) return

  const ts = now()
  db.transaction(() => {
    for (const row of drifted) {
      const delta = Number(row.stored) - Number(row.derived)
      addMovement({
        locationId: row.locationId,
        itemId: row.itemId,
        variationId: row.variationId,
        type: 'ADJUSTMENT',
        quantity: delta,
        previousQuantity: Number(row.derived),
        newQuantity: Number(row.stored),
        reason: 'Opening balance reconciliation',
        updatedAt: ts
      })

      console.log(
        `   ↳ ${row.itemName ?? row.itemId}: ledger ${row.derived} → ${row.stored} (${delta > 0 ? '+' : ''}${delta})`
      )
    }
  })()

  console.log(
    `✅ Migration: reconciled ${drifted.length} inventory ledger${drifted.length === 1 ? '' : 's'} to their stored quantity (no count changed)`
  )
}
