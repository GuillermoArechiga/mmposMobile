// +52 and +1 numbers are both 10 digits; other countries vary, so they only get E.164's maximum.
const MAX_DIGITS: Record<string, number> = { '+52': 10, '+1': 10 }
export const maxDigits = (prefix: string): number => MAX_DIGITS[prefix] ?? 15

/** "8331234567" → "833 123 4567" as you type; the 8-digit numbers common in Central America read "2222 3333". */
export function formatNational(digits: string): string {
  const d = digits.replace(/\D/g, '')
  if (d.length === 8) return `${d.slice(0, 4)} ${d.slice(4)}`
  return [d.slice(0, 3), d.slice(3, 6), d.slice(6)].filter(Boolean).join(' ')
}
