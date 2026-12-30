/// <reference types="node" />
/** Tickets of the real engine, sent over a real socket to a pretend printer. */
import { after, before, beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash, randomBytes, randomUUID } from 'node:crypto'
import net from 'node:net'
import { DatabaseSync } from 'node:sqlite'
import bcrypt from 'bcryptjs'
import { z } from 'zod'
import { closeEngine, openEngine } from '../../../engine/engine.js'
import { callPos, forgetPrintProblems, onPrintProblems, printProblems, retryPrints } from '../../../engine/pos.js'
import { toPrinterText } from '../../../engine/platform/printerText.js'
import { TICKET_KINDS } from '../domain/ticketDesign.ts'
import { printerSchema, ticketDesignSchema, ticketPreviewSchema, ticketStyleSchema } from '../schemas.ts'

const at = '2026-12-01T10:00:00.000Z'
let native: DatabaseSync
let tickets: Buffer[] = []
let port = 0
const printer = net.createServer((socket) => {
  const parts: Buffer[] = []
  socket.on('data', (data) => parts.push(Buffer.from(data)))
  socket.on('end', () => {
    tickets.push(Buffer.concat(parts))
    socket.end()
  })
})

/** What the native module does on the phone. */
const sendToPrinter = (to: { address: string; port: number; bytes: Uint8Array }) =>
  new Promise<void>((resolve, reject) => {
    const socket = net.connect(to.port, to.address, () => socket.end(to.bytes))
    socket.on('error', () => reject(new Error('PRINTER_UNREACHABLE')))
    socket.on('close', (failed) => (failed ? undefined : resolve()))
    socket.resume()
  })

function insert(table: string, row: Record<string, string | number | null>) {
  const known = new Set(native.prepare(`PRAGMA table_info("${table}")`).all().map((c) => (c as { name: string }).name))
  const full = Object.fromEntries(Object.entries({ createdAt: at, updatedAt: at, version: 1, ...row }).filter(([k]) => known.has(k)))
  const names = Object.keys(full)
  native.prepare(`INSERT INTO "${table}" (${names.map((n) => `"${n}"`).join(', ')}) VALUES (${names.map(() => '?').join(', ')})`).run(...Object.values(full))
}

const console_ = { log: console.log, warn: console.warn, error: console.error }
before(async () => {
  console.log = console.warn = console.error = () => {}
  await new Promise<void>((resolve) => printer.listen(0, '127.0.0.1', resolve))
  port = (printer.address() as net.AddressInfo).port
})
beforeEach(() => {
  closeEngine()
  native?.close()
  tickets = []
  native = new DatabaseSync(':memory:')
  type Bind = Parameters<ReturnType<DatabaseSync['prepare']>['run']>
  const bind = (params: unknown) => params as unknown as Bind
  openEngine({
    deviceIdentifier: 'dev-1',
    sqlite: {
      exec: (sql) => native.exec(sql),
      run: (sql, params) => ({ changes: Number(native.prepare(sql).run(...bind(params)).changes) }),
      get: (sql, params) => native.prepare(sql).get(...bind(params)),
      all: (sql, params) => native.prepare(sql).all(...bind(params))
    },
    randomUUID,
    randomBytes: (n) => randomBytes(n),
    sha256: async (text) => createHash('sha256').update(text).digest('hex'),
    restRequest: async () => {
      throw new Error('offline')
    },
    graphql: async () => {
      throw new Error('offline')
    },
    listen: () => () => {},
    sendToPrinter
  })
  insert('business', { id: 'b1', name: 'Peña Café', currency: 'MXN', language: 'es', isActive: 1 })
  insert('location', { id: 'loc', name: 'Centro', code: 'C1', isActive: 1 })
  native.exec(`UPDATE device SET businessId = 'b1', locationId = 'loc', posType = 'RESTAURANT'`)
  const person = (id: string, name: string, role: string, pin: string) => insert('user', { id, name, role, pinHash: bcrypt.hashSync(pin, 4), businessId: 'b1', locationId: 'loc', isActive: 1 })
  person('ana', 'Ana', 'CASHIER', '1111')
  person('luis', 'Luis', 'MANAGER', '2222')
  insert('category', { id: 'c1', name: 'Bebidas', isActive: 1 })
  insert('item', { id: 'i1', name: 'Piña colada', price: 20, categoryId: 'c1', trackInventory: 0, productType: 'SINGLE', inventoryMode: 'ITEM', isActive: 1 })
  insert('restaurant_table', { id: 't1', name: 'Mesa 1', locationId: 'loc', isActive: 1 })
})
after(() => {
  Object.assign(console, console_)
  closeEngine()
  native.close()
  printer.close()
})

const unlock = (pin: string) => callPos('staff:unlock', [{ pin }])
const printers = async () => z.array(printerSchema).parse(await callPos('printer:list'))
/** Saving a type again changes its printer. */
async function save(type: string, to = port) {
  const known = (await printers().catch(() => [])).find((one) => one.type === type)
  return callPos('printer:save', [{ id: known?.id, name: type, station: '', type, address: '127.0.0.1', port: to, paperWidth: 80, copies: 1, isDefault: known?.isDefault ?? false }])
}
const cp850 = (text: string) => Buffer.from(toPrinterText(new TextEncoder().encode(text)))
const has = (ticket: Buffer | undefined, text: string) => assert.ok(ticket?.includes(cp850(text)), `the ticket has no "${text}": ${ticket?.toString('latin1')}`)
async function openSale() {
  const shift = (await callPos('shift:open', [{ locationId: 'loc', openingCash: 100 }])) as { id: string }
  const { id } = (await callPos('order:create', [{ locationId: 'loc', shiftId: shift.id, tableId: 't1' }])) as { id: string }
  await callPos('order:addItem', [{ orderId: id, itemId: 'i1', variationId: null, unitPrice: 20, quantity: 2, modifiers: [] }])
  return { shiftId: shift.id, orderId: id }
}

test('the kitchen ticket says the size and the extras, without prices', async () => {
  await unlock('2222')
  await save('kitchen')
  insert('item', { id: 'taco', name: 'Tacos', price: 0, categoryId: 'c1', trackInventory: 0, productType: 'VARIATION', inventoryMode: 'VARIATION', isActive: 1 })
  insert('item_variation', { id: 'v5', itemId: 'taco', name: '5 piezas', price: 115, isActive: 1 })
  insert('modifier', { id: 'mo1', name: 'Sin cebolla', price: 15, isActive: 1 })
  const { orderId, shiftId } = await openSale()
  await callPos('order:addItem', [{ orderId, itemId: 'taco', variationId: 'v5', unitPrice: 115, quantity: 1, modifiers: [{ modifierId: 'mo1', action: 'NORMAL', price: 15 }] }])
  await callPos('order:printKitchen', [orderId])
  const ticket = tickets.pop()
  has(ticket, '1x  Tacos (5 piezas)')
  has(ticket, '* Sin cebolla')
  assert.ok(!ticket?.includes(cp850('15.00')))
  await callPos('order:addPayment', [{ orderId, method: 'CARD', amount: 170 }])
  await callPos('shift:close', [{ shiftId, closingCash: 100 }])
})

test('kitchen, receipt and shift report reach the printer, with accents it can read', async () => {
  await unlock('2222')
  await save('receipt')
  await save('kitchen')
  const { shiftId, orderId } = await openSale()

  await callPos('order:printKitchen', [orderId])
  assert.equal(tickets.length, 1)
  has(tickets[0], 'Piña colada')
  await callPos('order:printKitchen', [orderId])
  assert.equal(tickets.length, 1, 'what is already in the kitchen is not sent twice')

  await callPos('order:addPayment', [{ orderId, method: 'CASH', amount: 40 }])
  await callPos('order:printReceipt', [{ orderId }])
  assert.equal(tickets.length, 2)
  has(tickets[1], 'PEÑA CAFÉ')
  has(tickets[1], '40.00')
  assert.ok(tickets[1].subarray(0, 7).equals(Buffer.from([0x1b, 0x40, 0x1c, 0x2e, 0x1b, 0x74, 0x02])), 'the code page is chosen right after the reset')
  assert.ok(tickets[1].includes(Buffer.from([0x1d, 0x56, 0x42, 0x03])), 'it cuts')

  await callPos('shift:close', [{ shiftId, closingCash: 140 }])
  await callPos('shift:printClose', [{ shiftId }])
  assert.equal(tickets.length, 3)
  assert.deepEqual(printProblems(), [])
})

test('what did not print is remembered until it is printed again', async () => {
  await unlock('2222')
  await save('receipt', 1)
  await save('kitchen', 1)
  let told = 0
  const stop = onPrintProblems(() => told++)
  const { shiftId, orderId } = await openSale()
  const answer = (await callPos('order:printKitchen', [orderId])) as { failed: string[] }
  assert.equal(answer.failed.length, 1, 'a linked phone is told which printer did not print')
  await callPos('order:addItem', [{ orderId, itemId: 'i1', variationId: null, unitPrice: 20, quantity: 1, modifiers: [] }])
  assert.deepEqual(printProblems(), ['kitchen'])
  await callPos('order:printReceipt', [{ orderId }])
  assert.deepEqual(printProblems(), ['kitchen', 'receipt'])
  await assert.rejects(callPos('shift:printClose', [{ shiftId }]), /PRINTER_UNREACHABLE/)
  await retryPrints()
  assert.deepEqual(printProblems(), ['kitchen', 'receipt'])

  await save('receipt')
  await save('kitchen')
  assert.equal((await printers()).length, 2, 'saving with its id changes the printer, it does not add one')
  await retryPrints()
  assert.deepEqual(printProblems(), [])
  assert.equal(tickets.length, 2)
  assert.ok(told >= 3)

  await save('receipt', 1)
  await callPos('order:printReceipt', [{ orderId }])
  assert.deepEqual(printProblems(), ['receipt'])
  forgetPrintProblems()
  assert.deepEqual(printProblems(), [])
  stop()
})

test('without a printer nothing fails; only a manager sets one up', async () => {
  await unlock('1111')
  const { shiftId, orderId } = await openSale()
  await callPos('order:printReceipt', [{ orderId }])
  assert.deepEqual(printProblems(), [])
  await assert.rejects(callPos('shift:printClose', [{ shiftId }]), /No printer configured/)
  await assert.rejects(save('receipt'), /FORBIDDEN/)
  await assert.rejects(callPos('printer:test', [{ address: '127.0.0.1', port, lines: ['x'] }]), /FORBIDDEN/)

  await callPos('staff:lock')
  await unlock('2222')
  await callPos('printer:test', [{ address: '127.0.0.1', port, lines: ['Prueba', 'ñ'] }])
  has(tickets[0], 'Prueba\nñ')
  await save('receipt')
  await callPos('printer:remove', [{ id: (await printers())[0].id }])
  assert.deepEqual(await callPos('printer:list'), [])
})

test('several printers: one default per type, turned off, copies, and only what a phone reaches', async () => {
  await unlock('2222')
  const add = (more: object) => callPos('printer:save', [{ name: 'Cocina', station: '', type: 'kitchen', address: '127.0.0.1', port, paperWidth: 80, copies: 1, isDefault: false, ...more }])
  await add({ name: 'Uno', isDefault: true })
  await add({ name: 'Dos', port: 1 })
  await add({ name: 'Caja', type: 'receipt', copies: 2, station: 'Barra', paperWidth: 58 })
  const named = async (name: string) => (await printers()).find((one) => one.name === name)!
  assert.deepEqual([(await named('Uno')).isDefault, (await named('Dos')).isDefault], [true, false])
  const till = await named('Caja')
  assert.deepEqual([till.connection, till.station, till.paperWidth, till.copies, till.isActive], ['network', 'Barra', 58, 2, true])

  const { orderId } = await openSale()
  await callPos('order:printKitchen', [orderId])
  assert.equal(tickets.length, 1, 'the default one prints')
  await callPos('printer:save', [{ ...(await named('Uno')), station: '', copies: 3 }])
  await callPos('order:printKitchen', [(await openSale()).orderId])
  const times = (ticket: Buffer) => ticket.toString('latin1').split('Mesa').length
  assert.deepEqual([tickets.length, times(tickets[1]) > times(tickets[0])], [2, true], 'three copies in one go')

  await callPos('printer:setDefault', [{ id: (await named('Dos')).id }])
  assert.deepEqual([(await named('Uno')).isDefault, (await named('Dos')).isDefault], [false, true])
  await callPos('printer:toggle', [{ id: till.id, enabled: false }])
  assert.equal((await named('Caja')).isActive, false)

  await assert.rejects(add({ address: '' }), /INVALID_REQUEST/)
  await assert.rejects(add({ type: 'usb' }), /INVALID_REQUEST/)
})

test('the design of each ticket: read, previewed before saving, and saved', async () => {
  await unlock('2222')
  await openSale()
  const style = ticketStyleSchema.parse(await callPos('printer:style'))
  for (const kind of TICKET_KINDS) {
    const design = { ...ticketDesignSchema.parse(await callPos('printer:design', [{ kind }])), headerText: `Hola ${kind}` }
    const preview = ticketPreviewSchema.parse(await callPos('printer:preview', [{ kind, design, style }]))
    if ('lines' in preview) assert.ok(preview.lines.some((line) => line.text.toLowerCase().includes(`hola ${kind}`)), kind)
    else assert.equal(preview.headerText, `Hola ${kind}`)
    assert.notEqual(ticketDesignSchema.parse(await callPos('printer:design', [{ kind }])).headerText, `Hola ${kind}`, 'a preview saves nothing')
    await callPos('printer:saveDesign', [{ kind, design }])
    assert.deepEqual(ticketDesignSchema.parse(await callPos('printer:design', [{ kind }])), design)
  }
  await callPos('printer:saveStyle', [{ ...style, spacing: 'loose', size: 'large' }])
  assert.deepEqual(await callPos('printer:style'), { ...style, spacing: 'loose', size: 'large' })
  await assert.rejects(callPos('printer:design', [{ kind: 'other' }]), /INVALID_REQUEST/)

  await callPos('staff:lock')
  await unlock('1111')
  for (const [channel, input] of Object.entries({ 'printer:saveDesign': { kind: 'final', design: {} }, 'printer:saveStyle': style, 'printer:setDefault': { id: 'x' }, 'printer:toggle': { id: 'x', enabled: false } }))
    await assert.rejects(callPos(channel, [input]), /FORBIDDEN/)
})

test('text becomes one byte per letter; commands, pictures and QR data are left alone', () => {
  const bytes = (...parts: (string | number[])[]) => Buffer.concat(parts.map((p) => (typeof p === 'string' ? Buffer.from(p) : Buffer.from(p))))
  const convert = (...parts: (string | number[])[]) => [...toPrinterText(bytes(...parts))]
  assert.deepEqual(convert('áéíóúñÑü¿¡'), [0xa0, 0x82, 0xa1, 0xa2, 0xa3, 0xa4, 0xa5, 0x81, 0xa8, 0xad])
  assert.equal(Buffer.from(convert('5 €\u00a0“a”—ő 漢')).toString('latin1'), '5 EUR "a"-o ?')
  // 0xc3 0xb1 is "ñ" in UTF-8, but not inside a picture or a QR code.
  const picture = [0x1d, 0x76, 0x30, 0, 2, 0, 1, 0, 0xc3, 0xb1]
  const qr = [0x1d, 0x28, 0x6b, 5, 0, 0x31, 0x50, 0x30, 0xc3, 0xb1]
  assert.deepEqual(convert(picture, 'ñ', qr, 'ñ'), [...picture, 0xa4, ...qr, 0xa4])
})

test('the stock list prints the rows on screen, and says so when it cannot', async () => {
  insert('user', { id: 'rosa', name: 'Rosa', role: 'ADMIN', pinHash: bcrypt.hashSync('9999', 4), businessId: 'b1', locationId: 'loc', isActive: 1 })
  insert('item', { id: 'i2', name: 'Jamón', price: 9, trackInventory: 1, productType: 'SINGLE', inventoryMode: 'ITEM', isActive: 1 })
  insert('item', { id: 'i3', name: 'Queso', price: 9, trackInventory: 1, productType: 'SINGLE', inventoryMode: 'ITEM', isActive: 1 })
  insert('inventory_item', { id: 's2', itemId: 'i2', locationId: 'loc', quantity: 7 })
  insert('inventory_item', { id: 's3', itemId: 'i3', locationId: 'loc', quantity: 3 })
  await unlock('9999')
  await assert.rejects(callPos('admin:printStock', [{ ids: ['s2'] }]), /No printer configured/)
  await save('receipt')
  await callPos('admin:printStock', [{ ids: ['s2'] }])
  assert.equal(tickets.length, 1)
  has(tickets[0], 'Jamón')
  assert.equal(tickets[0].includes(cp850('Queso')), false)
})
