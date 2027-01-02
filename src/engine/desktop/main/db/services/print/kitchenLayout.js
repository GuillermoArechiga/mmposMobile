// COPY of mmPosApp/src/main/db/services/print/kitchenLayout.js (npm run engine). Do not edit here.
import { Buffer } from '../../../../../platform/buffer.js'
import { kitchenQuantity } from '../../../../shared/kitchenQuantity.js'
import { isDefaultStationTitle } from '../ticketDefaults.js'
import { ruleRaster } from '../ticketRule.js'
import { ESC, GS } from './escpos.js'
import {
  formatTicketDate,
  getTicketWidth,
  kitchenModifierLabel,
  kitchenQtyLabel,
  wrapText
} from './format.js'
import { ticketText } from './words.js'

/** One product of a thermal kitchen ticket: how many, which size, its extras and its note. */
function writeKitchenItem({ cmd, txt }, { label, item, design, width }) {
  const lines = (text, indent) => {
    for (const line of wrapText(text, width - indent.length)) txt(`${indent}${line}\n`)
  }
  const [first, ...rest] = wrapText(item.itemName, width - label.length - 2)
  cmd(ESC, 0x45, 0x01) // bold
  cmd(GS, 0x21, 0x01) // double height
  txt(`${label}  ${first ?? ''}\n`)
  for (const line of rest) txt(`${' '.repeat(label.length + 2)}${line}\n`)
  cmd(GS, 0x21, 0x00)
  for (const modifier of item.modifiers ?? []) lines(kitchenModifierLabel(modifier), '    ')
  cmd(ESC, 0x45, 0x00)
  if (design.showItemNotes && item.notes) lines(`-> ${item.notes}`, '    ')
}

/** How a kitchen ticket looks, on paper and as a page. */
export const kitchenLayout = {
  // Kitchen/bar title: what the owner typed, else the stock one in the
  // business language (a stock English/Spanish text never pins the language).
  _stationTitle(kind, design, locale) {
    const custom = String(design?.headerText ?? '').trim()
    if (custom && !isDefaultStationTitle(kind, custom)) return custom
    return ticketText(locale, kind === 'bar' ? 'barOrder' : 'kitchenOrder')
  },

  /** What a kitchen ticket says before the products, whatever it is printed on. */
  _kitchenHeading({ kind = 'kitchen', locale = 'en', stationName = null, orderId, order, design }) {
    return {
      title: stationName ?? this._stationTitle(kind, design, locale),
      rows: this._kitchenMetaRows({ orderId, order, design, locale })
    }
  },

  // HTML kitchen/bar ticket for system printers (printing + preview).
  _kitchenSystemHtml(ticket) {
    const { locale = 'en', items, design, paperWidth } = ticket
    return this._formatSystemHtml({
      ...this._kitchenHeading(ticket),
      locale,
      items: items.map((i) => ({
        qty: i.pendingQty,
        qtyLabel: i.soldByWeight ? kitchenQuantity(i.pendingQty, true) : undefined,
        soldByWeight: !!i.soldByWeight,
        name: i.itemName,
        price: null,
        modifiers: i.modifiers,
        notes: design.showItemNotes ? i.notes : null
      })),
      totals: [],
      footer: design.footerText || '',
      paperWidth
    })
  },

  /**
   * The kitchen ticket: laid out like the customer's (_formatCustomerTicket), without prices and with the products
   * big, since it is read from a rail and not from the hand.
   */
  _formatKitchenOrderTicket(ticket) {
    const { items, design, paperWidth } = ticket
    const { title, rows } = this._kitchenHeading(ticket)
    const width = getTicketWidth(paperWidth)
    const parts = []
    const cmd = (...bytes) => parts.push(Buffer.from(bytes))
    const txt = (str) => parts.push(Buffer.from(str, 'utf8'))
    const rule = (thickness) => parts.push(ruleRaster(paperWidth, thickness))
    const align = (n) => cmd(ESC, 0x61, n)
    const bold = (on) => cmd(ESC, 0x45, on ? 1 : 0)
    const row = (label, value) => {
      const [first, ...rest] = wrapText(String(value), width - label.length - 2)
      txt(`${label}: ${first.padStart(width - label.length - 2)}\n`)
      for (const line of rest) txt(`${line.padStart(width)}\n`)
    }

    cmd(ESC, 0x40)
    align(1)
    bold(true)
    cmd(GS, 0x21, 0x11)
    for (const line of wrapText(title, width / 2)) txt(`${line}\n`)
    cmd(GS, 0x21, 0x00)
    bold(false)
    align(0)
    rule(4)

    for (const [label, value] of rows) row(label, value)
    if (rows.length) rule(4)

    items.forEach((item, i) => {
      if (i > 0) rule()
      writeKitchenItem(
        { cmd, txt },
        { label: kitchenQtyLabel(item.pendingQty, !!item.soldByWeight), item, design, width }
      )
    })
    rule(4)

    if (design.footerText) {
      align(1)
      for (const line of wrapText(design.footerText, width)) txt(`${line}\n`)
      align(0)
    }

    txt('\n\n\n')
    cmd(GS, 0x56, 0x42, 0x03)
    return Buffer.concat(parts)
  },

  _kitchenMetaRows({ orderId, order, design, locale }) {
    const t = (key) => ticketText(locale, key)
    const orderNum = orderId ? orderId.slice(-6).toUpperCase() : '------'
    return [
      ...(design.showOrderNumber ? [[t('order'), `#${orderNum}`]] : []),
      ...(design.showDate ? [[t('date'), formatTicketDate(new Date(), locale)]] : []),
      ...(design.showTableName && order?.tableName ? [[t('table'), order.tableName]] : []),
      ...(design.showStaffName && order?.userName ? [[t('staff'), order.userName]] : [])
    ]
  }
}
