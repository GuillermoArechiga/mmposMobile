// COPY of mmPosApp/src/main/db/services/databaseMaintenance.service.js (npm run engine). Do not edit here.
import { db } from '../../../../platform/database.js'
import { ensureCoreTables } from './maintenance/coreTables.js'
import { tableExists } from './maintenance/tables.js'
import {
  addColumnsAfterSchema,
  addColumnsBeforeSchema,
  addLocationColumns,
  addPhotoColumns,
  addProductColumns,
  clearPlainPins,
  moveLanguageToBusiness
} from './maintenance/newColumns.js'
import {
  allowBillingOrders,
  allowKitchenRoles,
  allowRepeatedNames,
  allowUsersWithoutEmail,
  keepStockPerVariation,
  rebuildPrinters,
  dropOldRecipes,
  repairOrderReferences
} from './maintenance/rebuilds.js'
import {
  giveEveryTableAnArea,
  repairAreaReferences,
  restoreWipedTableAreas,
  turnTextAreasIntoAreas,
  uploadLocalOnlyAreas
} from './maintenance/areas.js'
import { repairShiftCashSessions, reuploadClosedCashSessions } from './maintenance/shifts.js'
import { letStockBeAddedAgain, reconcileInventoryLedger } from './maintenance/stock.js'
import { downloadAgainWhatWasIncomplete } from './maintenance/downloadsAgain.js'

/** What schema.sql already counts on, in databases older than it. */
function prepareForSchema() {
  addLocationColumns()
  if (!tableExists('user')) return
  addColumnsBeforeSchema()
  allowRepeatedNames()
  dropOldRecipes()
  keepStockPerVariation()
}

/**
 * Brings the database of any earlier version of the app up to date, on every start. Everything here checks first if it
 * is needed, so a database that is already up to date is left as it is.
 */
export const DatabaseMaintenanceService = {
  ensureCoreTables,

  executeSchemaStatements(schemaSql) {
    prepareForSchema()

    const statements = schemaSql
      .split(';')
      .map((statement) => statement.trim())
      .filter(Boolean)

    for (const statement of statements) {
      try {
        db.exec(`${statement};`)
      } catch (err) {
        console.error('❌ Schema failed:', statement)
        throw err
      }
    }

    db.exec('PRAGMA optimize')
  },

  /** The order matters: each step counts on the columns and tables of the ones before it. */
  runMigrations() {
    allowUsersWithoutEmail()
    addColumnsAfterSchema()
    moveLanguageToBusiness()
    clearPlainPins()
    addProductColumns()
    letStockBeAddedAgain()

    turnTextAreasIntoAreas()
    // Before "Main" quietly (and without syncing) takes the tables that lost their area.
    uploadLocalOnlyAreas()
    restoreWipedTableAreas()
    giveEveryTableAnArea()

    addPhotoColumns()
    allowKitchenRoles()
    repairAreaReferences()
    repairShiftCashSessions()
    repairOrderReferences()
    allowBillingOrders()
    rebuildPrinters()
    reconcileInventoryLedger()
    reuploadClosedCashSessions()
    downloadAgainWhatWasIncomplete()
  },

  /** Tables that earlier versions had and nothing uses now. */
  cleanupLegacySchemaArtifacts() {
    for (const table of ['item_variation_modifier']) {
      if (!tableExists(table)) continue
      db.run(`DROP TABLE "${table}"`)
      console.warn(`⚠️ Dropped legacy table not used by current schema: ${table}`)
    }
  }
}
