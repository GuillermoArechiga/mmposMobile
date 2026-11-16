import { create } from 'zustand'
import * as SecureStore from 'expo-secure-store'
import * as Crypto from 'expo-crypto'
import { AppError } from '../api/errors.ts'
import { getLocalDb } from '../db/database.ts'
import { memoryCache } from '../query/memoryCache.ts'
import { resetAllStores } from '../store/resettable.ts'
import { normalizeMainUrl } from './mainUrl.ts'
import { fetchMainHealth, generateDeviceId, pairWithMain } from './pairing.ts'
import type { MainLink } from './rpcClient.ts'

const META = { url: 'lan.url', mainName: 'lan.mainName', deviceName: 'lan.deviceName', deviceId: 'device.id' }
// SecureStore keys: alphanumerics, ".", "-" and "_" only. Never leaves this device's backups.
const TOKEN_KEY = 'mmpos.lan.token'
const KEYCHAIN = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY }

type LinkState = {
  /** loading: reading local state. unlinked: no main (or it removed us). linked: ready. */
  status: 'loading' | 'unlinked' | 'linked'
  url: string | null
  mainName: string | null
  deviceName: string | null
  /** Why we are unlinked, to show the right message. */
  reason: 'never' | 'revoked' | null
  hydrate: () => Promise<void>
  pair: (input: { address: string; pin: string; deviceName: string }) => Promise<void>
  unlink: () => Promise<void>
  markUnlinked: () => void
  getLink: () => Promise<MainLink | null>
}

let tokenCache: string | null = null

async function loadToken(): Promise<string | null> {
  tokenCache ??= await SecureStore.getItemAsync(TOKEN_KEY, KEYCHAIN)
  return tokenCache
}

export const useLinkStore = create<LinkState>((set, get) => ({
  status: 'loading',
  url: null,
  mainName: null,
  deviceName: null,
  reason: null,

  async hydrate() {
    const { meta } = await getLocalDb()
    const [url, mainName, deviceName, token] = await Promise.all([
      meta.get(META.url),
      meta.get(META.mainName),
      meta.get(META.deviceName),
      loadToken()
    ])
    set({
      url,
      mainName,
      deviceName,
      status: url && token ? 'linked' : 'unlinked',
      reason: url && token ? null : 'never'
    })
  },

  async pair({ address, pin, deviceName }) {
    const url = normalizeMainUrl(address)
    if (!url) throw new AppError('VALIDATION', 'address')
    const { meta } = await getLocalDb()

    const main = await fetchMainHealth(url)
    let deviceId = await meta.get(META.deviceId)
    if (!deviceId) {
      deviceId = generateDeviceId((n) => Crypto.getRandomBytes(n))
      await meta.set(META.deviceId, deviceId)
    }
    const { token } = await pairWithMain({ url, pin: pin.trim(), deviceId, deviceName })

    await SecureStore.setItemAsync(TOKEN_KEY, token, KEYCHAIN)
    tokenCache = token
    await Promise.all([
      meta.set(META.url, url),
      meta.set(META.mainName, main.name),
      meta.set(META.deviceName, deviceName)
    ])
    set({ url, mainName: main.name, deviceName, status: 'linked', reason: null })
  },

  async unlink() {
    const { url } = get()
    const token = await loadToken()
    if (url && token) {
      // Tell the main to forget this phone; works even if it is off (best effort).
      fetch(`${url}/unpair`, { method: 'POST', headers: { 'x-local-token': token } }).catch(() => {})
    }
    const { meta } = await getLocalDb()
    await SecureStore.deleteItemAsync(TOKEN_KEY, KEYCHAIN)
    tokenCache = null
    await Promise.all([meta.delete(META.url), meta.delete(META.mainName)])
    memoryCache.clear()
    resetAllStores()
    set({ url: null, mainName: null, status: 'unlinked', reason: 'never' })
  },

  /** The main rejected our token: it was unlinked there. Keep the address to re-link quickly. */
  markUnlinked() {
    if (get().status === 'unlinked') return
    tokenCache = null
    void SecureStore.deleteItemAsync(TOKEN_KEY, KEYCHAIN)
    memoryCache.clear()
    resetAllStores()
    set({ status: 'unlinked', reason: 'revoked' })
  },

  async getLink() {
    const token = await loadToken()
    const { url } = get()
    return url && token ? { url, token } : null
  }
}))
