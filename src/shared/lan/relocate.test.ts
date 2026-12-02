/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { relocateMain, type RelocateDeps } from './relocate.ts'

const TOKEN = 't'.repeat(64)
const OLD = 'http://192.168.0.10:45678'
const NEW = 'http://192.168.0.99:45678'
const sha = (text: string) => createHash('sha256').update(text).digest('hex')

/** A main that knows `token` and is really at `address`. */
function deps(found: string, { token = TOKEN, address = new URL(found).hostname } = {}) {
  const bodies: string[] = []
  const value: RelocateDeps = {
    token: TOKEN,
    currentUrl: OLD,
    localIp: '192.168.0.50',
    digest: async (text) => sha(text),
    nonce: () => 'ab'.repeat(16),
    discover: async () => [{ url: found, name: 'Main', posType: null, apiVersion: 5, deviceId: 'd' }],
    fetchImpl: (async (_url: string, init: RequestInit) => {
      bodies.push(String(init.body))
      const { nonce } = JSON.parse(String(init.body))
      return new Response(JSON.stringify({ ok: true, proof: sha(`${token}|${nonce}|${address}`) }))
    }) as unknown as typeof fetch
  }
  return { value, bodies }
}

test('moves to the main that proves it holds this link, without ever sending the token', async () => {
  const { value, bodies } = deps(NEW)
  assert.equal(await relocateMain(value), NEW)
  assert.ok(!bodies.join('').includes(TOKEN))
})

test('refuses a main with another link, and one relaying the real main’s proof', async () => {
  assert.equal(await relocateMain(deps(NEW, { token: 'other' }).value), null)
  assert.equal(await relocateMain(deps(NEW, { address: '192.168.0.20' }).value), null)
})

test('a main still at the saved address has not moved', async () => {
  assert.equal(await relocateMain(deps(OLD).value), null)
})
