// COPY of mmPosApp/src/main/db/services/print/shiftLayout.js (npm run engine). Do not edit here.
import { Buffer } from '../../../../../platform/buffer.js'
import { DESIGN_DEFAULTS } from '../ticketDefaults.js'
import { ESC, GS } from './escpos.js'
import { getBusinessCurrency } from './profiles.js'
import { formatMoney, formatQty, cashResultText, formatTicketDate } from './format.js'
import { ticketText } from './words.js'

/** How the report of a shift looks on a thermal printer. */
export const shiftLayout = {
  _formatShiftCloseTicket({
    shift,
    cashSession,
    expenses = [],
    expensesTotal = 0,
    totals,
    paymentLines = null,
    extras = null,
    openedBy,
    location,
    locale,
    orderCount,
    paidOrderCount,
    design = DESIGN_DEFAULTS.shift_close,
    paperWidth
  }) {
    const width = paperWidth === 58 ? 32 : 42
    const sep = (c = '-') => c.repeat(width) + '\n'
    const parts = []

    const cmd = (...bytes) => parts.push(Buffer.from(bytes))
    const txt = (str) => parts.push(Buffer.from(str, 'utf8'))

    const padEnd = (s, n) =>
      String(s ?? '')
        .slice(0, n)
        .padEnd(n)
    const padStart = (s, n) =>
      String(s ?? '')
        .slice(0, n)
        .padStart(n)
    const currency = getBusinessCurrency()
    const money = (v) => formatMoney(v, currency)
    const row = (label, value) => {
      const r = String(value)
      txt(padEnd(label, width - r.length) + padStart(r, r.length) + '\n')
    }
    const fmtDate = (v) => formatTicketDate(v, locale)
    const fullName = (u) => (u ? `${u.name ?? ''} ${u.lastName ?? ''}`.trim() || '-' : '-')
    const t = (key) => ticketText(locale, key)

    // ── Init ─────────────────────────────────────────────────────────────────
    cmd(ESC, 0x40)

    // ── Business / location header ────────────────────────────────────────────
    cmd(ESC, 0x61, 0x01) // center
    cmd(ESC, 0x45, 0x01) // bold
    cmd(GS, 0x21, 0x11) // double size
    txt((location?.name ?? 'POS SYSTEM').toUpperCase() + '\n')
    cmd(GS, 0x21, 0x00) // normal size
    cmd(ESC, 0x45, 0x00) // bold off
    if (design.showAddress && location?.address) {
      txt(location.address + '\n')
      const cityLine = [location.city, location.state, location.zipCode].filter(Boolean).join(', ')
      if (cityLine) txt(cityLine + '\n')
    }
    if (design.showPhone && location?.phone) txt(location.phone + '\n')
    txt(sep('='))
    cmd(ESC, 0x45, 0x01)
    txt((String(design.headerText ?? '').trim() || t('shiftClose')).toUpperCase() + '\n')
    cmd(ESC, 0x45, 0x00)
    txt(sep('='))
    cmd(ESC, 0x61, 0x00) // left

    // ── Shift info ────────────────────────────────────────────────────────────
    if (design.showOrderNumber) row(`${t('shiftNumber')}:`, shift.id.slice(-8).toUpperCase())
    if (design.showStaffName) row(`${t('openedBy')}:`, fullName(openedBy))
    if (design.showDate) {
      row(`${t('openedAt')}:`, fmtDate(shift.openedAt))
      row(`${t('closedAt')}:`, fmtDate(shift.closedAt))
    }
    if (location?.name) row(`${t('location')}:`, location.name)
    txt(sep())

    const heading = (text) => {
      cmd(ESC, 0x45, 0x01)
      txt(text.toUpperCase() + '\n')
      cmd(ESC, 0x45, 0x00)
      txt(sep())
    }
    const bold = (fn) => {
      cmd(ESC, 0x45, 0x01)
      fn()
      cmd(ESC, 0x45, 0x00)
    }
    const fit = (label) => String(label).slice(0, width - 12)

    // ── Sales ─────────────────────────────────────────────────────────────────
    if (extras?.sales) {
      const { sales } = extras
      heading(t('sales'))
      // Totals only — one number per figure, so nothing on the ticket disagrees.
      bold(() => row(`${t('totalSales')}:`, money(sales.net)))
      if (sales.discount > 0) {
        row(`${t('discounts')} (${sales.discountCount}):`, `-${money(sales.discount)}`)
      }
      row(`${t('averageTicket')}:`, money(sales.averageTicket))
      if (design.showItemNotes && extras.topProducts?.length) {
        txt(sep())
        bold(() => txt(`${t('topProducts')}\n`))
        for (const p of extras.topProducts) {
          row(fit(`  ${formatQty(p.quantity)}x ${p.name}`), money(p.total))
        }
      }
      txt(sep('='))
    }

    // ── Payments ──────────────────────────────────────────────────────────────
    cmd(ESC, 0x45, 0x01)
    txt(t('payments').toUpperCase() + '\n')
    cmd(ESC, 0x45, 0x00)
    txt(sep())
    // Cash · Card · Others, named as in Settings → Payments (same as the screen).
    for (const line of paymentLines ?? this._shiftPaymentLines(totals, locale)) {
      row(`${line.label.slice(0, width - 12)}:`, money(line.amount))
    }
    txt(sep())
    cmd(ESC, 0x45, 0x01)
    row(`${t('total')}:`, money(totals.total))
    cmd(ESC, 0x45, 0x00)
    txt(sep('='))

    // ── Cash session ──────────────────────────────────────────────────────────
    cmd(ESC, 0x45, 0x01)
    txt(t('cashSession').toUpperCase() + '\n')
    cmd(ESC, 0x45, 0x00)
    txt(sep())
    const openingCash = Number(cashSession?.openingCash ?? 0)
    const cashSales = Number(cashSession?.cashSales ?? totals.cash)
    const expectedCash = Number(
      cashSession?.expectedCash ?? openingCash + cashSales - Number(expensesTotal ?? 0)
    )
    const closingCash = Number(cashSession?.closingCash ?? 0)
    const difference = Number(cashSession?.difference ?? closingCash - expectedCash)

    row(`${t('openingCash')}:`, money(openingCash))
    row(`${t('cashSales')}:`, money(cashSales))
    if (expenses.length) {
      // One line per expense so the owner can read what the cash was spent on.
      for (const e of expenses) {
        const label = e.note ? `${t('cashExpenses')}: ${e.note}` : t('cashExpenses')
        row(`${label.slice(0, width - 12)}:`, `-${money(e.amount)}`)
      }
      if (expenses.length > 1) row(`${t('cashExpenses')} (total):`, `-${money(expensesTotal)}`)
    }
    row(`${t('expectedCash')}:`, money(expectedCash))
    row(`${t('closingCash')}:`, money(closingCash))
    txt(sep())
    cmd(ESC, 0x45, 0x01)
    // Same verdict the shift screen shows: balanced / short / over.
    row(
      `${t('difference')} (${cashResultText(difference, locale)}):`,
      (difference >= 0 ? '+' : '') + money(difference)
    )
    cmd(ESC, 0x45, 0x00)
    txt(sep('='))

    // ── Cancellations & removed products (always printed: zero is a result) ──
    if (design.showTax && extras?.canceled && extras?.removed) {
      const { canceled, removed } = extras
      heading(t('voids'))
      row(`${t('canceledOrders')} (${canceled.count}):`, money(canceled.total))
      row(`${t('removedItems')} (${removed.count}):`, money(removed.total))
      txt(sep('='))
    }

    // ── Orders ────────────────────────────────────────────────────────────────
    cmd(ESC, 0x45, 0x01)
    txt(t('orders').toUpperCase() + '\n')
    cmd(ESC, 0x45, 0x00)
    txt(sep())
    row(`${t('totalOrders')}:`, String(orderCount))
    row(`${t('paidOrders')}:`, String(paidOrderCount))
    txt(sep('='))

    // ── Footer + signatures ───────────────────────────────────────────────────
    cmd(ESC, 0x61, 0x01)
    txt('\n' + fmtDate(shift.closedAt) + '\n')
    const note = String(design.footerText ?? '').trim()
    if (note) txt(note + '\n')
    const line = '_'.repeat(Math.min(width - 6, 30))
    txt(`\n\n\n${line}\n${t('cashierSignature')}\n`)
    txt(`\n\n\n${line}\n${t('supervisorSignature')}\n`)
    cmd(ESC, 0x61, 0x00)

    // Feed + partial cut
    txt('\n\n\n')
    cmd(GS, 0x56, 0x42, 0x03)

    return Buffer.concat(parts)
  }
}
