/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { ClaimedMain } from '../domain/mainClaim.ts'
import type { SyncWarning } from '../../../engine/engine'
import { createMainDataStore } from './createMainDataStore.ts'

const claimed: ClaimedMain = {
  businessId: 'b1',
  locationId: 'loc',
  locationName: 'Centro',
  posType: 'RETAIL',
  deviceId: 'd1'
}

function setup() {
  const log: string[] = []
  const engine = {
    downloaded: false,
    pending: 0,
    openShift: false,
    fail: null as string | null,
    readable: true,
    failedTables: [] as string[],
    warnings: [] as SyncWarning[],
    slow: null as Promise<void> | null
  }
  const store = createMainDataStore({
    async open() {
      if (!engine.readable) throw new Error('file is not a database')
      log.push('open')
    },
    status: () => ({
      downloaded: engine.downloaded,
      pending: engine.pending,
      blocked: 0,
      items: 1,
      staff: 1,
      businessName: null,
      currency: null,
      subscriptionEnded: null,
      subscription: null
    }),
    async syncAll({ onTable }) {
      log.push('sync')
      onTable(3, 16)
      await engine.slow
      if (engine.fail) throw new Error(engine.fail)
      if (engine.failedTables.length === 0) engine.downloaded = true
      log.push('synced')
      return engine.failedTables
    },
    takeSyncWarnings: () => engine.warnings.splice(0),
    async uploadPending() {
      log.push('upload')
      return engine.pending
    },
    async clearForResync() {
      if (engine.fail) throw new Error(engine.fail)
      if (engine.pending) return engine.pending
      log.push('clear')
      engine.downloaded = false
      return 0
    },
    async bind() {
      log.push('bind')
    },
    hasOpenShift: () => engine.openShift,
    async wipe() {
      log.push('wipe')
    }
  })
  return { engine, log, store, state: () => store.getState() }
}

const quietly = async (fn: () => Promise<unknown>) => {
  const { warn } = console
  console.warn = () => {}
  try {
    await fn()
  } finally {
    console.warn = warn
  }
}

test('it can sell only after the first download is complete', async () => {
  const { engine, state, log } = setup()
  await state().open(claimed)
  assert.equal(state().phase, 'downloading')

  engine.failedTables = ['item']
  await state().sync()
  assert.equal(state().phase, 'downloading')
  assert.equal(state().problem, 'partial')
  assert.equal(log.includes('bind'), false)

  engine.failedTables = []
  await state().sync()
  assert.equal(state().phase, 'ready')
  assert.equal(state().problem, null)
  assert.ok(state().lastSyncAt)
  assert.ok(log.includes('bind'))
})

test('no internet or an expired session leaves it ready to sell and says what is wrong', async () => {
  const { engine, state } = setup()
  engine.downloaded = true
  await state().open(claimed)
  for (const [reason, problem] of [
    ['SYNC_SERVER_UNAVAILABLE', 'offline'],
    ['SESSION_EXPIRED', 'signIn'],
    ['SUBSCRIPTION_REQUIRED', 'subscription'],
    ['APP_UPDATE_REQUIRED', 'update'],
    ['boom', 'partial']
  ]) {
    engine.fail = reason
    await state().sync()
    assert.equal(state().problem, problem)
    assert.equal(state().phase, 'ready')
    assert.equal(state().syncing, false)
  }
})

test('what the server saved without its code is told until someone closes it, also when the sync fails', async () => {
  const { engine, state } = setup()
  engine.downloaded = true
  await state().open(claimed)
  engine.warnings = [{ field: 'sku', code: 'A1', ownerName: 'Taco', itemName: 'Burrito' }]
  await state().sync()
  engine.warnings = [{ field: 'barcode', code: '750', ownerName: 'Taco', itemName: 'Torta' }]
  engine.fail = 'boom'
  await state().sync()
  assert.deepEqual(
    state().warnings.map((w) => w.code),
    ['A1', '750']
  )
  state().dismissWarnings()
  assert.deepEqual(state().warnings, [])
})

test('opened without internet it says it is offline and keeps counting what is waiting', async () => {
  const { engine, state, log } = setup()
  state().offline()
  assert.equal(state().problem, null)

  engine.downloaded = true
  await state().open(claimed)
  engine.pending = 4
  state().offline()
  assert.equal(state().problem, 'offline')
  assert.equal(state().data?.pending, 4)
  assert.equal(log.includes('sync'), false)

  await state().sync()
  assert.equal(state().problem, null)
})

test('two syncs never overlap, and a wipe waits for the one that is writing', async () => {
  const { engine, state, log } = setup()
  await state().open(claimed)
  let finish = () => {}
  engine.slow = new Promise((resolve) => (finish = resolve))
  const first = state().sync()
  const second = state().sync()
  const wiped = state().wipe(claimed)
  finish()
  await Promise.all([first, second, wiped])
  assert.deepEqual(log, ['open', 'sync', 'synced', 'bind', 'wipe'])
  assert.equal(state().phase, 'closed')
  assert.equal(state().data, null)

  await state().sync()
  assert.equal(log.at(-1), 'wipe')
})

test('data that cannot be read is reported, never replaced by an empty database', async () => {
  const { engine, state, log } = setup()
  engine.readable = false
  await quietly(async () => {
    await state().open(claimed)
    assert.equal(state().phase, 'failed')
    assert.equal(await state().unsent(claimed), null)
  })
  assert.deepEqual(log, [])
})

test('asking what is unsent tries to send it first', async () => {
  const { engine, state, log } = setup()
  engine.pending = 4
  assert.equal(await state().unsent(claimed), 4)
  assert.deepEqual(log, ['open', 'upload'])
})

test('a complete copy is ready to sell from the moment it opens, without internet', async () => {
  const { engine, state, log } = setup()
  engine.downloaded = true
  await state().open(claimed)
  assert.equal(state().phase, 'ready')
  assert.deepEqual(log, ['open', 'bind'])
})

test('an open shift is reported, and data that cannot be read reports none', async () => {
  const { engine, state } = setup()
  engine.openShift = true
  assert.equal(await state().hasOpenShift(claimed), true)
  const broken = setup()
  broken.engine.openShift = true
  broken.engine.readable = false
  await quietly(async () => assert.equal(await broken.state().hasOpenShift(claimed), false))
})

test('downloading everything again clears the copy first, and never while something is not sent', async () => {
  const { engine, state, log } = setup()
  engine.downloaded = true
  await state().open(claimed)
  log.length = 0
  engine.pending = 2
  assert.deepEqual(await state().resync(), { unsent: 2 })
  engine.pending = 0
  engine.fail = 'SYNC_SERVER_UNAVAILABLE'
  assert.equal(await state().resync(), 'offline')
  assert.deepEqual([log, state().phase, state().syncing], [[], 'ready', false])

  engine.fail = null
  assert.equal(await state().resync(), null)
  assert.deepEqual(log, ['clear', 'sync', 'synced', 'bind'])
  assert.equal(state().phase, 'ready')
})

test('a download cut after clearing leaves the till closed until the next sync finishes it', async () => {
  const { engine, state } = setup()
  engine.downloaded = true
  await state().open(claimed)
  engine.failedTables = ['item']
  assert.equal(await state().resync(), null)
  assert.deepEqual([state().phase, state().problem], ['downloading', 'partial'])
  engine.failedTables = []
  await state().sync()
  assert.equal(state().phase, 'ready')
})

test('selling another way (store or restaurant) only updates the device, without opening again', async () => {
  const { engine, state, log } = setup()
  engine.downloaded = true
  await state().open(claimed)
  await state().open(claimed)
  await state().open({ ...claimed, posType: 'RESTAURANT' })
  assert.deepEqual(log, ['open', 'bind', 'bind'])
})
