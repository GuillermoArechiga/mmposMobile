/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { AppError } from '../../../shared/api/errors.ts'
import { resetAllStores } from '../../../shared/store/resettable.ts'
import { isOtherBusiness, parseClaimed, type MainTarget } from '../domain/mainClaim.ts'
import type { MainInfo } from '../schemas.ts'
import { createMainStore } from './createMainStore.ts'

const target: MainTarget = { businessId: 'b1', locationId: 'loc', locationName: 'Centro', posType: 'RETAIL' }
const info = (name: string): MainInfo => ({ name, lastSeenAt: null, appVersion: null, claimedAt: null })

/** The server's rule: a location has one main. `me` is this device. */
function setup(initialMain: string | null = null) {
  const server = { main: initialMain, online: true, releases: 0 }
  const local = { unsent: 0 as number | null, wiped: 0 }
  const saved = new Map<string, string>()
  const online = () => {
    if (!server.online) throw new AppError('NETWORK')
  }
  const service = {
    async status() {
      online()
      return { isMain: server.main === 'me', main: server.main && server.main !== 'me' ? info(server.main) : null }
    },
    async claim() {
      online()
      if (server.main && server.main !== 'me') throw new AppError('VALIDATION', null, 'MAIN_ALREADY_ASSIGNED', { main: info(server.main) })
      server.main = 'me'
      return { deviceId: 'd1' }
    },
    async transfer(_: MainTarget, password: string) {
      online()
      if (password !== 'good') throw new AppError('VALIDATION', null, 'INVALID_CREDENTIALS')
      server.main = 'me'
      return { deviceId: 'd1' }
    },
    async release() {
      online()
      server.releases++
      if (server.main === 'me') server.main = null
    }
  }
  const open = () =>
    createMainStore({
      service,
      meta: async () => ({
        get: async (key) => saved.get(key) ?? null,
        set: async (key, value) => void saved.set(key, value),
        delete: async (key) => void saved.delete(key)
      }),
      data: { unsent: async () => local.unsent, wipe: async () => void local.wiped++ }
    })
  return { server, local, saved, open, store: open() }
}

test('a free location becomes ours, and is still ours after closing the app without internet', async () => {
  const { server, store, open } = setup()
  await store.getState().claim(target)
  assert.equal(store.getState().claimed?.locationId, 'loc')

  server.online = false
  const reopened = open()
  await reopened.getState().hydrate()
  await reopened.getState().check()
  assert.equal(reopened.getState().claimed?.deviceId, 'd1')
  assert.equal(reopened.getState().conflict, null)
})

test('a location that already has a main is refused and names it', async () => {
  const { store, saved } = setup('Caja')
  await store.getState().claim(target)
  const { claimed, conflict } = store.getState()
  assert.equal(claimed, null)
  assert.equal(conflict?.main.name, 'Caja')
  assert.equal(conflict?.source, 'setup')
  assert.equal(saved.size, 0)
})

test('offline, a device never becomes the main', async () => {
  const { server, store, saved } = setup()
  server.online = false
  await store.getState().claim(target)
  assert.equal(store.getState().claimed, null)
  assert.equal(store.getState().error, 'offline')
  assert.equal(saved.size, 0)
})

test('taking over needs the right password', async () => {
  const { store } = setup('Caja')
  await store.getState().claim(target)
  await store.getState().transfer('bad')
  assert.equal(store.getState().error, 'wrongPassword')
  assert.equal(store.getState().conflict?.main.name, 'Caja')
  assert.equal(store.getState().claimed, null)

  await store.getState().transfer('good')
  assert.equal(store.getState().conflict, null)
  assert.equal(store.getState().claimed?.locationId, 'loc')
})

test('replaced by another device: the check says so, and leaving does not touch the new main', async () => {
  const { server, store, saved } = setup()
  await store.getState().claim(target)
  server.main = 'iPad'
  await store.getState().check()
  assert.equal(store.getState().conflict?.source, 'startup')
  server.online = false
  assert.equal(await store.getState().leave(), true)
  assert.equal(server.main, 'iPad')
  assert.equal(server.releases, 0)
  assert.equal(saved.size, 0)
})

test('leaving frees the location, but not while offline: it would stay taken by a device nobody uses', async () => {
  const { server, store } = setup()
  await store.getState().claim(target)
  server.online = false
  assert.equal(await store.getState().leave(), false)
  assert.equal(store.getState().claimed?.locationId, 'loc')
  assert.equal(store.getState().error, 'offline')
  server.online = true
  assert.equal(await store.getState().leave(), true)
  assert.equal(server.main, null)
  assert.equal(store.getState().claimed, null)
})

test('leaving is refused while there are unsent sales, unless the person chooses to lose them', async () => {
  const { server, local, store } = setup()
  await store.getState().claim(target)
  local.unsent = 3
  assert.equal(await store.getState().leave(), false)
  assert.equal(store.getState().error, 'unsent')
  assert.equal(store.getState().unsent, 3)
  local.unsent = null
  assert.equal(await store.getState().leave(), false)
  assert.equal(store.getState().error, 'unreadable')
  assert.equal(server.main, 'me')
  assert.equal(local.wiped, 0)

  assert.equal(await store.getState().leave({ discard: true }), true)
  assert.equal(server.main, null)
  assert.equal(local.wiped, 1)
})

test('a replaced device can leave without freeing a location that is not its own', async () => {
  const { server, store } = setup()
  await store.getState().claim(target)
  server.main = 'iPad'
  await store.getState().check()
  assert.equal(await store.getState().leave(), true)
  assert.equal(server.main, 'iPad')
})

test('a device that could not free its location keeps its data', async () => {
  const { server, local, store } = setup()
  await store.getState().claim(target)
  server.online = false
  assert.equal(await store.getState().leave({ discard: true }), false)
  assert.equal(local.wiped, 0)
})

test('the way out when nothing else works: offline and with unsent sales', async () => {
  const { server, local, saved, store } = setup()
  await store.getState().claim(target)
  local.unsent = 3
  server.online = false
  assert.equal(await store.getState().leave({ force: true }), true)
  assert.equal(local.wiped, 1)
  assert.equal(saved.size, 0)
  assert.equal(store.getState().claimed, null)
  // The server still has it as the main: the next device takes over with the password.
  assert.equal(server.main, 'me')
})

test('leaving while a check is still asking does not take the location back', async () => {
  const { server, store } = setup()
  await store.getState().claim(target)
  server.main = null
  await Promise.all([store.getState().check(), store.getState().leave(), store.getState().check()])
  assert.equal(server.main, null)
  assert.equal(store.getState().claimed, null)
})

test('signing out keeps the claim; an unreadable one counts as none', async () => {
  const { store } = setup()
  await store.getState().claim(target)
  resetAllStores()
  assert.equal(store.getState().claimed?.locationId, 'loc')
  assert.equal(parseClaimed('{oops'), null)
  assert.equal(parseClaimed('{"locationId":"x"}'), null)
})

test('an account of another business does not open this main', () => {
  const claimed = { ...target, deviceId: 'd1' }
  assert.equal(isOtherBusiness(claimed, { role: 'ADMIN', businessId: 'b1' }), false)
  assert.equal(isOtherBusiness(claimed, { role: 'ADMIN', businessId: 'b2' }), true)
  assert.equal(isOtherBusiness(claimed, { role: 'SUPER_ADMIN', businessId: 'b1' }), true)
  assert.equal(isOtherBusiness(claimed, { role: 'ADMIN', businessId: null, business: { id: 'b1' } }), false)
  assert.equal(isOtherBusiness(claimed, null), false)
})

test('the account password is only checked while this is the main, and never takes the location back', async () => {
  const { server, store } = setup()
  await store.getState().claim(target)
  assert.equal(await store.getState().confirmPassword('bad'), 'wrongPassword')
  assert.equal(await store.getState().confirmPassword('good'), null)
  server.online = false
  assert.equal(await store.getState().confirmPassword('good'), 'offline')
  assert.equal(store.getState().busy, false)

  server.online = true
  server.main = 'Caja'
  assert.equal(await store.getState().confirmPassword('good'), 'failed')
  assert.equal(server.main, 'Caja')
  assert.equal(store.getState().conflict?.source, 'startup')
})

test('changing between shop and restaurant is kept on this device, also without internet', async () => {
  const { server, store, open } = setup()
  await store.getState().setPosType('RESTAURANT')
  assert.equal(store.getState().claimed, null)
  await store.getState().claim(target)
  server.online = false
  await store.getState().setPosType('RESTAURANT')
  assert.equal(store.getState().claimed?.posType, 'RESTAURANT')
  const reopened = open()
  await reopened.getState().hydrate()
  assert.equal(reopened.getState().claimed?.posType, 'RESTAURANT')
  assert.equal(reopened.getState().claimed?.deviceId, 'd1')
})
