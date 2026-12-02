// The customer-facing screen, same rules as the desktop's (mmPosApp renderer customerDisplay/pages/CustomerDisplay.jsx):
// four moments — idle (welcome), cart (the sale so far), paying (amount due, cash received, change) and paid (thank
// you, total, received, change). Pure: tested with node --test.
import { formatMoney, type Lang } from '../../../shared/format/format.ts'
import { CUSTOMER_STATES, type CustomerLine, type CustomerSnapshot, type CustomerState } from '../schemas.ts'

/** What to draw. Anything unknown, or no snapshot yet, is the welcome screen. */
export function customerStateOf(snapshot: CustomerSnapshot | null | undefined): CustomerState {
  const state = snapshot?.state as CustomerState | undefined
  if (!snapshot || !state || !CUSTOMER_STATES.includes(state)) return 'idle'
  // A sale with no lines has nothing to show.
  if ((state === 'cart' || state === 'paying') && snapshot.lines.length === 0) return 'idle'
  return state
}

/** The customer reads their own language, whatever language this device's app is in. Null: use the app's. */
export const languageOf = (snapshot: CustomerSnapshot | null | undefined): Lang | null => (snapshot?.locale === 'es' ? 'es' : snapshot?.locale === 'en' ? 'en' : null)

/** Money in the main's currency and the customer's language; a currency code the device cannot format still shows a number. */
export function customerMoney(value: number | null | undefined, snapshot: CustomerSnapshot | null | undefined, fallback: Lang): string {
  const lang = languageOf(snapshot) ?? fallback
  const currency = snapshot?.currency || 'USD'
  try {
    return formatMoney(value, lang, currency)
  } catch {
    return `${currency} ${Number(value ?? 0).toFixed(2)}`
  }
}

/** "× 2", or "0.350 kg" for a weighed product. */
export const lineQuantityText = (line: Pick<CustomerLine, 'quantity' | 'soldByWeight'>): string => (line.soldByWeight ? `${line.quantity.toFixed(3)} kg` : `× ${line.quantity}`)

export type PaymentRow = { key: 'toPay' | 'received' | 'change'; value: number; strong?: boolean }

/** The payment box while paying: what is still due (only when part was paid), what the customer handed over, the change. */
export function paymentRows(snapshot: CustomerSnapshot): PaymentRow[] {
  const rows: PaymentRow[] = []
  if (snapshot.remaining !== null && snapshot.remaining !== snapshot.total) rows.push({ key: 'toPay', value: snapshot.remaining })
  if (snapshot.received !== null) rows.push({ key: 'received', value: snapshot.received })
  if (snapshot.change !== null) rows.push({ key: 'change', value: snapshot.change, strong: true })
  return rows
}

/** The "paid" screen: change is only worth a line when there is some. */
export const paidShowsChange = (snapshot: CustomerSnapshot): boolean => (snapshot.change ?? 0) > 0
