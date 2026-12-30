import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
export const MOBILE_DIR = resolve(here, '../..')
/** The desktop's app tests: their throwaway server, sample data, printer and desktop till are used here too. */
export const DESKTOP_E2E = resolve(process.env.E2E_DESKTOP_DIR || join(MOBILE_DIR, '../mmPosApp'), 'e2e/support')
export const desktop = (file) => import(join(DESKTOP_E2E, file))

export const APP_ID = 'cc.mmpos.mobile'
/** Where the app under test looks for the server: a switchable connection, so a test can cut the internet. */
export const API_PORT = 4200
export const API_URL = `http://127.0.0.1:${API_PORT}`
/** Where a desktop till of the tests listens to linked devices. */
export const LAN_PORT = 46190
/** Where the phone itself listens when it is the main till: the app's own port, on this computer's network. */
export const PHONE_LAN_URL = 'http://127.0.0.1:45678'
export const BUILD_DIR = join(MOBILE_DIR, 'ios/build/e2e')
export const APP_PATH = join(BUILD_DIR, 'Build/Products/Release-iphonesimulator/MMPos.app')
export const OUT_DIR = join(MOBILE_DIR, 'e2e/.results')
export const DEVICE_NAME = process.env.E2E_DEVICE || 'iPhone 18 Pro'
