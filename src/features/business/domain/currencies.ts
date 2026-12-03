/** Currencies the POS supports (mmPosApp business.service.js SUPPORTED_CURRENCIES). */
export const CURRENCIES = [
  'USD', 'MXN', 'EUR', 'GBP', 'CAD', 'BRL', 'COP', 'PEN', 'ARS', 'CLP',
  'GTQ', 'HNL', 'NIO', 'CRC', 'PAB', 'DOP', 'BOB', 'PYG', 'UYU', 'VES'
] as const
export type Currency = (typeof CURRENCIES)[number]
export const isCurrency = (value: string): value is Currency => (CURRENCIES as readonly string[]).includes(value)
