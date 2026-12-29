import { z } from 'zod'
import { lanAddress } from '../../../shared/lan/lanAddress.ts'
import { DEFAULT_MAIN_PORT } from '../../../shared/lan/mainUrl.ts'
import { rpc } from '../../../shared/lan/rpc.ts'

const pinSchema = z.object({ pin: z.string(), expiresAt: z.number() })
export type LinkingPin = z.infer<typeof pinSchema> & { /** What the other device's camera reads; null without a network. */ qrText: string | null }

/** Linking other phones and tablets to this main (engine/pos.js MAIN_CALLS). */
export const linkedDevicesService = {
  async newPin(): Promise<LinkingPin> {
    const { pin, expiresAt } = await rpc.call('linked:newPin', [], { schema: pinSchema })
    const ip = await lanAddress()
    // The same text the desktop's QR code carries (shared/lan/pairingQr.ts reads it).
    return { pin, expiresAt, qrText: ip && JSON.stringify({ t: 'mmpos-pair', v: 1, urls: [`http://${ip}:${DEFAULT_MAIN_PORT}`], pin }) }
  },
  cancelPin: () => rpc.call('linked:cancelPin', [], { schema: z.unknown() }),
  rename: (deviceId: string, name: string) => rpc.call('linked:rename', [{ deviceId, name }], { schema: z.unknown() }),
  remove: (deviceId: string) => rpc.call('linked:remove', [{ deviceId }], { schema: z.unknown() })
}
