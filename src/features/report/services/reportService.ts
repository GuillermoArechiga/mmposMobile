import { rpc } from '../../../shared/lan/rpc.ts'
import { reportSchema, type Report } from '../schemas.ts'
import type { ReportPeriod } from '../domain/periods.ts'

export const reportService = {
  getReport: (period: ReportPeriod, locationId: string | null): Promise<Report> =>
    rpc.call('report:getSummary', [{ preset: period, locationId: locationId ?? undefined, limit: 10 }], {
      schema: reportSchema
    })
}
