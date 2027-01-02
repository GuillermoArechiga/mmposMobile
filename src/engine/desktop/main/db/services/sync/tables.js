// COPY of mmPosApp/src/main/db/services/sync/tables.js (npm run engine). Do not edit here.
import { db } from '../../../../../platform/database.js'

// SQLite stores booleans as 0/1 — must cast to Boolean before sending to backend
const BOOLEAN_FIELDS = new Set([
  'trackInventory',
  'variablePrice',
  'soldByWeight',
  'twoFactorEnabled',
  'validated',
  'revoked',
  'inventoryProcessed',
  'deductTaxFromProfit',
  'pricesIncludeTax'
])
// Top-level nested objects to pass through (not strip) when normalizing for backend
// Nested objects that ride along with their parent on upload. Every other
// top-level object is dropped. cashSession was missing here until 2026-11-11, so
// no shift's opening cash, count or difference ever reached the server.
const DEPTH_ZERO_KEEP = new Set(['category', 'cashSession'])

// Local ↔ remote naming for every synced table. Exported so a test can assert
// it stays in step with the shared SYNC_TABLES list (see syncTables.shared.test.js).
export const TABLES = {
  business: { local: 'business', remote: 'business', key: 'business' },
  location: { local: 'location', remote: 'location', key: 'location' },
  device: { local: 'device', remote: 'device', key: 'device' },
  user: { local: 'user', remote: 'user', key: 'user' },
  category: { local: 'category', remote: 'category', key: 'category' },
  subscription: { local: 'subscription', remote: 'subscription', key: 'subscription' },
  item: { local: 'item', remote: 'item', key: 'item' },
  item_cost_history: {
    local: 'item_cost_history',
    remote: 'itemCostHistory',
    key: 'item_cost_history',
    aliases: ['itemCostHistory']
  },
  inventory_item: {
    local: 'inventory_item',
    remote: 'inventoryItem',
    key: 'inventory_item',
    aliases: ['inventoryItem'],
    // quantity is DERIVED on both sides, never a synced field. The backend gets
    // it by applying each inventory_movement delta exactly once (see
    // InventoryMovementService#applyChange, and InventoryItemService#applyChange
    // which refuses to read quantity off a synced row at all); this device does
    // the same locally — InventoryService#_recordMovement for the movements it
    // writes itself, recomputeQuantitiesFromLedger for the ones that arrive
    // from another device. Movements are append-only, so they never conflict:
    // deriving from them is the whole of inventory's sync contract.
    //
    // A download must therefore never write this column onto a row that
    // already exists locally. It used to, whenever this device had no
    // *inventory_item* outbox row pending — but syncTable() uploads and
    // downloads one table at a time, and inventory_item's own upload clears
    // exactly those rows moments before its download consults them, while the
    // inventory_movement rows that justify the local total are still queued
    // behind it in SYNC_TABLES. The guard was blind precisely when it was
    // needed, so the server's older total (computed without those movements)
    // overwrote the local one, and a round of add-to-order / remove-from-order
    // that nets to zero in the ledger could still walk the stored quantity
    // down by one per sync cycle.
    derivedColumnsOnUpdate: ['quantity']
  },
  inventory_movement: {
    local: 'inventory_movement',
    remote: 'inventoryMovement',
    key: 'inventory_movement',
    aliases: ['inventoryMovement']
  },
  area: { local: 'area', remote: 'area', key: 'area' },
  restaurant_table: {
    local: 'restaurant_table',
    remote: 'restaurantTable',
    key: 'restaurant_table',
    aliases: ['restaurantTable']
  },
  shift: { local: 'shift', remote: 'shift', key: 'shift' },
  shift_expense: {
    local: 'shift_expense',
    remote: 'shiftExpense',
    key: 'shift_expense',
    aliases: ['shiftExpense']
  },
  order: { local: 'order', remote: 'order', key: 'order' },
  order_audit_log: {
    local: 'order_audit_log',
    remote: 'orderAuditLog',
    key: 'order_audit_log',
    aliases: ['orderAuditLog']
  }
}

const TABLE_ALIASES = Object.values(TABLES).reduce((map, config) => {
  map.set(config.local, config)
  map.set(config.remote, config)
  for (const alias of config.aliases ?? []) map.set(alias, config)
  return map
}, new Map())

export function normalizeForBackend(payload, depth = 0) {
  const normalized = { ...payload }

  for (const key of Object.keys(normalized)) {
    if (key.startsWith('_')) delete normalized[key]
  }

  for (const key in normalized) {
    const value = normalized[key]

    if (key.startsWith('is') || key.startsWith('has') || BOOLEAN_FIELDS.has(key)) {
      normalized[key] = Boolean(value)
      continue
    }

    if (Array.isArray(value)) {
      normalized[key] = value.map((el) =>
        typeof el === 'object' && el !== null ? normalizeForBackend(el, depth + 1) : el
      )
      continue
    }

    if (typeof value === 'object' && value !== null) {
      if (depth === 0 && DEPTH_ZERO_KEEP.has(key)) {
        normalized[key] = normalizeForBackend(value, depth + 1)
      } else if (depth === 0) {
        delete normalized[key]
      } else {
        normalized[key] = normalizeForBackend(value, depth + 1)
      }
    }
  }

  return normalized
}

function resolveTable(table) {
  const config = TABLE_ALIASES.get(table)
  if (!config) throw new Error(`Unsupported sync table: ${table}`)
  return config
}

export function getOutboxTableNames(tables = []) {
  return Array.from(
    new Set(
      tables.flatMap((table) => {
        const config = TABLE_ALIASES.get(table)
        return config ? [config.local, config.remote] : [table]
      })
    )
  )
}

export function getLastPull(config) {
  const names = [config.key, config.remote, config.local]
  const placeholders = names.map(() => '?').join(',')
  return db.get(
    `SELECT lastPull FROM sync_metadata WHERE tableName IN (${placeholders}) ORDER BY lastPull DESC LIMIT 1`,
    names
  )?.lastPull
}

// Support command: forget a table's download cursor so the next sync downloads
// it in full. Local rows are kept; the version rules decide what gets updated.
export function resetLastPull(table) {
  const config = resolveTable(table)
  const names = [...new Set([config.key, config.remote, config.local])]
  db.run(`DELETE FROM sync_metadata WHERE tableName IN (${names.map(() => '?').join(',')})`, names)
  return config.key
}

export function setLastPull(config, ts) {
  db.run(
    `INSERT INTO sync_metadata (tableName, lastPull)
     VALUES (?, ?)
     ON CONFLICT(tableName) DO UPDATE SET lastPull=excluded.lastPull`,
    [config.key, ts]
  )

  for (const alias of [config.remote, config.local]) {
    if (alias !== config.key) db.run(`DELETE FROM sync_metadata WHERE tableName = ?`, [alias])
  }
}

export function assertValidTable(table) {
  if (!table) throw new Error('Invalid table')
  return resolveTable(table)
}
