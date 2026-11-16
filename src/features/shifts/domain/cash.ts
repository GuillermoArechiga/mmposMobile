import type { Tone } from '../../../shared/ui/tone.ts'

export type CashState = 'open' | 'balanced' | 'short' | 'over' | 'notCounted'

/**
 * Expected cash in the drawer = opening + cash sales − drawer expenses (the
 * same rule as the POS). Used while a shift is open, before the till has an
 * `expectedCash` of its own.
 */
export function expectedCash(input: { opening: number; cashSales: number; expenses: number }): number {
  return round2(input.opening + input.cashSales - input.expenses)
}

export function cashDifference(counted: number | null, expected: number | null): number | null {
  if (counted === null || expected === null) return null
  return round2(counted - expected)
}

export function cashState(shiftOpen: boolean, difference: number | null): CashState {
  if (shiftOpen) return 'open'
  if (difference === null) return 'notCounted'
  if (Math.abs(difference) < 0.005) return 'balanced'
  return difference < 0 ? 'short' : 'over'
}

export function cashTone(state: CashState): Tone {
  switch (state) {
    case 'balanced':
      return 'success'
    case 'short':
      return 'error'
    case 'over':
      return 'warning'
    default:
      return 'neutral'
  }
}

const round2 = (n: number): number => Math.round(n * 100) / 100
