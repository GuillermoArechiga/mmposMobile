import { z } from 'zod'
import { list } from '../../../shared/api/schema.ts'
import { lanAddress } from '../../../shared/lan/lanAddress.ts'
import { rpc } from '../../../shared/lan/rpc.ts'
import { findPrinters, type PrinterAddress } from '../domain/printerAddress.ts'
import { printerSchema, type Printer, type PrinterType } from '../schemas.ts'
import { printerProbe } from './printerSocket.ts'

/** A silent address costs this much of a search. */
const PROBE_TIMEOUT_MS = 800

/** The printers of the main POS itself (engine/pos.js MAIN_CALLS). */
export const printerService = {
  list: () => rpc.call('printer:list', [], { schema: list(printerSchema) }),
  save: (printer: Printer) => rpc.call('printer:save', [printer], { schema: z.unknown() }),
  remove: (type: PrinterType) => rpc.call('printer:remove', [{ type }], { schema: z.unknown() }),
  test: (at: PrinterAddress, lines: string[]) => rpc.call('printer:test', [{ ...at, lines }], { schema: z.unknown() }),
  /** Null when this device is not on a local network. */
  async search(): Promise<string[] | null> {
    const ip = await lanAddress()
    return ip ? findPrinters(ip, await printerProbe(PROBE_TIMEOUT_MS)) : null
  }
}
