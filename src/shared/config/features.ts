/**
 * Switches for sections that are not ready. Off means: shown greyed out in the menu ("Coming soon"), their routes
 * send people home, and nothing else in the app calls them.
 *
 * integrations: Facturama (invoices, including the Orders "Invoice" button) and Rappi — not tested yet.
 */
export const FEATURES = {
  integrations: false
} as const

export type Feature = keyof typeof FEATURES
