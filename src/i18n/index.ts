import { createInstance } from 'i18next'
import { initReactI18next } from 'react-i18next'
import { getLocales } from 'expo-localization'
import { FALLBACK_LANGUAGE, resolveLanguage } from './language.ts'
import { resources } from './resources.ts'

/** The phone's own language (used until a choice or the business language is known). */
export const deviceLanguage = (): string | null => getLocales()[0]?.languageCode ?? null

const i18n = createInstance()

void i18n.use(initReactI18next).init({
  resources,
  lng: resolveLanguage({ device: deviceLanguage() }),
  fallbackLng: FALLBACK_LANGUAGE,
  defaultNS: 'common',
  ns: Object.keys(resources.es),
  interpolation: { escapeValue: false },
  returnNull: false
})

export default i18n
