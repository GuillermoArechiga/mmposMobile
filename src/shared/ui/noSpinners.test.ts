/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { sourceFiles } from '../../test/sourceFiles.ts'

// Loading content shows a skeleton in the content's shape (shared/ui/Skeleton.tsx), never a spinner. The only place a
// spinner is right is inside a button while its own action runs.
const ALLOWED = new Set(['shared/ui/Button.tsx'])

test('no ActivityIndicator outside buttons: lists, forms and pages load with skeletons', () => {
  const offenders = sourceFiles()
    .filter((f) => !ALLOWED.has(f.path))
    .filter((f) => /\bActivityIndicator\b/.test(f.text))
    .map((f) => f.path)
  assert.deepEqual(offenders, [])
})
