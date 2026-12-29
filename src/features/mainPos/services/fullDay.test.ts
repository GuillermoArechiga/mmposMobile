/// <reference types="node" />
/**
 * A whole business day on a phone or tablet main, with everything at once: linked devices, printers that fail, no
 * internet, the app closed in the middle, and the server at the end. Each part has its own tests; this is that they
 * hold together: no sale lost or doubled, and stock, drawer and server that agree.
 */
import type { AppError } from '../../../shared/api/errors.ts'
import { after, before, beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import net from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import bcrypt from 'bcryptjs'
import { bindDevice, closeEngine, engineStatus, openEngine, syncAll, type EngineRequest, type LanConnection } from '../../../engine/engine.js'
import { linkedDevices, startHosting } from '../../../engine/hosting.js'
import { SyncServerUnavailableError } from '../../../engine/platform/restClient.js'
import { callPos, printProblems, retryPrints } from '../../../engine/pos.js'
import { fetchMainHealth, pairWithMain, type PairingKind } from '../../../shared/lan/pairing.ts'
import { createRpcClient } from '../../../shared/lan/rpcClient.ts'
import { orderSchema, unlockSchema, type Order } from '../../pos/schemas.ts'
import { closedShiftSchema, shiftSummarySchema } from '../schemas.ts'

const at = '2026-12-01T10:00:00.000Z'
const START_STOCK = 1000
const PRICE = 20
const row = (id: string, more: object) => ({ id, version: 1, isActive: true, deletedAt: null, createdAt: at, updatedAt: at, ...more })
const person = (id: string, role: string, pin: string) => row(id, { name: id, role, pinHash: bcrypt.hashSync(pin, 4), businessId: 'b1', locationId: 'loc' })

type Upload = { id: string; table: string; payload: Record<string, unknown> & { id: string } }
const cloud = { online: true, uploads: [] as Upload[], tables: {} as Record<string, object[]> }
async function restRequest({ path, body }: EngineRequest): Promise<unknown> {
  if (!cloud.online) throw new SyncServerUnavailableError('offline')
  if (path === '/sync/upload') {
    const sent = (body as { transactions: Upload[] }).transactions
    cloud.uploads.push(...sent)
    return { success: true, processedIds: sent.map((t) => t.id), errors: [] }
  }
  const query = new URLSearchParams(path.split('?')[1])
  const table = query.get('table')!
  const since = query.get('since')
  const rows = (cloud.tables[table] ?? []).filter((r) => !since || (r as { updatedAt: string }).updatedAt > since)
  return { success: true, data: { [table]: rows }, serverTime: new Date().toISOString() }
}

const printer = { on: true, printed: [] as string[] }
const dir = mkdtempSync(join(tmpdir(), 'mmpos-day-'))
let file = ''
let port = 0
let native: DatabaseSync | null = null

function listen({ onConnection, onFailed }: { port: number; onConnection: (c: LanConnection) => void; onFailed: (reason: string) => void }) {
  const open = new Set<net.Socket>()
  const server = net.createServer((socket) => {
    open.add(socket)
    const connection: LanConnection = { localAddress: '127.0.0.1', write: (bytes) => void socket.write(bytes), close: () => socket.end(), onData: () => {}, onClose: () => {} }
    onConnection(connection)
    socket.on('data', (data) => connection.onData(new Uint8Array(Buffer.from(data))))
    socket.on('error', () => {})
    socket.on('close', () => {
      open.delete(socket)
      connection.onClose()
    })
  })
  server.on('error', (err) => onFailed(err.message))
  server.listen(port, '127.0.0.1')
  return () => {
    server.close()
    open.forEach((socket) => socket.destroy())
  }
}

/** Opens the app on the same database file, as after closing it. */
async function openApp() {
  closeEngine()
  native?.close()
  const sqlite = (native = new DatabaseSync(file))
  type Bind = Parameters<ReturnType<DatabaseSync['prepare']>['run']>
  const bind = (params: unknown) => params as unknown as Bind
  openEngine({
    deviceIdentifier: 'dev-1',
    sqlite: {
      exec: (sql) => sqlite.exec(sql),
      run: (sql, params) => ({ changes: Number(sqlite.prepare(sql).run(...bind(params)).changes) }),
      get: (sql, params) => sqlite.prepare(sql).get(...bind(params)),
      all: (sql, params) => sqlite.prepare(sql).all(...bind(params))
    },
    randomUUID,
    randomBytes: (n) => randomBytes(n),
    sha256: async (text) => createHash('sha256').update(text).digest('hex'),
    restRequest,
    graphql: async () => {
      throw new Error('offline')
    },
    listen,
    sendToPrinter: async ({ bytes }) => {
      if (!printer.on) throw new Error('PRINTER_UNREACHABLE')
      printer.printed.push(Buffer.from(bytes).toString('latin1'))
    }
  })
  startHosting({ port })
  // The phones ask again until it answers.
  for (let tries = 0; ; tries++) {
    try {
      return void (await fetchMainHealth(`http://127.0.0.1:${port}`))
    } catch (err) {
      if (tries === 20) throw err
      await new Promise((resolve) => setTimeout(resolve, 50))
    }
  }
}

const console_ = { log: console.log, info: console.info, warn: console.warn, error: console.error }
before(async () => {
  console.log = console.info = console.warn = console.error = () => {}
  const free = net.createServer()
  await new Promise<void>((resolve) => free.listen(0, '127.0.0.1', resolve))
  port = (free.address() as net.AddressInfo).port
  await new Promise((resolve) => free.close(resolve))
})
beforeEach(async () => {
  file = join(dir, `${randomUUID()}.db`)
  Object.assign(printer, { on: true, printed: [] })
  Object.assign(cloud, {
    online: true,
    uploads: [],
    tables: {
      business: [row('b1', { name: 'Fonda', language: 'es', currency: 'MXN' })],
      location: [row('loc', { name: 'Centro', code: 'C1' })],
      device: [row('dev-1', { deviceIdentifier: 'dev-1', businessId: 'b1', locationId: 'loc', name: 'iPad', type: 'POS', posType: 'RESTAURANT' })],
      user: [person('ana', 'WAITER', '1111'), person('beto', 'WAITER', '2222'), person('luis', 'MANAGER', '9999')],
      category: [row('c1', { name: 'Comida' })],
      item: [row('taco', { name: 'Taco', price: String(PRICE), cost: '8', categoryId: 'c1', trackInventory: true, productType: 'SINGLE', inventoryMode: 'ITEM', locationIds: [], variations: [], modifiers: [], recipes: [] })],
      inventoryItem: [row('inv1', { locationId: 'loc', itemId: 'taco', variationId: null, quantity: String(START_STOCK) })],
      inventoryMovement: [row('m1', { locationId: 'loc', itemId: 'taco', variationId: null, type: 'RESTOCK', quantity: String(START_STOCK) })],
      restaurantTable: [1, 2, 3, 4, 5, 6].map((n) => row(`t${n}`, { name: `Mesa ${n}`, locationId: 'loc' }))
    }
  })
  await openApp()
  assert.deepEqual(await syncAll(), [])
  await bindDevice({ businessId: 'b1', locationId: 'loc', posType: 'RESTAURANT' })
  await callPos('staff:unlock', [{ pin: '9999' }])
})
after(() => {
  Object.assign(console, console_)
  closeEngine()
  native?.close()
  rmSync(dir, { recursive: true, force: true })
})

const order = { schema: orderSchema }
const count = (sql: string) => Number((native!.prepare(sql).get() as { n: number | null }).n)
const stock = () => count(`SELECT quantity AS n FROM inventory_item`)

async function link(wants: PairingKind, name: string) {
  const { pin } = (await callPos('linked:newPin')) as { pin: string }
  const url = `http://127.0.0.1:${port}`
  const { token } = await pairWithMain({ url, pin, deviceId: name, deviceName: name, wants })
  let session: string | null = null
  const rpc = createRpcClient({ getLink: async () => ({ url, token }), onUnlinked: () => {}, getStaffSession: () => session })
  const unlock = async (staffPin: string) => {
    session = (await rpc.call('staff:unlock', [{ pin: staffPin }], { schema: unlockSchema })).session
  }
  return { rpc, unlock }
}
type Phone = Awaited<ReturnType<typeof link>>

async function serve(phone: Phone, shiftId: string, tableId: string, lines: number): Promise<Order> {
  const { id } = await phone.rpc.call('order:create', [{ locationId: 'loc', shiftId, tableId }], order)
  for (let i = 0; i < lines; i++) await phone.rpc.call('order:addItem', [{ orderId: id, itemId: 'taco', variationId: null, unitPrice: PRICE, quantity: 1, modifiers: [] }], order)
  await phone.rpc.call('order:updateStatus', [{ orderId: id, status: 'IN_PROGRESS' }], order)
  await phone.rpc.call('order:printKitchen', [id])
  return phone.rpc.call('order:getById', [id], order)
}
const refusedWith = (reason: RegExp) => (err: unknown) => reason.test((err as AppError).serverMessage ?? '')
const charge = (phone: Phone, sale: Order, method = 'CASH') => phone.rpc.call('order:addPayment', [{ orderId: sale.id, method, amount: sale.total }], order)
const setPrinters = async () => {
  for (const type of ['receipt', 'kitchen']) await callPos('printer:save', [{ name: type, type, address: '10.0.0.9', port: 9100, paperWidth: 80 }])
}

test('a day without internet, with two linked phones, a printer that fails and the app closed halfway', async () => {
  await setPrinters()
  const shift = (await callPos('shift:open', [{ locationId: 'loc', openingCash: 500 }])) as { id: string }
  const [ana, beto] = [await link('handheld', 'Tel Ana'), await link('handheld', 'Tel Beto')]
  await ana.unlock('1111')
  await beto.unlock('2222')

  // The internet goes away; both serve tables at the same time.
  cloud.online = false
  const [one, two] = await Promise.all([serve(ana, shift.id, 't1', 3), serve(beto, shift.id, 't2', 2)])
  assert.deepEqual([one.total, two.total], [60, 40])
  assert.equal(printer.printed.length, 2)
  await assert.rejects(syncAll(), { message: 'SYNC_SERVER_UNAVAILABLE' })

  // The kitchen printer runs out of paper: the order stands, and prints once when it is back.
  printer.on = false
  const three = await serve(ana, shift.id, 't3', 1)
  assert.deepEqual(printProblems(), ['kitchen'])
  printer.on = true
  await retryPrints()
  await retryPrints()
  assert.deepEqual([printProblems(), printer.printed.length], [[], 3])

  assert.equal((await charge(ana, one)).status, 'PAID')

  // The app closes with two tables open: the phones are still linked and the orders still there.
  await openApp()
  assert.deepEqual(linkedDevices().map((d) => d.deviceName), ['Tel Ana', 'Tel Beto'])
  await beto.unlock('2222')
  assert.equal((await charge(beto, two, 'CARD')).status, 'PAID')
  assert.equal((await charge(beto, three)).status, 'PAID')
  // Tapping twice does not take the money twice.
  await assert.rejects(charge(beto, three), refusedWith(/already paid/))
  assert.equal(count(`SELECT SUM(amount) AS n FROM order_payment WHERE deletedAt IS NULL`), 120)

  await callPos('staff:unlock', [{ pin: '9999' }])
  await callPos('shiftExpense:add', [{ shiftId: shift.id, amount: 30, note: 'Hielo' }])
  const summary = shiftSummarySchema.parse(await callPos('shift:summary'))
  assert.deepEqual([summary.totals.cash, summary.totals.total, summary.totals.paidOrderCount, summary.pendingOrders], [80, 120, 3, 0])
  const closed = closedShiftSchema.parse(await callPos('shift:close', [{ shiftId: shift.id, closingCash: 550 }]))
  assert.equal(closed.cashSession.expectedCash, 500 + 80 - 30)
  await callPos('shift:printClose', [{ shiftId: shift.id }])
  assert.equal(stock(), START_STOCK - 6)

  // The internet is back: everything goes up once, in an order the server can take.
  assert.ok(engineStatus().pending > 0)
  cloud.online = true
  assert.deepEqual(await syncAll(), [])
  assert.deepEqual([engineStatus().pending, engineStatus().blocked], [0, 0])
  const sent = (table: string) => cloud.uploads.filter((u) => u.table === table)
  const orders = new Map(sent('order').map((u) => [u.payload.id, u.payload]))
  assert.deepEqual([one, two, three].map((o) => [orders.get(o.id)?.status, Number(orders.get(o.id)?.total)]), [['PAID', 60], ['PAID', 40], ['PAID', 20]])
  assert.deepEqual([one, two, three].map((o) => orders.get(o.id)?.userId), ['ana', 'beto', 'ana'])
  const moved = new Map(sent('inventoryMovement').map((u) => [u.payload.id, Number(u.payload.quantity)]))
  assert.equal([...moved.values()].reduce((sum, quantity) => sum + quantity, 0), -6)
  assert.ok(cloud.uploads.findIndex((u) => u.table === 'shift') < cloud.uploads.findIndex((u) => u.table === 'order'))
  const total = cloud.uploads.length
  await syncAll()
  assert.equal(cloud.uploads.length, total)
})

test('six phones selling at once: every sale is complete, and stock and drawer add up', async () => {
  const shift = (await callPos('shift:open', [{ locationId: 'loc', openingCash: 0 }])) as { id: string }
  const phones: Phone[] = []
  for (let i = 1; i <= 6; i++) {
    const phone = await link('handheld', `Tel ${i}`)
    await phone.unlock(i % 2 ? '1111' : '2222')
    phones.push(phone)
  }
  const ROUNDS = 8
  const LINES = 3
  const started = Date.now()
  await Promise.all(
    phones.map(async (phone, i) => {
      for (let round = 0; round < ROUNDS; round++) {
        const sale = await serve(phone, shift.id, `t${i + 1}`, LINES)
        assert.equal(sale.total, LINES * PRICE)
        assert.equal((await charge(phone, sale)).status, 'PAID')
      }
    })
  )
  const sales = phones.length * ROUNDS
  assert.equal(stock(), START_STOCK - sales * LINES)
  const summary = shiftSummarySchema.parse(await callPos('shift:summary'))
  assert.deepEqual([summary.totals.paidOrderCount, summary.totals.cash, summary.pendingOrders], [sales, sales * LINES * PRICE, 0])
  assert.ok(Date.now() - started < 30_000)
  assert.deepEqual(await syncAll(), [])
  assert.equal(new Set(cloud.uploads.filter((u) => u.table === 'order').map((u) => u.payload.id)).size, sales)
})

test('a phone changes stock while another sells, and syncing in between loses neither', async () => {
  const shift = (await callPos('shift:open', [{ locationId: 'loc', openingCash: 0 }])) as { id: string }
  const seller = await link('handheld', 'Caja 2')
  const counter = await link('inventory', 'Almacén')
  await seller.unlock('1111')
  await counter.unlock('9999')
  const restock = () => counter.rpc.call('inventory:quickSave', [{ itemId: 'taco', variationId: null, mode: 'add', quantity: 10, cost: null, reason: null }])
  await Promise.all([serve(seller, shift.id, 't1', 4), restock(), syncAll(), restock()])
  assert.equal(stock(), START_STOCK - 4 + 20)
  assert.deepEqual(await syncAll(), [])
  assert.equal(stock(), START_STOCK - 4 + 20)
  const moved = new Map(cloud.uploads.filter((u) => u.table === 'inventoryMovement').map((u) => [u.payload.id, Number(u.payload.quantity)]))
  assert.equal([...moved.values()].reduce((sum, quantity) => sum + quantity, 0), 16)
})

test('a sale canceled on one device cannot be charged on another', async () => {
  const shift = (await callPos('shift:open', [{ locationId: 'loc', openingCash: 0 }])) as { id: string }
  const phone = await link('handheld', 'Tel')
  await phone.unlock('1111')
  const sale = await serve(phone, shift.id, 't1', 2)
  await callPos('order:updateStatus', [{ orderId: sale.id, status: 'CANCELED', cancelReason: 'se equivocó' }])
  await assert.rejects(charge(phone, sale), refusedWith(/was canceled/))
  await assert.rejects(phone.rpc.call('order:updateStatus', [{ orderId: sale.id, status: 'IN_PROGRESS' }], order), refusedWith(/was canceled/))
  const seen = (await callPos('order:getById', [sale.id])) as { status: string; payments: unknown[] }
  assert.deepEqual([seen.status, seen.payments], ['CANCELED', []])
})
