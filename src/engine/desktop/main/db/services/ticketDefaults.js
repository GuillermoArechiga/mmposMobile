// COPY of mmPosApp/src/main/db/services/ticketDefaults.js (npm run engine). Do not edit here.
// Texts a ticket design may hold that mean "use the default" — the default
// itself is worded in the business language when printing, so a design that
// still has the English/Spanish stock text never pins a ticket to one language.

export function normalizeDefaultText(value) {
  return String(value ?? '')
    .trim()
    .toLowerCase()
    .replace(/[!¡.]/g, '')
}

const DEFAULT_FOOTERS = [
  '',
  'thank you',
  'thank you for your visit',
  'gracias por tu visita',
  'gracias por su visita'
]

const DEFAULT_TITLES = {
  kitchen: ['', 'kitchen order', 'kitchen', 'orden de cocina', 'cocina'],
  bar: ['', 'bar order', 'bar', 'orden de bar']
}

export function isDefaultFooter(value) {
  return DEFAULT_FOOTERS.includes(normalizeDefaultText(value))
}

// Kitchen/bar ticket title still at its stock text (any language).
export function isDefaultStationTitle(kind, value) {
  return (DEFAULT_TITLES[kind] ?? ['']).includes(normalizeDefaultText(value))
}
