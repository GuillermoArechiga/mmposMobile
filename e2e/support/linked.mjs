import { phonePin, startDesktopTill } from './desktopTill.mjs'
import { test } from './fixtures.mjs'

/** A story with a desktop till as the main and the phone still to be linked. */
export const linkedTest = (name, { kind, mode, before }, story) =>
  test(name, { start: 'fresh', before }, async ({ phone, shop, network }) => {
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
