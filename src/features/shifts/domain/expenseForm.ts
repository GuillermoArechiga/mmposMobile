import { parseDecimal } from '../../../shared/format/parseDecimal.ts'

export const MAX_EXPENSE_NOTE = 300

export type ExpenseFormResult =
  | { ok: true; amount: number; note: string }
  | { ok: false; error: 'amountInvalid' | 'noteRequired' }

/**
 * A cash expense taken from the drawer: a positive amount and a short note
 * saying what it was for (the shift's expected cash is reduced by it, so an
 * unexplained one is an audit problem). Errors are `shifts` i18n keys.
 */
export function validateExpense(amountText: string, noteText: string): ExpenseFormResult {
  const amount = parseDecimal(amountText)
  if (amount === null || amount <= 0) return { ok: false, error: 'amountInvalid' }
  const note = noteText.trim().replace(/\s+/g, ' ').slice(0, MAX_EXPENSE_NOTE)
  if (!note) return { ok: false, error: 'noteRequired' }
  return { ok: true, amount: Math.round(amount * 100) / 100, note }
}
