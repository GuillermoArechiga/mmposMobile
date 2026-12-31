// COPY of mmPosApp/src/main/lib/photos/photoManager.js (npm run engine). Do not edit here.
/**
 * The photos of a main till: keeps the picture somebody picks (also offline), uploads it, downloads the small photos
 * the menu needs and cleans up what nothing uses. All in the background: selling and product sync never wait for it.
 *
 * Files, by photo id: `<id>.original` as it was picked here, `<id>.thumb.webp` and `<id>.full.webp` as the server
 * made them. Until the server has made them, the original is shown in their place.
 *
 * The phone runs a copy of this file; what differs there is photoStore.js (files) and photoApi.js (server).
 */
import { ConfigService } from '../../db/services/config.service.js'
import { newId } from '../../db/services/serviceUtils.js'
import { db } from '../../../../platform/database.js'
import {
  giveUpPhotoUpload,
  isCatalogDownloaded,
  notUploadedIds,
  onCatalogDownloaded,
  photoIdsInUse,
  queuePhotoUpload,
  removePhotoUpload,
  retryPhotoUploadLater,
  waitingUploads
} from '../../db/services/photo.service.js'
import {
  PHOTO_MAX_BYTES,
  PHOTO_SIZES,
  isPhotoId,
  photoType,
  toPhotoBytes
} from '../../../shared/photo.js'
import { photoApi } from '../../../../platform/photoApi.js'
import { photoStore } from '../../../../platform/photoStore.js'

const FIRST_RUN_MS = 5_000
const RUN_EVERY_MS = 60_000
const STATUS_EVERY_MS = 5 * 60_000
const DAY_MS = 24 * 60 * 60_000
const DOWNLOADS_AT_ONCE = 3
const DOWNLOAD_WAIT_BASE_MS = 60_000
const DOWNLOAD_WAIT_MAX_MS = 30 * 60_000
const DISK_FULL_WAIT_MS = 10 * 60_000

/** The only answers after which sending the same picture again is useless: not valid, its id is taken, too large. */
const GIVE_UP = [400, 409, 413]
const ENABLED_KEY = 'photos_enabled'
const DISK_FULL = 'PHOTO_DISK_FULL'

const originalName = (photoId) => `${photoId}.original`
const sizeName = (photoId, size) => `${photoId}.${size}.webp`
const OUR_FILE = /^([0-9a-f-]{36})\.(original|thumb\.webp|full\.webp)(\..+\.part)?$/

let timers = []
let running = null
let runAgain = false
let sending = null
let statusCheckedAt = 0
let cleanedAt = 0
let diskFullUntil = 0
// Goes up on logout: work that started before it must not leave a file behind.
let generation = 0
const downloadWaits = new Map() // photoId → { failures, until }
const fullDownloads = new Map() // photoId → promise
const writing = new Set() // promises
const listeners = new Set()

/** Every file goes through here, so that logout can wait for the ones half done. */
function writeFile(name, bytes) {
  const write = photoStore.write(name, bytes).finally(() => writing.delete(write))
  writing.add(write)
  return write
}

// ── Events ───────────────────────────────────────────────────────────────────

/** Told `photoId` when a photo that was missing can now be shown. Returns how to stop. */
export function onPhotoAvailable(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function announcePhoto(photoId) {
  for (const listener of listeners) {
    try {
      listener(photoId)
    } catch (err) {
      console.warn('Photo listener failed:', err?.message)
    }
  }
}

// ── Does the server take photos? ─────────────────────────────────────────────

const setEnabled = (enabled) => {
  statusCheckedAt = Date.now()
  ConfigService.set(ENABLED_KEY, enabled ? '1' : '0')
}

async function checkStatus() {
  if (Date.now() - statusCheckedAt < STATUS_EVERY_MS) return
  setEnabled(await photoApi.isEnabled())
}

/** The last answer known. It only waits for the server the very first time. */
export async function photosEnabled() {
  if (ConfigService.get(ENABLED_KEY) === null) await checkStatus().catch(() => {})
  return ConfigService.get(ENABLED_KEY) === '1'
}

// ── Saving and reading ───────────────────────────────────────────────────────

function currentBusinessId() {
  const user = ConfigService.getSession()?.user
  return (
    user?.businessId ??
    user?.business?.id ??
    db.get(`SELECT id FROM business WHERE deletedAt IS NULL ORDER BY updatedAt DESC LIMIT 1`)?.id ??
    null
  )
}

const isDiskFull = (err) => err?.message === DISK_FULL || err?.code === 'SQLITE_FULL'

/** Keeps a picture on this device and queues its upload: `{ success, photoId }` or `{ success: false, message }`. */
export async function savePhoto(input) {
  const bytes = toPhotoBytes(input?.bytes)
  if (bytes && bytes.length > PHOTO_MAX_BYTES) return { success: false, message: 'PHOTO_TOO_LARGE' }
  if (!photoType(bytes)) return { success: false, message: 'PHOTO_INVALID' }

  const photoId = newId()
  const startedIn = generation
  try {
    await writeFile(originalName(photoId), bytes)
    // Logged out meanwhile: the product it was for is gone too.
    if (startedIn !== generation) return { success: false, message: 'PHOTO_SAVE_FAILED' }
    queuePhotoUpload(photoId, currentBusinessId())
  } catch (err) {
    console.error('❌ Could not save a photo:', err?.message)
    await photoStore.remove(originalName(photoId)).catch(() => {})
    return { success: false, message: isDiskFull(err) ? DISK_FULL : 'PHOTO_SAVE_FAILED' }
  }
  wakePhotos()
  return { success: true, photoId }
}

async function readFile(name) {
  const bytes = await photoStore.read(name)
  if (!bytes) return null
  const type = photoType(bytes)
  if (type) return { bytes, type }
  // Damaged: without it, it is downloaded again.
  await photoStore.remove(name)
  return null
}

/**
 * `{ bytes, type, final }`, or null when this device does not have it. `final` is false for the picture as it was
 * picked, shown until the server's is here. A large photo is fetched when somebody opens it.
 */
export async function readPhoto(photoId, size) {
  if (!isPhotoId(photoId) || !PHOTO_SIZES.includes(size)) return null
  const made = await readFile(sizeName(photoId, size))
  if (made) return { ...made, final: true }
  const original = await readFile(originalName(photoId))
  if (original) return { ...original, final: false }
  return size === 'full' ? downloadFull(photoId) : null
}

/** A picture from the server, or null when it has none (or something that is not a photo answered). */
async function downloadWebp(photoId, size) {
  const bytes = await photoApi.download(photoId, size)
  return bytes && bytes.length <= PHOTO_MAX_BYTES && photoType(bytes) === 'image/webp'
    ? bytes
    : null
}

function downloadFull(photoId) {
  // Only the photos of this till's products, whoever asks.
  if (!photoIdsInUse().includes(photoId)) return null
  if (!fullDownloads.has(photoId)) {
    const startedIn = generation
    const download = downloadWebp(photoId, 'full')
      .then(async (bytes) => {
        if (!bytes || startedIn !== generation) return null
        // No room to keep it is no reason not to show it.
        await writeFile(sizeName(photoId, 'full'), bytes).catch(() => {})
        return { bytes, type: 'image/webp', final: true }
      })
      .catch(() => null)
      .finally(() => fullDownloads.delete(photoId))
    fullDownloads.set(photoId, download)
  }
  return fullDownloads.get(photoId)
}

// ── Uploading ────────────────────────────────────────────────────────────────

async function sendWaiting(leaving) {
  if (ConfigService.get(ENABLED_KEY) !== '1' || !photoApi.canUpload()) return
  const startedIn = generation
  const due = waitingUploads(currentBusinessId(), {
    dueAt: leaving ? null : new Date().toISOString()
  })
  for (const { photoId } of due) {
    const picture = await readFile(originalName(photoId))
    if (startedIn !== generation) return
    if (!picture) {
      console.warn('The file of a photo waiting to be uploaded is gone:', photoId)
      removePhotoUpload(photoId)
      continue
    }
    try {
      await photoApi.upload(photoId, picture.bytes, picture.type)
      removePhotoUpload(photoId)
    } catch (err) {
      const code = err?.message ?? 'UNKNOWN'
      if (GIVE_UP.includes(err?.status)) {
        console.warn(`The server refused photo ${photoId}: ${code}`)
        giveUpPhotoUpload(photoId, code)
        continue
      }
      if (code === 'PHOTOS_DISABLED') setEnabled(false)
      retryPhotoUploadLater(photoId, code, { offline: Boolean(err?.offline) })
      // Whatever it is will most likely stop the others too; they go in the next round, this one after its wait.
      if (!leaving || err?.offline) return
    }
  }
}

/** Sends what is due, or every photo waiting when `leaving` (logout: there is no next round). One at a time. */
export async function sendPhotos({ leaving = false } = {}) {
  if (leaving && sending) await sending.catch(() => {})
  sending ??= sendWaiting(leaving).finally(() => {
    sending = null
  })
  return sending
}

/** Photos that would be lost if this device were wiped now. */
export const countWaitingPhotos = () => waitingUploads(currentBusinessId()).length

// ── Downloading the small photos ─────────────────────────────────────────────

function waitForDownload(photoId) {
  const failures = (downloadWaits.get(photoId)?.failures ?? 0) + 1
  const wait = Math.min(DOWNLOAD_WAIT_BASE_MS * 2 ** (failures - 1), DOWNLOAD_WAIT_MAX_MS)
  downloadWaits.set(photoId, { failures, until: Date.now() + wait })
}

async function downloadMissing() {
  if (Date.now() < diskFullUntil) return
  const startedIn = generation
  const files = new Set((await photoStore.list()).map((file) => file.name))
  // The server cannot have these yet.
  const notUploaded = new Set(notUploadedIds())
  const missing = photoIdsInUse().filter(
    (photoId) =>
      isPhotoId(photoId) &&
      !files.has(sizeName(photoId, 'thumb')) &&
      !notUploaded.has(photoId) &&
      (downloadWaits.get(photoId)?.until ?? 0) <= Date.now()
  )

  let stop = false
  const next = async () => {
    while (missing.length && !stop) {
      const photoId = missing.shift()
      try {
        const bytes = await downloadWebp(photoId, 'thumb')
        if (startedIn !== generation) return
        if (!bytes) {
          waitForDownload(photoId)
          continue
        }
        await writeFile(sizeName(photoId, 'thumb'), bytes)
        downloadWaits.delete(photoId)
        if (!files.has(originalName(photoId))) announcePhoto(photoId)
      } catch (err) {
        stop = true
        waitForDownload(photoId)
        if (isDiskFull(err)) diskFullUntil = Date.now() + DISK_FULL_WAIT_MS
      }
    }
  }
  await Promise.all(Array.from({ length: DOWNLOADS_AT_ONCE }, next))
}

// ── Cleaning ─────────────────────────────────────────────────────────────────

/** Once a day, removes the files nothing uses. A day of grace covers a product form still open. */
async function cleanFiles() {
  if (Date.now() - cleanedAt < DAY_MS || !isCatalogDownloaded()) return
  const files = await photoStore.list()
  // Asked after listing, with nothing in between, so a photo saved meanwhile is not taken for an old one.
  const keep = new Set(photoIdsInUse())
  for (const { photoId } of waitingUploads(currentBusinessId())) keep.add(photoId)
  for (const { name, modifiedAt } of files) {
    const [, photoId, , partial] = OUR_FILE.exec(name) ?? []
    if (!photoId || (keep.has(photoId) && !partial) || Date.now() - modifiedAt < DAY_MS) continue
    await photoStore.remove(name)
    if (!partial) removePhotoUpload(photoId)
  }
  cleanedAt = Date.now()
}

// ── The background round ─────────────────────────────────────────────────────

// A linked computer has no products of its own: it asks its main (see stationPhotos.js).
const hasOwnProducts = () => ConfigService.get('device_role') !== 'terminal'

async function worked(step) {
  try {
    await step()
    return true
  } catch (err) {
    if (err?.code !== 'SYNC_SERVER_UNAVAILABLE') console.warn('Photos:', err?.message)
    return false
  }
}

async function round() {
  if (!hasOwnProducts()) return
  // Without the server there is nothing to send to or download from.
  if (await worked(checkStatus)) {
    await worked(() => sendPhotos())
    await worked(downloadMissing)
  }
  await worked(cleanFiles)
}

/** Runs a round now; one at a time, and once more if something arrived during it. */
export function wakePhotos() {
  if (running) {
    runAgain = true
    return running
  }
  running = round().finally(() => {
    running = null
    if (!runAgain) return null
    runAgain = false
    return wakePhotos()
  })
  return running
}

export function startPhotos() {
  stopPhotos()
  onCatalogDownloaded(wakePhotos)
  timers = [setTimeout(wakePhotos, FIRST_RUN_MS), setInterval(wakePhotos, RUN_EVERY_MS)]
}

export function stopPhotos() {
  onCatalogDownloaded(null)
  timers.forEach((timer) => clearTimeout(timer))
  timers = []
}

/** Logout: the next business must find nothing. The tables are emptied with the rest (shared/syncTables.js). */
export async function forgetPhotos() {
  generation += 1
  statusCheckedAt = cleanedAt = 0
  downloadWaits.clear()
  // One still being written would bring the folder back after it is deleted.
  await Promise.allSettled([...writing])
  await photoStore
    .removeAll()
    .catch((err) => console.warn('Could not delete the photos:', err?.message))
}

export function __resetPhotosForTest() {
  stopPhotos()
  generation += 1
  runAgain = false
  statusCheckedAt = cleanedAt = diskFullUntil = 0
  downloadWaits.clear()
  listeners.clear()
}
