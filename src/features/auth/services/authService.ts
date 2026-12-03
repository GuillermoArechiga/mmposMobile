import { z } from 'zod'
import { AppError } from '../../../shared/api/errors.ts'
import { gql, publicGql } from '../../../shared/api/gql.ts'
import { tokenStore } from '../../../shared/session/tokenStore.ts'
import { loginSchema, meSchema, plainResultSchema, type AuthUser } from '../schemas.ts'

const USER_FIELDS = `
  id name lastName email phone phonePrefix role businessId locationId isActive createdAt
  business { id name address language currency isActive }
`

const LOGIN = `
  mutation Login($input: LoginInput!) {
    login(input: $input) { success message data { accessToken refreshToken user { ${USER_FIELDS} } } }
  }
`
const ME = `query Me { me { success message data { ${USER_FIELDS} } } }`
const LOGOUT = `mutation Logout($input: LogoutInput) { logout(input: $input) { success message } }`
const REQUEST_RESET = `
  mutation RequestPasswordReset($input: RequestPasswordResetInput!) {
    requestPasswordReset(input: $input) { success message }
  }
`
const RESET = `
  mutation ResetPassword($input: ResetPasswordInput!) { resetPassword(input: $input) { success message } }
`

/** The server answers `{success:false, message:<CODE>}` for expected failures (same contract as the web). */
const failure = (message: string | null) => new AppError('VALIDATION', message ?? 'unknown', message ?? 'LOGIN_FAILED')

export const authService = {
  async login(identifier: string, password: string): Promise<AuthUser> {
    const { login } = await publicGql.request(LOGIN, { input: { identifier, password } }, { schema: loginSchema, auth: false })
    if (!login.success || !login.data?.user) throw failure(login.message)
    await tokenStore.set(login.data)
    return login.data.user
  },

  async me(): Promise<AuthUser> {
    const { me } = await gql.request(ME, {}, { schema: meSchema })
    if (!me.success || !me.data) throw failure(me.message)
    return me.data
  },

  /** Best effort: the phone is signed out locally whatever the server says. */
  async logout(): Promise<void> {
    const [accessToken, refreshToken] = await Promise.all([tokenStore.getAccess(), tokenStore.getRefresh()])
    await tokenStore.clear()
    if (accessToken && refreshToken) {
      void gql.request(LOGOUT, { input: { refreshToken } }, { schema: z.unknown() }).catch(() => {})
    }
  },

  async requestPasswordReset(identifier: string): Promise<void> {
    const r = await publicGql.request(REQUEST_RESET, { input: { identifier } }, { schema: plainResultSchema('requestPasswordReset'), auth: false })
    if (!r.requestPasswordReset.success) throw failure(r.requestPasswordReset.message)
  },

  async resetPassword(input: { identifier: string; code: string; newPassword: string }): Promise<void> {
    const r = await publicGql.request(RESET, { input }, { schema: plainResultSchema('resetPassword'), auth: false })
    if (!r.resetPassword.success) throw failure(r.resetPassword.message)
  }
}
