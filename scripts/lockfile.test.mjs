import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

// Expo's build machine runs npm 10, which refuses to install without a lock entry for the TypeScript that the widget
// plugin's old copy of @expo/require-utils asks for. npm 11 drops that entry on every `npm install`.
test('the lock file keeps the TypeScript entry that Expo builds need', () => {
  const { packages } = JSON.parse(readFileSync(new URL('../package-lock.json', import.meta.url), 'utf8'))
  const plugin = 'node_modules/@bacons/apple-targets/node_modules/'
  if (!packages[`${plugin}@expo/require-utils`]) return // the plugin no longer carries the old copy
  assert.ok(packages[`${plugin}typescript`], 'restore it with: npx npm@10.9.9 install --package-lock-only')
})
