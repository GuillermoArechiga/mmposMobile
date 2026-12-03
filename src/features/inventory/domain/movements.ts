import type { Tone } from '../../../shared/ui/tone.ts'

export const MOVEMENT_TYPES = ['RESTOCK', 'SALE', 'ADJUSTMENT', 'WASTE', 'TRANSFER'] as const

export const TYPE_TONE: Record<string, Tone> = { RESTOCK: 'success', SALE: 'info', ADJUSTMENT: 'warning', WASTE: 'error', TRANSFER: 'neutral' }
export const TYPE_LABEL_KEY: Record<string, string> = {
  RESTOCK: 'movementTypeRestock',
  SALE: 'movementTypeSale',
  ADJUSTMENT: 'movementTypeAdjustment',
  WASTE: 'movementTypeWaste',
  TRANSFER: 'movementTypeTransfer'
}

/**
 * The sign comes from the stored value itself: SALE rows are stored already negative while RESTOCK / ADJUSTMENT / WASTE
 * rows are a positive magnitude, so a fixed per-type prefix would double-negate sales ("−−1").
 */
export function formatMovementQty(quantity: number): string {
  const q = Number(quantity)
  const sign = q < 0 ? '−' : q > 0 ? '+' : ''
  return `${sign}${Math.abs(q)}`
}

// Reasons the system writes on stock movements are fixed English phrases (they sync between the POS and the
// server). Show them translated; anything a person typed is shown exactly as written.
const SYSTEM_REASON_KEYS: Record<string, string> = {
  'Order item removed': 'orderItemRemoved',
  'Order quantity reduced': 'orderQuantityReduced',
  'Order canceled': 'orderCanceled',
  'Initial stock': 'initialStock',
  'Stock set from item screen': 'stockSetFromItem',
  'Opening balance reconciliation': 'openingBalance',
  'Ghost order line removed (support)': 'duplicateLineFix'
}

/** i18n key (`systemReasons.*`) for a system reason, or null when the reason is free text. */
export const systemReasonKey = (reason: string | null): string | null => (reason ? (SYSTEM_REASON_KEYS[reason.trim()] ? `systemReasons.${SYSTEM_REASON_KEYS[reason.trim()]}` : null) : null)

export const MOVEMENTS_PAGE_SIZE = 20
export const movementsPage = (offset: number, pageSize = MOVEMENTS_PAGE_SIZE): number => Math.floor(offset / pageSize) + 1
export const movementsPages = (total: number, pageSize = MOVEMENTS_PAGE_SIZE): number => Math.ceil(total / pageSize) || 1

/** The local calendar day (YYYY-MM-DD) of a timestamp; '' when it is missing or invalid. */
export function localDayOf(iso: string | null | undefined): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** Consecutive movements of the same local day together (the list is already newest first), keeping their order. */
export function groupByDay<T extends { createdAt: string | null }>(rows: readonly T[]): { day: string; rows: T[] }[] {
  const groups: { day: string; rows: T[] }[] = []
  for (const row of rows) {
    const day = localDayOf(row.createdAt)
    const last = groups[groups.length - 1]
    if (last && last.day === day) last.rows.push(row)
    else groups.push({ day, rows: [row] })
  }
  return groups
}

/** Which way stock moved, for the colour of the amount: in (+), out (−) or none. */
export const movementDirection = (quantity: number): 'in' | 'out' | 'none' => (quantity > 0 ? 'in' : quantity < 0 ? 'out' : 'none')
