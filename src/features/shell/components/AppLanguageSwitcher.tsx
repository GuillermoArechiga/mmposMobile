import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { LanguageSwitcher } from '@/shared/ui/LanguageSwitcher'
import { LANGUAGE_OPTIONS, type LanguageCode } from '@/i18n/language'
import { useLanguageStore } from '@/i18n/languageStore'
import { useAuthStore } from '@/features/auth/store/useAuthStore'
import { businessService } from '@/features/business/services/businessService'

/**
 * The flag switcher, wired like the web: signed in, it changes the BUSINESS language (every device follows) and
 * drops any language this phone picked for itself; signed out (login, mode picker) it is a choice for this phone.
 */
export function AppLanguageSwitcher() {
  const { t } = useTranslation('nav')
  const language = useLanguageStore((s) => s.language)
  const setChoice = useLanguageStore((s) => s.setChoice)
  const clearChoice = useLanguageStore((s) => s.clearChoice)
  const user = useAuthStore((s) => s.user)
  const status = useAuthStore((s) => s.status)
  const patchBusiness = useAuthStore((s) => s.patchBusiness)
  const [busy, setBusy] = useState(false)
  const businessId = user?.business?.id ?? user?.businessId ?? null

  async function change(code: LanguageCode) {
    if (status !== 'signedIn' || !businessId) return setChoice(code)
    setBusy(true)
    try {
      await businessService.update({ id: businessId, language: code })
      await clearChoice()
      patchBusiness({ id: businessId, language: code })
    } catch {
      // The business could not be updated (offline, no permission): still switch this phone.
      await setChoice(code)
    } finally {
      setBusy(false)
    }
  }

  return <LanguageSwitcher options={LANGUAGE_OPTIONS} value={language} onChange={change} title={t('language')} busy={busy} />
}
