import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import {
  formatDate,
  formatDateTime,
  formatMoney,
  formatNumber,
  formatPercent,
  formatSignedPercent,
  formatTime,
  type Lang
} from '../format/format.ts'
import { useFormatSettings } from '../format/formatSettings.ts'

/** Language- and currency-aware formatters bound to the current app language. */
export function useFormatters() {
  const { i18n } = useTranslation()
  const currency = useFormatSettings((s) => s.currency)
  const lang: Lang = i18n.language === 'en' ? 'en' : 'es'

  return useMemo(
    () => ({
      lang,
      money: (value: number | null | undefined) => formatMoney(value, lang, currency),
      number: (value: number | null | undefined, maxDecimals?: number) => formatNumber(value, lang, maxDecimals),
      percent: (value: number | null | undefined) => formatPercent(value, lang),
      signedPercent: (value: number | null | undefined) => formatSignedPercent(value, lang),
      date: (value: string | number | Date | null | undefined) => formatDate(value, lang),
      time: (value: string | number | Date | null | undefined) => formatTime(value, lang),
      dateTime: (value: string | number | Date | null | undefined) => formatDateTime(value, lang)
    }),
    [lang, currency]
  )
}
