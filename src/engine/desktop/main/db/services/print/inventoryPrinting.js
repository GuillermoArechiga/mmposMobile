// COPY of mmPosApp/src/main/db/services/print/inventoryPrinting.js (npm run engine). Do not edit here.
import { Buffer } from '../../../../../platform/buffer.js'
import ExcelJS from '../../../../../platform/exceljs.js'
import { db } from '../../../../../platform/database.js'
import { ESC, GS, isSystemPrinter } from './escpos.js'
import {
  formatQtyLabel,
  inventoryLineName,
  inventoryFooterRows,
  formatTicketDate
} from './format.js'
import { normalizeTicketLocale, ticketText } from './words.js'
import { getBusinessProfile } from './profiles.js'

/** The stock list, on a ticket or as a spreadsheet. */
export const inventoryPrinting = {
  /**
   * Prints the inventory stock list on the default receipt printer — item
   * name and quantity only, one line per row (no prices/thresholds; that
   * detail belongs in the PDF export). Throws if no printer is configured
   * so the caller (a user-initiated button click) can surface the error.
   */
  async printInventoryList(items) {
    const business = getBusinessProfile()
    const locale = normalizeTicketLocale(business.language)

    const printer =
      db.get(
        `SELECT * FROM printer WHERE type = 'receipt' AND isActive = 1 AND deletedAt IS NULL ORDER BY isDefault DESC, createdAt DESC LIMIT 1`
      ) ||
      db.get(
        `SELECT * FROM printer WHERE isActive = 1 AND deletedAt IS NULL ORDER BY isDefault DESC, createdAt DESC LIMIT 1`
      )

    if (!printer) throw new Error('No printer configured')

    if (isSystemPrinter(printer)) {
      const html = this._formatSystemHtml({
        title: ticketText(locale, 'inventoryList'),
        business,
        design: { showAddress: false, showPhone: false },
        rows: [[ticketText(locale, 'date'), formatTicketDate(new Date(), locale)]],
        items: (items ?? []).map((i) => ({
          qty: i.quantity,
          soldByWeight: !!i.soldByWeight,
          name: inventoryLineName(i, locale),
          price: null
        })),
        totals: inventoryFooterRows(items ?? [], locale).map(([label, value]) => ({
          label,
          value,
          raw: true
        })),
        footer: '',
        paperWidth: printer.paperWidth ?? 80,
        locale
      })
      await this._sendSystem(printer, html)
    } else {
      const buffer = this._formatInventoryTicket({
        items: items ?? [],
        locale,
        paperWidth: printer.paperWidth ?? 80
      })
      await this._send(printer, buffer)
    }
    console.log(`[Print] ✅ Inventory list → "${printer.name}" (${printer.connection})`)
  },

  /**
   * Builds the inventory stock list (every column shown in the Inventory
   * page) as an .xlsx workbook and returns the raw bytes — the IPC handler
   * is responsible for the save dialog / writing the file, same split of
   * concerns as the print methods above.
   */
  async exportInventoryExcel(items) {
    const business = getBusinessProfile()
    const locale = normalizeTicketLocale(business.language)
    const rows = items ?? []

    const statusLabel = (row) => {
      if (Number(row.quantity) <= 0) return ticketText(locale, 'badgeOut')
      if (row.minStock != null && Number(row.quantity) <= Number(row.minStock))
        return ticketText(locale, 'badgeLow')
      return ticketText(locale, 'badgeOk')
    }

    const workbook = new ExcelJS.Workbook()
    workbook.creator = business?.name || 'mmPos'
    workbook.created = new Date()

    // A variation-tracked row reports its own price/cost; otherwise fall back
    // to the item's catalog values (mirrors the same precedence used for
    // item.cost elsewhere, since item_variation.cost is nullable by design).
    const resolvePrice = (row) => row.variationPrice ?? row.itemPrice ?? null
    const resolveCost = (row) => row.variationCost ?? row.itemCost ?? null

    const sheet = workbook.addWorksheet(ticketText(locale, 'inventoryList'))
    sheet.columns = [
      { header: ticketText(locale, 'item'), key: 'item', width: 32 },
      { header: ticketText(locale, 'category'), key: 'category', width: 18 },
      { header: ticketText(locale, 'qty'), key: 'qty', width: 10 },
      { header: ticketText(locale, 'min'), key: 'min', width: 10 },
      { header: ticketText(locale, 'max'), key: 'max', width: 10 },
      { header: ticketText(locale, 'cost'), key: 'cost', width: 12 },
      { header: ticketText(locale, 'price'), key: 'price', width: 12 },
      { header: ticketText(locale, 'status'), key: 'status', width: 12 },
      { header: ticketText(locale, 'updated'), key: 'updated', width: 14 }
    ]
    sheet.getRow(1).font = { bold: true }

    for (const row of rows) {
      const cost = resolveCost(row)
      const price = resolvePrice(row)
      sheet.addRow({
        item: row.variationName ? `${row.itemName} - ${row.variationName}` : row.itemName,
        category: row.categoryName ?? '',
        qty: Math.round(Number(row.quantity ?? 0) * 100) / 100,
        min: row.minStock != null ? Number(row.minStock) : null,
        max: row.maxStock != null ? Number(row.maxStock) : null,
        cost: cost != null ? Number(cost) : null,
        price: price != null ? Number(price) : null,
        status: statusLabel(row),
        updated: row.updatedAt ? new Date(row.updatedAt) : null
      })
    }
    sheet.getColumn('updated').numFmt = 'yyyy-mm-dd'
    sheet.getColumn('cost').numFmt = '#,##0.00'
    sheet.getColumn('price').numFmt = '#,##0.00'

    return await workbook.xlsx.writeBuffer()
  },

  _formatInventoryTicket({ items, locale, paperWidth }) {
    const width = paperWidth === 58 ? 32 : 42
    const sep = (c = '-') => c.repeat(width) + '\n'
    const parts = []

    const cmd = (...bytes) => parts.push(Buffer.from(bytes))
    const txt = (str) => parts.push(Buffer.from(str, 'utf8'))

    cmd(ESC, 0x40)

    // Header
    cmd(ESC, 0x61, 0x01)
    cmd(ESC, 0x45, 0x01)
    cmd(GS, 0x21, 0x11)
    txt(ticketText(locale, 'inventoryList') + '\n')
    cmd(GS, 0x21, 0x00)
    cmd(ESC, 0x45, 0x00)
    txt(formatTicketDate(new Date(), locale) + '\n')
    cmd(ESC, 0x61, 0x00)

    txt(sep('='))

    for (const item of items) {
      txt(
        `${formatQtyLabel(item.quantity, item.soldByWeight)}  ${inventoryLineName(item, locale)}\n`
      )
    }

    txt(sep('='))
    for (const [label, value] of inventoryFooterRows(items, locale)) {
      const v = String(value)
      txt(`${label}:`.padEnd(width - v.length) + v + '\n')
    }

    txt('\n\n\n')
    cmd(GS, 0x56, 0x42, 0x03)

    return Buffer.concat(parts)
  }
}
