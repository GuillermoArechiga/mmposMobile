import { isPrivateIPv4 } from './discovery.ts'

/**
 * This phone's address on the shop's network, or null when it is not on one. On iOS our own module lists every
 * address (modules/lan-address), so a USB cable's self-assigned one cannot hide the Wi-Fi one. Elsewhere, and in a
 * build made before that module, expo-network answers.
 */
export async function lanAddress(): Promise<string | null> {
  try {
    // Loaded on demand: a build without the native module (or a test) must not crash on import.
    const { requireOptionalNativeModule } = await import('expo')
    const own = requireOptionalNativeModule<{ addresses: () => string[] }>('LanAddress')?.addresses().find(isPrivateIPv4)
    if (own) return own
    const Network = await import('expo-network')
    const state = await Network.getNetworkStateAsync()
    if (state.type !== Network.NetworkStateType.WIFI && state.type !== Network.NetworkStateType.ETHERNET) return null
    const ip = await Network.getIpAddressAsync()
    return isPrivateIPv4(ip) ? ip : null
  } catch {
    return null
  }
}
