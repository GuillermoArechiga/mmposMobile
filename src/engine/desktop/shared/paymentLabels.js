// COPY of mmPosApp/src/shared/paymentLabels.js (npm run engine). Do not edit here.
/** The payment methods as they come before anyone names them (English, as they are stored). */
export const DEFAULT_PAYMENT_LABELS = {
  CASH: 'Cash',
  CARD: 'Card',
  WALLET: 'Wallet',
  ONLINE: 'Online',
  OTHER: 'Other'
}

/**
 * The name to show for a payment method: the one the business gave it, or, while it still has the stock one,
 * `nameOf(code)` in the language on screen.
 */
export const paymentLabel = (method, nameOf) => {
  const label = String(method?.label ?? '').trim()
  return label && label !== DEFAULT_PAYMENT_LABELS[method.code] ? label : nameOf(method?.code)
}

/** The configured methods with the names to show. */
export const withPaymentLabels = (methods, nameOf) =>
  (methods ?? []).map((method) => ({ ...method, label: paymentLabel(method, nameOf) }))
