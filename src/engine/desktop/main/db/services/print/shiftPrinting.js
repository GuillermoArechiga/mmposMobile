// COPY of mmPosApp/src/main/db/services/print/shiftPrinting.js (npm run engine). Do not edit here.
import { db } from '../../../../../platform/database.js'
import { ShiftExpenseService } from '../shiftExpense.service.js'
import { PaymentMethodService } from '../paymentMethod.service.js'
import { buildPaymentTiles } from '../../../../shared/paymentTiles.js'
import { getShiftCloseExtras } from '../shiftCloseReport.js'
import { DESIGN_DEFAULTS } from '../ticketDefaults.js'
import { normalizeTicketLocale, ticketText } from './words.js'
import {
  getBusinessProfile,
  getTicketStyle,
  getBusinessCurrency,
  getLocationProfile
} from './profiles.js'
import { formatMoney, formatQty, cashResultText, signedMoney, formatTicketDate } from './format.js'
import { isSystemPrinter } from './escpos.js'

/** The report of a shift: its data, its page and its printing. */
export const shiftPrinting = {
  /**
   * Everything the shift-close ticket needs, read live so it works for open
   * shifts too. Shared by printing and the designer's preview.
   */
  _collectShiftCloseData(shiftId) {
    const shift = db.get(`SELECT * FROM shift WHERE id = ? LIMIT 1`, [shiftId])
    if (!shift) throw new Error('Shift not found')

    const cashSession = db.get(`SELECT * FROM shift_cash_session WHERE shiftId = ? LIMIT 1`, [
      shiftId
    ])
    // Cash taken from the drawer during the shift (lowers the expected cash).
    const expenseService = new ShiftExpenseService()
    const expenses = expenseService.list(shiftId)
    const expensesTotal = expenseService.total(shiftId)

    // Payment totals — read directly from live payment rows so it works for open shifts too
    const payments = db.all(
      `SELECT op.method, COALESCE(SUM(op.amount), 0) AS total
       FROM order_payment op
       INNER JOIN "order" o ON o.id = op.orderId
       WHERE o.shiftId = ?
         AND o.deletedAt IS NULL
         AND op.deletedAt IS NULL
       GROUP BY op.method`,
      [shiftId]
    )
    const totals = { cash: 0, card: 0, wallet: 0, other: 0, total: 0, byMethod: {} }
    for (const p of payments) {
      const amt = Number(p.total ?? 0)
      totals.total += amt
      totals.byMethod[p.method] = (totals.byMethod[p.method] ?? 0) + amt
      if (p.method === 'CASH') totals.cash += amt
      else if (p.method === 'CARD') totals.card += amt
      else if (p.method === 'WALLET' || p.method === 'ONLINE') totals.wallet += amt
      else totals.other += amt
    }

    const orderStats = db.get(
      `SELECT COUNT(*) AS orderCount,
              SUM(CASE WHEN status = 'PAID' THEN 1 ELSE 0 END) AS paidOrderCount
       FROM "order"
       WHERE shiftId = ?
         AND deletedAt IS NULL
         AND (
           total > 0
           OR EXISTS (SELECT 1 FROM order_item oi WHERE oi.orderId = "order".id AND oi.deletedAt IS NULL AND oi.isActive = 1)
           OR EXISTS (SELECT 1 FROM order_payment op WHERE op.orderId = "order".id AND op.deletedAt IS NULL)
         )`,
      [shiftId]
    )

    let extras = null
    try {
      extras = getShiftCloseExtras(shiftId)
    } catch (err) {
      console.error('[Print] shift close extras failed — printing without them', err)
    }
    const openedBy = shift.userId
      ? db.get(`SELECT name, lastName FROM "user" WHERE id = ? AND deletedAt IS NULL LIMIT 1`, [
          shift.userId
        ])
      : null

    return {
      shift,
      cashSession,
      expenses,
      expensesTotal,
      totals,
      extras,
      openedBy,
      location: getLocationProfile(shift.locationId),
      orderCount: Number(orderStats?.orderCount ?? 0),
      paidOrderCount: Number(orderStats?.paidOrderCount ?? 0)
    }
  },

  // HTML shift-close report for system printers (printing + preview). Honors
  // the same design as the ESC/POS one (see DESIGN_DEFAULTS.shift_close).
  _shiftCloseSystemHtml({
    shift,
    cashSession,
    expenses = [],
    expensesTotal = 0,
    totals,
    extras = null,
    openedBy,
    location,
    orderCount,
    paidOrderCount,
    business,
    design = DESIGN_DEFAULTS.shift_close,
    locale,
    paperWidth
  }) {
    const fmtDate = (v) => formatTicketDate(v, locale)
    const fullName = (u) => (u ? `${u.name ?? ''} ${u.lastName ?? ''}`.trim() || '-' : '-')
    const openingCash = Number(cashSession?.openingCash ?? 0)
    const cashSalesAmt = Number(cashSession?.cashSales ?? totals.cash)
    const expectedCash = Number(
      cashSession?.expectedCash ?? openingCash + cashSalesAmt - expensesTotal
    )
    const closingCash = Number(cashSession?.closingCash ?? 0)
    const difference = Number(cashSession?.difference ?? closingCash - expectedCash)
    const t = (key) => ticketText(locale, key)
    const paymentLines = this._shiftPaymentLines(totals, locale)
    const title = String(design.headerText ?? '').trim() || t('shiftClose')
    const note = String(design.footerText ?? '').trim()
    const salesExtras = extras
      ? { sales: extras.sales, topProducts: design.showItemNotes ? extras.topProducts : null }
      : null
    return this._formatSystemHtml({
      title,
      business,
      location,
      design,
      rows: [
        ...(design.showOrderNumber ? [[t('shiftNumber'), shift.id.slice(-8).toUpperCase()]] : []),
        ...(design.showStaffName ? [[t('openedBy'), fullName(openedBy)]] : []),
        ...(design.showDate
          ? [
              [t('openedAt'), fmtDate(shift.openedAt)],
              [t('closedAt'), fmtDate(shift.closedAt)]
            ]
          : []),
        ...(location?.name ? [[t('location'), location.name]] : [])
      ],
      items: [],
      totals: [
        ...this._shiftExtrasHtmlRows(salesExtras, { locale }),
        ...paymentLines.map((line) => ({ label: line.label, value: line.amount })),
        { label: t('total'), value: totals.total, bold: true },
        { label: t('openingCash'), value: openingCash },
        { label: t('cashSales'), value: cashSalesAmt },
        ...expenses.map((e) => ({
          label: `${t('cashExpenses')}${e.note ? `: ${e.note}` : ''}`,
          value: -Number(e.amount)
        })),
        ...(expenses.length > 1
          ? [{ label: `${t('cashExpenses')} (total)`, value: -expensesTotal }]
          : []),
        { label: t('expectedCash'), value: expectedCash },
        { label: t('closingCash'), value: closingCash },
        {
          label: `${t('difference')} (${cashResultText(difference, locale)})`,
          value: signedMoney(difference, locale),
          raw: true,
          bold: true
        },
        ...(design.showTax
          ? this._shiftExtrasHtmlRows(
              extras ? { canceled: extras.canceled, removed: extras.removed } : null,
              { locale }
            )
          : []),
        { label: t('totalOrders'), value: orderCount, raw: true },
        { label: t('paidOrders'), value: paidOrderCount, raw: true },
        { label: t('cashierSignature'), value: '______________', raw: true },
        { label: t('supervisorSignature'), value: '______________', raw: true }
      ],
      footer: [fmtDate(shift.closedAt), note].filter(Boolean).join(' · '),
      paperWidth,
      locale
    })
  },

  /** Shift-close ticket inputs from THIS device's database, as plain JSON (see getCustomerTicketPayload). */
  getShiftClosePayload(shiftId) {
    const data = this._collectShiftCloseData(shiftId)
    const business = getBusinessProfile()
    return {
      data,
      business,
      locale: normalizeTicketLocale(business.language),
      design: this._loadDesign('shift_close'),
      ticketStyle: getTicketStyle()
    }
  },

  /**
   * Prints a shift-close payload on this device's receipt printer. Throws if
   * no printer is configured so the caller can surface it to the user.
   */
  async printShiftClosePayload(payload) {
    const { data, business, design, locale, ticketStyle } = payload
    const printer = this._resolveReceiptPrinter()
    if (!printer) throw new Error('No printer configured')

    if (isSystemPrinter(printer)) {
      const html = this._shiftCloseSystemHtml({
        ...data,
        business,
        design,
        locale,
        paperWidth: printer.paperWidth ?? 80
      })
      await this._sendSystem(printer, html, ticketStyle)
    } else {
      const buffer = this._formatShiftCloseTicket({
        ...data,
        paymentLines: this._shiftPaymentLines(data.totals, locale),
        design,
        locale,
        paperWidth: printer.paperWidth ?? 80
      })
      await this._send(printer, buffer, ticketStyle)
    }
    console.log(`[Print] ✅ Shift close ticket → "${printer.name}" (${printer.connection})`)
  },

  /**
   * Prints a shift-close summary ticket on the default receipt printer.
   * Throws if no printer is configured so the caller can surface it to the user.
   */
  async printShiftClose(shiftId) {
    await this.printShiftClosePayload(this.getShiftClosePayload(shiftId))
  },

  // Cash, Card and one "Others" line summing every other method, named as in
  // Settings → Payments — the same grouping the Shift screen shows. Others
  // names its single method inline, or lists each method (indented) below it.
  _shiftPaymentLines(totals, locale) {
    let methods = []
    try {
      methods = new PaymentMethodService().getAll()
    } catch {
      methods = []
    }
    const tiles = buildPaymentTiles(totals, methods, {
      labelOf: (code) => this._paymentLabel(code, locale),
      othersLabel: ticketText(locale, 'others')
    })
    const lines = []
    for (const tile of tiles) {
      if (tile.breakdown?.length === 1) {
        lines.push({ label: `${tile.label} (${tile.breakdown[0].label})`, amount: tile.amount })
        continue
      }
      lines.push({ label: tile.label, amount: tile.amount })
      for (const part of tile.breakdown ?? []) {
        lines.push({ label: `  ${part.label}`, amount: part.amount })
      }
    }
    return lines
  },

  // Sales, top products and cancellation/removal totals as rows for the
  // system-printer (HTML) ticket; the ESC/POS ticket prints the same figures.
  // Totals only — one number per figure, so nothing on the ticket disagrees.
  _shiftExtrasHtmlRows(extras, { locale }) {
    if (!extras) return []
    const t = (key) => ticketText(locale, key)
    const money = (v) => formatMoney(v, getBusinessCurrency(), locale)
    const rows = []
    const { sales, topProducts, canceled, removed } = extras
    if (sales) {
      rows.push({ label: t('totalSales'), value: sales.net, bold: true })
      if (sales.discount > 0) {
        rows.push({ label: `${t('discounts')} (${sales.discountCount})`, value: -sales.discount })
      }
      rows.push({ label: t('averageTicket'), value: sales.averageTicket })
    }
    if (topProducts?.length) {
      rows.push({ label: t('topProducts'), value: '', raw: true, bold: true })
      for (const p of topProducts) {
        rows.push({
          label: `${formatQty(p.quantity)}x ${p.name}`,
          value: money(p.total),
          raw: true
        })
      }
    }
    if (canceled && removed) {
      rows.push({ label: `${t('canceledOrders')} (${canceled.count})`, value: canceled.total })
      rows.push({ label: `${t('removedItems')} (${removed.count})`, value: removed.total })
    }
    return rows
  }
}
