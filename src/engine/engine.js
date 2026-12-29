/**
 * A main POS's own database and rules: the desktop's engine (./desktop) prepared the way its main process does it.
 * Everything here is synchronous SQLite except what talks to the server.
 */
import { platform, setPlatform } from './platform/platform.js'
import { db } from './platform/database.js'
import { restRequest } from './platform/restClient.js'
import { endStaffSession } from './pos.js'
import { stopHosting } from './hosting.js'
import { forgetPrintProblems } from './platform/print.js'
import { countWaitingPhotos, sendPhotos, stopPhotos } from './photos.js'
import schemaSql from './desktop/schema.js'
import { SYNC_TABLES } from './desktop/shared/syncTables.js'
import { ConfigService } from './desktop/main/db/services/config.service.js'
import { DatabaseMaintenanceService } from './desktop/main/db/services/databaseMaintenance.service.js'
import { DeviceService } from './desktop/main/db/services/device.service.js'
import { OrderService } from './desktop/main/db/services/order.service.js'
import { OutboxService } from './desktop/main/db/services/outbox.service.js'
import { ShiftService } from './desktop/main/db/services/shift.service.js'
import { SubscriptionService } from './desktop/main/db/services/subscription.service.js'
import { SyncService } from './desktop/main/db/services/sync.service.js'

const DOWNLOADED_KEY = 'mobile_first_download_done'
/** Tables whose old rows only matter to reports, which the admin reads from the cloud. */
const HISTORY_TABLES = ['order', 'order_audit_log']
export const HISTORY_DAYS = 90
const DAY_MS = 24 * 60 * 60 * 1000
/** A slow connection must not hold whoever is leaving for long (desktop sync.ipc.js). */
const SEND_PHOTOS_MS = 30_000

/** Reasons that stop a whole pass: every other table would fail the same way (desktop syncService.js). */
const GLOBAL_REASONS = ['SYNC_SERVER_UNAVAILABLE', 'SESSION_EXPIRED', 'NO_TOKEN', 'SUBSCRIPTION_REQUIRED', 'APP_UPDATE_REQUIRED']

const deviceService = new DeviceService()
const subscriptionService = new SubscriptionService()

/** Why selling is closed, by the desktop's rules. Without the subscription's data ('UNKNOWN') it stays open. */
function subscriptionEnded(businessId) {
  const { isActive, status } = subscriptionService.computeStatus(businessId)
  if (isActive || status === 'UNKNOWN') return null
  return status === 'CANCELED' ? 'canceled' : 'expired'
}

function globalReason(err) {
  const message = String(err?.message ?? err)
  if (message.includes('Cannot reach sync server')) return 'SYNC_SERVER_UNAVAILABLE'
  return GLOBAL_REASONS.includes(message) ? message : null
}

function isDownloaded() {
  return ConfigService.get(DOWNLOADED_KEY) === '1'
}

/** Opens the location's database: creates or updates its tables and this device's own row. */
export function openEngine({ deviceIdentifier, ...platformParts }) {
  setPlatform(platformParts)
  db.exec('PRAGMA foreign_keys = ON')
  DatabaseMaintenanceService.ensureCoreTables()
  DatabaseMaintenanceService.executeSchemaStatements(schemaSql)
  DatabaseMaintenanceService.runMigrations()
  DatabaseMaintenanceService.cleanupLegacySchemaArtifacts()
  deviceService.ensureSelf(deviceIdentifier)
  // The app's connection renews its own session: the engine only checks that there is one.
  ConfigService.setAccessToken('app-session')
  if (!isDownloaded()) startHistoryRecently()
}

/** The server sends everything changed after a table's cursor: the history ones start a while ago, not at the beginning. */
function startHistoryRecently() {
  const since = new Date(Date.now() - HISTORY_DAYS * DAY_MS).toISOString()
  for (const table of HISTORY_TABLES) {
    db.run(`INSERT INTO sync_metadata (tableName, lastPull) VALUES (?, ?) ON CONFLICT(tableName) DO NOTHING`, [table, since])
  }
}

export function closeEngine() {
  stopHosting()
  stopPhotos()
  endStaffSession()
  forgetPrintProblems()
  setPlatform(null)
}

/**
 * Sends and fetches every table in order. Resolves with the tables that failed for a reason of their own; throws an
 * Error whose message is one of GLOBAL_REASONS when the whole pass cannot go on.
 */
export async function syncAll({ onTable } = {}) {
  const running = platform()
  const failed = []
  for (const [index, table] of SYNC_TABLES.entries()) {
    if (platform() !== running) throw new Error('The engine is not open')
    onTable?.(index, SYNC_TABLES.length)
    try {
      // The session lives in the app's connection: the engine only wants to know there is one.
      await SyncService.syncTable({ table, token: 'app-session', restRequest })
    } catch (err) {
      const reason = globalReason(err)
      if (reason) throw new Error(reason)
      failed.push(table)
    }
  }
  if (failed.length === 0) ConfigService.set(DOWNLOADED_KEY, '1')
  return failed
}

/** What the server saved differently from what this device sent (a SKU or barcode taken), told once. */
export const takeSyncWarnings = () => SyncService.takeWarnings()

/** Changes and photos that only this device has. */
const countUnsent = () => OutboxService.getPendingCount() + countWaitingPhotos()

async function sendWaitingPhotos() {
  let timer
  const enough = new Promise((resolve) => (timer = setTimeout(resolve, SEND_PHOTOS_MS)))
  await Promise.race([sendPhotos({ leaving: true }).catch(() => {}), enough])
  clearTimeout(timer)
}

/** Sends what is waiting, photos included, then says how many changes are still only on this device. */
export async function uploadPending() {
  for (const table of SYNC_TABLES) {
    try {
      await SyncService.upload({ table, token: 'app-session', restRequest })
    } catch (err) {
      if (globalReason(err)) break
    }
  }
  await sendWaitingPhotos()
  return countUnsent()
}

/**
 * Clears the business's data so that syncAll() brings it whole again (the desktop's sync:flushAndResync). Answers how many
 * changes only this device has: with any, nothing was cleared. Throws one of GLOBAL_REASONS when the server cannot be used.
 */
export async function clearForResync() {
  if ((await uploadPending()) > 0) return countUnsent()
  try {
    // Nothing waiting means nothing was sent, so nobody has checked that the server is there: clearing now without
    // internet would leave the till with no products.
    await SyncService.download({ table: SYNC_TABLES[0], token: 'app-session', restRequest })
  } catch (err) {
    throw new Error(globalReason(err) ?? 'SYNC_FAILED', { cause: err })
  }
  // A linked device may have sold while the server answered.
  const unsent = countUnsent()
  if (unsent > 0) return unsent
  ConfigService.set(DOWNLOADED_KEY, '')
  SyncService.flushBusinessData()
  startHistoryRecently()
  return 0
}

/** The licence as the dashboard shows it; null while its data has not arrived. */
function subscriptionOf(businessId) {
  const { status, expiresAt, daysLeft, inGracePeriod } = subscriptionService.computeStatus(businessId)
  return status === 'UNKNOWN' ? null : { expiresAt: expiresAt ?? null, daysLeft: daysLeft ?? null, inGracePeriod: Boolean(inGracePeriod) }
}

/** The device row says which location and kind of POS this is; the engine's services read it. */
export async function bindDevice({ businessId, locationId, posType }) {
  const self = deviceService.getSelf()
  if (self.locationId !== locationId || (businessId && self.businessId !== businessId)) {
    // The server already knows: the claim set it there. Only the local row is behind.
    deviceService.upsert({ ...self, locationId, businessId: businessId ?? self.businessId })
  }
  if (self.posType !== posType) await deviceService.updateSelf({ posType })
}

export function engineStatus() {
  const { pending, blocked } = OutboxService.getStats()
  const count = (sql) => Number(db.get(sql)?.n ?? 0)
  // Whom this device sells for, known without a connection or a session.
  const business = db.get(`SELECT b.id, b.name, b.currency FROM device d JOIN business b ON b.id = d.businessId LIMIT 1`)
  return {
    downloaded: isDownloaded(),
    pending: pending + countWaitingPhotos(),
    blocked,
    items: count(`SELECT COUNT(*) AS n FROM item WHERE deletedAt IS NULL AND isActive = 1`),
    staff: count(`SELECT COUNT(*) AS n FROM "user" WHERE deletedAt IS NULL AND isActive = 1`),
    businessName: business?.name ?? null,
    currency: business?.currency ?? null,
    subscriptionEnded: subscriptionEnded(business?.id),
    subscription: subscriptionOf(business?.id)
  }
}

export const orders = new OrderService()
export const shifts = new ShiftService()
