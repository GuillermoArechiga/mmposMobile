import assert from 'node:assert/strict'
import { ADMIN_PIN, CASHIER_PIN, addPrinter, cloud, eventually, goTo, openShift, payCash, pick, saleDone, signIn, test } from '../support/fixtures.mjs'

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

/** A paid sale of one of each, as a till of that location sent it. */
async function sold(shop, locationId, items, discount = 0) {
  const lines = items.map((item) => ({ itemId: item.id, quantity: 1, unitPrice: item.price, subtotal: item.price, total: item.price }))
  const subtotal = items.reduce((sum, item) => sum + Number(item.price), 0)
  const total = subtotal - discount
  const { businessId, admin } = shop
  await cloud.order.create({
    data: { businessId, locationId, userId: admin.id, status: 'PAID', paidAt: new Date(), subtotal, discount, total, items: { create: lines }, payments: { create: [{ method: 'CASH', amount: total }] } }
  })
}

test('the owner of two locations: totals add up, the discount shows in the sale, and each section opens on its favorite', { start: 'fresh' }, async ({ phone, shop }) => {
  const { cola, burger } = shop.items
  const uptown = await cloud.location.create({ data: { businessId: shop.businessId, name: 'Uptown', code: 'UP' } })
  await sold(shop, shop.locationId, [burger, cola], 14.5)
  await sold(shop, uptown.id, [burger])
  await phone.tap('Manage my business')
  await signIn(phone, { email: shop.admin.email })
  await phone.see('Statistics', 60_000)
  // Lines of $120 and $25, and what is missing to reach $130.50.
  const seeDiscount = async () => {
    await phone.findAndTap(/\$130\.50/, { button: true })
    await phone.find('Discount')
    await phone.find(/^[−-]\$14\.50$/)
  }
  await seeDiscount()
  await goTo(phone, 'Orders')
  await seeDiscount()

  await goTo(phone, 'Reports')
  await phone.find(/\$250\.50/)
  const favorite = async (name) => {
    await phone.findAndTap(/^Location filter: /, { button: true })
    await phone.tap(`${name}: Save as favorite`)
    await phone.see(`${name}: Favorite: this section opens here`)
    // Its initials come first: "DO, Downtown, DT".
    await phone.tap(new RegExp(`, ${name}, `), { button: true })
    await phone.see(`Location filter: ${name}`)
  }
  await favorite('Downtown')
  await phone.find(/\$130\.50/)
  assert.equal(await phone.has(/\$250\.50/, { offScreen: true }), false)
  await goTo(phone, 'Products')
  await favorite('Uptown')

  await phone.open()
  await phone.see('Statistics', 60_000)
  for (const [page, place] of [['Reports', 'Downtown'], ['Products', 'Uptown'], ['Inventory', 'All locations']]) {
    await goTo(phone, page)
    await phone.find(`Location filter: ${place}`)
  }
})

test('the owner gives a new cashier a location and a PIN from the phone; a PIN that is taken is refused', { start: 'fresh' }, async ({ phone, shop }) => {
  await phone.tap('Manage my business')
  await signIn(phone, { email: shop.admin.email })
  await phone.see('Statistics', 60_000)
  await goTo(phone, 'Settings')
  await phone.findAndTap(/^Users/, { button: true })
  await phone.tap('Add User')
  await phone.fill(/^First Name/, 'Carlos')
  await phone.findAndTap(/^Cashier/)
  await phone.findAndTap('Location', { button: true })
  await phone.tap(/^Downtown/, { button: true })
  await phone.fill(/^4-digit PIN/, ADMIN_PIN)
  await phone.findAndTap('Save User', { button: true })
  await phone.find('Someone already uses that PIN. Choose another.')
  assert.equal(await cloud.user.count({ where: { businessId: shop.businessId, name: 'Carlos' } }), 0)

  await phone.fill(/^4-digit PIN/, CASHIER_PIN)
  await phone.findAndTap('Save User', { button: true })
  const carlos = await eventually(() => cloud.user.findFirst({ where: { businessId: shop.businessId, name: 'Carlos' } }))
  assert.deepEqual([carlos.role, carlos.locationId, carlos.pinHash?.startsWith('$2')], ['CASHIER', shop.locationId, true])
})
