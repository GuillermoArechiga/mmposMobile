// COPY of mmPosApp/src/main/db/services/sync/retries.js (npm run engine). Do not edit here.
import { db } from '../../../../../platform/database.js'

// Upload attempts before a row is treated as permanently failing: it stops
// being picked for normal batches (so it can't block newer rows behind it) and
// is surfaced for support instead.
export const MAX_RETRIES = 10

/**
 * Retryable sync failures: the backend rejected a row only because something it
 * references (a shift, an order, an item...) isn't on the server yet — typically
 * created on another terminal that hasn't synced. These resolve on their own,
 * so they must never burn the MAX_RETRIES cap: at the ~25 s sync cadence that
 * cap was spent in about four minutes, and a waiter's orders whose shift
 * arrived later than that stayed blocked forever (with every audit-log row for
 * those orders blocked behind them). They back off instead, and keep trying.
 *
 * Older backends don't send `retryable`, so the message is checked too.
 */
const DEPENDENCY_ERROR = /foreign key constraint|not found/i
const RETRY_BASE_MS = 30_000
const RETRY_MAX_MS = 60 * 60_000

export function isRetryableSyncError(error = {}) {
  if (error.retryable === true) return true
  if (error.error === 'DEPENDENCY_MISSING' || error.error === 'NOT_FOUND') return true
  return DEPENDENCY_ERROR.test(String(error.message ?? error.error ?? ''))
}

export function nextAttemptAfter(retries, nowMs = Date.now()) {
  const delay = Math.min(RETRY_BASE_MS * 2 ** Math.min(Math.max(retries, 0), 10), RETRY_MAX_MS)
  return new Date(nowMs + delay).toISOString()
}

/**
 * Self-heal for rows that hit the cap with a dependency error before this logic
 * existed (or under an older backend): move them onto the backoff schedule so
 * they upload as soon as their parent is on the server. Idempotent.
 */
export function unblockDependencyFailures(tableNames, nowIso = new Date().toISOString()) {
  const placeholders = tableNames.map(() => '?').join(',')
  return db.run(
    `UPDATE outbox SET nextAttemptAt = ?
     WHERE tableName IN (${placeholders})
       AND processedAt IS NULL
       AND nextAttemptAt IS NULL
       AND retries >= ?
       AND (lastError LIKE '%not found%' OR lastError LIKE '%Foreign key constraint%')`,
    [nowIso, ...tableNames, MAX_RETRIES]
  )
}

// What a row belongs to, and the actions that send that parent for the first time.
const SENT_AFTER = {
  order: { parent: 'shift', field: '$.shiftId', actions: ['CREATE', 'OPEN'] },
  order_audit_log: { parent: 'order', field: '$.orderId', actions: ['CREATE'] }
}

/**
 * Keeps a row out of the batch while its parent still waits to be sent for the first time.
 * The order of SYNC_TABLES is not enough: two syncs can overlap (the delivery check sends
 * orders on its own), and the server then refused the history of an order still on its way.
 * A parent the server refused for good holds nothing: the server may already have it.
 */
export function heldForParent(table) {
  const rule = SENT_AFTER[table]
  if (!rule) return ''
  return `AND NOT EXISTS (
             SELECT 1 FROM outbox parent
             WHERE parent.tableName = '${rule.parent}'
               AND parent.action IN (${rule.actions.map((action) => `'${action}'`).join(', ')})
               AND parent.processedAt IS NULL
               AND (parent.retries = 0 OR parent.nextAttemptAt IS NOT NULL)
               AND CASE WHEN json_valid(parent.payload) THEN json_extract(parent.payload, '$.id') END
                 = CASE WHEN json_valid(outbox.payload) THEN json_extract(outbox.payload, '${rule.field}') END
           )`
}

/**
 * Rows excluded from batches (retries >= MAX_RETRIES) must never vanish
 * silently — they are real, unsynced business data. They stay in the outbox
 * (so OutboxService.getStats()/getFailedItems() keep surfacing them to the UI's
 * sync-status warning) and every upload cycle logs them for support.
 */
export function warnAboutBlockedRows(config, tableNames) {
  const tablePlaceholders = tableNames.map(() => '?').join(',')
  const blocked = db.all(
    `SELECT id, action, retries, lastError FROM outbox
     WHERE tableName IN (${tablePlaceholders})
       AND retries >= ?
       AND nextAttemptAt IS NULL
       AND processedAt IS NULL
     ORDER BY createdAt ASC
     LIMIT 10`,
    [...tableNames, MAX_RETRIES]
  )
  if (!blocked.length) return

  console.warn(
    `🚨 Sync [${config.key}]: ${blocked.length} row(s) permanently failed after ${MAX_RETRIES} attempts and need attention — excluded from uploads so newer rows can sync:`,
    blocked
      .map(
        (row) => `${config.local}/${row.id} (${row.action}): ${row.lastError ?? 'unknown error'}`
      )
      .join(' | ')
  )
}
