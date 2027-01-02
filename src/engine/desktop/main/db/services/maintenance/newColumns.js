// COPY of mmPosApp/src/main/db/services/maintenance/newColumns.js (npm run engine). Do not edit here.
import { db } from '../../../../../platform/database.js'
import { backfillItemProductTypes } from '../serviceUtils.js'
import { addColumns, columnsOf, tableExists } from './tables.js'

// The columns that were added to a table after it existed. A new one goes here, in schema.sql, and in the CREATE
// statement of that table in rebuilds.js when it has one.

/** What schema.sql already counts on (its indexes, for example), so older databases need it before that runs. */
const BEFORE_SCHEMA = {
  user: { phone: 'TEXT', phonePrefix: 'TEXT', rfidCode: 'TEXT' },
  order_item: {
    cost: 'NUMERIC',
    soldByWeight: 'INTEGER NOT NULL DEFAULT 0',
    variationId: 'TEXT'
  },
  order: {
    deliveryPlatform: 'TEXT',
    externalOrderId: 'TEXT',
    deliveryConnectionId: 'TEXT',
    deliveryStatus: 'TEXT',
    canceledAt: 'TEXT',
    cancelReason: 'TEXT',
    canceledById: 'TEXT'
  },
  item_cost_history: { deletedAt: 'TEXT', variationId: 'TEXT' },
  item: {
    variablePrice: 'INTEGER NOT NULL DEFAULT 0',
    printerId: 'TEXT',
    sku: 'TEXT',
    barcode: 'TEXT',
    inventoryMode: `TEXT NOT NULL DEFAULT 'ITEM'`,
    soldByWeight: 'INTEGER NOT NULL DEFAULT 0',
    locationIds: `TEXT NOT NULL DEFAULT '[]'`
  },
  inventory_movement: {
    variationId: 'TEXT',
    previousQuantity: 'NUMERIC',
    newQuantity: 'NUMERIC'
  },
  item_variation: { barcode: 'TEXT', sku: 'TEXT', cost: 'NUMERIC' },
  item_modifier: { min: 'INTEGER', max: 'INTEGER' },
  // The floor plan of each area (JSON text), synced with the backend.
  area: { layout: 'TEXT' }
}

const AFTER_SCHEMA = {
  // Backoff for retryable (dependency) sync failures.
  outbox: { nextAttemptAt: 'TEXT' },
  business: {
    language: `TEXT NOT NULL DEFAULT 'en'`,
    currency: `TEXT NOT NULL DEFAULT 'USD'`,
    taxRate: 'REAL',
    pricesIncludeTax: 'INTEGER',
    ticketLogo: 'TEXT',
    rolePermissions: 'TEXT',
    deductTaxFromProfit: 'INTEGER NOT NULL DEFAULT 1'
  },
  subscription: { businessId: 'TEXT' },
  device: { posType: `TEXT NOT NULL DEFAULT 'RETAIL'` }
}

const addAll = (tables) =>
  Object.entries(tables).forEach(([table, columns]) => addColumns(table, columns))

export function addLocationColumns() {
  addColumns('location', {
    address: 'TEXT',
    city: 'TEXT',
    state: 'TEXT',
    zipCode: 'TEXT',
    country: 'TEXT',
    phone: 'TEXT',
    latitude: 'REAL',
    longitude: 'REAL',
    timezone: 'TEXT',
    taxRate: 'REAL',
    pricesIncludeTax: 'INTEGER'
  })
}

export function addColumnsBeforeSchema() {
  addAll(BEFORE_SCHEMA)
  for (const table of ['item_cost_history', 'inventory_movement']) {
    if (!tableExists(table)) continue
    db.exec(`CREATE INDEX IF NOT EXISTS idx_${table}_variation ON ${table}(variationId)`)
  }
}

export function addColumnsAfterSchema() {
  addAll(BEFORE_SCHEMA)
  addAll(AFTER_SCHEMA)
}

/** The language used to belong to each user; now the business has one. */
export function moveLanguageToBusiness() {
  if (!columnsOf('user').includes('language')) return
  db.run(`
    UPDATE business
    SET language = COALESCE(
      (
        SELECT u.language
        FROM "user" u
        WHERE u.businessId = business.id
          AND u.language IN ('en', 'es')
        ORDER BY u.updatedAt DESC
        LIMIT 1
      ),
      language,
      'en'
    )
    WHERE deletedAt IS NULL
  `)

  try {
    db.exec(`ALTER TABLE "user" DROP COLUMN language`)
    console.log('✅ Migration: moved language from user to business')
  } catch (err) {
    console.warn('⚠️ Migration: could not drop user.language:', err.message)
  }
}

export function clearPlainPins() {
  if (!columnsOf('user').includes('plainPassword')) return
  db.exec(`UPDATE "user" SET plainPassword = NULL WHERE pinHash IS NOT NULL`)
  console.log('✅ Migration: cleared plaintext PIN values from user')
}

export function addProductColumns() {
  addColumns('item', { productType: `TEXT CHECK(productType IN ('SINGLE', 'VARIATION'))` })
  // Every start: it only touches rows with no type yet.
  const filled = backfillItemProductTypes()?.changes
  if (filled) console.log(`✅ Migration: backfilled productType on ${filled} item(s)`)

  // A product removed on another device while this one had no column for it came down without the mark: pull the
  // catalog again.
  if (addColumns('item', { archivedAt: 'TEXT' }).length) {
    db.run(`DELETE FROM sync_metadata WHERE tableName = 'item'`)
  }
}

export function addPhotoColumns() {
  for (const table of ['item', 'item_variation', 'modifier']) addColumns(table, { photoId: 'TEXT' })
}
