import { z } from 'zod'
import { rpc } from '../../../shared/lan/rpc.ts'
import { flag, list, str } from '../../../shared/api/schema.ts'
import { locationsSchema, stationContextSchema, type Location, type StationContext } from '../schemas.ts'
import type { PaymentMethod } from '../domain/businessForm.ts'

const paymentMethodsSchema = list(z.object({ code: z.string(), label: str, isEnabled: flag }))

export const businessService = {
  getContext: (): Promise<StationContext> => rpc.call('station:getContext', [], { schema: stationContextSchema }),
  getLocations: (): Promise<Location[]> =>
    rpc.call('location:getAll', [{ activeOnly: true }], { schema: locationsSchema }),
  updateBusiness: (payload: Record<string, unknown>) => rpc.call('business:update', [payload], { schema: z.unknown() }),
  getPaymentMethods: (): Promise<PaymentMethod[]> =>
    rpc.call('paymentMethod:getAll', [], { schema: paymentMethodsSchema }),
  updatePaymentMethods: (methods: PaymentMethod[]) =>
    rpc.call('paymentMethod:update', [methods], { schema: z.unknown() })
}
