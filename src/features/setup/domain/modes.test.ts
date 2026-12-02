/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DEVICE_MODES, MODE_DEFINITIONS, MODE_ROUTES, SETUP_ROUTE, isDeviceMode, startRouteFor } from './modes.ts'
import { resources } from '../../../i18n/resources.ts'

test('every mode is defined once, with its own route', () => {
  assert.deepEqual(
    MODE_DEFINITIONS.map((m) => m.id),
    [...DEVICE_MODES]
  )
  assert.equal(new Set(MODE_DEFINITIONS.map((m) => m.route)).size, DEVICE_MODES.length)
})

test('manager, the handheld POS and the kitchen display are built; the second display is still on the plan', () => {
  const available = MODE_DEFINITIONS.filter((m) => m.available).map((m) => m.id)
  assert.deepEqual(available, ['manager', 'handheld', 'kitchen'])
})

test('there is no "main" or cloud-login mode: these are all LAN secondaries (D17)', () => {
  assert.equal((DEVICE_MODES as readonly string[]).includes('main'), false)
  assert.equal((DEVICE_MODES as readonly string[]).includes('admin'), false)
})

test('the app opens on the chosen mode, or the picker when there is none / it is invalid', () => {
  assert.equal(startRouteFor('kitchen'), '/kitchen')
  assert.equal(startRouteFor('manager'), MODE_ROUTES.manager)
  assert.equal(startRouteFor(null), SETUP_ROUTE)
  assert.equal(startRouteFor('cashier'), SETUP_ROUTE)
  assert.equal(startRouteFor('admin'), SETUP_ROUTE) // the old name from before D17
  assert.equal(isDeviceMode('display'), true)
})

test('every mode has words in both languages, and every unbuilt one a "coming soon" line', () => {
  for (const lang of ['es', 'en'] as const) {
    for (const mode of MODE_DEFINITIONS) {
      assert.ok(resources[lang].setup.modes[mode.id].title, `${lang} ${mode.id} title`)
      assert.ok(resources[lang].setup.modes[mode.id].description, `${lang} ${mode.id} description`)
      if (!mode.available) {
        const comingSoon = resources[lang].setup.comingSoon as Record<string, string>
        assert.ok(comingSoon[mode.id], `${lang} ${mode.id} coming soon`)
      }
    }
  }
})
