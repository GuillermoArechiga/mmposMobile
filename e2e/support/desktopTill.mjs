import { cpSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { API_URL, LAN_PORT, desktop } from './env.mjs'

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

/** Settings → Link devices → "Phone or tablet": what its PIN says. */
export async function phonePin(till) {
  await till.goTo('/settings/pairing')
  await till.page.getByRole('radio', { name: new RegExp(t('pairing.lanRoleMobile')) }).click()
  await till.button('pairing.lanGeneratePin').click()
  await till.page.getByText(t('pairing.lanWaiting')).waitFor()
  const text = await till.page.locator('main').innerText()
  return text.replaceAll(/(\d)\s(?=\d)/g, '$1').match(/\b\d{6}\b/)[0]
}
