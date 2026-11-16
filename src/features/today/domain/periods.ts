/** Periods the overview and sales list can show (names are the main's `preset` values). */
export const PERIODS = ['today', 'yesterday', '7d', 'thisMonth'] as const
export type Period = (typeof PERIODS)[number]

export const PERIOD_LABEL_KEY: Record<Period, string> = {
  today: 'common:today',
  yesterday: 'common:yesterday',
  '7d': 'common:last7',
  thisMonth: 'common:thisMonth'
}

export const DEFAULT_PERIOD: Period = 'today'

/** Auto-refresh only makes sense while looking at a period that is still changing. */
export const isLivePeriod = (period: Period): boolean => period === 'today'
