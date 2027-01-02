import { db } from '../platform/database.js'
import { businesses, locations, done, pick, yesNo } from './services.js'

export function clear(table, id, input, columns) {
  for (const column of columns) if (input[column] === null) db.run(`UPDATE ${table} SET ${column} = NULL WHERE id = ?`, [id])
}

export const ownBusiness = () => db.get(`SELECT b.* FROM device d JOIN business b ON b.id = d.businessId LIMIT 1`) ?? null
export const businessView = (business) => business && { ...business, isActive: true, pricesIncludeTax: yesNo(business.pricesIncludeTax) }

export async function updateBusiness(input) {
  const own = ownBusiness()
  if (!own) throw new Error('Business not found')
  // Not the tax rate: the server's is the one that counts, and a till cannot send it (Settings → Taxes).
  await businesses.update({ id: own.id, ...pick(input, ['name', 'address', 'language', 'currency', 'deductTaxFromProfit', 'ticketLogo', 'rolePermissions']) })
  return { ...done, business: businessView(ownBusiness()) }
}

export const locationView = (location) => ({ ...location, businessId: ownBusiness()?.id ?? null, pricesIncludeTax: yesNo(location.pricesIncludeTax) })
const LOCATION_DETAILS = ['code', 'address', 'city', 'state', 'zipCode', 'country', 'phone', 'latitude', 'longitude', 'timezone']
export const LOCATION_FIELDS = ['name', 'isActive', ...LOCATION_DETAILS]

export function assertLocation(input, id = null) {
  const taken = (column) => input[column] && db.get(`SELECT id FROM location WHERE LOWER(${column}) = LOWER(?) AND id IS NOT ?`, [input[column], id])
  if (taken('name') || taken('code')) throw new Error('Location already exists')
}

/** It would stop selling here, with nobody able to tell why. */
export function assertNotOwn(id, ownLocationId) {
  if (id === ownLocationId) throw new Error('MAIN_LOCATION_IN_USE')
}

export async function updateLocation(input, ownLocationId) {
  const { id } = input
  if (input.isActive === false) assertNotOwn(id, ownLocationId)
  if (!(await locations.getById(id))) throw new Error('Location not found')
  assertLocation(input, id)
  clear('location', id, input, LOCATION_DETAILS)
  return { ...done, location: locationView(await locations.updateLocal({ id, ...pick(input, LOCATION_FIELDS) })) }
}
