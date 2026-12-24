/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

// The desktop's rules refuse things in English; on a main POS those words reach this device's screen directly.
test('every refusal of the order, shift and expense rules has a translation', () => {
  const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8')
  const listed = read('./serverText.ts')
  const sources = ['ipc/order.ipc', 'ipc/shift.ipc', 'ipc/shiftExpense.ipc', 'services/order.service', 'services/shift.service', 'services/shiftExpense.service']
  const missing = sources
    .flatMap((name) => [...read(`../engine/desktop/main/db/${name}.js`).matchAll(/new Error\(\s*(['`])(.+?)\1/g)])
    .map((match) => match[2].split('${')[0])
    .filter((message) => !listed.includes(message))
  assert.deepEqual(missing, [])
})
