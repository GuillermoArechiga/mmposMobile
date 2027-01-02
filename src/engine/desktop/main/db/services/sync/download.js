// COPY of mmPosApp/src/main/db/services/sync/download.js (npm run engine). Do not edit here.
import { db } from '../../../../../platform/database.js'
import { catalogDownloaded, withUnsentPhotos } from '../photo.service.js'
import { backfillItemProductTypes } from '../serviceUtils.js'
import {
  applyRemoteCancellations,
  reconcileOutboxAfterDownload,
  writeRowsToSQLite,
  withoutForeignKeys
} from './localRows.js'
import { adoptServerStockIds, recomputeQuantitiesFromLedger } from './stockFromLedger.js'
import { mergeAliasedRows } from './aliasedRows.js'
import { reconcileDownloadedUsers, pruneUsersMissingFromFullDownload } from './downloadedUsers.js'
import { getLastPull, setLastPull, assertValidTable } from './tables.js'
import { toLocalRow, ownDeviceRow } from './serverRows.js'
import { connectionError } from './connectionError.js'
import { writeOrderLines, writeCashSessions, writeItemParts } from './nestedRows.js'

/** Bringing what changed on the server. */
export const syncDownload = {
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
      throw connectionError(err, `Download [${config.key}]`)
    }

    // Before the rows: the server's row may have the same name as ours, under its own id.
    mergeAliasedRows(res?.aliases)

    let rowsRaw = res?.data?.[config.remote] ?? res?.data?.[config.local] ?? []

    if (config.local === 'device') rowsRaw = ownDeviceRow(rowsRaw)

    if (!rowsRaw.length) {
      if (config.local === 'user' && !since) {
        withoutForeignKeys(() => pruneUsersMissingFromFullDownload([]))
      }
      if (res?.serverTime) setLastPull(config, res.serverTime)
      return
    }

    const rows = rowsRaw.map((row) => toLocalRow(config.local, row))

    // Disable FK constraints for the bulk write — downloaded data is authoritative from
    // the server so referential integrity is already guaranteed there. Individual
    // sync.table() calls may run before all referenced tables are present locally.
    withoutForeignKeys(() => {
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
          writeItemParts(rowsRaw)
          // The variations the type is inferred from have only just been written,
          // so this must run after them. Fixes rows that came down with no type.
          backfillItemProductTypes()
        }
        if (config.local === 'shift') writeCashSessions(rowsRaw)
        if (config.local === 'order') writeOrderLines(rowsRaw)

        reconcileOutboxAfterDownload(config.local, writableRows)
      })

      writeBatch()
    })

    if (res?.serverTime) setLastPull(config, res.serverTime)
    if (config.local === 'item') catalogDownloaded()
  }
}
