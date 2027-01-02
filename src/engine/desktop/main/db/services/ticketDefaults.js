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

/** The parts of a ticket its design turns on and off, in the order its table keeps them. */
export const DESIGN_PARTS = [
  'showAddress',
  'showPhone',
  'showOrderNumber',
  'showDate',
  'showItemNotes',
  'showTax',
  'showDiscount',
  'showPaymentMethod',
  'showTableName',
  'showStaffName'
]

/** Which parts a saved design shows, as true or false. */
export const designParts = (design) =>
  Object.fromEntries(DESIGN_PARTS.map((part) => [part, Boolean(design[part])]))

const designWith = (parts, headerText = '') => ({
  headerText,
  ...designParts(Object.fromEntries(parts.map((part) => [part, true]))),
  footerText: ''
})

const COMANDA = ['showOrderNumber', 'showDate', 'showTableName', 'showStaffName', 'showItemNotes']
const BILL = ['showAddress', ...COMANDA, 'showTax', 'showDiscount']

/** What prints until somebody changes the design, and what the designer starts from. */
export const DESIGN_DEFAULTS = {
  kitchen: designWith(COMANDA, 'KITCHEN ORDER'),
  bar: designWith(COMANDA, 'BAR ORDER'),
  product: designWith([]),
  final: designWith([...BILL, 'showPaymentMethod']),
  pre_check: designWith(BILL),
  // The shift-close report reuses the shared design columns (no schema change):
  //   headerText → title · showAddress/showPhone → location header
  //   showOrderNumber → shift number · showDate → opened/closed times
  //   showStaffName → opened by · showItemNotes → top products
  //   showTax → cancellations & removals · footerText → note under the closing date
  // Everything on by default = the ticket exactly as it printed before it was designable.
  shift_close: designWith(DESIGN_PARTS.filter((part) => part !== 'showTableName'))
}
