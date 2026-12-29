// COPY of mmPosApp/src/main/db/services/outbox.service.js (npm run engine). Do not edit here.
import { db } from '../../../../platform/database.js'
import { MAX_RETRIES } from './sync.service.js'

export const OutboxService = {
  getPendingCount() {
    const row = db.get(`
      SELECT COUNT(*) as total
      FROM outbox
      WHERE processedAt IS NULL
    `)

    return row?.total || 0
  },

  getFailedCount() {
    const row = db.get(`
      SELECT COUNT(*) as total
      FROM outbox
      WHERE processedAt IS NULL
      AND retries > 0
    `)

    return row?.total || 0
  },

  // Rows that hit the retry cap: they are no longer picked up by upload batches
  // (so they can't block newer rows) and need manual attention/support.
  getBlockedCount() {
    const row = db.get(
      `
      SELECT COUNT(*) as total
      FROM outbox
      WHERE processedAt IS NULL
      AND retries >= ?
      AND nextAttemptAt IS NULL
    `,
      [MAX_RETRIES]
    )

    return row?.total || 0
  },

  // Per table, failing rows are split by what they mean for the user:
  //   waiting  — rejected only because a parent isn't on the server yet; backing
  //              off and recovering by itself (nextAttemptAt set)
  //   retrying — failed, still inside its attempt budget
  //   blocked  — out of attempts; needs support (data stays on this device)
  getByTable() {
    return db.all(
      `
      SELECT
        tableName,
        COUNT(*) as total,
        SUM(CASE WHEN retries > 0 THEN 1 ELSE 0 END) as failed,
        SUM(CASE WHEN retries > 0 AND nextAttemptAt IS NOT NULL THEN 1 ELSE 0 END) as waiting,
        SUM(CASE WHEN retries > 0 AND nextAttemptAt IS NULL AND retries < ? THEN 1 ELSE 0 END) as retrying,
        SUM(CASE WHEN nextAttemptAt IS NULL AND retries >= ? THEN 1 ELSE 0 END) as blocked
      FROM outbox
      WHERE processedAt IS NULL
      GROUP BY tableName
      ORDER BY total DESC
    `,
      [MAX_RETRIES, MAX_RETRIES]
    )
  },

  getOldestPending() {
    return db.get(`
      SELECT *
      FROM outbox
      WHERE processedAt IS NULL
      ORDER BY createdAt ASC
      LIMIT 1
    `)
  },

  getFailedItems(limit = 20) {
    return db.all(
      `
      SELECT *
      FROM outbox
      WHERE processedAt IS NULL
      AND retries > 0
      ORDER BY retries DESC, createdAt ASC
      LIMIT ?
    `,
      [limit]
    )
  },

  getBatch(limit = 50) {
    return db.all(
      `
      SELECT *
      FROM outbox
      WHERE processedAt IS NULL
      ORDER BY createdAt ASC
      LIMIT ?
    `,
      [limit]
    )
  },

  markProcessed(id) {
    db.run(
      `
      UPDATE outbox
      SET processedAt = CURRENT_TIMESTAMP
      WHERE id = ?
    `,
      [id]
    )
  },

  retryItem(id) {
    db.run(
      `
      UPDATE outbox
      SET retries = 0,
          lastError = NULL,
          nextAttemptAt = NULL
      WHERE id = ?
    `,
      [id]
    )
  },

  remove(id) {
    db.run(`DELETE FROM outbox WHERE id = ?`, [id])
  },

  removeMany(ids = []) {
    if (!ids.length) return
    const placeholders = ids.map(() => '?').join(',')
    db.run(`DELETE FROM outbox WHERE id IN (${placeholders})`, ids)
  },

  clearProcessed() {
    db.run(`
      DELETE FROM outbox
      WHERE processedAt IS NOT NULL
    `)
  },

  clearAll() {
    db.run(`DELETE FROM outbox`)
  },

  getStats() {
    const pending = this.getPendingCount()
    const failed = this.getFailedCount()
    const blocked = this.getBlockedCount()
    const byTable = this.getByTable()
    const waiting = byTable.reduce((n, row) => n + Number(row.waiting ?? 0), 0)

    return {
      pending,
      failed,
      // Subset of `failed` that has stopped being retried entirely — surfaced
      // so the sync-status warning can say these need attention, not just
      // "failed". Their lastError already shows up via getFailedItems(), which
      // orders by retries DESC.
      blocked,
      // Subset of `failed` that is only waiting on another terminal's data and
      // will recover by itself — shown as information, not as an error.
      waiting,
      healthy: pending === 0 && failed === 0,
      byTable
    }
  }
}
