// COPY of mmPosApp/src/main/db/services/print/ticketPreview.js (npm run engine). Do not edit here.
import { db } from '../../../../../platform/database.js'
import { decodeEscPos } from '../escposPreview.js'
import { getTicketLogo } from '../ticketLogo.js'
import { getBusinessLogo } from '../businessLogo.js'
import { applyEscPosStyle, applyHtmlStyle, normalizeTicketStyle } from '../ticketStyle.js'
import { normalizeTicketLocale } from './words.js'
import {
  getBusinessProfile,
  getTicketStyle,
  getBusinessCurrency,
  getLocationProfile
} from './profiles.js'
import { formatMoney, withVariation, getTicketWidth } from './format.js'
import { thisLocationId, sampleShift, sampleSale } from './samples.js'
import { isSystemPrinter } from './escpos.js'

/** What the ticket designer shows, made with the same functions that print. */
export const ticketPreview = {
  /**
   * What the designer's live preview shows: the ticket built by the SAME
   * formatter the printer uses, with this device's real business, location,
   * currency and cashier, and the last real sale of this location (or real
   * catalog products when nothing was sold yet). `design` is the unsaved form,
   * so toggles show up immediately. Returns styled text lines, not bytes.
   */
  previewTicket({ kind = 'final', design = {}, posType, operatorUserId = null, style, mode } = {}) {
    const type = String(posType ?? this._getPosType()).toUpperCase()
    const business = getBusinessProfile()
    const locale = normalizeTicketLocale(business.language)
    const locationId = thisLocationId()
    const printer = this._resolveReceiptPrinter()
    // Which output to show: what the receipt printer really receives, unless
    // the designer asks for the other one.
    const printerMode = isSystemPrinter(printer) ? 'system' : 'thermal'
    const shown = {
      kind,
      type,
      business,
      locale,
      locationId,
      operatorUserId,
      location: getLocationProfile(locationId),
      paperWidth: printer?.paperWidth ?? 80,
      printerMode,
      mode: mode === 'system' || mode === 'thermal' ? mode : printerMode,
      style: style ? normalizeTicketStyle(style) : getTicketStyle(),
      design: this._previewDesign({ kind, type, design })
    }

    if (kind === 'product') return this._previewProduct(shown)
    if (kind === 'shift_close') return this._previewShiftClose(shown)
    return this._previewSale(shown)
  },

  /** The saved design with the unsaved edits, with the same coercions printing applies. */
  _previewDesign({ kind, type, design }) {
    const merged = { ...this._loadDesign(kind, type), ...design }
    for (const key of Object.keys(merged)) {
      if (key.startsWith('show')) merged[key] = Boolean(merged[key])
    }
    if (type === 'RETAIL') merged.showTableName = false
    return merged
  },

  /** What the designer draws: a page, or the lines a thermal printer would write. */
  _previewOutput(shown, { html, buffer, columns, source }) {
    const { kind, mode, printerMode, style, paperWidth } = shown
    const preview = { kind, mode, printerMode, style, paperWidth, source }
    if (mode === 'system') return { ...preview, html: applyHtmlStyle(html(), style) }
    return { ...preview, columns, lines: decodeEscPos(applyEscPosStyle(buffer(), style)) }
  },

  _previewProduct({ kind, business, locale, design }) {
    const item = db.get(
      `SELECT name, sku, barcode, price FROM item
       WHERE deletedAt IS NULL AND isActive = 1 AND COALESCE(price, 0) > 0
       ORDER BY updatedAt DESC LIMIT 1`
    )
    return {
      kind,
      business: business?.name ?? null,
      headerText: design.headerText ?? '',
      item: item
        ? {
            name: item.name,
            code: item.barcode || item.sku || null,
            priceLabel: formatMoney(item.price, getBusinessCurrency(), locale)
          }
        : null,
      source: item ? 'CATALOG' : 'SAMPLE'
    }
  },

  _previewShiftClose(shown) {
    const { business, locale, locationId, operatorUserId, location, paperWidth, design } = shown
    // The latest real shift of this location (closed ones first); with none
    // yet, a made-up one so the layout can still be designed.
    const latest = locationId
      ? db.get(
          `SELECT id FROM shift
           WHERE locationId = ? AND deletedAt IS NULL
           ORDER BY (closedAt IS NULL), COALESCE(closedAt, openedAt) DESC LIMIT 1`,
          [locationId]
        )
      : null
    const data = latest
      ? this._collectShiftCloseData(latest.id)
      : sampleShift({ operator: this._getTicketOperator(operatorUserId, null), location })
    if (!data.shift.closedAt) data.shift = { ...data.shift, closedAt: new Date().toISOString() }

    const ticket = { ...data, design, locale, paperWidth }
    return this._previewOutput(shown, {
      html: () => this._shiftCloseSystemHtml({ ...ticket, business }),
      buffer: () =>
        this._formatShiftCloseTicket({
          ...ticket,
          paymentLines: this._shiftPaymentLines(data.totals, locale)
        }),
      columns: paperWidth === 58 ? 32 : 42,
      source: latest ? 'ORDER' : 'SAMPLE'
    })
  },

  /** The latest real sale here, or one made up with products of the catalog when nothing was sold yet. */
  _previewSaleData({ type, locale, locationId, operatorUserId }) {
    // Restaurants prefer one served at a table.
    const recent = locationId
      ? db.get(
          `SELECT o.id FROM "order" o
           WHERE o.locationId = ? AND o.deletedAt IS NULL AND o.status IN ('PAID','COMPLETED')
             AND EXISTS (SELECT 1 FROM order_item oi WHERE oi.orderId = o.id AND oi.isActive = 1 AND oi.deletedAt IS NULL)
           ORDER BY ${type === 'RESTAURANT' ? '(o.tableId IS NOT NULL) DESC,' : ''} COALESCE(o.paidAt, o.createdAt) DESC
           LIMIT 1`,
          [locationId]
        )
      : null
    if (recent) {
      return { ...this._getCustomerTicketData(recent.id, { operatorUserId }), source: 'ORDER' }
    }

    const products = db.all(
      `SELECT name, price FROM item WHERE deletedAt IS NULL AND isActive = 1 AND COALESCE(price, 0) > 0
       ORDER BY updatedAt DESC LIMIT 3`
    )
    return {
      ...sampleSale({
        type,
        locale,
        products,
        operator: this._getTicketOperator(operatorUserId, null)
      }),
      source: products.length ? 'CATALOG' : 'SAMPLE'
    }
  },

  _previewSale(shown) {
    const { kind, business, locale, location, paperWidth, design } = shown
    const { source, ...data } = this._previewSaleData(shown)
    const columns = kind === 'kitchen' || kind === 'bar' ? null : getTicketWidth(paperWidth)

    if (columns === null) {
      const ticket = {
        kind,
        locale,
        design,
        paperWidth,
        orderId: data.order.id,
        order: data.order,
        items: data.items.map((item) => ({
          itemName: withVariation(item),
          pendingQty: item.quantity,
          soldByWeight: item.soldByWeight,
          modifiers: item.modifiers,
          notes: item.notes
        }))
      }
      return this._previewOutput(shown, {
        html: () => this._kitchenSystemHtml(ticket),
        buffer: () => this._formatKitchenOrderTicket(ticket),
        columns: paperWidth === 58 ? 32 : 42,
        source
      })
    }

    const ticket = {
      ...data,
      kind: kind === 'pre_check' ? 'pre_check' : 'final',
      payments: kind === 'pre_check' ? [] : data.payments,
      business,
      location,
      design,
      locale,
      paperWidth
    }
    const preview = this._previewOutput(shown, {
      html: () => this._customerSystemHtml(ticket),
      buffer: () => this._formatCustomerTicket(ticket),
      columns,
      source
    })
    // The pictures of the ticket, in the order they are printed.
    const pictures = [getBusinessLogo(business), getTicketLogo()].filter(Boolean)
    for (const line of preview.lines?.filter((l) => l.logo) ?? []) {
      const { dataUrl, width } = pictures.shift()
      line.logo = { dataUrl, width }
    }
    return preview
  }
}
