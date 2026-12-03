/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { sourceFiles } from '../../test/sourceFiles.ts'

// The app also runs on iPads and Android tablets (docs/decisions.md D20). These phone-only habits break there, so
// they are kept out of the code: the shared layout pieces (useWindowClass, ResponsiveGrid, ContentColumn, SheetModal)
// do the adapting.

const files = sourceFiles()
const offenders = (test: (file: { path: string; text: string }) => boolean) => files.filter(test).map((f) => f.path)

test('no fixed two-column grids: tiles and cards use ResponsiveGrid (a tablet gets more columns)', () => {
  const TWO_COLUMNS = /flexBasis:\s*'(47|48|48\.5|49|50)%'|width:\s*'(47|48|48\.5|49)%'|numColumns=\{2\}/
  assert.deepEqual(
    offenders((f) => TWO_COLUMNS.test(f.text)),
    []
  )
})

test('the screen size is read with useWindowClass, never Dimensions.get (it does not follow rotation or split view)', () => {
  assert.deepEqual(
    offenders((f) => /Dimensions\.get\(/.test(f.text)),
    []
  )
})

test('every Modal can rotate (React Native defaults an iOS Modal to portrait only)', () => {
  const bad = files.filter((f) => /<Modal\b/.test(f.text) && !/supportedOrientations=/.test(f.text)).map((f) => f.path)
  assert.deepEqual(bad, [])
})

test('the layout pieces exist where the pages expect them', () => {
  const paths = new Set(files.map((f) => f.path))
  for (const p of ['shared/layout/windowClass.ts', 'shared/layout/useWindowClass.ts', 'shared/ui/ResponsiveGrid.tsx', 'shared/ui/ContentColumn.tsx']) assert.ok(paths.has(p), p)
})
