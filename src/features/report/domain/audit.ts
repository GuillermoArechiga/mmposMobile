// Pure helpers for order audit-log entries (port of mmPosWeb report/components/orderAuditFormatters.js).
// Translation is injected so these stay testable: `lookup(key)` returns the translated text or null.

export type Lookup = (key: string) => string | null

const prettify = (value: string, lower: boolean): string => {
  const text = value.replaceAll('_', ' ')
  return lower ? text.toLowerCase() : text
}

/** Translated `prefix.value`, or the raw value with underscores as spaces. */
export function translatedLookup(prefix: string, value: string | null | undefined, lookup: Lookup, lower = false): string {
  if (!value) return '-'
  return lookup(`${prefix}.${value}`) ?? prettify(String(value), lower)
}

export const HIDDEN_AUDIT_FIELDS = new Set(['id', 'orderId', 'itemId', 'variationId', 'userId', 'locationId', 'shiftId', 'tableId', 'canceledById', 'isActive', 'deletedAt'])

type Diff = Record<string, unknown>

/** The (at most six) visible fields that changed, as [field, {before, after}]. */
export function auditDiffEntries(diff: Diff | null | undefined): [string, { before: unknown; after: unknown }][] {
  return Object.entries(diff ?? {})
    .filter(([field]) => !HIDDEN_AUDIT_FIELDS.has(field))
    .slice(0, 6)
    .map(([field, values]) => [field, (values ?? {}) as { before: unknown; after: unknown }])
}

const MONEY_FIELDS = new Set(['subtotal', 'tax', 'discount', 'total', 'unitPrice'])

/** A value of an audit diff in words: statuses translated, amounts as money, moments as a date. */
export function formatAuditValue(value: unknown, field: string | null, input: { lookup: Lookup; money: (n: number) => string; dateTime: (value: string) => string }): string {
  if (value === null || value === undefined || value === '') return '-'
  if (field === 'status') return translatedLookup('status', String(value), input.lookup)
  if (field && MONEY_FIELDS.has(field)) return input.money(Number(value))
  if (field?.endsWith('At')) return input.dateTime(String(value))
  if (typeof value === 'number') return Number.isInteger(value) ? String(value) : input.money(value)
  if (typeof value === 'boolean') return value ? 'true' : 'false'
  if (Array.isArray(value)) return `${value.length}`
  if (typeof value === 'object') return JSON.stringify(value)
  return String(value)
}

/** The order's total after a change, and before when it differed ("$10.00 -> $12.00"); null when unknown. */
export function auditOrderTotal(metadata: Record<string, unknown> | null | undefined, money: (n: number) => string): string | null {
  const orderTotal = metadata?.orderTotal as { before?: number | null; after?: number | null } | undefined
  const after = orderTotal?.after
  if (after === null || after === undefined) return null
  const before = orderTotal?.before
  const same = before === null || before === undefined || Number(before) === Number(after)
  return same ? money(after) : `${money(before as number)} -> ${money(after)}`
}

/** Payment line of a PAYMENT_ADDED entry (split-payment amounts never show in the status/total diff). */
export function auditPayment(action: string, metadata: Record<string, unknown> | null | undefined): { method: string; amount: number } | null {
  const payment = metadata?.payment as { method?: string; amount?: number } | undefined
  if (action !== 'PAYMENT_ADDED' || !payment) return null
  return { method: String(payment.method ?? ''), amount: Number(payment.amount ?? 0) }
}
