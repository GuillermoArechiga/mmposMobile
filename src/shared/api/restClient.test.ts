/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { z } from 'zod'
import { AppError } from './errors.ts'
import { createRestClient } from './restClient.ts'

type Answer = { status: number; body: unknown } | Error

function setup(answers: Answer[], refresh: () => Promise<string | null> = async () => 'fresh') {
  const calls: { url: string; headers: Record<string, string> }[] = []
  let expired = 0
  const client = createRestClient({
    baseUrl: 'http://api',
    appVersion: '1.2.3',
    getAccessToken: async () => 'old',
    refresh,
    onSessionExpired: () => void expired++,
    fetchImpl: (async (url: string, init: RequestInit) => {
      calls.push({ url, headers: init.headers as Record<string, string> })
      const answer = answers.shift()
      if (!answer || answer instanceof Error) throw answer ?? new Error('no answer')
      return new Response(typeof answer.body === 'string' ? answer.body : JSON.stringify(answer.body), { status: answer.status })
    }) as unknown as typeof fetch
  })
  const get = () => client.request({ path: '/x', schema: z.object({ ok: z.boolean() }) })
  return { get, calls, expired: () => expired }
}
const code = (expected: string) => (err: unknown) => err instanceof AppError && err.code === expected

test('says it is the mobile app and which version, so the server applies the mobile minimum', async () => {
  const { get, calls } = setup([{ status: 200, body: { ok: true } }])
  assert.deepEqual(await get(), { ok: true })
  assert.equal(calls[0].url, 'http://api/x')
  assert.equal(calls[0].headers['X-App-Platform'], 'mobile')
  assert.equal(calls[0].headers['X-App-Version'], '1.2.3')
})

test('an expired token is refreshed once and the request repeated', async () => {
  const { get, calls, expired } = setup([{ status: 401, body: {} }, { status: 200, body: { ok: true } }])
  await get()
  assert.deepEqual(calls.map((c) => c.headers.Authorization), ['Bearer old', 'Bearer fresh'])
  assert.equal(expired(), 0)
})

test('a refused refresh ends the session; a network failure while refreshing does not', async () => {
  const refused = setup([{ status: 401, body: {} }], async () => null)
  await assert.rejects(refused.get(), code('SESSION_EXPIRED'))
  assert.equal(refused.expired(), 1)

  const flaky = setup([{ status: 401, body: {} }], async () => {
    throw new AppError('NETWORK')
  })
  await assert.rejects(flaky.get(), code('NETWORK'))
  assert.equal(flaky.expired(), 0)
})

test('a refusal keeps its message and body; a broken server or proxy page is not a refusal', async () => {
  const main = { name: 'Caja' }
  const { get } = setup([
    { status: 409, body: { message: 'MAIN_ALREADY_ASSIGNED', main } },
    { status: 502, body: '<html>' },
    { status: 200, body: '<html>' },
    new Error('offline')
  ])
  await assert.rejects(get(), (err) => code('VALIDATION')(err) && (err as AppError).serverMessage === 'MAIN_ALREADY_ASSIGNED' && assert.deepEqual((err as AppError).data, { message: 'MAIN_ALREADY_ASSIGNED', main }) === undefined)
  await assert.rejects(get(), code('SERVER'))
  await assert.rejects(get(), code('CONTRACT'))
  await assert.rejects(get(), code('NETWORK'))
})
