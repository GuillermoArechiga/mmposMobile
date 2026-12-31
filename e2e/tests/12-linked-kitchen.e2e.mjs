import assert from 'node:assert/strict'
import { phonePin, startDesktopTill } from '../support/desktopTill.mjs'
import { eventually, test } from '../support/fixtures.mjs'

test('a phone as the kitchen screen: a wrong PIN is refused; product by product, all together, back a step, and unlinked from the main', { start: 'fresh' }, async ({ phone, shop }) => {
  const till = await startDesktopTill(shop, { kind: 'Restaurant' })
  try {
    await phone.findAndTap('Kitchen display', { button: true })
    await phone.see('Main device found', 30_000)
    const pin = await phonePin(till)
    const typePin = async (digits) => {
      await phone.findAndTap('Pairing PIN (6 digits)', { field: true })
      await phone.type(digits)
    }
    await typePin(pin === '123456' ? '654321' : '123456')
    // Red boxes, and why right above the keyboard, which covers its second line.
    await phone.see(/^Wrong or expired PIN\./, 30_000, { offScreen: true })
    if (await phone.valueOf('Pairing PIN (6 digits)')) await phone.fill('Pairing PIN (6 digits)', '')
    await typePin(pin)
    await phone.gone('Pairing PIN (6 digits)', 30_000)
    await phone.maybe('Allow')
    await phone.see('No pending orders', 30_000)

    await till.openShift()
    await till.tap('Table 1')
    await till.tap('Burger')
    await till.tap('Cola')
    await till.expectTotal(145)
    await till.tap('Cola')
    await till.expectTotal(170)
    await phone.see(/^Table 1, Pending/, 30_000)
    // Only the drink is started: the order goes on, and says what is missing.
    await phone.tap(/Cola/, { button: true })
    await phone.tap(/^Preparing/)
    await phone.see(/Burger, not started/, 20_000)
    await phone.tap(/Burger/, { button: true })
    await phone.gone(/not started/)
    // One of the two drinks is done, and goes apart; back, and then both in one tap, before the rest.
    await phone.tap('One ready: Cola')
    await phone.see('Already done')
    await phone.gone('One ready: Cola')
    await phone.tap(/Cola/, { button: true, index: -1 })
    await phone.see('One ready: Cola')
    assert.equal(await phone.has('Already done'), false)
    await phone.tap(/^2×.*Cola/, { button: true })
    await phone.gone('One ready: Cola')
    await phone.see('Already done')
    await phone.see(/^Table 1, Preparing/)
    await phone.tap('Ready', { button: true, index: -1 })
    await phone.tap(/^Ready/)
    await phone.see(/^Table 1, Ready/, 20_000)
    await phone.tap('Back to the previous column')
    await phone.gone(/^Table 1, Ready/)
    await phone.tap(/^Preparing/)
    await phone.tap('All ready', { button: true })
    await phone.tap(/^Ready/)
    await phone.tap('All delivered', { button: true })
    await phone.gone(/^Table 1, Ready/)
    // Delivered or not, the bill is another matter: it is still open on the till.
    assert.notEqual((await till.lastOrder()).status, 'PAID')

    // One canceled at the till leaves the kitchen.
    await till.toTables()
    await till.table('Table 2').click()
    await till.tap('Burger')
    await phone.tap(/^Pending/)
    await phone.see(/^Table 2, Pending/, 30_000)
    await till.cancelOrder('The customer left')
    await phone.gone(/^Table 2, /, 30_000)

    await till.goTo('/settings/pairing')
    const unlink = till.page.getByRole('button', { name: 'Unlink' }).first()
    await unlink.click()
    await till.page.getByRole('button', { name: 'Yes, unlink' }).click()
    await phone.see('This device was unlinked', 60_000)
    await eventually(async () => !(await phone.has(/^Table 1, /)))
  } finally {
    await till.stop()
  }
})
