/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { z } from 'zod'
import { createRpcClient, encodeArgs } from './rpcClient.ts'
import { AppError } from '../api/errors.ts'

type Call = { url: string; init: RequestInit }

function client(respond: (call: Call) => Response | Promise<Response>, link: { url: string; token: string } | null = { url: 'http://main:45678', token: 'tok' }) {
  const calls: Call[] = []
  let unlinked = 0
  const rpc = createRpcClient({
    getLink: async () => link,
    onUnlinked: () => void unlinked++,
    fetchImpl: (async (url: string, init: RequestInit) => {
      const call = { url, init }
      calls.push(call)
      return respond(call)
    }) as unknown as typeof fetch
  })
  return { rpc, calls, unlinkedCount: () => unlinked }
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

async function code(promise: Promise<unknown>): Promise<string> {
  try {
    await promise
  } catch (err) {
    assert.ok(err instanceof AppError, 'always an AppError')
    return err.code
  }
  return 'none'
}

test('posts the channel and args with the device token', async () => {
  const { rpc, calls } = client(() => json({ ok: true, result: { a: 1 } }))
  assert.deepEqual(await rpc.call('report:getSummary', [{ preset: 'today' }]), { a: 1 })
  assert.equal(calls[0].url, 'http://main:45678/rpc')
  assert.equal((calls[0].init.headers as Record<string, string>)['x-local-token'], 'tok')
  assert.deepEqual(JSON.parse(String(calls[0].init.body)), {
    channel: 'report:getSummary',
    args: [{ preset: 'today' }],
    undefinedIndexes: []
  })
})

test('undefined arguments survive JSON as null plus their index', () => {
  assert.deepEqual(encodeArgs([undefined, 'a', undefined]), { args: [null, 'a', null], undefinedIndexes: [0, 2] })
  assert.deepEqual(encodeArgs(), { args: [], undefinedIndexes: [] })
})

test('not linked: fails before touching the network', async () => {
  const { rpc, calls } = client(() => json({}), null)
  assert.equal(await code(rpc.call('x')), 'NOT_LINKED')
  assert.equal(calls.length, 0)
})

test('401 means the main forgot this device: UNLINKED and the app is told once', async () => {
  const { rpc, unlinkedCount } = client(() => json({ ok: false }, 401))
  assert.equal(await code(rpc.call('x')), 'UNLINKED')
  assert.equal(unlinkedCount(), 1)
})

test('401 from another main that took the address: not reached, never UNLINKED', async () => {
  const rpc = createRpcClient({ getLink: async () => ({ url: 'http://main:45678', token: 'tok' }), onUnlinked: async () => false, fetchImpl: (async () => json({ ok: false }, 401)) as unknown as typeof fetch })
  assert.equal(await code(rpc.call('x')), 'NETWORK')
  assert.equal(await code(rpc.post('/kitchen/progress', {})), 'NETWORK')
})

test('403 is FORBIDDEN, 409 is MAIN_SUPERSEDED, other statuses are SERVER', async () => {
  assert.equal(await code(client(() => json({}, 403)).rpc.call('x')), 'FORBIDDEN')
  assert.equal(await code(client(() => json({}, 409)).rpc.call('x')), 'MAIN_SUPERSEDED')
  assert.equal(await code(client(() => json({}, 500)).rpc.call('x')), 'SERVER')
})

test('a handler error comes back as VALIDATION carrying the main\'s message', async () => {
  const { rpc } = client(() => json({ ok: false, error: 'This item is a combo' }))
  try {
    await rpc.call('inventory:adjust')
    assert.fail('should throw')
  } catch (err) {
    assert.ok(err instanceof AppError)
    assert.equal(err.code, 'VALIDATION')
    assert.equal(err.serverMessage, 'This item is a combo')
  }
})

test('a non-JSON body is a SERVER error', async () => {
  assert.equal(await code(client(() => new Response('<html>', { status: 200 })).rpc.call('x')), 'SERVER')
})

test('network failures are NETWORK, aborts are TIMEOUT', async () => {
  const net = client(() => {
    throw new TypeError('Network request failed')
  })
  assert.equal(await code(net.rpc.call('x')), 'NETWORK')
  const abort = client(() => {
    const err = new Error('aborted')
    err.name = 'AbortError'
    throw err
  })
  assert.equal(await code(abort.rpc.call('x')), 'TIMEOUT')
})

test('an answer that does not match the schema is a CONTRACT error, never bad data', async () => {
  const { rpc } = client(() => json({ ok: true, result: { total: 'lots' } }))
  assert.equal(await code(rpc.call('x', [], { schema: z.object({ total: z.number() }) })), 'CONTRACT')
})

test('a matching schema returns the parsed (coerced) value', async () => {
  const { rpc } = client(() => json({ ok: true, result: { total: 5, extra: true } }))
  assert.deepEqual(await rpc.call('x', [], { schema: z.object({ total: z.number() }) }), { total: 5 })
})

test('handheld: sends the staff session and maps 423 to STAFF_LOCKED', async () => {
  let sentHeaders: Record<string, string> = {}
  let locked = 0
  const client = createRpcClient({
    getLink: async () => ({ url: 'http://main', token: 't' }),
    getStaffSession: () => 'sess-1',
    onUnlinked: () => {},
    onStaffLocked: () => locked++,
    fetchImpl: (async (_url: string, init: RequestInit) => {
      sentHeaders = init.headers as Record<string, string>
      return new Response(JSON.stringify({ ok: false, error: 'STAFF_LOCKED' }), { status: 423 })
    }) as unknown as typeof fetch
  })
  await assert.rejects(client.call('item:getAll'), (err: AppError) => err.code === 'STAFF_LOCKED')
  assert.equal(sentHeaders['x-staff-session'], 'sess-1')
  assert.equal(locked, 1)
})

test('post: sends JSON with the device token, validates the answer, and returns a refusal instead of throwing it', async () => {
  const { rpc, calls } = client(() => json({ ok: false, error: 'ALREADY_ASSIGNED', assignedTo: { name: 'Ana' } }))
  const answer = z.object({ ok: z.boolean(), error: z.string().optional() })
  const result = await rpc.post('/kitchen/assign', { orderId: 'o1', pin: '1111' }, { schema: answer })
  assert.deepEqual(result, { ok: false, error: 'ALREADY_ASSIGNED' })
  assert.equal(calls[0]?.url, 'http://main:45678/kitchen/assign')
  assert.equal(calls[0]?.init.method, 'POST')
  assert.deepEqual(JSON.parse(String(calls[0]?.init.body)), { orderId: 'o1', pin: '1111' })
  assert.equal((calls[0]?.init.headers as Record<string, string>)['x-local-token'], 'tok')
  assert.equal((calls[0]?.init.headers as Record<string, string>)['Content-Type'], 'application/json')
})

test('post: the same failures as everywhere (unlinked, forbidden, network, broken answer)', async () => {
  const unlinked = client(() => json({ ok: false }, 401))
  assert.equal(await code(unlinked.rpc.post('/kitchen/assign', {})), 'UNLINKED')
  assert.equal(unlinked.unlinkedCount(), 1)
  assert.equal(await code(client(() => json({ ok: false }, 403)).rpc.post('/kitchen/assign', {})), 'FORBIDDEN')
  assert.equal(await code(client(() => Promise.reject(new TypeError('offline'))).rpc.post('/kitchen/assign', {})), 'NETWORK')
  assert.equal(await code(client(() => json({ nope: 1 })).rpc.post('/kitchen/assign', {}, { schema: z.object({ ok: z.boolean() }) })), 'CONTRACT')
  assert.equal(await code(client(() => json({}), null).rpc.post('/kitchen/assign', {})), 'NOT_LINKED')
})

test('get: a forbidden answer is FORBIDDEN too', async () => {
  assert.equal(await code(client(() => json({ ok: false }, 403)).rpc.get('/display/kitchen')), 'FORBIDDEN')
})
