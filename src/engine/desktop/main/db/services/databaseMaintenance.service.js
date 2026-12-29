// COPY of mmPosApp/src/main/db/services/databaseMaintenance.service.js (npm run engine). Do not edit here.
import { db } from '../../../../platform/database.js'
import { newId, now, addToOutbox, backfillItemProductTypes } from './serviceUtils.js'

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

/** Queues a locally created area for upload, so the backend knows it before any table points at it. */
function queueAreaCreate(id) {
  const row = db.get(`SELECT * FROM area WHERE id = ? LIMIT 1`, [id])
  if (row) addToOutbox('area', 'CREATE', row)
}

export const DatabaseMaintenanceService = {
  ensureCoreTables() {
    db.exec(`
      CREATE TABLE IF NOT EXISTS app_config (
        key TEXT PRIMARY KEY,
        value TEXT,
        updatedAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `)
    db.exec(`
      CREATE TABLE IF NOT EXISTS order_adjustment (
        id TEXT PRIMARY KEY,
        orderId TEXT NOT NULL,
        userId TEXT NOT NULL,
        action TEXT NOT NULL,
        details TEXT,
        createdAt TEXT NOT NULL,
        updatedAt TEXT NOT NULL
      );
    `)
    db.exec(`
      CREATE TABLE IF NOT EXISTS order_audit_log (
        id TEXT PRIMARY KEY,
        orderId TEXT NOT NULL,
        userId TEXT,
        userRole TEXT,
        action TEXT NOT NULL,
        entityType TEXT NOT NULL,
        entityId TEXT,
        summary TEXT,
        beforeJson TEXT,
        afterJson TEXT,
        diffJson TEXT,
        metadata TEXT,
        locationId TEXT,
        shiftId TEXT,
        tableId TEXT,
        createdAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (orderId) REFERENCES "order"(id),
        FOREIGN KEY (userId) REFERENCES "user"(id)
      );

      CREATE INDEX IF NOT EXISTS idx_order_audit_order
      ON order_audit_log(orderId, createdAt);

      CREATE INDEX IF NOT EXISTS idx_order_audit_user
      ON order_audit_log(userId, createdAt);

      CREATE INDEX IF NOT EXISTS idx_order_audit_location
      ON order_audit_log(locationId, createdAt);

      CREATE INDEX IF NOT EXISTS idx_order_audit_action
      ON order_audit_log(action, createdAt);
    `)
  },

  executeSchemaStatements(schemaSql) {
    // Add any columns that schema.sql now references (e.g. in new indexes) but may
    // not exist in older DBs. This must happen before schema.sql runs so that
    // CREATE INDEX statements don't fail with "no such column".
    this._preSchemaColumnMigrations()

    const statements = schemaSql
      .split(';')
      .map((statement) => statement.trim())
      .filter(Boolean)

    for (const statement of statements) {
      try {
        db.exec(`${statement};`)
      } catch (err) {
        console.error('❌ Schema failed:', statement)
        throw err
      }
    }

    db.exec('PRAGMA optimize')
  },

  _preSchemaColumnMigrations() {
    const locationTableExists = db.get(
      `SELECT name FROM sqlite_master WHERE type='table' AND name='location'`
    )
    if (locationTableExists) {
      const locationColumns = db.all(`PRAGMA table_info("location")`).map((c) => c.name)
      const locationMigrations = [
        ['address', 'TEXT'],
        ['city', 'TEXT'],
        ['state', 'TEXT'],
        ['zipCode', 'TEXT'],
        ['country', 'TEXT'],
        ['phone', 'TEXT'],
        ['latitude', 'REAL'],
        ['longitude', 'REAL'],
        ['timezone', 'TEXT'],
        ['taxRate', 'REAL'],
        ['pricesIncludeTax', 'INTEGER']
      ]
      for (const [col, type] of locationMigrations) {
        if (!locationColumns.includes(col)) {
          db.exec(`ALTER TABLE location ADD COLUMN ${col} ${type}`)
          console.log(`✅ Pre-schema migration: added ${col} column to location`)
        }
      }
    }

    const tableExists = db.get(`SELECT name FROM sqlite_master WHERE type='table' AND name='user'`)
    if (!tableExists) return

    const userColumns = db.all(`PRAGMA table_info("user")`).map((c) => c.name)

    if (!userColumns.includes('phone')) {
      db.exec(`ALTER TABLE "user" ADD COLUMN phone TEXT`)
      console.log('✅ Pre-schema migration: added phone column to user')
    }

    if (!userColumns.includes('phonePrefix')) {
      db.exec(`ALTER TABLE "user" ADD COLUMN phonePrefix TEXT`)
      console.log('✅ Pre-schema migration: added phonePrefix column to user')
    }

    if (!userColumns.includes('rfidCode')) {
      db.exec(`ALTER TABLE "user" ADD COLUMN rfidCode TEXT`)
      console.log('✅ Pre-schema migration: added rfidCode column to user')
    }

    const orderItemTableExists = db.get(
      `SELECT name FROM sqlite_master WHERE type='table' AND name='order_item'`
    )
    if (orderItemTableExists) {
      const orderItemColumns = db.all(`PRAGMA table_info("order_item")`).map((c) => c.name)
      if (!orderItemColumns.includes('cost')) {
        db.exec(`ALTER TABLE order_item ADD COLUMN cost NUMERIC`)
        console.log('✅ Pre-schema migration: added cost column to order_item')
      }

      if (!orderItemColumns.includes('soldByWeight')) {
        db.exec(`ALTER TABLE order_item ADD COLUMN soldByWeight INTEGER NOT NULL DEFAULT 0`)
        console.log('✅ Pre-schema migration: added soldByWeight column to order_item')
      }

      if (!orderItemColumns.includes('variationId')) {
        db.exec(`ALTER TABLE order_item ADD COLUMN variationId TEXT`)
        console.log('✅ Pre-schema migration: added variationId column to order_item')
      }
    }

    const orderTableExists = db.get(
      `SELECT name FROM sqlite_master WHERE type='table' AND name='order'`
    )
    if (orderTableExists) {
      const orderColumns = db.all(`PRAGMA table_info("order")`).map((c) => c.name)
      const orderMigrations = [
        ['deliveryPlatform', 'TEXT'],
        ['externalOrderId', 'TEXT'],
        ['deliveryConnectionId', 'TEXT'],
        ['deliveryStatus', 'TEXT'],
        ['canceledAt', 'TEXT'],
        ['cancelReason', 'TEXT'],
        ['canceledById', 'TEXT']
      ]
      for (const [col, type] of orderMigrations) {
        if (!orderColumns.includes(col)) {
          db.exec(`ALTER TABLE "order" ADD COLUMN ${col} ${type}`)
          console.log(`✅ Pre-schema migration: added ${col} column to order`)
        }
      }
    }

    const costHistoryTableExists = db.get(
      `SELECT name FROM sqlite_master WHERE type='table' AND name='item_cost_history'`
    )
    if (costHistoryTableExists) {
      const costHistoryColumns = db.all(`PRAGMA table_info("item_cost_history")`).map((c) => c.name)
      if (!costHistoryColumns.includes('deletedAt')) {
        db.exec(`ALTER TABLE item_cost_history ADD COLUMN deletedAt TEXT`)
        console.log('✅ Pre-schema migration: added deletedAt column to item_cost_history')
      }
      if (!costHistoryColumns.includes('variationId')) {
        db.exec(`ALTER TABLE item_cost_history ADD COLUMN variationId TEXT`)
        db.exec(
          `CREATE INDEX IF NOT EXISTS idx_item_cost_history_variation ON item_cost_history(variationId)`
        )
        console.log('✅ Pre-schema migration: added variationId column to item_cost_history')
      }
    }

    const itemTableExists = db.get(
      `SELECT name FROM sqlite_master WHERE type='table' AND name='item'`
    )
    if (itemTableExists) {
      const itemColumns = db.all(`PRAGMA table_info("item")`).map((c) => c.name)
      if (!itemColumns.includes('variablePrice')) {
        db.exec(`ALTER TABLE item ADD COLUMN variablePrice INTEGER NOT NULL DEFAULT 0`)
        console.log('✅ Pre-schema migration: added variablePrice column to item')
      }

      if (!itemColumns.includes('printerId')) {
        db.exec(`ALTER TABLE item ADD COLUMN printerId TEXT`)
        console.log('✅ Pre-schema migration: added printerId column to item')
      }

      if (!itemColumns.includes('sku')) {
        db.exec(`ALTER TABLE item ADD COLUMN sku TEXT`)
        console.log('✅ Pre-schema migration: added sku column to item')
      }

      if (!itemColumns.includes('barcode')) {
        db.exec(`ALTER TABLE item ADD COLUMN barcode TEXT`)
        console.log('✅ Pre-schema migration: added barcode column to item')
      }

      if (!itemColumns.includes('inventoryMode')) {
        db.exec(`ALTER TABLE item ADD COLUMN inventoryMode TEXT NOT NULL DEFAULT 'ITEM'`)
        console.log('✅ Pre-schema migration: added inventoryMode column to item')
      }

      if (!itemColumns.includes('soldByWeight')) {
        db.exec(`ALTER TABLE item ADD COLUMN soldByWeight INTEGER NOT NULL DEFAULT 0`)
        console.log('✅ Pre-schema migration: added soldByWeight column to item')
      }

      if (!itemColumns.includes('locationIds')) {
        db.exec(`ALTER TABLE item ADD COLUMN locationIds TEXT NOT NULL DEFAULT '[]'`)
        console.log('✅ Pre-schema migration: added locationIds column to item')
      }

      // Remove UNIQUE(name) from item — it breaks sync when two devices create items
      // with the same name offline (different IDs). Items are identified by UUID.
      const itemDDL =
        db.get(`SELECT sql FROM sqlite_master WHERE type='table' AND name='item'`)?.sql ?? ''
      if (itemDDL.includes('UNIQUE (name)') || itemDDL.includes('UNIQUE(name)')) {
        const existingCols = db.all(`PRAGMA table_info("item")`).map((c) => c.name)
        const knownCols = [
          'id',
          'categoryId',
          'name',
          'price',
          'cost',
          'taxRate',
          'sku',
          'barcode',
          'isActive',
          'trackInventory',
          'inventoryMode',
          'productType',
          'variablePrice',
          'soldByWeight',
          'locationIds',
          'printerId',
          'photoId',
          'version',
          'deviceId',
          'deletedAt',
          'archivedAt',
          'updatedAt',
          'createdAt'
        ]
        const colList = knownCols
          .filter((c) => existingCols.includes(c))
          .map((c) => `"${c}"`)
          .join(', ')

        db.exec('PRAGMA foreign_keys = OFF')
        db.exec('PRAGMA legacy_alter_table = ON')
        try {
          db.exec(`
            BEGIN TRANSACTION;
            ALTER TABLE item RENAME TO _item_bak_unique;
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
            );
            INSERT INTO item (${colList}) SELECT ${colList} FROM _item_bak_unique;
            DROP TABLE _item_bak_unique;
            COMMIT;
          `)
          console.log('✅ Pre-schema migration: removed UNIQUE(name) from item')
        } catch (err) {
          try {
            db.exec('ROLLBACK')
          } catch {
            /* ignore */
          }
          console.error('❌ Pre-schema migration failed (item UNIQUE name removal):', err.message)
          throw err
        } finally {
          db.exec('PRAGMA legacy_alter_table = OFF')
          db.exec('PRAGMA foreign_keys = ON')
        }
      }
    }

    // item_recipe was a schema stub with zero real usage until this feature —
    // no code path anywhere has ever written a row, so unlike the other
    // rebuilds in this file (which preserve real data), this is safe as a
    // plain drop + recreate rather than a rename/copy/drop dance. This must
    // run pre-schema (like the other guards in this method) because
    // schema.sql's CREATE INDEX on ingredientVariationId fails on older DBs
    // otherwise.
    const itemRecipeColumns = db.all(`PRAGMA table_info(item_recipe)`).map((col) => col.name)
    if (itemRecipeColumns.length && !itemRecipeColumns.includes('ingredientVariationId')) {
      db.exec(`DROP TABLE IF EXISTS item_recipe`)
      db.exec(`
        CREATE TABLE item_recipe (
          id TEXT PRIMARY KEY,
          itemId TEXT NOT NULL,
          ingredientId TEXT NOT NULL,
          ingredientVariationId TEXT,
          quantity NUMERIC NOT NULL,

          version INTEGER NOT NULL DEFAULT 1,
          deviceId TEXT,
          deletedAt TEXT,
          updatedAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
          createdAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

          FOREIGN KEY (itemId) REFERENCES item(id) ON DELETE CASCADE,
          FOREIGN KEY (ingredientId) REFERENCES item(id),
          FOREIGN KEY (ingredientVariationId) REFERENCES item_variation(id)
        )
      `)
      db.exec(`CREATE INDEX idx_item_recipe_item ON item_recipe(itemId)`)
      db.exec(`CREATE INDEX idx_item_recipe_ingredient ON item_recipe(ingredientId)`)
      db.exec(
        `CREATE INDEX idx_item_recipe_ingredient_variation ON item_recipe(ingredientVariationId)`
      )
      db.exec(`CREATE INDEX idx_item_recipe_updated_deleted ON item_recipe(updatedAt, deletedAt)`)
      db.exec(`
        CREATE UNIQUE INDEX idx_item_recipe_item_ingredient_no_variation
        ON item_recipe(itemId, ingredientId) WHERE ingredientVariationId IS NULL
      `)
      db.exec(`
        CREATE UNIQUE INDEX idx_item_recipe_item_ingredient_variation
        ON item_recipe(itemId, ingredientId, ingredientVariationId) WHERE ingredientVariationId IS NOT NULL
      `)
      console.log('✅ Pre-schema migration: rebuilt item_recipe with ingredientVariationId')
    }

    // Remove UNIQUE(name) from category — same sync conflict risk as item
    const categoryTableExists = db.get(
      `SELECT name FROM sqlite_master WHERE type='table' AND name='category'`
    )
    if (categoryTableExists) {
      const categoryDDL =
        db.get(`SELECT sql FROM sqlite_master WHERE type='table' AND name='category'`)?.sql ?? ''
      if (categoryDDL.includes('UNIQUE (name)') || categoryDDL.includes('UNIQUE(name)')) {
        const existingCols = db.all(`PRAGMA table_info("category")`).map((c) => c.name)
        const knownCols = [
          'id',
          'name',
          'isActive',
          'version',
          'deviceId',
          'deletedAt',
          'updatedAt',
          'createdAt'
        ]
        const colList = knownCols
          .filter((c) => existingCols.includes(c))
          .map((c) => `"${c}"`)
          .join(', ')

        db.exec('PRAGMA foreign_keys = OFF')
        db.exec('PRAGMA legacy_alter_table = ON')
        try {
          db.exec(`
            BEGIN TRANSACTION;
            ALTER TABLE category RENAME TO _category_bak_unique;
            CREATE TABLE category (
              id TEXT PRIMARY KEY,
              name TEXT NOT NULL,
              isActive INTEGER NOT NULL DEFAULT 1 CHECK(isActive IN (0, 1)),
              version INTEGER NOT NULL DEFAULT 1,
              deviceId TEXT,
              deletedAt TEXT,
              updatedAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
              createdAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            );
            INSERT INTO category (${colList}) SELECT ${colList} FROM _category_bak_unique;
            DROP TABLE _category_bak_unique;
            COMMIT;
          `)
          console.log('✅ Pre-schema migration: removed UNIQUE(name) from category')
        } catch (err) {
          try {
            db.exec('ROLLBACK')
          } catch {
            /* ignore */
          }
          console.error(
            '❌ Pre-schema migration failed (category UNIQUE name removal):',
            err.message
          )
          throw err
        } finally {
          db.exec('PRAGMA legacy_alter_table = OFF')
          db.exec('PRAGMA foreign_keys = ON')
        }
      }
    }

    // Remove UNIQUE(name) from modifier — same sync conflict risk
    const modifierTableExists = db.get(
      `SELECT name FROM sqlite_master WHERE type='table' AND name='modifier'`
    )
    if (modifierTableExists) {
      const modifierDDL =
        db.get(`SELECT sql FROM sqlite_master WHERE type='table' AND name='modifier'`)?.sql ?? ''
      if (modifierDDL.includes('UNIQUE (name)') || modifierDDL.includes('UNIQUE(name)')) {
        const existingCols = db.all(`PRAGMA table_info("modifier")`).map((c) => c.name)
        const knownCols = [
          'id',
          'name',
          'price',
          'isActive',
          'photoId',
          'version',
          'deviceId',
          'deletedAt',
          'updatedAt',
          'createdAt'
        ]
        const colList = knownCols
          .filter((c) => existingCols.includes(c))
          .map((c) => `"${c}"`)
          .join(', ')

        db.exec('PRAGMA foreign_keys = OFF')
        db.exec('PRAGMA legacy_alter_table = ON')
        try {
          db.exec(`
            BEGIN TRANSACTION;
            ALTER TABLE modifier RENAME TO _modifier_bak_unique;
            CREATE TABLE modifier (
              id TEXT PRIMARY KEY,
              name TEXT NOT NULL,
              price NUMERIC NOT NULL DEFAULT 0,
              isActive INTEGER NOT NULL DEFAULT 1 CHECK(isActive IN (0, 1)),
              photoId TEXT,
              version INTEGER NOT NULL DEFAULT 1,
              deviceId TEXT,
              deletedAt TEXT,
              updatedAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
              createdAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            );
            INSERT INTO modifier (${colList}) SELECT ${colList} FROM _modifier_bak_unique;
            DROP TABLE _modifier_bak_unique;
            COMMIT;
          `)
          console.log('✅ Pre-schema migration: removed UNIQUE(name) from modifier')
        } catch (err) {
          try {
            db.exec('ROLLBACK')
          } catch {
            /* ignore */
          }
          console.error(
            '❌ Pre-schema migration failed (modifier UNIQUE name removal):',
            err.message
          )
          throw err
        } finally {
          db.exec('PRAGMA legacy_alter_table = OFF')
          db.exec('PRAGMA foreign_keys = ON')
        }
      }
    }

    // Per-variation inventory: inventory_item's inline UNIQUE(locationId, itemId)
    // must be replaced with two partial unique indexes so items switched to
    // VARIATION inventory mode can have one stock row per variation, while the
    // exact original guarantee (one row per item+location with no variation)
    // is preserved for every row that exists today. SQLite can't drop an
    // inline UNIQUE without rebuilding the table (same as the item/category/
    // modifier UNIQUE(name) removals above).
    const inventoryItemTableExists = db.get(
      `SELECT name FROM sqlite_master WHERE type='table' AND name='inventory_item'`
    )
    if (inventoryItemTableExists) {
      const inventoryItemColumns = db.all(`PRAGMA table_info("inventory_item")`).map((c) => c.name)

      if (!inventoryItemColumns.includes('variationId')) {
        const knownInventoryItemCols = [
          'id',
          'locationId',
          'itemId',
          'quantity',
          'minStock',
          'maxStock',
          'avgCost',
          'lastCost',
          'version',
          'deviceId',
          'deletedAt',
          'updatedAt',
          'createdAt'
        ]
        const inventoryItemColList = knownInventoryItemCols
          .filter((c) => inventoryItemColumns.includes(c))
          .map((c) => `"${c}"`)
          .join(', ')

        db.exec('PRAGMA foreign_keys = OFF')
        db.exec('PRAGMA legacy_alter_table = ON')
        try {
          db.exec(`
            BEGIN TRANSACTION;
            ALTER TABLE inventory_item RENAME TO _inventory_item_bak;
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
              version INTEGER NOT NULL DEFAULT 1,
              deviceId TEXT,
              deletedAt TEXT,
              updatedAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
              createdAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
              FOREIGN KEY (locationId) REFERENCES location(id),
              FOREIGN KEY (itemId) REFERENCES item(id) ON DELETE RESTRICT,
              FOREIGN KEY (variationId) REFERENCES item_variation(id)
            );
            INSERT INTO inventory_item (${inventoryItemColList})
            SELECT ${inventoryItemColList}
            FROM _inventory_item_bak;
            DROP TABLE _inventory_item_bak;
            CREATE INDEX idx_inventory_item_location ON inventory_item(locationId);
            CREATE INDEX idx_inventory_item_item ON inventory_item(itemId);
            CREATE INDEX idx_inventory_item_variation ON inventory_item(variationId);
            CREATE INDEX idx_inventory_item_updated_deleted ON inventory_item(updatedAt, deletedAt);
            CREATE UNIQUE INDEX idx_inventory_item_location_item_no_variation
              ON inventory_item(locationId, itemId) WHERE variationId IS NULL AND deletedAt IS NULL;
            CREATE UNIQUE INDEX idx_inventory_item_location_item_variation
              ON inventory_item(locationId, itemId, variationId) WHERE variationId IS NOT NULL AND deletedAt IS NULL;
            COMMIT;
          `)
          console.log(
            '✅ Pre-schema migration: added variationId to inventory_item (per-variation stock)'
          )
        } catch (err) {
          try {
            db.exec('ROLLBACK')
          } catch {
            /* ignore */
          }
          console.error('❌ Pre-schema migration failed (inventory_item variationId):', err.message)
          throw err
        } finally {
          db.exec('PRAGMA legacy_alter_table = OFF')
          db.exec('PRAGMA foreign_keys = ON')
        }
      }
    }

    const inventoryMovementTableExists = db.get(
      `SELECT name FROM sqlite_master WHERE type='table' AND name='inventory_movement'`
    )
    if (inventoryMovementTableExists) {
      const inventoryMovementColumns = db
        .all(`PRAGMA table_info("inventory_movement")`)
        .map((c) => c.name)
      if (!inventoryMovementColumns.includes('variationId')) {
        db.exec(`ALTER TABLE inventory_movement ADD COLUMN variationId TEXT`)
        db.exec(
          `CREATE INDEX IF NOT EXISTS idx_inventory_movement_variation ON inventory_movement(variationId)`
        )
        console.log('✅ Pre-schema migration: added variationId column to inventory_movement')
      }

      if (!inventoryMovementColumns.includes('previousQuantity')) {
        db.exec(`ALTER TABLE inventory_movement ADD COLUMN previousQuantity NUMERIC`)
        console.log('✅ Pre-schema migration: added previousQuantity column to inventory_movement')
      }

      if (!inventoryMovementColumns.includes('newQuantity')) {
        db.exec(`ALTER TABLE inventory_movement ADD COLUMN newQuantity NUMERIC`)
        console.log('✅ Pre-schema migration: added newQuantity column to inventory_movement')
      }
    }

    const itemVariationTableExists = db.get(
      `SELECT name FROM sqlite_master WHERE type='table' AND name='item_variation'`
    )
    if (itemVariationTableExists) {
      const variationColumns = db.all(`PRAGMA table_info("item_variation")`).map((c) => c.name)
      if (!variationColumns.includes('barcode')) {
        db.exec(`ALTER TABLE item_variation ADD COLUMN barcode TEXT`)
        console.log('✅ Pre-schema migration: added barcode column to item_variation')
      }
      if (!variationColumns.includes('sku')) {
        db.exec(`ALTER TABLE item_variation ADD COLUMN sku TEXT`)
        console.log('✅ Pre-schema migration: added sku column to item_variation')
      }
      if (!variationColumns.includes('cost')) {
        db.exec(`ALTER TABLE item_variation ADD COLUMN cost NUMERIC`)
        console.log('✅ Pre-schema migration: added cost column to item_variation')
      }
    }

    const itemModifierTableExists = db.get(
      `SELECT name FROM sqlite_master WHERE type='table' AND name='item_modifier'`
    )
    if (itemModifierTableExists) {
      const itemModifierColumns = db.all(`PRAGMA table_info("item_modifier")`).map((c) => c.name)
      if (!itemModifierColumns.includes('min')) {
        db.exec(`ALTER TABLE item_modifier ADD COLUMN min INTEGER`)
        console.log('✅ Pre-schema migration: added min column to item_modifier')
      }
      if (!itemModifierColumns.includes('max')) {
        db.exec(`ALTER TABLE item_modifier ADD COLUMN max INTEGER`)
        console.log('✅ Pre-schema migration: added max column to item_modifier')
      }
    }

    // area.layout: the floor plan of each area (JSON text), synced with the backend.
    if (db.get(`SELECT name FROM sqlite_master WHERE type='table' AND name='area'`)) {
      const areaColumns = db.all(`PRAGMA table_info("area")`).map((c) => c.name)
      if (!areaColumns.includes('layout')) {
        db.exec(`ALTER TABLE area ADD COLUMN layout TEXT`)
        console.log('✅ Pre-schema migration: added layout column to area')
      }
    }
  },

  runMigrations() {
    // outbox.nextAttemptAt: backoff for retryable (dependency) sync failures.
    if (db.get(`SELECT name FROM sqlite_master WHERE type='table' AND name='outbox'`)) {
      const outboxColumns = db.all(`PRAGMA table_info(outbox)`).map((c) => c.name)
      if (!outboxColumns.includes('nextAttemptAt')) {
        db.exec(`ALTER TABLE outbox ADD COLUMN nextAttemptAt TEXT`)
      }
    }

    db.exec(`
      CREATE TABLE IF NOT EXISTS business (
        id TEXT PRIMARY KEY,
        name TEXT,
        address TEXT,
        language TEXT NOT NULL DEFAULT 'en' CHECK(language IN ('en', 'es')),
        currency TEXT NOT NULL DEFAULT 'USD',
        deductTaxFromProfit INTEGER NOT NULL DEFAULT 1,
        version INTEGER NOT NULL DEFAULT 1,
        deviceId TEXT,
        deletedAt TEXT,
        updatedAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        createdAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );

      CREATE INDEX IF NOT EXISTS idx_business_updated_deleted
      ON business(updatedAt, deletedAt);
    `)

    let userColumns = db.all(`PRAGMA table_info("user")`).map((col) => col.name)
    const businessColumns = db.all(`PRAGMA table_info("business")`).map((col) => col.name)

    // Make email nullable — phone-only users have email: null on the backend, which would
    // fail insertion into the old schema where email was NOT NULL.
    const emailColInfo = db.get(
      `SELECT "notnull" FROM pragma_table_info('user') WHERE name = 'email'`
    )
    if (emailColInfo?.notnull === 1) {
      const existingCols = new Set(db.all(`PRAGMA table_info("user")`).map((c) => c.name))
      const newTableCols = [
        'id',
        'name',
        'lastName',
        'email',
        'phone',
        'phonePrefix',
        'passwordHash',
        'pinHash',
        'rfidCode',
        'role',
        'twoFactorEnabled',
        'twoFactorMethod',
        'twoFactorSecret',
        'businessId',
        'locationId',
        'isActive',
        'validated',
        'version',
        'deviceId',
        'deletedAt',
        'updatedAt',
        'createdAt'
      ]
      const colList = newTableCols
        .filter((c) => existingCols.has(c))
        .map((c) => `"${c}"`)
        .join(', ')
      db.exec('PRAGMA foreign_keys = OFF')
      db.exec('PRAGMA legacy_alter_table = ON')
      try {
        db.exec(`
          BEGIN TRANSACTION;
          ALTER TABLE "user" RENAME TO "_user_bk_email";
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
            role TEXT NOT NULL CHECK(role IN ('SUPER_ADMIN','ADMIN','MANAGER','CASHIER','WAITER','ACCOUNTER','CHEF','KITCHEN_HELPER')),
            twoFactorEnabled INTEGER NOT NULL DEFAULT 0 CHECK(twoFactorEnabled IN (0,1)),
            twoFactorMethod TEXT CHECK(twoFactorMethod IN ('OTP_EMAIL','OTP_SMS','TOTP_APP')),
            twoFactorSecret TEXT,
            businessId TEXT,
            locationId TEXT,
            isActive INTEGER NOT NULL DEFAULT 1 CHECK(isActive IN (0,1)),
            validated INTEGER NOT NULL DEFAULT 0 CHECK(validated IN (0,1)),
            version INTEGER NOT NULL DEFAULT 1,
            deviceId TEXT,
            deletedAt TEXT,
            updatedAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            createdAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (locationId) REFERENCES location(id)
          );
          INSERT INTO "user" (${colList}) SELECT ${colList} FROM "_user_bk_email";
          DROP TABLE "_user_bk_email";
          COMMIT;
        `)
        db.exec(
          `CREATE UNIQUE INDEX IF NOT EXISTS idx_user_rfid ON "user"(rfidCode) WHERE rfidCode IS NOT NULL`
        )
        db.exec(
          `CREATE UNIQUE INDEX IF NOT EXISTS idx_user_phone ON "user"(phone) WHERE phone IS NOT NULL`
        )
        db.exec(`CREATE INDEX IF NOT EXISTS idx_user_business ON "user"(businessId)`)
        db.exec(`CREATE INDEX IF NOT EXISTS idx_user_location ON "user"(locationId)`)
        db.exec(
          `CREATE INDEX IF NOT EXISTS idx_user_updated_deleted ON "user"(updatedAt, deletedAt)`
        )
        console.log('✅ Migration: made user.email nullable (phone-only user support)')
      } catch (err) {
        try {
          db.exec('ROLLBACK')
        } catch {
          /* ignore */
        }
        console.error('❌ Migration failed (user email nullable):', err.message)
        throw err
      } finally {
        db.exec('PRAGMA legacy_alter_table = OFF')
        db.exec('PRAGMA foreign_keys = ON')
      }

      userColumns = db.all(`PRAGMA table_info("user")`).map((col) => col.name)
    }

    if (!userColumns.includes('rfidCode')) {
      db.exec(`ALTER TABLE "user" ADD COLUMN rfidCode TEXT`)
      console.log('✅ Migration: added rfidCode column to user')
    }

    if (!businessColumns.includes('language')) {
      db.exec(`ALTER TABLE business ADD COLUMN language TEXT NOT NULL DEFAULT 'en'`)
      console.log('✅ Migration: added language column to business')
    }

    if (!businessColumns.includes('currency')) {
      db.exec(`ALTER TABLE business ADD COLUMN currency TEXT NOT NULL DEFAULT 'USD'`)
      console.log('✅ Migration: added currency column to business')
    }

    for (const [column, type] of [
      ['taxRate', 'REAL'],
      ['pricesIncludeTax', 'INTEGER'],
      ['ticketLogo', 'TEXT'],
      ['rolePermissions', 'TEXT']
    ]) {
      if (!businessColumns.includes(column)) {
        db.exec(`ALTER TABLE business ADD COLUMN ${column} ${type}`)
        console.log(`✅ Migration: added ${column} column to business`)
      }
    }

    if (!businessColumns.includes('deductTaxFromProfit')) {
      db.exec(`ALTER TABLE business ADD COLUMN deductTaxFromProfit INTEGER NOT NULL DEFAULT 1`)
      console.log('✅ Migration: added deductTaxFromProfit column to business')
    }

    if (userColumns.includes('language')) {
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

    if (userColumns.includes('plainPassword')) {
      db.exec(`UPDATE "user" SET plainPassword = NULL WHERE pinHash IS NOT NULL`)
      console.log('✅ Migration: cleared plaintext PIN values from user')
    }

    const itemColumns = db.all(`PRAGMA table_info("item")`).map((col) => col.name)

    if (!itemColumns.includes('variablePrice')) {
      db.exec(`ALTER TABLE item ADD COLUMN variablePrice INTEGER NOT NULL DEFAULT 0`)
      console.log('✅ Migration: added variablePrice column to item')
    }

    if (!itemColumns.includes('printerId')) {
      db.exec(`ALTER TABLE item ADD COLUMN printerId TEXT`)
      console.log('✅ Migration: added printerId column to item')
    }

    if (!itemColumns.includes('sku')) {
      db.exec(`ALTER TABLE item ADD COLUMN sku TEXT`)
      console.log('✅ Migration: added sku column to item')
    }

    if (!itemColumns.includes('barcode')) {
      db.exec(`ALTER TABLE item ADD COLUMN barcode TEXT`)
      console.log('✅ Migration: added barcode column to item')
    }

    if (!itemColumns.includes('inventoryMode')) {
      db.exec(`ALTER TABLE item ADD COLUMN inventoryMode TEXT NOT NULL DEFAULT 'ITEM'`)
      console.log('✅ Migration: added inventoryMode column to item')
    }

    if (!itemColumns.includes('productType')) {
      db.exec(
        `ALTER TABLE item ADD COLUMN productType TEXT CHECK(productType IN ('SINGLE', 'VARIATION'))`
      )
      console.log('✅ Migration: added productType column to item')
    }

    // Idempotent backfill — see backfillItemProductTypes for why it only touches
    // rows with no type yet.
    {
      const result = backfillItemProductTypes()
      if (result?.changes) {
        console.log(`✅ Migration: backfilled productType on ${result.changes} item(s)`)
      }
    }

    if (!itemColumns.includes('soldByWeight')) {
      db.exec(`ALTER TABLE item ADD COLUMN soldByWeight INTEGER NOT NULL DEFAULT 0`)
      console.log('✅ Migration: added soldByWeight column to item')
    }

    if (!itemColumns.includes('locationIds')) {
      db.exec(`ALTER TABLE item ADD COLUMN locationIds TEXT NOT NULL DEFAULT '[]'`)
      console.log('✅ Migration: added locationIds column to item')
    }

    if (!itemColumns.includes('archivedAt')) {
      db.exec(`ALTER TABLE item ADD COLUMN archivedAt TEXT`)
      // A product removed on another device while this one had no column for it
      // came down without the mark: pull the catalog again.
      db.run(`DELETE FROM sync_metadata WHERE tableName = 'item'`)
      console.log('✅ Migration: added archivedAt column to item')
    }

    const orderColumnsForDelivery = db.all(`PRAGMA table_info("order")`).map((col) => col.name)
    for (const col of [
      'deliveryPlatform',
      'externalOrderId',
      'deliveryConnectionId',
      'deliveryStatus'
    ]) {
      if (!orderColumnsForDelivery.includes(col)) {
        db.exec(`ALTER TABLE "order" ADD COLUMN ${col} TEXT`)
        console.log(`✅ Migration: added ${col} column to order`)
      }
    }

    // Defensive no-op in the normal case — the pre-schema pass above already
    // rebuilds inventory_item (dropping its inline UNIQUE) before this runs.
    const inventoryItemColumnsCheck = db
      .all(`PRAGMA table_info("inventory_item")`)
      .map((col) => col.name)
    if (inventoryItemColumnsCheck.length && !inventoryItemColumnsCheck.includes('variationId')) {
      db.exec(`ALTER TABLE inventory_item ADD COLUMN variationId TEXT`)
      console.log('✅ Migration: added variationId column to inventory_item')
    }

    // The two partial unique indexes on inventory_item originally omitted
    // `deletedAt IS NULL`, so a soft-deleted (retired) stock row kept occupying
    // its (locationId, itemId[, variationId]) slot forever. initStock could
    // then never create a replacement — adjust() threw a raw UNIQUE constraint
    // error at the cashier and sales silently recorded no movement at all.
    // Recreating them with the narrower predicate is strictly more permissive,
    // so it can never fail on existing data.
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

    const inventoryMovementColumnsCheck = db
      .all(`PRAGMA table_info("inventory_movement")`)
      .map((col) => col.name)
    if (
      inventoryMovementColumnsCheck.length &&
      !inventoryMovementColumnsCheck.includes('variationId')
    ) {
      db.exec(`ALTER TABLE inventory_movement ADD COLUMN variationId TEXT`)
      console.log('✅ Migration: added variationId column to inventory_movement')
    }

    const variationColumns = db.all(`PRAGMA table_info("item_variation")`).map((col) => col.name)

    if (!variationColumns.includes('barcode')) {
      db.exec(`ALTER TABLE item_variation ADD COLUMN barcode TEXT`)
      console.log('✅ Migration: added barcode column to item_variation')
    }

    if (!variationColumns.includes('sku')) {
      db.exec(`ALTER TABLE item_variation ADD COLUMN sku TEXT`)
      console.log('✅ Migration: added sku column to item_variation')
    }

    if (!variationColumns.includes('cost')) {
      db.exec(`ALTER TABLE item_variation ADD COLUMN cost NUMERIC`)
      console.log('✅ Migration: added cost column to item_variation')
    }

    const costHistoryColumnsCheck = db
      .all(`PRAGMA table_info("item_cost_history")`)
      .map((col) => col.name)
    if (costHistoryColumnsCheck.length && !costHistoryColumnsCheck.includes('variationId')) {
      db.exec(`ALTER TABLE item_cost_history ADD COLUMN variationId TEXT`)
      db.exec(
        `CREATE INDEX IF NOT EXISTS idx_item_cost_history_variation ON item_cost_history(variationId)`
      )
      console.log('✅ Migration: added variationId column to item_cost_history')
    }

    const itemModifierColumns = db.all(`PRAGMA table_info("item_modifier")`).map((col) => col.name)

    if (!itemModifierColumns.includes('min')) {
      db.exec(`ALTER TABLE item_modifier ADD COLUMN min INTEGER`)
      console.log('✅ Migration: added min column to item_modifier')
    }

    if (!itemModifierColumns.includes('max')) {
      db.exec(`ALTER TABLE item_modifier ADD COLUMN max INTEGER`)
      console.log('✅ Migration: added max column to item_modifier')
    }

    // Ensure area table exists before we try to migrate restaurant_table data into it
    db.exec(`
      CREATE TABLE IF NOT EXISTS area (
        id TEXT PRIMARY KEY,
        locationId TEXT NOT NULL,
        name TEXT NOT NULL,
        position INTEGER NOT NULL DEFAULT 0,
        isActive INTEGER NOT NULL DEFAULT 1 CHECK(isActive IN (0, 1)),
        version INTEGER NOT NULL DEFAULT 1,
        deviceId TEXT,
        deletedAt TEXT,
        updatedAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        createdAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        UNIQUE (locationId, name),
        FOREIGN KEY (locationId) REFERENCES location(id)
      );
    `)

    const subscriptionColumns = db.all(`PRAGMA table_info("subscription")`).map((col) => col.name)

    if (!subscriptionColumns.includes('businessId')) {
      db.exec(`ALTER TABLE subscription ADD COLUMN businessId TEXT`)
      console.log('✅ Migration: added businessId column to subscription')
    }

    const deviceColumns = db.all(`PRAGMA table_info("device")`).map((col) => col.name)

    if (!deviceColumns.includes('posType')) {
      db.exec(`ALTER TABLE device ADD COLUMN posType TEXT NOT NULL DEFAULT 'RETAIL'`)
      console.log('✅ Migration: added posType column to device')
    }

    const tableColumns = db.all(`PRAGMA table_info("restaurant_table")`).map((col) => col.name)

    if (!tableColumns.includes('areaId')) {
      db.exec(`ALTER TABLE restaurant_table ADD COLUMN areaId TEXT`)
      console.log('✅ Migration: added areaId column to restaurant_table')

      // Auto-migrate existing free-text area values into area records
      const ts = now()
      const existing = db.all(
        `SELECT DISTINCT locationId, TRIM(area) AS area
         FROM restaurant_table
         WHERE area IS NOT NULL AND TRIM(area) != '' AND deletedAt IS NULL`
      )

      for (const { locationId, area } of existing) {
        let areaRecord = db.get(
          `SELECT id FROM area WHERE locationId = ? AND LOWER(name) = LOWER(?) LIMIT 1`,
          [locationId, area]
        )
        if (!areaRecord) {
          const id = newId()
          db.run(
            `INSERT INTO area (id, locationId, name, version, createdAt, updatedAt) VALUES (?, ?, ?, 1, ?, ?)`,
            [id, locationId, area, ts, ts]
          )
          queueAreaCreate(id)
          areaRecord = { id }
        }
        db.run(
          `UPDATE restaurant_table SET areaId = ? WHERE locationId = ? AND TRIM(area) = ? AND areaId IS NULL`,
          [areaRecord.id, locationId, area]
        )
      }

      if (existing.length > 0) {
        console.log(`✅ Migration: migrated ${existing.length} text area(s) to area records`)
      }
    }

    // Areas created locally without ever being uploaded, and tables whose area the backend then wiped: fixed
    // before the default "Main" below would quietly (and without syncing) take those tables.
    this._uploadLocalOnlyAreas()
    this._restoreWipedTableAreas()

    // Assign any remaining unassigned tables to a default "Main" area per location
    const unassignedRows = db.all(
      `SELECT DISTINCT locationId FROM restaurant_table WHERE areaId IS NULL AND deletedAt IS NULL`
    )
    if (unassignedRows.length > 0) {
      const ts = now()
      for (const { locationId } of unassignedRows) {
        let defaultArea = db.get(
          `SELECT id FROM area WHERE locationId = ? AND LOWER(name) = 'main' LIMIT 1`,
          [locationId]
        )
        if (!defaultArea) {
          const id = newId()
          db.run(
            `INSERT OR IGNORE INTO area (id, locationId, name, version, createdAt, updatedAt) VALUES (?, ?, 'Main', 1, ?, ?)`,
            [id, locationId, ts, ts]
          )
          queueAreaCreate(id)
          defaultArea = db.get(
            `SELECT id FROM area WHERE locationId = ? AND LOWER(name) = 'main' LIMIT 1`,
            [locationId]
          )
        }
        db.run(
          `UPDATE restaurant_table SET areaId = ?, area = 'Main' WHERE locationId = ? AND areaId IS NULL AND deletedAt IS NULL`,
          [defaultArea.id, locationId]
        )
      }
      console.log(`✅ Migration: assigned unassigned tables to default "Main" area`)
    }

    this._addPhotoColumns()
    this._migrateUserRoleCheck()
    this.repairAreaReferences()
    this.repairShiftCashSessions()
    this._repairDanglingOrderFKs()
    this._migrateOrderStatusBilling()
    this._migratePrinterTable()
    this._reconcileInventoryLedgerToStoredQuantity()
    this._reuploadClosedCashSessions()
    this._downloadCatalogAgain()
    this._downloadBusinessSettingsAgain()
  },

  // Products already here came down without their photos: once per install, ask for them again, and for nothing else.
  _addPhotoColumns() {
    for (const table of ['item', 'item_variation', 'modifier']) {
      const columns = db.all(`PRAGMA table_info("${table}")`).map((col) => col.name)
      if (!columns.length || columns.includes('photoId')) continue
      db.exec(`ALTER TABLE ${table} ADD COLUMN photoId TEXT`)
      console.log(`✅ Migration: added photoId column to ${table}`)
    }

    const FLAG = 'photos_redownload_v1'
    const done = db.get(`SELECT value FROM app_config WHERE key = ? LIMIT 1`, [FLAG])
    if (done?.value === '1') return

    db.run(`DELETE FROM sync_metadata WHERE tableName = 'item'`)
    db.run(
      `INSERT INTO app_config (key, value, updatedAt) VALUES (?, '1', ?)
       ON CONFLICT(key) DO UPDATE SET value = '1', updatedAt = excluded.updatedAt`,
      [FLAG, now()]
    )
  },

  // Until 2026-11-11 every shift upload silently lost its nested cash session
  // (sync.service normalizeForBackend dropped it), so the server has no
  // opening cash, count or difference for any shift. Once per install, queue
  // each CLOSED shift whose session this device really recorded so the
  // backend can store it.
  //
  // Only closed sessions with a recorded count: devices also hold PLACEHOLDER
  // sessions (repairShiftCashSessions, opening 0, nothing else) for shifts
  // other devices ran — uploading those would plant fake zeros. An open shift
  // is left alone: its CLOSE upload now carries the session anyway.
  // The roles a user can have. `user.role` has a CHECK constraint (the list below, in schema.sql), and SQLite cannot
  // alter a constraint: installs created before CHEF and KITCHEN_HELPER existed keep rejecting them until the table is
  // rebuilt with the wider list. Every column, row and index is kept (the stored CREATE statement is reused, so columns
  // added since are carried over too).
  _migrateUserRoleCheck() {
    const row = db.get(`SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'user'`)
    if (!row?.sql || row.sql.includes("'CHEF'")) return
    const roleCheck = /role\s+TEXT\s+NOT\s+NULL\s+CHECK\s*\(\s*role\s+IN\s*\([^)]*\)\s*\)/i
    if (!roleCheck.test(row.sql)) return // no role constraint: nothing to widen

    const widened = row.sql.replace(
      roleCheck,
      `role TEXT NOT NULL CHECK(role IN (${USER_ROLES.map((r) => `'${r}'`).join(', ')}))`
    )
    const extras = db.all(
      `SELECT sql FROM sqlite_master
       WHERE type IN ('index', 'trigger') AND tbl_name = 'user' AND sql IS NOT NULL`
    )
    const columns = db
      .all(`PRAGMA table_info("user")`)
      .map((c) => `"${c.name}"`)
      .join(', ')

    db.exec('PRAGMA foreign_keys = OFF')
    db.exec('PRAGMA legacy_alter_table = ON')
    try {
      db.exec(`BEGIN TRANSACTION; ALTER TABLE "user" RENAME TO "_user_bk_roles";`)
      db.exec(widened)
      db.exec(
        `INSERT INTO "user" (${columns}) SELECT ${columns} FROM "_user_bk_roles"; DROP TABLE "_user_bk_roles"; COMMIT;`
      )
      for (const { sql } of extras) db.exec(sql)
      console.log('✅ Migration: user roles now include CHEF and KITCHEN_HELPER')
    } catch (err) {
      try {
        db.exec('ROLLBACK')
      } catch {
        /* ignore */
      }
      console.error('❌ Migration failed (user role check):', err.message)
      throw err
    } finally {
      db.exec('PRAGMA legacy_alter_table = OFF')
      db.exec('PRAGMA foreign_keys = ON')
    }
  },

  // Older migrations and repairs here created area records from the tables' text areas without queuing them for
  // upload, so the backend never had them. Any later change to one of those tables sent an areaId the backend did
  // not know; it stored the table without its area and the next download wiped the area here too (all tables fell
  // out of their area after rearranging them). Once per install, queue every area for upload: an area the backend
  // already has is ignored there (same or older version).
  _uploadLocalOnlyAreas() {
    const FLAG = 'area_upload_v1'
    const done = db.get(`SELECT value FROM app_config WHERE key = ? LIMIT 1`, [FLAG])
    if (done?.value === '1') return

    const rows = db.all(`SELECT * FROM area WHERE deletedAt IS NULL`)
    for (const row of rows) addToOutbox('area', 'CREATE', row)
    db.run(
      `INSERT INTO app_config (key, value, updatedAt) VALUES (?, '1', ?)
       ON CONFLICT(key) DO UPDATE SET value = '1', updatedAt = excluded.updatedAt`,
      [FLAG, now()]
    )
    if (rows.length) console.log(`✅ Migration: queued ${rows.length} area(s) for upload`)
  },

  // Changes another till uploaded late used to be skipped by the download, and nothing asked for them again. The
  // server now sends by the time it saved each row; once per install, pull the catalog in full to get what was
  // missed. Local rows are kept and the version rules decide. Orders are not included.
  _downloadCatalogAgain() {
    const FLAG = 'catalog_redownload_v1'
    const done = db.get(`SELECT value FROM app_config WHERE key = ? LIMIT 1`, [FLAG])
    if (done?.value === '1') return

    db.run(
      `DELETE FROM sync_metadata
       WHERE tableName IN ('location', 'area', 'restaurant_table', 'restaurantTable', 'category', 'item', 'user')`
    )
    db.run(
      `INSERT INTO app_config (key, value, updatedAt) VALUES (?, '1', ?)
       ON CONFLICT(key) DO UPDATE SET value = '1', updatedAt = excluded.updatedAt`,
      [FLAG, now()]
    )
  },

  // A till that updates after the owner set the tax, the ticket logo or the permissions on the web already downloaded those rows
  // without them: ask for the business and its locations once more.
  _downloadBusinessSettingsAgain() {
    const FLAG = 'business_settings_redownload_v3' // v2: the ticket logo, v3: role permissions
    const done = db.get(`SELECT value FROM app_config WHERE key = ? LIMIT 1`, [FLAG])
    if (done?.value === '1') return

    db.run(`DELETE FROM sync_metadata WHERE tableName IN ('business', 'location')`)
    db.run(
      `INSERT INTO app_config (key, value, updatedAt) VALUES (?, '1', ?)
       ON CONFLICT(key) DO UPDATE SET value = '1', updatedAt = excluded.updatedAt`,
      [FLAG, now()]
    )
  },

  // A table the backend stored without its area (see _uploadLocalOnlyAreas) still carries the area's name in
  // `area`: deleting an area clears both, so a table with a name but no areaId lost it to that bug. Give it its area
  // back and sync the fix.
  _restoreWipedTableAreas() {
    const rows = db.all(
      `SELECT rt.id, MIN(a.id) AS areaId
       FROM restaurant_table rt
       JOIN area a
         ON a.locationId = rt.locationId
        AND LOWER(a.name) = LOWER(TRIM(rt.area))
        AND a.deletedAt IS NULL
       WHERE rt.areaId IS NULL
         AND rt.deletedAt IS NULL
         AND rt.area IS NOT NULL
         AND TRIM(rt.area) != ''
       GROUP BY rt.id`
    )
    const ts = now()
    for (const { id, areaId } of rows) {
      const table = db.get(`SELECT version FROM restaurant_table WHERE id = ?`, [id])
      const area = db.get(`SELECT name FROM area WHERE id = ?`, [areaId])
      db.run(
        `UPDATE restaurant_table SET areaId = ?, area = ?, version = ?, updatedAt = ? WHERE id = ?`,
        [areaId, area.name, (table?.version ?? 0) + 1, ts, id]
      )
      addToOutbox(
        'restaurant_table',
        'UPDATE',
        db.get(`SELECT * FROM restaurant_table WHERE id = ?`, [id])
      )
    }
    if (rows.length) console.log(`✅ Repair: gave ${rows.length} table(s) their area back`)
  },

  _reuploadClosedCashSessions() {
    const FLAG = 'cash_session_reupload_v1'
    const done = db.get(`SELECT value FROM app_config WHERE key = ? LIMIT 1`, [FLAG])
    if (done?.value === '1') return

    const rows = db.all(
      `SELECT s.*, scs.id AS _csId
       FROM shift s
       JOIN shift_cash_session scs ON scs.shiftId = s.id
       WHERE s.status = 'CLOSED'
         AND s.deletedAt IS NULL
         AND scs.deletedAt IS NULL
         AND scs.closingCash IS NOT NULL
         AND scs.cashSales IS NOT NULL`
    )
    for (const { _csId, ...shift } of rows) {
      const cashSession = db.get(`SELECT * FROM shift_cash_session WHERE id = ? LIMIT 1`, [_csId])
      addToOutbox('shift', 'UPDATE', { ...shift, cashSession })
    }
    db.run(
      `INSERT INTO app_config (key, value, updatedAt) VALUES (?, '1', ?)
       ON CONFLICT(key) DO UPDATE SET value = '1', updatedAt = excluded.updatedAt`,
      [FLAG, now()]
    )
    if (rows.length) {
      console.log(`✅ Migration: queued ${rows.length} closed shift cash session(s) for upload`)
    }
  },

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
  _reconcileInventoryLedgerToStoredQuantity() {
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
        const movId = newId()
        db.run(
          `INSERT INTO inventory_movement (
             id, locationId, itemId, variationId,
             type, quantity, previousQuantity, newQuantity, reason, referenceId, createdById,
             version, createdAt, updatedAt
           )
           VALUES (?, ?, ?, ?, 'ADJUSTMENT', ?, ?, ?, 'Opening balance reconciliation', NULL, NULL, 1, ?, ?)`,
          [
            movId,
            row.locationId,
            row.itemId,
            row.variationId ?? null,
            delta,
            Number(row.derived),
            Number(row.stored),
            ts,
            ts
          ]
        )
        const movement = db.get(`SELECT * FROM inventory_movement WHERE id = ?`, [movId])
        if (movement) addToOutbox('inventory_movement', 'CREATE', movement)

        console.log(
          `   ↳ ${row.itemName ?? row.itemId}: ledger ${row.derived} → ${row.stored} (${delta > 0 ? '+' : ''}${delta})`
        )
      }
    })()

    console.log(
      `✅ Migration: reconciled ${drifted.length} inventory ledger${drifted.length === 1 ? '' : 's'} to their stored quantity (no count changed)`
    )
  },

  // SQLite 3.26.0+ silently rewrites FK constraint text in child tables when a
  // parent is renamed. The BILLING migration renamed order→_order_bak, which
  // updated order_item and order_payment FKs to reference "_order_bak". After
  // _order_bak was dropped, those FKs became dangling and every prepare() on
  // those tables failed. This repair rebuilds the affected tables with correct
  // FK references and recreates their indexes.
  _repairDanglingOrderFKs() {
    const affected = db.all(
      `SELECT name FROM sqlite_master WHERE type = 'table' AND sql LIKE '%"_order_bak"%'`
    )
    if (affected.length === 0) return

    const names = new Set(affected.map((t) => t.name))
    console.log(`🔧 Repairing dangling "_order_bak" FK refs in: ${[...names].join(', ')}`)

    // legacy_alter_table prevents SQLite 3.26.0+ from auto-rewriting FK text in
    // OTHER tables when we rename tables here, avoiding the same bug repeating.
    db.exec('PRAGMA foreign_keys = OFF')
    db.exec('PRAGMA legacy_alter_table = ON')

    try {
      if (names.has('order_payment')) {
        // Compute intersection of existing columns and new table columns so the
        // INSERT works regardless of extra or missing inline-migration columns.
        const newCols = new Set([
          'id',
          'orderId',
          'method',
          'amount',
          'metadata',
          'paidAt',
          'version',
          'deviceId',
          'deletedAt',
          'updatedAt',
          'createdAt'
        ])
        const existingCols = db.all(`PRAGMA table_info("order_payment")`).map((c) => c.name)
        const colList = existingCols
          .filter((c) => newCols.has(c))
          .map((c) => `"${c}"`)
          .join(', ')

        db.exec(`
          BEGIN TRANSACTION;
          ALTER TABLE order_payment RENAME TO _order_payment_bak;
          CREATE TABLE order_payment (
            id TEXT PRIMARY KEY,
            orderId TEXT NOT NULL,
            method TEXT NOT NULL CHECK(method IN ('CASH', 'CARD', 'WALLET', 'ONLINE', 'OTHER')),
            amount NUMERIC NOT NULL,
            metadata TEXT,
            paidAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            version INTEGER NOT NULL DEFAULT 1,
            deviceId TEXT,
            deletedAt TEXT,
            updatedAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            createdAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (orderId) REFERENCES "order"(id) ON DELETE CASCADE
          );
          INSERT INTO order_payment (${colList}) SELECT ${colList} FROM _order_payment_bak;
          DROP TABLE _order_payment_bak;
          CREATE INDEX IF NOT EXISTS idx_order_payment_order ON order_payment(orderId);
          CREATE INDEX IF NOT EXISTS idx_order_payment_updated_deleted ON order_payment(updatedAt, deletedAt);
          COMMIT;
        `)
        console.log('✅ Repair: order_payment FK restored')
      }

      if (names.has('order_item')) {
        // sentQuantity is added by print.service.js inline migration — include it
        // so the INSERT succeeds on databases where it already exists.
        const newCols = new Set([
          'id',
          'orderId',
          'itemId',
          'variationId',
          'quantity',
          'unitPrice',
          'cost',
          'taxRate',
          'subtotal',
          'total',
          'inventoryProcessed',
          'notes',
          'isActive',
          'soldByWeight',
          'sentQuantity',
          'version',
          'deviceId',
          'deletedAt',
          'updatedAt',
          'createdAt'
        ])
        const existingCols = db.all(`PRAGMA table_info("order_item")`).map((c) => c.name)
        const colList = existingCols
          .filter((c) => newCols.has(c))
          .map((c) => `"${c}"`)
          .join(', ')

        // order_item_modifier FKs to order_item. With legacy_alter_table = ON the
        // rename below will NOT rewrite that FK, so order_item_modifier continues
        // to reference "order_item" which is exactly what the new table will be named.
        db.exec(`
          BEGIN TRANSACTION;
          ALTER TABLE order_item RENAME TO _order_item_bak;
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
            version INTEGER NOT NULL DEFAULT 1,
            deviceId TEXT,
            deletedAt TEXT,
            updatedAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            createdAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (orderId) REFERENCES "order"(id),
            FOREIGN KEY (itemId) REFERENCES item(id),
            FOREIGN KEY (variationId) REFERENCES item_variation(id)
          );
          INSERT INTO order_item (${colList}) SELECT ${colList} FROM _order_item_bak;
          DROP TABLE _order_item_bak;
          CREATE INDEX IF NOT EXISTS idx_order_item_order ON order_item(orderId);
          CREATE INDEX IF NOT EXISTS idx_order_item_item_order ON order_item(itemId, orderId);
          CREATE INDEX IF NOT EXISTS idx_order_item_variation ON order_item(variationId);
          CREATE INDEX IF NOT EXISTS idx_order_item_updated_deleted ON order_item(updatedAt, deletedAt);
          COMMIT;
        `)
        console.log('✅ Repair: order_item FK restored')
      }

      console.log('✅ Repair: dangling "_order_bak" FK references fixed')
    } catch (err) {
      try {
        db.exec('ROLLBACK')
      } catch {
        // Ignore rollback cleanup failures.
      }
      console.error('❌ _repairDanglingOrderFKs failed:', err.message)
      throw err
    } finally {
      db.exec('PRAGMA legacy_alter_table = OFF')
      db.exec('PRAGMA foreign_keys = ON')
    }
  },

  _migrateOrderStatusBilling() {
    const ddl =
      db.get(`SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'order'`)?.sql ?? ''

    if (ddl.includes("'BILLING'")) return

    // SQLite doesn't support ALTER COLUMN — rebuild the table with the updated CHECK constraint.
    const existingCols = db.all(`PRAGMA table_info("order")`).map((c) => c.name)
    const colList = existingCols.map((c) => `"${c}"`).join(', ')

    db.exec('PRAGMA foreign_keys = OFF')
    // legacy_alter_table prevents SQLite 3.26.0+ from auto-rewriting FK text in
    // child tables (order_item, order_payment) when we rename the order table.
    // Without this, those FK refs get silently rewritten to "_order_bak" and then
    // break permanently once _order_bak is dropped.
    db.exec('PRAGMA legacy_alter_table = ON')
    try {
      db.exec(`
        BEGIN TRANSACTION;
        ALTER TABLE "order" RENAME TO "_order_bak";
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
          version INTEGER NOT NULL DEFAULT 1,
          deviceId TEXT,
          deletedAt TEXT,
          updatedAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
          createdAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
          paidAt TEXT,
          completedAt TEXT,
          canceledAt TEXT,
          cancelReason TEXT,
          canceledById TEXT,
          FOREIGN KEY (locationId) REFERENCES location(id),
          FOREIGN KEY (userId) REFERENCES "user"(id),
          FOREIGN KEY (shiftId) REFERENCES shift(id),
          FOREIGN KEY (tableId) REFERENCES restaurant_table(id)
        );
        INSERT INTO "order" (${colList}) SELECT ${colList} FROM "_order_bak";
        DROP TABLE "_order_bak";
        COMMIT;
      `)
      console.log('✅ Migration: added BILLING to order status CHECK constraint')
    } catch (err) {
      try {
        db.exec('ROLLBACK')
      } catch {
        // Ignore rollback cleanup failures.
      }
      console.error('❌ Migration failed (order BILLING status):', err.message)
      throw err
    } finally {
      db.exec('PRAGMA legacy_alter_table = OFF')
      db.exec('PRAGMA foreign_keys = ON')
    }
  },

  _migratePrinterTable() {
    const cols = db.all(`PRAGMA table_info("printer")`).map((c) => c.name)
    const ddl =
      db.get(`SELECT sql FROM sqlite_master WHERE type='table' AND name='printer'`)?.sql ?? ''

    const needsRebuild =
      !cols.includes('station') || !cols.includes('systemName') || !ddl.includes("'system'")

    if (!needsRebuild) return

    const safeSelect = [
      'id',
      'name',
      'type',
      'connection',
      'address',
      'port',
      'isDefault',
      'isActive',
      'paperWidth',
      'copies',
      'deletedAt',
      'createdAt',
      'updatedAt'
    ]
      .filter((c) => cols.includes(c))
      .join(', ')

    // Build a SELECT that coerces any stale type/connection values so the
    // INSERT cannot fail the new CHECK constraints on existing data.
    const VALID_TYPES = `('receipt', 'kitchen', 'label')`
    const VALID_CONNS = `('usb', 'network', 'bluetooth', 'system')`
    const coercedSelect = safeSelect
      .split(', ')
      .map((col) => {
        if (col === 'type')
          return `CASE WHEN type IN ${VALID_TYPES} THEN type ELSE 'receipt' END AS type`
        if (col === 'connection')
          return `CASE WHEN connection IN ${VALID_CONNS} THEN connection ELSE 'usb' END AS connection`
        return col
      })
      .join(', ')

    db.exec('PRAGMA foreign_keys = OFF')
    db.exec('PRAGMA legacy_alter_table = ON')
    try {
      db.exec(`
        BEGIN TRANSACTION;
        CREATE TABLE printer_new (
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
        );
        INSERT INTO printer_new (${safeSelect}) SELECT ${coercedSelect} FROM printer;
        DROP TABLE printer;
        ALTER TABLE printer_new RENAME TO printer;
        CREATE INDEX IF NOT EXISTS idx_printer_active ON printer(isActive, deletedAt);
        COMMIT;
      `)
      console.log('✅ Migration: rebuilt printer table (station, systemName, system connection)')
    } catch (err) {
      try {
        db.exec('ROLLBACK')
      } catch {
        // Ignore rollback cleanup failures.
      }
      console.error('❌ Migration failed (printer table rebuild):', err.message)
      throw err
    } finally {
      db.exec('PRAGMA legacy_alter_table = OFF')
      db.exec('PRAGMA foreign_keys = ON')
    }
  },

  repairAreaReferences() {
    const tableColumns = db.all(`PRAGMA table_info("restaurant_table")`).map((col) => col.name)
    if (!tableColumns.includes('areaId')) return

    const ts = now()
    const missingAreas = db.all(
      `SELECT
         rt.areaId,
         rt.locationId,
         COALESCE(NULLIF(TRIM(rt.area), ''), 'Main') AS name
       FROM restaurant_table rt
       LEFT JOIN area a ON a.id = rt.areaId
       WHERE rt.areaId IS NOT NULL
         AND rt.deletedAt IS NULL
         AND a.id IS NULL
       GROUP BY rt.areaId, rt.locationId, COALESCE(NULLIF(TRIM(rt.area), ''), 'Main')`
    )

    let created = 0
    let remapped = 0

    for (const area of missingAreas) {
      const existing = db.get(
        `SELECT id, name FROM area
         WHERE locationId = ?
           AND LOWER(name) = LOWER(?)
           AND deletedAt IS NULL
         LIMIT 1`,
        [area.locationId, area.name]
      )

      if (existing) {
        db.run(`UPDATE restaurant_table SET areaId = ?, area = ? WHERE areaId = ?`, [
          existing.id,
          existing.name,
          area.areaId
        ])
        remapped += 1
        continue
      }

      db.run(
        `INSERT OR IGNORE INTO area
           (id, locationId, name, position, isActive, version, deletedAt, createdAt, updatedAt)
         VALUES (?, ?, ?, 0, 1, 1, NULL, ?, ?)`,
        [area.areaId, area.locationId, area.name, ts, ts]
      )
      queueAreaCreate(area.areaId)
      created += 1
    }

    const orphanedAreaCreates = db.all(
      `SELECT id
       FROM outbox
       WHERE tableName = 'area'
         AND action = 'CREATE'
         AND processedAt IS NULL
         AND json_valid(payload)
         AND NOT EXISTS (
           SELECT 1
           FROM area
           WHERE area.id = json_extract(outbox.payload, '$.id')
         )`
    )

    if (orphanedAreaCreates.length > 0) {
      const placeholders = orphanedAreaCreates.map(() => '?').join(',')
      db.run(
        `DELETE FROM outbox WHERE id IN (${placeholders})`,
        orphanedAreaCreates.map((entry) => entry.id)
      )
    }

    if (created || remapped || orphanedAreaCreates.length) {
      console.log(
        `✅ Area repair: created ${created}, remapped ${remapped}, removed stale outbox ${orphanedAreaCreates.length}`
      )
    }
  },

  repairShiftCashSessions() {
    const shiftTable = db.get(`SELECT name FROM sqlite_master WHERE type='table' AND name='shift'`)
    const cashTable = db.get(
      `SELECT name FROM sqlite_master WHERE type='table' AND name='shift_cash_session'`
    )
    if (!shiftTable || !cashTable) return

    const rows = db.all(
      `
      SELECT s.id, s.openedAt, s.createdAt, s.updatedAt
      FROM shift s
      LEFT JOIN shift_cash_session scs ON scs.shiftId = s.id
      WHERE scs.id IS NULL
        AND s.deletedAt IS NULL
      `
    )

    if (!rows.length) return

    const ts = now()
    const insert = db.prepare(
      `
      INSERT INTO shift_cash_session (
        id, shiftId, openingCash, closingCash, expectedCash, difference,
        cashSales, cardSales, walletSales, otherSales, withdrawals, deposits,
        openedAt, closedAt, notes, version, deviceId, deletedAt, createdAt, updatedAt
      )
      VALUES (?, ?, 0, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL,
        ?, NULL, NULL, 1, NULL, NULL, ?, ?)
      `
    )

    const tx = db.transaction((missingRows) => {
      for (const row of missingRows) {
        insert.run(
          newId(),
          row.id,
          row.openedAt ?? row.createdAt ?? ts,
          row.createdAt ?? row.openedAt ?? ts,
          row.updatedAt ?? ts
        )
      }
    })

    tx(rows)
    console.log(`✅ Shift repair: created ${rows.length} missing cash session(s)`)
  },

  cleanupLegacySchemaArtifacts() {
    const legacyTables = ['item_variation_modifier']

    for (const table of legacyTables) {
      const existing = db.get(`SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?`, [
        table
      ])

      if (existing) {
        db.run(`DROP TABLE "${table}"`)
        console.warn(`⚠️ Dropped legacy table not used by current schema: ${table}`)
      }
    }
  }
}
