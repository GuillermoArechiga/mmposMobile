import { AppError } from './errors.ts'
import type { Validator } from '../lan/rpcClient.ts'

export type GqlDeps = {
  url: string
  /** Current access token, or null when signed out. */
  getAccessToken: () => Promise<string | null>
  /**
   * Gets a new access token with the stored refresh token. Returns null when the
   * server REFUSES the refresh (session over); throws on connectivity problems
   * so a flaky network never signs anyone out.
   */
  refresh: () => Promise<string | null>
  onSessionExpired: () => void
  fetchImpl?: typeof fetch
  timeoutMs?: number
}

type GqlBody = { data?: unknown; errors?: { message?: string }[] }

const DEFAULT_TIMEOUT_MS = 20_000
const UNAUTHORIZED = new Set(['Unauthorized', 'Invalid token', 'Token expired'])

/**
 * The one GraphQL transport (same endpoint and auth as mmPosWeb's gqlRequest):
 * bearer token, one transparent refresh on an auth error, every failure turned
 * into an AppError, and the answer validated at the boundary.
 */
export function createGqlClient(deps: GqlDeps) {
  const fetchImpl = deps.fetchImpl ?? fetch
  const timeoutMs = deps.timeoutMs ?? DEFAULT_TIMEOUT_MS

  async function send(query: string, variables: unknown, token: string | null): Promise<GqlBody> {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), timeoutMs)
    let res: Response
    try {
      res = await fetchImpl(deps.url, {
        method: 'POST',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ query, variables })
      })
    } catch (err) {
      const aborted = err instanceof Error && err.name === 'AbortError'
      throw new AppError(aborted ? 'TIMEOUT' : 'NETWORK', err instanceof Error ? err.message : String(err))
    } finally {
      clearTimeout(timer)
    }
    // A proxy's error page, or a server in trouble: the same as not reaching it.
    if (res.status >= 500) throw new AppError('NETWORK', `HTTP ${res.status}`)
    try {
      return (await res.json()) as GqlBody
    } catch {
      throw new AppError('NETWORK', `HTTP ${res.status}: not JSON`)
    }
  }

  const isUnauthorized = (body: GqlBody): boolean =>
    Boolean(body.errors?.some((e) => e.message && UNAUTHORIZED.has(e.message)))

  async function request<T = unknown>(
    query: string,
    variables: Record<string, unknown> = {},
    options: { schema?: Validator<T>; auth?: boolean } = {}
  ): Promise<T> {
    const auth = options.auth !== false
    let body = await send(query, variables, auth ? await deps.getAccessToken() : null)

    if (auth && isUnauthorized(body)) {
      const fresh = await deps.refresh()
      if (!fresh) {
        deps.onSessionExpired()
        throw new AppError('SESSION_EXPIRED')
      }
      body = await send(query, variables, fresh)
      if (isUnauthorized(body)) {
        deps.onSessionExpired()
        throw new AppError('SESSION_EXPIRED')
      }
    }

    if (body.errors?.length) {
      const message = body.errors[0].message ?? 'Request failed'
      throw new AppError('VALIDATION', message.slice(0, 200), message)
    }
    if (body.data === undefined || body.data === null) throw new AppError('SERVER', 'no data')

    if (!options.schema) return body.data as T
    const parsed = options.schema.safeParse(body.data)
    if (!parsed.success) throw new AppError('CONTRACT', parsed.error.message.slice(0, 600))
    return parsed.data
  }

  return { request }
}

export type GqlClient = ReturnType<typeof createGqlClient>
