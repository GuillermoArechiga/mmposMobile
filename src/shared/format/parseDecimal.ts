/**
 * What people type into amount fields → a number. Accepts "12.5" and "12,5"
 * (a decimal comma is normal in Spanish keyboards), rejects everything else
 * (thousand separators, exponents, empty text) so a typo is never saved as money.
 */
export function parseDecimal(text: string, options: { allowNegative?: boolean } = {}): number | null {
  const cleaned = String(text ?? '')
    .trim()
    .replace(',', '.')
  const pattern = options.allowNegative ? /^-?\d+(\.\d+)?$/ : /^\d+(\.\d+)?$/
  if (!pattern.test(cleaned)) return null
  const value = Number(cleaned)
  return Number.isFinite(value) ? value : null
}
