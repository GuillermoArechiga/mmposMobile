// COPY of mmPosApp/src/main/db/services/print/format.js (npm run engine). Do not edit here.
import { kitchenQuantity } from '../../../../shared/kitchenQuantity.js'
import { formatMoney as formatCurrencyAmount } from '../../../../shared/currencies.js'
import { normalizeTicketLocale, ticketText } from './words.js'
import { getBusinessCurrency } from './profiles.js'

// The ONE rule for quantities on every ticket. Sold-by-weight items carry a
// fractional kg quantity — "0.500 kg" (gram precision, like the scale) reads
// correctly, "0.5x" does not. Everything else prints at most 2 decimals, so a
// stored 2.424234234124 or float noise like 2.0000000001 never reaches paper.
export function formatQtyLabel(quantity, soldByWeight, sep = 'x') {
  return soldByWeight ? `${Number(quantity ?? 0).toFixed(3)} kg` : `${formatQty(quantity)}${sep}`
}

// The kitchen reads what its screen shows: "350 g", not the receipt's "0.350 kg".
export function kitchenQtyLabel(quantity, soldByWeight) {
  return soldByWeight ? kitchenQuantity(quantity, true) : formatQtyLabel(quantity, false)
}

export function formatMoney(value, currency = 'USD', locale = 'en') {
  // Some countries put special spaces and apostrophes inside an amount, which
  // thermal printers cannot print.
  return formatCurrencyAmount(value, currency, normalizeTicketLocale(locale))
    .replace(/[\u00a0\u202f]/g, ' ')
    .replace(/\u2019/g, "'")
}

// Inventory list line: "Name - Variation", and negative stock flagged so it
// stands out on a sheet used to count shelves (it means a count is wrong).
export function inventoryLineName(item, locale) {
  const name = item.variationName ? `${item.itemName} - ${item.variationName}` : item.itemName
  return Number(item.quantity ?? 0) < 0 ? `${name} (${ticketText(locale, 'checkCount')})` : name
}

export function inventoryFooterRows(items, locale) {
  const negative = items.filter((i) => Number(i.quantity ?? 0) < 0).length
  return [
    [ticketText(locale, 'products'), items.length],
    ...(negative ? [[ticketText(locale, 'negativeStock'), negative]] : [])
  ]
}

// Whole numbers as-is, anything fractional with at most 2 decimals.
export function formatQty(q) {
  return String(Math.round(Number(q ?? 0) * 100) / 100)
}

// Balanced / short / over — the cash count verdict, as the shift screen shows it.
export function cashResultText(difference, locale) {
  if (Math.abs(difference) < 0.005) return ticketText(locale, 'balanced')
  return ticketText(locale, difference < 0 ? 'short' : 'over')
}

export function signedMoney(value, locale) {
  return (value >= 0 ? '+' : '') + formatMoney(value, getBusinessCurrency(), locale)
}

export function formatTicketDate(value = new Date(), locale = 'en') {
  const intlLocale = normalizeTicketLocale(locale) === 'es' ? 'es-MX' : 'en-US'
  try {
    return new Intl.DateTimeFormat(intlLocale, {
      year: '2-digit',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit'
    }).format(new Date(value))
  } catch {
    return String(value ?? '')
  }
}

// Address and phone under the business name. The business and its only location
// often hold the same address: a line another one already contains is left out.
export function businessContactLines({ business, location, design, locale }) {
  const showAddress = design?.showAddress ?? true
  const showPhone = design?.showPhone ?? true
  const place = [[location?.city, location?.state].filter(Boolean).join(', '), location?.zipCode]
  const lines = [
    ...(showAddress ? [business?.address, location?.address, place.filter(Boolean).join(' ')] : []),
    showPhone && location?.phone && `${ticketText(locale, 'phone')}: ${location.phone}`
  ].filter(Boolean)
  const key = (line) => line.trim().toLowerCase()
  return lines.filter(
    (line, i) =>
      !lines.some((other, j) => (key(other) === key(line) ? j < i : key(other).includes(key(line))))
  )
}

// "2 × $15.00" under a product ("0.500 kg × $120.00" when weighed). The price
// is left out when it doesn't multiply back to the amount charged.
export function quantityLine({ qty, soldByWeight, price }, { money, locale }) {
  const quantity = Number(qty ?? 0)
  const amount = Number(price ?? 0)
  const unit = Math.round((amount / quantity) * 100) / 100
  // A kilo's price is rounded, so more kilos may be some cents away.
  const tolerance = soldByWeight ? 0.005 * (quantity + 1) : 0.005
  if (quantity > 0 && Math.abs(unit * quantity - amount) <= tolerance) {
    return `${formatQtyLabel(qty, soldByWeight, '')} × ${money(unit)}`
  }
  return `${ticketText(locale, 'qty')}: ${formatQtyLabel(qty, soldByWeight, '')}`
}

// "You have 30 days: until 27/01/27", from the deadline the server gave.
export function invoiceDeadlineText({ order, expiresAt, locale }) {
  if (!expiresAt) return ''
  const days = Math.floor(
    (new Date(expiresAt) - new Date(order.createdAt ?? Date.now())) / 86_400_000
  )
  const date = new Date(expiresAt).toLocaleDateString(
    normalizeTicketLocale(locale) === 'es' ? 'es-MX' : 'en-US',
    { year: 'numeric', month: '2-digit', day: '2-digit' }
  )
  const key = days > 1 ? 'invoiceDeadline' : 'invoiceLastDay'
  return ticketText(locale, key).replace('{days}', days).replace('{date}', date)
}

// The price of an extra is already in its line's amount, so it stays beside its name.
export function modifierLabel(modifier, money) {
  const prefix = modifier.action === 'NO' ? 'NO' : modifier.action === 'EXTRA' ? '+' : '-'
  const price = Number(modifier.price ?? 0)
  return `${prefix} ${modifier.name ?? ''}${price > 0 ? ` ${money(price)}` : ''}`.trim()
}

// What the cook must know about an extra: never its price.
export function kitchenModifierLabel({ action, name }) {
  return `${action === 'NO' ? 'NO' : action === 'EXTRA' ? '+' : '*'} ${name ?? ''}`.trim()
}

export const withVariation = ({ itemName, variationName }) =>
  variationName ? `${itemName} (${variationName})` : itemName

export function getTicketWidth(paperWidth) {
  return paperWidth === 58 ? 32 : 48
}

function textWidth(value) {
  return String(value ?? '').length
}

export function wrapText(value, width) {
  const words = String(value ?? '')
    .split(/\s+/)
    .filter(Boolean)
  const lines = []
  let line = ''

  for (const word of words) {
    if (!line) {
      line = word
      continue
    }
    if (textWidth(`${line} ${word}`) <= width) {
      line = `${line} ${word}`
    } else {
      lines.push(line)
      line = word
    }
  }

  if (line) lines.push(line)
  return lines.length ? lines.flatMap((line) => line.match(new RegExp(`.{1,${width}}`, 'g'))) : ['']
}
