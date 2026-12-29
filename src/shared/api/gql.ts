import { z } from 'zod'
import { GRAPHQL_URL } from '../config/env.ts'
import { sessionEvents } from '../session/sessionEvents.ts'
import { tokenStore } from '../session/tokenStore.ts'
import { AppError, endsSession } from './errors.ts'
import { createGqlClient } from './gqlClient.ts'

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

/** The app's one authenticated connection to the cloud API. */
export const gql = createGqlClient({
  url: GRAPHQL_URL,
  getAccessToken: () => tokenStore.getAccess(),
  refresh: refreshAccessToken,
  onSessionExpired: () => sessionEvents.emitExpired()
})
