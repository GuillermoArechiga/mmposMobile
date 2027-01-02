// COPY of mmPosApp/src/main/db/services/sync/upload.js (npm run engine). Do not edit here.
import { SYNC_TABLES } from '../../../../shared/syncTables.js'
import { markOutboxInFlight, clearOutboxInFlight } from '../serviceUtils.js'
import {
  queueMissingOrderAuditOutbox,
  nextBatch,
  readBatch,
  forgetAccepted,
  keepRejected
} from './batch.js'
import { assertValidTable } from './tables.js'
import { uploadingTables, warnings } from './state.js'
import { connectionError } from './connectionError.js'

/** Sending what changed here to the server. */
export const syncUpload = {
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
      if (config.local === 'order_audit_log') queueMissingOrderAuditOutbox()

      const batch = nextBatch(config)
      if (!batch.length) return
      console.log(
        `⬆️  Upload [${config.key} → ${config.remote}]: ${batch.length} entr${batch.length === 1 ? 'y' : 'ies'}`
      )
      const { transactions, sent } = readBatch(config, batch)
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
        forgetAccepted(config, res?.processedIds ?? [], sent)
        if (res?.warnings?.length) warnings.push(...res.warnings)
        keepRejected(config, res?.errors ?? [], sent)
      } catch (err) {
        if (err?.message === 'SUBSCRIPTION_REQUIRED') {
          // The sync stops here, so fetch why now: it is what closes the till.
          await this.download({ table: 'subscription', token, restRequest }).catch((e) =>
            console.warn('Could not download the subscription:', e?.message)
          )
          throw new Error('SUBSCRIPTION_REQUIRED')
        }
        throw connectionError(err, `Upload [${config.key}]`)
      } finally {
        clearOutboxInFlight(batchIds)
      }
    } finally {
      uploadingTables.delete(config.key)
    }
  }
}
