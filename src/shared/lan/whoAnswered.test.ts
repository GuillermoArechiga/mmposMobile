/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { wasUnlinked } from './whoAnswered.ts'

const ask = async (mainId: string | null, there: string | null, foundElsewhere = false, holdsLink = false) => {
  let searches = 0
  const unlinked = await wasUnlinked({ mainId, whoIsThere: async () => there, holdsLink: async () => holdsLink, relocate: async () => (searches++, foundElsewhere) })
  return { unlinked, searches }
}

test('only our own main unlinks this phone', async () => {
  assert.deepEqual(await ask('ours', 'ours'), { unlinked: true, searches: 0 })
})

test('another main at that address refuses it: the link is kept and ours is looked for', async () => {
  assert.deepEqual(await ask('ours', 'another'), { unlinked: false, searches: 1 })
})

test('a refusal from the old address that arrives after moving to ours unlinks nothing', async () => {
  assert.deepEqual(await ask('ours', 'ours', false, true), { unlinked: false, searches: 0 })
})

test('nobody there to ask any more: nothing is decided', async () => {
  assert.deepEqual(await ask('ours', null), { unlinked: false, searches: 0 })
})

test('linked before its main was remembered: unlinked only if ours is nowhere else', async () => {
  assert.equal((await ask(null, 'x', true)).unlinked, false)
  assert.equal((await ask(null, 'x', false)).unlinked, true)
})
