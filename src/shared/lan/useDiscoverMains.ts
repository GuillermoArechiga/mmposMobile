import { useCallback, useEffect, useRef, useState } from 'react'
import { discoverMains, refreshMains, upsertMain, type FoundMain } from './discovery.ts'
import { lanAddress } from './lanAddress.ts'

export type DiscoveryStatus =
  | 'scanning' // the first search: nothing to show yet
  | 'done' // finished: `found` is everything the network answered
  | 'noWifi' // not on a Wi-Fi/Ethernet network (or no usable address), so there is nothing to scan

/**
 * A main on this same computer, only for a simulator: it shares the computer's address, which a search leaves out as
 * the phone's own. Never set in an app that is published.
 */
const SAME_COMPUTER = process.env.EXPO_PUBLIC_LAN_MAIN
const alwaysAsk = SAME_COMPUTER ? [SAME_COMPUTER] : []

// A search asked for by hand lasts at least this long: an instant answer would blink instead of showing it looked.
const MIN_SEARCH_MS = 900

type Outcome = { status: Exclude<DiscoveryStatus, 'scanning'>; found: FoundMain[] }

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
  const [again, setAgain] = useState(false)
  const controller = useRef<AbortController | null>(null)
  const priority = useRef(priorityUrls)
  useEffect(() => {
    priority.current = priorityUrls
  })

  const scan = useCallback(async (signal: AbortSignal): Promise<Outcome> => {
    const localIp = await lanAddress()
    if (!localIp) return { status: 'noWifi', found: [] }
    let mains: FoundMain[] = []
    for (let pass = 0; pass < 2 && mains.length === 0 && !signal.aborted; pass++) {
      mains = await discoverMains({
        localIp,
        priorityUrls: [...alwaysAsk, ...priority.current],
        signal,
        onFound: (main) => setFound((list) => upsertMain(list, main))
      })
    }
    return { status: 'done', found: mains }
  }, [])

  /** Runs a search and shows how it ended. What is on screen stays there until then. */
  const search = useCallback(
    async (minimumMs: number) => {
      controller.current?.abort()
      const abort = new AbortController()
      controller.current = abort
      const [outcome] = await Promise.all([scan(abort.signal), new Promise((resolve) => setTimeout(resolve, minimumMs))])
      if (abort.signal.aborted) return
      setFound((list) => refreshMains(list, outcome.found))
      setStatus(outcome.status)
      setAgain(false)
    },
    [scan]
  )

  useEffect(() => {
    // From a timer, not the effect body: the scan sets state as results arrive, and a cancelled start (strict mode's
    // double effect, a quick unmount) never begins.
    const start = setTimeout(() => void search(0), 0)
    return () => {
      clearTimeout(start)
      controller.current?.abort()
    }
  }, [search])

  /** Search again (the button). */
  const rescan = useCallback(() => {
    setAgain(true)
    void search(MIN_SEARCH_MS)
  }, [search])

  return { status, found, searching: again || status === 'scanning', rescan }
}
