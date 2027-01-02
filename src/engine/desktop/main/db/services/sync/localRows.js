// COPY of mmPosApp/src/main/db/services/sync/localRows.js (npm run engine). Do not edit here.
import { db } from '../../../../../platform/database.js'
import { getOutboxTableNames } from './tables.js'

function toSQLiteValue(value) {
  if (value === undefined || value === null) return null
  if (typeof value === 'boolean') return value ? 1 : 0
  if (value instanceof Date) return value.toISOString()
  if (typeof value === 'object') return JSON.stringify(value)
  return value
}

export function quoteIdent(identifier) {
  return `"${String(identifier).replaceAll('"', '""')}"`
}

export function hasPendingOutboxForRow(row, { outboxTables = [], payloadIdColumn = 'id' } = {}) {
  const payloadId = row?.[payloadIdColumn]
  if (!payloadId || !outboxTables.length) return false

  const tableNames = getOutboxTableNames(outboxTables)
  const tablePlaceholders = tableNames.map(() => '?').join(',')
  const deterministicIds = tableNames.map((tableName) => `${tableName}:${payloadId}`)
  const idPlaceholders = deterministicIds.map(() => '?').join(',')

  return !!db.get(
    `
    SELECT 1
    FROM outbox
    WHERE tableName IN (${tablePlaceholders})
      AND processedAt IS NULL
      AND (
        id = ?
        OR id IN (${idPlaceholders})
        OR (json_valid(payload) AND json_extract(payload, '$.id') = ?)
      )
    LIMIT 1
    `,
    [...tableNames, payloadId, ...deterministicIds, payloadId]
  )
}

/**
 * A cancel that originates on the server (an admin canceling from the web) must
 * win over whatever this device holds, regardless of version.
 *
 * writeRowsToSQLite's "higher local version wins" rule exists to protect
 * unsynced local edits — but a cashier who started an order and removed an item
 * has bumped the order's version several times, so a cancel at the server's
 * (lower) version was silently ignored. The order then stayed PENDING locally
 * and the shift could never be closed. CANCELED is terminal (the backend
 * refuses to reopen a canceled order too), so there is nothing left to
 * protect: apply it, and drop the order's pending outbox row, which can only
 * be describing an open order.
 *
 * Stock is left alone: the server gives it back itself when it cancels an open order, and the movements come down
 * on their own. Giving it back here too would count it once per till.
 */
export function applyRemoteCancellations(rows) {
  const canceled = rows.filter((row) => row?.id && row.status === 'CANCELED')
  if (!canceled.length) return

  const columns = new Set(db.all(`SELECT name FROM pragma_table_info('order')`).map((c) => c.name))
  const tableNames = getOutboxTableNames(['order'])
  const tablePlaceholders = tableNames.map(() => '?').join(',')

  for (const row of canceled) {
    const local = db.get(`SELECT status, version FROM "order" WHERE id = ? LIMIT 1`, [row.id])
    if (!local || local.status === 'CANCELED') continue

    const sets = ['status = ?', 'version = ?']
    const params = ['CANCELED', Math.max(Number(local.version ?? 1), Number(row.version ?? 1))]
    for (const col of ['canceledAt', 'cancelReason', 'canceledById', 'updatedAt']) {
      if (!columns.has(col) || row[col] === undefined) continue
      sets.push(`${quoteIdent(col)} = ?`)
      params.push(toSQLiteValue(row[col]))
    }
    db.run(`UPDATE "order" SET ${sets.join(', ')} WHERE id = ?`, [...params, row.id])

    db.run(
      `DELETE FROM outbox
       WHERE tableName IN (${tablePlaceholders})
         AND processedAt IS NULL
         AND (id = ? OR (json_valid(payload) AND json_extract(payload, '$.id') = ?))`,
      [...tableNames, row.id, row.id]
    )
  }
}

/**
 * After a successful download, delete any pending CREATE outbox entries whose
 * payload ID matches a row returned by the server.
 *
 * This handles the case where the upload request timed out (or the response was
 * lost) on the client side AFTER the server had already processed it — the entry
 * stays in the outbox even though the server has the data.  Once the server
 * confirms the row exists (via download), the CREATE entry is redundant and safe
 * to remove.
 *
 * The retry count is deliberately NOT part of that decision: if the server is
 * demonstrably returning the row, the CREATE succeeded no matter how many
 * ambiguous attempts the client made first.  Restricting this to retries=0 used
 * to leave repeatedly-retried CREATEs stuck in the outbox forever.
 *
 * Matching is by id only, but gated by version: a pending CREATE is only
 * cleared when the downloaded row's version is at least as new as what the
 * CREATE's own payload carries. Two records genuinely can't share an id
 * (client-generated UUIDs), but this is a cheap safety net against the
 * pathological case of a download bringing back a same-id row that doesn't
 * actually reflect this CREATE's content (e.g. a relayed/replayed payload) —
 * clearing on id match alone would otherwise discard a still-unsent CREATE
 * that the server has not actually applied.
 */
export function reconcileOutboxAfterDownload(tableName, downloadedRows) {
  if (!downloadedRows.length) return

  const ids = downloadedRows.map((r) => r.id).filter(Boolean)
  if (!ids.length) return

  const versionById = new Map(downloadedRows.map((r) => [r.id, r.version]))

  const tableNames = getOutboxTableNames([tableName])
  const tablePlaceholders = tableNames.map(() => '?').join(',')
  const idPlaceholders = ids.map(() => '?').join(',')

  const candidates = db.all(
    `SELECT id, payload FROM outbox
     WHERE tableName IN (${tablePlaceholders})
       AND action = 'CREATE'
       AND processedAt IS NULL
       AND json_valid(payload)
       AND json_extract(payload, '$.id') IN (${idPlaceholders})`,
    [...tableNames, ...ids]
  )

  const stale = candidates.filter((row) => {
    let pending
    try {
      pending = JSON.parse(row.payload)
    } catch {
      return true
    }
    const downloadedVersion = versionById.get(pending?.id)
    // Missing version data on either side is treated as a match, preserving
    // the previous lenient behaviour for tables without version tracking.
    if (downloadedVersion == null || pending?.version == null) return true
    return Number(downloadedVersion) >= Number(pending.version)
  })

  if (!stale.length) return

  const stalePlaceholders = stale.map(() => '?').join(',')
  db.run(
    `DELETE FROM outbox WHERE id IN (${stalePlaceholders})`,
    stale.map((r) => r.id)
  )
  console.log(
    `✅ Reconciled ${stale.length} stale CREATE entr${stale.length === 1 ? 'y' : 'ies'} for [${tableName}] after download`
  )
}

/**
 * Write downloaded rows with version-based conflict resolution.
 *
 * Offline-first rule: the local row wins if it has a higher version (meaning it
 * contains unsynced mutations that were already put in the outbox). The server row
 * wins when its version is >= the local version, which is the normal case after a
 * successful upload.
 *
 * SQLite 3.35+ WHERE clause on ON CONFLICT is used to enforce this atomically.
 */
export function writeRowsToSQLite(table, rows, conflictOptions = {}) {
  if (!rows.length) return

  const tableName = quoteIdent(table)
  const tableInfo = db.prepare(`PRAGMA table_info(${tableName})`).all()
  const validColumns = new Set(tableInfo.map((col) => col.name))
  const hasVersion = validColumns.has('version')

  const writableRows = hasVersion
    ? rows.filter((row) => {
        const existing = db.get(`SELECT version FROM ${tableName} WHERE id = ? LIMIT 1`, [row.id])
        if (!existing) return true
        if (!hasPendingOutboxForRow(row, conflictOptions)) return true

        return Number(row.version ?? 1) > Number(existing.version ?? 1)
      })
    : rows

  if (!writableRows.length) return

  const keys = Object.keys(writableRows[0]).filter((k) => validColumns.has(k))
  if (!keys.length) return

  const updateKeys = keys.filter((k) => k !== 'id')
  if (!updateKeys.length) return

  // Only overwrite when the incoming version is at least as new as the stored one.
  // This prevents a stale download from erasing a local change that is still queued
  // in the outbox.
  const buildStatement = (setKeys) => {
    const conflictClause = setKeys.length
      ? (() => {
          const setClause = setKeys
            .map((k) => `${quoteIdent(k)} = excluded.${quoteIdent(k)}`)
            .join(',\n    ')
          return hasVersion
            ? `ON CONFLICT(id) DO UPDATE SET\n    ${setClause}\n    WHERE excluded.${quoteIdent('version')} >= ${tableName}.${quoteIdent('version')}`
            : `ON CONFLICT(id) DO UPDATE SET\n    ${setClause}`
        })()
      : 'ON CONFLICT(id) DO NOTHING'

    return db.prepare(`
      INSERT INTO ${tableName} (${keys.map(quoteIdent).join(', ')})
      VALUES (${keys.map(() => '?').join(',')})
      ${conflictClause}
    `)
  }

  // derivedColumnsOnUpdate (inventory_item.quantity — see its TABLES entry) is
  // a running total each side computes for itself by applying movement deltas,
  // not a field either side can hand the other. So it is dropped from the
  // UPDATE set unconditionally: an existing row keeps whatever the local
  // ledger says. It is still taken on INSERT, because a row this device has
  // never seen has no local ledger to derive from yet and the server's total
  // is the only sensible starting point (the next movement download
  // recomputes it anyway).
  const derived = new Set(conflictOptions.derivedColumnsOnUpdate ?? [])
  const stmt = buildStatement(derived.size ? updateKeys.filter((k) => !derived.has(k)) : updateKeys)

  const tx = db.transaction((rowList) => {
    for (const row of rowList) {
      stmt.run(keys.map((k) => toSQLiteValue(row[k])))
    }
  })

  tx(writableRows)
}

/** Runs `write` without checking what rows point to: single tables may arrive before the ones they reference. */
export function withoutForeignKeys(write) {
  db.exec('PRAGMA foreign_keys = OFF')
  try {
    write()
  } finally {
    db.exec('PRAGMA foreign_keys = ON')
  }
}
