// COPY of mmPosApp/src/main/db/services/maintenance/rebuilds.js (npm run engine). Do not edit here.
import { db } from '../../../../../platform/database.js'
import { columnsOf, definitionOf, rebuildTable } from './tables.js'

// Tables whose constraints changed after they existed. Each one checks if the table still has the old definition, so it
// runs once and does nothing afterwards.

/** Every role a user can have (the CHECK on user.role in schema.sql). */
export const USER_ROLES = [
  'SUPER_ADMIN',
  'ADMIN',
  'MANAGER',
  'CASHIER',
  'WAITER',
  'ACCOUNTER',
  'CHEF',
  'KITCHEN_HELPER'
]
const ROLE_COLUMN = `role TEXT NOT NULL CHECK(role IN (${USER_ROLES.map((r) => `'${r}'`).join(', ')}))`

/** What every synced table ends with. */
const SYNC_COLUMNS = `version INTEGER NOT NULL DEFAULT 1,
  deviceId TEXT,
  deletedAt TEXT,
  updatedAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  createdAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP`

/**
 * A repeated name used to be refused. It breaks the sync when two devices create the same product (or category, or
 * extra) offline: they are told apart by their id.
 */
export function allowRepeatedNames() {
  const tables = {
    item: `
      CREATE TABLE item (
        id TEXT PRIMARY KEY,
        categoryId TEXT,
        name TEXT NOT NULL,
        price NUMERIC NOT NULL,
        cost NUMERIC,
        taxRate NUMERIC,
        sku TEXT,
        barcode TEXT,
        isActive INTEGER NOT NULL DEFAULT 1 CHECK(isActive IN (0, 1)),
        trackInventory INTEGER NOT NULL DEFAULT 0 CHECK(trackInventory IN (0, 1)),
        inventoryMode TEXT NOT NULL DEFAULT 'ITEM' CHECK(inventoryMode IN ('ITEM', 'VARIATION')),
        productType TEXT CHECK(productType IN ('SINGLE', 'VARIATION')),
        variablePrice INTEGER NOT NULL DEFAULT 0 CHECK(variablePrice IN (0, 1)),
        soldByWeight INTEGER NOT NULL DEFAULT 0 CHECK(soldByWeight IN (0, 1)),
        locationIds TEXT NOT NULL DEFAULT '[]',
        printerId TEXT,
        photoId TEXT,
        version INTEGER NOT NULL DEFAULT 1,
        deviceId TEXT,
        deletedAt TEXT,
        archivedAt TEXT,
        updatedAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        createdAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (categoryId) REFERENCES category(id)
      )`,
    category: `
      CREATE TABLE category (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        isActive INTEGER NOT NULL DEFAULT 1 CHECK(isActive IN (0, 1)),
        ${SYNC_COLUMNS}
      )`,
    modifier: `
      CREATE TABLE modifier (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        price NUMERIC NOT NULL DEFAULT 0,
        isActive INTEGER NOT NULL DEFAULT 1 CHECK(isActive IN (0, 1)),
        photoId TEXT,
        ${SYNC_COLUMNS}
      )`
  }
  for (const [table, create] of Object.entries(tables)) {
    if (!/UNIQUE ?\(name\)/.test(definitionOf(table))) continue
    rebuildTable(table, { why: `removed UNIQUE(name) from ${table}`, create })
  }
}

/**
 * Nothing had ever written a recipe before they could use a variation, so there are no rows to keep: schema.sql makes
 * the table again right after this.
 */
export function dropOldRecipes() {
  const columns = columnsOf('item_recipe')
  if (!columns.length || columns.includes('ingredientVariationId')) return
  db.exec('DROP TABLE item_recipe')
  console.log('✅ Migration: item_recipe can point at a variation')
}

/**
 * Stock per variation: one row per product and location became one row per product, location and variation. The two
 * partial indexes keep the original guarantee for products without variations.
 */
export function keepStockPerVariation() {
  const columns = columnsOf('inventory_item')
  if (!columns.length || columns.includes('variationId')) return
  rebuildTable('inventory_item', {
    why: 'added variationId to inventory_item (per-variation stock)',
    create: `
      CREATE TABLE inventory_item (
        id TEXT PRIMARY KEY,
        locationId TEXT NOT NULL,
        itemId TEXT NOT NULL,
        variationId TEXT,
        quantity NUMERIC NOT NULL DEFAULT 0,
        minStock NUMERIC,
        maxStock NUMERIC,
        avgCost NUMERIC,
        lastCost NUMERIC,
        ${SYNC_COLUMNS},
        FOREIGN KEY (locationId) REFERENCES location(id),
        FOREIGN KEY (itemId) REFERENCES item(id) ON DELETE RESTRICT,
        FOREIGN KEY (variationId) REFERENCES item_variation(id)
      )`,
    indexes: `
      CREATE INDEX idx_inventory_item_location ON inventory_item(locationId);
      CREATE INDEX idx_inventory_item_item ON inventory_item(itemId);
      CREATE INDEX idx_inventory_item_variation ON inventory_item(variationId);
      CREATE INDEX idx_inventory_item_updated_deleted ON inventory_item(updatedAt, deletedAt);
      CREATE UNIQUE INDEX idx_inventory_item_location_item_no_variation
        ON inventory_item(locationId, itemId) WHERE variationId IS NULL AND deletedAt IS NULL;
      CREATE UNIQUE INDEX idx_inventory_item_location_item_variation
        ON inventory_item(locationId, itemId, variationId) WHERE variationId IS NOT NULL AND deletedAt IS NULL;
    `
  })
}

/** Someone who signs in with a phone has no email. */
export function allowUsersWithoutEmail() {
  const email = db.get(`SELECT "notnull" FROM pragma_table_info('user') WHERE name = 'email'`)
  if (email?.notnull !== 1) return
  rebuildTable('user', {
    why: 'made user.email nullable (phone-only user support)',
    create: `
      CREATE TABLE "user" (
        id TEXT PRIMARY KEY,
        name TEXT,
        lastName TEXT,
        email TEXT UNIQUE,
        phone TEXT UNIQUE,
        phonePrefix TEXT,
        passwordHash TEXT,
        pinHash TEXT,
        rfidCode TEXT,
        ${ROLE_COLUMN},
        twoFactorEnabled INTEGER NOT NULL DEFAULT 0 CHECK(twoFactorEnabled IN (0,1)),
        twoFactorMethod TEXT CHECK(twoFactorMethod IN ('OTP_EMAIL','OTP_SMS','TOTP_APP')),
        twoFactorSecret TEXT,
        businessId TEXT,
        locationId TEXT,
        isActive INTEGER NOT NULL DEFAULT 1 CHECK(isActive IN (0,1)),
        validated INTEGER NOT NULL DEFAULT 0 CHECK(validated IN (0,1)),
        ${SYNC_COLUMNS},
        FOREIGN KEY (locationId) REFERENCES location(id)
      )`,
    indexes: `
      CREATE UNIQUE INDEX IF NOT EXISTS idx_user_rfid ON "user"(rfidCode) WHERE rfidCode IS NOT NULL;
      CREATE UNIQUE INDEX IF NOT EXISTS idx_user_phone ON "user"(phone) WHERE phone IS NOT NULL;
      CREATE INDEX IF NOT EXISTS idx_user_business ON "user"(businessId);
      CREATE INDEX IF NOT EXISTS idx_user_location ON "user"(locationId);
      CREATE INDEX IF NOT EXISTS idx_user_updated_deleted ON "user"(updatedAt, deletedAt);
    `
  })
}

/**
 * Installs from before CHEF and KITCHEN_HELPER existed reject them. The statement the table was made with is reused, so
 * columns added since are carried over too, and so are its indexes and triggers.
 */
export function allowKitchenRoles() {
  const definition = definitionOf('user')
  if (!definition || definition.includes("'CHEF'")) return
  const roleCheck = /role\s+TEXT\s+NOT\s+NULL\s+CHECK\s*\(\s*role\s+IN\s*\([^)]*\)\s*\)/i
  if (!roleCheck.test(definition)) return // no role constraint: nothing to widen

  const extras = db.all(
    `SELECT sql FROM sqlite_master
     WHERE type IN ('index', 'trigger') AND tbl_name = 'user' AND sql IS NOT NULL`
  )
  rebuildTable('user', {
    why: 'user roles now include CHEF and KITCHEN_HELPER',
    create: definition.replace(roleCheck, ROLE_COLUMN),
    indexes: extras.map(({ sql }) => `${sql};`).join('\n')
  })
}

/**
 * Until the rename was done with legacy_alter_table (see rebuildTable), adding BILLING to the order left its products
 * and payments pointing at a table that no longer exists, and nothing could be read from them.
 */
export function repairOrderReferences() {
  const isBroken = (table) => definitionOf(table).includes('"_order_bak"')
  if (isBroken('order_payment')) {
    rebuildTable('order_payment', {
      why: 'order_payment points at its order again',
      create: `
      CREATE TABLE order_payment (
        id TEXT PRIMARY KEY,
        orderId TEXT NOT NULL,
        method TEXT NOT NULL CHECK(method IN ('CASH', 'CARD', 'WALLET', 'ONLINE', 'OTHER')),
        amount NUMERIC NOT NULL,
        metadata TEXT,
        paidAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        ${SYNC_COLUMNS},
        FOREIGN KEY (orderId) REFERENCES "order"(id) ON DELETE CASCADE
      )`,
      indexes: `
        CREATE INDEX IF NOT EXISTS idx_order_payment_order ON order_payment(orderId);
        CREATE INDEX IF NOT EXISTS idx_order_payment_updated_deleted ON order_payment(updatedAt, deletedAt);
      `
    })
  }
  if (isBroken('order_item')) {
    rebuildTable('order_item', {
      why: 'order_item points at its order again',
      create: `
      CREATE TABLE order_item (
        id TEXT PRIMARY KEY,
        orderId TEXT NOT NULL,
        itemId TEXT NOT NULL,
        variationId TEXT,
        quantity INTEGER NOT NULL DEFAULT 1,
        unitPrice NUMERIC NOT NULL,
        cost NUMERIC,
        taxRate NUMERIC,
        subtotal NUMERIC NOT NULL,
        total NUMERIC NOT NULL,
        inventoryProcessed INTEGER NOT NULL DEFAULT 0 CHECK(inventoryProcessed IN (0, 1)),
        notes TEXT,
        isActive INTEGER NOT NULL DEFAULT 1 CHECK(isActive IN (0, 1)),
        soldByWeight INTEGER NOT NULL DEFAULT 0 CHECK(soldByWeight IN (0, 1)),
        sentQuantity INTEGER NOT NULL DEFAULT 0,
        ${SYNC_COLUMNS},
        FOREIGN KEY (orderId) REFERENCES "order"(id),
        FOREIGN KEY (itemId) REFERENCES item(id),
        FOREIGN KEY (variationId) REFERENCES item_variation(id)
      )`,
      indexes: `
        CREATE INDEX IF NOT EXISTS idx_order_item_order ON order_item(orderId);
        CREATE INDEX IF NOT EXISTS idx_order_item_item_order ON order_item(itemId, orderId);
        CREATE INDEX IF NOT EXISTS idx_order_item_variation ON order_item(variationId);
        CREATE INDEX IF NOT EXISTS idx_order_item_updated_deleted ON order_item(updatedAt, deletedAt);
      `
    })
  }
}

export function allowBillingOrders() {
  if (definitionOf('order').includes("'BILLING'")) return
  rebuildTable('order', {
    why: 'added BILLING to order status CHECK constraint',
    create: `
      CREATE TABLE "order" (
        id TEXT PRIMARY KEY,
        locationId TEXT,
        userId TEXT NOT NULL,
        shiftId TEXT,
        tableId TEXT,
        status TEXT NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PENDING', 'IN_PROGRESS', 'SERVED', 'BILLING', 'COMPLETED', 'PAID', 'CANCELED')),
        subtotal NUMERIC NOT NULL DEFAULT 0,
        tax NUMERIC,
        discount NUMERIC,
        total NUMERIC NOT NULL DEFAULT 0,
        notes TEXT,
        deliveryPlatform TEXT,
        externalOrderId TEXT,
        deliveryConnectionId TEXT,
        deliveryStatus TEXT,
        ${SYNC_COLUMNS},
        paidAt TEXT,
        completedAt TEXT,
        canceledAt TEXT,
        cancelReason TEXT,
        canceledById TEXT,
        FOREIGN KEY (locationId) REFERENCES location(id),
        FOREIGN KEY (userId) REFERENCES "user"(id),
        FOREIGN KEY (shiftId) REFERENCES shift(id),
        FOREIGN KEY (tableId) REFERENCES restaurant_table(id)
      )`
  })
}

/** Printers got a station and could be ones installed in the computer. An old type or connection becomes the usual one. */
export function rebuildPrinters() {
  const columns = columnsOf('printer')
  const isCurrent =
    columns.includes('station') &&
    columns.includes('systemName') &&
    definitionOf('printer').includes("'system'")
  if (isCurrent) return
  rebuildTable('printer', {
    why: 'rebuilt printer table (station, systemName, system connection)',
    create: `
      CREATE TABLE printer (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        station TEXT,
        type TEXT NOT NULL DEFAULT 'receipt' CHECK(type IN ('receipt', 'kitchen', 'label')),
        connection TEXT NOT NULL DEFAULT 'usb' CHECK(connection IN ('usb', 'network', 'bluetooth', 'system')),
        address TEXT,
        port INTEGER DEFAULT 9100,
        systemName TEXT,
        isDefault INTEGER NOT NULL DEFAULT 0 CHECK(isDefault IN (0, 1)),
        isActive INTEGER NOT NULL DEFAULT 1 CHECK(isActive IN (0, 1)),
        paperWidth INTEGER NOT NULL DEFAULT 80,
        copies INTEGER NOT NULL DEFAULT 1,
        deletedAt TEXT,
        createdAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updatedAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      )`,
    indexes: `CREATE INDEX IF NOT EXISTS idx_printer_active ON printer(isActive, deletedAt);`,
    values: {
      type: `CASE WHEN type IN ('receipt', 'kitchen', 'label') THEN type ELSE 'receipt' END`,
      connection: `CASE WHEN connection IN ('usb', 'network', 'bluetooth', 'system') THEN connection ELSE 'usb' END`
    }
  })
}
