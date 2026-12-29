/** Types for paymentTiles.js, which is plain JavaScript shared with the desktop. */
export const OTHERS: string
export type PaymentTile = { code: string; label: string; amount: number; includes?: string[] }
/** Cash, card, and every other method together: what a shift took, by the business's own methods. */
export function buildPaymentTiles(
  totals: { byMethod: Record<string, number> },
  methods: readonly { code: string; label: string | null; isEnabled: boolean }[],
  options: { labelOf: (code: string) => string; othersLabel: string }
): PaymentTile[]
