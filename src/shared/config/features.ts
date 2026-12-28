/**
 * Switches for sections that are not ready. Off means: shown greyed out in the menu ("Coming soon"), their routes
 * send people home, and nothing else in the app calls them.
 *
 * integrations: CFDI Express (invoices, including the Orders "Invoice" button) and Rappi, for businesses in Mexico.
 * mainPos: this device as a location's main POS (D32) — being built; `EXPO_PUBLIC_MAIN_POS=1 npm run phone` shows it.
 */
export const FEATURES = {
  integrations: true as boolean,
  mainPos: process.env.EXPO_PUBLIC_MAIN_POS === '1'
}

export type Feature = keyof typeof FEATURES
