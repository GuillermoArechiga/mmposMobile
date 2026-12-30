import { cpSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { API_URL, DESKTOP_E2E, LAN_PORT, PHONE_LAN_URL, desktop } from './env.mjs'

const { BUILD_DIR, BUILD_URL, TMP_DIR } = await desktop('env.mjs')
const { Till } = await desktop('till.mjs')
const { t } = await desktop('text.mjs')

let app = null
/** The desktop app the tests built, talking to the same server as the phone. */
function wiredApp() {
  if (app) return app
  app = mkdtempSync(join(TMP_DIR, 'app-phone-'))
  cpSync(BUILD_DIR, app, { recursive: true })
  for (const folder of ['main', 'preload', 'renderer/assets']) {
    for (const name of readdirSync(join(app, folder)).filter((file) => file.endsWith('.js'))) {
      const file = join(app, folder, name)
      writeFileSync(file, readFileSync(file, 'utf8').replaceAll(BUILD_URL, API_URL))
    }
  }
  // Whatever is plugged into this computer: the offer to use a second monitor covers the buttons below it.
  const main = join(app, 'main/index.js')
  writeFileSync(main, `{\n${readFileSync(join(DESKTOP_E2E, 'oneMonitor.cjs'), 'utf8')}}\n${readFileSync(main, 'utf8')}`)
  return app
}

/** A real desktop till, set up as the main of the shop. The phone finds it as if it were on its Wi-Fi. */
export async function startDesktopTill(shop, { kind = 'Store' } = {}) {
  const till = new Till({ buildDir: wiredApp(), dataDir: mkdtempSync(join(TMP_DIR, 'till-')), lanPort: LAN_PORT })
  await till.start()
  await till.setUp(shop)
  if (kind === 'Restaurant') await till.becomeRestaurant()
  return till
}

/** Another shop's computer that took the address of the main: it does not know this phone. */
export async function startStranger() {
  const till = new Till({ buildDir: wiredApp(), dataDir: mkdtempSync(join(TMP_DIR, 'till-')), lanPort: LAN_PORT })
  await till.start()
  await till.chooseMain()
  return till
}

/** A second computer, linked as a till to the phone, which is the main. */
export async function startStationOf(phonePairingPin) {
  // It listens to nobody, but two copies on one computer cannot share a port.
  const station = new Till({ buildDir: wiredApp(), dataDir: mkdtempSync(join(TMP_DIR, 'till-')), lanPort: LAN_PORT + 10 })
  await station.start()
  // Two programs on one computer cannot find each other by broadcast, so the address is given here.
  await station.page.evaluate(
    async (data) => {
      await window.api.localNet.pairWithMain(data)
      await window.db.setup.set({ deviceRole: 'terminal', serverUrl: data.serverUrl })
    },
    { serverUrl: PHONE_LAN_URL, pin: phonePairingPin, deviceId: station.deviceId, deviceName: 'Counter 2' }
  )
  await station.page.reload()
  await station.page.getByRole('button', { name: t('station.typeTitle') }).click()
  await station.unlock()
  return station
}

/** Until the desktop till shows that text (or, with `gone`, no longer does). */
export const tillSays = (till, key, { gone = false } = {}) =>
  till.page.getByText(t(key)).first().waitFor({ state: gone ? 'hidden' : 'visible', timeout: 90_000 })

/** Settings → Link devices → "Phone or tablet": what its PIN says. */
export async function phonePin(till) {
  await till.goTo('/settings/pairing')
  await till.page.getByRole('radio', { name: new RegExp(t('pairing.lanRoleMobile')) }).click()
  await till.button('pairing.lanGeneratePin').click()
  await till.page.getByText(t('pairing.lanWaiting')).waitFor()
  const text = await till.page.locator('main').innerText()
  return text.replaceAll(/(\d)\s(?=\d)/g, '$1').match(/\b\d{6}\b/)[0]
}
