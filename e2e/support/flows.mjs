import { desktop } from './env.mjs'

export const { ADMIN_PIN, CASHIER_PIN, DEFAULT_PIN, PASSWORD } = await desktop('seed.mjs')

/** Email and password, as an owner types them. */
export async function signIn(phone, { email, password = PASSWORD }) {
  await phone.see('Sign In', 30_000)
  await phone.tap('Email')
  await phone.fill('Email address', email)
  await phone.fill('Password', password)
  await phone.tap('Sign In')
}

export async function unlock(phone, pin = ADMIN_PIN) {
  await phone.see('Enter your PIN', 60_000)
  await phone.keys(pin)
  // On a computer short of memory the simulator stops for a moment, and a touch never gets to the app.
  if (await phone.gone('Enter your PIN', 8000).catch(() => true)) {
    await phone.tap('Clear all')
    await phone.keys(pin)
    await phone.gone('Enter your PIN')
  }
}

/** Ends at the PIN. The window where iOS offers to keep the password can open over the button and take the touch. */
export async function pressUseAsMain(phone) {
  const windows = phone.passwordWindows
  await phone.findAndTap('Use as main')
  const asked = await phone.see('Enter your PIN', 20_000).then(() => true, () => false)
  if (asked) return
  if (phone.passwordWindows > windows && (await phone.has('Use as main', { button: true }))) await phone.tap('Use as main')
  await phone.see('Enter your PIN', 60_000)
}

/** From the first screen to the unlocked till of its location. */
export async function becomeMain(phone, shop, { kind = 'Store' } = {}) {
  await phone.tap('Main POS')
  await signIn(phone, { email: shop.admin.email })
  await phone.see(/^Which location is this/, 30_000)
  await phone.tap(kind)
  // With several locations, none is chosen beforehand.
  if (!(await phone.find('Use as main', { button: true })).enabled) {
    await phone.findAndTap('Location', { button: true })
    await phone.tap(new RegExp(shop.location.name), { button: true })
  }
  await pressUseAsMain(phone)
  await unlock(phone)
}

/** A page of the main's side menu, by its name. */
export async function goTo(phone, page) {
  await phone.see(/^(Menu|Back|Close)$/, 15_000, { button: true })
  // An open sheet, like the order of a table, covers them.
  if (!(await phone.has(/^(Menu|Back)$/, { button: true }))) await phone.tap('Close', { button: true })
  await phone.see(/^(Menu|Back)$/, 15_000, { button: true })
  // A page inside another one has "Back" where the menu goes.
  for (let i = 0; i < 3 && !(await phone.has('Menu', { button: true })); i++) {
    await phone.tap('Back', { button: true })
    await phone.gone('Back', 3000).catch(() => {})
  }
  await phone.tap('Menu', { button: true })
  await phone.see('Logout')
  await phone.findAndTap(page, { button: true })
  await phone.gone('Logout')
}

/** A page of the main's Settings, by the beginning of its name. */
export async function openSetting(phone, name) {
  await goTo(phone, 'Settings')
  await phone.findAndTap(new RegExp(`^${name}\\.`), { button: true })
}

/** Someone else takes the till. */
export async function changePerson(phone, pin) {
  // An open sheet, like the order of a table, covers it.
  await phone.see(/^(Lock terminal|Close)$/, 15_000, { button: true })
  if (!(await phone.has('Lock terminal'))) await phone.tap('Close', { button: true })
  await phone.tap('Lock terminal')
  await unlock(phone, pin)
}

/** Opens the shift with that starting cash and goes to sell. */
export async function openShift(phone, cash = 500) {
  await phone.findAndTap('Open shift', { button: true })
  await phone.see('No active shift')
  await phone.tap('Open shift', { button: true })
  await phone.see('Starting cash')
  if (cash) await phone.keys(Math.round(cash * 100))
  await phone.tap('Open', { button: true })
  await phone.see(/^Opened by/)
  await goTo(phone, 'Point of Sale')
}

/** Finds a product in the store's sale page and touches it. */
export async function pick(phone, name) {
  await phone.fill('Search a product', name)
  await phone.tap(name, { button: true })
}

export async function payCash(phone, received) {
  await phone.tap('Cash', { button: true })
  if (received) await phone.fill('Customer pays', received)
  else await phone.tap(/^\$/, { button: true })
  await phone.tap('Confirm payment')
}

/** Until the store's sale page is empty again: the sale was charged, put on hold or canceled. The keyboard may cover the text. */
export const saleDone = (phone) => phone.see('No products added. Scan or search one to start the sale.', 15_000, { offScreen: true })

/** A network printer, added in Settings. `kind`: 'Receipts' or 'Kitchen'. */
export async function addPrinter(phone, port, { name = 'Counter', kind = 'Receipts' } = {}) {
  await goTo(phone, 'Settings')
  await phone.findAndTap(/^Printers/, { button: true })
  await phone.tap('Add Printer', { button: true })
  await phone.findAndTap(new RegExp(`^${kind}`))
  await phone.fill('Printer address', `127.0.0.1:${port}`)
  await phone.fill('Name *', name)
  await phone.findAndTap('Add Printer', { button: true, index: -1 })
  await phone.see(`Edit: ${name}`)
}

/** Sends and fetches now, in the page of this device, and goes back to sell. */
export async function syncNow(phone) {
  await phone.tap(/^This device/)
  await phone.findAndTap('Sync now')
  await allSent(phone)
  await goTo(phone, 'Point of Sale')
}

/** Everything the till had to send has arrived. */
export const allSent = (phone) => phone.see('This device: everything sent', 60_000)
