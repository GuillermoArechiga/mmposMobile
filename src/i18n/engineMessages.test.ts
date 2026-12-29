/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

// The desktop's rules refuse things in English; on a main POS those words reach this device's screen directly.
test('every refusal of the desktop rules and of the admin pages has a translation', () => {
  const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8')
  const listed = read('./serverText.ts')
  const sources = ['ipc/order.ipc', 'ipc/shift.ipc', 'ipc/shiftExpense.ipc', 'services/order.service', 'services/item.service', 'services/inventory.service', 'services/user.service', 'services/location.service', 'services/category.service', 'services/business.service', 'services/area.service', 'services/restaurantTable.service', 'services/kitchen.service', 'services/shift.service', 'services/shiftExpense.service']
  const missing = sources
    .map((name) => `desktop/main/db/${name}`)
    .concat('admin')
    .flatMap((name) => [...read(`../engine/${name}.js`).matchAll(/new Error\(\s*(['`])(.+?)\1/g)])
    .map((match) => match[2].split('${')[0])
    .filter((message) => !listed.includes(message))
  assert.deepEqual(missing, [])
})
