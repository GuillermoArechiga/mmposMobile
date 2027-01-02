/**
 * Managing the business on this device while it is its location's main: what the desktop's Products, Inventory,
 * Reports and Settings do, over the same copied services, so it works without internet and the sync sends it.
 *
 * OPERATIONS are the questions the admin pages ask the server (features/<name>/services), answered in the server's shape
 * with the same names. ADMIN_CALLS are the settings only a main has (tables, kitchens, payment methods, taxes).
 * pos.js checks that an administrator is unlocked before either.
 */
import { db } from './platform/database.js'
import {
  categories,
  devices,
  inventory,
  items,
  locations,
  reports,
  users,
  done,
  pick
} from './admin/services.js'
import {
  listItems,
  updateItem,
  createVariation,
  updateVariation,
  createExtra,
  linkExisting,
  updateExtra,
  createIngredient,
  remove
} from './admin/products.js'
import { people, person, createUser, updateUser } from './admin/people.js'
import {
  ownBusiness,
  businessView,
  updateBusiness,
  locationView,
  LOCATION_FIELDS,
  assertLocation,
  assertNotOwn,
  updateLocation
} from './admin/places.js'
import { stock, adjustStock } from './admin/stock.js'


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

// The settings only a main has.
export { ADMIN_CALLS } from './admin/settings.js'
