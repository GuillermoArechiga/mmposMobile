/** The public web pages the App Store listing points at (docs/app-store.md); the app links to the same ones. */
const WEB_URL = 'https://mmpos.cc'
export const SUPPORT_EMAIL = 'support@novacoders.cc'

export type LegalPage = 'privacy' | 'terms' | 'support'

export const legalUrl = (page: LegalPage, language: string): string => `${WEB_URL}/${page}?lang=${language.startsWith('es') ? 'es' : 'en'}`

/** A message to support, opened in the phone's mail app: the person reads it and sends it themselves. */
export const supportMailUrl = (subject: string, body: string): string => `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
