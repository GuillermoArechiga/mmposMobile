/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createLineQueue } from './lineQueue.ts'

function till() {
  const addLine = createLineQueue()
  const added: string[] = []
  let orders = 0
  const line = (name: string, orderId: string | null = null) =>
    addLine({ orderId, open: async () => `order${++orders}`, add: async (id) => void added.push(`${id}:${name}`) })
  return { line, added, orders: () => orders }
}

test('codes scanned in a row before the screen knows the order go to one order, in turn', async () => {
  const { line, added, orders } = till()
  await Promise.all([line('a'), line('b'), line('c')])
  assert.equal(orders(), 1)
  assert.deepEqual(added, ['order1:a', 'order1:b', 'order1:c'])
})

test('the next sale opens its own order, and the one on screen is used as it is', async () => {
  const { line, added } = till()
  await line('a')
  await line('b')
  await line('c', 'held')
  assert.deepEqual(added, ['order1:a', 'order2:b', 'held:c'])
})

test('a line that fails does not stop the ones behind it', async () => {
  const addLine = createLineQueue()
  const failed = addLine({ orderId: 'x', open: async () => null, add: async () => Promise.reject(new Error('refused')) })
  const next = addLine({ orderId: 'x', open: async () => null, add: async () => undefined })
  assert.equal(await failed, null)
  assert.equal(await next, 'x')
})
