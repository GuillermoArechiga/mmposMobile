import { z } from 'zod'
import { lanAddress } from '../../../shared/lan/lanAddress.ts'
import { DEFAULT_MAIN_PORT } from '../../../shared/lan/mainUrl.ts'
import { rpc } from '../../../shared/lan/rpc.ts'

const pinSchema = z.object({ pin: z.string(), expiresAt: z.number() })
export type LinkingPin = z.infer<typeof pinSchema> & { /** For a computer, which has no camera to read a code with. */ computer: boolean; /** This device on the network; null without one. */ address: string | null; /** What the other phone's camera reads. */ qrText: string | null }

/** Linking other devices to this main (engine/pos.js MAIN_CALLS). */
export const linkedDevicesService = {
  async newPin(computer: boolean): Promise<LinkingPin> {
    const { pin, expiresAt } = await rpc.call('linked:newPin', [{ computer }], { schema: pinSchema })
    const address = await lanAddress()
    // The same text the desktop's QR code carries (shared/lan/pairingQr.ts reads it).
    return { pin, expiresAt, computer, address, qrText: address && !computer ? JSON.stringify({ t: 'mmpos-pair', v: 1, urls: [`http://${address}:${DEFAULT_MAIN_PORT}`], pin }) : null }
  },
  cancelPin: () => rpc.call('linked:cancelPin', [], { schema: z.unknown() }),
  rename: (deviceId: string, name: string) => rpc.call('linked:rename', [{ deviceId, name }], { schema: z.unknown() }),
  remove: (deviceId: string) => rpc.call('linked:remove', [{ deviceId }], { schema: z.unknown() })
}
