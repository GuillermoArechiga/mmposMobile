import { PERIODS, type Period } from '../../today/domain/periods.ts'

/** Reports look further back than the overview (the main resolves these presets in its own time zone). */
export const REPORT_PERIODS = [...PERIODS, 'lastMonth', 'year'] as const
export type ReportPeriod = (typeof REPORT_PERIODS)[number]

export const REPORT_PERIOD_LABEL_KEY: Record<ReportPeriod, string> = {
  today: 'common:today',
  yesterday: 'common:yesterday',
  '7d': 'common:last7',
  thisMonth: 'common:thisMonth',
  lastMonth: 'common:lastMonth',
  year: 'common:thisYear'
}

export const isOverviewPeriod = (period: ReportPeriod): period is Period => (PERIODS as readonly string[]).includes(period)

/** Share of `part` in `total` as 0–100 (0 when there is nothing to divide by), for share-of-sales bars. */
export const sharePercent = (part: number, total: number): number =>
  total > 0 ? Math.max(0, Math.min(100, Math.round((part / total) * 1000) / 10)) : 0
