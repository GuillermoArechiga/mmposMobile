import { AppError } from './errors.ts'
import type { GqlDeps } from './gqlClient.ts'
import type { Validator } from '../lan/rpcClient.ts'

export type RestDeps = Omit<GqlDeps, 'url'> & {
  baseUrl: string
  /** Sent on every request: the server checks the app's version before letting it sync. */
  appVersion: string
}

type RestRequest<T> = { path: string; method?: 'GET' | 'POST'; body?: Record<string, unknown>; /** A file, sent as it is instead of JSON. */ bytes?: { data: Uint8Array; type: string }; schema: Validator<T>; timeoutMs?: number }

const DEFAULT_TIMEOUT_MS = 30_000

/**
 * The cloud's REST endpoints: a main POS's (/devices/main, /sync), the same ones the desktop calls with its
 * restClient.js, and the product photos'. Same session and errors as the GraphQL client: one transparent refresh on a 401, and a flaky network
 * never ends the session.
 */
export function createRestClient(deps: RestDeps) {
  const fetchImpl = deps.fetchImpl ?? fetch

  async function send(input: RestRequest<unknown>, token: string | null): Promise<{ status: number; ok: boolean; data: unknown }> {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), input.timeoutMs ?? deps.timeoutMs ?? DEFAULT_TIMEOUT_MS)
    try {
      const res = await fetchImpl(`${deps.baseUrl}${input.path}`, {
        method: input.method ?? 'GET',
        signal: controller.signal,
        headers: {
          ...(input.bytes ? { 'Content-Type': input.bytes.type } : input.body ? { 'Content-Type': 'application/json' } : {}),
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          'X-App-Platform': 'mobile',
          'X-App-Version': deps.appVersion
        },
        // The app's fetch (Expo's) sends a Uint8Array as it is on iOS and Android, with no file or base64 in between.
        ...(input.bytes ? { body: input.bytes.data as BodyInit } : input.body ? { body: JSON.stringify(input.body) } : {})
      })
      const text = await res.text()
      let data: unknown = null
      try {
        data = JSON.parse(text)
      } catch {
        // a proxy's HTML page or an empty body: handled by status / schema below
      }
      return { status: res.status, ok: res.ok, data }
    } catch (err) {
      const aborted = err instanceof Error && err.name === 'AbortError'
      throw new AppError(aborted ? 'TIMEOUT' : 'NETWORK', err instanceof Error ? err.message : String(err))
    } finally {
      clearTimeout(timer)
    }
  }

  async function request<T>(input: RestRequest<T>): Promise<T> {
    let res = await send(input, await deps.getAccessToken())
    if (res.status === 401) {
      const fresh = await deps.refresh()
      if (fresh) res = await send(input, fresh)
      if (!fresh || res.status === 401) {
        deps.onSessionExpired()
        throw new AppError('SESSION_EXPIRED')
      }
    }
    if (!res.ok) {
      const raw = (res.data as { message?: unknown } | null)?.message
      const message = typeof raw === 'string' ? raw : null
      if (res.status >= 500 || !message) throw new AppError('SERVER', `HTTP ${res.status}`, message)
      throw new AppError('VALIDATION', `HTTP ${res.status}`, message, res.data)
    }
    const parsed = input.schema.safeParse(res.data)
    if (!parsed.success) throw new AppError('CONTRACT', parsed.error.message.slice(0, 600))
    return parsed.data
  }

  /** A public file's bytes, or null when the server does not have it. Sent without the session, so it can never end it. */
  async function download(path: string, timeoutMs = DEFAULT_TIMEOUT_MS): Promise<Uint8Array | null> {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), timeoutMs)
    try {
      const res = await fetchImpl(`${deps.baseUrl}${path}`, { signal: controller.signal })
      if (res.status === 404) return null
      if (!res.ok) throw new AppError('SERVER', `HTTP ${res.status}`)
      return new Uint8Array(await res.arrayBuffer())
    } catch (err) {
      if (err instanceof AppError) throw err
      throw new AppError(controller.signal.aborted ? 'TIMEOUT' : 'NETWORK', err instanceof Error ? err.message : String(err))
    } finally {
      clearTimeout(timer)
    }
  }

  return { request, download }
}
