import { create } from 'zustand'
import * as SecureStore from 'expo-secure-store'
import * as Crypto from 'expo-crypto'
import { AppError } from '../api/errors.ts'
import { getLocalDb } from '../db/database.ts'
import { memoryCache } from '../query/memoryCache.ts'
import { resetAllStores } from '../store/resettable.ts'
import { normalizeMainUrl } from './mainUrl.ts'
import { fetchMainHealth, generateDeviceId, pairWithMain, requestRole, type PairingKind } from './pairing.ts'
import type { MainLink } from './rpcClient.ts'
import { relocateMain } from './relocate.ts'
import { lanAddress } from './lanAddress.ts'

const META = { url: 'lan.url', mainName: 'lan.mainName', deviceName: 'lan.deviceName', deviceId: 'device.id', posType: 'lan.posType', role: 'lan.role', apiVersion: 'lan.apiVersion' }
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
  /** What the main knows this phone as (null: linked before this was remembered). */
  role: PairingKind | null
  /** The main's LAN API version when last checked (null: not known yet). */
  apiVersion: number | null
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
  /** The phone was set to another mode: tells the main, keeping the link. `minApiVersion` is what that mode needs. */
  switchRole: (wants: PairingKind, minApiVersion?: number) => Promise<void>
  unlink: () => Promise<void>
  markUnlinked: () => void
  getLink: () => Promise<MainLink | null>
  /** The main stopped answering: look for it at a new address. Safe to call on every failed request. */
  relocate: () => Promise<void>
}

let tokenCache: string | null = null

// A search asks the whole subnet: one at a time, and not again right after one.
const RELOCATE_EVERY_MS = 30_000
let relocating = false
let lastRelocateAt = 0

async function loadToken(): Promise<string | null> {
  tokenCache ??= await SecureStore.getItemAsync(TOKEN_KEY, KEYCHAIN)
  return tokenCache
}

/** The link as it is known right now, for what cannot wait (an image's headers). */
export function peekLink(): MainLink | null {
  const { url } = useLinkStore.getState()
  return url && tokenCache ? { url, token: tokenCache } : null
}

export const useLinkStore = create<LinkState>((set, get) => ({
  status: 'loading',
  url: null,
  mainName: null,
  deviceName: null,
  posType: null,
  role: null,
  apiVersion: null,
  reason: null,
  justLinked: false,

  ackLinked() {
    set({ justLinked: false })
  },

  async hydrate() {
    const { meta } = await getLocalDb()
    const [url, mainName, deviceName, posType, role, apiVersion, token] = await Promise.all([meta.get(META.url), meta.get(META.mainName), meta.get(META.deviceName), meta.get(META.posType), meta.get(META.role), meta.get(META.apiVersion), loadToken()])
    set({
      url,
      mainName,
      deviceName,
      posType,
      role: role as PairingKind | null,
      apiVersion: Number(apiVersion) || null,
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
      meta.set(META.apiVersion, String(main.apiVersion)),
      main.posType ? meta.set(META.posType, main.posType) : meta.delete(META.posType),
      wants ? meta.set(META.role, wants) : meta.delete(META.role)
    ])
    set({ url, mainName: main.name, deviceName, posType: main.posType, role: wants ?? null, apiVersion: main.apiVersion, status: 'linked', reason: null, justLinked: true })
  },

  async refreshHealth() {
    const { url } = get()
    if (!url) return
    const main = await fetchMainHealth(url, fetch, await loadToken())
    const now = get()
    // Unlinked or moved while asking, or nothing new: leave things as they are.
    if (now.status !== 'linked' || now.url !== url || (now.mainName === main.name && now.posType === main.posType && now.apiVersion === main.apiVersion)) return
    const { meta } = await getLocalDb()
    await Promise.all([meta.set(META.mainName, main.name), meta.set(META.apiVersion, String(main.apiVersion)), main.posType ? meta.set(META.posType, main.posType) : meta.delete(META.posType)])
    set({ mainName: main.name, posType: main.posType, apiVersion: main.apiVersion })
  },

  async switchRole(wants, minApiVersion = 1) {
    const { url, role } = get()
    const token = await loadToken()
    if (!url || !token || role === wants) return
    try {
      await requestRole({ url, token, wants })
    } catch (err) {
      const code = err instanceof AppError ? err.code : null
      if (code === 'UNLINKED') return get().markUnlinked()
      // Linked before the role was remembered, to a main that cannot change it: it is most likely this one already.
      if (code === 'MAIN_TOO_OLD' && role === null) return set({ role: wants })
      if (code === 'NETWORK' || code === 'TIMEOUT') void get().relocate()
      // A main that has never heard of this mode refuses it: say it needs updating, not just "no".
      if (code === 'FORBIDDEN' && (await fetchMainHealth(url)).apiVersion < minApiVersion) throw new AppError('MAIN_TOO_OLD', 'role')
      throw err
    }
    const { meta } = await getLocalDb()
    await meta.set(META.role, wants)
    set({ role: wants })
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
    await Promise.all([meta.delete(META.url), meta.delete(META.mainName), meta.delete(META.posType), meta.delete(META.role), meta.delete(META.apiVersion)])
    memoryCache.clear()
    resetAllStores()
    set({ url: null, mainName: null, posType: null, role: null, apiVersion: null, status: 'unlinked', reason: 'never' })
  },

  /** The main rejected our token: it was unlinked there. Keep the address to re-link quickly. */
  markUnlinked() {
    if (get().status === 'unlinked') return
    tokenCache = null
    void SecureStore.deleteItemAsync(TOKEN_KEY, KEYCHAIN)
    memoryCache.clear()
    resetAllStores()
    set({ role: null, status: 'unlinked', reason: 'revoked' })
  },

  async relocate() {
    if (relocating || Date.now() - lastRelocateAt < RELOCATE_EVERY_MS) return
    relocating = true
    lastRelocateAt = Date.now()
    try {
      const token = await loadToken()
      const { url } = get()
      const localIp = await lanAddress()
      if (!token || !url || !localIp) return
      const moved = await relocateMain({
        token,
        currentUrl: url,
        localIp,
        digest: (text) => Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, text),
        nonce: () => Array.from(Crypto.getRandomBytes(16), (byte) => byte.toString(16).padStart(2, '0')).join('')
      })
      // Unlinked or re-linked while we were looking: leave the new setup alone.
      if (!moved || get().url !== url || tokenCache !== token) return
      const { meta } = await getLocalDb()
      await meta.set(META.url, moved)
      set({ url: moved })
    } catch {
      // no network module or no network: nothing to look through
    } finally {
      relocating = false
    }
  },

  async getLink() {
    const token = await loadToken()
    const { url } = get()
    return url && token ? { url, token } : null
  }
}))
