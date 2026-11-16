import { isCurrency } from './currencies.ts'
import { normalizeLanguage } from '../../../i18n/language.ts'

export type BusinessFormValues = { name: string; address: string; language: string; currency: string }

export function validateBusinessForm(values: BusinessFormValues): Partial<Record<'name' | 'language' | 'currency', string>> {
  const errors: Partial<Record<'name' | 'language' | 'currency', string>> = {}
  if (!values.name.trim()) errors.name = 'businessNameRequired'
  if (!normalizeLanguage(values.language)) errors.language = 'languageInvalid'
  if (!isCurrency(values.currency)) errors.currency = 'currencyInvalid'
  return errors
}

export const toBusinessPayload = (id: string, values: BusinessFormValues) => ({
  id,
  name: values.name.trim().replace(/\s+/g, ' '),
  address: values.address.trim() || null,
  language: normalizeLanguage(values.language) ?? 'es',
  currency: values.currency
})

export type PaymentMethod = { code: string; label: string; isEnabled: boolean }

/**
 * Turns a payment method on or off. At least one method must stay on, or
 * nothing could be charged: the change is refused (returns null) instead.
 */
export function togglePaymentMethod(methods: readonly PaymentMethod[], code: string, enabled: boolean): PaymentMethod[] | null {
  const next = methods.map((m) => (m.code === code ? { ...m, isEnabled: enabled } : m))
  return next.some((m) => m.isEnabled) ? next : null
}
