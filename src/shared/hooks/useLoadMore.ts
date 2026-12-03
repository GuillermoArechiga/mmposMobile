import { useCallback, useEffect, useRef, useState } from 'react'
import { toAppError, type AppError } from '../api/errors.ts'

type Page<T> = { items: T[]; page: number; totalPages: number }

/**
 * "Load more" for a paged list whose FIRST page is a live query: later pages are
 * fetched on demand and appended; whenever the first page refreshes (or the
 * filters change) the extra pages are dropped so nothing goes stale or doubles up.
 */
export function useLoadMore<T>({
  first,
  resetKey,
  getId,
  fetchPage
}: {
  first: Page<T> | null
  /** Changes whenever the filters do. */
  resetKey: string
  getId: (item: T) => string
  fetchPage: (page: number) => Promise<Page<T>>
}) {
  const [extra, setExtra] = useState<T[]>([])
  const [lastPage, setLastPage] = useState(1)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<AppError | null>(null)
  // Bumped whenever extra pages become obsolete; in-flight page loads compare against it.
  const [epoch, setEpoch] = useState(0)
  const epochRef = useRef(0)
  useEffect(() => {
    epochRef.current = epoch
  }, [epoch])

  // Reset while rendering (React's "adjust state on prop change" pattern) so no stale frame shows extra pages.
  const [seen, setSeen] = useState({ first, resetKey })
  if (seen.first !== first || seen.resetKey !== resetKey) {
    setSeen({ first, resetKey })
    setExtra([])
    setLastPage(1)
    setLoading(false)
    setError(null)
    setEpoch((e) => e + 1)
  }

  const hasMore = first !== null && lastPage < (first.totalPages ?? 1)

  const loadMore = useCallback(async () => {
    if (!hasMore || loading) return
    const mine = epoch
    setLoading(true)
    setError(null)
    try {
      const next = await fetchPage(lastPage + 1)
      if (epochRef.current !== mine) return
      setExtra((current) => [...current, ...next.items])
      setLastPage(lastPage + 1)
    } catch (err) {
      if (epochRef.current === mine) setError(toAppError(err))
    } finally {
      if (epochRef.current === mine) setLoading(false)
    }
  }, [epoch, fetchPage, hasMore, lastPage, loading])

  const ids = new Set<string>()
  const items = [...(first?.items ?? []), ...extra].filter((item) => {
    const id = getId(item)
    if (ids.has(id)) return false
    ids.add(id)
    return true
  })

  return { items, hasMore, loading, error, loadMore }
}
