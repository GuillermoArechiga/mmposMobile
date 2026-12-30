import type { Printer, PrinterType } from '../schemas.ts'
import type { PrinterInput } from '../services/printerService.ts'
import { PAPER_WIDTHS, parsePrinterAddress, printerAddressText } from './printerAddress.ts'

/** What the printer form holds, as its controls need it. */
export type PrinterValues = { name: string; station: string; type: PrinterType; address: string; paperWidth: string; copies: string; isDefault: boolean }

/** Text keys of what is missing, by field; empty when it can be saved. */
export type PrinterProblems = { name?: 'nameRequired'; address?: 'addressInvalid' }

export const printerValues = (printer: Printer | null): PrinterValues => ({
  name: printer?.name ?? '',
  station: printer?.station ?? '',
  type: printer?.type ?? 'receipt',
  // One of a computer (USB, Bluetooth) has to be given an address before a phone can use it.
  address: printer?.connection === 'network' && printer.address ? printerAddressText({ address: printer.address, port: printer.port }) : '',
  paperWidth: String(printer?.paperWidth ?? PAPER_WIDTHS[0]),
  copies: String(printer?.copies ?? 1),
  isDefault: printer?.isDefault ?? false
})

export function printerProblems(values: PrinterValues): PrinterProblems {
  return {
    ...(values.name.trim() ? {} : { name: 'nameRequired' as const }),
    ...(parsePrinterAddress(values.address) ? {} : { address: 'addressInvalid' as const })
  }
}

/** What is saved, or null while something is missing. */
export function printerInput(values: PrinterValues): PrinterInput | null {
  const at = parsePrinterAddress(values.address)
  const name = values.name.trim()
  if (!at || !name) return null
  return { ...at, name, station: values.station.trim(), type: values.type, paperWidth: Number(values.paperWidth), copies: Number(values.copies), isDefault: values.isDefault }
}
