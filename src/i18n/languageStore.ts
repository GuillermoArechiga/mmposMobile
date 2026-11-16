import { create } from 'zustand'
import { getLocalDb } from '../shared/db/database.ts'
import i18n, { deviceLanguage } from './index.ts'
import { normalizeLanguage, resolveLanguage, type LanguageCode } from './language.ts'

const CHOICE_KEY = 'language.choice'

type LanguageState = {
  /** What the person picked on this device (null = follow the business / phone). */
  choice: LanguageCode | null
  /** The main device's business language, learned once connected. */
  business: LanguageCode | null
  language: LanguageCode
  hydrate: () => Promise<void>
  setChoice: (code: LanguageCode) => Promise<void>
  /** Forget this device's own choice, so the business language applies again. */
  clearChoice: () => Promise<void>
  setBusinessLanguage: (value: string | null | undefined) => void
}

function apply(choice: LanguageCode | null, business: LanguageCode | null): LanguageCode {
  const language = resolveLanguage({ choice, business, device: deviceLanguage() })
  if (i18n.language !== language) void i18n.changeLanguage(language)
  return language
}

export const useLanguageStore = create<LanguageState>((set, get) => ({
  choice: null,
  business: null,
  language: resolveLanguage({ device: deviceLanguage() }),

  async hydrate() {
    const { meta } = await getLocalDb()
    const choice = normalizeLanguage(await meta.get(CHOICE_KEY))
    set({ choice, language: apply(choice, get().business) })
  },

  async setChoice(code) {
    const { meta } = await getLocalDb()
    await meta.set(CHOICE_KEY, code)
    set({ choice: code, language: apply(code, get().business) })
  },

  async clearChoice() {
    const { meta } = await getLocalDb()
    await meta.delete(CHOICE_KEY)
    set({ choice: null, language: apply(null, get().business) })
  },

  setBusinessLanguage(value) {
    const business = normalizeLanguage(value)
    set({ business, language: apply(get().choice, business) })
  }
}))
