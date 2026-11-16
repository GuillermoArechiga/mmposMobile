import { useTranslation } from 'react-i18next'

/** Translated payment method ("CASH" → "Efectivo"); an unknown method shows its code in plain words. */
export function usePaymentMethodLabel(): (method: string | null | undefined) => string {
  const { t } = useTranslation('orders')
  return (method) => {
    const code = String(method || 'OTHER').toUpperCase()
    const label = t(`method.${code}`, { defaultValue: '' })
    return label || String(method || '-').replaceAll('_', ' ')
  }
}
