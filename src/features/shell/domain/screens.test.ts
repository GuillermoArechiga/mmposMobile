/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync } from 'node:fs'
import { join, relative } from 'node:path'
import { MANAGER_SCREENS } from './screens.ts'

const ROUTES = join(import.meta.dirname, '../../../app/manager')

function routeFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) return routeFiles(path)
    if (!/\.tsx?$/.test(entry.name) || entry.name.startsWith('_')) return []
    return [relative(ROUTES, path).replace(/\.tsx?$/, '')]
  })
}

test('every admin page file is declared to the navigator, and nothing else (an undeclared page renders black)', () => {
  assert.deepEqual([...MANAGER_SCREENS].sort(), routeFiles(ROUTES).sort())
})
