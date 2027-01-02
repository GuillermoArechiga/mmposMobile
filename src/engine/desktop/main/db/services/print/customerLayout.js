// COPY of mmPosApp/src/main/db/services/print/customerLayout.js (npm run engine). Do not edit here.
import { Buffer } from '../../../../../platform/buffer.js'
import { getTaxConfig } from '../saleAmounts.js'
import { isDefaultFooter } from '../ticketDefaults.js'
import { getTicketLogo } from '../ticketLogo.js'
import { getBusinessLogo } from '../businessLogo.js'
import { ruleRaster } from '../ticketRule.js'
import { ESC, GS, buildQrEscPos } from './escpos.js'
import { BRAND_NAME, BRAND_URL } from './brand.js'
import { getBusinessCurrency } from './profiles.js'
import {
  formatMoney,
  formatTicketDate,
  businessContactLines,
  quantityLine,
  invoiceDeadlineText,
  modifierLabel,
  getTicketWidth,
  wrapText
} from './format.js'
import { TICKET_TEXT, ticketText } from './words.js'

/** How a receipt or a pre-check looks, on paper and as a page. */
export const customerLayout = {
  // HTML version of the customer receipt / pre-check for system printers —
  // shared by printing and the designer's preview so they can't drift apart.
  _customerSystemHtml(ticket) {
    const { business, location, design, locale, paperWidth, invoiceQrDataUrl = null } = ticket
    return this._formatSystemHtml({
      ...this._customerParts(ticket),
      business,
      location,
      design,
      paperWidth,
      locale,
      invoiceQrDataUrl,
      poweredBy: true
    })
  },

  /** What a customer ticket says, whatever it is printed on. */
  _customerParts({
    kind,
    order,
    items,
    payments,
    design,
    locale,
    operator,
    invoiceExpiresAt = null
  }) {
    return {
      title: this._customerTicketTitle(kind, design, locale),
      rows: this._customerMetaRows({ order, design, locale, operator }),
      items: this._customerItems(items),
      totals: this._customerTotals({ order, payments, design, locale, kind }),
      footer: this._customerFooter(kind, design, locale),
      invoiceDeadline: invoiceDeadlineText({ order, expiresAt: invoiceExpiresAt, locale })
    }
  },

  _customerTicketTitle(kind, design, locale) {
    const custom = String(design?.headerText ?? '').trim()
    if (custom) return custom
    return kind === 'pre_check' ? ticketText(locale, 'preTicket') : ticketText(locale, 'receipt')
  },

  _customerFooter(kind, design, locale) {
    if (kind === 'pre_check') return ticketText(locale, 'pendingPayment')

    const footer = String(design?.footerText ?? '').trim()
    if (isDefaultFooter(footer)) return ticketText(locale, 'thankYou')
    return footer
  },

  _customerMetaRows({ order, design, locale, operator = null }) {
    const orderNum = order.id ? order.id.slice(-6).toUpperCase() : '------'
    const operatorName = operator?.name && operator.name !== order.userName ? operator.name : null
    // The date of the sale, so a ticket printed again later still shows it.
    const date = order.paidAt ?? new Date()
    return [
      ...(design.showOrderNumber ? [[ticketText(locale, 'order'), `#${orderNum}`]] : []),
      ...(design.showDate ? [[ticketText(locale, 'date'), formatTicketDate(date, locale)]] : []),
      ...(design.showTableName && order.tableName
        ? [[ticketText(locale, 'table'), order.tableName]]
        : []),
      ...(order.userName ? [[ticketText(locale, 'staff'), order.userName]] : []),
      ...(operatorName ? [[ticketText(locale, 'operator'), operatorName]] : [])
    ]
  },

  _customerItems(items) {
    return items.map((item) => ({
      qty: item.quantity ?? 1,
      soldByWeight: !!item.soldByWeight,
      name: item.variationName
        ? `${item.itemName ?? 'Item'} (${item.variationName})`
        : (item.itemName ?? 'Item'),
      price: item.total ?? item.subtotal ?? 0,
      notes: item.notes,
      modifiers: item.modifiers ?? []
    }))
  },

  _paymentLabel(method, locale) {
    const key = String(method ?? '').toLowerCase()
    return ticketText(locale, TICKET_TEXT.en[key] ? key : 'other')
  },

  _customerTotals({ order, payments = [], design, locale, kind }) {
    const { taxInclusive } = getTaxConfig(order.locationId)
    const subtotal = Number(order.subtotal ?? 0)
    const tax = Number(order.tax ?? 0)
    const discount = Number(order.discount ?? 0)
    const total = Number(order.total ?? 0)

    return [
      ...(design.showTax && tax > 0
        ? [
            {
              label: taxInclusive
                ? ticketText(locale, 'priceWithoutTax')
                : ticketText(locale, 'subtotal'),
              value: subtotal
            },
            { label: ticketText(locale, 'tax'), value: tax }
          ]
        : Math.abs(subtotal - total) >= 0.005 // the same figure twice says nothing
          ? [{ label: ticketText(locale, 'subtotal'), value: subtotal }]
          : []),
      ...(design.showDiscount && discount > 0
        ? [{ label: ticketText(locale, 'discount'), value: -Math.abs(discount) }]
        : []),
      { label: ticketText(locale, 'total'), value: total, bold: true },
      ...(kind === 'final' && design.showPaymentMethod
        ? payments.map((payment) => ({
            label: `${ticketText(locale, 'payment')} - ${this._paymentLabel(payment.method, locale)}`,
            value: payment.amount
          }))
        : [])
    ]
  },

  _formatCustomerTicket(ticket) {
    const { kind, business, location, design, locale, paperWidth, invoiceUrl = null } = ticket
    const { title, rows, items, totals, footer, invoiceDeadline } = this._customerParts(ticket)
    const width = getTicketWidth(paperWidth)
    const parts = []

    const cmd = (...bytes) => parts.push(Buffer.from(bytes))
    const txt = (str) => parts.push(Buffer.from(str, 'utf8'))
    const nl = () => txt('\n')
    const rule = (thickness) => parts.push(ruleRaster(paperWidth, thickness))
    const align = (n) => cmd(ESC, 0x61, n) // 0 left, 1 center
    const bold = (on) => cmd(ESC, 0x45, on ? 1 : 0)
    const size = (n) => cmd(GS, 0x21, n) // 0x11 = double width and height

    const currency = business?.currency ?? getBusinessCurrency()
    const money = (v) => formatMoney(v, currency, locale)
    // The label on the left, the value against the right margin. What doesn't
    // fit continues below: nothing is cut, and nothing passes the margin.
    const row = (label, value, { columns = width } = {}) => {
      const left = String(label)
      const right = String(value)
      const valueLines = wrapText(right, columns - Math.min(left.length, columns >> 1) - 1)
      const room = columns - Math.max(...valueLines.map((l) => l.length)) - 1
      const labelLines = wrapText(left, room)
      for (let i = 0; i < Math.max(labelLines.length, valueLines.length); i++) {
        const start = labelLines[i] ?? ''
        const end = valueLines[i] ?? ''
        txt((end ? start + end.padStart(columns - start.length) : start) + '\n')
      }
    }
    const lines = (value, { indent = 0, columns = width } = {}) => {
      for (const line of wrapText(value, columns - indent)) {
        txt(' '.repeat(indent) + line + '\n')
      }
    }

    cmd(ESC, 0x40)
    align(1)

    // ── Business ────────────────────────────────────────────────────────────
    const businessLogo = getBusinessLogo(business)
    if (businessLogo) {
      parts.push(businessLogo.raster)
      nl()
    }
    if (business?.name) {
      size(0x11)
      bold(true)
      lines(String(business.name).toUpperCase(), { columns: width / 2 })
      bold(false)
      size(0x00)
    }
    for (const line of businessContactLines({ business, location, design, locale })) lines(line)

    // ── Title ───────────────────────────────────────────────────────────────
    rule(4)
    bold(true)
    lines(title)
    bold(false)
    rule(4)

    // ── Order ───────────────────────────────────────────────────────────────
    align(0)
    for (const [label, value] of rows) row(`${label}:`, value)
    if (rows.length) rule()

    // ── Items ───────────────────────────────────────────────────────────────
    for (const item of items) {
      row(item.name, money(item.price))
      lines(quantityLine(item, { money, locale }), { indent: 2 })
      for (const modifier of item.modifiers) {
        lines(modifierLabel(modifier, money), { indent: 2 })
      }
      if (design.showItemNotes && item.notes) lines(`* ${item.notes}`, { indent: 2 })
    }
    rule()

    // ── Totals ──────────────────────────────────────────────────────────────
    for (const { label, value, bold: isTotal } of totals) {
      if (!isTotal) {
        row(`${label}:`, money(value))
        continue
      }
      // As big as the amount allows.
      const amount = money(value)
      const fits = label.length + 1 + amount.length <= width / 2
      bold(true)
      size(fits ? 0x11 : 0x01)
      row(label, amount, { columns: fits ? width / 2 : width })
      size(0x00)
      bold(false)
    }
    rule(4)

    // ── Invoice QR (final receipts only, where invoicing is connected) ─────
    align(1)
    if (kind === 'final' && invoiceUrl) {
      bold(true)
      lines(ticketText(locale, 'needInvoice'))
      bold(false)
      lines(ticketText(locale, 'scanForInvoice'))
      bold(true)
      lines(invoiceDeadline)
      bold(false)
      parts.push(buildQrEscPos(invoiceUrl))
      nl()
      rule()
    }

    // ── Footer ──────────────────────────────────────────────────────────────
    bold(true)
    lines(footer)
    bold(false)
    nl()
    // mmPOS signature (centered): the mark and name on one row, then the address.
    // Without the image, the name is printed as bold text instead.
    const logo = getTicketLogo()
    if (logo) {
      parts.push(logo.raster)
    } else {
      cmd(ESC, 0x45, 0x01)
      txt(BRAND_NAME + '\n')
      cmd(ESC, 0x45, 0x00)
    }
    txt(BRAND_URL + '\n')
    nl()
    cmd(ESC, 0x61, 0x00)

    txt('\n\n\n')
    cmd(GS, 0x56, 0x42, 0x03)

    return Buffer.concat(parts)
  }
}
