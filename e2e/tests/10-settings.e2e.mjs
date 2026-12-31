import assert from 'node:assert/strict'
import { ADMIN_PIN, addPrinter, addStaff, allSent, changePerson, cloud, eventually, goTo, openSetting, openShift, payCash, pick, saleDone, serverOrders, startPrinter, test, unlock } from '../support/fixtures.mjs'

const lastSale = (shop, count = 1) =>
  eventually(async () => {
    const orders = await serverOrders(shop, { status: 'PAID' })
    return orders.length === count && orders[0]
  })
const sell = async (phone, product, charge) => {
  await pick(phone, product)
  await phone.tap(`Charge ${charge}`)
  await payCash(phone)
  await saleDone(phone)
}

/** Only for who may set up the till without being an administrator, who has it in Users. */
const openStaffPins = async (phone) => {
  await phone.tap(/^This device/)
  await phone.findAndTap('Staff PINs')
}

test('every page of the settings opens and says what it is for', { kind: 'Restaurant' }, async ({ phone }) => {
  for (const [page, proof] of [
    ['Users', 'Permissions'],
    ['Device', 'This Terminal'],
    ['Link devices', 'No device is linked yet.'],
    ['Business Info', 'Business Name'],
    ['Locations', /^Downtown, DT/],
    ['Printers', 'No printers configured'],
    ['Tables', /^Table 1/],
    ['Kitchens', 'A single kitchen'],
    ['Payments', 'Available Methods'],
    ['Taxes', 'Default Tax Rate'],
    ['Integrations', 'There are no integrations for your country yet'],
    ['Backups', 'Unsent changes'],
    ['Customer display', 'Pair devices'],
    ['App Updates', 'Installed version']
  ]) {
    await openSetting(phone, page)
    await phone.find(proof)
    assert.equal(await phone.has(/went wrong|could not|couldn’t/i), false, page)
  }
})

test('taxes and payment methods: added on top or included, over 100 is refused, and a method turned off is not offered', {}, async ({ phone, shop }) => {
  await openSetting(phone, 'Taxes')
  await phone.findAndTap(/^Tax Exclusive\./)
  await phone.fill(/^Rate|^Tax rate/i, '16', { direction: -1 })
  await openSetting(phone, 'Payments')
  await phone.fill('CARD', 'Terminal')
  await goTo(phone, 'Dashboard')
  await openShift(phone)
  await sell(phone, 'Burger', '$139.20')
  const order = await lastSale(shop)
  assert.deepEqual([Number(order.tax), Number(order.total)], [19.2, 139.2])

  await openSetting(phone, 'Taxes')
  await phone.fill(/^Rate|^Tax rate/i, '150')
  await phone.find(/between 0 and 100/)
  await phone.fill(/^Rate|^Tax rate/i, '')
  await goTo(phone, 'Point of Sale')
  await pick(phone, 'Burger')
  await phone.tap('Charge $120.00')
  await phone.see('Terminal', 15_000, { button: true })
  await phone.tap('Close', { button: true })
  await phone.tap('Cancel order')
  await phone.fill(/^Reason for cancellation/, 'Only looking')
  await phone.findAndTap('Confirm cancellation')
  await saleDone(phone)

  await openSetting(phone, 'Payments')
  const card = await phone.find('CARD', { field: true })
  // Its switch is the first one below the name.
  const [own] = (await phone.elements()).filter((e) => e.label === 'Enabled' && e.kind === 40 && e.y > card.y).sort((a, b) => a.y - b.y)
  await phone.tapAt(own.x + own.w / 2, own.y + own.h / 2)
  await phone.find('Disabled', { toggle: true })
  await goTo(phone, 'Point of Sale')
  await pick(phone, 'Burger')
  await phone.tap('Charge $120.00')
  await phone.see('Cash', 15_000, { button: true })
  assert.equal(await phone.has('Terminal', { offScreen: true }), false)
})

test('tables: added in an area, renamed, hidden from the sales page, and the same name twice is refused', { kind: 'Restaurant' }, async ({ phone, shop }) => {
  await openSetting(phone, 'Tables')
  await phone.tap(/^Areas/)
  await phone.tap('Add area', { button: true })
  await phone.fill('Area name', 'Patio')
  // The keyboard covers the button, and there is another with that name on the page behind.
  await phone.enter()
  await phone.findAndTap('Add area', { button: true, index: -1 })
  await phone.see('Edit: Patio')
  await phone.tap(/^Tables, \d/)
  await phone.tap('Add Table', { button: true })
  await phone.fill('Name', 'Patio 1')
  // The keyboard covers the button, and there is another with that name on the page behind.
  await phone.enter()
  await phone.tap('Seats +1')
  await phone.findAndTap('Area', { button: true })
  await phone.tap('Patio', { button: true, index: -1 })
  await phone.findAndTap('Add Table', { button: true, index: -1 })
  await phone.findAndTap('Edit: Patio 1', { button: true })
  await phone.fill('Name', 'Terrace 1')
  await phone.enter()
  await phone.see('All changes saved', 20_000)
  await phone.tap('Close', { button: true })
  await phone.find('Edit: Terrace 1')
  await phone.tap('Add Table', { button: true })
  await phone.fill('Name', 'Terrace 1')
  await phone.enter()
  await phone.findAndTap('Add Table', { button: true, index: -1 })
  await phone.see('A table with that name already exists.')
  await phone.findAndTap('Cancel', { button: true })
  await phone.turn('Show on the POS: Table 2', false)
  await allSent(phone)
  const made = await eventually(() => cloud.restaurantTable.findFirst({ where: { locationId: shop.locationId, name: 'Terrace 1' } }))
  assert.ok(made.areaId)
  await goTo(phone, 'Dashboard')
  await openShift(phone)
  // Each area has its own tab.
  await phone.see('Terrace 1, Free')
  await phone.tap(/^No area/, { button: true })
  await phone.see('Table 1, Free')
  assert.equal(await phone.has('Terrace 1, Free', { offScreen: true }), false)
  assert.equal(await phone.has('Table 2, Free', { offScreen: true }), false)
})

test('the printer form: a wrong address and a missing name are pointed out, it is edited, and removed', {}, async ({ phone, printer }) => {
  const back = await startPrinter()
  try {
    await openSetting(phone, 'Printers')
    await phone.findAndTap('Add Printer', { button: true })
    await phone.fill('Printer address', 'nothing')
    await phone.findAndTap('Add Printer', { button: true, index: -1 })
    await phone.find('Type an address like 192.168.1.50')
    await phone.find('Enter a name.')
    await addPrinter(phone, printer.port)
    await phone.tap('Edit: Counter')
    await phone.findAndTap('Print a test', { button: true })
    await eventually(() => printer.tickets.length === 1, { message: 'the test did not print' })
    await phone.findAndTap('2')
    await addPrinter(phone, back.port, { name: 'Back' })
    await phone.findAndTap('Set as default printer: Back')
    await goTo(phone, 'Dashboard')
    await openShift(phone)
    await sell(phone, 'Cola', '$25.00')
    await eventually(() => back.tickets.length === 1, { message: 'the default printer printed nothing' })

    // Without the default one, the other prints: twice, as it says.
    await openSetting(phone, 'Printers')
    await phone.findAndTap('Delete: Back')
    await phone.tap('Delete', { button: true, index: -1 })
    await phone.gone('Edit: Back')
    await goTo(phone, 'Point of Sale')
    await sell(phone, 'Cola', '$25.00')
    await eventually(() => printer.tickets.join('').split('Cola').length - 1 >= 2, { message: 'it did not print two copies' })
  } finally {
    await back.close()
  }
})

const CASHIER = '4141'
const WAITER = '3131'
test('what each role may do: a cashier gives discounts once allowed, a waiter does not charge once it is turned off, and it is restored', { kind: 'Restaurant', before: async (shop) => {
  await addStaff(shop, { role: 'CASHIER', pin: CASHIER, name: 'Carla' })
  await addStaff(shop, { role: 'WAITER', pin: WAITER, name: 'Diego' })
} }, async ({ phone, shop }) => {
  const permissions = async () => {
    await openSetting(phone, 'Users')
    await phone.tap('Permissions')
  }
  const table = async (person) => {
    await changePerson(phone, person)
    await goTo(phone, 'Point of Sale')
    await phone.tap(/^Table 1, /)
    if (!(await phone.has('Request bill'))) await phone.tap(/^View order/)
  }
  await openShift(phone)
  await phone.tap('Table 1, Free')
  await phone.tap(/^Burger/)
  await phone.tap(/^View order/)
  await phone.see('Discount')
  await table(CASHIER)
  assert.equal(await phone.has('Discount'), false)
  assert.equal(await phone.has('Cancel order'), false)

  await changePerson(phone, ADMIN_PIN)
  await permissions()
  await phone.tap('Cashier')
  await phone.turn('Give discounts', true)
  await phone.tap('Waiter')
  await phone.turn('Take payments', false)
  await eventually(async () => JSON.parse((await cloud.business.findUnique({ where: { id: shop.businessId } })).rolePermissions ?? '{}').CASHIER?.discount === true)

  await table(CASHIER)
  await phone.see('Discount')
  await table(WAITER)
  const charge = await phone.see(/^Charge \$/)
  assert.equal(charge.enabled, false)

  await changePerson(phone, ADMIN_PIN)
  await permissions()
  await phone.findAndTap('Restore defaults', { button: true })
  await table(WAITER)
  assert.equal((await phone.see(/^Charge \$/)).enabled, true)
  await table(CASHIER)
  assert.equal(await phone.has('Discount'), false)
})

test('staff PINs: a manager gives them, a repeated one is refused, they are removed, and the administrator’s is out of reach', { before: async (shop) => {
  await addStaff(shop, { role: 'MANAGER', name: 'Mara', pin: '1357' })
  await addStaff(shop, { role: 'CASHIER', name: 'Carla' })
} }, async ({ phone }) => {
  await changePerson(phone, '1357')
  await openStaffPins(phone)
  await phone.find('Has a PIN')
  assert.equal(await phone.has(/PIN (for|of) Ana/, { offScreen: true }), false)
  await phone.findAndTap(/^Set a PIN for Carla/)
  await phone.see(/^New PIN for Carla/)
  const chooses = async (pin) => {
    await phone.see('Choose a 4-digit PIN')
    await phone.keys(pin)
    await phone.see('Type it again')
    await phone.keys(pin)
  }
  await chooses('1357')
  await phone.see('Someone already uses that PIN. Choose another.')
  await chooses('3691')
  await phone.find(/^The PIN of Carla.* was saved/)
  await changePerson(phone, '3691')
  await changePerson(phone, '1357')
  await openStaffPins(phone)
  await phone.findAndTap(/^Remove the PIN of Carla/)
  await phone.see(/^Remove the PIN of Carla.*\?$/)
  await phone.tap('Remove PIN', { button: true, index: -1 })
  await phone.find('No PIN')
  await phone.tap('Lock terminal')
  await phone.see('Enter your PIN')
  await phone.keys('3691')
  await phone.see('Wrong PIN.')
})

test('this device: its name reaches the server; downloading the data again needs internet and loses nothing', {}, async ({ phone, shop, network }) => {
  await openShift(phone)
  await sell(phone, 'Cola', '$25.00')
  await lastSale(shop)
  await openSetting(phone, 'Device')
  await phone.fill('Name', 'Front phone')
  await eventually(async () => (await cloud.device.findFirst({ where: { businessId: shop.businessId } })).name === 'Front phone')
  await network.unplug()
  const again = async () => {
    await phone.findAndTap('Resync data', { button: true })
    await phone.see(/^Pending changes are sent first/)
    await phone.tap('Resync data', { button: true, index: -1 })
  }
  await again()
  await phone.find(/Nothing was deleted|Could not resync/)
  await network.plug()
  await again()
  await phone.see(/^(Enter your PIN|Menu|Resync data)$/, 90_000)
  if (await phone.has('Enter your PIN')) await unlock(phone)
  await goTo(phone, 'Reports')
  await phone.find(/\$25\.00/)
  await goTo(phone, 'Point of Sale')
  await sell(phone, 'Cola', '$25.00')
  await lastSale(shop, 2)
})

test('a second location is added on the phone; its own stays on; the business details reach the server', {}, async ({ phone, shop }) => {
  await openSetting(phone, 'Locations')
  await phone.findAndTap('Add Location', { button: true })
  await phone.fill('Name *', 'North')
  await phone.findAndTap('Save Location', { button: true })
  await eventually(() => cloud.location.findFirst({ where: { businessId: shop.businessId, name: 'North' } }))
  await phone.findAndTap(/^Downtown, /, { button: true, direction: -1 })
  await phone.find('This device sells at this location: it cannot be turned off.')
  await phone.tap('Active location', { toggle: true })
  assert.equal((await phone.find('Active location', { toggle: true })).value, '1')
  await phone.tap('Back', { button: true })
  await phone.findAndTap('Disable', { button: true, index: -1 })
  await phone.find('This device sells at that location, so it cannot be turned off here.', { direction: -1 })
  await phone.find('Downtown, DT, This device, Active')
  await openSetting(phone, 'Business Info')
  await phone.fill('Address', '5 Main Street')
  await eventually(async () => (await cloud.business.findUnique({ where: { id: shop.businessId } })).address === '5 Main Street')
})
