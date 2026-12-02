/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { AppError } from '../api/errors.ts'
import {
  createRequestGate,
  initialQueryState,
  isOfflineCopy,
  queryKey,
  queryReducer,
  runQuery,
  type QueryEvent,
  type QueryState
} from './queryState.ts'

function run<T>(overrides: Partial<Parameters<typeof runQuery<T>>[0]>) {
  const events: QueryEvent<T>[] = []
  let state: QueryState<T> = initialQueryState<T>()
  const dispatch = (event: QueryEvent<T>) => {
    events.push(event)
    state = queryReducer(state, event)
  }
  const promise = runQuery<T>({
    readSnapshot: async () => null,
    writeSnapshot: async () => undefined,
    fetcher: async () => {
      throw new Error('no fetcher')
    },
    dispatch,
    isCurrent: () => true,
    now: () => 1000,
    ...overrides
  })
  return { promise, events, getState: () => state }
}

test('fresh load: loading → success, and the answer is cached', async () => {
  const written: unknown[] = []
  const { promise, getState } = run<number>({
    fetcher: async () => 42,
    writeSnapshot: async (data) => void written.push(data)
  })
  await promise
  assert.equal(getState().status, 'ready')
  assert.equal(getState().data, 42)
  assert.equal(getState().source, 'network')
  assert.equal(getState().savedAt, 1000)
  assert.deepEqual(written, [42])
})

test('the cached copy shows first, then the live answer replaces it', async () => {
  const { promise, events, getState } = run<string>({
    readSnapshot: async () => ({ data: 'old', savedAt: 500 }),
    fetcher: async () => 'new'
  })
  await promise
  assert.deepEqual(
    events.map((e) => e.type),
    ['start', 'snapshot', 'success']
  )
  assert.equal(getState().data, 'new')
})

test('main unreachable with a cached copy: keep the copy, flag it as offline', async () => {
  const { promise, getState } = run<string>({
    readSnapshot: async () => ({ data: 'old', savedAt: 500 }),
    fetcher: async () => {
      throw new AppError('NETWORK')
    }
  })
  await promise
  const state = getState()
  assert.equal(state.data, 'old')
  assert.equal(state.status, 'ready')
  assert.equal(isOfflineCopy(state), true)
  assert.equal(state.savedAt, 500)
})

test('failure with nothing cached is an error state, not a blank screen', async () => {
  const { promise, getState } = run<string>({
    fetcher: async () => {
      throw new AppError('SERVER')
    }
  })
  await promise
  assert.equal(getState().status, 'error')
  assert.equal(getState().data, null)
  assert.equal(getState().error?.code, 'SERVER')
})

test('a non-connectivity failure on a cached copy is not "offline"', async () => {
  const { promise, getState } = run<string>({
    readSnapshot: async () => ({ data: 'old', savedAt: 1 }),
    fetcher: async () => {
      throw new AppError('FORBIDDEN')
    }
  })
  await promise
  assert.equal(isOfflineCopy(getState()), false)
})

test('a superseded request (filters changed meanwhile) never touches the state', async () => {
  const { promise, events } = run<string>({
    readSnapshot: async () => ({ data: 'old', savedAt: 1 }),
    fetcher: async () => 'late',
    isCurrent: () => false
  })
  await promise
  assert.deepEqual(
    events.map((e) => e.type),
    ['start']
  )
})

test('an unreadable cache is a cache miss, not a failure', async () => {
  const { promise, getState } = run<string>({
    readSnapshot: async () => {
      throw new Error('corrupt')
    },
    fetcher: async () => 'ok'
  })
  await promise
  assert.equal(getState().data, 'ok')
})

test('a late snapshot never replaces data the main already confirmed', () => {
  let state = initialQueryState<string>()
  state = queryReducer(state, { type: 'success', data: 'live', savedAt: 2 })
  state = queryReducer(state, { type: 'snapshot', data: 'stale', savedAt: 1 })
  assert.equal(state.data, 'live')
})

test('cache keys are stable regardless of param order, and scoped', () => {
  assert.equal(queryKey('loc1', 'orders', { b: 2, a: 1 }), queryKey('loc1', 'orders', { a: 1, b: 2 }))
  assert.notEqual(queryKey('loc1', 'orders', { a: 1 }), queryKey('loc2', 'orders', { a: 1 }))
  assert.notEqual(queryKey('loc1', 'orders', { a: 1 }), queryKey('loc1', 'shifts', { a: 1 }))
})

test('refreshes that change nothing never redraw: same state, same data objects', () => {
  const ready = queryReducer(queryReducer(initialQueryState<{ rows: { id: number }[] }>(), { type: 'start' }), { type: 'success', data: { rows: [{ id: 1 }, { id: 2 }] }, savedAt: 1 })
  const refreshing = queryReducer(ready, { type: 'start' })
  assert.equal(queryReducer(refreshing, { type: 'start' }), refreshing)
  assert.equal(queryReducer(refreshing, { type: 'snapshot', data: ready.data!, savedAt: 1 }), refreshing)
  const same = queryReducer(refreshing, { type: 'success', data: { rows: [{ id: 1 }, { id: 2 }] }, savedAt: 2 })
  assert.equal(same.data, ready.data)
  const changed = queryReducer(refreshing, { type: 'success', data: { rows: [{ id: 1 }, { id: 3 }] }, savedAt: 3 })
  assert.notEqual(changed.data, ready.data)
  assert.equal(changed.data!.rows[0], ready.data!.rows[0])
})

test('a poll waits for the request in flight; a newer request or leaving the screen supersedes it', () => {
  const gate = createRequestGate()
  const first = gate.start()
  assert.equal(gate.isBusy(), true)

  const second = gate.start()
  assert.equal(first.isCurrent(), false)
  first.finish()
  assert.equal(gate.isBusy(), true, 'the superseded request does not free the gate')
  second.finish()
  assert.equal(gate.isBusy(), false)
  assert.equal(second.isCurrent(), true)

  const third = gate.start()
  gate.cancel()
  assert.equal(third.isCurrent(), false)
  assert.equal(gate.isBusy(), false)
})

test('a poll changes nothing on screen: neither the error nor an empty answer turns back into loading', () => {
  const failed = queryReducer(initialQueryState<string>(), { type: 'failure', error: new AppError('NETWORK') })
  const polled = queryReducer(failed, { type: 'start', silent: true })
  assert.equal(polled.status, 'error')
  assert.equal(polled.error, failed.error)

  const empty = queryReducer(initialQueryState<string | null>(), { type: 'success', data: null, savedAt: 1 })
  assert.equal(queryReducer(empty, { type: 'start', silent: true }).status, 'ready')
  assert.equal(queryReducer(empty, { type: 'start' }).status, 'ready')

  // Someone asking again (retry) does see it load.
  assert.equal(queryReducer(failed, { type: 'start' }).status, 'loading')
})
