import { AppError } from '../../../shared/api/errors.ts'
import { gql } from '../../../shared/api/gql.ts'
import {
  bulkLocationsResponseSchema,
  createItemResponseSchema,
  itemResponseSchema,
  itemsResponseSchema,
  toggleItemResponseSchema,
  updateItemResponseSchema,
  variationResponseSchema,
  type Item
} from '../schemas.ts'

const VARIATION_FIELDS = 'id itemId name price cost isActive sku barcode createdAt updatedAt'
const ITEM_FIELDS = `
  id name price cost taxRate sku barcode isActive trackInventory inventoryMode productType variablePrice soldByWeight
  locationIds categoryId
  variations { ${VARIATION_FIELDS} }
  modifiers { id itemId modifierId isActive min max modifier { id name price isActive } }
  recipes { id itemId ingredientId ingredientVariationId quantity ingredientName ingredientVariationName }
  createdAt updatedAt
`

const ITEMS = `query Items($filters: ItemsFiltersInput) { items(filters: $filters) { ${ITEM_FIELDS} } }`
const ITEM = `query Item($id: ID!) { item(id: $id) { ${ITEM_FIELDS} } }`
const CREATE = `mutation CreateItem($input: CreateItemInput!) { createItem(input: $input) { success message item { ${ITEM_FIELDS} } } }`
const UPDATE = `mutation UpdateItem($input: UpdateItemInput!) { updateItem(input: $input) { success message item { ${ITEM_FIELDS} } } }`
const ENABLE = `mutation EnableItem($id: ID!) { enableItem(id: $id) { success message } }`
const DISABLE = `mutation DisableItem($id: ID!) { disableItem(id: $id) { success message } }`
const BULK_LOCATIONS = `mutation BulkSetItemLocations($input: BulkSetItemLocationsInput!) { bulkSetItemLocations(input: $input) { success message count } }`
const CREATE_VARIATION = `mutation CreateItemVariation($input: CreateItemVariationInput!) { createItemVariation(input: $input) { success message variation { ${VARIATION_FIELDS} } } }`
const UPDATE_VARIATION = `mutation UpdateItemVariation($input: UpdateItemVariationInput!) { updateItemVariation(input: $input) { success message variation { ${VARIATION_FIELDS} } } }`
const DELETE_VARIATION = `mutation DeleteItemVariation($id: ID!) { deleteItemVariation(id: $id) { success message } }`

function ensure(result: { success: boolean; message: string | null }): void {
  if (!result.success) throw new AppError('VALIDATION', result.message ?? 'failed', result.message ?? 'failed')
}

export type ItemFilters = { search?: string; categoryId?: string | null }

export const itemService = {
  async list(filters: ItemFilters = {}): Promise<Item[]> {
    const clean = { ...(filters.search?.trim() ? { search: filters.search.trim() } : {}), ...(filters.categoryId ? { categoryId: filters.categoryId } : {}) }
    const variables = Object.keys(clean).length ? { filters: clean } : {}
    return (await gql.request(ITEMS, variables, { schema: itemsResponseSchema })).items
  },
  /**
   * A scanned barcode / SKU as text to search BY NAME: the matching product's name, or the code itself when nothing
   * matches or the lookup fails. For lists that only carry product names (stock rows, report products).
   */
  async nameForCode(code: string): Promise<string> {
    try {
      return (await itemService.list({ search: code }))[0]?.name ?? code
    } catch {
      return code
    }
  },
  async get(id: string): Promise<Item | null> {
    return (await gql.request(ITEM, { id }, { schema: itemResponseSchema })).item ?? null
  },
  async create(input: Record<string, unknown>): Promise<Item | null> {
    const r = (await gql.request(CREATE, { input }, { schema: createItemResponseSchema })).createItem
    ensure(r)
    return r.item ?? null
  },
  async update(input: Record<string, unknown>): Promise<void> {
    ensure((await gql.request(UPDATE, { input }, { schema: updateItemResponseSchema })).updateItem)
  },
  /** The web's "delete" turns the product off (kept in history, restorable from the Off tab). */
  async setActive(id: string, active: boolean): Promise<void> {
    if (active) ensure((await gql.request(ENABLE, { id }, { schema: toggleItemResponseSchema('enableItem') })).enableItem)
    else ensure((await gql.request(DISABLE, { id }, { schema: toggleItemResponseSchema('disableItem') })).disableItem)
  },
  /** Replaces (not merges) each item's locations; an empty list means "visible everywhere". Returns how many changed. */
  async bulkSetLocations(itemIds: string[], locationIds: string[]): Promise<number> {
    const r = (await gql.request(BULK_LOCATIONS, { input: { itemIds, locationIds } }, { schema: bulkLocationsResponseSchema })).bulkSetItemLocations
    ensure(r)
    return r.count
  },
  async createVariation(input: Record<string, unknown>): Promise<void> {
    ensure((await gql.request(CREATE_VARIATION, { input }, { schema: variationResponseSchema('createItemVariation') })).createItemVariation)
  },
  async updateVariation(input: Record<string, unknown>): Promise<void> {
    ensure((await gql.request(UPDATE_VARIATION, { input }, { schema: variationResponseSchema('updateItemVariation') })).updateItemVariation)
  },
  async deleteVariation(id: string): Promise<void> {
    ensure((await gql.request(DELETE_VARIATION, { id }, { schema: toggleItemResponseSchema('deleteItemVariation') })).deleteItemVariation)
  }
}
