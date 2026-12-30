/**
 * The desktop's print service with this device's way of reaching a printer. It also remembers what did not print, so
 * the screen can say so and print it again: the desktop only writes it to its log.
 */
import { platform } from './platform.js'
import { toPrinterText } from './printerText.js'
import { Buffer } from './buffer.js'
import { PrintService as DesktopPrintService, withCopies } from '../desktop/main/db/services/print.service.js'
import { applyEscPosStyle } from '../desktop/main/db/services/ticketStyle.js'

export { getTicketStyle, saveTicketStyle } from '../desktop/main/db/services/print.service.js'

// A printer takes one ticket at a time: a second connection is refused or waits until it times out.
const lines = new Map()

function send({ address, port }, bytes) {
  const key = `${address}:${port}`
  const go = () => platform().sendToPrinter({ address, port, bytes })
  const sent = (lines.get(key) ?? Promise.resolve()).then(go, go)
  lines.set(
    key,
    sent.catch(() => {})
  )
  return sent
}

/** One ticket being printed: which kind of ticket ('receipt' or 'kitchen') did not come out, if any. */
class Job extends DesktopPrintService {
  failedOn = null

  async _send(printer, ticket, style) {
    try {
      if (printer.connection !== 'network' || !printer.address) throw new Error('NO_PRINTER')
      await send({ address: printer.address, port: Number(printer.port ?? 9100) }, withCopies(toPrinterText(applyEscPosStyle(ticket, style)), printer.copies))
    } catch (err) {
      // Without a receipt printer the desktop prints receipts on whichever there is.
      this.failedOn = printer.type === 'kitchen' ? 'kitchen' : 'receipt'
      throw err
    }
  }
}

// What did not print: key → { printer, retry }. Printing the same thing well removes it.
const problems = new Map()
const listeners = new Set()

export const printProblems = () => [...new Set([...problems.values()].map((problem) => problem.printer))]

export function onPrintProblems(listener) {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

const tell = () => listeners.forEach((listener) => listener())

export function forgetPrintProblems() {
  problems.clear()
  tell()
}

async function run(key, print) {
  const job = new Job()
  const printed = await print(job)
  const had = problems.has(key)
  if (job.failedOn) problems.set(key, { printer: job.failedOn, retry: () => run(key, print) })
  else problems.delete(key)
  if (job.failedOn || had) tell()
  return printed
}

export async function retryPrints() {
  for (const { retry } of [...problems.values()]) await retry()
}

export class PrintService {
  /** The desktop prints a product as it is added when it has its own printer. Here the kitchen gets the order when it is sent. */
  async printOrderItem() {}
  /** What fails is not marked as sent, so printing again sends that and nothing else. */
  printKitchenOrder(orderId) {
    return run(`kitchen:${orderId}`, (job) => job.printKitchenOrder(orderId))
  }
  printPreTicket(orderId, options) {
    return run(`bill:${orderId}`, (job) => job.printPreTicket(orderId, options))
  }
  printReceipt(orderId, options) {
    return run(`receipt:${orderId}`, (job) => job.printReceipt(orderId, options))
  }
  /** Asked for from a screen that shows the failure itself. */
  printShiftClose(shiftId) {
    return new Job().printShiftClose(shiftId)
  }
  /** What a linked computer prints on its own printer. */
  getCustomerTicketPayload(kind, orderId, options) {
    return new Job().getCustomerTicketPayload(kind, orderId, options)
  }
  getShiftClosePayload(shiftId) {
    return new Job().getShiftClosePayload(shiftId)
  }
  printInventoryList(rows) {
    return new Job().printInventoryList(rows)
  }
  exportInventoryExcel(rows) {
    return new Job().exportInventoryExcel(rows)
  }
}

/** What the ticket designer shows: always a thermal ticket, the only kind a phone can print. */
export const previewTicket = (input) => new Job().previewTicket({ ...input, mode: 'thermal' })

/** A few lines to see that the printer answers, writes accents and cuts. */
export function printTest({ address, port, lines: text }) {
  const ticket = Buffer.concat([Buffer.from([0x1b, 0x40, 0x1b, 0x61, 0x01]), Buffer.from(`${text.join('\n')}\n\n\n\n`), Buffer.from([0x1d, 0x56, 0x42, 0x03])])
  return send({ address, port }, toPrinterText(ticket))
}
