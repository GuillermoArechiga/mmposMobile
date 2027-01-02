// COPY of mmPosApp/src/main/db/services/print.service.js (npm run engine). Do not edit here.
import { db } from '../../../../platform/database.js'
import { DeviceService } from './device.service.js'
import { DESIGN_DEFAULTS, designParts, isDefaultFooter } from './ticketDefaults.js'
import { normalizeTicketLocale } from './print/words.js'
import { getBusinessProfile } from './print/profiles.js'
import { kitchenPrinting } from './print/kitchenPrinting.js'
import { kitchenLayout } from './print/kitchenLayout.js'
import { customerPrinting } from './print/customerPrinting.js'
import { customerLayout } from './print/customerLayout.js'
import { shiftPrinting } from './print/shiftPrinting.js'
import { shiftLayout } from './print/shiftLayout.js'
import { inventoryPrinting } from './print/inventoryPrinting.js'
import { ticketPreview } from './print/ticketPreview.js'
import { printerConnection } from './print/printerConnection.js'

// Used beside the service: the look of the tickets, and how many come out (the phone app prints with it too).
export { getTicketStyle, saveTicketStyle } from './print/profiles.js'
export { withCopies } from './print/escpos.js'

export class PrintService {
  _migrated = false

  _ensureMigrations() {
    if (this._migrated) return
    this._migrated = true
    try {
      if (!db.get(`SELECT 1 FROM pragma_table_info('item') WHERE name = 'printerId'`)) {
        db.run(`ALTER TABLE item ADD COLUMN printerId TEXT`)
        console.log('[PrintService] ✅ Added item.printerId column')
      }
    } catch (err) {
      console.warn('[PrintService] Migration warning (printerId):', err.message)
    }
    try {
      if (!db.get(`SELECT 1 FROM pragma_table_info('order_item') WHERE name = 'sentQuantity'`)) {
        db.run(`ALTER TABLE order_item ADD COLUMN sentQuantity INTEGER NOT NULL DEFAULT 0`)
        console.log('[PrintService] ✅ Added order_item.sentQuantity column')
      }
    } catch (err) {
      console.warn('[PrintService] Migration warning (sentQuantity):', err.message)
    }
    try {
      if (!db.get(`SELECT 1 FROM pragma_table_info('printer') WHERE name = 'systemName'`)) {
        db.run(`ALTER TABLE printer ADD COLUMN systemName TEXT`)
        console.log('[PrintService] ✅ Added printer.systemName column')
      }
    } catch (err) {
      console.warn('[PrintService] Migration warning (systemName):', err.message)
    }
  }

  /** The receipt printer this device prints customer tickets on, or null. */
  _resolveReceiptPrinter() {
    return (
      db.get(
        `SELECT * FROM printer WHERE type = 'receipt' AND isActive = 1 AND deletedAt IS NULL ORDER BY isDefault DESC, createdAt DESC LIMIT 1`
      ) ||
      db.get(
        `SELECT * FROM printer WHERE isActive = 1 AND deletedAt IS NULL ORDER BY isDefault DESC, createdAt DESC LIMIT 1`
      ) ||
      null
    )
  }

  // Business language for tickets built without a customer-ticket data load.
  _ticketLocale() {
    try {
      return normalizeTicketLocale(getBusinessProfile()?.language)
    } catch {
      return 'en'
    }
  }

  // Falls back to the device's own configured posType — printing must always
  // reflect what THIS device actually is, never a value passed in from
  // elsewhere, so callers never need (or get) to override it.
  _getPosType() {
    try {
      return String(new DeviceService().getSelf()?.posType ?? 'RETAIL').toUpperCase()
    } catch {
      return 'RETAIL'
    }
  }

  _loadDesign(kind, posType = this._getPosType()) {
    const id = `${kind}__${posType}`
    const row =
      db.get(`SELECT * FROM ticket_design WHERE id = ?`, [id]) ??
      db.get(`SELECT * FROM ticket_design WHERE id = ?`, [kind])
    const defaults = DESIGN_DEFAULTS[kind] ?? DESIGN_DEFAULTS.kitchen
    // Retail orders never have a table, regardless of what a legacy/stale
    // row says — this can't be a per-business preference the way the other
    // toggles are, so it's forced off here rather than trusted from storage.
    const isRetail = posType === 'RETAIL'
    if (!row) return { ...defaults, showTableName: isRetail ? false : defaults.showTableName }
    return {
      ...defaults,
      ...row,
      ...designParts(row),
      showTableName: isRetail ? false : Boolean(row.showTableName),
      // A report has no "thank you": that stock greeting can only have been
      // seeded from the receipt's defaults, so it is never printed here.
      ...(kind === 'shift_close' && isDefaultFooter(row.footerText) ? { footerText: '' } : {})
    }
  }

  /** The extras of these order lines: Map of line id → [{ action, price, name }]. */
  _modifiersByOrderItem(ids) {
    if (!ids.length) return new Map()
    return Map.groupBy(
      db.all(
        `SELECT oim.orderItemId, oim.action, oim.price, m.name
         FROM order_item_modifier oim
         LEFT JOIN modifier m ON m.id = oim.modifierId
         WHERE oim.orderItemId IN (${ids.map(() => '?').join(',')})
           AND oim.deletedAt IS NULL
         ORDER BY oim.createdAt ASC`,
        ids
      ),
      (modifier) => modifier.orderItemId
    )
  }
}

Object.assign(
  PrintService.prototype,
  kitchenPrinting,
  kitchenLayout,
  customerPrinting,
  customerLayout,
  shiftPrinting,
  shiftLayout,
  inventoryPrinting,
  ticketPreview,
  printerConnection
)
