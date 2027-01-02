import { db } from '../platform/database.js'
import { newId, nextVersion, now } from '../desktop/main/db/services/serviceUtils.js'
import { inventory, items, done, pick } from './services.js'

const fold = (text) =>
  String(text ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()

function existingItem(id) {
  const item = items.getById(id)
  if (!item || item.archivedAt) throw new Error('Item not found')
  return item
}

export function listItems({ search, categoryId } = {}) {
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
export function updateItem({ id, productType, ...fields }, who) {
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

export function createVariation({ itemId, ...input }) {
  // One name is one row for the life of the product: adding a deleted one again brings it back.
  const before = variationNamed(itemId, input.name)
  if (before && !before.deletedAt) throw new Error('Variation name already exists')
  const timestamp = now()
  const id = before?.id ?? newId()
  const variation = { ...input, id, itemId, isActive: 1, deletedAt: null, version: before ? nextVersion(before.version) : 1, createdAt: before?.createdAt ?? timestamp, updatedAt: timestamp }
  const saved = changeList(itemId, 'variations', (rows) => [...rows, variation])
  return { ...done, variation: saved.find((row) => row.id === id) }
}

export function updateVariation({ id, ...changes }) {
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

export function createExtra({ itemId, name, price, photoId }) {
  const timestamp = now()
  return linkExtra(itemId, { id: newId(), name, price, photoId, isActive: 1, version: 1, createdAt: timestamp, updatedAt: timestamp })
}

export function linkExisting({ itemId, modifierId }) {
  const modifier = items.listModifiers().find(({ id }) => id === modifierId)
  if (!modifier) throw new Error('Modifier not found')
  return linkExtra(itemId, modifier)
}

export function updateExtra({ id, ...changes }) {
  const itemId = ownerOf('item_modifier', id, 'Modifier not found')
  const saved = changeList(
    itemId,
    'modifiers',
    replace(id, (row) => touched(row, { modifier: touched(row.modifier, pick(changes, ['name', 'price', 'photoId'])) }))
  )
  return { ...done, itemModifier: saved.find((row) => row.id === id) }
}

export function createIngredient({ itemId, ingredientId, ingredientVariationId = null, quantity }) {
  const before = db.get(`SELECT id, version, createdAt FROM item_recipe WHERE itemId = ? AND ingredientId = ? AND ingredientVariationId IS ?`, [itemId, ingredientId, ingredientVariationId])
  const timestamp = now()
  const row = { id: before?.id ?? newId(), itemId, ingredientId, ingredientVariationId, quantity, deletedAt: null, version: before ? nextVersion(before.version) : 1, createdAt: before?.createdAt ?? timestamp, updatedAt: timestamp }
  const saved = changeList(itemId, 'recipes', (rows) => [...rows.filter(({ id }) => id !== row.id), row])
  return { ...done, recipe: saved.find(({ id }) => id === row.id) }
}

export function remove(table, list, notFound) {
  return ({ id }) => {
    changeList(ownerOf(table, id, notFound), list, replace(id, removed))
    return done
  }
}
