import type { Tone } from '../../../shared/ui/tone.ts'

/**
 * How a "% vs previous period" figure reads: tone and sign come from the
 * number, the words ("up/down") come from the caller's i18n. A 0% change is
 * neutral; a brand-new baseline (previous 0) is still just "+100%".
 */
export function changeTone(change: number | null | undefined): Tone {
  const value = Number(change ?? 0)
  if (!Number.isFinite(value) || value === 0) return 'neutral'
  return value > 0 ? 'success' : 'error'
}

/** Hours with sales, in order, trimmed of empty hours at both ends so the chart is not 20 flat bars. */
export function activeHours<T extends { hour: number; netSales: number }>(hourly: readonly T[]): T[] {
  const sorted = [...hourly].sort((a, b) => a.hour - b.hour)
  const first = sorted.findIndex((h) => h.netSales > 0)
  if (first === -1) return []
  let last = sorted.length - 1
  while (last > first && sorted[last].netSales <= 0) last--
  return sorted.slice(first, last + 1)
}
