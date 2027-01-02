import { db } from '../platform/database.js'
import { ConfigService } from '../desktop/main/db/services/config.service.js'
import {
  deleteStation,
  listStations,
  orderTracking,
  saveStation,
  setOrderTracking
} from '../desktop/main/db/services/kitchen.service.js'
import { resolveTax } from '../desktop/shared/tax.js'
import {
  areas,
  categories,
  devices,
  locations,
  paymentMethods,
  print,
  tables,
  users,
  pick
} from './services.js'
import { stockRows } from './stock.js'
import { editablePerson, setCard } from './people.js'
import { ownBusiness } from './places.js'

/** Saves the places 1, 2, 3... of `ids`, writing (and sending) only the rows that moved. */
async function reorder(ids, rows, save) {
  const before = new Map(rows.map((row) => [row.id, row.position]))
  for (const [index, id] of ids.entries()) {
    if (before.has(id) && before.get(id) !== index + 1) await save({ id, position: index + 1 })
  }
}

function ownRow(row, locationId, notFound) {
  if (!row || row.locationId !== locationId || row.deletedAt) throw new Error(notFound)
  return row
}

const TAX_RATE = 'default_tax_rate'
const TAX_MODE = 'tax_inclusive'

/** What this till sells with: the business's or the location's own rate, else the till's (the desktop's taxService). */
async function taxes(locationId) {
  const rate = ConfigService.get(TAX_RATE)
  const tax = resolveTax({
    business: ownBusiness(),
    location: await locations.getById(locationId),
    till: { taxRate: rate ? parseFloat(rate) : null, taxInclusive: (ConfigService.get(TAX_MODE) ?? '1') === '1' }
  })
  return { rate: tax.taxRate, inclusive: tax.taxInclusive, rateManaged: tax.rateManaged, modeManaged: tax.modeManaged }
}

export const ADMIN_CALLS = {
  'admin:printStock': ({ ids }, { locationId }) => print.printInventoryList(stockRows(ids, locationId)),
  'admin:stockSheet': ({ ids }, { locationId }) => print.exportInventoryExcel(stockRows(ids, locationId)),

  'admin:tables': async (_, { locationId }) => ({ tables: await tables.getAll({ locationId }), areas: areas.getAll({ locationId }) }),
  'admin:saveTable': async ({ id, name, seats, areaId = null }, { locationId }) => {
    if (!name?.trim()) throw new Error('Table name is required')
    const same = db.get(`SELECT id FROM restaurant_table WHERE locationId = ? AND LOWER(name) = LOWER(?) AND id IS NOT ? AND (deletedAt IS NULL OR ? IS NOT NULL)`, [locationId, name.trim(), id ?? null, id ?? null])
    if (same) throw new Error('A table with this name already exists')
    if (!id) return tables.createLocal({ name, seats, areaId, locationId })
    ownRow(await tables.getById(id), locationId, 'Table not found')
    return tables.updateLocal({ id, name: name.trim(), seats, areaId })
  },
  'admin:toggleTable': async ({ id, enabled }, { locationId }) => {
    ownRow(await tables.getById(id), locationId, 'Table not found')
    return tables.toggleLocal({ id, enabled })
  },
  'admin:orderTables': async ({ ids }, { locationId }) => reorder(ids, await tables.getAll({ locationId }), (row) => tables.updateLocal(row)),
  'admin:saveArea': ({ id, name }, { locationId }) => {
    if (!name?.trim()) throw new Error('Area name is required')
    if (!id) return areas.createLocal({ name, locationId, position: areas.getAll({ locationId }).length + 1 })
    ownRow(areas.getById(id), locationId, 'Area not found')
    return areas.updateLocal({ id, name })
  },
  'admin:deleteArea': ({ id }, { locationId }) => {
    ownRow(areas.getById(id), locationId, 'Area not found')
    return areas.deleteLocal(id)
  },
  'admin:orderAreas': ({ ids }, { locationId }) => reorder(ids, areas.getAll({ locationId }), (row) => areas.updateLocal(row)),

  'admin:kitchens': async () => ({
    tracking: orderTracking().enabled,
    stations: listStations(),
    categories: await categories.getAll(),
    products: db.all(`SELECT id, name FROM item WHERE deletedAt IS NULL ORDER BY name COLLATE NOCASE ASC`),
    printers: db.all(`SELECT id, name FROM printer WHERE deletedAt IS NULL AND isActive = 1 ORDER BY name COLLATE NOCASE ASC`)
  }),
  'admin:saveKitchenTracking': ({ enabled }) => setOrderTracking(Boolean(enabled)),
  'admin:saveKitchen': (input) => saveStation(input),
  'admin:deleteKitchen': ({ id }) => deleteStation(id),

  'admin:device': () => pick(devices.getSelf(), ['name', 'deviceIdentifier']),
  'admin:saveDevice': async ({ name }) => {
    if (!name?.trim()) throw new Error('NAME_REQUIRED')
    return pick(await devices.updateSelf({ name: name.trim() }), ['name', 'deviceIdentifier'])
  },

  'admin:setPin': async ({ userId, pin }, { staff }) => {
    await users.setPin({ userId: (await editablePerson(userId, staff)).id, pin })
  },
  'admin:setRfid': async ({ userId, rfidCode }, { staff }) => setCard((await editablePerson(userId, staff)).id, rfidCode),
  'admin:removeRfid': async ({ userId }, { staff }) => {
    await users.removeRfid((await editablePerson(userId, staff)).id)
  },

  'admin:paymentMethods': () => paymentMethods.getAll(),
  'admin:savePaymentMethods': ({ methods }) => {
    if (!methods?.some(({ isEnabled }) => isEnabled)) throw new Error('PAYMENT_METHOD_REQUIRED')
    return paymentMethods.update(methods)
  },

  'admin:taxes': (_, { locationId }) => taxes(locationId),
  'admin:saveTaxes': async ({ rate, inclusive }, { locationId }) => {
    if (rate !== undefined) {
      if (rate !== null && !(rate >= 0 && rate <= 1)) throw new Error('Invalid tax rate')
      ConfigService.set(TAX_RATE, rate === null ? '' : String(rate))
    }
    if (inclusive !== undefined) ConfigService.set(TAX_MODE, inclusive ? '1' : '0')
    return taxes(locationId)
  }
}
