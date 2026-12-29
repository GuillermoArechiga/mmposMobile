import { z } from 'zod'
import { list } from '../../../shared/api/schema.ts'
import { lanAddress } from '../../../shared/lan/lanAddress.ts'
import { rpc } from '../../../shared/lan/rpc.ts'
import { findPrinters, type PrinterAddress } from '../domain/printerAddress.ts'
import type { TicketDesign, TicketKind, TicketStyle } from '../domain/ticketDesign.ts'
import { printerSchema, ticketDesignSchema, ticketPreviewSchema, ticketStyleSchema, type Printer } from '../schemas.ts'
import { printerProbe } from './printerSocket.ts'

/** A silent address costs this much of a search. */
const PROBE_TIMEOUT_MS = 800
const done = { schema: z.unknown() }

/** Without an `id` it is a new one. */
export type PrinterInput = Pick<Printer, 'name' | 'type' | 'port' | 'paperWidth' | 'copies' | 'isDefault'> & { id?: string; station: string; address: string }

/** The printers of the main POS itself and the design of its tickets (engine/pos.js MAIN_CALLS). */
export const printerService = {
  list: () => rpc.call('printer:list', [], { schema: list(printerSchema) }),
  save: (printer: PrinterInput) => rpc.call('printer:save', [printer], done),
  remove: (id: string) => rpc.call('printer:remove', [{ id }], done),
  setActive: (id: string, enabled: boolean) => rpc.call('printer:toggle', [{ id, enabled }], done),
  setDefault: (id: string) => rpc.call('printer:setDefault', [{ id }], done),
  test: (at: PrinterAddress, lines: string[]) => rpc.call('printer:test', [{ ...at, lines }], done),
  design: (kind: TicketKind) => rpc.call('printer:design', [{ kind }], { schema: ticketDesignSchema }),
  saveDesign: (kind: TicketKind, design: TicketDesign) => rpc.call('printer:saveDesign', [{ kind, design }], { schema: ticketDesignSchema }),
  style: () => rpc.call('printer:style', [], { schema: ticketStyleSchema }),
  saveStyle: (style: TicketStyle) => rpc.call('printer:saveStyle', [style], { schema: ticketStyleSchema }),
  preview: (kind: TicketKind, design: TicketDesign, style: TicketStyle) => rpc.call('printer:preview', [{ kind, design, style }], { schema: ticketPreviewSchema }),
  /** Null when this device is not on a local network. */
  async search(): Promise<string[] | null> {
    const ip = await lanAddress()
    return ip ? findPrinters(ip, await printerProbe(PROBE_TIMEOUT_MS)) : null
  }
}
