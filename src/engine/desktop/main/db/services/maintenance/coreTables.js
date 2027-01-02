// COPY of mmPosApp/src/main/db/services/maintenance/coreTables.js (npm run engine). Do not edit here.
import { db } from '../../../../../platform/database.js'

/** The tables that are read before schema.sql runs, or that it does not have. */
export function ensureCoreTables() {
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
}
