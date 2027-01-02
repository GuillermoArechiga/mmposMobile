// COPY of mmPosApp/src/main/db/services/print/printerConnection.js (npm run engine). Do not edit here.
import { Buffer } from '../../../../../platform/buffer.js'
import net from '../../../../../platform/desktopOnly.js'
import { BrowserWindow } from '../../../../../platform/electron.js'
import { getTicketLogo } from '../ticketLogo.js'
import { getBusinessLogo } from '../businessLogo.js'
import { renderTicketHtml } from '../ticketHtml.js'
import { toPrinterText } from '../printerText.js'
import { printerCopies } from '../../../../shared/printerAddress.js'
import { applyEscPosStyle, applyHtmlStyle } from '../ticketStyle.js'
import { ESC, GS, withCopies } from './escpos.js'
import { BRAND_NAME, BRAND_URL } from './brand.js'
import {
  formatQtyLabel,
  formatMoney,
  businessContactLines,
  quantityLine,
  modifierLabel,
  kitchenModifierLabel
} from './format.js'
import { normalizeTicketLocale, ticketText } from './words.js'
import { getTicketStyle, getBusinessCurrency } from './profiles.js'

/** Getting a finished ticket to its printer. */
export const printerConnection = {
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
  },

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
  },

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
  },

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
  },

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
