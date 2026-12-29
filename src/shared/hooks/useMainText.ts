import { useTranslation } from 'react-i18next'
import { isAnsweredHere } from '../lan/rpc'

/** A manager page's texts: on a main POS, the desktop's own words where they differ (`main` in the locale file). */
export function useMainText(namespace: 'inventory' | 'report') {
  const { t: translate } = useTranslation(namespace)
  const t = (key: string, options: Record<string, unknown> = {}): string => translate(isAnsweredHere() && !key.includes(':') ? [`main.${key}`, key] : key, options)
  return { t }
}
