// Port of mmPosWeb GenerateInvoiceButton.jsx rules: the cashier/admin "invoice this order" action (the manual
// counterpart of the customer's QR self-service flow).

export type Receiver = { rfc: string; name: string; cfdiUse: string; fiscalRegime: string; taxZipCode: string; email: string }
export const emptyReceiver = (): Receiver => ({ rfc: '', name: '', cfdiUse: 'G03', fiscalRegime: '', taxZipCode: '', email: '' })

export const TERMINAL_STATUSES = ['CANCELED', 'EXPIRED'] as const
/** RFCs are looked up for saved billing data once they are this long (legal entities: 12, people: 13). */
export const RFC_LOOKUP_MIN_LENGTH = 12

/** Only paid orders can be invoiced. */
export const isInvoiceable = (status: string): boolean => status === 'PAID' || status === 'COMPLETED'

/** The button works only when the order's location has an active Facturama connection. */
export const invoiceConfigured = (connections: readonly { locationId: string | null; isActive: boolean }[], locationId: string | null): boolean =>
  connections.some((c) => c.locationId === locationId && c.isActive)

export type InvoiceView = 'loading' | 'stamped' | 'terminal' | 'form'

/** What the sheet shows for the order's invoice: stamped → link; cancelled/expired → a note; none/pending/error → the form. */
export function invoiceView(invoice: { status: string } | null, loading: boolean): InvoiceView {
  if (loading && !invoice) return 'loading'
  if (invoice?.status === 'STAMPED') return 'stamped'
  if (invoice && (TERMINAL_STATUSES as readonly string[]).includes(invoice.status)) return 'terminal'
  return 'form'
}

export const normalizeRfc = (rfc: string): string => rfc.trim().toUpperCase()

/** Errors are `facturama` i18n keys. Everything but the email is required when a receiver is given. */
export function validateReceiver(r: Receiver): Partial<Record<keyof Receiver, string>> {
  const errors: Partial<Record<keyof Receiver, string>> = {}
  const required: (keyof Receiver)[] = ['rfc', 'name', 'cfdiUse', 'fiscalRegime', 'taxZipCode']
  for (const key of required) if (!r[key].trim()) errors[key] = 'invoice.required'
  if (r.email.trim() && !/^\S+@\S+\.\S+$/.test(r.email.trim())) errors.email = 'invoice.emailInvalid'
  return errors
}

/** Without an RFC the invoice goes to the generic public receiver (null). */
export function receiverInput(useRfc: boolean, r: Receiver): Record<string, string | null> | null {
  if (!useRfc) return null
  return { rfc: normalizeRfc(r.rfc), name: r.name.trim(), cfdiUse: r.cfdiUse, fiscalRegime: r.fiscalRegime, taxZipCode: r.taxZipCode.trim(), email: r.email.trim() || null }
}
