import assert from 'node:assert/strict'
import { allSent, cloud, eventually, goTo, openShift, payCash, pick, saleDone, serverOrders, serverStock, sleep, syncNow, test, unlock } from '../support/fixtures.mjs'

test('without internet the phone keeps selling, even after closing the app, and sends everything once', {}, async ({ phone, shop, network }) => {
  await openShift(phone)
  await allSent(phone)
  await network.unplug()
  const sell = async () => {
    await pick(phone, 'Cola')
    await phone.tap('Charge $25.00')
    await payCash(phone, 100)
    await saleDone(phone)
  }
  await sell()
  await phone.close()
  await phone.open()
  await unlock(phone)
  await goTo(phone, 'Point of Sale')
  await sell()
  assert.equal((await serverOrders(shop)).length, 0)
  await phone.see(/pending sync/, 60_000)

  await network.plug()
  await syncNow(phone)
  // A moment more, in case something were sent twice.
  await sleep(3000)
  const orders = await serverOrders(shop)
  assert.deepEqual(orders.map((o) => [o.status, o.payments.length, o.items.length]), [['PAID', 1, 1], ['PAID', 1, 1]])
  assert.equal(await serverStock(shop.items.cola.id), 18)
})

test('a price changed on the web reaches the phone, and stock changed there while it sells offline adds up', {}, async ({ phone, shop, network }) => {
  await openShift(phone)
  await allSent(phone)
  await cloud.item.update({ where: { id: shop.items.burger.id }, data: { price: 130, version: { increment: 1 } } })
  await syncNow(phone)
  await pick(phone, 'Burger')
  await phone.see('Charge $130.00')
  await network.unplug()
  await pick(phone, 'Cola')
  await phone.tap('Charge $155.00')
  await payCash(phone)
  await saleDone(phone)
  const where = { businessId: shop.businessId, locationId: shop.locationId, itemId: shop.items.cola.id }
  await cloud.inventoryMovement.create({ data: { ...where, type: 'RESTOCK', quantity: 5, previousQuantity: 20, newQuantity: 25, createdById: shop.admin.id } })
  await cloud.inventoryItem.updateMany({ where: { itemId: shop.items.cola.id }, data: { quantity: { increment: 5 } } })
  await network.plug()
  await syncNow(phone)
  await eventually(async () => (await serverStock(shop.items.cola.id)) === 24, { message: 'both stock changes do not add up' })
})
