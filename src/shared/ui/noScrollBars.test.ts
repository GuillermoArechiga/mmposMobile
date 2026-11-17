/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { sourceFiles } from '../../test/sourceFiles.ts'

// The app shows no scroll bars: every ScrollView says so for the direction it scrolls (a horizontal one hides the
// horizontal bar, a vertical one the vertical bar).
test('every ScrollView hides its scroll indicator', () => {
  const offenders: string[] = []
  for (const file of sourceFiles()) {
    for (const match of file.text.matchAll(/<ScrollView\b([\s\S]*?)>/g)) {
      const props = match[1]
      const needed = /\bhorizontal\b/.test(props) ? 'showsHorizontalScrollIndicator={false}' : 'showsVerticalScrollIndicator={false}'
      if (!props.includes(needed)) offenders.push(`${file.path}: missing ${needed}`)
    }
  }
  assert.deepEqual(offenders, [])
})
