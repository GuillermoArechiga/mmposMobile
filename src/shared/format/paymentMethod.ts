const KEYS: Record<string, string> = {
  CASH: 'common:cash',
  CARD: 'common:card',
  WALLET: 'common:wallet',
  ONLINE: 'common:online',
  OTHER: 'common:other'
}

/** i18n key for a payment method code; null when unknown (callers then show the raw code). */
export const paymentMethodKey = (method: string): string | null => KEYS[String(method).toUpperCase()] ?? null
