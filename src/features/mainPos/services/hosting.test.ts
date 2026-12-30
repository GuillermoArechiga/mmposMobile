/// <reference types="node" />
/** Other devices linked to this main: the phone app's own clients, over real sockets, against the real engine. */
import { after, before, beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash, randomBytes, randomUUID } from 'node:crypto'
import net from 'node:net'
import { DatabaseSync } from 'node:sqlite'
import bcrypt from 'bcryptjs'
import { z } from 'zod'
import { closeEngine, openEngine, type PhotoFiles, type PhotoServer } from '../../../engine/engine.js'
import { isPairingPinWaiting, linkedDevices, MAX_WRONG_PAIRINGS, showToCustomer, startHosting, stopHosting } from '../../../engine/hosting.js'
import { callPos } from '../../../engine/pos.js'
import { invoke } from '../../../engine/platform/electron.js'
import { STATION_REMOTE_CHANNELS } from '../../../engine/desktop/main/lib/stationChannels.js'
import { toAppError } from '../../../shared/api/errors.ts'
import { probeMain } from '../../../shared/lan/discovery.ts'
import { fetchMainHealth, pairWithMain, requestRole, type PairingKind } from '../../../shared/lan/pairing.ts'
import { relocateMain } from '../../../shared/lan/relocate.ts'
import { createRpcClient } from '../../../shared/lan/rpcClient.ts'
import { customerAnswerSchema } from '../../display/schemas.ts'
import { contextSchema, orderSchema, personSchema, posStateSchema, shiftSchema, unlockSchema } from '../../pos/schemas.ts'
import { createListen, type LanServerNative } from './lanServer.ts'

const at = '2026-12-01T10:00:00.000Z'
let native: DatabaseSync
let port = 0
let url = ''
let tickets = 0
const photos = new Map<string, Uint8Array>()

/** The native module (modules/lan-server), on Node's sockets. */
function fakeNative(): LanServerNative {
  const listeners = new Map<string, (event: never) => void>()
  const tell = (name: string, event: object) => listeners.get(name)?.(event as never)
  const open = new Map<number, net.Socket>()
  let server: net.Server | null = null
  let lastId = 0
  return {
    addListener(name, listener) {
      listeners.set(name, listener)
      return { remove: () => void listeners.delete(name) }
    },
    start(at) {
      server = net.createServer((socket) => {
        const id = ++lastId
        open.set(id, socket)
        tell('connected', { id, localAddress: socket.localAddress })
        // In small pieces: a request may arrive cut anywhere.
        socket.on('data', (data) => {
          for (let i = 0; i < data.length; i += 7) tell('received', { id, base64: Buffer.from(data).subarray(i, i + 7).toString('base64') })
        })
        socket.on('error', () => {})
        socket.on('close', () => {
          if (open.delete(id)) tell('closed', { id })
        })
      })
      server.on('error', (err) => tell('failed', { reason: err.message }))
      server.listen(at, '127.0.0.1')
    },
    stop() {
      server?.close()
      open.forEach((socket) => socket.destroy())
      open.clear()
    },
    write: (id, bytes) => void open.get(id)?.write(bytes),
    close: (id) => void open.get(id)?.end(),
    qrCode: () => null
  }
}

function insert(table: string, row: Record<string, string | number | null>) {
  const known = new Set(native.prepare(`PRAGMA table_info("${table}")`).all().map((c) => (c as { name: string }).name))
  const full = Object.fromEntries(Object.entries({ createdAt: at, updatedAt: at, version: 1, ...row }).filter(([k]) => known.has(k)))
  const names = Object.keys(full)
  native.prepare(`INSERT INTO "${table}" (${names.map((n) => `"${n}"`).join(', ')}) VALUES (${names.map(() => '?').join(', ')})`).run(...Object.values(full))
}

const console_ = { log: console.log, info: console.info, warn: console.warn, error: console.error }
before(async () => {
  console.log = console.info = console.warn = console.error = () => {}
  const free = net.createServer()
  await new Promise<void>((resolve) => free.listen(0, '127.0.0.1', resolve))
  port = (free.address() as net.AddressInfo).port
  await new Promise((resolve) => free.close(resolve))
  url = `http://127.0.0.1:${port}`
})
beforeEach(async () => {
  closeEngine()
  native?.close()
  native = new DatabaseSync(':memory:')
  tickets = 0
  photos.clear()
  type Bind = Parameters<ReturnType<DatabaseSync['prepare']>['run']>
  const bind = (params: unknown) => params as unknown as Bind
  const offline = async () => {
    throw new Error('offline')
  }
  openEngine({
    deviceIdentifier: 'main-1',
    sqlite: {
      exec: (sql) => native.exec(sql),
      run: (sql, params) => ({ changes: Number(native.prepare(sql).run(...bind(params)).changes) }),
      get: (sql, params) => native.prepare(sql).get(...bind(params)),
      all: (sql, params) => native.prepare(sql).all(...bind(params))
    },
    randomUUID,
    randomBytes: (n) => randomBytes(n),
    sha256: async (text) => createHash('sha256').update(text).digest('hex'),
    restRequest: offline,
    graphql: offline,
    listen: createListen(fakeNative()),
    sendToPrinter: async () => void tickets++,
    photos: { files: { read: async (name: string) => photos.get(name) ?? null } as PhotoFiles, server: { download: offline } as unknown as PhotoServer }
  })
  insert('business', { id: 'b1', name: 'Peña Café', currency: 'MXN', language: 'es', isActive: 1 })
  insert('location', { id: 'loc', name: 'Centro', code: 'C1', isActive: 1 })
  native.exec(`UPDATE device SET businessId = 'b1', locationId = 'loc', posType = 'RESTAURANT', name = 'iPad caja'`)
  const person = (id: string, name: string, role: string, pin: string) => insert('user', { id, name, role, pinHash: bcrypt.hashSync(pin, 4), businessId: 'b1', locationId: 'loc', isActive: 1 })
  person('ana', 'Ana', 'WAITER', '1111')
  person('luis', 'Luis', 'MANAGER', '2222')
  person('carla', 'Carla', 'CHEF', '3333')
  insert('category', { id: 'c1', name: 'Comida', isActive: 1 })
  insert('item', { id: 'i1', name: 'Jalapeño relleno', price: 20, categoryId: 'c1', trackInventory: 1, productType: 'SINGLE', inventoryMode: 'ITEM', isActive: 1 })
  insert('inventory_item', { id: 'inv1', locationId: 'loc', itemId: 'i1', quantity: 10 })
  insert('inventory_movement', { id: 'm1', locationId: 'loc', itemId: 'i1', type: 'RESTOCK', quantity: 10 })
  insert('restaurant_table', { id: 't1', name: 'Mesa 1', locationId: 'loc', isActive: 1 })
  startHosting({ port })
  await callPos('staff:unlock', [{ pin: '2222' }])
})
after(() => {
  Object.assign(console, console_)
  closeEngine()
  native.close()
})

const newPin = async () => ((await callPos('linked:newPin')) as { pin: string }).pin
async function link(wants: PairingKind, deviceId: string = wants) {
  const { token } = await pairWithMain({ url, pin: await newPin(), deviceId, deviceName: `Celular ${wants}`, wants })
  let session: string | null = null
  let unlinked = 0
  const rpc = createRpcClient({ getLink: async () => ({ url, token }), onUnlinked: () => void unlinked++, getStaffSession: () => session })
  return {
    token,
    rpc,
    unlinked: () => unlinked,
    unlock: async (pin: string) => {
      const answer = await rpc.call('staff:unlock', [{ pin }], { schema: unlockSchema })
      session = answer.session
      return answer.user
    }
  }
}
const code = (expected: string) => (err: unknown) => {
  assert.equal(toAppError(err).code, expected)
  return true
}
/** The live channel, as the app opens it: `next()` waits for the main to say "ask again". */
function live(token: string, type: string) {
  const Ctor = WebSocket as unknown as new (url: string, options: { headers: Record<string, string> }) => WebSocket
  const socket = new Ctor(`${url.replace('http', 'ws')}/ws`, { headers: { 'x-local-token': token, 'x-display-type': type } })
  let got = 0
  const waiting: (() => void)[] = []
  socket.onmessage = (event) => {
    assert.deepEqual(JSON.parse(String(event.data)), { type: 'refetch' })
    got++
    waiting.splice(0).forEach((go) => go())
  }
  return {
    socket,
    opened: new Promise<void>((resolve, reject) => {
      socket.onopen = () => resolve()
      socket.onerror = () => reject(new Error('refused'))
    }),
    closed: new Promise<void>((resolve) => (socket.onclose = () => resolve())),
    next: () => (got > 0 ? Promise.resolve(void (got = 0)) : new Promise<void>((resolve) => waiting.push(resolve)).then(() => void (got = 0)))
  }
}

test('a phone finds this main, links with its PIN once, and shows up as linked', async () => {
  assert.equal((await probeMain(url, { timeoutMs: 2000 }))?.name, 'iPad caja')
  const { deviceId, ...health } = await fetchMainHealth(url)
  assert.deepEqual(health, { name: 'iPad caja', posType: 'RESTAURANT', apiVersion: 9 })
  assert.ok(deviceId, 'which main it is')
  const pin = await newPin()
  assert.equal(isPairingPinWaiting(), true)
  const input = { url, deviceId: 'tel', deviceName: 'Teléfono de Ana', wants: 'handheld' as const }
  await assert.rejects(pairWithMain({ ...input, pin: 'nope' }), code('INVALID_PIN'))
  const { token } = await pairWithMain({ ...input, pin })
  assert.equal(isPairingPinWaiting(), false)
  await assert.rejects(pairWithMain({ ...input, pin }), code('INVALID_PIN'))
  await fetchMainHealth(url, fetch, token)
  assert.deepEqual(linkedDevices().map((d) => [d.deviceName, d.role, d.connected]), [['Teléfono de Ana', 'handheld', true]])
})

test('guessing the linking PIN withdraws it; only a manager makes one', async () => {
  const pin = await newPin()
  const attempt = (guess: string) => pairWithMain({ url, pin: guess, deviceId: 'x', deviceName: 'x', wants: 'handheld' })
  for (let i = 0; i < MAX_WRONG_PAIRINGS; i++) await assert.rejects(attempt('000000'), code('INVALID_PIN'))
  await assert.rejects(attempt(pin), code('INVALID_PIN'))
  await callPos('staff:lock')
  await assert.rejects(callPos('linked:newPin'), /STAFF_LOCKED/)
  await callPos('staff:unlock', [{ pin: '1111' }])
  await assert.rejects(callPos('linked:newPin'), /FORBIDDEN/)
})

test('on a linked phone too, whoever has the PIN every administrator starts with chooses their own', async () => {
  insert('user', { id: 'alex', name: 'Alex', role: 'ADMIN', pinHash: bcrypt.hashSync('0000', 4), businessId: 'b1', locationId: null, isActive: 1 })
  const people = { schema: z.array(personSchema) }
  const refused = (message: string) => (err: unknown) => {
    assert.equal(toAppError(err).serverMessage, message)
    return true
  }
  const phone = await link('handheld')
  await assert.rejects(phone.unlock('0000'), refused('PIN_IS_DEFAULT'))
  assert.deepEqual((await phone.rpc.call('staff:defaultPinPeople', [], people)).map((p) => p.name), ['Alex'])
  const replace = (userId: string, pin: string) => phone.rpc.call('staff:replaceDefaultPin', [{ userId, pin }], { schema: unlockSchema })
  await assert.rejects(replace('alex', '0000'), refused('PIN_NOT_ALLOWED'))
  await assert.rejects(replace('alex', '2222'), refused('pinAlreadyAssigned'))
  await assert.rejects(replace('ana', '4321'), refused('INVALID_PIN'))
  assert.equal((await replace('alex', '4321')).user.name, 'Alex')

  // The same person, with the same PIN, on every device of this main.
  const stock = await link('inventory')
  assert.equal((await stock.unlock('4321')).name, 'Alex')
  await assert.rejects(stock.unlock('0000'), refused('INVALID_PIN'))
})

test('a linked phone sells on this main: its own PIN session, the same shift, stock and printers', async () => {
  await callPos('printer:save', [{ name: 'Cocina', type: 'kitchen', address: '10.0.0.9', port: 9100, paperWidth: 80 }])
  await callPos('printer:save', [{ name: 'Caja', type: 'receipt', address: '10.0.0.9', port: 9100, paperWidth: 80 }])
  const shift = (await callPos('shift:open', [{ locationId: 'loc', openingCash: 100 }])) as { id: string }
  const phone = await link('handheld')
  const context = await phone.rpc.call('station:getContext', [], { schema: contextSchema })
  assert.deepEqual([context.business?.name, context.device?.posType, context.signedIn], ['Peña Café', 'RESTAURANT', true])

  await assert.rejects(phone.rpc.call('order:getById', ['x']), code('STAFF_LOCKED'))
  assert.equal((await phone.unlock('1111')).name, 'Ana')
  assert.equal((await phone.rpc.call('shift:getActive', [{ locationId: 'loc' }], { schema: shiftSchema })).id, shift.id)
  const screen = live(phone.token, 'pos')
  await screen.opened

  const order = { schema: orderSchema }
  const { id } = await phone.rpc.call('order:create', [{ locationId: 'loc', shiftId: shift.id, tableId: 't1', userId: 'luis' }], order)
  const sale = await phone.rpc.call('order:addItem', [{ orderId: id, itemId: 'i1', variationId: null, unitPrice: 20, quantity: 2, modifiers: [], notes: 'sin cebolla ñ' }], order)
  assert.equal(sale.items[0].name, 'Jalapeño relleno')
  await screen.next()
  await phone.rpc.call('order:printKitchen', [id])
  assert.equal(tickets, 1)
  const state = await phone.rpc.get('/display/pos-state', { schema: posStateSchema })
  assert.deepEqual(state.orders.map((o) => [o.id, o.tableName, o.total]), [[id, 'Mesa 1', 40]])

  // This main's own screen, with someone else unlocked, sees and charges the same order.
  assert.equal(((await callPos('order:getById', [id])) as { total: number }).total, 40)
  await callPos('order:addPayment', [{ orderId: id, method: 'CASH', amount: 40 }])
  assert.equal((await phone.rpc.call('order:getById', [id], order)).status, 'PAID')
  assert.equal((native.prepare('SELECT userId FROM "order" WHERE id = ?').get(id) as { userId: string }).userId, 'ana')
  assert.equal(Number((native.prepare('SELECT quantity FROM inventory_item').get() as { quantity: number }).quantity), 8)

  for (const channel of ['shift:close', 'user:setPin', 'printer:save', 'linked:newPin']) await assert.rejects(phone.rpc.call(channel, [{}]), code('FORBIDDEN'))
  const { user: known } = (await callPos('staff:unlock', [{ pin: '2222' }])) as { user: object }
  assert.equal('pinHash' in known, false)

  await callPos('linked:rename', [{ deviceId: 'handheld', name: ' Barra ' }])
  assert.ok(linkedDevices().some((device) => device.deviceId === 'handheld' && device.deviceName === 'Barra'))
  await assert.rejects(callPos('linked:rename', [{ deviceId: 'handheld', name: ' ' }]), /NAME_REQUIRED/)
  await callPos('linked:remove', [{ deviceId: 'handheld' }])
  await screen.closed
  await assert.rejects(phone.rpc.call('order:getById', [id]), code('UNLINKED'))
  assert.equal(phone.unlinked(), 1)
  await assert.rejects(live(phone.token, 'pos').opened)
})

test('the kitchen and the customer screen follow the sale; quick inventory changes stock', async () => {
  const shift = (await callPos('shift:open', [{ locationId: 'loc', openingCash: 0 }])) as { id: string }
  const kitchen = await link('kitchen')
  const customer = await link('display')
  const [board, screen] = [live(kitchen.token, 'kitchen'), live(customer.token, 'customer')]
  await Promise.all([board.opened, screen.opened])

  const { id } = (await callPos('order:create', [{ locationId: 'loc', shiftId: shift.id, tableId: 't1' }])) as { id: string }
  const sale = (await callPos('order:addItem', [{ orderId: id, itemId: 'i1', variationId: null, unitPrice: 20, quantity: 1, modifiers: [] }])) as { items: unknown[]; subtotal: number; discount: number; tax: number; total: number }
  await board.next()
  type Board = { orders: { id: string; status: string; assignedTo: { name: string } | null; items: { name: string }[] }[] }
  const read = async () => (await kitchen.rpc.get<Board>('/display/kitchen')).orders
  assert.deepEqual((await read()).map((o) => o.items.map((i) => i.name)), [['Jalapeño relleno']])
  const take = (pin: string) => kitchen.rpc.post<{ ok: boolean; error?: string }>('/kitchen/assign', { orderId: id, stationId: null, pin })
  await take('3333')
  assert.equal((await read())[0].assignedTo?.name, 'Carla')

  // Without a PIN: ready, and delivered to the customer. The tills hear how far it is.
  const move = (step: string) => kitchen.rpc.post<{ ok: boolean; status: string | null }>('/kitchen/progress', { orderId: id, stationId: null, step })
  const told = async () => ((await callPos('order:getById', [id])) as { kitchen: { status: string } }).kitchen.status
  assert.equal((await move('ready')).status, 'READY')
  assert.deepEqual([(await read())[0].status, await told()], ['READY', 'READY'])
  // The open kitchen screen turned the tracking on, and keeps it on. Only an administrator may change it.
  const trackingOff = () => callPos('admin:saveKitchenTracking', [{ enabled: false }])
  await assert.rejects(trackingOff(), /FORBIDDEN/)
  const boss = randomUUID()
  insert('user', { id: boss, name: 'Memo', role: 'ADMIN', pinHash: bcrypt.hashSync('9753', 4), businessId: 'b1', locationId: null, isActive: 1 })
  await callPos('staff:unlock', [{ pin: '9753' }])
  await assert.rejects(trackingOff(), /KITCHEN_SCREEN_IN_USE/)
  await callPos('staff:unlock', [{ pin: '2222' }])
  // The waiter takes it to the table, from the till.
  await callPos('order:deliver', [{ orderId: id }])
  assert.deepEqual([await read(), await told()], [[], 'DELIVERED'])

  const view = { payment: null, paid: null, businessName: 'Peña Café', currency: 'MXN', locale: 'es' }
  showToCustomer({ ...view, order: sale })
  await screen.next()
  const shown = async () => (await customer.rpc.get('/display/customer', { schema: customerAnswerSchema })).snapshot
  assert.deepEqual([(await shown())?.state, (await shown())?.total, (await shown())?.lines[0].name], ['cart', 20, 'Jalapeño relleno'])
  showToCustomer({ ...view, order: null })
  assert.equal((await shown())?.state, 'idle')
  await assert.rejects(customer.rpc.call('item:getAll', [{}]), code('FORBIDDEN'))

  // The kitchen tablet becomes the quick inventory without linking again.
  await requestRole({ url, token: kitchen.token, wants: 'inventory' })
  await assert.rejects(kitchen.unlock('1111'), (err) => toAppError(err).serverMessage === 'ROLE_NOT_ALLOWED')
  await kitchen.unlock('2222')
  assert.deepEqual(await kitchen.rpc.call('inventory:quickSave', [{ itemId: 'i1', variationId: null, mode: 'set', quantity: 25, cost: null, reason: null }]), { changed: true, quantity: 25 })
})

/** A computer running the desktop app as a till, asking the way its stationRpc.js does. */
async function linkComputer() {
  const { pin } = (await callPos('linked:newPin', [{ computer: true }])) as { pin: string }
  await assert.rejects(pairWithMain({ url, pin, deviceId: 'tel', deviceName: 'tel', wants: 'handheld' }), code('PIN_FOR_COMPUTER'))
  const json = { 'Content-Type': 'application/json' }
  const paired = await fetch(`${url}/pair`, { method: 'POST', headers: json, body: JSON.stringify({ pin, deviceId: 'pc', deviceName: 'Caja 2' }) })
  const { token } = (await paired.json()) as { token: string }
  type Answer = { ok: boolean; result?: any; error?: string }
  const ask = async (channel: string, ...args: unknown[]): Promise<Answer> => {
    const res = await fetch(`${url}/rpc`, { method: 'POST', headers: { ...json, 'x-local-token': token }, body: JSON.stringify({ channel, args, undefinedIndexes: [] }) })
    return (await res.json()) as Answer
  }
  const call = async (channel: string, ...args: unknown[]) => {
    const answer = await ask(channel, ...args)
    assert.equal(answer.ok, true, `${channel}: ${answer.error}`)
    return answer.result
  }
  return { token, ask, call }
}

test('a computer links as another till: it opens the shift, sells, charges, prints and closes', async () => {
  insert('subscription', { id: 's1', userId: 'luis', businessId: 'b1', plan: 'ANNUAL', status: 'ACTIVE', startedAt: at, expiresAt: '2099-01-01T00:00:00.000Z' })
  const pc = await linkComputer()
  assert.deepEqual(linkedDevices().map((d) => [d.deviceName, d.role]), [['Caja 2', 'terminal']])
  const context = await pc.call('station:getContext')
  assert.deepEqual([context.signedIn, context.business.name, context.device.locationId, context.subscription.isActive], [true, 'Peña Café', 'loc', true])
  assert.equal((await pc.call('db:device:get')).name, 'iPad caja')
  assert.deepEqual((await pc.call('location:getAll')).map((l: { name: string }) => l.name), ['Centro'])
  assert.equal((await pc.call('user:validatePin', { pinHash: '2222' })).id, 'luis')

  const shift = await pc.call('shift:open', { locationId: 'loc', openingCash: 100, userId: 'luis' })
  const screen = live(pc.token, 'pos')
  await screen.opened
  const { id } = await pc.call('order:create', { locationId: 'loc', shiftId: shift.id, tableId: 't1', userId: 'luis' })
  await pc.call('order:addItem', { orderId: id, itemId: 'i1', variationId: null, unitPrice: 20, quantity: 2, modifiers: [], userId: 'luis' })
  await screen.next()
  // The bill and the receipt come out of the computer's own printer: this main only says what goes on them.
  await pc.call('order:requestBill', { orderId: id, userId: 'luis' })
  await pc.call('order:addPayment', { orderId: id, method: 'CASH', amount: 40, userId: 'luis' })
  const ticket = await pc.call('print:getCustomerTicketPayload', { kind: 'final', orderId: id, operatorUserId: 'luis' })
  assert.deepEqual([ticket.kind, ticket.items.length, ticket.business.name, ticket.invoiceUrl], ['final', 1, 'Peña Café', null])
  assert.equal(((await callPos('order:getById', [id])) as { status: string }).status, 'PAID')
  assert.equal(Number((native.prepare('SELECT quantity FROM inventory_item').get() as { quantity: number }).quantity), 8)

  // Invoices need the internet; without it, selling goes on.
  assert.equal(await pc.call('facturama:isActiveForLocation', 'loc'), false)
  assert.equal((await pc.ask('facturama:getInvoiceForOrder', id)).error, 'offline')

  await pc.call('shift:close', { shiftId: shift.id, closingCash: 140, userId: 'luis' })
  assert.ok(await pc.call('print:getShiftClosePayload', shift.id))
  assert.equal(await pc.call('shift:getActive', { locationId: 'loc' }), null)
  assert.equal(tickets, 0)

  assert.equal((await pc.ask('printer:save', {})).error, 'CHANNEL_NOT_ALLOWED')
  await callPos('linked:remove', [{ deviceId: 'pc' }])
  await screen.closed
  assert.equal((await pc.ask('station:getContext')).error, 'UNAUTHORIZED')
})

test('everything the desktop lets a linked till ask for has an answer here', async () => {
  for (const channel of STATION_REMOTE_CHANNELS) {
    await Promise.resolve()
      .then(() => invoke(channel, []))
      .catch((err: Error) => assert.notEqual(err.message, 'CHANNEL_NOT_ALLOWED', channel))
  }
})

test('a cashier only adds goods that arrived, and the owner decides which roles may', async () => {
  const quantity = () => Number((native.prepare(`SELECT quantity FROM inventory_item WHERE itemId = 'i1'`).get() as { quantity: number }).quantity)
  const setPermissions = (value: object | null) => native.prepare('UPDATE business SET rolePermissions = ?').run(value && JSON.stringify(value))
  const save = (mode: 'add' | 'set', amount: number, cost: number | null = null) => ({ itemId: 'i1', variationId: null, mode, quantity: amount, cost, reason: null, userId: 'luis' })
  const refused = (err: unknown) => {
    assert.match(String((err as Error).message) + toAppError(err).serverMessage, /PERMISSION_OFF/)
    return true
  }
  insert('user', { id: 'beto', name: 'Beto', role: 'CASHIER', pinHash: bcrypt.hashSync('5555', 4), businessId: 'b1', locationId: 'loc', isActive: 1 })

  // On a linked phone that sells.
  const phone = await link('handheld')
  const beto = await phone.unlock('5555')
  assert.deepEqual([beto.permissions?.includes('receiveStock'), beto.permissions?.includes('adjustStock')], [true, false])
  await phone.rpc.call('inventory:quickSave', [save('add', 5)])
  assert.equal(quantity(), 15)
  const last = native.prepare(`SELECT type, createdById FROM inventory_movement ORDER BY rowid DESC LIMIT 1`).get() as { type: string; createdById: string }
  assert.deepEqual({ ...last }, { type: 'RESTOCK', createdById: 'beto' })
  await assert.rejects(phone.rpc.call('inventory:quickSave', [save('set', 0)]), refused)
  await assert.rejects(phone.rpc.call('inventory:quickSave', [save('add', 5, 3)]), refused)
  await phone.unlock('1111')
  await assert.rejects(phone.rpc.call('inventory:quickSave', [save('add', 5)]), refused)

  // On this main itself, and with what the owner changed.
  await callPos('staff:unlock', [{ pin: '5555' }])
  await callPos('inventory:quickSave', [save('add', 1)])
  await assert.rejects(callPos('printer:save', [{ type: 'receipt', address: 'x', port: 1, paperWidth: 80 }]), /FORBIDDEN/)
  setPermissions({ CASHIER: { receiveStock: false, setup: true, shift: false }, WAITER: { sell: false } })
  await assert.rejects(callPos('inventory:quickSave', [save('add', 1)]), /PERMISSION_OFF/)
  await assert.rejects(callPos('shift:open', [{ locationId: 'loc', openingCash: 0 }]), /PERMISSION_OFF/)
  assert.ok(await callPos('linked:newPin'))
  await assert.rejects(callPos('staff:unlock', [{ pin: '1111' }]), /ROLE_NOT_ALLOWED/)
  assert.equal(quantity(), 16)
})

test("a linked phone gets a product's photo whole, however large, and only with its token", async () => {
  const { token } = await link('handheld')
  const id = randomUUID()
  const picture = (size: number) => {
    const bytes = new Uint8Array(randomBytes(size))
    bytes.set([0x52, 0x49, 0x46, 0x46])
    bytes.set([0x57, 0x45, 0x42, 0x50], 8)
    return bytes
  }
  const ask = (size: string, headers: Record<string, string> = { 'x-local-token': token }) => fetch(`${url}/photos/${id}/${size}.webp`, { headers })
  const [thumb, full] = [picture(300_001), picture(5 * 1024 * 1024)]
  photos.set(`${id}.thumb.webp`, thumb)
  // A piece of a larger buffer: only that piece is sent.
  photos.set(`${id}.full.webp`, new Uint8Array([1, 2, 3, ...full.subarray(0, 100_000)]).subarray(3))
  for (const [size, expected] of [['thumb', thumb], ['full', full.subarray(0, 100_000)]] as const) {
    const res = await ask(size)
    assert.deepEqual([res.status, res.headers.get('content-type'), res.headers.get('content-length'), res.headers.get('cache-control')], [200, 'image/webp', String(expected.length), 'no-store'])
    assert.equal(Buffer.compare(new Uint8Array(await res.arrayBuffer()), expected), 0)
  }
  photos.set(`${id}.full.webp`, full)
  const several = await Promise.all([ask('full'), ask('thumb'), ask('full')].map(async (res) => new Uint8Array(await (await res).arrayBuffer())))
  assert.deepEqual(several.map((got, i) => Buffer.compare(got, i === 1 ? thumb : full)), [0, 0, 0])

  photos.clear()
  const missing = await ask('thumb')
  assert.deepEqual([missing.status, await missing.json()], [404, { ok: false, error: 'NOT_FOUND' }])
  assert.equal((await ask('full')).status, 404)
  assert.equal((await ask('thumb', {})).status, 401)
  assert.equal((await fetchMainHealth(url)).name, 'iPad caja')
})

test('a phone finds this main again at a new address, and only the real one', async () => {
  const phone = await link('handheld')
  const search = (token: string) =>
    relocateMain({
      token,
      currentUrl: 'http://10.0.0.1:45678',
      localIp: '127.0.0.1',
      digest: async (text) => createHash('sha256').update(text).digest('hex'),
      nonce: () => randomBytes(16).toString('hex'),
      discover: async () => [{ url, name: 'x', posType: null, apiVersion: 7, deviceId: 'x' }]
    })
  assert.equal(await search(phone.token), url)
  assert.equal(await search('f'.repeat(64)), null)
})

test('a port already in use is reported, and it can be tried again', async () => {
  stopHosting()
  const other = net.createServer()
  await new Promise<void>((resolve) => other.listen(port, '127.0.0.1', resolve))
  await new Promise<void>((resolve) => startHosting({ port, onFailed: () => resolve() }))
  await new Promise((resolve) => other.close(resolve))
  startHosting({ port })
  assert.equal((await fetchMainHealth(url)).name, 'iPad caja')
})

test('what is not a request of ours is refused, and it stops and starts again', async () => {
  const raw = (text: string) =>
    new Promise<string>((resolve) => {
      let answer = ''
      const socket = net.connect(port, '127.0.0.1', () => socket.write(text))
      socket.on('data', (data) => (answer += data)).on('close', () => resolve(answer)).on('error', () => {})
    })
  assert.match(await raw('hello\r\n\r\n'), /^HTTP\/1.1 400/)
  assert.match(await raw(`POST /rpc HTTP/1.1\r\nContent-Length: ${10 ** 9}\r\n\r\n`), /^HTTP\/1.1 400/)
  assert.match(await raw('x'.repeat(20_000)), /^HTTP\/1.1 400/)
  assert.equal(await raw('GET /ws HTTP/1.1\r\nUpgrade: websocket\r\n\r\n').then((t) => t.split('\r\n')[0]), 'HTTP/1.1 401 Unauthorized')
  // Two requests on one connection, the first with a body that is not JSON.
  const two = raw('POST /pair HTTP/1.1\r\nContent-Length: 3\r\n\r\n{ñGET /health HTTP/1.1\r\n\r\nbad\r\n\r\n')
  assert.match(await two, /400 Bad Request[\s\S]*BAD_REQUEST[\s\S]*200 OK[\s\S]*main_server/)

  stopHosting()
  await assert.rejects(fetchMainHealth(url), code('NETWORK'))
  startHosting({ port })
  assert.equal((await fetchMainHealth(url)).name, 'iPad caja')
})
