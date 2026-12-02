import { requireOptionalNativeModule } from 'expo'
import * as SecureStore from 'expo-secure-store'
import { ExtensionStorage } from '@bacons/apple-targets'
import { serializeWidgetConfig, WIDGET_KEY, WIDGET_SERVICE, type SalesWidgetConfig } from './widgetConfig.ts'

// Only an iPhone build made with the widget has this module; anywhere else the store does nothing.
const accessGroup = requireOptionalNativeModule<{ keychainGroup: () => string | null }>('WidgetBridge')?.keychainGroup()
const supported = !!accessGroup

// Readable while the phone is locked (the widget refreshes then too), kept off backups and other devices.
const OPTIONS = { keychainService: WIDGET_SERVICE, accessGroup: accessGroup ?? undefined, keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY }

let session = 0

const remove = () => SecureStore.deleteItemAsync(WIDGET_KEY, OPTIONS)

export const widgetStore = {
  supported,

  /** Changes every time the widget is signed out, so a key asked for before that is never written after it. */
  session: (): number => session,

  async save(config: SalesWidgetConfig, since: number): Promise<void> {
    if (!supported || since !== session) return
    await SecureStore.setItemAsync(WIDGET_KEY, serializeWidgetConfig(config), OPTIONS)
    if (since !== session) await remove()
    widgetStore.reload()
  },

  /** Signs the widget out. Never throws: signing out of the app must not depend on it. */
  async clear(): Promise<void> {
    session += 1
    if (!supported) return
    await remove().catch(() => {})
    widgetStore.reload()
  },

  /** Asks iOS to fetch the widget's numbers again. */
  reload(): void {
    if (supported) ExtensionStorage.reloadWidget()
  }
}
