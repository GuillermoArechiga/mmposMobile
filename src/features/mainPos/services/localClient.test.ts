/// <reference types="node" />
/** The sales screens' calls answered by this device: the real engine, on a real SQLite file, with the screens' own checks. */
import { after, before, beforeEach, mock, test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import bcrypt from 'bcryptjs'
import { closeEngine, engineStatus, openEngine, type EngineSqlite } from '../../../engine/engine.js'
import { callPos, endStaffSession, hasOpenShift, onPosChange, PIN_LOCKOUT_MS, posState, STAFF_SESSION_IDLE_MS, resetForgottenPin } from '../../../engine/pos.js'
import { toAppError } from '../../../shared/api/errors.ts'
import { list } from '../../../shared/api/schema.ts'
import { heldSales } from '../../pos/domain/orderRules.ts'
import { findByCodeSchema, menuItemSchema, orderSchema, paymentMethodSchema, posStateSchema, priceCheckSchema, shiftSchema, tableSchema, unlockSchema } from '../../pos/schemas.ts'
import { closedShiftSchema, deliveryOrderSchema, shiftSummarySchema } from '../schemas.ts'
import { isRemoteChannelAllowed } from '../../../engine/desktop/main/lib/stationChannels.js'
import { createLocalClient } from './localClient.ts'

const at = '2026-12-01T10:00:00.000Z'
type Ask = { query: string; variables: Record<string, unknown> }
const offline = async (_: Ask): Promise<unknown> => {
  throw new Error('offline')
}
let server = offline
const hash = (pin: string) => bcrypt.hashSync(pin, 4)
let native: DatabaseSync
let locked = 0
const rpc = createLocalClient({ callPos, posState, onStaffLocked: () => locked++ })

function insert(table: string, row: Record<string, string | number | null>) {
  const known = new Set(native.prepare(`PRAGMA table_info("${table}")`).all().map((c) => (c as { name: string }).name))
  const full = Object.fromEntries(Object.entries({ createdAt: at, updatedAt: at, version: 1, ...row }).filter(([k]) => known.has(k)))
  const names = Object.keys(full)
  native.prepare(`INSERT INTO "${table}" (${names.map((n) => `"${n}"`).join(', ')}) VALUES (${names.map(() => '?').join(', ')})`).run(...Object.values(full))
}

const console_ = { log: console.log, warn: console.warn, error: console.error }
before(() => {
  // The desktop's handlers log every refusal.
  console.log = console.warn = console.error = () => {}
})
beforeEach(() => {
  server = offline
  closeEngine()
  native?.close()
  native = new DatabaseSync(':memory:')
  locked = 0
  type Bind = Parameters<ReturnType<DatabaseSync['prepare']>['run']>
  const bind = (params: unknown) => params as unknown as Bind
  const sqlite: EngineSqlite = {
    exec: (sql) => native.exec(sql),
    run: (sql, params) => ({ changes: Number(native.prepare(sql).run(...bind(params)).changes) }),
    get: (sql, params) => native.prepare(sql).get(...bind(params)),
    all: (sql, params) => native.prepare(sql).all(...bind(params))
  }
  openEngine({
    deviceIdentifier: 'dev-1',
    sqlite,
    randomUUID,
    randomBytes: (n) => randomBytes(n),
    sha256: async (text) => createHash('sha256').update(text).digest('hex'),
    restRequest: async () => {
      throw new Error('offline')
    },
    graphql: (input) => server(input),
    listen: () => () => {},
    sendToPrinter: async () => {}
  })
  insert('business', { id: 'b1', name: 'Tienda', currency: 'MXN', language: 'es', isActive: 1 })
  insert('location', { id: 'loc', name: 'Centro', code: 'C1', isActive: 1 })
  native.exec(`UPDATE device SET businessId = 'b1', locationId = 'loc'`)
  const person = (id: string, name: string, role: string, pin: string) => insert('user', { id, name, role, pinHash: hash(pin), businessId: 'b1', locationId: 'loc', isActive: 1 })
  person('ana', 'Ana', 'CASHIER', '1111')
  person('luis', 'Luis', 'MANAGER', '2222')
  person('conta', 'Eva', 'ACCOUNTER', '3333')
  insert('category', { id: 'c1', name: 'Bebidas', isActive: 1 })
  insert('item', { id: 'i1', name: 'Coca Cola', price: 20, cost: 12, categoryId: 'c1', barcode: '750', trackInventory: 1, productType: 'SINGLE', inventoryMode: 'ITEM', isActive: 1 })
  insert('inventory_item', { id: 'inv1', locationId: 'loc', itemId: 'i1', quantity: 10 })
  insert('inventory_movement', { id: 'm1', locationId: 'loc', itemId: 'i1', type: 'RESTOCK', quantity: 10 })
  insert('restaurant_table', { id: 't1', name: 'Mesa 1', locationId: 'loc', isActive: 1 })
})
after(() => {
  Object.assign(console, console_)
  mock.timers.reset()
  closeEngine()
  native.close()
})

const order = { schema: orderSchema }
const unlock = (pin: string) => rpc.call('staff:unlock', [{ pin }], { schema: unlockSchema })
const refused = (code: string, message?: string) => (err: unknown) => {
  const error = toAppError(err)
  assert.equal(error.code, code)
  if (message) assert.equal(error.serverMessage, message)
  return true
}
const openShift = () => rpc.call('shift:open', [{ locationId: 'loc', openingCash: 100 }], { schema: shiftSchema })
async function newSale(shiftId: string, quantity: number, tableId: string | null = null) {
  const { id } = await rpc.call('order:create', [{ locationId: 'loc', shiftId, tableId }], order)
  return rpc.call('order:addItem', [{ orderId: id, itemId: 'i1', variationId: null, unitPrice: 20, quantity, modifiers: [] }], order)
}
const stock = () => Number((native.prepare('SELECT quantity FROM inventory_item').get() as { quantity: number }).quantity)

test('a whole day at the till: catalog, a sale, an expense, and a drawer that adds up', async () => {
  const { user } = await unlock('1111')
  assert.equal(user.name, 'Ana')
  const menu = await rpc.call('item:getAll', [{ activeOnly: true }], { schema: list(menuItemSchema) })
  assert.deepEqual(menu.map((i) => i.name), ['Coca Cola'])
  assert.equal((await rpc.call('item:findByCode', [{ code: '750', locationId: 'loc', activeOnly: true }], { schema: findByCodeSchema }))?.item?.id, 'i1')
  assert.ok((await rpc.call('paymentMethod:getAll', [], { schema: list(paymentMethodSchema) })).some((m) => m.code === 'CASH'))

  const shift = await openShift()
  const sale = await newSale(shift.id, 3)
  assert.equal(sale.total, 60)
  const paid = await rpc.call('order:addPayment', [{ orderId: sale.id, method: 'CASH', amount: 60 }], order)
  assert.equal(paid.status, 'PAID')
  assert.equal(stock(), 7)
  await rpc.call('order:printReceipt', [{ orderId: sale.id }])

  await rpc.call('shiftExpense:add', [{ shiftId: shift.id, amount: 25, note: 'Hielo' }])
  const summary = await rpc.call('shift:summary', [], { schema: shiftSummarySchema })
  assert.deepEqual([summary.openedBy?.name, summary.activeShift?.id, summary.activeShift?.cashSession?.openingCash], ['Ana', shift.id, 100])
  assert.deepEqual(
    summary.orders.map((one) => [one.status, one.userName, one.paidAmount, one.paymentMethods, one.items.map((item) => [item.itemName, item.quantity, item.unitPrice])]),
    [['PAID', 'Ana', 60, ['CASH'], [['Coca Cola', 3, 20]]]]
  )
  assert.ok(summary.orders[0].auditLogs.length > 0)
  assert.ok(summary.staff.some((member) => member.name === 'Ana'))
  assert.deepEqual([summary?.totals.cash, summary?.totals.paidOrderCount, summary?.expenses.total, summary?.pendingOrders], [60, 1, 25, 0])

  const closed = await rpc.call('shift:close', [{ shiftId: shift.id, closingCash: 135 }], { schema: closedShiftSchema })
  assert.deepEqual(closed.cashSession, { closingCash: 135, expectedCash: 135 })
  assert.equal(hasOpenShift('loc'), false)
  const after = await rpc.call('shift:summary', [], { schema: shiftSummarySchema })
  assert.deepEqual([after.activeShift, after.orders, after.totals.total, after.pendingOrders], [null, [], 0, 0])
})

test('nothing answers without a PIN, and writes carry whoever is unlocked, never who the screen names', async () => {
  await assert.rejects(rpc.call('item:getAll', [{}]), refused('STAFF_LOCKED'))
  assert.equal(locked, 1)
  await unlock('1111')
  const shift = await openShift()
  const { id } = await rpc.call('order:create', [{ shiftId: shift.id, userId: 'luis', locationId: 'elsewhere' }], order)
  assert.deepEqual({ ...native.prepare('SELECT userId, locationId FROM "order" WHERE id = ?').get(id) }, { userId: 'ana', locationId: 'loc' })
  await rpc.call('staff:lock')
  await assert.rejects(rpc.call('order:getById', [id]), refused('STAFF_LOCKED'))
  await unlock('1111')
  await assert.rejects(rpc.call('user:setPin', [{ userId: 'luis', pin: '9999' }]), refused('FORBIDDEN'))
})

test('a cashier cannot do what needs a manager', async () => {
  await unlock('1111')
  const shift = await openShift()
  const sale = await newSale(shift.id, 1)
  const cancel = [{ orderId: sale.id, status: 'CANCELED', cancelReason: 'se equivocó', cancellerRole: 'ADMIN' }]
  await assert.rejects(rpc.call('order:updateStatus', cancel), refused('VALIDATION'))
  await rpc.call('staff:lock')
  await unlock('2222')
  assert.equal((await rpc.call('order:updateStatus', cancel, order)).status, 'CANCELED')
  assert.equal(stock(), 10)
})

test('five wrong PINs lock the pad for a minute; a role that does not sell stays out', async () => {
  // An hour ago, so the lock is long over for the tests that follow.
  mock.timers.enable({ apis: ['Date'], now: Date.now() - 3_600_000 })
  await assert.rejects(unlock('3333'), refused('VALIDATION', 'ROLE_NOT_ALLOWED'))
  for (let i = 0; i < 4; i++) await assert.rejects(unlock('0000'), refused('VALIDATION', 'INVALID_PIN'))
  await assert.rejects(unlock('0000'), refused('VALIDATION', 'PIN_LOCKED'))
  await assert.rejects(unlock('1111'), refused('VALIDATION', 'PIN_LOCKED'))
  mock.timers.tick(PIN_LOCKOUT_MS)
  assert.equal((await unlock('1111')).user.name, 'Ana')

  mock.timers.tick(STAFF_SESSION_IDLE_MS + 1)
  await assert.rejects(rpc.call('category:getAll'), refused('STAFF_LOCKED'))
  mock.timers.reset()
})

test('the slow PIN check runs once per person, and a changed PIN is noticed', async () => {
  const slow = mock.method(bcrypt, 'compare')
  await unlock('2222')
  await unlock('1111')
  const first = slow.mock.callCount()
  assert.ok(first > 0)
  assert.equal((await unlock('2222')).user.name, 'Luis')
  assert.equal((await unlock('1111')).user.name, 'Ana')
  // Only Eva, who has never unlocked, may still need the slow check.
  const extra = slow.mock.calls.slice(first).map((c) => c.arguments[1])
  const evas = (native.prepare(`SELECT pinHash FROM "user" WHERE id = 'conta'`).get() as { pinHash: string }).pinHash
  assert.ok(extra.every((h) => h === evas))

  native.prepare(`UPDATE "user" SET pinHash = ? WHERE id = 'ana'`).run(hash('4444'))
  await assert.rejects(unlock('1111'), refused('VALIDATION', 'INVALID_PIN'))
  assert.equal((await unlock('4444')).user.name, 'Ana')
  slow.mock.restore()
})

test('a sale left halfway shows up again and stops the shift from closing; an empty one does not', async () => {
  await unlock('1111')
  const shift = await openShift()
  const sale = await newSale(shift.id, 2)
  endStaffSession()
  const { orders } = await rpc.get('/display/pos-state', { schema: posStateSchema })
  assert.deepEqual(heldSales(orders), [])
  assert.deepEqual(heldSales(orders, { unfinished: true }).map((o) => [o.id, o.total, o.itemCount]), [[sale.id, 40, 1]])

  await unlock('1111')
  await assert.rejects(rpc.call('shift:close', [{ shiftId: shift.id, closingCash: 100 }]), refused('VALIDATION'))
  await rpc.call('order:removeItem', [{ id: sale.items[0].id }], order)
  await rpc.call('shift:close', [{ shiftId: shift.id, closingCash: 100 }], { schema: closedShiftSchema })
})

test('a table: its order, the bill, two payments, and the floor is told about each change', async () => {
  await unlock('2222')
  let told = 0
  const stop = onPosChange(() => told++)
  assert.deepEqual((await rpc.call('table:getAll', [{ locationId: 'loc', activeOnly: true }], { schema: list(tableSchema) })).map((t) => t.name), ['Mesa 1'])
  const shift = await openShift()
  const sale = await newSale(shift.id, 2, 't1')
  await rpc.call('order:updateStatus', [{ orderId: sale.id, status: 'IN_PROGRESS' }], order)
  await rpc.call('order:printKitchen', [sale.id])
  assert.equal((await rpc.call('order:requestBill', [{ orderId: sale.id }], order)).status, 'BILLING')
  const { orders } = await rpc.get('/display/pos-state', { schema: posStateSchema })
  assert.deepEqual(orders.map((o) => [o.tableName, o.status]), [['Mesa 1', 'BILLING']])

  await rpc.call('order:addPayment', [{ orderId: sale.id, method: 'CARD', amount: 15 }], order)
  assert.equal((await rpc.call('order:addPayment', [{ orderId: sale.id, method: 'CASH', amount: 25 }], order)).status, 'PAID')
  assert.ok(told > 4)
  const before = told
  stop()
  await newSale(shift.id, 1)
  assert.equal(told, before)
})

test('checking a price opens no order', async () => {
  await unlock('1111')
  const found = await rpc.call('item:checkPrice', [{ query: '750', locationId: 'loc' }], { schema: priceCheckSchema })
  assert.deepEqual(found.results.map((r) => [r.name, r.price]), [['Coca Cola', 20]])
  assert.equal((native.prepare('SELECT COUNT(*) AS n FROM "order"').get() as { n: number }).n, 0)
})

const admin = (id: string, name: string, pin: string | null) =>
  insert('user', { id, name, role: 'ADMIN', email: `${id}@x.mx`, pinHash: pin && hash(pin), businessId: 'b1', locationId: null, isActive: 1 })
const people = () => rpc.call('staff:defaultPinPeople') as Promise<{ id: string }[]>
const pins = () => rpc.call('staffPin:list') as Promise<{ id: string; hasPin: boolean; canSet: boolean; canRemove: boolean }[]>

test('nobody sells with the PIN every administrator starts with: each one says who they are and chooses their own', async () => {
  admin('alex', 'Alex', '0000')
  admin('sam', 'Sam', '0000')
  await assert.rejects(unlock('0000'), refused('VALIDATION', 'PIN_IS_DEFAULT'))
  await assert.rejects(rpc.call('item:getAll', [{}]), refused('STAFF_LOCKED'))
  assert.deepEqual((await people()).map((p) => p.id), ['alex', 'sam'])

  const replace = (userId: string, pin: string) => rpc.call('staff:replaceDefaultPin', [{ userId, pin }], { schema: unlockSchema })
  await assert.rejects(replace('alex', '0000'), refused('VALIDATION', 'PIN_NOT_ALLOWED'))
  await assert.rejects(replace('alex', '2222'), refused('VALIDATION', 'pinAlreadyAssigned'))
  await assert.rejects(replace('luis', '7777'), refused('VALIDATION', 'INVALID_PIN'), 'only for who still has the default one')
  assert.equal((await replace('alex', '4321')).user.name, 'Alex')

  await rpc.call('staff:lock')
  assert.equal((await unlock('4321')).user.id, 'alex')
  assert.deepEqual((await people()).map((p) => p.id), ['sam'])
  // The new PIN reaches the server like one set on the desktop.
  const sent = (native.prepare('SELECT * FROM outbox').all() as object[]).map((row) => JSON.stringify(row))
  assert.ok(sent.some((row) => row.includes('alex') && row.includes('pinHash')))
})

test('managers give the team their PINs; an administrator’s only another administrator', async () => {
  admin('alex', 'Alex', '4321')
  insert('user', { id: 'nora', name: 'Nora', role: 'CASHIER', pinHash: null, businessId: 'b1', locationId: 'loc', isActive: 1 })
  const set = (userId: string, pin: string) => rpc.call('staffPin:set', [{ userId, pin }])
  const remove = (userId: string) => rpc.call('staffPin:remove', [{ userId }])

  await assert.rejects(set('nora', '5555'), refused('STAFF_LOCKED'))
  await unlock('1111')
  await assert.rejects(pins(), refused('VALIDATION', 'FORBIDDEN'))
  await assert.rejects(set('nora', '5555'), refused('VALIDATION', 'FORBIDDEN'))

  await unlock('2222')
  const seen = Object.fromEntries((await pins()).map((p) => [p.id, [p.hasPin, p.canSet, p.canRemove]]))
  assert.deepEqual(seen, { alex: [true, false, false], ana: [true, true, true], conta: [true, true, true], luis: [true, true, false], nora: [false, true, false] })
  await assert.rejects(set('alex', '5555'), refused('VALIDATION', 'FORBIDDEN'))
  await assert.rejects(remove('alex'), refused('VALIDATION', 'FORBIDDEN'))
  await assert.rejects(remove('luis'), refused('VALIDATION', 'FORBIDDEN'))
  await set('nora', '5555')
  assert.equal((await unlock('5555')).user.id, 'nora')
  await unlock('2222')
  await remove('nora')
  await assert.rejects(unlock('5555'), refused('VALIDATION', 'INVALID_PIN'))
  assert.ok(!JSON.stringify(await pins()).includes('$2'), 'a stored PIN never leaves the engine')
})

test('a locked till asks for an administrator, and guessing locks it', async () => {
  admin('alex', 'Alex', '4321')
  const check = (pin: string) => rpc.call('staff:checkAdminPin', [{ pin }])
  await assert.rejects(check('2222'), refused('VALIDATION', 'ADMIN_PIN_REQUIRED'))
  assert.equal(await check('4321'), true)
  await assert.rejects(rpc.call('item:getAll', [{}]), refused('STAFF_LOCKED'), 'it opens no session')
  for (let i = 0; i < 4; i++) await assert.rejects(check('9999'), refused('VALIDATION', 'INVALID_PIN'))
  await assert.rejects(check('9999'), refused('VALIDATION', 'PIN_LOCKED'))
  await assert.rejects(check('4321'), refused('VALIDATION', 'PIN_LOCKED'))

  // Forgotten: with the account's password (checked by the server) that administrator gets a new one, and no one else.
  await assert.rejects(resetForgottenPin('luis', '8888'), /User not found/)
  await resetForgottenPin('alex', '8888')
  assert.equal(await check('8888'), true)
})

test('the default PIN does not let anyone leave either', async () => {
  admin('alex', 'Alex', '0000')
  await assert.rejects(rpc.call('staff:checkAdminPin', [{ pin: '0000' }]), refused('VALIDATION', 'PIN_IS_DEFAULT'))
})

test('the default PIN of someone who cannot sell is refused, not offered a replacement', async () => {
  insert('user', { id: 'new-eva', name: 'Nora', role: 'ACCOUNTER', pinHash: hash('0000'), businessId: 'b1', locationId: 'loc', isActive: 1 })
  await assert.rejects(unlock('0000'), refused('VALIDATION', 'ROLE_NOT_ALLOWED'))
})

test("the phone closes selling when the subscription ends, with the desktop's grace days", () => {
  const day = 24 * 60 * 60 * 1000
  const from = (days: number) => new Date(Date.now() + days * day).toISOString()
  const set = (status: string, expiresIn: number, graceIn: number) => {
    native.exec('DELETE FROM subscription')
    insert('subscription', { id: 's1', businessId: 'b1', userId: 'ana', plan: 'MONTHLY', status, startedAt: at, expiresAt: from(expiresIn), graceUntil: from(graceIn) })
    return engineStatus().subscriptionEnded
  }
  assert.equal(engineStatus().subscriptionEnded, null, 'nothing downloaded yet is not an ended subscription')
  assert.equal(set('ACTIVE', 10, 13), null)
  assert.equal(set('ACTIVE', -1, 2), null)
  assert.equal(set('ACTIVE', -5, -2), 'expired')
  assert.equal(set('CANCELED', 10, 13), 'canceled')
})

function rappiOrder() {
  insert('order', { id: 'r1', businessId: 'b1', locationId: 'loc', userId: 'ana', status: 'PENDING', subtotal: 40, tax: 0, discount: 0, total: 40, deliveryPlatform: 'RAPPI', externalOrderId: '9001', deliveryStatus: 'NEW' })
  insert('order_item', { id: 'r1-a', orderId: 'r1', itemId: 'i1', quantity: 2, unitPrice: 20, subtotal: 40, total: 40, isActive: 1 })
}
const deliveries = () => rpc.call('delivery:orders', [], { schema: list(deliveryOrderSchema) })

test('a new Rappi order shows on a phone main, even locked, and only there', async () => {
  rappiOrder()
  const [waiting] = await deliveries()
  assert.equal(waiting?.externalOrderId, '9001')
  assert.equal(waiting?.deliveryStatus, 'NEW')
  assert.equal(waiting?.items[0]?.name, 'Coca Cola')
  for (const channel of ['delivery:orders', 'delivery:accept', 'delivery:reject', 'delivery:link']) {
    assert.equal(isRemoteChannelAllowed('handheld', channel), false, channel)
  }
})

test('accept, reject and link go to the server, and only with someone unlocked', async () => {
  rappiOrder()
  const asked: Ask[] = []
  server = async (ask) => {
    asked.push(ask)
    const field = /\b(acceptDeliveryOrder|rejectDeliveryOrder|linkDeliveryItem|deliveryItemLinks)\b/.exec(ask.query)![1]!
    return field === 'deliveryItemLinks' ? { [field]: [{ id: 'l1', itemId: 'i1', externalName: 'Coke' }] } : { [field]: { success: true, message: null } }
  }
  await assert.rejects(rpc.call('delivery:accept', ['r1']), (err) => toAppError(err).code === 'STAFF_LOCKED')
  assert.equal(asked.length, 0)

  await unlock('1111')
  await rpc.call('delivery:accept', ['r1'])
  await rpc.call('delivery:reject', [{ orderId: 'r1', reason: 'CLOSED' }])
  await rpc.call('delivery:link', [{ id: 'l1', itemId: 'i1', variationId: null }])
  assert.deepEqual(asked.map((a) => a.variables), [{ orderId: 'r1' }, { orderId: 'r1', reason: 'CLOSED' }, { id: 'l1', itemId: 'i1', variationId: null }])

  server = async () => ({ acceptDeliveryOrder: { success: false, message: 'This order was already canceled' } })
  await assert.rejects(rpc.call('delivery:accept', ['r1']), refused('VALIDATION', 'This order was already canceled'))
})

test('tells which orders the platform canceled, not the ones someone here did', async () => {
  rappiOrder()
  native.exec(`UPDATE "order" SET status = 'CANCELED' WHERE id = 'r1'`)
  assert.deepEqual(await deliveries(), [])
  assert.deepEqual(await rpc.call('delivery:canceled', [['r1']]), ['9001'])
  native.exec(`UPDATE "order" SET canceledById = 'ana' WHERE id = 'r1'`)
  assert.deepEqual(await rpc.call('delivery:canceled', [['r1']]), [])
})
