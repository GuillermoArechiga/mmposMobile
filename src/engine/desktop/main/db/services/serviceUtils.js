// COPY of mmPosApp/src/main/db/services/serviceUtils.js (npm run engine). Do not edit here.
import { db } from '../../../../platform/database.js'
import crypto from '../../../../platform/crypto.js'

export function now() {
  return new Date().toISOString()
}

export function toDbBool(value, fallback = 1) {
  if (value === undefined || value === null) return fallback
  return value ? 1 : 0
}

export function nextVersion(v) {
  return Number(v ?? 1) + 1
}

// Settles productType (and the inventoryMode derived from it) for every item
// that has none yet, from what the item is today. Idempotent and only ever
// touches NULL rows, so a user's explicit SINGLE/VARIATION choice is never
// overwritten. Runs at startup (migration) and after each item download, because
// a row from a backend/device that predates the column arrives with no type.
// Deliberately writes no version bump or outbox row: it is a pure function of
// data both sides already hold, so every device converges on the same answer.
export function backfillItemProductTypes() {
  const settled = db.run(
    `UPDATE item
        SET productType = CASE
          WHEN EXISTS (
            SELECT 1 FROM item_variation iv
            WHERE iv.itemId = item.id AND iv.isActive = 1 AND iv.deletedAt IS NULL
          ) THEN 'VARIATION' ELSE 'SINGLE' END,
            inventoryMode = CASE
          WHEN EXISTS (
            SELECT 1 FROM item_variation iv
            WHERE iv.itemId = item.id AND iv.isActive = 1 AND iv.deletedAt IS NULL
          ) THEN 'VARIATION' ELSE 'ITEM' END
      WHERE productType IS NULL`
  )

  // inventoryMode is derived from productType. A row that came down from a
  // device or backend that only knew inventoryMode can disagree with the type
  // (a SINGLE item that an older device flipped to VARIATION mode), which would
  // send sales to a stock row the type says is unused — so realign it.
  const aligned = db.run(
    `UPDATE item
        SET inventoryMode = CASE productType WHEN 'VARIATION' THEN 'VARIATION' ELSE 'ITEM' END
      WHERE productType IS NOT NULL
        AND inventoryMode != CASE productType WHEN 'VARIATION' THEN 'VARIATION' ELSE 'ITEM' END`
  )

  return { changes: (settled?.changes ?? 0) + (aligned?.changes ?? 0) }
}

export function newId() {
  return crypto.randomUUID()
}

// Reads the still-unsent payload occupying an outbox slot, or null when the
// slot is free / holds something that can't be merged.
function readPendingPayload(outboxId) {
  const row = db.get(`SELECT payload FROM outbox WHERE id = ? AND processedAt IS NULL LIMIT 1`, [
    outboxId
  ])
  if (!row?.payload) return null

  try {
    const parsed = JSON.parse(row.payload)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null
    return parsed
  } catch {
    // Unparseable pending payload can't be merged — let the new one replace it.
    return null
  }
}

// Outbox ids currently on the wire to the backend (see markOutboxInFlight/
// clearOutboxInFlight, called from sync.service.js's upload()). A CREATE row
// in this set has already been sent and its outcome is unknown — cancelling
// it locally while the request could still succeed server-side would create
// a "ghost" record the backend has but the outbox never tells it to delete.
//
// Refcounted rather than a plain Set: upload() now serializes concurrent
// uploads of the SAME table (see uploadingTables there), but this stays
// refcount-safe as defense in depth against any other path that could mark
// the same id in-flight twice — a plain Set would have the second call's
// "clear" wipe out the first call's still-in-flight marker.
const inFlightOutboxRefcounts = new Map()

export function markOutboxInFlight(ids = []) {
  for (const id of ids) {
    inFlightOutboxRefcounts.set(id, (inFlightOutboxRefcounts.get(id) ?? 0) + 1)
  }
}

export function clearOutboxInFlight(ids = []) {
  for (const id of ids) {
    const count = inFlightOutboxRefcounts.get(id) ?? 0
    if (count <= 1) inFlightOutboxRefcounts.delete(id)
    else inFlightOutboxRefcounts.set(id, count - 1)
  }
}

// Drops a still-unsent CREATE (and any update slot) for this record.
// Returns true when something was cancelled, meaning the record never existed
// server-side and no DELETE needs to be queued for it.
function cancelPendingCreate(table, recordId) {
  const pendingCreate = db.get(
    `SELECT id FROM outbox
     WHERE tableName = ?
       AND action = 'CREATE'
       AND processedAt IS NULL
       AND json_valid(payload)
       AND json_extract(payload, '$.id') = ?
     LIMIT 1`,
    [table, recordId]
  )
  if (!pendingCreate) return false

  // The CREATE is mid-flight: its outcome isn't known yet, so it can't be
  // safely cancelled — if the request already succeeded, doing so would
  // leave the record permanently orphaned server-side. Fall through to a
  // normal DELETE instead, which is always safe (a no-op if the CREATE
  // ultimately failed, a real delete if it succeeded).
  if (inFlightOutboxRefcounts.has(pendingCreate.id)) return false

  db.run(`DELETE FROM outbox WHERE id = ? AND processedAt IS NULL`, [pendingCreate.id])
  db.run(`DELETE FROM outbox WHERE id = ? AND processedAt IS NULL`, [`${table}:${recordId}`])
  return true
}

// Cancels any still-pending CREATE outbox rows in `tables` whose payload
// references `parentId` via `parentIdColumn`. Only correct to call once the
// PARENT's own CREATE has just been cancelled too (see addToOutbox's DELETE
// branch) — that's the only time we know the parent never reached the
// backend, so every child CREATE referencing it is guaranteed to fail with a
// dangling FK rather than being a legitimate independent operation against a
// row that genuinely exists server-side.
export function cancelPendingChildCreates(tables, parentIdColumn, parentId) {
  for (const table of tables) {
    const rows = db.all(
      `SELECT id FROM outbox
       WHERE tableName = ?
         AND action = 'CREATE'
         AND processedAt IS NULL
         AND json_valid(payload)
         AND json_extract(payload, '$.' || ?) = ?`,
      [table, parentIdColumn, parentId]
    )
    for (const row of rows) {
      db.run(`DELETE FROM outbox WHERE id = ? AND processedAt IS NULL`, [row.id])
    }
  }
}

// slotKey overrides the deterministic slot ID so credential updates get their
// own outbox slot and never overwrite (or get overwritten by) the general
// user-field update slot for the same record.
//
// Returns true when a DELETE was resolved by cancelling a still-pending
// CREATE for the same record (nothing was ever sent, so callers know the
// record — and by extension any of its children queued separately — never
// reached the backend; see cancelPendingChildCreates). Returns false/undefined
// otherwise.
export function addToOutbox(table, action, payload, { slotKey } = {}) {
  const recordId = payload?.id
  const isSlotted = Boolean(slotKey) || (action === 'UPDATE' && Boolean(recordId))
  const outboxId = slotKey ?? (isSlotted ? `${table}:${recordId}` : newId())

  // Creating and then deleting a record before its CREATE ever reached the
  // backend must net out to nothing: cancel the queued CREATE (plus any
  // update slot for the same record) instead of sending a DELETE for an id
  // the server has never seen.
  if (action === 'DELETE' && recordId && cancelPendingCreate(table, recordId)) return true

  let finalPayload = payload

  // A slot can already hold an unsent UPDATE for this same record. Merge the
  // new payload's own keys over the pending one instead of replacing the row
  // wholesale — otherwise a narrow update (e.g. an item's debounced name/cost
  // autosave) silently drops keys only the pending payload carried (e.g.
  // variations/modifiers/recipes queued by applyChange). Keys the new payload
  // does set — including explicitly clearing one with [] or null — still win.
  if (isSlotted) {
    const pending = readPendingPayload(outboxId)
    if (pending) finalPayload = { ...pending, ...payload }
  }

  try {
    db.run(
      `INSERT INTO outbox (id, tableName, action, payload, retries, createdAt)
       VALUES (?, ?, ?, ?, 0, ?)
       ON CONFLICT(id) DO UPDATE SET
         payload   = excluded.payload,
         retries   = 0,
         createdAt = excluded.createdAt`,
      [outboxId, table, action, JSON.stringify(finalPayload), now()]
    )
  } catch (err) {
    console.error('❌ OUTBOX INSERT FAILED:', err)
    throw err
  }
}
