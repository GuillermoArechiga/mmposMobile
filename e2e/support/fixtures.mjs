import { after, before, test as nodeTest } from 'node:test'
import { setTimeout as sleep } from 'node:timers/promises'
import { API_PORT, desktop } from './env.mjs'
import { becomeMain } from './flows.mjs'
import { Phone } from './phone.mjs'
import { freshInstall } from './simulator.mjs'

const { cloud, seedBusiness, seedFullMenu } = await desktop('seed.mjs')
const { createNetwork } = await desktop('network.mjs')
const { startPrinter } = await desktop('printer.mjs')

export * from './flows.mjs'
export { cloud, seedBusiness, seedFullMenu, sleep, startPrinter }

/** Asks again until `read` answers something true (or no longer throws). For what takes a moment to reach the server. */
export async function eventually(read, { timeout = 45_000, message = 'it did not happen in time' } = {}) {
  const end = Date.now() + timeout
  let last
  while (Date.now() < end) {
    try {
      const value = await read()
      if (value) return value
      last = null
    } catch (err) {
      last = err
    }
    await sleep(500)
  }
  throw new Error(last ? `${message}: ${last.message}` : message)
}

/** What the server has of this business, the newest first. */
export const serverOrders = (shop, where = {}) =>
  cloud.order.findMany({ where: { businessId: shop.businessId, ...where }, include: { items: { include: { modifiers: true } }, payments: true, table: true }, orderBy: { createdAt: 'desc' } })

/** The stock the server has of a product (or of one of its sizes). */
export async function serverStock(itemId, variationId = null) {
  const row = await cloud.inventoryItem.findFirst({ where: { itemId, variationId } })
  return Number(row?.quantity)
}

let phone
let network
before(async () => {
  phone = new Phone(process.env.E2E_UDID)
  network = await createNetwork(API_PORT)
  await phone.start()
})
after(async () => {
  phone?.stop()
  await network?.unplug()
  await cloud.$disconnect()
})

/**
 * One story on the phone. `shop`: a business of its own. `start`: 'fresh' (a phone that never had the app) or 'main'
 * (already the location's main till, unlocked by the admin). `menu: 'full'` adds sizes, extras, weight and open prices.
 */
export function test(name, options, story) {
  const { start = 'main', kind = 'Store', menu = 'basic' } = options
  nodeTest(name, { timeout: 420_000 }, async () => {
    const shop = await seedBusiness()
    if (menu === 'full') await seedFullMenu(shop)
    const printer = await startPrinter()
    try {
      await network.unplug()
      await network.plug()
      await freshInstall(phone.udid)
      await phone.open()
      if (start === 'main') await becomeMain(phone, shop, { kind })
      await story({ phone, shop, printer, network })
    } catch (err) {
      await phone.keepTrace(name, err)
      throw err
    } finally {
      await phone.close()
      await printer.close()
    }
  })
}
