// COPY of mmPosApp/src/main/db/services/photo.service.js (npm run engine). Do not edit here.
/**
 * Product photos in the local database: which record shows which photo, which of those choices were made on this
 * till and the server does not have yet (photo_change), and which pictures still have to be uploaded (photo_upload).
 * The files are handled by lib/photos/photoManager.js.
 */
import { db } from '../../../../platform/database.js'
import { now } from './serviceUtils.js'
import { isPhotoId } from '../../../shared/photo.js'

// ── The photoId of a product, variation or extra ─────────────────────────────

/** The photo a save asks for. A missing field leaves the stored one, null removes it, anything invalid is an error. */
export function photoIdFrom(input, storedId = null) {
  const photoId = input?.photoId
  if (photoId === undefined) return storedId ?? null
  if (photoId !== null && !isPhotoId(photoId)) throw new Error('PHOTO_ID_INVALID')
  return photoId
}

/**
 * Remembers that the photo of a record was changed HERE. A till that has just been updated has no photos until it
 * downloads the products again, so its empty photoId says nothing: only a change made here is ever sent.
 */
export function markPhotoChange(table, recordId, photoId) {
  db.run(
    `INSERT INTO photo_change (tableName, recordId, photoId, changedAt) VALUES (?, ?, ?, ?)
     ON CONFLICT(tableName, recordId) DO UPDATE SET photoId = excluded.photoId, changedAt = excluded.changedAt`,
    [table, recordId, photoId, now()]
  )
}

// A variation is stored under the id its name already had in the product (see ItemService#_upsertVariation).
const variationRowId = (itemId, variation) =>
  db.get(`SELECT id FROM item_variation WHERE itemId = ? AND name = ? LIMIT 1`, [
    itemId,
    variation.name ?? null
  ])?.id ?? variation.id

/** Calls `change(table, recordId, record)` for the product and every variation and extra in its payload. */
function mapPhotoRecords(payload, change) {
  const next = { ...change('item', payload.id, payload) }
  if (Array.isArray(payload.variations)) {
    next.variations = payload.variations.map((v) =>
      change('item_variation', variationRowId(payload.id, v), v)
    )
  }
  if (Array.isArray(payload.modifiers)) {
    next.modifiers = payload.modifiers.map((m) =>
      m?.modifier
        ? { ...m, modifier: change('modifier', m.modifierId ?? m.modifier.id, m.modifier) }
        : m
    )
  }
  return next
}

/**
 * A product payload about to be sent: photoId only where it was changed here, with its latest value. Done when
 * sending, not when queuing, so it holds however many queued changes were merged and whatever wrote them.
 */
export function withChangedPhotosOnly(payload) {
  return mapPhotoRecords(payload, (table, recordId, record) => {
    const next = { ...record }
    delete next.photoId
    const change = db.get(
      `SELECT photoId, (SELECT version FROM ${table} WHERE id = recordId) AS version
       FROM photo_change WHERE tableName = ? AND recordId = ? LIMIT 1`,
      [table, recordId ?? null]
    )
    if (!change) return next
    // Saving the photo raised the stored version (see ItemService#_changePhoto): the server ignores an older one.
    const version = Math.max(Number(record.version ?? 1), Number(change.version ?? 1))
    return { ...next, photoId: change.photoId, version }
  })
}

/** The server accepted this payload. A photo changed again meanwhile has another value and is still to be sent. */
export function photoChangesAccepted(payload) {
  mapPhotoRecords(payload, (table, recordId, record) => {
    if (record.photoId !== undefined) {
      db.run(`DELETE FROM photo_change WHERE tableName = ? AND recordId = ? AND photoId IS ?`, [
        table,
        recordId ?? null,
        record.photoId
      ])
    }
    return record
  })
}

// Something that will carry the change is still queued. Without it (the queue was emptied) the server's photo wins,
// as it does for everything else.
function isStillQueued(table, recordId) {
  const productOrExtra =
    table === 'item_variation'
      ? db.get(`SELECT itemId FROM item_variation WHERE id = ?`, [recordId])?.itemId
      : recordId
  return Boolean(
    db.get(
      `SELECT 1 FROM outbox WHERE tableName = 'item' AND processedAt IS NULL AND instr(payload, ?) > 0 LIMIT 1`,
      [productOrExtra ?? recordId]
    )
  )
}

/**
 * Downloaded rows with the photo each must end up with: the server's, except where a change made here is still to be
 * sent, or where the server said nothing (an older one) or something that is not a photo id.
 */
export function withUnsentPhotos(table, rows) {
  const changes = new Map(
    (db.all(`SELECT recordId, photoId FROM photo_change WHERE tableName = ?`, [table]) ?? []).map(
      (change) => [change.recordId, change.photoId]
    )
  )
  return rows.map((row) => {
    const fromServer = row.photoId === null || isPhotoId(row.photoId)
    if (changes.has(row.id)) {
      const photoId = changes.get(row.id)
      const arrived = fromServer && row.photoId === photoId
      if (!arrived && isStillQueued(table, row.id)) return { ...row, photoId }
      db.run(`DELETE FROM photo_change WHERE tableName = ? AND recordId = ?`, [table, row.id])
    }
    if (fromServer) return row
    const stored = db.get(`SELECT photoId FROM "${table}" WHERE id = ? LIMIT 1`, [row.id])
    return { ...row, photoId: stored?.photoId ?? null }
  })
}

/** Two variations became one (the server's id): a photo chosen here for ours goes with it. */
export function movePhotoChange(table, fromId, toId) {
  const change = db.get(`SELECT photoId FROM photo_change WHERE tableName = ? AND recordId = ?`, [
    table,
    fromId
  ])
  if (!change) return
  db.run(`DELETE FROM photo_change WHERE tableName = ? AND recordId = ?`, [table, fromId])
  markPhotoChange(table, toId, change.photoId)
  db.run(`UPDATE "${table}" SET photoId = ? WHERE id = ?`, [change.photoId, toId])
}

/** Every photo the products of this till use, turned off ones included. */
export function photoIdsInUse() {
  return db
    .all(
      `SELECT photoId FROM item WHERE photoId IS NOT NULL AND archivedAt IS NULL
       UNION
       SELECT v.photoId FROM item_variation v JOIN item i ON i.id = v.itemId
        WHERE v.photoId IS NOT NULL AND v.deletedAt IS NULL AND i.archivedAt IS NULL
       UNION
       SELECT photoId FROM modifier WHERE photoId IS NOT NULL AND deletedAt IS NULL`
    )
    .map((row) => row.photoId)
}

/** False while the products are being downloaded from zero: then nothing says which photos are in use. */
export const isCatalogDownloaded = () =>
  Boolean(db.get(`SELECT lastPull FROM sync_metadata WHERE tableName = 'item'`)?.lastPull)

// ── Pictures waiting to be uploaded (this device only, never synced) ─────────

const RETRY_BASE_MS = 30_000
const RETRY_MAX_MS = 60 * 60_000
// Without internet nobody refused the photo: do not make it wait an hour once the connection is back.
const RETRY_MAX_OFFLINE_MS = 5 * 60_000

export function queuePhotoUpload(photoId, businessId) {
  db.run(`INSERT INTO photo_upload (photoId, businessId, createdAt) VALUES (?, ?, ?)`, [
    photoId,
    businessId ?? null,
    now()
  ])
}

// A photo saved for another business (its session ended, or a backup of it was restored) is never sent.
const OF_BUSINESS = `failedAt IS NULL AND (businessId IS NULL OR ? IS NULL OR businessId = ?)`

/** Waiting uploads of this business; with `dueAt`, only those whose wait is over. */
export function waitingUploads(businessId = null, { dueAt = null } = {}) {
  return db.all(
    `SELECT * FROM photo_upload
     WHERE ${OF_BUSINESS} AND (? IS NULL OR nextAttemptAt IS NULL OR nextAttemptAt <= ?)
     ORDER BY COALESCE(nextAttemptAt, createdAt)`,
    [businessId, businessId, dueAt, dueAt]
  )
}

/** Every photo the server may not have from here, given up ones included. */
export const notUploadedIds = () =>
  db.all(`SELECT photoId FROM photo_upload`).map((row) => row.photoId)

export const removePhotoUpload = (photoId) =>
  db.run(`DELETE FROM photo_upload WHERE photoId = ?`, [photoId])

export function retryPhotoUploadLater(
  photoId,
  error,
  { offline = false, nowMs = Date.now() } = {}
) {
  const retries = db.get(`SELECT retries FROM photo_upload WHERE photoId = ?`, [photoId])?.retries
  const wait = Math.min(
    RETRY_BASE_MS * 2 ** Math.min(retries ?? 0, 10),
    offline ? RETRY_MAX_OFFLINE_MS : RETRY_MAX_MS
  )
  db.run(
    `UPDATE photo_upload SET retries = retries + 1, lastError = ?, nextAttemptAt = ? WHERE photoId = ?`,
    [error, new Date(nowMs + wait).toISOString(), photoId]
  )
}

export const giveUpPhotoUpload = (photoId, error) =>
  db.run(`UPDATE photo_upload SET failedAt = ?, lastError = ? WHERE photoId = ?`, [
    now(),
    error,
    photoId
  ])

// ── "The products were just downloaded" ──────────────────────────────────────

let catalogListener = null
export const onCatalogDownloaded = (listener) => {
  catalogListener = listener
}
export const catalogDownloaded = () => catalogListener?.()
