import { Platform } from 'react-native'
import Constants from 'expo-constants'
import * as Crypto from 'expo-crypto'
import * as SecureStore from 'expo-secure-store'
import { rest } from '../../../shared/api/rest.ts'
import type { MainTarget } from '../domain/mainClaim.ts'
import { mainClaimSchema, mainReleaseSchema, mainStatusSchema } from '../schemas.ts'

const IDENTIFIER_KEY = 'mmpos.main.device'
const KEYCHAIN = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY }

let creating: Promise<string> | null = null

/** This device's permanent identity for the server. Made once: a second one would look like another device. */
function deviceIdentifier(): Promise<string> {
  creating ??= (async () => {
    const stored = await SecureStore.getItemAsync(IDENTIFIER_KEY, KEYCHAIN)
    if (stored) return stored
    const created = Crypto.randomUUID()
    await SecureStore.setItemAsync(IDENTIFIER_KEY, created, KEYCHAIN)
    return created
  })().catch((err: unknown) => {
    creating = null
    throw err
  })
  return creating
}

const deviceName = () => Constants.deviceName || (Platform.OS === 'ios' ? 'iPhone / iPad' : 'Android')

const claimBody = async (target: MainTarget) => ({
  deviceIdentifier: await deviceIdentifier(),
  deviceName: deviceName(),
  locationId: target.locationId,
  posType: target.posType
})

/** One main POS per location (D15): the server decides, under a lock, for desktop and mobile alike. */
export const mainService = {
  async status(locationId: string) {
    const query = new URLSearchParams({ deviceIdentifier: await deviceIdentifier(), locationId })
    return rest.request({ path: `/devices/main/status?${query}`, schema: mainStatusSchema })
  },
  claim: async (target: MainTarget) => rest.request({ path: '/devices/main/claim', method: 'POST', body: await claimBody(target), schema: mainClaimSchema }),
  transfer: async (target: MainTarget, password: string) =>
    rest.request({ path: '/devices/main/transfer', method: 'POST', body: { ...(await claimBody(target)), password }, schema: mainClaimSchema }),
  release: async () => rest.request({ path: '/devices/main/release', method: 'POST', body: { deviceIdentifier: await deviceIdentifier() }, schema: mainReleaseSchema })
}
