/// <reference types="node" />
/** The copied desktop engine, for real, on a real SQLite file, against a small stand-in for the server's /sync. */
import { after, beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { bindDevice, clearForResync, closeEngine, engineStatus, HISTORY_DAYS, openEngine, orders, shifts, syncAll, uploadPending, type EngineRequest, type EngineSqlite } from './engine.js'
import { SyncServerUnavailableError } from './platform/restClient.js'

const at = '2026-12-01T10:00:00.000Z'
const row = (id: string, more: object) => ({ id, version: 1, isActive: true, deletedAt: null, createdAt: at, updatedAt: at, ...more })
type Upload = { id: string; table: string; action: string; payload: Record<string, unknown> & { id: string } }

function fakeServer() {
  const tables: Record<string, object[]> = {
    business: [row('b1', { name: 'Tienda', language: 'es', currency: 'MXN' })],
    location: [row('loc', { name: 'Centro', code: 'C1' })],
    device: [row('dev-1', { deviceIdentifier: 'dev-1', businessId: 'b1', locationId: 'loc', name: 'iPad', type: 'POS', posType: 'RETAIL' }), row('other', { deviceIdentifier: 'mac', businessId: 'b1', locationId: 'loc2', name: 'Mac', type: 'POS', posType: 'RETAIL' })],
    user: [row('u1', { name: 'Ana', role: 'CASHIER', pinHash: 'hash', businessId: 'b1', locationId: 'loc', email: 'ana@example.com' })],
    category: [row('c1', { name: 'Bebidas' })],
    item: [row('i1', { name: 'Coca Cola', price: '20.00', cost: '12', categoryId: 'c1', trackInventory: true, productType: 'SINGLE', inventoryMode: 'ITEM', locationIds: [], variations: [], modifiers: [], recipes: [] })],
    inventoryItem: [row('inv1', { locationId: 'loc', itemId: 'i1', variationId: null, quantity: '10' })],
    inventoryMovement: [row('m1', { locationId: 'loc', itemId: 'i1', variationId: null, type: 'RESTOCK', quantity: '10' })]
  }
  const server = {
    tables,
    online: true,
    refuse: null as string | null,
    uploads: [] as Upload[],
    since: {} as Record<string, string | null>,
    async restRequest({ path, body }: EngineRequest): Promise<unknown> {
      if (!server.online) throw new SyncServerUnavailableError('offline')
      if (server.refuse) throw new Error(server.refuse)
      if (path === '/sync/upload') {
        const sent = (body as { transactions: Upload[] }).transactions
        server.uploads.push(...sent)
        return { success: true, processedIds: sent.map((t) => t.id), errors: [] }
      }
      const query = new URLSearchParams(path.split('?')[1])
      const table = query.get('table')!
      const since = query.get('since')
      if (!(table in server.since)) server.since[table] = since
      const rows = (tables[table] ?? []).filter((r) => !since || (r as { updatedAt: string }).updatedAt > since)
      return { success: true, data: { [table]: rows }, serverTime: new Date().toISOString() }
    }
  }
  return server
}

const dir = mkdtempSync(join(tmpdir(), 'mmpos-engine-'))
let file: string
let native: DatabaseSync | null = null
let server: ReturnType<typeof fakeServer>

function open() {
  native?.close()
  const sqlite = (native = new DatabaseSync(file))
  type Bind = Parameters<ReturnType<DatabaseSync['prepare']>['run']>
  const list = (params: unknown) => params as unknown as Bind
  const connection: EngineSqlite = {
    exec: (sql) => sqlite.exec(sql),
    run: (sql, params) => ({ changes: Number(sqlite.prepare(sql).run(...list(params)).changes) }),
    get: (sql, params) => sqlite.prepare(sql).get(...list(params)),
    all: (sql, params) => sqlite.prepare(sql).all(...list(params))
  }
  openEngine({ graphql: async () => null, listen: () => () => {}, sendToPrinter: async () => {}, deviceIdentifier: 'dev-1', sqlite: connection, randomUUID, randomBytes: (n) => randomBytes(n), sha256: async (text) => createHash('sha256').update(text).digest('hex'), restRequest: (input) => server.restRequest(input) })
}
const one = (sql: string) => ({ ...native!.prepare(sql).get() }) as Record<string, unknown>

const quiet = { log: console.log, warn: console.warn, error: console.error }
beforeEach(() => {
  // The engine logs each step for the desktop's log file.
  console.log = console.warn = console.error = () => {}
  file = join(dir, `${randomUUID()}.db`)
  server = fakeServer()
  open()
})
after(() => {
  Object.assign(console, quiet)
  closeEngine()
  native?.close()
  rmSync(dir, { recursive: true, force: true })
})

async function firstDownload() {
  assert.deepEqual(await syncAll(), [])
  await bindDevice({ businessId: 'b1', locationId: 'loc', posType: 'RETAIL' })
}
async function sell(quantity: number) {
  const shift = await shifts.openShift({ locationId: 'loc', userId: 'u1', openingCash: 100 })
  const order = await orders.createOrder({ locationId: 'loc', shiftId: shift.id, userId: 'u1', tableId: null })
  await orders.addItem({ orderId: order.id, itemId: 'i1', variationId: null, unitPrice: 20, quantity, modifiers: [], userId: 'u1' })
  await orders.addPayment({ orderId: order.id, method: 'CASH', amount: 20 * quantity, userId: 'u1' })
  return { shift, order: await orders.getById(order.id) }
}

test('the first download brings what selling needs, and only recent order history', async () => {
  assert.equal(engineStatus().downloaded, false)
  await firstDownload()
  const { downloaded, pending, items, staff } = engineStatus()
  assert.deepEqual({ downloaded, pending, items, staff }, { downloaded: true, pending: 0, items: 1, staff: 1 })
  assert.deepEqual(one('SELECT id, locationId, posType FROM device'), { id: 'dev-1', locationId: 'loc', posType: 'RETAIL' })

  const age = (Date.now() - Date.parse(server.since.order!)) / 86_400_000
  assert.ok(Math.abs(age - HISTORY_DAYS) < 0.01)
  // A stock count is the sum of its movements: those must come down whole.
  assert.equal(server.since.inventoryMovement, null)
})

test('a download cut halfway is not taken as complete, and the next one finishes it', async () => {
  const answer = server.restRequest
  server.restRequest = async (input) => {
    if (input.path.includes('table=item')) server.online = false
    return answer(input)
  }
  await assert.rejects(syncAll(), { message: 'SYNC_SERVER_UNAVAILABLE' })
  assert.equal(engineStatus().downloaded, false)
  server.restRequest = answer
  server.online = true
  await firstDownload()
  assert.equal(engineStatus().items, 1)
})

test('a sale without internet is charged, takes its stock and survives closing the app', async () => {
  await firstDownload()
  server.online = false
  const { order } = await sell(3)
  assert.equal(order.status, 'PAID')
  assert.equal(Number(order.total), 60)
  await assert.rejects(syncAll(), { message: 'SYNC_SERVER_UNAVAILABLE' })

  open()
  assert.equal((await orders.getById(order.id)).status, 'PAID')
  assert.equal(Number(one('SELECT quantity FROM inventory_item').quantity), 7)
  assert.equal(engineStatus().downloaded, true)
  assert.ok(engineStatus().pending > 0)
  assert.equal(await uploadPending(), engineStatus().pending)
})

test('a total with fractions of a cent closes once what can be paid is paid, and not a cent before', async () => {
  await firstDownload()
  const shift = await shifts.openShift({ locationId: 'loc', userId: 'u1', openingCash: 100 })
  const order = await orders.createOrder({ locationId: 'loc', shiftId: shift.id, userId: 'u1', tableId: null })
  // 19.90 + 16% of tax
  await orders.addItem({ orderId: order.id, itemId: 'i1', variationId: null, unitPrice: 23.084, quantity: 1, modifiers: [], userId: 'u1' })
  const pay = async (amount: number) => (await orders.addPayment({ orderId: order.id, method: 'CASH', amount, userId: 'u1' })).status
  assert.notEqual(await pay(23.07), 'PAID')
  assert.equal(await pay(0.01), 'PAID')
})

test('back online everything is sent once, the shift before its orders, and stock does not move again', async () => {
  await firstDownload()
  server.online = false
  const { shift, order } = await sell(3)
  server.online = true
  assert.deepEqual(await syncAll(), [])
  assert.equal(engineStatus().pending, 0)

  const position = (table: string, id: string) => server.uploads.findIndex((u) => u.table === table && u.payload.id === id)
  assert.ok(position('shift', shift.id) >= 0)
  assert.ok(position('shift', shift.id) < position('order', order.id))
  const sale = server.uploads.filter((u) => u.table === 'inventoryMovement')
  assert.deepEqual(sale.map((u) => Number(u.payload.quantity)), [-3])

  const sent = server.uploads.length
  await syncAll()
  assert.equal(server.uploads.length, sent)
  assert.equal(Number(one('SELECT quantity FROM inventory_item').quantity), 7)
})

test('an expired session, a lapsed subscription or an old app stops the pass and loses nothing', async () => {
  await firstDownload()
  await sell(1)
  const { pending } = engineStatus()
  for (const reason of ['SESSION_EXPIRED', 'SUBSCRIPTION_REQUIRED', 'APP_UPDATE_REQUIRED']) {
    server.refuse = reason
    await assert.rejects(syncAll(), { message: reason })
    assert.equal(engineStatus().pending, pending)
  }
})

test('reopening a synced database changes nothing and queues nothing', async () => {
  await firstDownload()
  await sell(2)
  await syncAll()
  open()
  open()
  assert.equal(engineStatus().pending, 0)
  assert.equal(Number(one('SELECT quantity FROM inventory_item').quantity), 8)
  assert.deepEqual(one('SELECT COUNT(*) AS n FROM device'), { n: 1 })
})

test('the shift closes with the cash the desktop would expect', async () => {
  await firstDownload()
  const { shift } = await sell(2)
  await shifts.closeShift({ shiftId: shift.id, userId: 'u1', closingCash: 140 })
  const session = one('SELECT expectedCash, difference FROM shift_cash_session')
  assert.deepEqual([Number(session.expectedCash), Number(session.difference)], [140, 0])
})

test('a shift left open comes back open after logging out, with its opening cash and its sales', async () => {
  await firstDownload()
  const { shift, order } = await sell(2)
  await syncAll()
  assert.equal(engineStatus().pending, 0)

  // Another sign-in: an empty database, and the server with the last it was sent of each row.
  for (const table of ['shift', 'order']) {
    const last = new Map(server.uploads.filter((u) => u.table === table).map((u) => [u.payload.id, u.payload]))
    server.tables[table] = [...last.values()]
  }
  file = join(dir, `${randomUUID()}.db`)
  open()
  await firstDownload()

  const back = await shifts.getActive({ locationId: 'loc' })
  assert.equal(back?.id, shift.id)
  assert.equal((await orders.getById(order.id)).status, 'PAID')
  await shifts.closeShift({ shiftId: shift.id, userId: 'u1', closingCash: 140 })
  const session = one('SELECT openingCash, expectedCash, difference FROM shift_cash_session')
  assert.deepEqual([Number(session.openingCash), Number(session.expectedCash), Number(session.difference)], [100, 140, 0])
})

test('downloading everything again clears nothing until all is sent and the server answers', async () => {
  await firstDownload()
  server.online = false
  const { order } = await sell(1)
  assert.ok((await clearForResync()) > 0)
  server.online = true
  await syncAll()
  server.online = false
  await assert.rejects(clearForResync(), { message: 'SYNC_SERVER_UNAVAILABLE' })
  assert.deepEqual([engineStatus().downloaded, engineStatus().items], [true, 1])
  assert.equal((await orders.getById(order.id)).status, 'PAID')

  server.online = true
  server.since = {}
  assert.equal(await clearForResync(), 0)
  assert.deepEqual([engineStatus().downloaded, engineStatus().items], [false, 0])
  // The PINs are only on this device: the staff stays.
  assert.equal(engineStatus().staff, 1)
  await firstDownload()
  assert.equal(engineStatus().items, 1)
  assert.ok(Math.abs((Date.now() - Date.parse(server.since.order!)) / 86_400_000 - HISTORY_DAYS) < 0.01)
})
