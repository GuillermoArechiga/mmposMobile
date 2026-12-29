import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import {
  formatDate,
  formatDateTime,
  formatMoney,
  formatMoneyWhole,
  formatMoneyCompact,
  formatNumber,
  formatPercent,
  formatSignedPercent,
  formatTime,
  formatWeekday,
  formatLongDate,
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
      moneyWhole: (value: number | null | undefined) => formatMoneyWhole(value, lang, currency),
      /** "$", for a field where an amount is typed. */
      moneySymbol: formatMoneyWhole(0, lang, currency).replace(/[\d.,\s]/g, ''),
      moneyCompact: (value: number) => formatMoneyCompact(value, lang, currency),
      number: (value: number | null | undefined, maxDecimals?: number) => formatNumber(value, lang, maxDecimals),
      /** For a text with a count: its number picks singular or plural, and `n` is what is shown. */
      count: (value: number | null | undefined) => ({ count: value ?? 0, n: formatNumber(value ?? 0, lang) }),
      percent: (value: number | null | undefined) => formatPercent(value, lang),
      signedPercent: (value: number | null | undefined) => formatSignedPercent(value, lang),
      date: (value: string | number | Date | null | undefined) => formatDate(value, lang),
      weekday: (value: string | number | Date | null | undefined) => formatWeekday(value, lang),
      longDate: (value: string | number | Date | null | undefined) => formatLongDate(value, lang),
      time: (value: string | number | Date | null | undefined) => formatTime(value, lang),
      dateTime: (value: string | number | Date | null | undefined) => formatDateTime(value, lang)
    }),
    [lang, currency]
  )
}
