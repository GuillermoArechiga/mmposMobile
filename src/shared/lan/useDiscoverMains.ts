import { useCallback, useEffect, useRef, useState } from 'react'
import { discoverMains, isPrivateIPv4, type FoundMain } from './discovery.ts'

export type DiscoveryStatus =
  | 'scanning'
  | 'done' // finished: `found` is everything the network answered
  | 'noWifi' // not on a Wi-Fi/Ethernet network (or no usable address), so there is nothing to scan

/**
 * Looks for main devices on this phone's Wi-Fi, like the desktop does with its UDP broadcast (see discovery.ts for
 * why the phone asks instead). Starts by itself, lists each main the moment it answers, and can be run again.
 * `priorityUrls`: addresses asked first (the main this phone used before).
 *
 * The first pass can come back empty on iOS if the "local network" permission prompt was still open while it ran,
 * so an empty first pass is repeated once.
 */
export function useDiscoverMains(priorityUrls: string[] = []) {
  const [status, setStatus] = useState<DiscoveryStatus>('scanning')
  const [found, setFound] = useState<FoundMain[]>([])
  const controller = useRef<AbortController | null>(null)
  const priority = useRef(priorityUrls)
  useEffect(() => {
    priority.current = priorityUrls
  })

  const run = useCallback(async (signal: AbortSignal) => {
    // Loaded on demand: a build without the native module (or a test) must not crash on import.
    let localIp: string | null = null
    try {
      const Network = await import('expo-network')
      const state = await Network.getNetworkStateAsync()
      const onLan = state.type === Network.NetworkStateType.WIFI || state.type === Network.NetworkStateType.ETHERNET
      if (onLan) localIp = await Network.getIpAddressAsync()
    } catch {
      localIp = null
    }
    if (signal.aborted) return
    if (!localIp || !isPrivateIPv4(localIp)) return setStatus('noWifi')

    for (let pass = 0; pass < 2; pass++) {
      const mains = await discoverMains({
        localIp,
        priorityUrls: priority.current,
        signal,
        onFound: (main) => setFound((list) => (list.some((m) => (m.deviceId ?? m.url) === (main.deviceId ?? main.url)) ? list : [...list, main]))
      })
      if (signal.aborted) return
      if (mains.length > 0) break
    }
    setStatus('done')
  }, [])

  useEffect(() => {
    const abort = new AbortController()
    controller.current = abort
    // From a timer, not the effect body: the scan sets state as results arrive, and a cancelled start (strict mode's
    // double effect, a quick unmount) never begins.
    const start = setTimeout(() => void run(abort.signal), 0)
    return () => {
      clearTimeout(start)
      abort.abort()
    }
  }, [run])

  /** Search again (the button): clears the list and scans from scratch. */
  const rescan = useCallback(() => {
    controller.current?.abort()
    const abort = new AbortController()
    controller.current = abort
    setFound([])
    setStatus('scanning')
    void run(abort.signal)
  }, [run])

  return { status, found, rescan }
}
