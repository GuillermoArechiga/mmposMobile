/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { join } from 'node:path'
import type { StaffUser } from '../../../shared/lan/staffSession.ts'
import { isMenuItemActive } from '../../shell/domain/menu.ts'
import { MANAGER_SCREENS } from '../../shell/domain/screens.ts'
import { isSimpleRole, MAIN_SCREENS, mainCardsFor, mainMenuFor, mayOpen, settingsCards, settingsHome } from './mainMenu.ts'

// The LAN client keeps its token in a native module; nothing here reads it.
registerHooks({ resolve: (specifier, context, next) => (/^(expo|react-native)/.test(specifier) ? { url: 'data:text/javascript,export default {}', shortCircuit: true } : next(specifier, context)) })
const { answerHere } = await import('../../../shared/lan/rpc.ts')
const { adminRoute } = await import('../../../shared/navigation/adminRoute.ts')

const person = (role: string, permissions: string[]): StaffUser => ({
  id: 'u',
  name: 'Ana',
  lastName: null,
  role,
  locationId: 'loc',
  permissions
})
const ALL = ['sell', 'charge', 'discount', 'cancelOrder', 'editBilled', 'shift', 'expenses', 'receiveStock', 'adjustStock', 'setup']
const admin = person('ADMIN', ALL)
const cashier = person('CASHIER', ['sell', 'charge', 'shift', 'expenses'])
const manager = person('MANAGER', ALL)
const screens = (user: StaffUser) => mainMenuFor(user).flatMap((s) => s.items.map((i) => i.screen))

test('every page file is declared to the navigator, and nothing else (an undeclared page renders black)', () => {
  const files = readdirSync(join(import.meta.dirname, '../../../app/main'))
    .filter((name) => name.endsWith('.tsx') && !name.startsWith('_'))
    .map((name) => name.replace('.tsx', ''))
  assert.deepEqual([...MAIN_SCREENS].sort(), files.sort())
})

test('an administrator gets the desktop dashboard, in its order', () => {
  assert.deepEqual(
    mainCardsFor(admin).map((c) => c.screen),
    ['sell', 'shift', 'items', 'inventory', 'reports', 'settings']
  )
  assert.deepEqual(screens(admin), ['index', 'sell', 'shift', 'items', 'inventory', 'reports', 'settings'])
  assert.deepEqual(
    mainMenuFor(admin).map((section) => section.label),
    [undefined]
  )
  assert.equal(isSimpleRole(mainCardsFor(admin)), false)
})

test('everyone else only what their role may do, whatever address they arrive at', () => {
  assert.deepEqual(screens(cashier), ['index', 'sell', 'shift'])
  assert.equal(isSimpleRole(mainCardsFor(cashier)), true)
  assert.deepEqual(screens(manager), ['index', 'sell', 'shift', 'receive'])
  // Correcting stock is not receiving it, as on the desktop.
  assert.equal(mayOpen(person('CASHIER', ['sell', 'adjustStock']), 'receive'), false)
  assert.deepEqual(
    MAIN_SCREENS.filter((s) => mayOpen(cashier, s)),
    ['index', 'sell', 'shift', 'shift-history', 'device']
  )
  assert.deepEqual(
    MAIN_SCREENS.filter((s) => mayOpen(manager, s) && !mayOpen(cashier, s)),
    ['receive', 'pairing', 'printers', 'customer-display', 'pins']
  )
  assert.deepEqual(mainMenuFor(null), [])
  // Nothing turned on for this role: only the notice saying so.
  assert.deepEqual(mainCardsFor(person('CHEF', [])), [])
  assert.deepEqual([settingsHome(admin), settingsHome(manager)], ['/main/settings', '/main/device'])
})

test('every settings page has its card, and tables and kitchens are only a restaurant’s', () => {
  // Settings.jsx, card by card.
  assert.deepEqual(
    settingsCards(true).map((card) => card.screen),
    ['users', 'device', 'pairing', 'business', 'locations', 'printers', 'customer-display', 'tables', 'kitchen', 'payments', 'taxes', 'updates', 'integrations', 'backups']
  )
  assert.deepEqual(
    settingsCards(true)
      .filter((card) => !settingsCards(false).includes(card))
      .map((card) => card.screen),
    ['tables', 'kitchen']
  )
  for (const card of settingsCards(true)) assert.ok(mayOpen(admin, card.screen), card.screen)
})

test('one entry is lit on every page, and home only on its own', () => {
  const items = mainMenuFor(person('ADMIN', ALL)).flatMap((s) => s.items)
  for (const screen of MAIN_SCREENS.filter((s) => mayOpen(admin, s))) {
    const path = screen === 'index' ? '/main' : `/main/${screen}`
    assert.equal(items.filter((item) => isMenuItemActive(item, path)).length, 1, path)
  }
})

test('links between admin pages stay inside the main, where each of them exists', () => {
  assert.equal(adminRoute('/manager/users'), '/manager/users')
  answerHere({} as never)
  assert.equal(adminRoute('/manager/users'), '/main/users')
  answerHere(null)
  for (const name of ['users', 'business', 'locations', 'items', 'inventory', 'quick-inventory', 'settings'] as const) {
    assert.ok((MAIN_SCREENS as readonly string[]).includes(name) && (MANAGER_SCREENS as readonly string[]).includes(name), name)
  }
})
