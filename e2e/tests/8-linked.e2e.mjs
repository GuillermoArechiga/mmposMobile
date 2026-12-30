import assert from 'node:assert/strict'
import { phonePin, startDesktopTill } from '../support/desktopTill.mjs'
import { ADMIN_PIN, eventually, payCash, pick, saleDone, test, unlock } from '../support/fixtures.mjs'

/** A story with a desktop till as the main and the phone still to be linked. */
const linkedTest = (name, { kind, mode }, story) =>
  test(name, { start: 'fresh' }, async ({ phone, shop, network }) => {
    const till = await startDesktopTill(shop, { kind })
    try {
      await phone.findAndTap(mode, { button: true })
      await phone.see('Main device found', 30_000)
      const pin = await phonePin(till)
      // The sixth digit links: the field is gone right after.
      await phone.findAndTap('Pairing PIN (6 digits)', { field: true })
      await phone.type(pin)
      await phone.gone('Pairing PIN (6 digits)', 30_000)
      await phone.maybe('Allow')
      await story({ phone, till, shop, network })
    } finally {
      await till.stop()
    }
  })

linkedTest('a phone linked to a desktop store sells on it, and says so when the till is gone', { kind: 'Store', mode: 'Mobile POS' }, async ({ phone, till, shop }) => {
  await unlock(phone, ADMIN_PIN)
  await phone.tap('5')
  await phone.tap('Open', { button: true })
  await pick(phone, 'Cola')
  await phone.tap('Charge $25.00')
  await payCash(phone, 50)
  await saleDone(phone)
  await till.expectStatus('PAID')
  assert.equal((await till.lastOrder()).total, 25)
  assert.equal(await till.stock(shop.items.cola.id), 19)

  await till.stop()
  await phone.see('No connection to the main device. Retrying…', 60_000)
  await till.start()
  await phone.gone('No connection to the main device. Retrying…', 60_000)
})

linkedTest('a phone as the kitchen display follows each order until it is delivered', { kind: 'Restaurant', mode: 'Kitchen display' }, async ({ phone, till }) => {
  await phone.see('No pending orders', 30_000)
  await till.openShift()
  await till.tap('Table 1')
  await till.tap('Burger')
  await till.expectTotal(120)
  await phone.see(/Table 1/, 30_000)
  await phone.see(/Burger/)
  await phone.tap('Start preparing')
  await phone.tap(/^Preparing/)
  await phone.see(/Burger/)
})

linkedTest('a phone for quick inventory adds stock on the main', { kind: 'Store', mode: 'Quick inventory' }, async ({ phone, till, shop }) => {
  if (await phone.has('Enter your PIN')) await unlock(phone, ADMIN_PIN)
  await phone.fill('Search by name, SKU or barcode…', shop.items.cola.barcode)
  await phone.enter()
  await phone.see('Current stock', 20_000)
  await phone.fill('Amount to add', '7')
  await phone.findAndTap('Save', { button: true })
  await eventually(async () => (await till.stock(shop.items.cola.id)) === 27, { message: 'the stock did not reach the main' })
})

linkedTest('a phone facing the customer shows the sale, and the welcome when there is none', { kind: 'Store', mode: 'Second display' }, async ({ phone, till, shop }) => {
  await phone.tap(/^Customer display/)
  await phone.see('Welcome!', 30_000)
  await till.openShift()
  await till.scan(shop.items.cola.barcode)
  await phone.see(/Cola/, 30_000)
  await phone.see(/\$25\.00/)
  await till.payCash(100)
  await phone.see('Thank you for your purchase!', 30_000)
  await phone.see('$75.00')
})
