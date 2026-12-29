/** 999,999.99: a scanned barcode never fits. */
const MAX_DIGITS = 8

/** Digits fill from the cents up, like a card terminal (5 0 0 0 0 → 500.00). */
export function pressAmount(digits: string, key: string): string {
  if (key === 'clear') return ''
  if (key === 'back') return digits.slice(0, -1)
  return (digits + key).replace(/^0+/, '').slice(0, MAX_DIGITS)
}
export const amountOf = (digits: string): number => Number(digits || 0) / 100
export const digitsOf = (amount: number): string => String(Math.round(amount * 100))

/** "$1,250.00" → "$1,250" and ".00", so the cents can be drawn smaller. */
export function splitAmount(formatted: string): { whole: string; cents: string } {
  const parts = formatted.match(/^(.*\d)([.,]\d{2})(\D*)$/)
  return parts ? { whole: parts[1], cents: parts[2] + parts[3] } : { whole: formatted, cents: '' }
}
