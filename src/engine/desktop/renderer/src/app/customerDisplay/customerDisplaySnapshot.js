// COPY of mmPosApp/src/renderer/src/app/customerDisplay/customerDisplaySnapshot.js (npm run engine). Do not edit here.
/**
 * Plain-JSON snapshot the cashier window sends to the customer display
 * (second monitor). States:
 *   idle    — no sale in progress (welcome screen)
 *   cart    — current sale lines + totals
 *   paying  — payment open: amount due, cash received and change
 *   paid    — sale just paid: total, payment method(s), cash received and
 *             change, "thank you"
 */
const round2 = (value) => Math.round(Number(value ?? 0) * 100) / 100

export function buildCustomerSnapshot({
  order = null,
  payment = null,
  paid = null,
  businessName = null,
  currency = 'USD',
  locale = 'en',
  getItemTotal = (item) => Number(item.total ?? item.subtotal ?? 0)
} = {}) {
  const base = { businessName, currency, locale }

  if (paid) {
    return {
      ...base,
      state: 'paid',
      total: round2(paid.total),
      payments: (paid.payments ?? []).map((p) => ({
        method: p.method,
        label: p.label || p.method,
        amount: round2(p.amount)
      })),
      received: paid.received == null ? null : round2(paid.received),
      change: round2(paid.change)
    }
  }

  const lines = (order?.items ?? [])
    .filter((item) => item && item.isActive !== 0 && item.isActive !== false && !item.deletedAt)
    .map((item) => ({
      id: item.id,
      name: item.name ?? item.itemName ?? '',
      variationName: item.variationName ?? null,
      quantity: Number(item.quantity ?? 0),
      soldByWeight: Boolean(item.soldByWeight),
      total: round2(getItemTotal(item))
    }))

  if (!order || lines.length === 0) return { ...base, state: 'idle' }

  return {
    ...base,
    state: payment ? 'paying' : 'cart',
    lines,
    subtotal: round2(order.subtotal),
    discount: round2(order.discount),
    tax: round2(order.tax),
    total: round2(order.total),
    remaining: payment?.remaining == null ? null : round2(payment.remaining),
    received: payment?.received == null ? null : round2(payment.received),
    change: payment?.change == null ? null : round2(payment.change)
  }
}
