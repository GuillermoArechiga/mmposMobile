/**
 * What the seller is doing on the retail screen (the desktop's status area): one place that never moves and only
 * changes color, icon and words. What is open right now wins over the last scan and over the sale itself.
 */
export type RetailActivity = 'ready' | 'selling' | 'paying' | 'price' | 'held' | 'search' | 'notFound'

export function retailActivity(s: { paying: boolean; checkingPrice: boolean; choosingHeld: boolean; searching: boolean; notFound: boolean; hasItems: boolean }): RetailActivity {
  if (s.paying) return 'paying'
  if (s.checkingPrice) return 'price'
  if (s.choosingHeld) return 'held'
  if (s.searching) return 'search'
  if (s.notFound) return 'notFound'
  return s.hasItems ? 'selling' : 'ready'
}
