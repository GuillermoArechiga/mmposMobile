import { create } from 'zustand'
import { endsSession, toAppError, type AppError } from '../../../shared/api/errors.ts'
import { useFormatSettings } from '../../../shared/format/formatSettings.ts'
import { memoryCache } from '../../../shared/query/memoryCache.ts'
import { sessionEvents } from '../../../shared/session/sessionEvents.ts'
import { tokenStore } from '../../../shared/session/tokenStore.ts'
import { resetAllStores } from '../../../shared/store/resettable.ts'
import { useLanguageStore } from '../../../i18n/languageStore.ts'
import type { AuthUser } from '../schemas.ts'
import { authService } from '../services/authService.ts'

type AuthState = {
  /** loading: reading the keychain. unreachable: signed in but the server can't be reached. */
  status: 'loading' | 'signedOut' | 'signedIn' | 'unreachable'
  user: AuthUser | null
  /** Why the last sign-in failed (server code like INVALID_CREDENTIALS) or an AppError code. */
  error: AppError | null
  busy: boolean
  /** Why we are signed out, to show the right message. */
  reason: 'expired' | null
  hydrate: () => Promise<void>
  login: (identifier: string, password: string) => Promise<void>
  logout: () => Promise<void>
  clearError: () => void
  /** Merge edited business fields into the signed-in user (and apply its language/currency). */
  patchBusiness: (business: Partial<NonNullable<AuthUser['business']>> & { id: string }) => void
  /** Merge edited profile fields into the signed-in user (menu, settings) without a round-trip. */
  patchUser: (patch: Partial<AuthUser>) => void
}

const applyBusiness = (user: AuthUser) => {
  // The business decides language and currency (unless this phone picked a language), like the web.
  useLanguageStore.getState().setBusinessLanguage(user.business?.language)
  useFormatSettings.getState().setCurrency(user.business?.currency)
}

export const useAuthStore = create<AuthState>((set) => ({
  status: 'loading',
  user: null,
  error: null,
  busy: false,
  reason: null,

  async hydrate() {
    if (!(await tokenStore.getAccess())) {
      set({ status: 'signedOut', user: null })
      return
    }
    try {
      const user = await authService.me()
      applyBusiness(user)
      set({ status: 'signedIn', user, error: null })
    } catch (err) {
      const error = toAppError(err)
      // A flaky network or a server in trouble must never sign anyone out: keep the tokens and offer a retry.
      if (!endsSession(error)) set({ status: 'unreachable', error })
      else {
        await tokenStore.clear()
        set({ status: 'signedOut', user: null, error: null })
      }
    }
  },

  async login(identifier, password) {
    set({ busy: true, error: null })
    try {
      const user = await authService.login(identifier, password)
      applyBusiness(user)
      set({ status: 'signedIn', user, busy: false, reason: null })
    } catch (err) {
      set({ busy: false, error: toAppError(err) })
      throw err
    }
  },

  async logout() {
    await authService.logout()
    memoryCache.clear()
    resetAllStores()
    set({ status: 'signedOut', user: null, error: null, reason: null })
  },

  clearError: () => set({ error: null }),

  patchBusiness(business) {
    const user = useAuthStore.getState().user
    if (!user || (user.business?.id !== business.id && user.businessId !== business.id)) return
    const merged = { ...user, business: { ...(user.business ?? { id: business.id, name: '', address: null, language: null, currency: null, isActive: true }), ...business } } as AuthUser
    applyBusiness(merged)
    set({ user: merged })
  },

  patchUser: (patch) => set((s) => ({ user: s.user ? { ...s.user, ...patch } : s.user }))
}))

// The server ended the session (refresh refused): same as logging out, with a message.
sessionEvents.onExpired(() => {
  if (useAuthStore.getState().status !== 'signedIn') return
  void tokenStore.clear()
  memoryCache.clear()
  resetAllStores({ sessionEnded: true })
  useAuthStore.setState({ status: 'signedOut', user: null, reason: 'expired' })
})
