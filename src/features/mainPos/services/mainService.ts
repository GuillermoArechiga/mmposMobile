import { Platform } from 'react-native'
import Constants from 'expo-constants'
import * as Crypto from 'expo-crypto'
import * as SecureStore from 'expo-secure-store'
import { rest } from '../../../shared/api/rest.ts'
import type { MainTarget } from '../domain/mainClaim.ts'
import { mainClaimSchema, mainReleaseSchema, mainStatusSchema } from '../schemas.ts'

const KEYCHAIN = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY }

const creating = new Map<string, Promise<string>>()

/**
 * This device's permanent identity in a business. Made once: a second one would look like another device. It is also
 * the id of its row on the server, as on the desktop, so another business gets another one.
 */
export function deviceIdentifier(businessId: string | null): Promise<string> {
  const key = `mmpos.main.device.${businessId ?? 'none'}`
  const known = creating.get(key)
  if (known) return known
  const identifier = (async () => {
    const stored = await SecureStore.getItemAsync(key, KEYCHAIN)
    if (stored) return stored
    const created = Crypto.randomUUID()
    await SecureStore.setItemAsync(key, created, KEYCHAIN)
    return created
  })()
  creating.set(key, identifier)
  identifier.catch(() => creating.delete(key))
  return identifier
}

const deviceName = () => Constants.deviceName || (Platform.OS === 'ios' ? 'iPhone / iPad' : 'Android')

async function claimBody(target: MainTarget) {
  const identifier = await deviceIdentifier(target.businessId)
  return { deviceIdentifier: identifier, deviceId: identifier, deviceName: deviceName(), locationId: target.locationId, posType: target.posType }
}

/** One main POS per location (D15): the server decides, under a lock, for desktop and mobile alike. */
export const mainService = {
  async status({ businessId, locationId }: MainTarget) {
    const query = new URLSearchParams({ deviceIdentifier: await deviceIdentifier(businessId), locationId })
    return rest.request({ path: `/devices/main/status?${query}`, schema: mainStatusSchema })
  },
  claim: async (target: MainTarget) => rest.request({ path: '/devices/main/claim', method: 'POST', body: await claimBody(target), schema: mainClaimSchema }),
  transfer: async (target: MainTarget, password: string) =>
    rest.request({ path: '/devices/main/transfer', method: 'POST', body: { ...(await claimBody(target)), password }, schema: mainClaimSchema }),
  release: async ({ businessId }: MainTarget) =>
    rest.request({ path: '/devices/main/release', method: 'POST', body: { deviceIdentifier: await deviceIdentifier(businessId) }, schema: mainReleaseSchema })
}
