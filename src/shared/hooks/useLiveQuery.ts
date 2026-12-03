import { useCallback, useEffect, useReducer, useRef, useState } from 'react'
import { useFocusEffect } from 'expo-router'
import { memoryCache } from '../query/memoryCache.ts'
import { createRequestGate, initialQueryState, queryReducer, runQuery, type QueryState } from '../query/queryState.ts'

type Options<T> = {
  /** Cache key (see queryKey). A new key starts a new query. */
  cacheKey: string
  fetcher: () => Promise<T>
  enabled?: boolean
  /** Re-ask the main this often while the screen is focused. */
  pollMs?: number
}

/**
 * A live read from the main device: shows the last answer instantly (memory
 * only, D17), refreshes whenever the screen gains focus and, optionally, on a
 * timer while it stays focused. If the main can't be reached the last answer
 * stays on screen with the error, so the UI can say "as of hh:mm".
 */
export function useLiveQuery<T>({ cacheKey, fetcher, enabled = true, pollMs }: Options<T>) {
  const [state, dispatch] = useReducer(queryReducer<T>, undefined, initialQueryState<T>)
  const [gate] = useState(createRequestGate)
  const fetcherRef = useRef(fetcher)
  useEffect(() => {
    fetcherRef.current = fetcher
  })

  const execute = useCallback(async (silent: boolean) => {
    const request = gate.start()
    await runQuery<T>({
      silent,
      readSnapshot: async () => memoryCache.get<T>(cacheKey),
      writeSnapshot: async (data) => memoryCache.put(cacheKey, data),
      fetcher: () => fetcherRef.current(),
      dispatch,
      isCurrent: request.isCurrent
    })
    request.finish()
  }, [cacheKey, gate])
  const run = useCallback(() => execute(false), [execute])

  useFocusEffect(
    useCallback(() => {
      if (!enabled) return undefined
      void run()
      const poll = () => {
        if (!gate.isBusy()) void execute(true)
      }
      const timer = pollMs ? setInterval(poll, pollMs) : null
      return () => {
        gate.cancel()
        if (timer) clearInterval(timer)
      }
    }, [enabled, run, execute, pollMs, gate])
  )

  return { ...state, refetch: run } as QueryState<T> & { refetch: () => Promise<void> }
}
