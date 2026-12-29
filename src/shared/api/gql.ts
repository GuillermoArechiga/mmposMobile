import { z } from 'zod'
import { GRAPHQL_URL } from '../config/env.ts'
import { sessionEvents } from '../session/sessionEvents.ts'
import { tokenStore } from '../session/tokenStore.ts'
import { AppError, endsSession } from './errors.ts'
import type { Validator } from '../lan/rpcClient.ts'
import { createGqlClient, type GqlClient } from './gqlClient.ts'

const REFRESH_MUTATION = `
  mutation RefreshSession($input: RefreshSessionInput!) {
    refreshSession(input: $input) { success message data { accessToken refreshToken } }
  }
`
const refreshSchema = z.object({
  refreshSession: z.object({
    success: z.boolean(),
    message: z.string().nullish(),
    data: z.object({ accessToken: z.string(), refreshToken: z.string().nullish() }).nullish()
  })
})

/** Requests that need no session (sign in, password reset, token refresh). */
export const publicGql = createGqlClient({
  url: GRAPHQL_URL,
  getAccessToken: async () => null,
  refresh: async () => null,
  onSessionExpired: () => {}
})

let inFlight: Promise<string | null> | null = null

/** One refresh at a time, however many requests hit an expired token together. */
export function refreshAccessToken(): Promise<string | null> {
  inFlight ??= (async () => {
    const refreshToken = await tokenStore.getRefresh()
    if (!refreshToken) return null
    const result = await publicGql.request(REFRESH_MUTATION, { input: { refreshToken } }, { schema: refreshSchema, auth: false })
    const { success, message, data } = result.refreshSession
    if (!success || !data) {
      const error = new AppError('SERVER', message ?? 'refresh failed', message ?? null)
      if (endsSession(error)) return null
      // The server could not answer: keep the session and try again later.
      throw error
    }
    await tokenStore.set(data)
    return data.accessToken
  })().finally(() => {
    inFlight = null
  })
  return inFlight
}

const cloud = createGqlClient({
  url: GRAPHQL_URL,
  getAccessToken: () => tokenStore.getAccess(),
  refresh: refreshAccessToken,
  onSessionExpired: () => sessionEvents.emitExpired()
})

/** Answers some of the admin pages' queries on this device, in the server's shape. */
export type LocalAnswers = {
  answers: (operation: string) => boolean
  ask: (operation: string, variables: Record<string, unknown>) => Promise<unknown>
}
let own: LocalAnswers | null = null

/** While this device is itself the main, its own database answers instead of the server (shared/lan/rpc.ts answerHere). */
export function answerQueriesHere(answers: LocalAnswers | null): void {
  own = answers
}

const operationName = (query: string): string => /^\s*(?:query|mutation)\s+(\w+)/.exec(query)?.[1] ?? ''

/** The app's one authenticated connection to the cloud API. */
export const gql: GqlClient = {
  async request<T = unknown>(query: string, variables: Record<string, unknown> = {}, options: { schema?: Validator<T>; auth?: boolean } = {}): Promise<T> {
    const operation = operationName(query)
    if (!own?.answers(operation)) return cloud.request(query, variables, options)
    const answer = await own.ask(operation, variables)
    if (!options.schema) return answer as T
    const parsed = options.schema.safeParse(answer)
    if (!parsed.success) throw new AppError('CONTRACT', `${operation}: ${parsed.error.message}`.slice(0, 600))
    return parsed.data
  }
}
