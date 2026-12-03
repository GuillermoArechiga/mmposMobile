import { AppError, toAppError } from '../api/errors.ts'
import { replaceEqualDeep } from './structuralShare.ts'

export type QuerySource = 'none' | 'snapshot' | 'network'

export type QueryState<T> = {
  /** loading: nothing to show yet. ready: has data. error: failed with nothing to show. */
  status: 'loading' | 'ready' | 'error'
  data: T | null
  /** When `data` was last confirmed by the server (epoch ms), if known. */
  savedAt: number | null
  source: QuerySource
  refreshing: boolean
  error: AppError | null
}

export type QueryEvent<T> =
  /** `silent`: an automatic re-ask (a poll). What is on screen, an error included, stays until the answer. */
  | { type: 'start'; silent?: boolean }
  | { type: 'snapshot'; data: T; savedAt: number }
  | { type: 'success'; data: T; savedAt: number }
  | { type: 'failure'; error: AppError }

export const initialQueryState = <T>(): QueryState<T> => ({
  status: 'loading',
  data: null,
  savedAt: null,
  source: 'none',
  refreshing: false,
  error: null
})

/**
 * Returning the same state object tells React nothing changed (no redraw), so every event that changes nothing does
 * that; a fresh answer keeps every part equal to what is on screen (structural sharing), so unchanged rows keep their
 * objects and memoized components skip them.
 */
export function queryReducer<T>(state: QueryState<T>, event: QueryEvent<T>): QueryState<T> {
  switch (event.type) {
    case 'start': {
      if (event.silent) return state.refreshing ? state : { ...state, refreshing: true }
      // An answer of "nothing" (no sale yet, no open shift) is still an answer: don't go back to loading for it.
      const status = state.data !== null || state.status === 'ready' ? 'ready' : 'loading'
      if (state.refreshing && state.error === null && state.status === status) return state
      return { ...state, refreshing: true, error: null, status }
    }
    case 'snapshot':
      // Never let an old snapshot replace data the server already confirmed, nor redraw for the copy on screen.
      if (state.source === 'network' || event.data === state.data) return state
      return { ...state, data: event.data, savedAt: event.savedAt, source: 'snapshot', status: 'ready' }
    case 'success':
      return { status: 'ready', data: replaceEqualDeep(state.data, event.data), savedAt: event.savedAt, source: 'network', refreshing: false, error: null }
    case 'failure':
      // Keep whatever we have (cached copy): the screen shows it with the error.
      return { ...state, refreshing: false, error: event.error, status: state.data ? 'ready' : 'error' }
  }
}

/** Showing a cached copy because the server can't be reached. */
export const isOfflineCopy = <T>(state: QueryState<T>): boolean =>
  state.data !== null && state.source === 'snapshot' && state.error?.isConnectivity === true

export type RunQueryDeps<T> = {
  readSnapshot: () => Promise<{ data: T; savedAt: number } | null>
  writeSnapshot: (data: T) => Promise<unknown>
  fetcher: () => Promise<T>
  dispatch: (event: QueryEvent<T>) => void
  /** false once a newer request (different key) superseded this one. */
  isCurrent: () => boolean
  now?: () => number
  /** An automatic re-ask: see the `start` event. */
  silent?: boolean
}

/**
 * Stale-while-revalidate: show the last good answer immediately, then ask the
 * server; on failure keep the cached answer and report the error.
 */
export async function runQuery<T>(deps: RunQueryDeps<T>): Promise<void> {
  const now = deps.now ?? Date.now
  deps.dispatch({ type: 'start', silent: deps.silent })

  try {
    const snapshot = await deps.readSnapshot()
    if (snapshot && deps.isCurrent()) deps.dispatch({ type: 'snapshot', ...snapshot })
  } catch {
    /* an unreadable cache is just a cache miss */
  }

  try {
    const data = await deps.fetcher()
    if (!deps.isCurrent()) return
    const savedAt = now()
    deps.writeSnapshot(data).catch(() => {})
    deps.dispatch({ type: 'success', data, savedAt })
  } catch (err) {
    if (deps.isCurrent()) deps.dispatch({ type: 'failure', error: toAppError(err) })
  }
}

/**
 * Which request of a query is the live one. Starting another supersedes it (its answer is ignored), so a poll must
 * wait while one is in flight: with a poll shorter than the request timeout, neither an answer slower than the poll
 * nor the "can't reach the main" error would ever land.
 */
export function createRequestGate() {
  let latest = 0
  let busy = false
  return {
    start() {
      const mine = ++latest
      busy = true
      return {
        isCurrent: () => latest === mine,
        finish: () => {
          if (latest === mine) busy = false
        }
      }
    },
    /** Ignore whatever is in flight (the screen lost focus). */
    cancel() {
      latest++
      busy = false
    },
    isBusy: () => busy
  }
}

/** Stable cache key: scope (business/location), query name and params. */
export function queryKey(scope: string, name: string, params: Record<string, unknown> = {}): string {
  const sorted = Object.keys(params)
    .sort()
    .map((k) => `${k}=${JSON.stringify(params[k])}`)
    .join('&')
  return `${scope}|${name}|${sorted}`
}
