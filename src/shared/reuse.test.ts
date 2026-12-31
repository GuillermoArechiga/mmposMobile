/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { sourceFiles } from '../test/sourceFiles.ts'

/**
 * What the app has one of. Writing any of these by hand again is how screens drift apart: use the shared one, and give
 * it what it lacks.
 */
const ONE_OF: { what: string; written: RegExp; only: readonly string[] }[] = [
  { what: 'the on/off switch is Toggle (or SwitchRow, or OptionRow)', written: /<Switch\b/, only: ['shared/ui/Toggle.tsx'] },
  { what: 'a search box is SearchField', written: /<TextField\b(?:(?!\/>)[\s\S])*?icon=\{Search\}/, only: ['shared/ui/SearchField.tsx'] },
  { what: 'the top bar is AppBar, and its buttons are BarButton', written: /paddingTop: (?:insets\.)?top\b/, only: ['shared/ui/AppBar.tsx'] },
  { what: 'an error in words is useErrorText (or ErrorText)', written: /serverText\([^)]*\)\s*\?\?\s*\w+\(userMessageKey/, only: ['shared/hooks/useErrorText.ts'] },
  { what: 'coming back to the front is onForeground', written: /AppState\.addEventListener\([^;]*?'active'\)\s*(?:void\s+)?\w+\([^)]*\)\s*\}\)/, only: ['shared/hooks/onForeground.ts', 'features/mainPos/hooks/useHosting.ts'] },
  { what: 'a request with a time limit is timedFetch (the two that look for the main never throw)', written: /new AbortController\(\)[\s\S]*?setTimeout\(\(\) => controller\.abort\(\)/, only: ['shared/api/timedFetch.ts', 'shared/lan/discovery.ts', 'shared/lan/relocate.ts'] },
  { what: 'an icon in a tinted square is IconTile', written: /<View style=\{\[styles\.\w+, \{ backgroundColor: withOpacity\((\w+), 0\.1\d?\) \}\]\}>\s*<Icon\b/, only: ['shared/ui/IconTile.tsx'] }
]

for (const { what, written, only } of ONE_OF) {
  test(`one of each: ${what}`, () => {
    const files = sourceFiles().filter((file) => !file.path.endsWith('.test.ts'))
    assert.deepEqual(files.filter((file) => !only.includes(file.path) && written.test(file.text)).map((file) => file.path), [])
  })
}
