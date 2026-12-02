/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DEVICE_MODES, MODE_DEFINITIONS, MODE_ROUTES, SETUP_ROUTE, isDeviceMode, isModeOffFor, startRouteFor } from './modes.ts'
import { resources } from '../../../i18n/resources.ts'

test('every mode is defined once, with its own route', () => {
  assert.deepEqual(
    MODE_DEFINITIONS.map((m) => m.id),
    [...DEVICE_MODES]
  )
  assert.equal(new Set(MODE_DEFINITIONS.map((m) => m.route)).size, DEVICE_MODES.length)
})

test('every mode is built: manager, the handheld POS, quick inventory, the kitchen display and the secondary display', () => {
  const available = MODE_DEFINITIONS.filter((m) => m.available).map((m) => m.id)
  assert.deepEqual(available, ['manager', 'handheld', 'inventory', 'kitchen', 'display'])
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

test('the kind of main turns off what it has no use for: the secondary screen in a restaurant, the kitchen in a store', () => {
  const off = (posType: string | null) => DEVICE_MODES.filter((mode) => isModeOffFor(mode, posType))
  assert.deepEqual(off('restaurant'), ['display'])
  assert.deepEqual(off('RETAIL'), ['kitchen'])
  assert.deepEqual(off(null), [])
  // Both kinds of business keep stock.
  assert.equal(isModeOffFor('inventory', 'RESTAURANT') || isModeOffFor('inventory', 'RETAIL'), false)
})

test('every mode has words in both languages', () => {
  for (const lang of ['es', 'en'] as const) {
    for (const mode of MODE_DEFINITIONS) {
      assert.ok(resources[lang].setup.modes[mode.id].title, `${lang} ${mode.id} title`)
      assert.ok(resources[lang].setup.modes[mode.id].description, `${lang} ${mode.id} description`)
    }
  }
})
