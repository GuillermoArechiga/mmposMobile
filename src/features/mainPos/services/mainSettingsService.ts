import { z } from 'zod'
import { rpc } from '../../../shared/lan/rpc.ts'
import { list } from '../../../shared/api/schema.ts'
import { paymentMethodSchema, type PaymentMethod } from '../../pos/schemas.ts'
import { kitchensSchema, mainTablesSchema, mainTaxesSchema, ownDeviceSchema, type KitchenStation } from '../schemas.ts'

const done = { schema: z.unknown() }

/** The settings only a main has, for an unlocked administrator (engine/admin.js ADMIN_CALLS). */
export const mainSettingsService = {
  device: () => rpc.call('admin:device', [{}], { schema: ownDeviceSchema }),
  renameDevice: (name: string) => rpc.call('admin:saveDevice', [{ name }], { schema: ownDeviceSchema }),

  tables: () => rpc.call('admin:tables', [{}], { schema: mainTablesSchema }),
  /** Without an `id` it is a new one. */
  saveTable: (table: { id?: string; name: string; seats: number; areaId: string | null }) => rpc.call('admin:saveTable', [table], done),
  showTable: (id: string, enabled: boolean) => rpc.call('admin:toggleTable', [{ id, enabled }], done),
  orderTables: (ids: string[]) => rpc.call('admin:orderTables', [{ ids }], done),
  saveArea: (area: { id?: string; name: string }) => rpc.call('admin:saveArea', [area], done),
  deleteArea: (id: string) => rpc.call('admin:deleteArea', [{ id }], done),
  orderAreas: (ids: string[]) => rpc.call('admin:orderAreas', [{ ids }], done),

  kitchens: () => rpc.call('admin:kitchens', [{}], { schema: kitchensSchema }),
  trackOrders: (enabled: boolean) => rpc.call('admin:saveKitchenTracking', [{ enabled }], done),
  saveKitchen: (station: Omit<KitchenStation, 'id'> & { id?: string }) => rpc.call('admin:saveKitchen', [station], done),
  deleteKitchen: (id: string) => rpc.call('admin:deleteKitchen', [{ id }], done),

  paymentMethods: () =>
    rpc.call('admin:paymentMethods', [{}], {
      schema: list(paymentMethodSchema)
    }),
  savePaymentMethods: (methods: PaymentMethod[]) => rpc.call('admin:savePaymentMethods', [{ methods }], done),

  taxes: () => rpc.call('admin:taxes', [{}], { schema: mainTaxesSchema }),
  /** `rate` is a fraction (0.16); null turns the tax off. */
  saveTaxes: (taxes: { rate?: number | null; inclusive?: boolean }) => rpc.call('admin:saveTaxes', [taxes], { schema: mainTaxesSchema })
}
