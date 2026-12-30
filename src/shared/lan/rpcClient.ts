import { AppError } from '../api/errors.ts'

export type MainLink = { url: string; token: string }

export type Validator<T> = {
  safeParse: (value: unknown) => { success: true; data: T } | { success: false; error: { message: string } }
}

export type RpcClientDeps = {
  getLink: () => Promise<MainLink | null>
  fetchImpl?: typeof fetch
  timeoutMs?: number
  /** A request never reached the main (off, or at a new address). */
  onUnreachable?: () => void
  /** A main refused this device's token. Answering `false` says it was not ours: the link stands, ours is not there. */
  onUnlinked: () => void | Promise<boolean>
  /** Handheld: the staff session sent as `x-staff-session` (null while nobody is unlocked). */
  getStaffSession?: () => string | null
  /** Handheld: the main answered 423, the staff session ended (idle or locked elsewhere). */
  onStaffLocked?: () => void
}

type RpcResponse = { ok?: boolean; result?: unknown; error?: string }

const DEFAULT_TIMEOUT_MS = 15_000

/**
 * JSON turns `undefined` arguments into `null`; the main restores them from
 * `undefinedIndexes` so handler defaults like `(_, filters = {})` still apply
 * (same encoding as mmPosApp's stationRpc.js).
 */
export function encodeArgs(args: unknown[] = []): { args: unknown[]; undefinedIndexes: number[] } {
  const undefinedIndexes: number[] = []
  args.forEach((arg, index) => {
    if (arg === undefined) undefinedIndexes.push(index)
  })
  return { args: args.map((arg) => (arg === undefined ? null : arg)), undefinedIndexes }
}

/**
 * The only thing that calls the main's `POST /rpc`: runs one allowlisted
 * channel there and returns its result. Normalizes every failure into an
 * AppError and optionally validates the result at the boundary.
 */
export function createRpcClient(deps: RpcClientDeps) {
  const refused = async () => new AppError((await deps.onUnlinked()) === false ? 'NETWORK' : 'UNLINKED', 'token refused')
  const fetchImpl = deps.fetchImpl ?? fetch
  const timeoutMs = deps.timeoutMs ?? DEFAULT_TIMEOUT_MS

  async function call<T = unknown>(channel: string, args: unknown[] = [], options: { schema?: Validator<T> } = {}): Promise<T> {
    const link = await deps.getLink()
    if (!link) throw new AppError('NOT_LINKED')

    const staffSession = deps.getStaffSession?.() ?? null
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), timeoutMs)
    let res: Response
    try {
      res = await fetchImpl(`${link.url}/rpc`, {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          'x-local-token': link.token,
          ...(staffSession ? { 'x-staff-session': staffSession } : {})
        },
        body: JSON.stringify({ channel, ...encodeArgs(args) })
      })
    } catch (err) {
      const aborted = err instanceof Error && err.name === 'AbortError'
      deps.onUnreachable?.()
      throw new AppError(aborted ? 'TIMEOUT' : 'NETWORK', err instanceof Error ? err.message : String(err))
    } finally {
      clearTimeout(timer)
    }

    let body: RpcResponse
    try {
      body = (await res.json()) as RpcResponse
    } catch {
      throw new AppError('SERVER', `HTTP ${res.status}: not JSON`)
    }

    if (res.status === 401) throw await refused()
    if (res.status === 423) {
      deps.onStaffLocked?.()
      throw new AppError('STAFF_LOCKED', channel)
    }
    if (res.status === 403) throw new AppError('FORBIDDEN', channel)
    if (res.status === 409) throw new AppError('MAIN_SUPERSEDED')
    if (!res.ok) throw new AppError('SERVER', `HTTP ${res.status}`)
    // A handler error travels back as data, with the message the main raised.
    if (!body.ok) throw new AppError('VALIDATION', channel, body.error ?? null)

    if (!options.schema) return body.result as T
    const parsed = options.schema.safeParse(body.result)
    if (!parsed.success) {
      throw new AppError('CONTRACT', `${channel}: ${parsed.error.message}`.slice(0, 600))
    }
    return parsed.data
  }

  /**
   * A token-authenticated request on the main outside `/rpc` (`/display/pos-state`, `/kitchen/assign`...), with the
   * same error mapping as `call`. The answer's own `ok:false` (a refusal the screen explains) is returned, not thrown.
   */
  async function request<T = unknown>(method: 'GET' | 'POST', path: string, payload: unknown, options: { schema?: Validator<T> } = {}): Promise<T> {
    const link = await deps.getLink()
    if (!link) throw new AppError('NOT_LINKED')
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), timeoutMs)
    let res: Response
    try {
      res = await fetchImpl(`${link.url}${path}`, {
        method,
        signal: controller.signal,
        headers: { 'x-local-token': link.token, ...(method === 'POST' ? { 'Content-Type': 'application/json' } : {}) },
        ...(method === 'POST' ? { body: JSON.stringify(payload ?? {}) } : {})
      })
    } catch (err) {
      const aborted = err instanceof Error && err.name === 'AbortError'
      deps.onUnreachable?.()
      throw new AppError(aborted ? 'TIMEOUT' : 'NETWORK', err instanceof Error ? err.message : String(err))
    } finally {
      clearTimeout(timer)
    }
    if (res.status === 401) throw await refused()
    if (res.status === 403) throw new AppError('FORBIDDEN', path)
    let body: unknown
    try {
      body = await res.json()
    } catch {
      throw new AppError('SERVER', `HTTP ${res.status}: not JSON`)
    }
    if (!res.ok) throw new AppError('SERVER', `HTTP ${res.status}`)
    if (!options.schema) return body as T
    const parsed = options.schema.safeParse(body)
    if (!parsed.success) throw new AppError('CONTRACT', `${path}: ${parsed.error.message}`.slice(0, 600))
    return parsed.data
  }

  /** A token-authenticated GET on the main (e.g. `/display/pos-state`). */
  const get = <T = unknown>(path: string, options: { schema?: Validator<T> } = {}): Promise<T> => request<T>('GET', path, undefined, options)

  /** A token-authenticated POST of JSON on the main (e.g. `/kitchen/assign`). */
  const post = <T = unknown>(path: string, payload: unknown, options: { schema?: Validator<T> } = {}): Promise<T> => request<T>('POST', path, payload, options)

  return { call, get, post }
}

export type RpcClient = ReturnType<typeof createRpcClient>
