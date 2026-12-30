/// <reference types="node" />
/** The admin pages' own services answered by this device: the real engine on a real SQLite file, no network. */
import { after, before, beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { DatabaseSync } from 'node:sqlite'
import bcrypt from 'bcryptjs'
import { answersOperation } from '../../../engine/admin.js'
import { closeEngine, HISTORY_DAYS, openEngine, type EngineSqlite } from '../../../engine/engine.js'
import { strFromU8, unzipSync } from 'fflate'
import { askAdmin, callPos, posState } from '../../../engine/pos.js'
import { toAppError } from '../../../shared/api/errors.ts'
import { mainLocationInput, mainLocationValues } from '../../location/domain/mainLocationForm.ts'
import { createLocalAnswers, createLocalClient } from './localClient.ts'

// The services reach the server through native modules; here nothing may get that far.
registerHooks({
  resolve: (specifier, context, next) =>
    /^(expo|react-native|@bacons)/.test(specifier)
      ? {
          url: 'data:text/javascript,export default {}; export const requireOptionalNativeModule = () => null; export const Platform = { OS: "ios" }; export class ExtensionStorage {}',
          shortCircuit: true
        }
      : next(specifier, context)
})
const { answerHere } = await import('../../../shared/lan/rpc.ts')
const { answerQueriesHere } = await import('../../../shared/api/gql.ts')
const { itemService } = await import('../../item/services/itemService.ts')
const { categoryApi } = await import('../../category/services/categoryService.ts')
const { inventoryService } = await import('../../inventory/services/inventoryService.ts')
const { mainInventoryService } = await import('../../inventory/services/mainInventoryService.ts')
const { userService } = await import('../../user/services/userService.ts')
const { locationService } = await import('../../location/services/locationService.ts')
const { businessService } = await import('../../business/services/businessService.ts')
const { reportService } = await import('../../report/services/reportService.ts')
const { MAIN_HISTORY_DAYS } = await import('../../report/domain/reportFilters.ts')
const { mainSettingsService } = await import('./mainSettingsService.ts')
const { userAccessService } = await import('./userAccessService.ts')
const { mainShiftService } = await import('./mainShiftService.ts')

const at = '2026-12-01T10:00:00.000Z'
let native: DatabaseSync
let locked = 0
const onStaffLocked = () => locked++
const rpc = createLocalClient({ callPos, posState, onStaffLocked })
const call = <T>(channel: string, input?: unknown) => rpc.call(channel, input === undefined ? [] : [input]) as Promise<T>

function insert(table: string, row: Record<string, string | number | null>) {
  const known = new Set(
    native
      .prepare(`PRAGMA table_info("${table}")`)
      .all()
      .map((c) => (c as { name: string }).name)
  )
  const full = Object.fromEntries(Object.entries({ createdAt: at, updatedAt: at, version: 1, ...row }).filter(([k]) => known.has(k)))
  const names = Object.keys(full)
  native.prepare(`INSERT INTO "${table}" (${names.map((n) => `"${n}"`).join(', ')}) VALUES (${names.map(() => '?').join(', ')})`).run(...Object.values(full))
}
const row = (sql: string, ...params: string[]) => native.prepare(sql).get(...params) as Record<string, never>

const console_ = { log: console.log, warn: console.warn, error: console.error }
before(() => {
  console.log = console.warn = console.error = () => {}
  answerHere(rpc)
  answerQueriesHere(createLocalAnswers({ answers: answersOperation, askAdmin, onStaffLocked }))
})
beforeEach(async () => {
  closeEngine()
  native?.close()
  native = new DatabaseSync(':memory:')
  locked = 0
  type Bind = Parameters<ReturnType<DatabaseSync['prepare']>['run']>
  const bind = (params: unknown) => params as unknown as Bind
  const sqlite: EngineSqlite = {
    exec: (sql) => native.exec(sql),
    run: (sql, params) => ({
      changes: Number(native.prepare(sql).run(...bind(params)).changes)
    }),
    get: (sql, params) => native.prepare(sql).get(...bind(params)),
    all: (sql, params) => native.prepare(sql).all(...bind(params))
  }
  const offline = async () => {
    throw new Error('offline')
  }
  openEngine({
    deviceIdentifier: 'dev-1',
    sqlite,
    randomUUID,
    randomBytes: (n) => randomBytes(n),
    sha256: async (text) => createHash('sha256').update(text).digest('hex'),
    restRequest: offline,
    graphql: offline,
    listen: () => () => {},
    sendToPrinter: async () => {}
  })
  insert('business', {
    id: 'b1',
    name: 'Tienda',
    currency: 'MXN',
    language: 'es',
    isActive: 1
  })
  insert('location', { id: 'loc', name: 'Centro', code: 'C1', isActive: 1 })
  insert('location', { id: 'norte', name: 'Norte', code: 'N1', isActive: 1 })
  native.exec(`UPDATE device SET businessId = 'b1', locationId = 'loc'`)
  const person = (id: string, name: string, role: string, pin: string) =>
    insert('user', {
      id,
      name,
      role,
      email: `${id}@tienda.mx`,
      pinHash: bcrypt.hashSync(pin, 4),
      businessId: 'b1',
      locationId: 'loc',
      isActive: 1
    })
  person('ana', 'Ana', 'CASHIER', '1111')
  person('rosa', 'Rosa', 'ADMIN', '9999')
  insert('category', { id: 'c1', name: 'Bebidas', isActive: 1 })
  await call('staff:unlock', { pin: '9999' })
})
after(() => {
  Object.assign(console, console_)
  answerQueriesHere(null)
  closeEngine()
  native.close()
})

const refused = (code: string, message?: string) => (err: unknown) => {
  const error = toAppError(err)
  assert.equal(error.code, code, error.serverMessage ?? error.message)
  if (message) assert.equal(error.serverMessage, message)
  return true
}
const soda = async (extra: Record<string, unknown> = {}) =>
  (await itemService.create({
    name: 'Coca Cola',
    price: 20,
    cost: 12,
    categoryId: 'c1',
    barcode: '750',
    trackInventory: true,
    productType: 'SINGLE',
    ...extra
  }))!

test('every question of the admin pages is answered here, or is known to need the server', () => {
  const NEEDS_SERVER: string[] = []
  const asked = ['item', 'category', 'inventory', 'user', 'location', 'business', 'report'].flatMap((feature) => {
    const folder = new URL(`../../${feature}/services/`, import.meta.url)
    return readdirSync(folder)
      .filter((name) => name.endsWith('.ts') && !name.includes('.test.'))
      .flatMap((name) => [...readFileSync(new URL(name, folder), 'utf8').matchAll(/`\s*(?:query|mutation) (\w+)/g)].map((match) => match[1]))
  })
  assert.ok(asked.length > 40)
  assert.deepEqual(
    asked.filter((operation) => !answersOperation(operation) && !NEEDS_SERVER.includes(operation)),
    []
  )
})

test('a product is created, edited, turned off and on, found by code and archived', async () => {
  const { id } = await soda()
  await itemService.update({ id, price: 25, barcode: '751' })
  assert.deepEqual(
    (await itemService.list({ search: '751' })).map((item) => [item.name, item.price]),
    [['Coca Cola', 25]]
  )
  await itemService.setActive(id, false)
  assert.equal((await itemService.list())[0].isActive, false, 'the Off tab still lists it')
  await itemService.setActive(id, true)
  assert.equal(await itemService.bulkSetLocations([id], ['loc']), 1)
  assert.deepEqual((await itemService.get(id))?.locationIds, ['loc'])
  await itemService.update({ id, cost: 14 })
  assert.deepEqual((await itemService.costHistory(id)).map((entry) => entry.cost).sort(), [12, 14])
  await itemService.archive(id)
  assert.equal(await itemService.get(id), null)
  assert.deepEqual(await itemService.list(), [])
})

test('sizes: added, renamed, deleted and brought back as the same row; two never share a name', async () => {
  const { id: itemId } = await soda({
    productType: 'VARIATION',
    trackInventory: false,
    barcode: null
  })
  const big = (await itemService.createVariation({
    itemId,
    name: 'Grande',
    price: 30
  }))!
  await itemService.createVariation({ itemId, name: 'Chica', price: 15 })
  await assert.rejects(itemService.createVariation({ itemId, name: 'Grande', price: 1 }), refused('VALIDATION', 'Variation name already exists'))
  await assert.rejects(itemService.updateVariation({ id: big, name: 'Chica' }), refused('VALIDATION', 'Variation name already exists'))
  await itemService.updateVariation({ id: big, price: 35 })
  await itemService.deleteVariation(big)
  assert.deepEqual(
    (await itemService.get(itemId))?.variations.map((v) => v.name),
    ['Chica']
  )
  assert.ok(row(`SELECT deletedAt FROM item_variation WHERE id = ?`, big).deletedAt, 'the server is told')
  assert.equal(await itemService.createVariation({ itemId, name: 'Grande', price: 40 }), big)
})

test('a product that starts tracking stock is in Inventory at once, and a combo never is', async () => {
  const { id } = await soda({ trackInventory: false })
  assert.deepEqual(await inventoryService.stock('loc'), [])
  await itemService.update({ id, trackInventory: true })
  assert.deepEqual(
    (await inventoryService.stock('loc')).map((entry) => [entry.itemId, entry.quantity]),
    [[id, 0]]
  )

  const { id: shirt } = await soda({ name: 'Playera', barcode: null, productType: 'VARIATION', trackInventory: false })
  for (const name of ['Chica', 'Grande']) await itemService.createVariation({ itemId: shirt, name, price: 10 })
  await itemService.update({ id: shirt, trackInventory: true })
  assert.equal((await inventoryService.stock('loc')).filter((entry) => entry.itemId === shirt).length, 2)

  const { id: combo } = await soda({ name: 'Paquete', barcode: null, trackInventory: false })
  await itemService.createRecipe({ itemId: combo, ingredientId: id, ingredientVariationId: null, quantity: 1 })
  await itemService.update({ id: combo, trackInventory: true })
  assert.equal((await inventoryService.stock('loc')).some((entry) => entry.itemId === combo), false)
})

test("a product's printer stays on this device", async () => {
  const { id } = await soda({ printerId: 'p1' })
  assert.equal((await itemService.get(id))?.printerId, 'p1')
  await itemService.update({ id, price: 22 })
  assert.equal((await itemService.get(id))?.printerId, 'p1', 'another edit keeps it')
  await itemService.update({ id, printerId: null })
  assert.equal((await itemService.get(id))?.printerId, null)
  const queued = (text: string) => Number(row(`SELECT COUNT(*) AS n FROM outbox WHERE payload LIKE ?`, `%${text}%`).n)
  assert.ok(queued('Coca Cola') > 0)
  assert.equal(queued('printerId'), 0, 'the server never hears of it')
})

test('extras are shared between products and taken off one at a time', async () => {
  const [a, b] = [await soda(), await soda({ name: 'Agua', barcode: '752' })]
  await itemService.createModifier({ itemId: a.id, name: 'Limón', price: 3 })
  const [lemon] = await itemService.modifiers()
  await itemService.linkModifier({ itemId: b.id, modifierId: lemon.id })
  const link = (await itemService.get(a.id))!.modifiers[0]
  await itemService.updateModifier({ id: link.id, price: 5 })
  assert.equal((await itemService.get(b.id))!.modifiers[0].modifier?.price, 5)
  await itemService.deleteModifier(link.id)
  assert.equal((await itemService.get(a.id))!.modifiers.length, 0)
  assert.equal((await itemService.get(b.id))!.modifiers.length, 1)
})

test('a recipe takes an ingredient on and off', async () => {
  const [drink, combo] = [await soda(), await soda({ name: 'Paquete', barcode: null, trackInventory: false })]
  await itemService.createRecipe({
    itemId: combo.id,
    ingredientId: drink.id,
    ingredientVariationId: null,
    quantity: 2
  })
  const [part] = (await itemService.get(combo.id))!.recipes
  assert.equal(part.quantity, 2)
  await itemService.deleteRecipe(part.id)
  assert.equal((await itemService.get(combo.id))!.recipes.length, 0)
})

test('stock is only ever moved, never written, and stays at this location', async () => {
  const { id } = await soda()
  const target = { locationId: 'norte', itemId: id, variationId: null }
  if (!(await inventoryService.stockForItem(target)))
    await inventoryService.init({
      ...target,
      quantity: 0,
      minStock: null,
      maxStock: null
    })
  await inventoryService.batchRestock({
    locationId: 'norte',
    items: [{ itemId: id, variationId: null, quantity: 5, movementDate: null }],
    reason: null
  })
  await inventoryService.adjust({
    ...target,
    type: 'ADJUSTMENT',
    quantity: -7,
    reason: 'conteo'
  })
  const [entry] = await inventoryService.stock('norte')
  assert.deepEqual([entry.locationId, entry.quantity, entry.price], ['loc', -2, 20])
  const { movements } = await inventoryService.movements({
    locationId: null,
    type: null,
    offset: 0,
    limit: 10
  })
  assert.equal(
    movements.reduce((sum, m) => sum + m.quantity, 0),
    -2
  )
  await inventoryService.updateThresholds({
    inventoryItemId: entry.id,
    minStock: 3,
    maxStock: 9
  })
  assert.equal((await inventoryService.stock('loc'))[0].minStock, 3)
})

test('a count made on old stock is refused, and nothing is written', async () => {
  const { id } = await soda()
  const count = { locationId: 'loc', itemId: id, variationId: null, type: 'ADJUSTMENT', reason: 'conteo' }
  await inventoryService.adjust({ ...count, quantity: 10 })
  const seen = (await inventoryService.stockForItem(count))!
  await inventoryService.adjust({ ...count, quantity: -1 })
  await assert.rejects(inventoryService.adjust({ ...count, quantity: 5, expectedVersion: seen.version! }), refused('VALIDATION', 'STOCK_CHANGED'))
  const now = (await inventoryService.stockForItem(count))!
  assert.equal(now.quantity, 9)
  await inventoryService.adjust({ ...count, quantity: 1, expectedVersion: now.version! })
  assert.equal((await inventoryService.stockForItem(count))!.quantity, 10)
})

test('the stock list goes to a spreadsheet: the rows shown, in their order', async () => {
  const cola = await soda({ name: 'Té & <limón>' })
  const water = await soda({ name: 'Agua', barcode: '752', cost: null })
  for (const [itemId, quantity] of [[cola.id, 2.5], [water.id, 4]] as const) await inventoryService.batchRestock({ locationId: 'loc', items: [{ itemId, variationId: null, quantity, movementDate: null }], reason: null })
  const ids = [cola.id, water.id].map((itemId) => row(`SELECT id FROM inventory_item WHERE itemId = ?`, itemId).id as string)
  const files = unzipSync(await mainInventoryService.stockSheet(ids))
  const sheet = strFromU8(files['xl/worksheets/sheet1.xml'])
  const rows = sheet.split('<row ').slice(1)
  assert.equal(rows.length, 3)
  assert.match(rows[0], /Artículo/)
  assert.match(rows[1], /Té &amp; &lt;limón&gt;.*Bebidas.*<v>2\.5<\/v>/)
  assert.match(rows[2], /Agua.*<v>4<\/v>/)
  assert.equal((strFromU8(unzipSync(await mainInventoryService.stockSheet([ids[1]]))['xl/worksheets/sheet1.xml']).match(/<row /g) ?? []).length, 2)
})

test('a cashier who may receive goods only adds them; the list and its spreadsheet are the administrator’s', async () => {
  const { id } = await soda()
  await call('staff:unlock', { pin: '1111' })
  assert.equal((await mainInventoryService.receive([{ itemId: id, variationId: null, quantity: 6 }], 'Proveedor')).length, 1)
  assert.deepEqual(
    (await mainInventoryService.stock('loc')).map((entry) => [entry.itemId, entry.quantity]),
    [[id, 6]]
  )
  assert.deepEqual({ ...row(`SELECT type, reason, createdById, locationId FROM inventory_movement`) }, { type: 'RESTOCK', reason: 'Proveedor', createdById: 'ana', locationId: 'loc' })
  await assert.rejects(mainInventoryService.receive([{ itemId: id, variationId: null, quantity: -1 }], null), refused('VALIDATION', 'Invalid quantity'))
  await assert.rejects(mainInventoryService.stockSheet([]), refused('VALIDATION', 'FORBIDDEN'))
  await assert.rejects(mainInventoryService.printStock([]), refused('VALIDATION', 'FORBIDDEN'))
})

test('categories and staff: created, edited, cleared, turned off, deleted and restored', async () => {
  const food = (await categoryApi.create('Comida'))!
  await categoryApi.rename(food.id, 'Platos')
  await categoryApi.setActive(food.id, false)
  assert.deepEqual(
    (await categoryApi.list()).map((c) => [c.name, c.isActive]),
    [
      ['Bebidas', true],
      ['Platos', false]
    ]
  )

  const leo = (await userService.create({
    name: 'Leo',
    role: 'WAITER',
    email: 'leo@tienda.mx'
  })) as { id: string }
  await userService.update({ id: leo.id, name: 'Leonel', email: null })
  assert.deepEqual([(await userService.get(leo.id))?.name, (await userService.get(leo.id))?.email], ['Leonel', null])
  await userService.setActive(leo.id, false)
  await userService.remove(leo.id)
  assert.ok((await userService.list()).find((user) => user.id === leo.id)?.deletedAt)
  await userService.restore(leo.id)
  assert.equal((await userService.get(leo.id))?.deletedAt ?? null, null)
  assert.ok(!JSON.stringify(await userService.list()).includes('pinHash'))
  await assert.rejects(userService.create({ name: 'X', role: 'WAITER', email: 'ANA@tienda.mx' }), refused('VALIDATION', 'Email already exists'))
  await assert.rejects(userService.create({ name: 'X', role: 'ADMIN' }), refused('VALIDATION', 'notAuthorizedToEdit'))
})

test('someone is added with their location, PIN and card, and nothing is saved when either is taken', async () => {
  const access = { pin: '2468', rfidCode: ' 0012345678 ' }
  const leo = (await userService.create({ name: 'Leo', role: 'WAITER', locationId: 'loc', ...access })) as { id: string }
  const saved = await userService.get(leo.id)
  assert.deepEqual([saved?.locationId, saved?.hasRfid], ['loc', true])
  assert.ok(!JSON.stringify(await userService.list()).includes('0012345678'))
  // The server learns both on their own: a new person is sent without them.
  const sent = row(`SELECT group_concat(payload) AS payload FROM outbox WHERE payload LIKE ?`, `%${leo.id}%`).payload as string
  assert.ok(sent.includes('"rfidCode":"0012345678"') && sent.includes('"pinHash":"$2'))

  const people = (await userService.list()).length
  for (const [taken, why] of [
    [{ pin: '2468' }, 'pinAlreadyAssigned'],
    [{ pin: '0000' }, 'PIN_NOT_ALLOWED'],
    [{ rfidCode: '0012345678' }, 'rfidAlreadyAssigned']
  ] as const) {
    await assert.rejects(userService.create({ name: 'X', role: 'WAITER', ...taken }), (err: unknown) => toAppError(err).serverMessage === why)
  }
  assert.equal((await userService.list()).length, people)

  await call('staff:lock')
  await call('staff:unlock', { pin: '2468' })
  await assert.rejects(userAccessService.setPin('ana', '1357'), refused('VALIDATION', 'FORBIDDEN'))
})

test('a card moves on once its owner is deleted; another administrator keeps their PIN and card', async () => {
  await userAccessService.setRfid('ana', 'CARD-1')
  const leo = (await userService.create({ name: 'Leo', role: 'WAITER' })) as { id: string }
  await assert.rejects(userAccessService.setRfid(leo.id, 'CARD-1'), (err: unknown) => toAppError(err).serverMessage === 'rfidAlreadyAssigned')
  await userService.remove('ana')
  await userAccessService.setRfid(leo.id, 'CARD-1')
  assert.equal((await userService.get(leo.id))?.hasRfid, true)
  await userAccessService.removeRfid(leo.id)
  assert.equal((await userService.get(leo.id))?.hasRfid, false)

  insert('user', { id: 'eva', name: 'Eva', role: 'ADMIN', businessId: 'b1', isActive: 1 })
  await assert.rejects(userAccessService.setPin('eva', '1357'), (err: unknown) => toAppError(err).serverMessage === 'notAuthorizedToEdit')
  await assert.rejects(userAccessService.setRfid('eva', 'CARD-2'), (err: unknown) => toAppError(err).serverMessage === 'notAuthorizedToEdit')
  await userAccessService.setPin('rosa', '1357')
  await call('staff:lock')
  await call('staff:unlock', { pin: '1357' })
})

test('the business and its locations; the location that sells here cannot be turned off', async () => {
  await businessService.update({
    id: 'any',
    name: 'Tienda Nueva',
    deductTaxFromProfit: false,
    taxRate: 0.5
  })
  const business = (await businessService.get('any'))!
  assert.deepEqual([business.id, business.name, business.deductTaxFromProfit, business.taxRate ?? null], ['b1', 'Tienda Nueva', false, null])
  await locationService.create({
    name: 'Sur',
    code: 'S1',
    country: 'MX'
  } as never)
  await assert.rejects(locationService.create({ name: 'sur' } as never), refused('VALIDATION', 'Location already exists'))
  await assert.rejects(locationService.setActive('loc', false), refused('VALIDATION', 'MAIN_LOCATION_IN_USE'))
  const north = async () => (await locationService.list()).find((one) => one.id === 'norte')
  const details = { ...mainLocationInput(mainLocationValues((await north()) ?? null)), address: 'Calle 1', zipCode: '64000', timezone: 'America/Monterrey', latitude: 25.67, longitude: -100.31 }
  await locationService.update({ id: 'norte', ...details })
  assert.deepEqual(mainLocationInput(mainLocationValues((await north()) ?? null)), details)
  await locationService.update({ id: 'norte', ...details, address: null, latitude: null })
  assert.deepEqual([(await north())?.address, (await north())?.latitude, (await north())?.zipCode], [null, null, '64000'])
  await assert.rejects(locationService.update({ id: 'loc', ...details, name: 'Centro', code: 'C1', isActive: false }), refused('VALIDATION', 'MAIN_LOCATION_IN_USE'))
  await locationService.setActive('norte', false)
  assert.deepEqual(
    (await locationService.list())
      .filter((l) => l.isActive)
      .map((l) => l.name)
      .sort(),
    ['Centro', 'Sur']
  )
})

test('a paid sale reaches the reports and the shift history', async () => {
  const { id: itemId } = await soda()
  const shift = await call<{ id: string }>('shift:open', {
    locationId: 'loc',
    openingCash: 100
  })
  const order = await call<{ id: string }>('order:create', {
    locationId: 'loc',
    shiftId: shift.id,
    tableId: null
  })
  await call('order:addItem', {
    orderId: order.id,
    itemId,
    variationId: null,
    unitPrice: 20,
    quantity: 2,
    modifiers: []
  })
  await call('order:addPayment', {
    orderId: order.id,
    method: 'CASH',
    amount: 40
  })
  const scope = {
    filters: { preset: 'today', startDate: '', endDate: '', limit: 20 },
    locationId: 'loc',
    timezone: 'America/Mexico_City'
  } as never
  const report = await reportService.report(scope)
  assert.match(report.range.startDate ?? '', /^\d{4}-\d\d-\d\d$/)
  assert.ok(JSON.stringify(report).includes('Coca Cola'))
  const grouped = async (preset: string, groupBy: string) => (await reportService.report({ ...(scope as object), filters: { preset, startDate: '', endDate: '', limit: 20, groupBy } } as never)).range.groupBy
  assert.deepEqual([await grouped('30d', 'month'), await grouped('30d', 'day'), await grouped('today', 'month')], ['month', 'day', 'hour'])
  // This till's location only, whatever is asked.
  for (const locationId of [null, 'other']) assert.equal((await reportService.report({ ...(scope as object), locationId } as never)).totals.netSales, 40)
  native.exec(`UPDATE "order" SET locationId = NULL`)
  assert.equal((await reportService.report({ ...(scope as object), locationId: null } as never)).totals.netSales, 0)
  native.exec(`UPDATE "order" SET locationId = 'loc'`)
  const history = await call<{
    total: number
    items: { totals: { total: number }; orders: unknown[] }[]
  }>('shift:history', { page: 1 })
  assert.deepEqual([history.total, history.items[0].totals.total, history.items[0].orders.length], [1, 40, 1])
})

type Named = {
  id: string
  name: string
  position?: number
  isActive?: unknown
}
test('tables, areas, kitchens, payment methods and taxes', async () => {
  const area = await call<Named>('admin:saveArea', { name: 'Salón' })
  const [one, two] = [
    await call<Named>('admin:saveTable', {
      name: 'Mesa 1',
      seats: 4,
      areaId: area.id
    }),
    await call<Named>('admin:saveTable', {
      name: 'Mesa 2',
      seats: 2,
      areaId: area.id
    })
  ]
  await assert.rejects(call('admin:saveTable', { name: 'mesa 1', seats: 2 }), refused('VALIDATION', 'A table with this name already exists'))
  await call('admin:orderTables', { ids: [two.id, one.id] })
  await call('admin:toggleTable', { id: one.id, enabled: false })
  await call('admin:saveTable', {
    id: one.id,
    name: 'Mesa 1',
    seats: 6,
    areaId: area.id
  })
  const floor = await call<{
    tables: (Named & { seats: number })[]
    areas: Named[]
  }>('admin:tables')
  const placed = Object.fromEntries(floor.tables.map((table) => [table.name, [table.position, table.seats, Boolean(table.isActive)]]))
  assert.deepEqual(placed, { 'Mesa 1': [2, 6, false], 'Mesa 2': [1, 2, true] })
  await call('admin:deleteArea', { id: area.id })
  assert.deepEqual((await call<{ areas: Named[] }>('admin:tables')).areas, [])

  await call('admin:saveKitchen', {
    name: 'Barra',
    isDefault: true,
    categoryIds: ['c1']
  })
  const { stations } = await call<{
    stations: (Named & { categoryIds: string[] })[]
  }>('admin:kitchens')
  assert.deepEqual(
    stations.map((s) => [s.name, s.categoryIds]),
    [['Barra', ['c1']]]
  )
  await call('admin:deleteKitchen', { id: stations[0].id })

  const methods = await call<{ code: string; label: string; isEnabled: boolean }[]>('admin:paymentMethods')
  await assert.rejects(
    call('admin:savePaymentMethods', {
      methods: methods.map((m) => ({ ...m, isEnabled: false }))
    }),
    refused('VALIDATION', 'PAYMENT_METHOD_REQUIRED')
  )
  await call('admin:savePaymentMethods', {
    methods: methods.map((m) => ({
      ...m,
      label: m.code === 'CARD' ? 'Terminal' : m.label
    }))
  })
  assert.ok((await call<{ label: string }[]>('admin:paymentMethods')).some((m) => m.label === 'Terminal'))

  await call('admin:saveTaxes', { rate: 0.16, inclusive: false })
  assert.deepEqual(await call('admin:taxes'), {
    rate: 0.16,
    inclusive: false,
    rateManaged: false,
    modeManaged: false
  })
  await assert.rejects(call('admin:saveTaxes', { rate: 16 }), refused('VALIDATION', 'Invalid tax rate'))
})

test('only an administrator manages, and nobody does while it is locked', async () => {
  await call('staff:unlock', { pin: '1111' })
  await assert.rejects(itemService.list(), refused('VALIDATION', 'FORBIDDEN'))
  await assert.rejects(call('admin:taxes'), refused('VALIDATION', 'FORBIDDEN'))
  await call('staff:lock')
  await assert.rejects(itemService.list(), refused('STAFF_LOCKED'))
  assert.equal(locked, 1)
})

test('what the settings pages of the main read is what it answers', async () => {
  await mainSettingsService.saveArea({ name: 'Salón' })
  const [area] = (await mainSettingsService.tables()).areas
  await mainSettingsService.saveTable({
    name: 'Mesa 1',
    seats: 4,
    areaId: area.id
  })
  const [saved] = (await mainSettingsService.tables()).tables
  assert.deepEqual([saved.name, saved.seats, saved.areaId, saved.isActive, saved.deletedAt], ['Mesa 1', 4, area.id, true, null])
  await mainSettingsService.showTable(saved.id, false)
  assert.equal((await mainSettingsService.tables()).tables[0].isActive, false)

  await mainSettingsService.saveKitchen({
    name: 'Barra',
    isDefault: true,
    categoryIds: ['c1'],
    itemIds: ['i1'],
    printerId: null
  })
  const { stations, categories } = await mainSettingsService.kitchens()
  assert.deepEqual([stations[0].name, stations[0].isDefault, categories.some((c) => c.id === 'c1')], ['Barra', true, true])
  assert.deepEqual(stations[0].itemIds, ['i1'])
  assert.equal((await mainSettingsService.kitchens()).tracking, false)
  await mainSettingsService.trackOrders(true)
  assert.equal((await mainSettingsService.kitchens()).tracking, true)
  await mainSettingsService.trackOrders(false)
  assert.equal((await mainSettingsService.kitchens()).tracking, false)
  assert.ok((await mainSettingsService.paymentMethods()).some((m) => m.code === 'CASH' && m.isEnabled))
  assert.equal((await mainSettingsService.saveTaxes({ rate: 0.08 })).rate, 0.08)

  assert.equal((await mainSettingsService.renameDevice(' Caja 1 ')).name, 'Caja 1')
  assert.deepEqual(await mainSettingsService.device(), {
    name: 'Caja 1',
    deviceIdentifier: 'dev-1'
  })
  await assert.rejects(mainSettingsService.renameDevice(' '), refused('VALIDATION', 'NAME_REQUIRED'))
  assert.equal(MAIN_HISTORY_DAYS, HISTORY_DAYS)
})

test('the shift history says what each shift sold, who sold it and what was in the drawer', async () => {
  const { id: itemId } = await soda()
  const shift = await call<{ id: string }>('shift:open', {
    locationId: 'loc',
    openingCash: 100
  })
  const order = await call<{ id: string }>('order:create', {
    locationId: 'loc',
    shiftId: shift.id,
    tableId: null
  })
  await call('order:addItem', {
    orderId: order.id,
    itemId,
    variationId: null,
    unitPrice: 20,
    quantity: 2,
    modifiers: []
  })
  await call('order:addPayment', {
    orderId: order.id,
    method: 'CASH',
    amount: 40
  })
  await mainShiftService.addExpense(shift.id, 15, 'Hielo')
  await mainShiftService.close(shift.id, 125)
  const { items, total, totalPages } = await mainShiftService.history(1, null)
  assert.deepEqual([total, totalPages], [1, 1])
  const [past] = items
  assert.deepEqual([past.status, past.cashSession?.expectedCash, past.cashSession?.difference, past.expenses.items[0].note], ['CLOSED', 125, 0, 'Hielo'])
  assert.deepEqual([past.orders[0].displayNumber, past.orders[0].items[0].itemName, past.orders[0].paymentMethods], [1, 'Coca Cola', ['CASH']])
  assert.ok(past.orders[0].auditLogs.length > 0)
  assert.equal(
    (
      await mainShiftService.history(1, {
        from: '2020-01-01T00:00:00Z',
        to: '2020-01-02T00:00:00Z'
      })
    ).total,
    0
  )
})

test('a photo is written alone on a product, and can be taken off', async () => {
  const { id } = await soda()
  const photoId = randomUUID()
  await itemService.update({ id, photoId })
  assert.deepEqual([row('SELECT photoId FROM item WHERE id = ?', id).photoId, row('SELECT name FROM item WHERE id = ?', id).name], [photoId, 'Coca Cola'])
  await itemService.update({ id, photoId: null })
  assert.equal(row('SELECT photoId FROM item WHERE id = ?', id).photoId, null)
})
