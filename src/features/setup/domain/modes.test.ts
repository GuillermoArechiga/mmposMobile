/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DEVICE_MODES, MODE_DEFINITIONS, MODE_ROUTES, SETUP_ROUTE, isDeviceMode, isModeOffFor, menuGroups, offeredModes, startRouteFor } from './modes.ts'
import { resources } from '../../../i18n/resources.ts'

test('every mode is defined once, with its own route', () => {
  assert.deepEqual(
    MODE_DEFINITIONS.map((m) => m.id),
    [...DEVICE_MODES]
  )
  assert.equal(new Set(MODE_DEFINITIONS.map((m) => m.route)).size, DEVICE_MODES.length)
})

test('every mode is built: manager, the main POS (behind its switch), the handheld POS, quick inventory, the kitchen display and the secondary display', () => {
  const available = MODE_DEFINITIONS.filter((m) => m.available).map((m) => m.id)
  assert.deepEqual(available, ['manager', 'main', 'handheld', 'inventory', 'kitchen', 'display'])
})

test('the main POS is only offered, and only reopened, while its switch is on (D32)', () => {
  const off = { integrations: false, mainPos: false }
  const on = { integrations: false, mainPos: true }
  assert.equal(offeredModes(off).some((m) => m.id === 'main'), false)
  assert.equal(offeredModes(on).some((m) => m.id === 'main'), true)
  assert.equal(startRouteFor('main', off), SETUP_ROUTE)
  assert.equal(startRouteFor('main', on), MODE_ROUTES.main)
  assert.equal(offeredModes(off).length, DEVICE_MODES.length - 1)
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

test('the main menu puts each mode under what it needs, and what the phone already has first', () => {
  const features = { integrations: false, mainPos: true }
  const menu = (state: Parameters<typeof menuGroups>[0]) => menuGroups(state, features).map((g) => [g.needs, g.ready, g.modes.map((m) => m.id).join(' ')])
  assert.deepEqual(menu({ linked: false, signedIn: false, posType: null }), [
    ['account', false, 'manager main'],
    ['main', false, 'handheld inventory kitchen display']
  ])
  assert.deepEqual(menu({ linked: true, signedIn: false, posType: 'RESTAURANT' }), [
    ['main', true, 'handheld inventory kitchen'],
    ['account', false, 'manager main']
  ])
  assert.deepEqual(menu({ linked: true, signedIn: true, posType: 'RETAIL' }), [
    ['account', true, 'manager main'],
    ['main', true, 'handheld inventory display']
  ])
})

test('every mode has words in both languages', () => {
  for (const lang of ['es', 'en'] as const) {
    for (const mode of MODE_DEFINITIONS) {
      assert.ok(resources[lang].setup.modes[mode.id].title, `${lang} ${mode.id} title`)
      assert.ok(resources[lang].setup.modes[mode.id].description, `${lang} ${mode.id} description`)
    }
  }
})
