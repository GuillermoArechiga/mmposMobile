import { rpc } from '../../../shared/lan/rpc.ts'
import { summarySchema, type Summary } from '../schemas.ts'
import type { Period } from '../domain/periods.ts'

export const todayService = {
  getSummary: (period: Period, locationId: string | null): Promise<Summary> =>
    rpc.call('report:getSummary', [{ preset: period, locationId: locationId ?? undefined, limit: 5 }], {
      schema: summarySchema
    })
}
