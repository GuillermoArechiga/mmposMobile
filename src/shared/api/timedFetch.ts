import { AppError } from './errors.ts'

type Options<T> = {
  fetchImpl: typeof fetch
  timeoutMs: number
  /** Reads the answer while the clock is still running: a body can hang too. */
  read?: (res: Response) => Promise<T>
}

/** A request that gives up after `timeoutMs`. Whatever goes wrong comes out as an AppError: TIMEOUT, or NETWORK. */
export async function timedFetch<T>(url: string, init: RequestInit, options: Required<Options<T>>): Promise<T>
export async function timedFetch(url: string, init: RequestInit, options: { fetchImpl: typeof fetch; timeoutMs: number }): Promise<Response>
export async function timedFetch<T>(url: string, init: RequestInit, { fetchImpl, timeoutMs, read }: Options<T>): Promise<T | Response> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const res = await fetchImpl(url, { ...init, signal: controller.signal })
    return read ? await read(res) : res
  } catch (err) {
    if (err instanceof AppError) throw err
    const aborted = controller.signal.aborted || (err instanceof Error && err.name === 'AbortError')
    throw new AppError(aborted ? 'TIMEOUT' : 'NETWORK', err instanceof Error ? err.message : String(err))
  } finally {
    clearTimeout(timer)
  }
}
