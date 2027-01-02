// COPY of mmPosApp/src/main/db/services/print/customerPrinting.js (npm run engine). Do not edit here.
import QRCode from '../../../../../platform/desktopOnly.js'
import { db } from '../../../../../platform/database.js'
import {
  getPublicInvoiceForOrder,
  isFacturamaActiveForLocation
} from '../../../lib/facturamaInvoice.js'
import { normalizeTicketLocale } from './words.js'
import { getBusinessProfile, getTicketStyle, getLocationProfile } from './profiles.js'
import { isSystemPrinter } from './escpos.js'

// Only where invoicing is connected. Never throws, never blocks the print for
// long — see facturamaInvoice.js for the timeout/fallback budget.
async function resolveInvoiceForReceipt(order) {
  try {
    const active = await isFacturamaActiveForLocation(order.locationId)
    if (!active) return null

    return await getPublicInvoiceForOrder(order.id)
  } catch {
    return null
  }
}

/** The receipt and the pre-check: their data and which printer they come out of. */
export const customerPrinting = {
  /**
   * Everything a customer ticket ('final' receipt or 'pre_check') needs, read
   * from THIS device's database, as plain JSON. A cashier station fetches it
   * from the main device (print:getCustomerTicketPayload) and prints it on its
   * own printer with printCustomerTicketPayload. Returns null if no order.
   */
  async getCustomerTicketPayload(kind, orderId, options = {}) {
    const data = this._getCustomerTicketData(orderId, options)
    if (!data.order) return null
    const isFinal = kind === 'final'
    const invoice = isFinal ? await resolveInvoiceForReceipt(data.order) : null
    return {
      kind: isFinal ? 'final' : 'pre_check',
      order: data.order,
      items: data.items,
      payments: isFinal ? data.payments : [],
      business: data.business,
      locale: data.locale,
      operator: data.operator,
      location: data.location,
      design: this._loadDesign(isFinal ? 'final' : 'pre_check'),
      invoiceUrl: invoice?.url ?? null,
      invoiceExpiresAt: invoice?.expiresAt ?? null,
      ticketStyle: getTicketStyle()
    }
  },

  /**
   * Prints a payload from getCustomerTicketPayload on this device's receipt
   * printer. Silently no-ops without a payload or printer (the cashier flow
   * must never fail because a ticket could not print).
   */
  async printCustomerTicketPayload(payload, printer = this._resolveReceiptPrinter()) {
    if (!payload?.order || !printer) return
    const { kind } = payload
    const ticket = { ...payload, paperWidth: printer.paperWidth ?? 80 }

    if (isSystemPrinter(printer)) {
      const invoiceQrDataUrl = payload.invoiceUrl
        ? await QRCode.toDataURL(payload.invoiceUrl, { margin: 1, width: 480 }).catch(() => null)
        : null
      const html = this._customerSystemHtml({ ...ticket, invoiceQrDataUrl })
      await this._sendSystem(printer, html, payload.ticketStyle)
    } else {
      await this._send(printer, this._formatCustomerTicket(ticket), payload.ticketStyle)
    }
    const label = kind === 'final' ? 'Receipt' : 'Pre-ticket'
    console.log(`[Print] ✅ ${label} → "${printer.name}" (${printer.connection})`)
  },

  /**
   * Prints a final receipt for a completed order on the default receipt printer.
   * Shows item list, subtotal, tax, and total. Silently no-ops if no printer is configured.
   */
  async printReceipt(orderId, options = {}) {
    try {
      const printer = this._resolveReceiptPrinter()
      if (!printer) return
      const payload = await this.getCustomerTicketPayload('final', orderId, options)
      await this.printCustomerTicketPayload(payload, printer)
    } catch (err) {
      console.error(`[Print] ❌ printReceipt failed:`, err.message)
    }
  },

  /**
   * Prints a pre-ticket (customer-facing bill before payment) for a BILLING-status order.
   * Same format as receipt but headed "PRE-TICKET". Never throws — errors are logged.
   */
  async printPreTicket(orderId, options = {}) {
    try {
      const printer = this._resolveReceiptPrinter()
      if (!printer) return
      const payload = await this.getCustomerTicketPayload('pre_check', orderId, options)
      await this.printCustomerTicketPayload(payload, printer)
    } catch (err) {
      console.error(`[Print] ❌ printPreTicket failed:`, err.message)
    }
  },

  _getCustomerTicketData(orderId, options = {}) {
    const order = db.get(
      `SELECT o.*,
              rt.name AS tableName,
              TRIM(COALESCE(u.name, '') || ' ' || COALESCE(u.lastName, '')) AS userName
       FROM "order" o
       LEFT JOIN restaurant_table rt ON o.tableId = rt.id
       LEFT JOIN "user" u            ON o.userId  = u.id
       WHERE o.id = ?`,
      [orderId]
    )

    if (!order) {
      return { order: null, items: [], payments: [], business: {}, locale: 'en' }
    }

    const items = db.all(
      `SELECT oi.id, oi.quantity, oi.unitPrice, oi.subtotal, oi.total, oi.notes, oi.soldByWeight,
              i.name AS itemName,
              iv.name AS variationName
       FROM order_item oi
       LEFT JOIN item i ON i.id = oi.itemId
       LEFT JOIN item_variation iv ON iv.id = oi.variationId
       WHERE oi.orderId = ? AND oi.isActive = 1 AND oi.deletedAt IS NULL
       ORDER BY oi.createdAt ASC`,
      [orderId]
    )

    const modifiersByItem = this._modifiersByOrderItem(items.map((item) => item.id))

    const payments = db.all(
      `SELECT method, SUM(amount) AS amount
       FROM order_payment
       WHERE orderId = ? AND deletedAt IS NULL
       GROUP BY method
       ORDER BY method ASC`,
      [orderId]
    )

    const business = getBusinessProfile()
    const locale = normalizeTicketLocale(business.language)
    const operator = this._getTicketOperator(options.operatorUserId, order.userId)
    const location = getLocationProfile(order.locationId)

    return {
      order,
      items: items.map((item) => ({
        ...item,
        modifiers: modifiersByItem.get(item.id) ?? []
      })),
      payments,
      business,
      locale,
      operator,
      location
    }
  },

  _getTicketOperator(operatorUserId, fallbackUserId) {
    const userId = operatorUserId ?? fallbackUserId
    if (!userId) return null

    return (
      db.get(
        `SELECT id, TRIM(COALESCE(name, '') || ' ' || COALESCE(lastName, '')) AS name
         FROM "user"
         WHERE id = ? AND deletedAt IS NULL
         LIMIT 1`,
        [userId]
      ) ?? null
    )
  }
}
