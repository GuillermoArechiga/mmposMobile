// COPY of mmPosApp/src/main/db/services/sync/batch.js (npm run engine). Do not edit here.
import { db } from '../../../../../platform/database.js'
import { photoChangesAccepted, withChangedPhotosOnly } from '../photo.service.js'
import {
  MAX_RETRIES,
  isRetryableSyncError,
  nextAttemptAfter,
  unblockDependencyFailures,
  heldForParent,
  warnAboutBlockedRows
} from './retries.js'
import { TABLES, normalizeForBackend, getLastPull } from './tables.js'

export function queueMissingOrderAuditOutbox() {
  const config = TABLES.order_audit_log
  const lastPull = getLastPull(config)
  const where = lastPull ? 'WHERE datetime(createdAt) > datetime(?)' : ''
  const rows = db.all(
    `SELECT *
     FROM order_audit_log
     ${where}
     ORDER BY datetime(createdAt) ASC`,
    lastPull ? [lastPull] : []
  )

  if (!rows.length) return

  const stmt = db.prepare(`
    INSERT INTO outbox (id, tableName, action, payload, retries, createdAt)
    VALUES (?, 'order_audit_log', 'CREATE', ?, 0, ?)
    ON CONFLICT(id) DO NOTHING
  `)

  const tx = db.transaction((auditRows) => {
    for (const row of auditRows) {
      stmt.run(row.id, JSON.stringify(row), row.createdAt ?? new Date().toISOString())
    }
  })

  tx(rows)
}

/** The next changes of a table to send. */
export function nextBatch(config) {
  const tableNames = [config.local, config.remote]
  // Rows that have failed MAX_RETRIES times are left out of the batch: a
  // permanently rejected row (bad data, stale FK) used to sit at the front of
  // every batch forever and stop every newer row behind it from ever syncing.
  // Excluded rows stay in the outbox and are reported below.
  //
  // Ordering stays strictly createdAt ASC — sorting by retries first would
  // let a NEWER, not-yet-failed op for the same record jump ahead of an
  // OLDER, failed one (e.g. a shift CLOSE uploading before its stuck OPEN).
  // The backend applies these in whatever order the batch arrives, so
  // reordering by retries can silently apply operations out of sequence
  // with zero errors reported. The retries filter alone already fixes
  // head-of-line blocking: it's what keeps a stuck row from ever occupying
  // a batch slot again, not where it sits relative to other rows.
  //
  // Retryable rows (nextAttemptAt set) are not capped; they are simply held
  // out of the batch until their backoff elapses — so they can't occupy
  // batch slots either.
  unblockDependencyFailures(tableNames)
  const nowIso = new Date().toISOString()
  const batch = db.all(
    `SELECT * FROM outbox
     WHERE tableName IN (${tableNames.map(() => '?').join(',')})
       AND processedAt IS NULL
       AND (
         (nextAttemptAt IS NULL AND retries < ?)
         OR (nextAttemptAt IS NOT NULL AND nextAttemptAt <= ?)
       )
       ${heldForParent(config.local)}
     ORDER BY createdAt ASC
     LIMIT 50`,
    [...tableNames, MAX_RETRIES, nowIso]
  )

  warnAboutBlockedRows(config, tableNames)
  return batch
}

/**
 * The changes as the server takes them, and what has to be remembered of each until it answers (by its id).
 *
 * queueOrderSync (and similar upsert-by-id queuers) UPSERT the same outbox
 * row with a fresh createdAt whenever the aggregate changes again (e.g. a
 * payment added while this exact row's earlier snapshot is still in
 * flight to the backend). Remembering each row's createdAt as read here —
 * and only deleting later if it's unchanged — stops a newer overwrite
 * from being silently discarded once the in-flight (stale) request is
 * acknowledged: see the retail-checkout payment-loss bug this fixed.
 */
export function readBatch(config, batch) {
  const transactions = []
  const sent = new Map()

  for (const entry of batch) {
    let payload
    try {
      payload = JSON.parse(entry.payload || '{}')
    } catch {
      console.warn(`⚠️ Skipping unparseable outbox payload (${entry.id})`)
      db.run(`UPDATE outbox SET retries = retries + 1, lastError = ? WHERE id = ?`, [
        'Invalid JSON payload',
        entry.id
      ])
      continue
    }

    if (config.local === 'user') {
      delete payload.language
      delete payload.passwordHash
    }
    if (config.local === 'item') payload = withChangedPhotosOnly(payload)

    sent.set(entry.id, {
      createdAt: entry.createdAt,
      // Retry count as read, so a rejection can tell when a row just crossed the cap.
      retries: Number(entry.retries ?? 0),
      // Products as sent, to know which photo changes the server now has.
      item: config.local === 'item' ? payload : null
    })
    transactions.push({
      id: entry.id,
      table: config.remote,
      action: entry.action,
      payload: normalizeForBackend(payload)
    })
  }
  return { transactions, sent }
}

/** Takes what the server accepted off the list of changes to send. */
export function forgetAccepted(config, ids, sent) {
  if (ids.length) console.log(`✅ Upload [${config.key}]: ${ids.length} accepted`)
  for (const id of ids) {
    // Only remove the row if it still holds the exact snapshot that was
    // actually sent — if it was upserted again in the meantime (newer
    // createdAt), leave it queued so the newer change gets retried.
    db.run(`DELETE FROM outbox WHERE id = ? AND createdAt = ?`, [id, sent.get(id)?.createdAt])
    if (sent.get(id)?.item) photoChangesAccepted(sent.get(id).item)
  }
}

/** What the server refused stays to be sent: later when it only waits for something else, or up to the retry cap. */
export function keepRejected(config, errors, sent) {
  if (!errors.length) return
  console.error(
    `❌ Upload [${config.key}]: ${errors.length} rejected:`,
    errors.map((e) => `${e.error}: ${e.message}`).join(' | ')
  )
  for (const e of errors) {
    const message = e.message ?? e.error ?? 'unknown'
    const retries = (sent.get(e.id)?.retries ?? 0) + 1

    if (isRetryableSyncError(e)) {
      db.run(`UPDATE outbox SET retries = ?, lastError = ?, nextAttemptAt = ? WHERE id = ?`, [
        retries,
        message,
        nextAttemptAfter(retries),
        e.id
      ])
      continue
    }

    db.run(
      `UPDATE outbox SET retries = retries + 1, lastError = ?, nextAttemptAt = NULL WHERE id = ?`,
      [message, e.id]
    )

    // Loud, one-off warning the moment a row crosses the retry cap — from
    // here on it is skipped by batch selection, so this is the log line
    // that explains why it stopped being retried.
    if (retries === MAX_RETRIES) {
      console.warn(
        `🚨 Sync [${config.key}]: outbox row ${config.local}/${e.id} hit the ${MAX_RETRIES}-attempt cap and will no longer be retried automatically. Last error: ${message}`
      )
    }
  }
}
