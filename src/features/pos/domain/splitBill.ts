// Port of the Electron split bill (mmPosApp renderer SplitBillModal.jsx, orderService.calculateGuestTotals).
// Pure: tested with node --test.
import { lineTotal } from './orderRules.ts'

type Line = { id: string; name: string | null; variationName?: string | null; quantity: number; unitPrice: number; soldByWeight: boolean; isActive: boolean; modifiers: readonly { price: number }[] }

/** How many people a bill can be split between. */
export const SPLIT_WAYS = [2, 3, 4, 5, 6] as const

/** One thing that goes to one person. `weight`: kilos, of a product sold by weight. */
export type SplitRow = { key: string; name: string; amount: number; weight: number | null }

/** Three coffees are three rows, so each can go to someone else. A weighed product stays whole. */
export function splitRows(lines: readonly Line[]): SplitRow[] {
  return lines
    .filter((line) => line.isActive)
    .flatMap((line) => {
      const name = [line.name ?? '—', line.variationName].filter(Boolean).join(' · ')
      const units = !line.soldByWeight && Number.isInteger(line.quantity) && line.quantity > 1 ? line.quantity : 1
      const amount = units > 1 ? lineTotal({ ...line, quantity: 1 }) : lineTotal(line)
      return Array.from({ length: units }, (_, i) => ({ key: `${line.id}:${i}`, name, amount, weight: line.soldByWeight ? line.quantity : null }))
    })
}

/**
 * What each person owes: the same part of the order's total as of its menu prices, so tax and discount are shared too.
 * The running sum is what gets rounded: with everything assigned, the people add up to the total exactly.
 */
export function guestTotals(rows: readonly SplitRow[], guestOf: Readonly<Record<string, number>>, guests: number, orderTotal: number): number[] {
  const menuTotal = rows.reduce((sum, row) => sum + row.amount, 0)
  let assigned = 0
  let charged = 0
  return Array.from({ length: guests }, (_, guest) => {
    assigned += rows.filter((row) => guestOf[row.key] === guest).reduce((sum, row) => sum + row.amount, 0)
    const due = menuTotal > 0 ? Math.round((orderTotal * assigned * 100) / menuTotal) : 0
    const own = due - charged
    charged = due
    return own / 100
  })
}
