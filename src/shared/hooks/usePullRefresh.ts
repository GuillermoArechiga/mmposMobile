import { useState } from 'react'

/**
 * Pull-to-refresh state: the spinner shows only for a pull, until `refresh` settles. A screen's own reloads (polling,
 * live updates, focus) must never be wired to it.
 */
export function usePullRefresh(refresh: () => unknown) {
  const [refreshing, setRefreshing] = useState(false)
  const run = async () => {
    setRefreshing(true)
    try {
      await refresh()
    } finally {
      setRefreshing(false)
    }
  }
  return { refreshing, onRefresh: () => void run() }
}
