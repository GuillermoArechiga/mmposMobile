// COPY of mmPosApp/src/main/db/services/sync.service.js (npm run engine). Do not edit here.
import { db } from '../../../../platform/database.js'
import { FLUSH_TABLES } from '../../../shared/syncTables.js'
import { assertValidTable } from './sync/tables.js'
import { isSyncServerUnavailable } from './sync/connectionError.js'
import { withoutForeignKeys } from './sync/localRows.js'
import { warnings } from './sync/state.js'
import { syncUpload } from './sync/upload.js'
import { syncDownload } from './sync/download.js'

// Guard against concurrent syncs for the same table
const syncingTables = new Set()
const SYNC_BUSY = 'BUSY'

export const SyncService = {
  ...syncUpload,
  ...syncDownload,

  takeWarnings() {
    return warnings.splice(0)
  },

  flushBusinessData() {
    withoutForeignKeys(() => {
      for (const table of FLUSH_TABLES) db.run(`DELETE FROM "${table}"`)
      db.run('DELETE FROM sync_metadata')
    })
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
  }
}
