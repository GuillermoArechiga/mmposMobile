// COPY of mmPosApp/src/main/db/services/print.service.js (npm run engine). Do not edit here.
import { Buffer } from '../../../../platform/buffer.js'
import net from '../../../../platform/desktopOnly.js'
import { BrowserWindow } from '../../../../platform/electron.js'
import ExcelJS from '../../../../platform/exceljs.js'
import QRCode from '../../../../platform/desktopOnly.js'
import { db } from '../../../../platform/database.js'
import { getTaxConfig } from './saleAmounts.js'
import { DeviceService } from './device.service.js'
import { ShiftExpenseService } from './shiftExpense.service.js'
import { PaymentMethodService } from './paymentMethod.service.js'
import { buildPaymentTiles } from '../../../shared/paymentTiles.js'
import { notifyDisplayChange } from '../../lib/displayChangeEmitter.js'
import { kitchenQuantity } from '../../../shared/kitchenQuantity.js'
import { formatMoney as formatCurrencyAmount } from '../../../shared/currencies.js'
import { getShiftCloseExtras } from './shiftCloseReport.js'
import { isDefaultFooter, isDefaultStationTitle } from './ticketDefaults.js'
import { decodeEscPos } from './escposPreview.js'
import { getTicketLogo } from './ticketLogo.js'
import { getBusinessLogo } from './businessLogo.js'
import { renderTicketHtml } from './ticketHtml.js'
import { ruleRaster } from './ticketRule.js'
import { toPrinterText } from './printerText.js'
import { printerCopies } from '../../../shared/printerAddress.js'
import {
  TICKET_STYLE_KEY,
  applyEscPosStyle,
  applyHtmlStyle,
  normalizeTicketStyle
} from './ticketStyle.js'
import { listStations, stationForItem } from './kitchen.service.js'
import {
  isFacturamaActiveForLocation,
  getPublicInvoiceForOrder
} from '../../lib/facturamaInvoice.js'

// ─── ESC/POS constants ────────────────────────────────────────────────────────
const ESC = 0x1b
const GS = 0x1d
const LF = 0x0a // eslint-disable-line no-unused-vars

// Signature at the bottom of customer tickets: logo, name and address.
export const BRAND_NAME = 'mmPOS'
export const BRAND_URL = 'https://mmpos.cc'

// The ONE rule for quantities on every ticket. Sold-by-weight items carry a
// fractional kg quantity — "0.500 kg" (gram precision, like the scale) reads
// correctly, "0.5x" does not. Everything else prints at most 2 decimals, so a
// stored 2.424234234124 or float noise like 2.0000000001 never reaches paper.
function formatQtyLabel(quantity, soldByWeight, sep = 'x') {
  return soldByWeight ? `${Number(quantity ?? 0).toFixed(3)} kg` : `${formatQty(quantity)}${sep}`
}

// The kitchen reads what its screen shows: "350 g", not the receipt's "0.350 kg".
function kitchenQtyLabel(quantity, soldByWeight) {
  return soldByWeight ? kitchenQuantity(quantity, true) : formatQtyLabel(quantity, false)
}

// Raw ESC/POS "GS ( k" QR command sequence — supported natively by the large
// majority of Epson-compatible thermal printers (the de facto POS standard),
// so the printer renders the QR itself; no image rendering needed here.
export function buildQrEscPos(data, { moduleSize = 6, errorCorrection = 'M' } = {}) {
  const bytes = Buffer.from(data, 'utf8')
  const storeLen = bytes.length + 3
  const pL = storeLen & 0xff
  const pH = (storeLen >> 8) & 0xff
  const ecLevel = { L: 0x30, M: 0x31, Q: 0x32, H: 0x33 }[errorCorrection] ?? 0x31

  return Buffer.concat([
    // Select model 2
    Buffer.from([GS, 0x28, 0x6b, 0x04, 0x00, 0x31, 0x41, 0x32, 0x00]),
    // Module size
    Buffer.from([GS, 0x28, 0x6b, 0x03, 0x00, 0x31, 0x43, moduleSize]),
    // Error correction level
    Buffer.from([GS, 0x28, 0x6b, 0x03, 0x00, 0x31, 0x45, ecLevel]),
    // Store data
    Buffer.from([GS, 0x28, 0x6b, pL, pH, 0x31, 0x50, 0x30]),
    bytes,
    // Print stored symbol
    Buffer.from([GS, 0x28, 0x6b, 0x03, 0x00, 0x31, 0x51, 0x30])
  ])
}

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

// ─── Currency helper (reads from local business row) ─────────────────────────
function normalizeTicketLocale(value) {
  const locale = String(value ?? '')
    .trim()
    .toLowerCase()
  return locale.startsWith('es') ? 'es' : 'en'
}

function getBusinessProfile() {
  try {
    return (
      db.get(
        `SELECT name, address, language, currency, ticketLogo
         FROM business
         WHERE deletedAt IS NULL
         ORDER BY updatedAt DESC, createdAt DESC
         LIMIT 1`
      ) ?? {}
    )
  } catch {
    return {}
  }
}

// The device's print style (spacing / size / font) — see ticketStyle.js.
export function getTicketStyle() {
  try {
    const row = db.get(`SELECT value FROM app_config WHERE key = ? LIMIT 1`, [TICKET_STYLE_KEY])
    return normalizeTicketStyle(row?.value ? JSON.parse(row.value) : {})
  } catch {
    return normalizeTicketStyle({})
  }
}

export function saveTicketStyle(style) {
  const next = normalizeTicketStyle(style)
  db.run(
    `INSERT INTO app_config (key, value, updatedAt) VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updatedAt = excluded.updatedAt`,
    [TICKET_STYLE_KEY, JSON.stringify(next), new Date().toISOString()]
  )
  return next
}

function getBusinessCurrency() {
  return getBusinessProfile()?.currency ?? 'USD'
}

function getLocationProfile(locationId) {
  if (!locationId) return null
  try {
    return (
      db.get(
        `SELECT name, address, city, state, zipCode, country, phone
         FROM location
         WHERE id = ? AND deletedAt IS NULL
         LIMIT 1`,
        [locationId]
      ) ?? null
    )
  } catch {
    return null
  }
}

function formatMoney(value, currency = 'USD', locale = 'en') {
  // Some countries put special spaces and apostrophes inside an amount, which
  // thermal printers cannot print.
  return formatCurrencyAmount(value, currency, normalizeTicketLocale(locale))
    .replace(/[\u00a0\u202f]/g, ' ')
    .replace(/\u2019/g, "'")
}

const TICKET_TEXT = {
  en: {
    receipt: 'RECEIPT',
    preTicket: 'PRE-CHECK',
    order: 'Order',
    table: 'Table',
    staff: 'Staff',
    operator: 'Operator',
    date: 'Date',
    item: 'Item',
    qty: 'Qty',
    amount: 'Amount',
    subtotal: 'Subtotal',
    priceWithoutTax: 'Price before tax',
    tax: 'Tax',
    discount: 'Discount',
    payment: 'Payment',
    cash: 'Cash',
    card: 'Card',
    wallet: 'Wallet',
    online: 'Online',
    other: 'Other',
    total: 'TOTAL',
    pendingPayment: 'Pending payment',
    thankYou: 'Thank you for your visit!',
    phone: 'Tel',
    location: 'Location',
    kitchenOrder: 'KITCHEN ORDER',
    barOrder: 'BAR ORDER',
    shiftClose: 'SHIFT CLOSE REPORT',
    shiftNumber: 'Shift #',
    openedBy: 'Opened by',
    openedAt: 'Opened at',
    closedAt: 'Closed at',
    payments: 'PAYMENTS',
    onlineWallet: 'Online / Wallet',
    cashSession: 'CASH SESSION',
    openingCash: 'Opening Cash',
    cashSales: 'Cash Sales',
    cashExpenses: 'Cash expenses',
    others: 'Others',
    sales: 'SALES',
    totalSales: 'Total sales',
    discounts: 'Discounts',
    topProducts: 'Top 5 products',
    averageTicket: 'Average ticket',
    voids: 'CANCELLATIONS & REMOVALS',
    canceledOrders: 'Canceled orders',
    removedItems: 'Removed products',
    cashierSignature: 'Cashier signature',
    supervisorSignature: 'Supervisor signature',
    balanced: 'Balanced',
    short: 'Short',
    over: 'Over',
    expectedCash: 'Expected Cash',
    closingCash: 'Closing Cash',
    difference: 'Difference',
    orders: 'ORDERS',
    totalOrders: 'Total orders',
    paidOrders: 'Paid orders',
    inventoryList: 'INVENTORY LIST',
    products: 'Products',
    negativeStock: 'Negative stock (check)',
    checkCount: 'check',
    category: 'Category',
    min: 'Min',
    max: 'Max',
    updated: 'Updated',
    status: 'Status',
    badgeOut: 'Out',
    badgeLow: 'Low',
    badgeOk: 'OK',
    cost: 'Cost',
    price: 'Price',
    needInvoice: 'Need an invoice?',
    scanForInvoice: 'Scan the code with your phone and fill in your tax details.',
    invoiceDeadline: 'You have {days} days: until {date}.',
    invoiceLastDay: 'You have until {date}.'
  },
  es: {
    receipt: 'RECIBO',
    preTicket: 'PRE-CUENTA',
    order: 'Orden',
    table: 'Mesa',
    staff: 'Atendió',
    operator: 'Operador',
    date: 'Fecha',
    item: 'Artículo',
    qty: 'Cant',
    amount: 'Importe',
    subtotal: 'Subtotal',
    priceWithoutTax: 'Precio sin impuesto',
    tax: 'Impuesto',
    discount: 'Descuento',
    payment: 'Pago',
    cash: 'Efectivo',
    card: 'Tarjeta',
    wallet: 'Billetera',
    online: 'En línea',
    other: 'Otro',
    total: 'TOTAL',
    pendingPayment: 'Pago pendiente',
    thankYou: '¡Gracias por su visita!',
    phone: 'Tel',
    location: 'Ubicación',
    kitchenOrder: 'ORDEN DE COCINA',
    barOrder: 'ORDEN DE BAR',
    shiftClose: 'REPORTE DE CIERRE',
    shiftNumber: 'Turno #',
    openedBy: 'Abierto por',
    openedAt: 'Abierto a las',
    closedAt: 'Cerrado a las',
    payments: 'PAGOS',
    onlineWallet: 'En línea / Billetera',
    cashSession: 'SESIÓN DE CAJA',
    openingCash: 'Efectivo inicial',
    cashSales: 'Ventas en efectivo',
    cashExpenses: 'Gastos de caja',
    others: 'Otros',
    sales: 'VENTAS',
    totalSales: 'Venta total',
    discounts: 'Descuentos',
    topProducts: 'Top 5 productos',
    averageTicket: 'Ticket promedio',
    voids: 'CANCELACIONES Y ELIMINADOS',
    canceledOrders: 'Órdenes canceladas',
    removedItems: 'Productos eliminados',
    cashierSignature: 'Firma cajero',
    supervisorSignature: 'Firma supervisor',
    balanced: 'Caja cuadrada',
    short: 'Faltante',
    over: 'Sobrante',
    expectedCash: 'Efectivo esperado',
    closingCash: 'Efectivo de cierre',
    difference: 'Diferencia',
    orders: 'ÓRDENES',
    totalOrders: 'Total órdenes',
    paidOrders: 'Órdenes pagadas',
    inventoryList: 'LISTA DE INVENTARIO',
    products: 'Productos',
    negativeStock: 'Stock negativo (revisar)',
    checkCount: 'revisar',
    category: 'Categoría',
    min: 'Mín',
    max: 'Máx',
    updated: 'Actualizado',
    status: 'Estatus',
    badgeOut: 'Agotado',
    badgeLow: 'Bajo',
    badgeOk: 'OK',
    cost: 'Costo',
    price: 'Precio',
    needInvoice: '¿Necesitas factura?',
    scanForInvoice: 'Escanea el código con tu celular y llena tus datos fiscales.',
    invoiceDeadline: 'Tienes {days} días: hasta el {date}.',
    invoiceLastDay: 'Tienes hasta el {date}.'
  }
}

function ticketText(locale, key) {
  const lang = normalizeTicketLocale(locale)
  return TICKET_TEXT[lang]?.[key] ?? TICKET_TEXT.en[key] ?? key
}

// Inventory list line: "Name - Variation", and negative stock flagged so it
// stands out on a sheet used to count shelves (it means a count is wrong).
function inventoryLineName(item, locale) {
  const name = item.variationName ? `${item.itemName} - ${item.variationName}` : item.itemName
  return Number(item.quantity ?? 0) < 0 ? `${name} (${ticketText(locale, 'checkCount')})` : name
}

function inventoryFooterRows(items, locale) {
  const negative = items.filter((i) => Number(i.quantity ?? 0) < 0).length
  return [
    [ticketText(locale, 'products'), items.length],
    ...(negative ? [[ticketText(locale, 'negativeStock'), negative]] : [])
  ]
}

// Whole numbers as-is, anything fractional with at most 2 decimals.
function formatQty(q) {
  return String(Math.round(Number(q ?? 0) * 100) / 100)
}

// Balanced / short / over — the cash count verdict, as the shift screen shows it.
function cashResultText(difference, locale) {
  if (Math.abs(difference) < 0.005) return ticketText(locale, 'balanced')
  return ticketText(locale, difference < 0 ? 'short' : 'over')
}

function signedMoney(value, locale) {
  return (value >= 0 ? '+' : '') + formatMoney(value, getBusinessCurrency(), locale)
}

function formatTicketDate(value = new Date(), locale = 'en') {
  const intlLocale = normalizeTicketLocale(locale) === 'es' ? 'es-MX' : 'en-US'
  try {
    return new Intl.DateTimeFormat(intlLocale, {
      year: '2-digit',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit'
    }).format(new Date(value))
  } catch {
    return String(value ?? '')
  }
}

// Address and phone under the business name. The business and its only location
// often hold the same address: a line another one already contains is left out.
function businessContactLines({ business, location, design, locale }) {
  const showAddress = design?.showAddress ?? true
  const showPhone = design?.showPhone ?? true
  const place = [[location?.city, location?.state].filter(Boolean).join(', '), location?.zipCode]
  const lines = [
    ...(showAddress ? [business?.address, location?.address, place.filter(Boolean).join(' ')] : []),
    showPhone && location?.phone && `${ticketText(locale, 'phone')}: ${location.phone}`
  ].filter(Boolean)
  const key = (line) => line.trim().toLowerCase()
  return lines.filter(
    (line, i) =>
      !lines.some((other, j) => (key(other) === key(line) ? j < i : key(other).includes(key(line))))
  )
}

// "2 × $15.00" under a product ("0.500 kg × $120.00" when weighed). The price
// is left out when it doesn't multiply back to the amount charged.
function quantityLine({ qty, soldByWeight, price }, { money, locale }) {
  const quantity = Number(qty ?? 0)
  const amount = Number(price ?? 0)
  const unit = Math.round((amount / quantity) * 100) / 100
  // A kilo's price is rounded, so more kilos may be some cents away.
  const tolerance = soldByWeight ? 0.005 * (quantity + 1) : 0.005
  if (quantity > 0 && Math.abs(unit * quantity - amount) <= tolerance) {
    return `${formatQtyLabel(qty, soldByWeight, '')} × ${money(unit)}`
  }
  return `${ticketText(locale, 'qty')}: ${formatQtyLabel(qty, soldByWeight, '')}`
}

// "You have 30 days: until 27/01/27", from the deadline the server gave.
function invoiceDeadlineText({ order, expiresAt, locale }) {
  if (!expiresAt) return ''
  const days = Math.floor(
    (new Date(expiresAt) - new Date(order.createdAt ?? Date.now())) / 86_400_000
  )
  const date = new Date(expiresAt).toLocaleDateString(
    normalizeTicketLocale(locale) === 'es' ? 'es-MX' : 'en-US',
    { year: 'numeric', month: '2-digit', day: '2-digit' }
  )
  const key = days > 1 ? 'invoiceDeadline' : 'invoiceLastDay'
  return ticketText(locale, key).replace('{days}', days).replace('{date}', date)
}

// The price of an extra is already in its line's amount, so it stays beside its name.
function modifierLabel(modifier, money) {
  const prefix = modifier.action === 'NO' ? 'NO' : modifier.action === 'EXTRA' ? '+' : '-'
  const price = Number(modifier.price ?? 0)
  return `${prefix} ${modifier.name ?? ''}${price > 0 ? ` ${money(price)}` : ''}`.trim()
}

// What the cook must know about an extra: never its price.
function kitchenModifierLabel({ action, name }) {
  return `${action === 'NO' ? 'NO' : action === 'EXTRA' ? '+' : '*'} ${name ?? ''}`.trim()
}

const withVariation = ({ itemName, variationName }) =>
  variationName ? `${itemName} (${variationName})` : itemName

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

function getTicketWidth(paperWidth) {
  return paperWidth === 58 ? 32 : 48
}

function textWidth(value) {
  return String(value ?? '').length
}

function wrapText(value, width) {
  const words = String(value ?? '')
    .split(/\s+/)
    .filter(Boolean)
  const lines = []
  let line = ''

  for (const word of words) {
    if (!line) {
      line = word
      continue
    }
    if (textWidth(`${line} ${word}`) <= width) {
      line = `${line} ${word}`
    } else {
      lines.push(line)
      line = word
    }
  }

  if (line) lines.push(line)
  return lines.length ? lines.flatMap((line) => line.match(new RegExp(`.{1,${width}}`, 'g'))) : ['']
}

// ─── Fallback design defaults (avoid circular dep with printer.service) ────────
const DESIGN_DEFAULTS = {
  kitchen: {
    headerText: 'KITCHEN ORDER',
    showOrderNumber: true,
    showDate: true,
    showTableName: true,
    showStaffName: true,
    showItemNotes: true,
    footerText: ''
  },
  bar: {
    headerText: 'BAR ORDER',
    showOrderNumber: true,
    showDate: true,
    showTableName: true,
    showStaffName: true,
    showItemNotes: true,
    footerText: ''
  },
  final: {
    headerText: '',
    showAddress: true,
    showPhone: false,
    showOrderNumber: true,
    showDate: true,
    showTableName: true,
    showStaffName: true,
    showItemNotes: true,
    showTax: true,
    showDiscount: true,
    showPaymentMethod: true,
    footerText: ''
  },
  pre_check: {
    headerText: '',
    showAddress: true,
    showPhone: false,
    showOrderNumber: true,
    showDate: true,
    showTableName: true,
    showStaffName: true,
    showItemNotes: true,
    showTax: true,
    showDiscount: true,
    showPaymentMethod: false,
    footerText: ''
  },
  // The shift-close report reuses the shared design columns (no schema change):
  //   headerText → title · showAddress/showPhone → location header
  //   showOrderNumber → shift number · showDate → opened/closed times
  //   showStaffName → opened by · showItemNotes → top products
  //   showTax → cancellations & removals · footerText → note under the closing date
  // Everything on by default = the ticket exactly as it printed before it was designable.
  shift_close: {
    headerText: '',
    showAddress: true,
    showPhone: true,
    showOrderNumber: true,
    showDate: true,
    showTableName: false,
    showStaffName: true,
    showItemNotes: true,
    showTax: true,
    showDiscount: true,
    showPaymentMethod: true,
    footerText: ''
  }
}

/** A finished ticket, as many times as its printer is set to print each one. */
export const withCopies = (ticket, copies) =>
  Buffer.concat(Array.from({ length: printerCopies(copies) }, () => Buffer.from(ticket)))

export class PrintService {
  // ─── Lazy migrations (run on first method call, after db.init()) ─────────────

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

  // ─── Public entry point ─────────────────────────────────────────────────────

  /**
   * Called right after a new item is added to an order.
   * Looks up the item's assigned printer, formats an ESC/POS ticket,
   * and sends it to the printer. All errors are caught and logged —
   * this never throws so it can be safely fire-and-forgotten.
   */
  async printOrderItem({ orderId, itemId, orderItemId, quantity = 1, notes = null }) {
    try {
      this._ensureMigrations()
      // 1. Item → printer assignment
      const item = db.get(
        `SELECT id, name, printerId, soldByWeight FROM item WHERE id = ? AND deletedAt IS NULL`,
        [itemId]
      )
      if (!item?.printerId) return

      const printer = db.get(
        `SELECT * FROM printer WHERE id = ? AND isActive = 1 AND deletedAt IS NULL`,
        [item.printerId]
      )
      if (!printer) return

      // 2. The line of the order it went to, with its size and extras
      const line = db.get(
        `SELECT oi.id, iv.name AS variationName
         FROM order_item oi
         LEFT JOIN item_variation iv ON iv.id = oi.variationId
         WHERE oi.orderId = ? AND oi.isActive = 1 AND oi.deletedAt IS NULL
           AND ${orderItemId ? 'oi.id' : 'oi.itemId'} = ?
         ORDER BY oi.createdAt DESC LIMIT 1`,
        [orderId, orderItemId ?? itemId]
      )
      const itemName = withVariation({ itemName: item.name, variationName: line?.variationName })
      const modifiers = line ? (this._modifiersByOrderItem([line.id]).get(line.id) ?? []) : []

      // 3. Order context (table, staff)
      const order = db.get(
        `SELECT o.id,
                rt.name AS tableName,
                u.name  AS userName
         FROM "order" o
         LEFT JOIN restaurant_table rt ON o.tableId = rt.id
         LEFT JOIN "user" u            ON o.userId  = u.id
         WHERE o.id = ?`,
        [orderId]
      )

      // 4. Ticket kind from printer station/type
      const kind = this._resolveKind(printer)

      // 5. Ticket design (DB or fallback)
      const design = this._loadDesign(kind)

      // 6. Format ESC/POS buffer
      const locale = this._ticketLocale()
      const buffer = this._formatKitchenTicket({
        kind,
        locale,
        itemName,
        modifiers,
        quantity,
        soldByWeight: !!item.soldByWeight,
        notes,
        orderId,
        order,
        design,
        paperWidth: printer.paperWidth ?? 80
      })

      // 7. Send
      if (printer.connection === 'system' && printer.systemName) {
        const html = this._kitchenSystemHtml({
          kind,
          locale,
          items: [
            { itemName, modifiers, notes, soldByWeight: !!item.soldByWeight, pendingQty: quantity }
          ],
          orderId,
          order,
          design,
          paperWidth: printer.paperWidth ?? 80
        })
        await this._sendSystem(printer, html)
      } else {
        await this._send(printer, buffer)
      }
      console.log(
        `[Print] ✅ "${item.name}" ×${quantity} → "${printer.name}" (${printer.connection})`
      )

      // 8. Track how much was sent so Kitchen button only prints the remainder
      if (line) {
        db.run(`UPDATE order_item SET sentQuantity = sentQuantity + ? WHERE id = ?`, [
          quantity,
          line.id
        ])
        notifyDisplayChange({ kind: 'pos' })
      }
    } catch (err) {
      console.error(`[Print] ❌ printOrderItem failed:`, err.message)
    }
  }

  /**
   * Prints a consolidated kitchen order ticket for all active items in the order.
   * Groups items by their assigned printer and sends one ticket per printer.
   * `failed`: the printers that did not print. Their items stay unsent, so asking again prints those and no others.
   */
  async printKitchenOrder(orderId) {
    const failed = []
    try {
      this._ensureMigrations()
      console.log(`[Print] 🔍 Kitchen button pressed — order: ${orderId}`)

      const allItems = db.all(
        `SELECT oi.id, oi.itemId, oi.quantity, oi.soldByWeight, COALESCE(oi.sentQuantity, 0) AS sentQuantity, oi.notes, i.name AS itemName, i.printerId, i.categoryId,
                iv.name AS variationName
         FROM order_item oi
         JOIN item i ON oi.itemId = i.id
         LEFT JOIN item_variation iv ON iv.id = oi.variationId
         WHERE oi.orderId = ? AND oi.isActive = 1 AND oi.deletedAt IS NULL`,
        [orderId]
      )
      console.log(
        `[Print] 📋 Items in order:`,
        allItems.map(
          (r) =>
            `${r.itemName} qty=${r.quantity} sent=${r.sentQuantity} printer=${r.printerId ?? 'none'}`
        )
      )

      const rows = allItems.filter((r) => r.quantity - r.sentQuantity > 0)
      if (!rows.length) {
        console.log(`[Print] ⚠️  All items already sent to kitchen`)
        return { failed }
      }

      // Fallback: kitchen-type printer for items with no specific printer assigned
      const kitchenFallback = db.get(
        `SELECT * FROM printer WHERE type = 'kitchen' AND isActive = 1 AND deletedAt IS NULL ORDER BY isDefault DESC, createdAt DESC LIMIT 1`
      )
      console.log(
        `[Print] 🖨️  Kitchen fallback printer: ${kitchenFallback ? `"${kitchenFallback.name}" (${kitchenFallback.connection})` : 'none configured'}`
      )

      const order = db.get(
        `SELECT o.id,
                rt.name AS tableName,
                u.name  AS userName
         FROM "order" o
         LEFT JOIN restaurant_table rt ON o.tableId = rt.id
         LEFT JOIN "user" u            ON o.userId  = u.id
         WHERE o.id = ?`,
        [orderId]
      )

      const modifiers = this._modifiersByOrderItem(rows.map((row) => row.id))

      // One ticket per place it is prepared: the product's own printer, else its station's (with the station's name
      // on it, as two stations may share a printer), else the kitchen printer. One that was turned off or deleted
      // is passed over, so nothing is left unprinted.
      const stations = listStations()
      const activePrinter = (id) =>
        id
          ? db.get(`SELECT * FROM printer WHERE id = ? AND isActive = 1 AND deletedAt IS NULL`, [
              id
            ])
          : null
      const byPrinter = new Map()
      for (const row of rows) {
        const own = activePrinter(row.printerId)
        const station = own
          ? null
          : stations.find((s) => s.id === stationForItem(row, stations) && s.printerId)
        const stationPrinter = activePrinter(station?.printerId)
        const printer = own ?? stationPrinter ?? kitchenFallback
        if (!printer) continue
        const stationName = stationPrinter ? station.name : null
        const key = `${printer.id}|${stationName ?? ''}`
        if (!byPrinter.has(key)) byPrinter.set(key, { printer, stationName, items: [] })
        byPrinter.get(key).items.push({
          ...row,
          itemName: withVariation(row),
          modifiers: modifiers.get(row.id) ?? [],
          pendingQty: row.quantity - row.sentQuantity
        })
      }

      for (const { printer, stationName, items } of byPrinter.values()) {
        const kind = this._resolveKind(printer)
        const design = this._loadDesign(kind)
        const locale = this._ticketLocale()
        const buffer = this._formatKitchenOrderTicket({
          kind,
          locale,
          stationName,
          items,
          orderId,
          order,
          design,
          paperWidth: printer.paperWidth ?? 80
        })
        const itemLines = items
          .map((i) => `  · ${kitchenQtyLabel(i.pendingQty, !!i.soldByWeight)} ${i.itemName}`)
          .join('\n')
        console.log(
          `[Print] 🖨️  Sending to "${printer.name}" (${printer.connection}):\n${itemLines}`
        )
        // One printer that is off must not leave the other places without their ticket.
        try {
          if (printer.connection === 'system' && printer.systemName) {
            const html = this._kitchenSystemHtml({
              kind,
              locale,
              stationName,
              items,
              orderId,
              order,
              design,
              paperWidth: printer.paperWidth ?? 80
            })
            await this._sendSystem(printer, html)
          } else {
            await this._send(printer, buffer)
          }
        } catch (err) {
          console.error(`[Print] ❌ Kitchen ticket → "${printer.name}" failed:`, err.message)
          failed.push(printer.name)
          continue
        }
        console.log(`[Print] ✅ Kitchen ticket (${items.length} items) → "${printer.name}")`)

        for (const item of items) {
          db.run(`UPDATE order_item SET sentQuantity = quantity WHERE id = ?`, [item.id])
        }
        notifyDisplayChange({ kind: 'pos' }) // the tills mark what was sent
      }
    } catch (err) {
      console.error(`[Print] ❌ printKitchenOrder failed:`, err.message)
    }
    return { failed: [...new Set(failed)] }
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
  }

  /**
   * Prints a payload from getCustomerTicketPayload on this device's receipt
   * printer. Silently no-ops without a payload or printer (the cashier flow
   * must never fail because a ticket could not print).
   */
  async printCustomerTicketPayload(payload, printer = this._resolveReceiptPrinter()) {
    if (!payload?.order || !printer) return
    const { kind, order, items, payments, business, location, design, locale, operator } = payload
    const paperWidth = printer.paperWidth ?? 80

    if (printer.connection === 'system' && printer.systemName) {
      const invoiceQrDataUrl = payload.invoiceUrl
        ? await QRCode.toDataURL(payload.invoiceUrl, { margin: 1, width: 480 }).catch(() => null)
        : null
      const html = this._customerSystemHtml({
        kind,
        order,
        items,
        payments,
        business,
        location,
        design,
        locale,
        operator,
        paperWidth,
        invoiceQrDataUrl,
        invoiceExpiresAt: payload.invoiceExpiresAt
      })
      await this._sendSystem(printer, html, payload.ticketStyle)
    } else {
      const ticket = { order, items, business, location, design, locale, operator, paperWidth }
      const buffer =
        kind === 'final'
          ? this._formatReceiptTicket({
              ...ticket,
              payments,
              invoiceUrl: payload.invoiceUrl,
              invoiceExpiresAt: payload.invoiceExpiresAt
            })
          : this._formatPreTicket(ticket)
      await this._send(printer, buffer, payload.ticketStyle)
    }
    const label = kind === 'final' ? 'Receipt' : 'Pre-ticket'
    console.log(`[Print] ✅ ${label} → "${printer.name}" (${printer.connection})`)
  }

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
  }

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
  }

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
  }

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
  }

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
  }

  /**
   * Prints a shift-close payload on this device's receipt printer. Throws if
   * no printer is configured so the caller can surface it to the user.
   */
  async printShiftClosePayload(payload) {
    const { data, business, design, locale, ticketStyle } = payload
    const printer = this._resolveReceiptPrinter()
    if (!printer) throw new Error('No printer configured')

    if (printer.connection === 'system' && printer.systemName) {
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
  }

  /**
   * Prints a shift-close summary ticket on the default receipt printer.
   * Throws if no printer is configured so the caller can surface it to the user.
   */
  async printShiftClose(shiftId) {
    await this.printShiftClosePayload(this.getShiftClosePayload(shiftId))
  }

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

    if (printer.connection === 'system' && printer.systemName) {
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
  }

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
  }

  // ─── Private helpers ────────────────────────────────────────────────────────

  // Business language for tickets built without a customer-ticket data load.
  _ticketLocale() {
    try {
      return normalizeTicketLocale(getBusinessProfile()?.language)
    } catch {
      return 'en'
    }
  }

  // Kitchen/bar title: what the owner typed, else the stock one in the
  // business language (a stock English/Spanish text never pins the language).
  _stationTitle(kind, design, locale) {
    const custom = String(design?.headerText ?? '').trim()
    if (custom && !isDefaultStationTitle(kind, custom)) return custom
    return ticketText(locale, kind === 'bar' ? 'barOrder' : 'kitchenOrder')
  }

  _resolveKind(printer) {
    const station = (printer.station ?? '').toLowerCase()
    if (station.includes('bar')) return 'bar'
    // kitchen type or kitchen/expo in station name
    if (printer.type === 'kitchen' || station.includes('kitchen') || station.includes('expo'))
      return 'kitchen'
    return 'kitchen'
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

  // HTML version of the customer receipt / pre-check for system printers —
  // shared by printing and the designer's preview so they can't drift apart.
  _customerSystemHtml({
    kind,
    order,
    items,
    payments,
    business,
    location,
    design,
    locale,
    operator,
    paperWidth,
    invoiceQrDataUrl = null,
    invoiceExpiresAt = null
  }) {
    return this._formatSystemHtml({
      title: this._customerTicketTitle(kind, design, locale),
      business,
      location,
      design,
      rows: this._customerMetaRows({ order, design, locale, operator }),
      items: this._customerItems(items),
      totals: this._customerTotals({ order, payments, design, locale, kind }),
      footer: this._customerFooter(kind, design, locale),
      paperWidth,
      locale,
      invoiceQrDataUrl,
      invoiceDeadline: invoiceDeadlineText({ order, expiresAt: invoiceExpiresAt, locale }),
      poweredBy: true
    })
  }

  // HTML kitchen/bar ticket for system printers (printing + preview).
  _kitchenSystemHtml({
    kind = 'kitchen',
    locale = 'en',
    stationName = null,
    items,
    orderId,
    order,
    design,
    paperWidth
  }) {
    return this._formatSystemHtml({
      title: stationName ?? this._stationTitle(kind, design, locale),
      locale,
      rows: this._kitchenMetaRows({ orderId, order, design, locale }),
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
  }

  /**
   * What the designer's live preview shows: the ticket built by the SAME
   * formatter the printer uses, with this device's real business, location,
   * currency and cashier, and the last real sale of this location (or real
   * catalog products when nothing was sold yet). `design` is the unsaved form,
   * so toggles show up immediately. Returns styled text lines, not bytes.
   */
  previewTicket({ kind = 'final', design = {}, posType, operatorUserId = null, style, mode } = {}) {
    const ticketStyle = style ? normalizeTicketStyle(style) : getTicketStyle()
    const type = String(posType ?? this._getPosType()).toUpperCase()
    const device = (() => {
      try {
        return new DeviceService().getSelf()
      } catch {
        return null
      }
    })()
    const locationId = device?.locationId ?? null
    const business = getBusinessProfile()
    const locale = normalizeTicketLocale(business.language)
    const location = getLocationProfile(locationId)
    const printer =
      db.get(
        `SELECT paperWidth, connection, systemName FROM printer WHERE type = 'receipt' AND isActive = 1 AND deletedAt IS NULL ORDER BY isDefault DESC, createdAt DESC LIMIT 1`
      ) ??
      db.get(
        `SELECT paperWidth, connection, systemName FROM printer WHERE isActive = 1 AND deletedAt IS NULL LIMIT 1`
      )
    const paperWidth = printer?.paperWidth ?? 80
    // Which output to show: what the receipt printer really receives, unless
    // the designer asks for the other one.
    const printerMode =
      printer?.connection === 'system' && printer?.systemName ? 'system' : 'thermal'
    const outputMode = mode === 'system' || mode === 'thermal' ? mode : printerMode

    // Saved design + unsaved edits, with the same coercions printing applies.
    const saved = this._loadDesign(kind === 'bar' ? 'bar' : kind, type)
    const merged = { ...saved, ...design }
    for (const key of Object.keys(merged)) {
      if (key.startsWith('show')) merged[key] = Boolean(merged[key])
    }
    if (type === 'RETAIL') merged.showTableName = false

    if (kind === 'product') {
      const item = db.get(
        `SELECT name, sku, barcode, price FROM item
         WHERE deletedAt IS NULL AND isActive = 1 AND COALESCE(price, 0) > 0
         ORDER BY updatedAt DESC LIMIT 1`
      )
      return {
        kind,
        business: business?.name ?? null,
        headerText: merged.headerText ?? '',
        item: item
          ? {
              name: item.name,
              code: item.barcode || item.sku || null,
              priceLabel: formatMoney(item.price, getBusinessCurrency(), locale)
            }
          : null,
        source: item ? 'CATALOG' : 'SAMPLE'
      }
    }

    if (kind === 'shift_close') {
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
      let shiftData
      let shiftSource = 'ORDER'
      if (latest) {
        shiftData = this._collectShiftCloseData(latest.id)
        if (!shiftData.shift.closedAt) {
          shiftData.shift = { ...shiftData.shift, closedAt: new Date().toISOString() }
        }
      } else {
        shiftSource = 'SAMPLE'
        const operator = this._getTicketOperator(operatorUserId, null)
        const closedAt = new Date()
        const openedAt = new Date(closedAt.getTime() - 8 * 3600 * 1000)
        const totals = {
          cash: 1250,
          card: 840,
          wallet: 0,
          other: 0,
          total: 2090,
          byMethod: { CASH: 1250, CARD: 840 }
        }
        shiftData = {
          shift: {
            id: 'preview-shift-0000',
            openedAt: openedAt.toISOString(),
            closedAt: closedAt.toISOString()
          },
          cashSession: {
            openingCash: 500,
            cashSales: 1250,
            expectedCash: 1750,
            closingCash: 1750,
            difference: 0
          },
          expenses: [],
          expensesTotal: 0,
          totals,
          extras: {
            sales: {
              gross: 2090,
              discount: 0,
              discountCount: 0,
              net: 2090,
              tax: 0,
              paidCount: 18,
              averageTicket: 2090 / 18
            },
            topProducts: [],
            canceled: { count: 0, total: 0, orders: [] },
            removed: { count: 0, total: 0, lines: [] }
          },
          openedBy: operator ? { name: operator.name, lastName: '' } : null,
          location,
          orderCount: 18,
          paidOrderCount: 18
        }
      }
      const shiftArgs = { ...shiftData, design: merged, locale }
      const shiftColumns = paperWidth === 58 ? 32 : 42
      if (outputMode === 'system') {
        return {
          kind,
          mode: 'system',
          printerMode,
          html: applyHtmlStyle(
            this._shiftCloseSystemHtml({ ...shiftArgs, business, paperWidth }),
            ticketStyle
          ),
          paperWidth,
          style: ticketStyle,
          source: shiftSource
        }
      }
      const shiftBuffer = this._formatShiftCloseTicket({
        ...shiftArgs,
        paymentLines: this._shiftPaymentLines(shiftData.totals, locale),
        paperWidth
      })
      return {
        kind,
        mode: 'thermal',
        printerMode,
        lines: decodeEscPos(applyEscPosStyle(shiftBuffer, ticketStyle)),
        style: ticketStyle,
        columns: shiftColumns,
        paperWidth,
        source: shiftSource
      }
    }

    // The latest real sale here — restaurants prefer one served at a table.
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

    let data
    let source
    if (recent) {
      data = this._getCustomerTicketData(recent.id, { operatorUserId })
      source = 'ORDER'
    } else {
      // Nothing sold yet: up to three real products from the catalog.
      const products = db.all(
        `SELECT name, price FROM item WHERE deletedAt IS NULL AND isActive = 1 AND COALESCE(price, 0) > 0
         ORDER BY updatedAt DESC LIMIT 3`
      )
      const lines = (
        products.length ? products : [{ name: ticketText(locale, 'item'), price: 10 }]
      ).map((p, i) => ({
        itemName: p.name,
        quantity: i === 0 ? 2 : 1,
        unitPrice: Number(p.price),
        total: Number(p.price) * (i === 0 ? 2 : 1),
        subtotal: Number(p.price) * (i === 0 ? 2 : 1),
        modifiers: []
      }))
      const total = lines.reduce((sum, l) => sum + l.total, 0)
      const operator = this._getTicketOperator(operatorUserId, null)
      data = {
        order: {
          id: 'preview-000000',
          total,
          subtotal: total,
          tax: 0,
          discount: 0,
          tableName: type === 'RESTAURANT' ? `${ticketText(locale, 'table')} 1` : null,
          userName: operator?.name ?? null
        },
        items: lines,
        payments: [{ method: 'CASH', amount: total }],
        operator
      }
      source = products.length ? 'CATALOG' : 'SAMPLE'
    }

    const common = { ...data, business, location, design: merged, locale, paperWidth }

    const kitchenItems = data.items.map((i) => ({
      itemName: withVariation(i),
      pendingQty: i.quantity,
      soldByWeight: i.soldByWeight,
      modifiers: i.modifiers,
      notes: i.notes
    }))

    if (outputMode === 'system') {
      const html =
        kind === 'kitchen' || kind === 'bar'
          ? this._kitchenSystemHtml({
              kind,
              locale,
              items: kitchenItems,
              orderId: data.order.id,
              order: data.order,
              design: merged,
              paperWidth
            })
          : this._customerSystemHtml({
              ...common,
              kind: kind === 'pre_check' ? 'pre_check' : 'final',
              payments: kind === 'pre_check' ? [] : data.payments
            })
      return {
        kind,
        mode: 'system',
        printerMode,
        html: applyHtmlStyle(html, ticketStyle),
        paperWidth,
        style: ticketStyle,
        source
      }
    }

    let buffer
    if (kind === 'pre_check') buffer = this._formatPreTicket(common)
    else if (kind === 'kitchen' || kind === 'bar') {
      buffer = this._formatKitchenOrderTicket({
        kind,
        locale,
        items: kitchenItems,
        orderId: data.order.id,
        order: data.order,
        design: merged,
        paperWidth
      })
    } else buffer = this._formatReceiptTicket({ ...common, invoiceUrl: null })

    // The pictures of the ticket, in the order they are printed.
    const pictures = [getBusinessLogo(business), getTicketLogo()].filter(Boolean)
    const lines = decodeEscPos(applyEscPosStyle(buffer, ticketStyle))
    for (const line of lines.filter((l) => l.logo)) {
      const { dataUrl, width } = pictures.shift()
      line.logo = { dataUrl, width }
    }

    return {
      kind,
      mode: 'thermal',
      printerMode,
      lines,
      style: ticketStyle,
      columns:
        kind === 'kitchen' || kind === 'bar'
          ? paperWidth === 58
            ? 32
            : 42
          : getTicketWidth(paperWidth),
      paperWidth,
      source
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
      showAddress: Boolean(row.showAddress),
      showPhone: Boolean(row.showPhone),
      showOrderNumber: Boolean(row.showOrderNumber),
      showDate: Boolean(row.showDate),
      showTableName: isRetail ? false : Boolean(row.showTableName),
      showStaffName: Boolean(row.showStaffName),
      showItemNotes: Boolean(row.showItemNotes),
      showTax: Boolean(row.showTax),
      showDiscount: Boolean(row.showDiscount),
      showPaymentMethod: Boolean(row.showPaymentMethod),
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
  }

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

  _customerTicketTitle(kind, design, locale) {
    const custom = String(design?.headerText ?? '').trim()
    if (custom) return custom
    return kind === 'pre_check' ? ticketText(locale, 'preTicket') : ticketText(locale, 'receipt')
  }

  _customerFooter(kind, design, locale) {
    if (kind === 'pre_check') return ticketText(locale, 'pendingPayment')

    const footer = String(design?.footerText ?? '').trim()
    if (isDefaultFooter(footer)) return ticketText(locale, 'thankYou')
    return footer
  }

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
  }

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
  }

  _paymentLabel(method, locale) {
    const key = String(method ?? '').toLowerCase()
    return ticketText(locale, TICKET_TEXT.en[key] ? key : 'other')
  }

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
  }

  /** One product, printed as soon as it is added (see printOrderItem): the same ticket with a single line. */
  _formatKitchenTicket({
    itemName,
    modifiers = [],
    quantity,
    soldByWeight = false,
    notes,
    ...ticket
  }) {
    return this._formatKitchenOrderTicket({
      ...ticket,
      items: [{ itemName, modifiers, notes, soldByWeight, pendingQty: quantity }]
    })
  }

  /**
   * The kitchen ticket: laid out like the customer's (_formatCustomerTicket), without prices and with the products
   * big, since it is read from a rail and not from the hand.
   */
  _formatKitchenOrderTicket({
    kind = 'kitchen',
    locale = 'en',
    stationName = null,
    items,
    orderId,
    order,
    design,
    paperWidth
  }) {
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
    for (const line of wrapText(stationName ?? this._stationTitle(kind, design, locale), width / 2))
      txt(`${line}\n`)
    cmd(GS, 0x21, 0x00)
    bold(false)
    align(0)
    rule(4)

    const metaRows = this._kitchenMetaRows({ orderId, order, design, locale })
    for (const [label, value] of metaRows) row(label, value)
    if (metaRows.length) rule(4)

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
  }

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

  _formatReceiptTicket({
    order,
    items,
    payments,
    business,
    location,
    design,
    locale,
    operator,
    paperWidth,
    invoiceUrl = null,
    invoiceExpiresAt = null
  }) {
    return this._formatCustomerTicket({
      kind: 'final',
      order,
      items,
      payments,
      business,
      location,
      design,
      locale,
      operator,
      paperWidth,
      invoiceUrl,
      invoiceExpiresAt
    })
  }

  _formatPreTicket({ order, items, business, location, design, locale, operator, paperWidth }) {
    return this._formatCustomerTicket({
      kind: 'pre_check',
      order,
      items,
      payments: [],
      business,
      location,
      design,
      locale,
      operator,
      paperWidth
    })
  }

  _formatCustomerTicket({
    kind,
    order,
    items,
    payments,
    business,
    location,
    design,
    locale,
    operator,
    paperWidth,
    invoiceUrl = null,
    invoiceExpiresAt = null
  }) {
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
    lines(this._customerTicketTitle(kind, design, locale))
    bold(false)
    rule(4)

    // ── Order ───────────────────────────────────────────────────────────────
    align(0)
    const metaRows = this._customerMetaRows({ order, design, locale, operator })
    for (const [label, value] of metaRows) row(`${label}:`, value)
    if (metaRows.length) rule()

    // ── Items ───────────────────────────────────────────────────────────────
    for (const item of this._customerItems(items)) {
      row(item.name, money(item.price))
      lines(quantityLine(item, { money, locale }), { indent: 2 })
      for (const modifier of item.modifiers) {
        lines(modifierLabel(modifier, money), { indent: 2 })
      }
      if (design.showItemNotes && item.notes) lines(`* ${item.notes}`, { indent: 2 })
    }
    rule()

    // ── Totals ──────────────────────────────────────────────────────────────
    for (const { label, value, bold: isTotal } of this._customerTotals({
      order,
      payments,
      design,
      locale,
      kind
    })) {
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
      lines(invoiceDeadlineText({ order, expiresAt: invoiceExpiresAt, locale }))
      bold(false)
      parts.push(buildQrEscPos(invoiceUrl))
      nl()
      rule()
    }

    // ── Footer ──────────────────────────────────────────────────────────────
    bold(true)
    lines(this._customerFooter(kind, design, locale))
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
  }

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

  // `style` defaults to this device's ticket style; a cashier station passes
  // the main device's style along with the ticket payload.
  async _send(printer, rawBuffer, style = getTicketStyle()) {
    const buffer = applyEscPosStyle(rawBuffer, style)
    if (printer.connection === 'network' && printer.address) {
      await this._sendNetwork(
        printer.address,
        printer.port ?? 9100,
        withCopies(toPrinterText(buffer), printer.copies)
      )
    } else {
      // USB / Bluetooth without system driver: not yet implemented via raw protocol
      console.log(
        `[Print] ${printer.connection} printer "${printer.name}" — use System Printer connection type for Windows USB printers`
      )
    }
  }

  /** A few lines on a printer that may not be saved yet: does it answer, read accents and cut? */
  async printTest({ connection, systemName, address, port, paperWidth, lines = [] }) {
    const [title = '', ...rest] = lines.map(String)
    if (connection === 'system' && systemName) {
      const html = renderTicketHtml({
        paperWidth: paperWidth ?? 80,
        title,
        business: { logo: null, name: '', lines: [] },
        rows: rest.map((line) => [line, '']),
        items: [],
        totals: []
      })
      await this._sendSystem({ systemName, paperWidth }, html)
    } else if (connection === 'network' && address) {
      const ticket = Buffer.concat([
        Buffer.from([ESC, 0x40, ESC, 0x61, 0x01]),
        Buffer.from(`${[title, ...rest].join('\n')}\n\n\n\n`),
        Buffer.from([GS, 0x56, 0x42, 0x03])
      ])
      await this._send({ connection, address, port }, ticket)
    } else throw new Error('NO_PRINTER')
  }

  // ─── System printer (Windows Print Spooler / macOS CUPS) ──────────────────

  /**
   * Send an HTML receipt to a system-installed printer by name using
   * Electron's built-in print API.  The printer must appear in
   * webContents.getPrinters() — i.e. have a driver installed in the OS.
   */
  async _sendSystem(printer, htmlContent, style = getTicketStyle()) {
    const { systemName, paperWidth, copies } = printer
    let win
    try {
      win = new BrowserWindow({
        show: false,
        skipTaskbar: true,
        webPreferences: { javascript: false, contextIsolation: true }
      })
      const styled = applyHtmlStyle(htmlContent, style)
      await win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(styled))
      await new Promise((resolve, reject) => {
        win.webContents.print(
          {
            silent: true,
            deviceName: systemName,
            printBackground: true,
            margins: { marginType: 'none' },
            copies: printerCopies(copies),
            pageSize: { width: (paperWidth ?? 80) * 1000, height: 2970000 }
          },
          (success, failureReason) => {
            if (success) resolve()
            else reject(new Error(failureReason || 'System print failed'))
          }
        )
      })
      console.log(`[Print] ✅ System print → "${systemName}"`)
    } finally {
      try {
        if (win && !win.isDestroyed()) win.destroy()
      } catch {
        // suppress
      }
    }
  }

  /**
   * The HTML ticket (see ticketHtml.js).
   * Used when connection === 'system' to send through the OS print spooler.
   */
  _formatSystemHtml({
    title,
    business = null,
    location = null,
    design = null,
    rows = [],
    items = [],
    totals = [],
    footer = '',
    paperWidth = 80,
    locale = null,
    invoiceQrDataUrl = null,
    invoiceDeadline = '',
    poweredBy = false
  }) {
    const ticketLocale = normalizeTicketLocale(locale ?? business?.language)
    const currency = business?.currency ?? getBusinessCurrency()
    const money = (v) => formatMoney(v, currency, ticketLocale)
    const t = (key) => ticketText(ticketLocale, key)

    return renderTicketHtml({
      paperWidth,
      title,
      business: {
        logo: poweredBy ? getBusinessLogo(business) : null, // customer tickets only
        name: business?.name ? String(business.name).toUpperCase() : '',
        lines: businessContactLines({ business, location, design, locale: ticketLocale })
      },
      rows,
      items: items.map((item) => ({
        name: item.name,
        // A line without a price (kitchen, inventory) leads with how many.
        qty:
          item.price === null
            ? (item.qtyLabel ?? formatQtyLabel(item.qty, item.soldByWeight, ' ×'))
            : null,
        amount: item.price === null ? null : money(item.price),
        detail: item.price === null ? '' : quantityLine(item, { money, locale: ticketLocale }),
        modifiers: (item.modifiers ?? []).map((modifier) =>
          item.price === null ? kitchenModifierLabel(modifier) : modifierLabel(modifier, money)
        ),
        notes: item.notes
      })),
      totals: totals.map(({ label, value, bold, raw }) => ({
        label,
        bold,
        value: raw ? value : money(value)
      })),
      invoice: invoiceQrDataUrl && {
        title: t('needInvoice'),
        text: t('scanForInvoice'),
        deadline: invoiceDeadline,
        qr: invoiceQrDataUrl
      },
      footer,
      brand: poweredBy
        ? { name: BRAND_NAME, url: BRAND_URL, logo: getTicketLogo()?.dataUrl ?? null }
        : null
    })
  }

  _sendNetwork(address, port, buffer) {
    return new Promise((resolve, reject) => {
      const socket = new net.Socket()
      const cleanup = () => {
        try {
          socket.destroy()
        } catch {
          // suppress
        }
      }

      const timer = setTimeout(() => {
        cleanup()
        reject(new Error(`Printer at ${address}:${port} timed out`))
      }, 5000)

      socket.connect(Number(port), address, () => {
        socket.write(buffer, (err) => {
          clearTimeout(timer)
          if (err) {
            cleanup()
            reject(err)
            return
          }
          socket.end()
          resolve()
        })
      })

      socket.on('error', (err) => {
        clearTimeout(timer)
        cleanup()
        reject(err)
      })
    })
  }
}
