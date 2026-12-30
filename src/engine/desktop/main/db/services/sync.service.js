// COPY of mmPosApp/src/main/db/services/sync.service.js (npm run engine). Do not edit here.
import { db } from '../../../../platform/database.js'
import { isPlaceholderName, isPlaceholderType } from '../../../shared/devicePlaceholders.js'
import bcrypt from '../../../../platform/bcrypt.js'
import { DEFAULT_PIN } from './user.service.js'
import { FLUSH_TABLES, SYNC_TABLES } from '../../../shared/syncTables.js'
import { USER_ROLES } from './databaseMaintenance.service.js'
import {
  catalogDownloaded,
  movePhotoChange,
  photoChangesAccepted,
  withChangedPhotosOnly,
  withUnsentPhotos
} from './photo.service.js'
import {
  markOutboxInFlight,
  clearOutboxInFlight,
  backfillItemProductTypes
} from './serviceUtils.js'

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
const ADMIN_ROLES = new Set(['ADMIN', 'SUPER_ADMIN'])

// Upload attempts before a row is treated as permanently failing: it stops
// being picked for normal batches (so it can't block newer rows behind it) and
// is surfaced for support instead.
export const MAX_RETRIES = 10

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

function normalizeForBackend(payload, depth = 0) {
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

function toSQLiteValue(value) {
  if (value === undefined || value === null) return null
  if (typeof value === 'boolean') return value ? 1 : 0
  if (value instanceof Date) return value.toISOString()
  if (typeof value === 'object') return JSON.stringify(value)
  return value
}

function quoteIdent(identifier) {
  return `"${String(identifier).replaceAll('"', '""')}"`
}

function resolveTable(table) {
  const config = TABLE_ALIASES.get(table)
  if (!config) throw new Error(`Unsupported sync table: ${table}`)
  return config
}

function getOutboxTableNames(tables = []) {
  return Array.from(
    new Set(
      tables.flatMap((table) => {
        const config = TABLE_ALIASES.get(table)
        return config ? [config.local, config.remote] : [table]
      })
    )
  )
}

function hasPendingOutboxForRow(row, { outboxTables = [], payloadIdColumn = 'id' } = {}) {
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
function reconcileOutboxAfterDownload(tableName, downloadedRows) {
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
function writeRowsToSQLite(table, rows, conflictOptions = {}) {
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

/**
 * A till and the web can each start the stock row of the same product, under two ids. The server's id wins: the
 * local row takes it, with whatever it still has to send. Nothing else points at a stock row's id, and the quantity
 * stays the sum of the movements. Returns the rows that were renamed.
 */
function adoptServerStockIds(rows = []) {
  const tables = getOutboxTableNames(['inventory_item'])
  const marks = tables.map(() => '?').join(',')

  return rows.filter((row) => {
    if (!row?.id || row.deletedAt) return false
    const local = db.get(
      `SELECT id FROM inventory_item
       WHERE locationId = ? AND itemId = ? AND variationId IS ? AND deletedAt IS NULL AND id <> ?`,
      [row.locationId, row.itemId, row.variationId ?? null, row.id]
    )
    if (!local) return false

    // The server's id may be on a row this till had retired.
    db.run(`DELETE FROM inventory_item WHERE id = ?`, [row.id])
    db.run(`UPDATE inventory_item SET id = ? WHERE id = ?`, [row.id, local.id])
    db.run(
      `UPDATE outbox SET payload = json_set(payload, '$.id', ?)
       WHERE tableName IN (${marks}) AND processedAt IS NULL
         AND json_valid(payload) AND json_extract(payload, '$.id') = ?`,
      [row.id, ...tables, local.id]
    )
    return true
  })
}

/**
 * Re-derives inventory_item.quantity from the movement ledger, for every stock
 * row a just-downloaded batch of inventory_movement rows touches.
 *
 * quantity is derived, never synced (see the inventory_item TABLES entry): the
 * backend arrives at it by applying every movement delta exactly once, and this
 * is the local half of that same rule. InventoryService#_recordMovement already
 * applies the deltas this device writes itself; a movement made on ANOTHER
 * device arrives here as a plain row, and without this it would change no
 * count at all. Summing the whole ledger for the affected scopes (rather than
 * adding just the incoming deltas) makes the write idempotent, so a movement
 * that comes back down after this device uploaded it is not counted twice.
 *
 * Deliberately does NOT bump version or enqueue an outbox row: the value is
 * derived from rows both sides already agree on, so uploading it would only
 * feed a column the backend refuses to read.
 */
function recomputeQuantitiesFromLedger(movementRows = []) {
  const scopes = new Map()
  for (const row of movementRows) {
    if (!row?.locationId || !row?.itemId) continue
    const variationId = row.variationId ?? null
    scopes.set(`${row.locationId}|${row.itemId}|${variationId}`, {
      locationId: row.locationId,
      itemId: row.itemId,
      variationId
    })
  }
  if (!scopes.size) return

  const update = db.prepare(`
    UPDATE inventory_item
    SET quantity = (
          SELECT COALESCE(SUM(im.quantity), 0)
          FROM inventory_movement im
          WHERE im.locationId = inventory_item.locationId
            AND im.itemId = inventory_item.itemId
            AND im.variationId IS inventory_item.variationId
            AND im.deletedAt IS NULL
        )
    WHERE locationId = ? AND itemId = ? AND variationId IS ? AND deletedAt IS NULL
  `)

  db.transaction(() => {
    for (const { locationId, itemId, variationId } of scopes.values()) {
      update.run(locationId, itemId, variationId)
    }
  })()
}

// Sentinel: the incoming ingredientVariationId can't be pointed at any local
// item_variation row, so the recipe must be skipped rather than written dangling.
const UNRESOLVED_VARIATION = Symbol('UNRESOLVED_VARIATION')

/**
 * Maps a downloaded recipe's ingredientVariationId onto the LOCAL
 * item_variation id, using the remap built while writing this batch's
 * variations (a variation that already existed locally keeps its own id, so the
 * backend id in the recipe payload can point at nothing).
 *
 * Returns null when the recipe pins no variation, the local id when it
 * resolves, and UNRESOLVED_VARIATION when no such local row exists.
 */
function resolveLocalIngredientVariationId(rawId, variationIdRemap) {
  if (!rawId) return null

  const mapped = variationIdRemap.get(rawId) ?? rawId
  const exists = db.get(`SELECT id FROM item_variation WHERE id = ? LIMIT 1`, [mapped])
  return exists ? mapped : UNRESOLVED_VARIATION
}

// The server joined a row made here with one of the same name made elsewhere: every mention of our id becomes
// theirs. A row with a change still to be sent is left until the server has it.
const ALIASED = {
  category: { table: 'category', references: [['item', 'categoryId']] },
  area: { table: 'area', references: [['restaurant_table', 'areaId']] },
  table: {
    table: 'restaurant_table',
    references: [
      ['order', 'tableId'],
      ['order_audit_log', 'tableId']
    ]
  },
  variation: {
    table: 'item_variation',
    references: [
      ['order_item', 'variationId'],
      ['inventory_item', 'variationId'],
      ['inventory_movement', 'variationId'],
      ['item_cost_history', 'variationId'],
      ['item_recipe', 'ingredientVariationId']
    ]
  }
}

function mergeLocalRow({ entity, aliasId, canonicalId }) {
  const config = ALIASED[entity]
  if (!config) return
  const table = quoteIdent(config.table)
  if (!db.get(`SELECT id FROM ${table} WHERE id = ?`, [aliasId])) return
  if (db.get(`SELECT id FROM outbox WHERE id = ? AND processedAt IS NULL`, [aliasId])) return

  if (entity === 'variation') {
    // Both have stock in the same place: one row stays, and its count comes from the movements of both.
    db.run(
      `DELETE FROM inventory_item
       WHERE variationId = ? AND EXISTS (
         SELECT 1 FROM inventory_item kept
         WHERE kept.variationId = ? AND kept.locationId = inventory_item.locationId
           AND kept.itemId = inventory_item.itemId AND kept.deletedAt IS NULL)`,
      [aliasId, canonicalId]
    )
  }
  for (const [referencing, column] of config.references) {
    db.run(`UPDATE ${quoteIdent(referencing)} SET ${column} = ? WHERE ${column} = ?`, [
      canonicalId,
      aliasId
    ])
  }
  if (db.get(`SELECT id FROM ${table} WHERE id = ?`, [canonicalId])) {
    db.run(`DELETE FROM ${table} WHERE id = ?`, [aliasId])
  } else {
    db.run(`UPDATE ${table} SET id = ? WHERE id = ?`, [canonicalId, aliasId])
  }
  // Ids are UUIDs, so replacing the text inside what is waiting to be sent is safe.
  db.run(`UPDATE outbox SET payload = replace(payload, ?, ?) WHERE processedAt IS NULL`, [
    aliasId,
    canonicalId
  ])
  if (entity === 'variation') {
    movePhotoChange('item_variation', aliasId, canonicalId)
    recomputeQuantitiesFromLedger(
      db.all(`SELECT locationId, itemId, variationId FROM inventory_item WHERE variationId = ?`, [
        canonicalId
      ])
    )
  }
}

function mergeAliasedRows(aliases = []) {
  if (!aliases.length) return
  db.exec('PRAGMA foreign_keys = OFF')
  try {
    db.transaction(() => aliases.forEach(mergeLocalRow))()
  } finally {
    db.exec('PRAGMA foreign_keys = ON')
  }
}

// A PIN or card set here that the server has not received yet.
function hasUnsentCredential(userId, column) {
  return Boolean(
    db.get(
      `SELECT 1 FROM outbox WHERE id = ? AND processedAt IS NULL AND json_type(payload, ?) IS NOT NULL`,
      [`user-credential:${userId}`, `$.${column}`]
    )
  )
}

function reconcileDownloadedUsers(rows = [], credentialTimes = []) {
  const timesById = new Map(credentialTimes.map((times) => [times.id, times]))
  const userColumns = new Set(db.all(`PRAGMA table_info("user")`).map((col) => col.name))
  const credentialColumns = ['pinHash', 'rfidCode'].filter((column) => userColumns.has(column))
  const selectColumns = ['id', ...credentialColumns].map(quoteIdent).join(', ')
  const selectLocalUser = (where, params) =>
    db.get(`SELECT ${selectColumns} FROM "user" WHERE ${where} LIMIT 1`, params)

  // The user table refuses a role this version does not know, which would roll back the whole staff download.
  const known = rows.filter((row) => {
    if (!row.role || USER_ROLES.includes(row.role)) return true
    console.warn(`Skipped a user with an unknown role: ${row.role}`)
    return false
  })

  return known.map((row) => {
    const email = String(row.email || '')
      .trim()
      .toLowerCase()
    if (!email) return row

    const localById = row.id ? selectLocalUser('id = ?', [row.id]) : null
    const localByEmail = selectLocalUser('lower(email) = ?', [email])

    const localCredentialSource = localById ?? localByEmail
    const isAdmin = ADMIN_ROLES.has(row.role)
    const localPinHash = localCredentialSource?.pinHash
    const times = timesById.get(row.id)
    // The newest one counts: the one waiting to be sent from here, then the one the server has a time for.
    const newest = (column, stamp, otherwise) => {
      const localId = localCredentialSource?.id
      if (localId && hasUnsentCredential(localId, column)) return localCredentialSource[column]
      return times?.[stamp] ? (row[column] ?? null) : otherwise
    }
    // Without a time the PIN they chose on another till replaces the default one here. Anything else set here stays.
    const choseElsewhere =
      isAdmin &&
      localPinHash &&
      row.pinHash &&
      localPinHash !== row.pinHash &&
      bcrypt.compareSync(DEFAULT_PIN, localPinHash)
    const pinHash =
      newest(
        'pinHash',
        'pinUpdatedAt',
        (choseElsewhere ? row.pinHash : localPinHash) ?? row.pinHash ?? null
      ) ?? (isAdmin ? bcrypt.hashSync(DEFAULT_PIN, 10) : null)
    const rfidCode = newest(
      'rfidCode',
      'rfidUpdatedAt',
      localCredentialSource?.rfidCode ?? row.rfidCode ?? null
    )

    // A card that moved to another person cannot be on two rows.
    if (rfidCode && credentialColumns.includes('rfidCode')) {
      db.run(`UPDATE "user" SET rfidCode = NULL WHERE rfidCode = ? AND id != ?`, [rfidCode, row.id])
    }

    const reconciled = { ...row, pinHash, rfidCode }

    if (localByEmail?.id && localByEmail.id !== row.id) {
      db.run(`DELETE FROM "user" WHERE id = ?`, [localByEmail.id])
    }

    return reconciled
  })
}

function pruneUsersMissingFromFullDownload(rows = []) {
  const remoteIds = rows.map((row) => row.id).filter(Boolean)
  const remoteEmails = rows
    .map((row) =>
      String(row.email || '')
        .trim()
        .toLowerCase()
    )
    .filter(Boolean)

  const remoteIdPlaceholders = remoteIds.map(() => '?').join(',')
  const remoteEmailPlaceholders = remoteEmails.map(() => '?').join(',')

  const keepConditions = []
  const params = []

  if (remoteIds.length) {
    keepConditions.push(`id IN (${remoteIdPlaceholders})`)
    params.push(...remoteIds)
  }

  if (remoteEmails.length) {
    keepConditions.push(`lower(email) IN (${remoteEmailPlaceholders})`)
    params.push(...remoteEmails)
  }

  const keepClause = keepConditions.length ? `AND NOT (${keepConditions.join(' OR ')})` : ''

  db.run(
    `
    DELETE FROM "user"
    WHERE NOT EXISTS (
      SELECT 1
      FROM outbox
      WHERE outbox.tableName IN ('user', 'User')
        AND (
          outbox.id = 'user:' || "user".id
          OR (json_valid(outbox.payload) AND json_extract(outbox.payload, '$.id') = "user".id)
        )
    )
    ${keepClause}
    `,
    params
  )
}

function getLastPull(config) {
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

function setLastPull(config, ts) {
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

function queueMissingOrderAuditOutbox() {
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
function heldForParent(table) {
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
function warnAboutBlockedRows(config, tableNames) {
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

function assertValidTable(table) {
  if (!table) throw new Error('Invalid table')
  return resolveTable(table)
}

// Guard against concurrent syncs for the same table
const syncingTables = new Set()
const SYNC_BUSY = 'BUSY'

// Guard against concurrent UPLOADS for the same table specifically — see the
// comment at its use in upload() for why this is separate from syncingTables.
const uploadingTables = new Set()

function isSyncServerUnavailable(err) {
  return (
    err?.code === 'SYNC_SERVER_UNAVAILABLE' ||
    String(err?.message ?? '').includes('Cannot reach sync server') ||
    String(err?.message ?? '').includes('fetch failed')
  )
}

// What the server saved differently from what this till sent, until a screen has shown it.
let warnings = []

export const SyncService = {
  takeWarnings() {
    return warnings.splice(0)
  },

  flushBusinessData() {
    db.exec('PRAGMA foreign_keys = OFF')
    try {
      for (const table of FLUSH_TABLES) {
        db.run(`DELETE FROM "${table}"`)
      }
      db.run('DELETE FROM sync_metadata')
    } finally {
      db.exec('PRAGMA foreign_keys = ON')
    }
  },

  /**
   * Upload pending outbox entries for a table, then download fresh server data.
   *
   * Upload runs first so a local change is never silently overwritten by the
   * following download — the server will have the local version when it responds.
   *
   * Throws SESSION_EXPIRED or NO_TOKEN so the IPC layer can handle auth cleanup.
   */
  async syncTable({ table, token, restRequest }) {
    const config = assertValidTable(table)

    if (!token) throw new Error('NO_TOKEN')

    if (syncingTables.has(config.key)) {
      console.log(`⏸  syncTable [${config.key}] already running, skipping`)
      return SYNC_BUSY
    }
    syncingTables.add(config.key)

    try {
      await this.upload({ table: config.key, token, restRequest })
      await this.download({ table: config.key, token, restRequest })
      return true
    } catch (err) {
      // Auth/subscription/version errors bubble up so IPC can handle them
      if (
        err.message === 'SESSION_EXPIRED' ||
        err.message === 'NO_TOKEN' ||
        err.message === 'SUBSCRIPTION_REQUIRED' ||
        err.message === 'APP_UPDATE_REQUIRED'
      )
        throw err
      if (!isSyncServerUnavailable(err)) {
        console.error(`❌ Sync failed (${config.key}):`, err.message)
      }
      throw new Error(err.message || `Sync failed for ${config.key}`)
    } finally {
      syncingTables.delete(config.key)
    }
  },

  // Alias kept for backward compatibility
  async table({ table, token, restRequest }) {
    return this.syncTable({ table, token, restRequest })
  },

  // Uploads one table right now, after everything its rows may point to: the
  // server refuses an order whose shift it has not seen, and the order then
  // waits. An upload already running is waited for, not skipped.
  async uploadWithParents({ table, token, restRequest }) {
    for (const name of SYNC_TABLES.slice(0, SYNC_TABLES.indexOf(table) + 1)) {
      while (uploadingTables.has(name)) await new Promise((resolve) => setTimeout(resolve, 50))
      await this.upload({ table: name, token, restRequest })
    }
  },

  async upload({ table, token, restRequest }) {
    const config = assertValidTable(table)

    // sync:all / flushAndResync call upload() directly for every table,
    // bypassing syncTable()'s whole-cycle guard — two overlapping uploads
    // for the SAME table would select overlapping batches and could clear
    // each other's in-flight outbox ids prematurely (see markOutboxInFlight),
    // reopening the exact race those ids exist to prevent. This guard is
    // scoped to upload() alone (not syncingTables, which syncTable() already
    // holds for its own longer upload+download cycle) so calling upload()
    // from inside an already-guarded syncTable() cycle never self-blocks.
    if (uploadingTables.has(config.key)) {
      console.log(`⏸  upload [${config.key}] already in progress, skipping`)
      return
    }
    uploadingTables.add(config.key)

    try {
      const tableNames = [config.local, config.remote]
      const tablePlaceholders = tableNames.map(() => '?').join(',')

      if (config.local === 'order_audit_log') {
        queueMissingOrderAuditOutbox()
      }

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
         WHERE tableName IN (${tablePlaceholders})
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

      if (!batch.length) return
      console.log(
        `⬆️  Upload [${config.key} → ${config.remote}]: ${batch.length} entr${batch.length === 1 ? 'y' : 'ies'}`
      )

      const transactions = []
      // queueOrderSync (and similar upsert-by-id queuers) UPSERT the same outbox
      // row with a fresh createdAt whenever the aggregate changes again (e.g. a
      // payment added while this exact row's earlier snapshot is still in
      // flight to the backend). Remembering each row's createdAt as read here —
      // and only deleting later if it's unchanged — stops a newer overwrite
      // from being silently discarded once the in-flight (stale) request is
      // acknowledged: see the retail-checkout payment-loss bug this fixed.
      const readCreatedAtById = new Map()
      // Retry count as read, so a rejection can tell when a row just crossed the cap.
      const retriesById = new Map()
      // Products as sent, to know which photo changes the server now has.
      const sentItems = new Map()

      for (const entry of batch) {
        let payload
        try {
          payload = JSON.parse(entry.payload || '{}')
        } catch {
          const message = 'Invalid JSON payload'
          console.warn(`⚠️ Skipping unparseable outbox payload (${entry.id})`)
          db.run(`UPDATE outbox SET retries = retries + 1, lastError = ? WHERE id = ?`, [
            message,
            entry.id
          ])
          continue
        }

        if (config.local === 'user') {
          delete payload.language
          delete payload.passwordHash
        }
        if (config.local === 'item') {
          payload = withChangedPhotosOnly(payload)
          sentItems.set(entry.id, payload)
        }

        readCreatedAtById.set(entry.id, entry.createdAt)
        retriesById.set(entry.id, entry.retries ?? 0)
        transactions.push({
          id: entry.id,
          table: config.remote,
          action: entry.action,
          payload: normalizeForBackend(payload)
        })
      }

      if (!transactions.length) return

      // Marks every row in this batch as "on the wire" for the duration of the
      // request, regardless of outcome — a DELETE arriving for one of these
      // records while its CREATE is in flight must not cancel that CREATE
      // locally (see cancelPendingCreate), since the request could still
      // succeed server-side after the local row is gone.
      const batchIds = batch.map((entry) => entry.id)
      markOutboxInFlight(batchIds)

      try {
        const res = await restRequest({
          path: '/sync/upload',
          method: 'POST',
          token,
          body: { transactions }
        })

        if (res?.processedIds?.length) {
          console.log(`✅ Upload [${config.key}]: ${res.processedIds.length} accepted`)
          for (const id of res.processedIds) {
            // Only remove the row if it still holds the exact snapshot that was
            // actually sent — if it was upserted again in the meantime (newer
            // createdAt), leave it queued so the newer change gets retried.
            db.run(`DELETE FROM outbox WHERE id = ? AND createdAt = ?`, [
              id,
              readCreatedAtById.get(id)
            ])
            if (sentItems.has(id)) photoChangesAccepted(sentItems.get(id))
          }
        }

        if (res?.warnings?.length) warnings.push(...res.warnings)

        if (res?.errors?.length) {
          console.error(
            `❌ Upload [${config.key}]: ${res.errors.length} rejected:`,
            res.errors.map((e) => `${e.error}: ${e.message}`).join(' | ')
          )
          for (const e of res.errors) {
            const message = e.message ?? e.error ?? 'unknown'

            if (isRetryableSyncError(e)) {
              const retriesNow = Number(retriesById.get(e.id) ?? 0) + 1
              db.run(
                `UPDATE outbox SET retries = ?, lastError = ?, nextAttemptAt = ? WHERE id = ?`,
                [retriesNow, message, nextAttemptAfter(retriesNow), e.id]
              )
              continue
            }

            db.run(
              `UPDATE outbox SET retries = retries + 1, lastError = ?, nextAttemptAt = NULL WHERE id = ?`,
              [message, e.id]
            )

            // Loud, one-off warning the moment a row crosses the retry cap — from
            // here on it is skipped by batch selection, so this is the log line
            // that explains why it stopped being retried.
            const retriesBefore = Number(retriesById.get(e.id) ?? 0)
            if (retriesBefore + 1 === MAX_RETRIES) {
              console.warn(
                `🚨 Sync [${config.key}]: outbox row ${config.local}/${e.id} hit the ${MAX_RETRIES}-attempt cap and will no longer be retried automatically. Last error: ${message}`
              )
            }
          }
        }
      } catch (err) {
        const msg = err?.message ?? ''
        if (msg === 'SUBSCRIPTION_REQUIRED') {
          // The sync stops here, so fetch why now: it is what closes the till.
          await this.download({ table: 'subscription', token, restRequest }).catch((e) =>
            console.warn('Could not download the subscription:', e?.message)
          )
          throw new Error('SUBSCRIPTION_REQUIRED')
        }
        if (msg === 'APP_UPDATE_REQUIRED') throw new Error('APP_UPDATE_REQUIRED')
        if (msg.includes('Unauthorized') || msg.includes('jwt') || msg.includes('401')) {
          throw new Error('SESSION_EXPIRED')
        }
        if (!isSyncServerUnavailable(err)) {
          console.error(`❌ Upload [${config.key}] network error:`, msg)
        }
        throw new Error(msg || `Upload failed for ${config.key}`)
      } finally {
        clearOutboxInFlight(batchIds)
      }
    } finally {
      uploadingTables.delete(config.key)
    }
  },

  async download({ table, token, restRequest }) {
    const config = assertValidTable(table)
    const since = getLastPull(config)

    const query = new URLSearchParams({
      table: config.remote,
      ...(since ? { since } : {})
    }).toString()

    let res
    try {
      res = await restRequest({ path: `/sync/download?${query}`, method: 'GET', token })
    } catch (err) {
      const msg = err?.message ?? ''
      if (msg === 'APP_UPDATE_REQUIRED') throw new Error('APP_UPDATE_REQUIRED')
      if (msg.includes('Unauthorized') || msg.includes('jwt') || msg.includes('401')) {
        throw new Error('SESSION_EXPIRED')
      }
      if (!isSyncServerUnavailable(err)) {
        console.error(`❌ Download [${config.key}] failed:`, msg)
      }
      throw new Error(msg || `Download failed for ${config.key}`)
    }

    // Before the rows: the server's row may have the same name as ours, under its own id.
    mergeAliasedRows(res?.aliases)

    let rowsRaw = res?.data?.[config.remote] ?? res?.data?.[config.local] ?? []

    if (config.local === 'device') {
      const self = db.get(`
        SELECT id, deviceId, deviceIdentifier
        FROM device
        ORDER BY
          CASE WHEN id = deviceIdentifier THEN 0 ELSE 1 END,
          createdAt ASC
        LIMIT 1
      `)
      rowsRaw = rowsRaw.filter((row) => {
        if (!self) return false
        return (
          row.id === self.id ||
          row.id === self.deviceId ||
          row.deviceIdentifier === self.deviceIdentifier
        )
      })
    }

    if (!rowsRaw.length) {
      if (config.local === 'user' && !since) {
        db.exec('PRAGMA foreign_keys = OFF')
        try {
          pruneUsersMissingFromFullDownload([])
        } finally {
          db.exec('PRAGMA foreign_keys = ON')
        }
      }
      if (res?.serverTime) setLastPull(config, res.serverTime)
      return
    }

    const rows = rowsRaw.map((row) => {
      const normalized = { ...row }

      // Flatten nested relation objects to FK IDs
      if (normalized.business && typeof normalized.business === 'object') {
        normalized.businessId = normalized.business.id
        delete normalized.business
      }
      if (normalized.location && typeof normalized.location === 'object') {
        normalized.locationId = normalized.location.id
        delete normalized.location
      }

      if (config.local === 'user') {
        delete normalized.language
      }

      if (config.local === 'device' && normalized.deviceIdentifier) {
        const localDevice = db.get(
          `SELECT id, name, type FROM device WHERE deviceIdentifier = ? LIMIT 1`,
          [normalized.deviceIdentifier]
        )

        if (localDevice && localDevice.id !== normalized.id) {
          const remoteId = normalized.id
          normalized.id = localDevice.id
          normalized.deviceId = normalized.deviceId ?? remoteId
        }

        // The backend names/types a device it first met through a partial
        // update "Device <id>" / "UNKNOWN". Never let those placeholders
        // replace what this POS already has.
        if (localDevice) {
          if (isPlaceholderType(normalized.type) && !isPlaceholderType(localDevice.type)) {
            normalized.type = localDevice.type
          }
          if (
            isPlaceholderName(normalized.name, normalized.deviceIdentifier) &&
            !isPlaceholderName(localDevice.name, normalized.deviceIdentifier)
          ) {
            normalized.name = localDevice.name
          }
        }
      }

      // Strip nested arrays before flat-table write — handled separately below
      if (config.local === 'item') {
        delete normalized.variations
        delete normalized.modifiers
        delete normalized.recipes
        delete normalized.inventoryItems
        delete normalized.category
      }
      if (config.local === 'shift') {
        delete normalized.cashSession
        delete normalized.user
        delete normalized.orders
      }
      if (config.local === 'order') {
        delete normalized.items
        delete normalized.orderItems
        delete normalized.payments
        delete normalized.user
        delete normalized.location
        delete normalized.shift
        delete normalized.table
        delete normalized.restaurantTable
      }

      return normalized
    })

    // Disable FK constraints for the bulk write — downloaded data is authoritative from
    // the server so referential integrity is already guaranteed there. Individual
    // sync.table() calls may run before all referenced tables are present locally.
    db.exec('PRAGMA foreign_keys = OFF')
    try {
      const writableRows =
        config.local === 'user'
          ? reconcileDownloadedUsers(rows, res?.credentialTimes)
          : config.local === 'item'
            ? withUnsentPhotos('item', rows)
            : rows

      if (config.local === 'user' && !since) {
        pruneUsersMissingFromFullDownload(writableRows)
      }

      // One transaction for the whole batch: the flat rows and every nested
      // write (item variations/modifiers/recipes, shift cash sessions, order
      // items/payments) commit or roll back together. Without this, a throw in
      // a later nested write left the earlier writes committed while lastPull
      // stayed put, so the next cycle re-applied a half-written batch.
      // better-sqlite3 nests these via SAVEPOINT, so the per-write
      // transactions inside writeRowsToSQLite still behave correctly.
      const writeBatch = db.transaction(() => {
        if (config.local === 'order') applyRemoteCancellations(writableRows)
        const adopted = config.local === 'inventory_item' ? adoptServerStockIds(writableRows) : []

        writeRowsToSQLite(config.local, writableRows, {
          outboxTables: [config.local],
          derivedColumnsOnUpdate: config.derivedColumnsOnUpdate
        })

        // Movements are the only thing that moves a stock count, so applying
        // the ones that just landed is what keeps this device's quantities in
        // step with every other terminal.
        if (config.local === 'inventory_movement') recomputeQuantitiesFromLedger(writableRows)
        if (adopted.length) recomputeQuantitiesFromLedger(adopted)

        if (config.local === 'item') {
          this._writeNestedItemData(rowsRaw)
          // The variations the type is inferred from have only just been written,
          // so this must run after them. Fixes rows that came down with no type.
          backfillItemProductTypes()
        }
        if (config.local === 'shift') this._writeShiftCashSessions(rowsRaw)
        if (config.local === 'order') this._writeNestedOrderData(rowsRaw)

        reconcileOutboxAfterDownload(config.local, writableRows)
      })

      writeBatch()
    } finally {
      db.exec('PRAGMA foreign_keys = ON')
    }

    if (res?.serverTime) setLastPull(config, res.serverTime)
    if (config.local === 'item') catalogDownloaded()
  },

  _writeNestedOrderData(orders) {
    const orderItems = []
    const modifiers = []
    const payments = []

    for (const order of orders) {
      for (const item of order.items ?? order.orderItems ?? []) {
        const itemFlat = {
          ...item,
          orderId: item.orderId ?? order.id
        }
        delete itemFlat.modifiers
        delete itemFlat.orderItemModifiers
        delete itemFlat.item
        delete itemFlat.variation
        delete itemFlat.name
        delete itemFlat.variationName

        orderItems.push(itemFlat)

        for (const modifier of item.modifiers ?? item.orderItemModifiers ?? []) {
          const modifierFlat = {
            ...modifier,
            orderItemId: modifier.orderItemId ?? item.id,
            orderId: item.orderId ?? order.id
          }
          delete modifierFlat.modifier
          delete modifierFlat.name

          modifiers.push(modifierFlat)
        }
      }

      for (const payment of order.payments ?? []) {
        payments.push({
          ...payment,
          orderId: payment.orderId ?? order.id
        })
      }
    }

    if (orderItems.length) {
      // Don't let the server restore an item that was locally soft-deleted.
      // This guards the window between a successful upload (outbox cleared) and the
      // backend confirming the deletion in its next download response.
      const writableItems = orderItems.filter((item) => {
        if (!item.id) return true
        const local = db.get(`SELECT deletedAt FROM order_item WHERE id = ? LIMIT 1`, [item.id])
        return !(local?.deletedAt && !item.deletedAt)
      })
      writeRowsToSQLite('order_item', writableItems, {
        outboxTables: ['order'],
        payloadIdColumn: 'orderId'
      })
    }
    if (modifiers.length) {
      writeRowsToSQLite('order_item_modifier', modifiers, {
        outboxTables: ['order'],
        payloadIdColumn: 'orderId'
      })
    }
    if (payments.length) {
      writeRowsToSQLite('order_payment', payments, {
        outboxTables: ['order'],
        payloadIdColumn: 'orderId'
      })
    }
  },

  _writeShiftCashSessions(shifts) {
    const sessions = []
    for (const shift of shifts) {
      const cs = shift.cashSession
      if (!cs) continue
      sessions.push({
        id: cs.id,
        shiftId: shift.id,
        openingCash: cs.openingCash ?? null,
        closingCash: cs.closingCash ?? null,
        expectedCash: cs.expectedCash ?? null,
        difference: cs.difference ?? null,
        cashSales: cs.cashSales ?? null,
        cardSales: cs.cardSales ?? null,
        walletSales: cs.walletSales ?? null,
        otherSales: cs.otherSales ?? null,
        withdrawals: cs.withdrawals ?? null,
        deposits: cs.deposits ?? null,
        openedAt: cs.openedAt instanceof Date ? cs.openedAt.toISOString() : cs.openedAt,
        closedAt: cs.closedAt instanceof Date ? cs.closedAt.toISOString() : (cs.closedAt ?? null),
        notes: cs.notes ?? null,
        version: cs.version ?? 1,
        deviceId: cs.deviceId ?? null,
        deletedAt: cs.deletedAt ?? null,
        createdAt: cs.createdAt instanceof Date ? cs.createdAt.toISOString() : cs.createdAt,
        updatedAt: cs.updatedAt instanceof Date ? cs.updatedAt.toISOString() : cs.updatedAt
      })
    }
    // A device that downloaded a shift before its cash session reached the
    // server holds a PLACEHOLDER session (repairShiftCashSessions) under its own
    // id. The real one arrives under the owning device's id, and shiftId is
    // UNIQUE — so the placeholder must give way or the whole batch throws.
    // While this device has an unsent change for the shift, its own session is
    // the newer truth: then the incoming one is skipped instead.
    const conflicting = db.prepare(
      `SELECT id FROM shift_cash_session WHERE shiftId = ? AND id <> ? LIMIT 1`
    )
    const removeConflicting = db.prepare(
      `DELETE FROM shift_cash_session WHERE shiftId = ? AND id <> ?`
    )
    const options = { outboxTables: ['shift'], payloadIdColumn: 'shiftId' }
    const writable = sessions.filter((s) => {
      if (!conflicting.get(s.shiftId, s.id)) return true
      if (hasPendingOutboxForRow(s, options)) return false
      removeConflicting.run(s.shiftId, s.id)
      return true
    })
    if (writable.length) {
      writeRowsToSQLite('shift_cash_session', writable, options)
    }
  },

  _writeNestedItemData(items) {
    const variations = []
    const modifierMap = new Map()
    const itemModifiers = []
    const recipes = []
    // Backend variation id → the local id it was reconciled to (a variation
    // created locally keeps its own id, matched by (itemId, name) below).
    const variationIdRemap = new Map()

    // Variations are collected AND written first so recipe rows can resolve —
    // and verify — their ingredientVariationId against the local table,
    // including the variations arriving in this same batch.
    for (const item of items) {
      for (const v of item.variations || []) {
        const vFlat = { ...v }
        delete vFlat.modifiers
        const existingVar = db.get(
          `SELECT id FROM item_variation WHERE itemId = ? AND name = ? LIMIT 1`,
          [vFlat.itemId, vFlat.name]
        )
        const localId = existingVar?.id ?? vFlat.id
        if (vFlat.id && localId !== vFlat.id) variationIdRemap.set(vFlat.id, localId)
        variations.push({ ...vFlat, id: localId })
      }
    }

    if (variations.length) {
      writeRowsToSQLite('item_variation', withUnsentPhotos('item_variation', variations), {
        outboxTables: ['item'],
        payloadIdColumn: 'itemId'
      })
    }

    // item_recipe has a partial unique index on (itemId, ingredientId) WHERE
    // ingredientVariationId IS NULL. Forcing an unresolvable pin to null (below)
    // can collide with that index two ways: another recipe in THIS batch also
    // downgrading to null for the same (itemId, ingredientId), or an already
    // -written, genuinely unpinned recipe for the same pair that has nothing to
    // do with this one. Either would throw SQLITE_CONSTRAINT_UNIQUE with no
    // per-row try/catch, aborting the whole batch transaction — permanently,
    // since the same batch is re-fetched and re-fails identically forever.
    // Tracked per download call since recipes are only bulk-written once, after
    // this whole loop.
    const claimedNullRecipeKeys = new Map()

    for (const item of items) {
      for (const r of item.recipes || []) {
        // The backend sends recipes flat (`recipes: true`, no nested ingredient
        // variation), so the incoming ingredientVariationId is a BACKEND id. It
        // must be remapped to the local variation id, and it must actually
        // exist locally — FKs are off during download, so a dangling reference
        // would be written silently and simply never match at deduction time.
        const resolved = resolveLocalIngredientVariationId(
          r.ingredientVariationId,
          variationIdRemap
        )

        // Skipping the row outright used to drop it forever: lastPull still
        // advances past this batch, and nothing guarantees the ingredient's
        // own item.updatedAt changes to bring it back into a later batch — so
        // the recipe (ingredient + quantity) could vanish silently and
        // permanently. Writing it with no variation pin instead keeps the
        // recipe functional (stock still deducts from the ingredient item,
        // just not a specific variation of it) and is self-healing: the same
        // recipe id/version comes down again on the next sync once the
        // ingredient variation exists locally, and the unconditional
        // `>=`-version upsert below re-resolves it correctly then.
        const unresolved = resolved === UNRESOLVED_VARIATION
        if (unresolved) {
          console.warn(
            `⚠️ Recipe ${r.id} for item ${item.id}: ingredient variation ${r.ingredientVariationId} not yet local — writing without a variation pin until it resolves`
          )
        }
        const ingredientVariationId = unresolved ? null : resolved

        if (ingredientVariationId === null) {
          const nullKey = `${item.id}:${r.ingredientId}`
          const claimedBy = claimedNullRecipeKeys.get(nullKey)
          if (claimedBy && claimedBy !== r.id) {
            console.warn(
              `⚠️ Skipping recipe ${r.id} for item ${item.id}: another recipe (${claimedBy}) in this batch already claims ingredient ${r.ingredientId} with no variation pin — would violate the local unique index`
            )
            continue
          }
          claimedNullRecipeKeys.set(nullKey, r.id)
        }

        const existingRecipe = db.get(
          `SELECT id FROM item_recipe WHERE itemId = ? AND ingredientId = ? AND ingredientVariationId IS ? LIMIT 1`,
          [item.id, r.ingredientId, ingredientVariationId]
        )

        // An unresolved pin must never silently steal an unrelated existing
        // no-pin recipe's row — only reuse it when it's genuinely this same
        // recipe id being re-synced.
        if (unresolved && existingRecipe && existingRecipe.id !== r.id) {
          console.warn(
            `⚠️ Skipping recipe ${r.id} for item ${item.id}: ingredient variation ${r.ingredientVariationId} not yet local, and a different no-pin recipe already exists for ingredient ${r.ingredientId}`
          )
          continue
        }

        recipes.push({
          ...r,
          id: existingRecipe?.id ?? r.id,
          itemId: item.id,
          ingredientVariationId
        })
      }

      for (const im of item.modifiers || []) {
        const { modifier, ...imFlat } = im
        let resolvedModId = imFlat.modifierId

        if (modifier) {
          const existingMod = db.get(`SELECT id FROM modifier WHERE name = ? LIMIT 1`, [
            modifier.name
          ])
          resolvedModId = existingMod?.id ?? modifier.id
          // An extra comes inside every product that uses it: the newest copy counts.
          const other = modifierMap.get(resolvedModId)
          if (!other || Number(modifier.version ?? 1) > Number(other.version ?? 1)) {
            modifierMap.set(resolvedModId, { ...modifier, id: resolvedModId })
          }
        }

        const existingIm = db.get(
          `SELECT id FROM item_modifier WHERE itemId = ? AND modifierId = ? LIMIT 1`,
          [item.id, resolvedModId]
        )
        itemModifiers.push({
          ...imFlat,
          id: existingIm?.id ?? imFlat.id,
          itemId: item.id,
          modifierId: resolvedModId
        })
      }
    }

    if (modifierMap.size) {
      writeRowsToSQLite('modifier', withUnsentPhotos('modifier', [...modifierMap.values()]))
    }
    if (itemModifiers.length) {
      writeRowsToSQLite('item_modifier', itemModifiers, {
        outboxTables: ['item'],
        payloadIdColumn: 'itemId'
      })
    }
    if (recipes.length) {
      writeRowsToSQLite('item_recipe', recipes, {
        outboxTables: ['item'],
        payloadIdColumn: 'itemId'
      })
    }
  }
}
