import { subnetHosts } from '../../../shared/lan/discovery.ts'

/** Where practically every network ticket printer listens. */
export const PRINTER_PORT = 9100
export const PAPER_WIDTHS = [80, 58] as const

export type PrinterAddress = { address: string; port: number }

/** "192.168.1.50" or "192.168.1.50:9101"; null when it is neither. */
export function parsePrinterAddress(text: string): PrinterAddress | null {
  const match = text.trim().match(/^(\d{1,3}(?:\.\d{1,3}){3})(?::(\d{1,5}))?$/)
  if (!match) return null
  const parts = match[1].split('.').map(Number)
  const port = match[2] ? Number(match[2]) : PRINTER_PORT
  if (parts.some((part) => part > 255) || port < 1 || port > 65535) return null
  return { address: parts.join('.'), port }
}

export const printerAddressText = ({ address, port }: PrinterAddress): string => (port === PRINTER_PORT ? address : `${address}:${port}`)

/** Every address of this device's network where something listens on the printers' port, in address order. */
export async function findPrinters(localIp: string, probe: (address: string, port: number) => Promise<boolean>, concurrency = 32): Promise<string[]> {
  const hosts = subnetHosts(localIp)
  const answered = new Set<string>()
  let next = 0
  async function worker() {
    while (next < hosts.length) {
      const host = hosts[next++]
      if (await probe(host, PRINTER_PORT)) answered.add(host)
    }
  }
  await Promise.all(Array.from({ length: concurrency }, worker))
  return hosts.filter((host) => answered.has(host))
}
