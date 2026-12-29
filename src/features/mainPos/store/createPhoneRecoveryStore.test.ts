/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createPhoneRecoveryStore, PHONE_RECOVERY_KEY } from './createPhoneRecoveryStore.ts'

function setup() {
  const saved = new Map<string, string>()
  const open = () =>
    createPhoneRecoveryStore(async () => ({
      get: async (key) => saved.get(key) ?? null,
      set: async (key, value) => void saved.set(key, value),
      delete: async (key) => void saved.delete(key)
    }))
  return { saved, open }
}

test('off until an administrator turns it on, and kept after closing the app', async () => {
  const { open } = setup()
  const store = open()
  await store.getState().hydrate()
  assert.equal(store.getState().owner, null)
  await store.getState().setOwner({ id: 'u1', name: 'Ana' })
  const again = open()
  await again.getState().hydrate()
  assert.deepEqual(again.getState().owner, { id: 'u1', name: 'Ana' })
})

test('turned off, or unreadable, it recovers nobody', async () => {
  const { saved, open } = setup()
  const store = open()
  await store.getState().setOwner({ id: 'u1', name: 'Ana' })
  await store.getState().setOwner(null)
  assert.equal(saved.size, 0)
  for (const stored of ['{oops', '{"name":"Ana"}']) {
    saved.set(PHONE_RECOVERY_KEY, stored)
    await store.getState().hydrate()
    assert.equal(store.getState().owner, null)
  }
})
