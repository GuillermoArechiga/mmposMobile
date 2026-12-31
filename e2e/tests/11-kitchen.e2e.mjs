import assert from 'node:assert/strict'
import { addPrinter, eventually, goTo, openSetting, openShift, startPrinter, test, unlock } from '../support/fixtures.mjs'

test('two stations: each prints only what it prepares, a product goes apart from its category, and a deleted one leaves one kitchen', { kind: 'Restaurant' }, async ({ phone, printer }) => {
  const bar = await startPrinter()
  try {
    await addPrinter(phone, printer.port, { name: 'Grill', kind: 'Kitchen' })
    await addPrinter(phone, bar.port, { name: 'Bar', kind: 'Kitchen' })
    await openSetting(phone, 'Kitchens')
    const station = async (name, category, printerName) => {
      await phone.findAndTap('Add station', { button: true, direction: -1 })
      await phone.fill('Name', name)
      await phone.findAndTap('Printer for its tickets', { button: true })
      await phone.tap(printerName, { button: true, index: -1 })
      await phone.turn(category, true)
      await phone.findAndTap('Save', { button: true })
      await phone.find(`Edit: ${name}`)
    }
    await station('Hot', 'Food', 'Grill')
    await station('Drinks bar', 'Drinks', 'Bar')
    // Water is a drink, but the hot station serves it.
    await phone.findAndTap('Edit: Hot', { direction: -1 })
    await phone.fill('Specific products', 'Water')
    await phone.findAndTap(/^Water/, { button: true })
    await phone.find('Remove Water')
    await phone.findAndTap('Save', { button: true })
    await phone.find('Edit: Hot')
    await goTo(phone, 'Dashboard')
    await openShift(phone)
    await phone.tap('Table 1, Free')
    await phone.tap(/^Burger/)
    await phone.tap(/^Cola/)
    await phone.tap(/^Water/)
    await phone.tap(/^View order/)
    await phone.tap('Kitchen', { button: true })
    await eventually(() => printer.tickets.length === 1 && bar.tickets.length === 1, { message: 'both stations have to print' })
    assert.match(printer.tickets[0], /Burger[^]*Water/)
    assert.doesNotMatch(printer.tickets[0], /Cola/)
    assert.match(bar.tickets[0], /Cola/)
    assert.doesNotMatch(bar.tickets[0], /Burger|Water/)

    await openSetting(phone, 'Kitchens')
    for (const name of ['Drinks bar', 'Hot']) {
      await phone.findAndTap(`Delete: ${name}`)
      await phone.tap('Delete', { button: true, index: -1 })
      await phone.gone(`Edit: ${name}`)
    }
    await phone.find('A single kitchen')
  } finally {
    await bar.close()
  }
})

test('order tracking is off until the administrator turns it on, stays after closing the app, and an order nobody prepares yet says nothing', { kind: 'Restaurant' }, async ({ phone }) => {
  const tracking = async () => {
    await openSetting(phone, 'Kitchens')
    return (await phone.find('Order tracking', { toggle: true })).value
  }
  assert.equal(await tracking(), '0')
  await phone.turn('Order tracking', true)
  await phone.close()
  await phone.open()
  await unlock(phone)
  assert.equal(await tracking(), '1')

  // Only a kitchen screen says how far an order is.
  await goTo(phone, 'Dashboard')
  await openShift(phone)
  await phone.tap('Table 1, Free')
  await phone.tap(/^Burger/)
  await phone.tap(/^View order/)
  await phone.see('Kitchen', 15_000, { button: true })
  assert.equal(await phone.has('Not started'), false)

  assert.equal(await tracking(), '1')
  await phone.turn('Order tracking', false)
  await goTo(phone, 'Dashboard')
  assert.equal(await tracking(), '0')
})
