import assert from 'node:assert/strict'
import { ADMIN_PIN, addStaff, cloud, eventually, payCash, pick, saleDone, unlock } from '../support/fixtures.mjs'
import { linkedTest } from '../support/linked.mjs'

const staff = async (shop) => {
  await addStaff(shop, { role: 'WAITER', name: 'Walter', pin: '3311' })
  await addStaff(shop, { role: 'MANAGER', name: 'Mara', pin: '4422' })
}

/** A waiter opens the shift and charges until the business turns it off. */
const waiterOnlyTakesOrders = async (shop) => {
  await staff(shop)
  await cloud.business.update({ where: { id: shop.businessId }, data: { rolePermissions: JSON.stringify({ WAITER: { shift: false, charge: false } }) } })
}

linkedTest('a waiter with a phone: takes the order at the table and sends it, but does not charge; the till charges it', { kind: 'Restaurant', mode: 'Mobile POS', before: waiterOnlyTakesOrders }, async ({ phone, till }) => {
  await unlock(phone, '3311')
  await phone.see('Your role cannot open a shift. Ask an administrator or a manager to open it.', 30_000)
  await till.openShift()
  await phone.see('Table 1, Free', 60_000)
  await phone.tap('Table 1, Free')
  await phone.tap(/^Burger/)
  await phone.tap(/^Cola/)
  if (!(await phone.has('Kitchen', { button: true }))) await phone.tap(/^View order/)
  await phone.tap('Kitchen', { button: true })
  await phone.see('Your role cannot charge')
  await till.expectTotal(145)

  // The till sees the same table, adds to it and charges it while the phone has it open.
  await till.table('Table 1').click()
  await till.tap('Cola')
  await till.expectTotal(170)
  await phone.see(/\$170\.00/, 30_000)
  await till.payCash()
  await till.expectStatus('PAID')
  await eventually(async () => (await phone.has('Table 1, Free')) || (await phone.has('This order is no longer open.')), { message: 'the phone still shows the charged order as open' })
})

linkedTest('the staff summary on a second screen follows the shift, and the screen changes to the customer’s and back', { kind: 'Store', mode: 'Second display' }, async ({ phone, till, shop }) => {
  await phone.tap(/^POS summary/)
  await phone.see('No open shift', 30_000)
  await till.openShift()
  await phone.see('No sales in this shift', 60_000)
  await till.sell(shop.items.cola.barcode, 25)
  await phone.see('1 sale', 60_000)
  await phone.see('$25.00')
  await till.sell(shop.items.burger.barcode, 120)
  await phone.see('2 sales', 60_000)
  await phone.see('$145.00')
  await phone.tap('Options', { button: true })
  await phone.tap('Change screen', { button: true })
  await phone.tap(/^Customer display/)
  await phone.see('Welcome!', 30_000)
  await phone.close()
  await phone.open()
  await phone.see('Welcome!', 60_000)
})

linkedTest('quick inventory: an unknown code, nothing to add, the real count, and a role that may not', { kind: 'Store', mode: 'Quick inventory', before: staff }, async ({ phone, till, shop }) => {
  // The waiter does not even get in.
  await phone.see('Enter your PIN', 60_000)
  await phone.keys('3311')
  await phone.see('Your role cannot receive goods or count stock. An administrator can turn it on in Users › Permissions.', 30_000)
  await phone.see('Enter your PIN')
  await unlock(phone, ADMIN_PIN)
  await phone.fill('Search by name, SKU or barcode…', '000111222333')
  await phone.enter()
  await phone.see('No product matches the scanned code (000111222333).', 20_000)
  await phone.fill('Search by name, SKU or barcode…', shop.items.cola.barcode)
  await phone.enter()
  await phone.see('Current stock', 20_000)
  await phone.fill('Amount to add', '0')
  await phone.enter()
  await phone.findAndTap('Save', { button: true })
  await phone.find('Enter at least one quantity to continue.', { direction: -1 })
  assert.equal(await till.stock(shop.items.cola.id), 20)
  await phone.findAndTap('Adjust', { direction: -1 })
  await phone.fill('New total quantity', '17')
  await phone.findAndTap('Save', { button: true })
  await eventually(async () => (await till.stock(shop.items.cola.id)) === 17, { message: 'the count did not reach the main' })
  const [move] = await till.rows('SELECT quantity FROM inventory_movement ORDER BY createdAt DESC LIMIT 1')
  assert.equal(move.quantity, -3)
})

linkedTest('a sale from the phone when the main goes away in the middle: it is charged once', { kind: 'Store', mode: 'Mobile POS' }, async ({ phone, till }) => {
  await till.openShift()
  await unlock(phone, ADMIN_PIN)
  await pick(phone, 'Cola')
  await phone.see('Charge $25.00', 20_000)
  await till.stop()
  await phone.see('No connection to the main device. Retrying…', 60_000)
  await till.start()
  await till.unlock()
  // The main forgot who was on the phone: it asks again, and the sale is still there.
  await phone.see('The session ended. Enter your PIN again.', 90_000)
  await unlock(phone, ADMIN_PIN)
  await phone.see('Charge $25.00', 30_000)
  await phone.tap('Charge $25.00')
  await payCash(phone, 25)
  await saleDone(phone)
  const paid = await till.rows(`SELECT total FROM "order" WHERE status = 'PAID'`)
  assert.deepEqual(paid.map((order) => order.total), [25])
})
