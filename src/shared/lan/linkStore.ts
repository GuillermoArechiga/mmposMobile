import { create } from 'zustand'
import * as SecureStore from 'expo-secure-store'
import * as Crypto from 'expo-crypto'
import { AppError } from '../api/errors.ts'
import { getLocalDb } from '../db/database.ts'
import { memoryCache } from '../query/memoryCache.ts'
import { resetAllStores } from '../store/resettable.ts'
import { normalizeMainUrl } from './mainUrl.ts'
import { fetchMainHealth, generateDeviceId, pairWithMain, type PairingKind } from './pairing.ts'
import type { MainLink } from './rpcClient.ts'

const META = { url: 'lan.url', mainName: 'lan.mainName', deviceName: 'lan.deviceName', deviceId: 'device.id', posType: 'lan.posType' }
// SecureStore keys: alphanumerics, ".", "-" and "_" only. Never leaves this device's backups.
const TOKEN_KEY = 'mmpos.lan.token'
const KEYCHAIN = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY }

type LinkState = {
  /** loading: reading local state. unlinked: no main (or it removed us). linked: ready. */
  status: 'loading' | 'unlinked' | 'linked'
  url: string | null
  mainName: string | null
  deviceName: string | null
  /** The main's POS type when last checked (RESTAURANT | RETAIL): which POS the handheld shows. */
  posType: string | null
  /** Why we are unlinked, to show the right message. */
  reason: 'never' | 'revoked' | null
  /** True right after linking in this session, so the app can confirm it before moving on (cleared by ackLinked). */
  justLinked: boolean
  ackLinked: () => void
  hydrate: () => Promise<void>
  /**
   * Links to the main with its one-time PIN. `addresses` are tried in order (a QR lists every address of the main);
   * `minApiVersion` refuses a main too old for the caller's mode.
   */
  pair: (input: { addresses: string[]; pin: string; deviceName: string; minApiVersion?: number; wants?: PairingKind }) => Promise<void>
  /** Re-reads the main's name and POS type (it can change on the main between sessions). */
  refreshHealth: () => Promise<void>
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
  posType: null,
  reason: null,
  justLinked: false,

  ackLinked() {
    set({ justLinked: false })
  },

  async hydrate() {
    const { meta } = await getLocalDb()
    const [url, mainName, deviceName, posType, token] = await Promise.all([meta.get(META.url), meta.get(META.mainName), meta.get(META.deviceName), meta.get(META.posType), loadToken()])
    set({
      url,
      mainName,
      deviceName,
      posType,
      status: url && token ? 'linked' : 'unlinked',
      reason: url && token ? null : 'never'
    })
  },

  async pair({ addresses, pin, deviceName, minApiVersion = 1, wants }) {
    const candidates = [...new Set(addresses.map(normalizeMainUrl).filter((u): u is string => Boolean(u)))]
    if (candidates.length === 0) throw new AppError('VALIDATION', 'address')
    const { meta } = await getLocalDb()

    // The first address that answers as a main wins (a QR lists every network the main is on).
    let url: string | null = null
    let main: Awaited<ReturnType<typeof fetchMainHealth>> | null = null
    let lastError: unknown = null
    for (const candidate of candidates) {
      try {
        main = await fetchMainHealth(candidate)
        url = candidate
        break
      } catch (err) {
        lastError = err
      }
    }
    if (!url || !main) throw lastError ?? new AppError('NETWORK')
    if (main.apiVersion < minApiVersion) throw new AppError('MAIN_TOO_OLD', `api ${main.apiVersion}`)
    let deviceId = await meta.get(META.deviceId)
    if (!deviceId) {
      deviceId = generateDeviceId((n) => Crypto.getRandomBytes(n))
      await meta.set(META.deviceId, deviceId)
    }
    const { token } = await pairWithMain({ url, pin: pin.trim(), deviceId, deviceName, wants })

    await SecureStore.setItemAsync(TOKEN_KEY, token, KEYCHAIN)
    tokenCache = token
    await Promise.all([
      meta.set(META.url, url),
      meta.set(META.mainName, main.name),
      meta.set(META.deviceName, deviceName),
      main.posType ? meta.set(META.posType, main.posType) : meta.delete(META.posType)
    ])
    set({ url, mainName: main.name, deviceName, posType: main.posType, status: 'linked', reason: null, justLinked: true })
  },

  async refreshHealth() {
    const { url } = get()
    if (!url) return
    const main = await fetchMainHealth(url)
    const { meta } = await getLocalDb()
    await Promise.all([meta.set(META.mainName, main.name), main.posType ? meta.set(META.posType, main.posType) : meta.delete(META.posType)])
    set({ mainName: main.name, posType: main.posType })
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
    await Promise.all([meta.delete(META.url), meta.delete(META.mainName), meta.delete(META.posType)])
    memoryCache.clear()
    resetAllStores()
    set({ url: null, mainName: null, posType: null, status: 'unlinked', reason: 'never' })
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
