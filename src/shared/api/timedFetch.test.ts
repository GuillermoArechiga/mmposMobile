import { test } from 'node:test'
import assert from 'node:assert/strict'
import { AppError } from './errors.ts'
import { timedFetch } from './timedFetch.ts'

const code = (expected: string) => (err: unknown) => err instanceof AppError && err.code === expected
/** Never answers until it is given up on, like the real fetch. */
const hangs = ((_url: string, init: RequestInit) => new Promise((_, reject) => init.signal?.addEventListener('abort', () => reject(new DOMException('gave up', 'AbortError'))))) as unknown as typeof fetch
const answers = (async () => new Response('hi')) as unknown as typeof fetch

test('an answer in time comes back as it is, or already read', async () => {
  assert.equal(await (await timedFetch('x', {}, { fetchImpl: answers, timeoutMs: 50 })).text(), 'hi')
  assert.equal(await timedFetch('x', {}, { fetchImpl: answers, timeoutMs: 50, read: (res) => res.text() }), 'hi')
})

test('no answer in time is a TIMEOUT; no connection is NETWORK', async () => {
  await assert.rejects(timedFetch('x', {}, { fetchImpl: hangs, timeoutMs: 5 }), code('TIMEOUT'))
  await assert.rejects(timedFetch('x', {}, { fetchImpl: (async () => { throw new TypeError('refused') }) as unknown as typeof fetch, timeoutMs: 50 }), code('NETWORK'))
})

test('a body that hangs is given up on too', async () => {
  let given: AbortSignal | null | undefined
  const slowBody = (async (_url: string, init: RequestInit) => { given = init.signal; return new Response('') }) as unknown as typeof fetch
  const read = () => new Promise<string>((_, reject) => given?.addEventListener('abort', () => reject(new Error('aborted'))))
  await assert.rejects(timedFetch('x', {}, { fetchImpl: slowBody, timeoutMs: 5, read }), code('TIMEOUT'))
})

test('what the reader itself refuses is not taken for a network problem', async () => {
  await assert.rejects(timedFetch('x', {}, { fetchImpl: answers, timeoutMs: 50, read: async () => { throw new AppError('SERVER') } }), code('SERVER'))
})
