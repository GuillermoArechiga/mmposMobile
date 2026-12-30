import assert from 'node:assert/strict'
import { phonePin, startDesktopTill, startStationOf, startStranger, tillSays } from '../support/desktopTill.mjs'
import { ADMIN_PIN, eventually, goTo, openShift, payCash, pick, saleDone, serverOrders, serverStock, signIn, test, unlock } from '../support/fixtures.mjs'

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
  // Another computer with mmPOS gets that address: it cannot unlink the phone.
  const stranger = await startStranger()
  try {
    await phone.tap('Main menu', { button: true })
    await phone.see(/Not answering\. Looking for it on the network…$/, 60_000)
    await phone.tap('Mobile POS, Last used', { button: true })
    await phone.see('Enter your PIN', 30_000)
    assert.equal(await phone.has('This device was unlinked'), false)
  } finally {
    await stranger.stop()
  }
  await till.start()
  await phone.tap('Main menu', { button: true })
  await phone.see(/· Connected$/, 60_000)
  await phone.tap('Mobile POS, Last used', { button: true })
  await unlock(phone, ADMIN_PIN)
  await phone.gone('No connection to the main device. Retrying…', 60_000)
})

linkedTest('from the main menu a linked phone changes its use with no new pairing PIN', { kind: 'Store', mode: 'Mobile POS' }, async ({ phone, till, shop }) => {
  await phone.see('Enter your PIN', 30_000)
  await phone.tap('Main menu', { button: true })
  await phone.see(/^Linked to /)
  await phone.see(/· Connected$/, 30_000)
  await phone.see('Mobile POS, Last used', 5000, { button: true })
  // A store has no kitchen.
  assert.equal(await phone.has('Kitchen display'), false)

  await phone.findAndTap('Second display', { button: true })
  await phone.tap(/^Customer display/)
  await phone.see('Welcome!', 30_000)
  await till.goTo('/settings/pairing')
  // The main lists the phone with its new use.
  await till.page.getByText('Display', { exact: true }).waitFor({ timeout: 30_000 })
  await phone.tap('Options', { button: true })
  await phone.tap('Main menu', { button: true })

  // The account is the other half: the way back is there before and after signing in, and the link stays.
  await phone.findAndTap('Manage my business', { button: true })
  await phone.see('Sign in')
  await phone.tap('Main menu', { button: true })
  await phone.findAndTap('Manage my business, Last used', { button: true })
  await signIn(phone, { email: shop.admin.email })
  await phone.see('Statistics', 60_000)
  await phone.tap('Main menu', { button: true })
  await phone.see(/^Signed in · /)
  await phone.see(/^Linked to /)
  await phone.findAndTap('Quick inventory', { button: true })
  await phone.see('Enter your PIN', 30_000)
  await unlock(phone, ADMIN_PIN)
  await phone.fill('Search by name, SKU or barcode…', 'Cola')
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

test('a computer linked to the phone sells on it, waits while the phone is in the background, and stops once unlinked', {}, async ({ phone, shop }) => {
  await openShift(phone)
  await goTo(phone, 'Settings')
  await phone.findAndTap(/^Link devices/, { button: true })
  await phone.findAndTap('Computer')
  await phone.findAndTap('Link a device', { button: true })
  const { label } = await phone.see(/^PIN, valid for 5 minutes: /)
  const station = await startStationOf(label.split(': ')[1].replaceAll(' ', ''))
  try {
    await phone.find('Counter 2')
    await phone.see(/Connected$/)

    const sell = async (sold) => {
      await station.goTo('/pos')
      await station.scan(shop.items.cola.barcode)
      await station.page.getByText('Cola', { exact: true }).first().waitFor()
      await station.payCash(25)
      const paid = await eventually(async () => {
        const orders = await serverOrders(shop, { status: 'PAID' })
        return orders.length === sold && orders
      })
      assert.deepEqual(paid.map((order) => Number(order.total)), Array(sold).fill(25))
      await eventually(async () => (await serverStock(shop.items.cola.id)) === 20 - sold)
    }
    await sell(1)

    await phone.sendToBackground()
    await tillSays(station, 'station.reconnecting')
    await phone.bringBack()
    await tillSays(station, 'station.reconnecting', { gone: true })
    await sell(2)

    await phone.findAndTap('Unlink', { button: true })
    await phone.see('Unlink “Counter 2”?')
    await phone.tap('Unlink', { button: true, index: -1 })
    await phone.find('No device is linked yet.')
    await tillSays(station, 'pairing.unlinkedTitle')
  } finally {
    await station.stop()
  }
})
