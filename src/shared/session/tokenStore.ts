import * as SecureStore from 'expo-secure-store'
import { widgetStore } from '../widget/widgetStore.ts'

// SecureStore keys allow only alphanumerics, ".", "-" and "_". Tokens never leave the keychain
// (no AsyncStorage, SQLite, logs or URLs) and never reach iCloud backups (THIS_DEVICE_ONLY).
const ACCESS_KEY = 'mmpos.auth.access'
const REFRESH_KEY = 'mmpos.auth.refresh'
const OPTIONS = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY }

let access: string | null | undefined
let refresh: string | null | undefined

export const tokenStore = {
  async getAccess(): Promise<string | null> {
    if (access === undefined) access = await SecureStore.getItemAsync(ACCESS_KEY, OPTIONS)
    return access
  },
  async getRefresh(): Promise<string | null> {
    if (refresh === undefined) refresh = await SecureStore.getItemAsync(REFRESH_KEY, OPTIONS)
    return refresh
  },
  async set(tokens: { accessToken: string; refreshToken?: string | null }): Promise<void> {
    access = tokens.accessToken
    await SecureStore.setItemAsync(ACCESS_KEY, tokens.accessToken, OPTIONS)
    if (tokens.refreshToken) {
      refresh = tokens.refreshToken
      await SecureStore.setItemAsync(REFRESH_KEY, tokens.refreshToken, OPTIONS)
    }
  },
  /** Ends the session on this phone, which also signs out the home screen widget. */
  async clear(): Promise<void> {
    access = null
    refresh = null
    await Promise.all([
      SecureStore.deleteItemAsync(ACCESS_KEY, OPTIONS),
      SecureStore.deleteItemAsync(REFRESH_KEY, OPTIONS),
      widgetStore.clear()
    ])
  }
}
