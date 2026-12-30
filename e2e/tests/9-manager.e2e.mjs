import assert from 'node:assert/strict'
import { ADMIN_PIN, addPrinter, cloud, eventually, goTo, openShift, payCash, pick, saleDone, signIn, test } from '../support/fixtures.mjs'

test('logging out with the shift open says so, loses nothing, and the owner then sees the sale from the same phone', {}, async ({ phone, shop, printer }) => {
  await addPrinter(phone, printer.port)
  await goTo(phone, 'Dashboard')
  await openShift(phone)
  await pick(phone, 'Cola')
  await phone.tap('Charge $25.00')
  await payCash(phone, 30)
  await saleDone(phone)
  const receipt = await eventually(() => printer.tickets.find((x) => /Cola/.test(x)), { message: 'the receipt did not print' })
  for (const text of ['Ana Admin', '$25.00', 'Payment - Cash']) assert.ok(receipt.includes(text), `${text} is not on the receipt:\n${receipt}`)

  await phone.tap('Menu', { button: true })
  await phone.tap('Logout', { button: true })
  await phone.find('A shift is open')
  await phone.findAndTap('Logout', { button: true, index: -1 })
  await phone.keys(ADMIN_PIN)
  await phone.see('How will this device be used?', 60_000)
  const [shift, sales] = await Promise.all([
    cloud.shift.findFirst({ where: { businessId: shop.businessId } }),
    cloud.order.count({ where: { businessId: shop.businessId, status: 'PAID' } })
  ])
  assert.deepEqual([shift.status, sales], ['OPEN', 1])

  await phone.tap('Manage my business')
  await signIn(phone, { email: shop.admin.email })
  await phone.see('Statistics', 60_000)
  await phone.find(/\$25\.00/)
  await goTo(phone, 'Orders')
  await phone.find(/\$25\.00/)
})

test('the owner manages from the phone: every page opens, and a price and an expense reach the server', { start: 'fresh' }, async ({ phone, shop }) => {
  await phone.tap('Manage my business')
  await signIn(phone, { email: shop.admin.email })
  await phone.see('Statistics', 60_000)
  for (const [page, proof] of [
    ['Orders', /order/i],
    ['Products', /^Cola/],
    ['Inventory', /^Cola/],
    ['Locations', /^Downtown/],
    ['Reports', /Sales|Overview/],
    ['Settings', /^Users/]
  ]) {
    await goTo(phone, page)
    await phone.see(page, 30_000)
    await phone.find(proof)
    assert.equal(await phone.has(/went wrong|could not|couldn’t/i), false, page)
  }

  await goTo(phone, 'Products')
  await phone.findAndTap(/^Cola/)
  await phone.fill(/^Price/, '27')
  await eventually(async () => Number((await cloud.item.findUnique({ where: { id: shop.items.cola.id } })).price) === 27)
  await phone.maybe('Close')

  await goTo(phone, 'Expenses')
  await phone.findAndTap('Add expense', { button: true })
  await phone.fill('Name', 'Accountant')
  await phone.fill('Monthly amount', '1500')
  await phone.findAndTap('Save', { button: true })
  const expense = await eventually(() => cloud.businessExpense.findFirst({ where: { businessId: shop.businessId } }))
  assert.equal(expense.name, 'Accountant')
  await phone.find(/Accountant/)
})
