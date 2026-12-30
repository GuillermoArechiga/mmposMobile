import assert from 'node:assert/strict'
import { eventually, goTo, openShift, pick, saleDone, serverOrders, serverStock, test } from '../support/fixtures.mjs'

test('a cash sale: search, charge, give change, lower the stock and reach the server; then one by card and a mixed one', {}, async ({ phone, shop }) => {
  await openShift(phone, 500)
  await pick(phone, 'Cola')
  await phone.tap('Add one')
  await phone.see('18 in stock')
  await phone.tap('Charge $50.00')
  await phone.tap('Cash')
  await phone.fill('Customer pays', '40')
  assert.equal((await phone.see('Confirm payment')).enabled, false)
  await phone.fill('Customer pays', '100')
  await phone.see('$50.00')
  await phone.tap('Confirm payment')
  await saleDone(phone)

  const [first] = await eventually(async () => {
    const orders = await serverOrders(shop, { status: 'PAID' })
    return orders.length === 1 && orders[0].payments.length === 1 && orders
  })
  assert.equal(Number(first.total), 50)
  assert.deepEqual(first.items.map((i) => [i.itemId, Number(i.quantity)]), [[shop.items.cola.id, 2]])
  assert.deepEqual(first.payments.map((p) => [p.method, Number(p.amount)]), [['CASH', 50]])
  await eventually(async () => (await serverStock(shop.items.cola.id)) === 18, { message: 'the stock did not go down on the server' })

  await pick(phone, 'Water')
  await phone.tap('Charge $15.50')
  await phone.tap('Card')
  await saleDone(phone)

  await pick(phone, 'Burger')
  await phone.tap('Charge $120.00')
  await phone.tap('Mixed payment')
  await phone.fill('Cash', '50')
  assert.equal((await phone.find('Confirm payment')).enabled, false)
  await phone.fill('Card', '70')
  await phone.findAndTap('Confirm payment')
  await saleDone(phone)
  const all = await eventually(async () => {
    const orders = await serverOrders(shop, { status: 'PAID' })
    return orders.length === 3 && orders.every((o) => o.payments.length) && orders
  })
  assert.deepEqual(all.map((o) => Number(o.total)), [120, 15.5, 50])
  assert.deepEqual(all[0].payments.map((p) => [p.method, Number(p.amount)]).sort(), [['CARD', 70], ['CASH', 50]])
})

test('a sale on hold is picked up again; one canceled needs a reason and gives its stock back', {}, async ({ phone, shop }) => {
  await openShift(phone)
  await pick(phone, 'Cola')
  await phone.see('19 in stock')
  await phone.tap('Hold')
  await saleDone(phone)
  await phone.tap('Held sales, 1')
  await phone.tap(/\$25\.00/)
  await phone.see('19 in stock')
  await phone.tap('Cancel order')
  assert.equal((await phone.see('Confirm cancellation')).enabled, false)
  await phone.fill(/^Reason for cancellation/, 'The customer changed their mind')
  await phone.findAndTap('Confirm cancellation')
  await saleDone(phone)
  const [order] = await eventually(async () => {
    const orders = await serverOrders(shop, { status: 'CANCELED' })
    return orders.length && orders
  })
  assert.equal(order.cancelReason, 'The customer changed their mind')
  await eventually(async () => (await serverStock(shop.items.cola.id)) === 20, { message: 'the canceled sale did not give its stock back' })
})

test('finding products: a typed barcode sells, an unknown one warns, and a price check never sells', {}, async ({ phone, shop }) => {
  await openShift(phone)
  await phone.fill('Search a product', '0000000000')
  await phone.enter()
  await phone.see(/^Product not found/)
  await phone.fill('Search a product', shop.items.burger.barcode)
  await phone.enter()
  await phone.see('Charge $120.00')
  await phone.tap('Check price')
  await phone.fill('Scan or search a product', 'Water')
  await phone.see('$15.50')
  await phone.tap('Close', { button: true, index: -1 })
  await phone.see('Charge $120.00')
  await phone.tap('Remove')
  await saleDone(phone)
  await goTo(phone, 'Dashboard')
  await phone.see('Shift open')
})
