/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { resources } from './resources.ts'
import { sourceFiles } from '../test/sourceFiles.ts'

// Every explicit "namespace:key" literal used in the code must exist in BOTH languages: a missing key renders the
// raw key on screen (this caught "settings:changeMode" after the web's settings strings replaced the app's).
const KEY = /\bt[A-Za-z]*\(\s*['"]([a-zA-Z]+):([\w.]+)['"]/g

function lookup(lang: 'es' | 'en', ns: string, path: string): unknown {
  const root = (resources[lang] as Record<string, unknown>)[ns]
  return path.split('.').reduce<unknown>((node, part) => (node && typeof node === 'object' ? (node as Record<string, unknown>)[part] : undefined), root)
}

test('every "namespace:key" used in the code exists in Spanish and English', () => {
  const missing: string[] = []
  for (const file of sourceFiles()) {
    for (const [, ns, key] of file.text.matchAll(KEY)) {
      for (const lang of ['es', 'en'] as const) {
        const value = lookup(lang, ns, key)
        // i18next plural keys live as key_one / key_other.
        const plural = lookup(lang, ns, `${key}_one`) ?? lookup(lang, ns, `${key}_other`)
        if (value === undefined && plural === undefined) missing.push(`${file.path}: ${lang} ${ns}:${key}`)
      }
    }
  }
  assert.deepEqual(missing, [])
})
