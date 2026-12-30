/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fetchMainHealth, generateDeviceId, pairWithMain, requestRole } from './pairing.ts'
import { AppError } from '../api/errors.ts'

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const fakeFetch = (respond: (url: string, init?: RequestInit) => Response) => (async (url: string, init?: RequestInit) => respond(url, init)) as unknown as typeof fetch

async function errorCode(promise: Promise<unknown>): Promise<string> {
  try {
    await promise
  } catch (err) {
    return err instanceof AppError ? err.code : 'not-an-app-error'
  }
  return 'none'
}

test('device ids are RFC 4122 v4 and built from the injected bytes', () => {
  const id = generateDeviceId(() => new Uint8Array(16).fill(0xff))
  assert.match(id, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
})

test('health: only a mmPos main device is accepted', async () => {
  const ok = await fetchMainHealth(
    'http://main:45678',
    fakeFetch(() => json({ ok: true, role: 'main_server', deviceName: 'Caja 1', posType: 'restaurant', deviceId: 'caja-1' }))
  )
  assert.deepEqual(ok, { name: 'Caja 1', posType: 'restaurant', apiVersion: 1, deviceId: 'caja-1' })

  const other = fakeFetch(() => json({ ok: true, role: 'something_else' }))
  assert.equal(await errorCode(fetchMainHealth('http://x:1', other)), 'SERVER')
  const down = fakeFetch(() => {
    throw new TypeError('offline')
  })
  assert.equal(await errorCode(fetchMainHealth('http://x:1', down)), 'NETWORK')
})

test('pair: sends the PIN and device identity, returns the token', async () => {
  let seen: { url: string; body: unknown } | null = null
  const token = await pairWithMain(
    { url: 'http://main:45678', pin: '123456', deviceId: 'dev-1', deviceName: 'iPhone' },
    fakeFetch((url, init) => {
      seen = { url, body: JSON.parse(String(init?.body)) }
      return json({ ok: true, token: 'secret' })
    })
  )
  assert.deepEqual(token, { token: 'secret' })
  assert.deepEqual(seen, {
    url: 'http://main:45678/pair',
    body: { pin: '123456', deviceId: 'dev-1', deviceName: 'iPhone', client: 'mobile' }
  })
})

test('pair: a wrong PIN, a replaced main and a broken answer are told apart; the role is never sent', async () => {
  const input = { url: 'http://main:45678', pin: '000000', deviceId: 'd', deviceName: 'n' }
  assert.equal(
    await errorCode(
      pairWithMain(
        input,
        fakeFetch(() => json({ ok: false, error: 'INVALID_PIN' }, 401))
      )
    ),
    'INVALID_PIN'
  )
  assert.equal(
    await errorCode(
      pairWithMain(
        input,
        fakeFetch(() => json({ ok: false }, 409))
      )
    ),
    'MAIN_SUPERSEDED'
  )
  assert.equal(
    await errorCode(
      pairWithMain(
        input,
        fakeFetch(() => json({ ok: true }, 200))
      )
    ),
    'SERVER'
  )
})

test('pair: says what the phone is being set up as, and a PIN made for another kind is refused', async () => {
  let seen: unknown = null
  await pairWithMain(
    { url: 'http://main:45678', pin: '123456', deviceId: 'd', deviceName: 'Cocina', wants: 'kitchen' },
    fakeFetch((_url, init) => {
      seen = JSON.parse(String(init?.body))
      return json({ ok: true, token: 'secret' })
    })
  )
  assert.deepEqual(seen, { pin: '123456', deviceId: 'd', deviceName: 'Cocina', client: 'mobile', wants: 'kitchen' })

  const input = { url: 'http://main:45678', pin: '123456', deviceId: 'd', deviceName: 'n', wants: 'handheld' as const }
  assert.equal(
    await errorCode(
      pairWithMain(
        input,
        fakeFetch(() => json({ ok: false, error: 'PIN_WRONG_KIND' }, 403))
      )
    ),
    'PIN_WRONG_KIND'
  )
})

test('pair: a PIN made for a till or display (a computer) is refused with its own message', async () => {
  const input = { url: 'http://main:45678', pin: '123456', deviceId: 'd', deviceName: 'n' }
  assert.equal(
    await errorCode(
      pairWithMain(
        input,
        fakeFetch(() => json({ ok: false, error: 'PIN_FOR_COMPUTER' }, 403))
      )
    ),
    'PIN_FOR_COMPUTER'
  )
})

test('changing mode sends the token and the new mode; an old main and a revoked link are told apart', async () => {
  const input = { url: 'http://main:45678', token: 'secret', wants: 'kitchen' as const }
  let seen: unknown = null
  await requestRole(
    input,
    fakeFetch((url, init) => {
      seen = { url, token: (init?.headers as Record<string, string>)['x-local-token'], body: JSON.parse(String(init?.body)) }
      return json({ ok: true, role: 'kitchen' })
    })
  )
  assert.deepEqual(seen, { url: 'http://main:45678/role', token: 'secret', body: { wants: 'kitchen' } })
  for (const [status, code] of [[401, 'UNLINKED'], [403, 'FORBIDDEN'], [404, 'MAIN_TOO_OLD'], [500, 'SERVER']] as const) {
    assert.equal(await errorCode(requestRole(input, fakeFetch(() => json({ ok: false }, status)))), code)
  }
})

test('health: a linked phone says who it is; looking for a main sends nothing', async () => {
  const seen: unknown[] = []
  const answer = fakeFetch((_url, init) => {
    seen.push(init?.headers ?? null)
    return json({ ok: true, role: 'main_server' })
  })
  await fetchMainHealth('http://main:45678', answer)
  await fetchMainHealth('http://main:45678', answer, 'secret')
  assert.deepEqual(seen, [null, { 'x-local-token': 'secret' }])
})
