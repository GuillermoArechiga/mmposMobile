/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { checkArchitecture } from './test/checkArchitecture.mjs'

// What to do when one of these fails: move what is repeated to where both can use it (shared/ui, shared/hooks,
// shared/format, or the feature's own folders), or split the file. Do not raise the limits.
const found = checkArchitecture({
  root: 'src',
  entries: ['src/app/', 'src/engine/', 'src/test/'],
  alias: { '@/': 'src/' },
  // The desktop's own code (npm run engine), texts, and lists of data.
  ignore: ['src/engine/desktop/', 'src/i18n/', 'src/features/integration/domain/satCatalogs.ts'],
  shared: ['src/shared/'],
  features: ['src/features/', 'src/app/'],
  copyLines: 8,
  maxLines: 500,
  longFiles: {}
})

test('nothing is copied from one place to another', () => assert.deepEqual(found.copies, []))
test('no file is too long to follow', () => assert.deepEqual(found.tooLong, []))
test('there are no circular imports', () => assert.deepEqual(found.circles, []))
test('every file is used', () => assert.deepEqual(found.unused, []))
test('shared code does not depend on a feature', () => assert.deepEqual(found.sharedOnFeatures, []))
