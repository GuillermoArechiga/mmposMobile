import assert from 'node:assert/strict'
import { addPrinter, eventually, goTo, openShift, payCash, serverOrders, startPrinter, test } from '../support/fixtures.mjs'

const paid = (shop, count = 1) =>
  eventually(async () => {
    const orders = await serverOrders(shop, { status: 'PAID' })
    return orders.length === count && orders.every((o) => o.payments.length) && orders
  })
/** Opens the ticket of the table: a phone shows the menu and the ticket apart. */
const ticket = async (phone) => {
  if (!(await phone.has('Request bill'))) await phone.tap(/^View order/)
  await phone.see('Kitchen', 15_000, { button: true })
}

test('a table: order, send to the kitchen, say when a printer fails, ask for the bill, and charge it', { kind: 'Restaurant' }, async ({ phone, shop, printer }) => {
  const kitchen = await startPrinter()
  await addPrinter(phone, printer.port)
  await addPrinter(phone, kitchen.port, { name: 'Grill', kind: 'Kitchen' })
  await goTo(phone, 'Dashboard')
  await openShift(phone)
  await phone.tap('Table 1, Free')
  await phone.tap(/^Burger/)
  await phone.tap(/^Cola/)
  await ticket(phone)
  await phone.see('Charge $145.00')
  await phone.tap('Kitchen')
  const first = await eventually(() => kitchen.tickets[0], { message: 'nothing printed in the kitchen' })
  assert.match(first, /Burger/)
  assert.match(first, /Table 1/)
  assert.doesNotMatch(first, /120\.00/)

  // What was already sent does not print again, and a printer that is off is named.
  await kitchen.close()
  await phone.tap('Add one', { index: 0 })
  await phone.tap('Kitchen')
  await phone.see('Not printed on: Grill. Check the printer and press Kitchen again.', 30_000)
  assert.equal(kitchen.tickets.length, 1)

  await phone.findAndTap('Request bill')
  await phone.see('Request the bill?')
  await phone.tap('Request bill', { index: -1 })
  const bill = await eventually(() => printer.tickets.find((x) => /Burger/.test(x)), { message: 'the bill did not print' })
  assert.match(bill, /265\.00|170\.00/)
  await phone.findAndTap(/^Pay \$/)
  await payCash(phone)
  await phone.see('Table 1, Free', 30_000)
  const [order] = await paid(shop)
  assert.equal(order.table.name, 'Table 1')
  assert.equal(order.payments.reduce((sum, p) => sum + Number(p.amount), 0), Number(order.total))
})

test('splitting the bill: in three equal parts, by product and by amount; and a discount', { kind: 'Restaurant' }, async ({ phone, shop }) => {
  const order = async (table) => {
    await phone.tap(`${table}, Free`)
    await phone.tap(/^Burger/)
    await phone.tap(/^Cola/)
    await ticket(phone)
    await phone.see('Charge $145.00')
  }
  await openShift(phone)
  await order('Table 1')
  await phone.tap('Split')
  await phone.tap('Even split')
  await phone.tap('3 parts')
  await phone.find('$48.34')
  for (const method of ['Cash', 'Card', 'Cash']) {
    await phone.findAndTap('Pay', { button: true })
    await phone.findAndTap(method, { button: true })
    await phone.gone(method)
  }
  await phone.see('Table 1, Free', 30_000)
  const [even] = await paid(shop)
  assert.deepEqual(even.payments.map((p) => Number(p.amount)).sort(), [48.33, 48.33, 48.34])

  await order('Table 2')
  await phone.tap('Split')
  await phone.tap('By item')
  await phone.findAndTap('Burger, Guest 1')
  await phone.findAndTap('Cola, Guest 2')
  await phone.find('$120.00')
  for (const method of ['Card', 'Cash']) {
    await phone.findAndTap('Pay', { button: true })
    await phone.findAndTap(method, { button: true })
    await phone.gone(method)
  }
  await phone.see('Table 2, Free', 30_000)
  const [byItem] = await paid(shop, 2)
  assert.deepEqual(byItem.payments.map((p) => [p.method, Number(p.amount)]).sort(), [['CARD', 120], ['CASH', 25]])

  await order('Table 1')
  await phone.tap('Discount')
  await phone.tap('10%')
  await phone.see('$130.50')
  await phone.tap('Apply')
  await phone.see('Charge $130.50')
  await phone.tap('Split')
  await phone.tap('By amount')
  await phone.fill('Amount to charge', '100')
  await phone.findAndTap('Card', { button: true })
  await phone.see('Person 1')
  await phone.fill('Amount to charge', '500')
  await phone.find('At most $30.50 will be charged, what is left to pay.')
  await phone.findAndTap('Cash', { button: true })
  await phone.see('Table 1, Free', 30_000)
  const [byAmount] = await paid(shop, 3)
  assert.deepEqual([Number(byAmount.total), Number(byAmount.discount)], [130.5, 14.5])
  assert.deepEqual(byAmount.payments.map((p) => Number(p.amount)).sort(), [100, 30.5])
})
