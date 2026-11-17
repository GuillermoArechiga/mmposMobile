/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { isMenuItemActive, isMenuItemEnabled, MENU, menuFor } from './menu.ts'

test('same sections and entries as the web sidebar, in order', () => {
  assert.deepEqual(MENU.map((s) => s.id), ['insights', 'operations', 'admin'])
  assert.deepEqual(MENU.flatMap((s) => s.items.map((i) => i.id)), ['statistics', 'reports', 'expenses', 'orders', 'products', 'inventory', 'locations', 'integrations', 'settings'])
})

test('a super admin only sees the entries the web gives them; empty sections disappear', () => {
  assert.deepEqual(menuFor('SUPER_ADMIN').flatMap((s) => s.items.map((i) => i.id)), ['statistics', 'reports', 'settings'])
  assert.equal(menuFor('ADMIN').flatMap((s) => s.items).length, 9)
  assert.deepEqual(menuFor(null), [])
})

test('home matches only itself; others match their sub-pages; settings also covers users, business and profile', () => {
  const [home] = MENU[0].items
  const settings = MENU[2].items[0]
  assert.equal(isMenuItemActive(home, '/manager'), true)
  assert.equal(isMenuItemActive(home, '/manager/orders'), false)
  assert.equal(isMenuItemActive(MENU[1].items[0], '/manager/orders'), true)
  for (const path of ['/manager/settings', '/manager/users', '/manager/business', '/manager/profile']) assert.equal(isMenuItemActive(settings, path), true, path)
})

test('integrations stay in the menu but are off for now; an entry with no switch is always on', () => {
  const integrations = MENU.flatMap((s) => s.items).find((i) => i.id === 'integrations')!
  assert.equal(isMenuItemEnabled(integrations), false)
  assert.equal(isMenuItemEnabled(integrations, { integrations: true }), true)
  assert.equal(isMenuItemEnabled(MENU[0].items[0]), true)
})
