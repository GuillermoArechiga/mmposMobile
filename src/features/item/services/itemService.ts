import { AppError } from '../../../shared/api/errors.ts'
import { gql } from '../../../shared/api/gql.ts'
import {
  bulkLocationsResponseSchema,
  costHistoryResponseSchema,
  itemModifierResponseSchema,
  modifiersResponseSchema,
  recipeResponseSchema,
  createItemResponseSchema,
  itemResponseSchema,
  itemsResponseSchema,
  toggleItemResponseSchema,
  updateItemResponseSchema,
  variationResponseSchema,
  type CostHistoryEntry,
  type Item,
  type Modifier
} from '../schemas.ts'

const VARIATION_FIELDS = 'id itemId name price cost isActive sku barcode photoId deletedAt createdAt updatedAt'
const ITEM_FIELDS = `
  id name price cost taxRate sku barcode photoId isActive deletedAt trackInventory inventoryMode productType variablePrice soldByWeight
  locationIds categoryId
  variations { ${VARIATION_FIELDS} }
  modifiers { id itemId modifierId isActive min max modifier { id name price isActive photoId } }
  recipes { id itemId ingredientId ingredientVariationId quantity ingredientName ingredientVariationName }
  createdAt updatedAt
`

const ITEMS = `query Items($filters: ItemsFiltersInput) { items(filters: $filters) { ${ITEM_FIELDS} } }`
const ITEM = `query Item($id: ID!) { item(id: $id) { ${ITEM_FIELDS} } }`
const CREATE = `mutation CreateItem($input: CreateItemInput!) { createItem(input: $input) { success message item { ${ITEM_FIELDS} } } }`
const UPDATE = `mutation UpdateItem($input: UpdateItemInput!) { updateItem(input: $input) { success message item { ${ITEM_FIELDS} } } }`
const ENABLE = `mutation EnableItem($id: ID!) { enableItem(id: $id) { success message } }`
const DISABLE = `mutation DisableItem($id: ID!) { disableItem(id: $id) { success message } }`
const ARCHIVE = `mutation ArchiveItem($id: ID!) { archiveItem(id: $id) { success message } }`
const BULK_LOCATIONS = `mutation BulkSetItemLocations($input: BulkSetItemLocationsInput!) { bulkSetItemLocations(input: $input) { success message count } }`
const CREATE_VARIATION = `mutation CreateItemVariation($input: CreateItemVariationInput!) { createItemVariation(input: $input) { success message variation { ${VARIATION_FIELDS} } } }`
const UPDATE_VARIATION = `mutation UpdateItemVariation($input: UpdateItemVariationInput!) { updateItemVariation(input: $input) { success message variation { ${VARIATION_FIELDS} } } }`
const DELETE_VARIATION = `mutation DeleteItemVariation($id: ID!) { deleteItemVariation(id: $id) { success message } }`
const COST_HISTORY = `query ItemCostHistory($itemId: ID!) { itemCostHistory(itemId: $itemId) { id itemId variationId cost previousCost source createdAt } }`
const MODIFIER_FIELDS = 'id itemId modifierId isActive min max modifier { id name price isActive photoId }'
const MODIFIERS = `query Modifiers($businessId: ID) { modifiers(businessId: $businessId) { id name price isActive photoId } }`
const CREATE_MODIFIER = `mutation CreateItemModifier($input: CreateItemModifierInput!) { createItemModifier(input: $input) { success message itemModifier { ${MODIFIER_FIELDS} } } }`
const LINK_MODIFIER = `mutation LinkItemModifier($input: LinkItemModifierInput!) { linkItemModifier(input: $input) { success message itemModifier { ${MODIFIER_FIELDS} } } }`
const UPDATE_MODIFIER = `mutation UpdateItemModifier($input: UpdateItemModifierInput!) { updateItemModifier(input: $input) { success message itemModifier { ${MODIFIER_FIELDS} } } }`
const DELETE_MODIFIER = `mutation DeleteItemModifier($id: ID!) { deleteItemModifier(id: $id) { success message } }`
const RECIPE_FIELDS = 'id itemId ingredientId ingredientVariationId quantity ingredientName ingredientVariationName'
const CREATE_RECIPE = `mutation CreateItemRecipe($input: CreateItemRecipeInput!) { createItemRecipe(input: $input) { success message recipe { ${RECIPE_FIELDS} } } }`
const DELETE_RECIPE = `mutation DeleteItemRecipe($id: ID!) { deleteItemRecipe(id: $id) { success message } }`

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
  /** Deletes for good as far as the user sees; sales history keeps the product. */
  async archive(id: string): Promise<void> {
    ensure((await gql.request(ARCHIVE, { id }, { schema: toggleItemResponseSchema('archiveItem') })).archiveItem)
  },
  /** Replaces (not merges) each item's locations; an empty list means "visible everywhere". Returns how many changed. */
  async bulkSetLocations(itemIds: string[], locationIds: string[]): Promise<number> {
    const r = (await gql.request(BULK_LOCATIONS, { input: { itemIds, locationIds } }, { schema: bulkLocationsResponseSchema })).bulkSetItemLocations
    ensure(r)
    return r.count
  },
  /** Returns the new variation's id (to give it starting stock right after). */
  async createVariation(input: Record<string, unknown>): Promise<string | null> {
    const r = (await gql.request(CREATE_VARIATION, { input }, { schema: variationResponseSchema('createItemVariation') })).createItemVariation
    ensure(r)
    return (r.variation as { id?: string } | null | undefined)?.id ?? null
  },
  async updateVariation(input: Record<string, unknown>): Promise<void> {
    ensure((await gql.request(UPDATE_VARIATION, { input }, { schema: variationResponseSchema('updateItemVariation') })).updateItemVariation)
  },
  async deleteVariation(id: string): Promise<void> {
    ensure((await gql.request(DELETE_VARIATION, { id }, { schema: toggleItemResponseSchema('deleteItemVariation') })).deleteItemVariation)
  },
  /** Every cost change of the product and its variations, newest first (the server records them on each cost save). */
  async costHistory(itemId: string): Promise<CostHistoryEntry[]> {
    return (await gql.request(COST_HISTORY, { itemId }, { schema: costHistoryResponseSchema })).itemCostHistory
  },
  /** The business's active modifiers, by name (to link an existing one to a product). */
  async modifiers(): Promise<Modifier[]> {
    return (await gql.request(MODIFIERS, {}, { schema: modifiersResponseSchema })).modifiers
  },
  async createModifier(input: { itemId: string; name: string; price: number; photoId?: string }): Promise<void> {
    ensure((await gql.request(CREATE_MODIFIER, { input }, { schema: itemModifierResponseSchema('createItemModifier') })).createItemModifier)
  },
  async linkModifier(input: { itemId: string; modifierId: string }): Promise<void> {
    ensure((await gql.request(LINK_MODIFIER, { input }, { schema: itemModifierResponseSchema('linkItemModifier') })).linkItemModifier)
  },
  /** Renames / reprices the shared modifier or changes its photo: every product linked to it changes too. `id` is the product's link id. */
  async updateModifier(input: { id: string; name?: string; price?: number; photoId?: string | null }): Promise<void> {
    ensure((await gql.request(UPDATE_MODIFIER, { input }, { schema: itemModifierResponseSchema('updateItemModifier') })).updateItemModifier)
  },
  /** Unlinks the modifier from this product (`id` is the link id); the modifier itself stays for other products. */
  async deleteModifier(id: string): Promise<void> {
    ensure((await gql.request(DELETE_MODIFIER, { id }, { schema: toggleItemResponseSchema('deleteItemModifier') })).deleteItemModifier)
  },
  async createRecipe(input: { itemId: string; ingredientId: string; ingredientVariationId: string | null; quantity: number }): Promise<void> {
    ensure((await gql.request(CREATE_RECIPE, { input }, { schema: recipeResponseSchema('createItemRecipe') })).createItemRecipe)
  },
  async deleteRecipe(id: string): Promise<void> {
    ensure((await gql.request(DELETE_RECIPE, { id }, { schema: toggleItemResponseSchema('deleteItemRecipe') })).deleteItemRecipe)
  }
}
