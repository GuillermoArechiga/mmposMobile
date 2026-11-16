/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { resources } from './resources.ts'

function keys(value: unknown, prefix = ''): string[] {
  if (value === null || typeof value !== 'object') return [prefix]
  return Object.entries(value).flatMap(([k, v]) => keys(v, prefix ? `${prefix}.${k}` : k))
}

test('Spanish and English have exactly the same namespaces and keys', () => {
  assert.deepEqual(Object.keys(resources.en).sort(), Object.keys(resources.es).sort())
  for (const ns of Object.keys(resources.es) as (keyof typeof resources.es)[]) {
    assert.deepEqual(keys(resources.en[ns]).sort(), keys(resources.es[ns]).sort(), ns)
  }
})

test('no translation is empty', () => {
  for (const lang of ['es', 'en'] as const) {
    for (const ns of Object.keys(resources[lang]) as (keyof typeof resources.es)[]) {
      for (const key of keys(resources[lang][ns])) {
        const value = key.split('.').reduce<unknown>((o, k) => (o as Record<string, unknown>)[k], resources[lang][ns])
        assert.ok(String(value).trim().length > 0, `${lang}:${ns}.${key}`)
      }
    }
  }
})

test('interpolation placeholders match between languages', () => {
  const placeholders = (text: string) => [...text.matchAll(/{{\s*(\w+)\s*}}/g)].map((m) => m[1]).sort()
  for (const ns of Object.keys(resources.es) as (keyof typeof resources.es)[]) {
    for (const key of keys(resources.es[ns])) {
      const pick = (lang: 'es' | 'en') =>
        String(key.split('.').reduce<unknown>((o, k) => (o as Record<string, unknown>)[k], resources[lang][ns]))
      assert.deepEqual(placeholders(pick('es')), placeholders(pick('en')), `${ns}.${key}`)
    }
  }
})
