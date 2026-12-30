/**
 * Managing the business on this device while it is its location's main: what the desktop's Products, Inventory,
 * Reports and Settings do, over the same copied services, so it works without internet and the sync sends it.
 *
 * OPERATIONS are the questions the admin pages ask the server (features/<name>/services), answered in the server's shape
 * with the same names. ADMIN_CALLS are the settings only a main has (tables, kitchens, payment methods, taxes).
 * pos.js checks that an administrator is unlocked before either.
 */
import { db } from './platform/database.js'
import { AreaService } from './desktop/main/db/services/area.service.js'
import { BusinessService } from './desktop/main/db/services/business.service.js'
import { CategoryService } from './desktop/main/db/services/category.service.js'
import { ConfigService } from './desktop/main/db/services/config.service.js'
import { DeviceService } from './desktop/main/db/services/device.service.js'
import { InventoryService } from './desktop/main/db/services/inventory.service.js'
import { ItemService } from './desktop/main/db/services/item.service.js'
import { deleteStation, listStations, orderTracking, saveStation, setOrderTracking } from './desktop/main/db/services/kitchen.service.js'
import { LocationService } from './desktop/main/db/services/location.service.js'
import { PaymentMethodService } from './desktop/main/db/services/paymentMethod.service.js'
import { ReportService } from './desktop/main/db/services/report.service.js'
import { RestaurantTableService } from './desktop/main/db/services/restaurantTable.service.js'
import { newId, nextVersion, now } from './desktop/main/db/services/serviceUtils.js'
import { DEFAULT_PIN, UserService } from './desktop/main/db/services/user.service.js'
import { resolveTax } from './desktop/shared/tax.js'
import { PrintService } from './platform/print.js'

const areas = new AreaService()
const businesses = new BusinessService()
const categories = new CategoryService()
const devices = new DeviceService()
const inventory = new InventoryService()
const items = new ItemService()
const locations = new LocationService()
const paymentMethods = new PaymentMethodService()
const print = new PrintService()
const reports = new ReportService()
const tables = new RestaurantTableService()
const users = new UserService()

const ADMIN_ROLES = ['ADMIN', 'SUPER_ADMIN']
const done = { success: true, message: null }
const pick = (input, keys) => Object.fromEntries(keys.filter((key) => input[key] !== undefined).map((key) => [key, input[key]]))
const yesNo = (value) => (value === null || value === undefined ? null : Boolean(value))
const fold = (text) =>
  String(text ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()

// ── products ────────────────────────────────────────────────────────────────

function existingItem(id) {
  const item = items.getById(id)
  if (!item || item.archivedAt) throw new Error('Item not found')
  return item
}

function listItems({ search, categoryId } = {}) {
  // Also the ones turned off: the page has a tab for them. `getAll` leaves those out.
  const all = db.all(`SELECT * FROM item WHERE archivedAt IS NULL ORDER BY createdAt DESC`).map((row) => items.hydrateItem(row))
  const text = fold(search).trim()
  const matches = (item) => [item.name, item.sku, item.barcode, ...item.variations.flatMap((v) => [v.sku, v.barcode])].some((value) => fold(value).includes(text))
  return all.filter((item) => (!categoryId || item.categoryId === categoryId) && (!text || matches(item)))
}

/** A product that starts tracking stock needs its counters: without them it is not in Inventory and its sales take nothing. */
function startStock(id, { staff, locationId }) {
  const item = items.getById(id)
  if (item.recipes.length > 0) return
  const units = item.productType === 'VARIATION' ? item.variations.filter((variation) => variation.isActive).map((variation) => variation.id) : [null]
  for (const variationId of units) inventory.initStock({ itemId: id, locationId, variationId, quantity: 0, userId: staff.id })
}

/** Changing the type goes through applyChange, which keeps the stock of both types; everything else is a plain edit. */
function updateItem({ id, productType, ...fields }, who) {
  const existing = existingItem(id)
  db.transaction(() => {
    if (productType && productType !== existing.productType) items.applyChange({ ...existing, ...pick(fields, ['variablePrice', 'soldByWeight']), productType })
    if (Object.keys(fields).length) items.update({ id, ...fields })
    if (fields.trackInventory && !existing.trackInventory) startStock(id, who)
  })()
  return { ...done, item: items.getById(id) }
}

const touched = (row, changes) => ({ ...row, ...changes, version: nextVersion(row.version), updatedAt: now() })
const removed = (row) => touched(row, { isActive: 0, deletedAt: now() })

/** Edits one of the product's lists (variations, modifiers, recipes) and saves the product whole, as the desktop does. */
function changeList(itemId, list, change) {
  const item = existingItem(itemId)
  items.applyChange({ ...item, [list]: change(item[list]) })
  return items.getById(itemId)[list]
}
const replace = (id, change) => (rows) => rows.map((row) => (row.id === id ? change(row) : row))

/** The product a variation, a linked extra or an ingredient belongs to. */
function ownerOf(table, id, notFound) {
  const row = db.get(`SELECT itemId FROM ${table} WHERE id = ? AND deletedAt IS NULL`, [id])
  if (!row) throw new Error(notFound)
  return row.itemId
}

const variationNamed = (itemId, name) => db.get(`SELECT id, version, createdAt, deletedAt FROM item_variation WHERE itemId = ? AND name = ?`, [itemId, name])

function createVariation({ itemId, ...input }) {
  // One name is one row for the life of the product: adding a deleted one again brings it back.
  const before = variationNamed(itemId, input.name)
  if (before && !before.deletedAt) throw new Error('Variation name already exists')
  const timestamp = now()
  const id = before?.id ?? newId()
  const variation = { ...input, id, itemId, isActive: 1, deletedAt: null, version: before ? nextVersion(before.version) : 1, createdAt: before?.createdAt ?? timestamp, updatedAt: timestamp }
  const saved = changeList(itemId, 'variations', (rows) => [...rows, variation])
  return { ...done, variation: saved.find((row) => row.id === id) }
}

function updateVariation({ id, ...changes }) {
  const itemId = ownerOf('item_variation', id, 'Variation not found')
  const named = changes.name === undefined ? null : variationNamed(itemId, changes.name)
  if (named && named.id !== id) throw new Error('Variation name already exists')
  const saved = changeList(
    itemId,
    'variations',
    replace(id, (row) => touched(row, changes))
  )
  return { ...done, variation: saved.find((row) => row.id === id) }
}

function linkExtra(itemId, modifier) {
  // The link of an extra that was taken off this product before is used again.
  const before = db.get(`SELECT id, version, createdAt FROM item_modifier WHERE itemId = ? AND modifierId = ?`, [itemId, modifier.id])
  const timestamp = now()
  const link = { id: before?.id ?? newId(), itemId, modifierId: modifier.id, isActive: 1, min: null, max: null, deletedAt: null, version: before ? nextVersion(before.version) : 1, createdAt: before?.createdAt ?? timestamp, updatedAt: timestamp, modifier }
  const saved = changeList(itemId, 'modifiers', (rows) => [...rows.filter((row) => row.modifierId !== modifier.id), link])
  return { ...done, itemModifier: saved.find((row) => row.modifierId === modifier.id) }
}

function createExtra({ itemId, name, price, photoId }) {
  const timestamp = now()
  return linkExtra(itemId, { id: newId(), name, price, photoId, isActive: 1, version: 1, createdAt: timestamp, updatedAt: timestamp })
}

function linkExisting({ itemId, modifierId }) {
  const modifier = items.listModifiers().find(({ id }) => id === modifierId)
  if (!modifier) throw new Error('Modifier not found')
  return linkExtra(itemId, modifier)
}

function updateExtra({ id, ...changes }) {
  const itemId = ownerOf('item_modifier', id, 'Modifier not found')
  const saved = changeList(
    itemId,
    'modifiers',
    replace(id, (row) => touched(row, { modifier: touched(row.modifier, pick(changes, ['name', 'price', 'photoId'])) }))
  )
  return { ...done, itemModifier: saved.find((row) => row.id === id) }
}

function createIngredient({ itemId, ingredientId, ingredientVariationId = null, quantity }) {
  const before = db.get(`SELECT id, version, createdAt FROM item_recipe WHERE itemId = ? AND ingredientId = ? AND ingredientVariationId IS ?`, [itemId, ingredientId, ingredientVariationId])
  const timestamp = now()
  const row = { id: before?.id ?? newId(), itemId, ingredientId, ingredientVariationId, quantity, deletedAt: null, version: before ? nextVersion(before.version) : 1, createdAt: before?.createdAt ?? timestamp, updatedAt: timestamp }
  const saved = changeList(itemId, 'recipes', (rows) => [...rows.filter(({ id }) => id !== row.id), row])
  return { ...done, recipe: saved.find(({ id }) => id === row.id) }
}

function remove(table, list, notFound) {
  return ({ id }) => {
    changeList(ownerOf(table, id, notFound), list, replace(id, removed))
    return done
  }
}

// ── stock ───────────────────────────────────────────────────────────────────

function stock(locationId) {
  const category = new Map(db.all(`SELECT id, categoryId FROM item`).map((item) => [item.id, item.categoryId]))
  return inventory.getStock({ locationId }).map(({ itemCost, itemPrice, variationCost, variationPrice, ...row }) => ({
    ...row,
    categoryId: category.get(row.itemId) ?? null,
    cost: row.variationId ? (variationCost ?? itemCost) : itemCost,
    price: row.variationId ? (variationPrice ?? itemPrice) : itemPrice
  }))
}

/** The rows on screen, as the desktop's ticket and spreadsheet want them. */
function stockRows(ids, locationId) {
  const rows = new Map(inventory.getStock({ locationId }).map((row) => [row.id, row]))
  return ids.map((id) => rows.get(id)).filter(Boolean)
}

/** With the version the count was made on: if it was sold meanwhile the difference is wrong, and nothing is saved. */
function adjustStock(input, { staff, locationId }) {
  const saved = inventory.adjust({ ...input, locationId, userId: staff.id })
  return saved?.conflict ? { success: false, message: 'STOCK_CHANGED' } : done
}

// ── people ──────────────────────────────────────────────────────────────────

const PERSON_FIELDS = ['name', 'lastName', 'email', 'phone', 'phonePrefix', 'role']

async function people() {
  const business = ownBusiness()
  const names = new Map((await locations.getAll()).map(({ id, name }) => [id, { id, name }]))
  const all = [...(await users.getAll()), ...(await users.getAll({ deleted: true }))]
  // Never what they unlock or sign in with.
  return all.map((user) => ({
    ...pick(user, ['id', ...PERSON_FIELDS, 'businessId', 'locationId', 'isActive', 'deletedAt', 'createdAt', 'updatedAt']),
    business: business && { id: business.id, name: business.name, language: business.language },
    location: names.get(user.locationId) ?? null,
    hasRfid: Boolean(user.rfidCode)
  }))
}
const person = async (id) => (await people()).find((user) => user.id === id) ?? null

/** The server refuses these when they arrive; here they are said while the form is open. */
function assertPerson(input, { id = null, before = null, staff }) {
  if (input.role && input.role !== before?.role && ADMIN_ROLES.includes(input.role) && staff.role !== 'SUPER_ADMIN') throw new Error('notAuthorizedToEdit')
  const taken = (column, value) => value && db.get(`SELECT id FROM "user" WHERE ${column} = ? COLLATE NOCASE AND id IS NOT ?`, [value.trim(), id])
  if (taken('email', input.email)) throw new Error('Email already exists')
  if (taken('phone', input.phone)) throw new Error('Phone number already exists')
}

/** Said before anything is saved: a person is not added without the PIN or the card they were given. */
async function assertAccess({ pin, rfidCode }) {
  if (pin) {
    if (!/^\d{4}$/.test(pin)) throw new Error('PIN must be exactly 4 digits')
    if (pin === DEFAULT_PIN) throw new Error('PIN_NOT_ALLOWED')
    if (await users.getByPin(pin)) throw new Error('pinAlreadyAssigned')
  }
  if (rfidCode) await assertFreeCard(rfidCode, null)
}

/** A card opens the till for one person. One that belonged to somebody deleted can be given to another. */
async function assertFreeCard(rfidCode, userId) {
  const holder = db.get(`SELECT id, deletedAt FROM "user" WHERE rfidCode = ? AND id IS NOT ?`, [String(rfidCode ?? '').trim(), userId])
  if (!holder) return
  if (!holder.deletedAt) throw new Error('rfidAlreadyAssigned')
  await users.removeRfid(holder.id)
}

/** Whose PIN or card this administrator may change: the same people whose details they may. */
async function editablePerson(userId, staff) {
  const user = await users.getById(userId)
  if (!user || user.deletedAt) throw new Error('User not found')
  await users.assertCanEditUser(staff.id, user)
  return user
}

async function setCard(userId, rfidCode) {
  await assertFreeCard(rfidCode, userId)
  await users.setRfid({ userId, rfidCode })
}

async function createUser(input, staff) {
  assertPerson(input, { staff })
  await assertAccess(input)
  const { id } = await users.createLocal({ id: newId(), ...pick(input, PERSON_FIELDS), locationId: input.locationId ?? null })
  // On their own, as the desktop does: a new person is sent without what they unlock with.
  if (input.pin) await users.setPin({ userId: id, pin: input.pin })
  if (input.rfidCode) await setCard(id, input.rfidCode)
  return { ...done, user: await person(id) }
}

async function updateUser(input, staff) {
  const { id } = input
  if (input.deletedAt === null) {
    await users.restoreLocal({ id, actingUserId: staff.id })
    return { ...done, user: await person(id) }
  }
  const before = await users.getById(id)
  if (!before) throw new Error('User not found')
  await users.assertCanEditUser(staff.id, before)
  // Nobody changes their own role.
  const changes = pick(input, id === staff.id ? PERSON_FIELDS.filter((key) => key !== 'role') : PERSON_FIELDS)
  assertPerson(changes, { id, before, staff })
  // updateLocal keeps what it is given as null; the form means "leave it empty".
  clear('"user"', id, changes, ['email', 'phone', 'phonePrefix'])
  await users.updateLocal({ id, ...changes, ...(input.locationId === undefined ? {} : { locationId: input.locationId }) }, { actingUserId: staff.id })
  return { ...done, user: await person(id) }
}

function clear(table, id, input, columns) {
  for (const column of columns) if (input[column] === null) db.run(`UPDATE ${table} SET ${column} = NULL WHERE id = ?`, [id])
}

// ── the business and its locations ──────────────────────────────────────────

const ownBusiness = () => db.get(`SELECT b.* FROM device d JOIN business b ON b.id = d.businessId LIMIT 1`) ?? null
const businessView = (business) => business && { ...business, isActive: true, pricesIncludeTax: yesNo(business.pricesIncludeTax) }

async function updateBusiness(input) {
  const own = ownBusiness()
  if (!own) throw new Error('Business not found')
  // Not the tax rate: the server's is the one that counts, and a till cannot send it (Settings → Taxes).
  await businesses.update({ id: own.id, ...pick(input, ['name', 'address', 'language', 'currency', 'deductTaxFromProfit', 'ticketLogo', 'rolePermissions']) })
  return { ...done, business: businessView(ownBusiness()) }
}

const locationView = (location) => ({ ...location, businessId: ownBusiness()?.id ?? null, pricesIncludeTax: yesNo(location.pricesIncludeTax) })
const LOCATION_DETAILS = ['code', 'address', 'city', 'state', 'zipCode', 'country', 'phone', 'latitude', 'longitude', 'timezone']
const LOCATION_FIELDS = ['name', 'isActive', ...LOCATION_DETAILS]

function assertLocation(input, id = null) {
  const taken = (column) => input[column] && db.get(`SELECT id FROM location WHERE LOWER(${column}) = LOWER(?) AND id IS NOT ?`, [input[column], id])
  if (taken('name') || taken('code')) throw new Error('Location already exists')
}

/** It would stop selling here, with nobody able to tell why. */
function assertNotOwn(id, ownLocationId) {
  if (id === ownLocationId) throw new Error('MAIN_LOCATION_IN_USE')
}

async function updateLocation(input, ownLocationId) {
  const { id } = input
  if (input.isActive === false) assertNotOwn(id, ownLocationId)
  if (!(await locations.getById(id))) throw new Error('Location not found')
  assertLocation(input, id)
  clear('location', id, input, LOCATION_DETAILS)
  return { ...done, location: locationView(await locations.updateLocal({ id, ...pick(input, LOCATION_FIELDS) })) }
}

// ── reports ─────────────────────────────────────────────────────────────────

const localDay = (iso) => {
  const date = new Date(iso)
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-')
}

async function report(filters) {
  const summary = await reports.getSummary(filters)
  const { startDate, endDate } = summary.range
  return { ...summary, range: { ...summary.range, startDate: localDay(startDate), endDate: localDay(endDate) } }
}

const paged = ({ pageSize, totalPages, ...rest }) => ({ ...rest, limit: pageSize, pages: totalPages })

/** By the operation's name in the query. Each gets the query's variables and who asks: { staff, locationId }. */
const OPERATIONS = {
  Items: ({ filters }) => ({ items: listItems(filters) }),
  Item: ({ id }) => {
    const item = items.getById(id)
    return { item: item && !item.archivedAt ? item : null }
  },
  CreateItem: ({ input }, { staff }) => ({ createItem: { ...done, item: items.getById(items.create({ ...input, userId: staff.id }).id) } }),
  UpdateItem: ({ input }, who) => ({ updateItem: updateItem(input, who) }),
  EnableItem: ({ id }) => ({ enableItem: items.activate({ id }) && done }),
  DisableItem: ({ id }) => ({ disableItem: items.delete(id) && done }),
  ArchiveItem: ({ id }) => ({ archiveItem: items.archive(id) && done }),
  BulkSetItemLocations: ({ input }) => ({ bulkSetItemLocations: { ...done, count: items.bulkSetLocations(input) } }),
  CreateItemVariation: ({ input }) => ({ createItemVariation: createVariation(input) }),
  UpdateItemVariation: ({ input }) => ({ updateItemVariation: updateVariation(input) }),
  DeleteItemVariation: (input) => ({ deleteItemVariation: remove('item_variation', 'variations', 'Variation not found')(input) }),
  ItemCostHistory: ({ itemId }) => ({ itemCostHistory: items.getCostHistory(itemId) }),
  Modifiers: () => ({ modifiers: items.listModifiers() }),
  CreateItemModifier: ({ input }) => ({ createItemModifier: createExtra(input) }),
  LinkItemModifier: ({ input }) => ({ linkItemModifier: linkExisting(input) }),
  UpdateItemModifier: ({ input }) => ({ updateItemModifier: updateExtra(input) }),
  DeleteItemModifier: (input) => ({ deleteItemModifier: remove('item_modifier', 'modifiers', 'Modifier not found')(input) }),
  CreateItemRecipe: ({ input }) => ({ createItemRecipe: createIngredient(input) }),
  DeleteItemRecipe: (input) => ({ deleteItemRecipe: remove('item_recipe', 'recipes', 'Ingredient not found')(input) }),

  Categories: () => ({ categories: db.all(`SELECT * FROM category WHERE deletedAt IS NULL ORDER BY createdAt ASC`) }),
  CreateCategory: async ({ input }) => ({ createCategory: { ...done, category: await categories.create(input) } }),
  UpdateCategory: async ({ input }) => ({ updateCategory: { ...done, category: await categories.update(input) } }),
  EnableCategory: async ({ id }) => ({ enableCategory: { ...done, category: await categories.toggle({ id, enabled: true }) } }),
  DisableCategory: async ({ id }) => ({ disableCategory: { ...done, category: await categories.toggle({ id, enabled: false }) } }),

  InventoryStock: (_, { locationId }) => ({ inventoryStock: stock(locationId) }),
  InventoryMovements: (filters, { locationId }) => ({ inventoryMovements: inventory.listMovements({ ...filters, locationId }) }),
  AdjustInventory: ({ input }, who) => ({ adjustInventory: adjustStock(input, who) }),
  BatchRestockInventory: ({ input }, { staff, locationId }) => {
    const lines = input.items.map((line) => ({ ...line, type: 'RESTOCK' }))
    return { batchRestockInventory: { ...done, count: inventory.adjustMany({ items: lines, reason: input.reason, locationId, userId: staff.id }).length } }
  },
  InitInventoryItem: ({ input }, { staff, locationId }) => ({ initInventoryItem: inventory.initStock({ ...input, locationId, userId: staff.id }) && done }),
  UpdateInventoryThresholds: ({ input }) => ({ updateInventoryThresholds: inventory.updateThresholds(input) && done }),

  Users: async () => ({ users: await people() }),
  User: async ({ id }) => ({ user: await person(id) }),
  CreateUser: async ({ input }, { staff }) => ({ createUser: await createUser(input, staff) }),
  UpdateUser: async ({ input }, { staff }) => ({ updateUser: await updateUser(input, staff) }),
  EnableUser: async ({ id }, { staff }) => ({ enableUser: (await users.toggleLocal({ id, enabled: true, actingUserId: staff.id })) && done }),
  DisableUser: async ({ id }, { staff }) => ({ disableUser: (await users.toggleLocal({ id, enabled: false, actingUserId: staff.id })) && done }),
  DeleteUser: async ({ id }, { staff }) => ({ deleteUser: (await users.softDeleteLocal({ id, actingUserId: staff.id })) && done }),

  Locations: async () => ({ locations: (await locations.getAll()).map(locationView) }),
  CreateLocation: async ({ input }) => {
    assertLocation(input)
    return { createLocation: { ...done, location: locationView(await locations.createLocal(pick(input, LOCATION_FIELDS))) } }
  },
  UpdateLocation: async ({ input }, { locationId }) => ({ updateLocation: await updateLocation(input, locationId) }),
  EnableLocation: async ({ id }) => ({ enableLocation: { ...done, location: locationView(await locations.toggleLocal({ id, enabled: true })) } }),
  DisableLocation: async ({ id }, { locationId }) => {
    assertNotOwn(id, locationId)
    return { disableLocation: { ...done, location: locationView(await locations.toggleLocal({ id, enabled: false })) } }
  },

  // There is only one: the page need not know its id.
  Business: () => ({ business: businessView(ownBusiness()) }),
  UpdateBusiness: async ({ input }) => ({ updateBusiness: await updateBusiness(input) }),
  Devices: () => ({ devices: [devices.getSelf()].filter(Boolean) }),

  // Its own location only, whatever is asked: this database also holds the others' sales.
  Report: async ({ filters }, { locationId }) => ({ report: await report({ ...filters, locationId }) }),
  RecentOrders: async ({ filters, page, limit }, { locationId }) => ({ recentOrders: paged(await reports.getOrders({ ...filters, locationId, page, pageSize: limit })) }),
  Products: async ({ filters, page, limit, search }, { locationId }) => ({ products: paged(await reports.getProducts({ ...filters, locationId, page, pageSize: limit, search })) })
}

/** What the server is not asked for while this device is the main. */
export const answersOperation = (operation) => Object.hasOwn(OPERATIONS, operation)
export const answerOperation = async (operation, variables, who) => OPERATIONS[operation](variables ?? {}, who)

// ── settings only a main has ────────────────────────────────────────────────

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
