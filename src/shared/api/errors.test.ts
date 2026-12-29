/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { AppError, toAppError, userMessageKey, type ErrorCode } from './errors.ts'
import { resources } from '../../i18n/resources.ts'

const CODES: ErrorCode[] = [
  'NOT_LINKED',
  'NETWORK',
  'TIMEOUT',
  'UNLINKED',
  'SESSION_EXPIRED',
  'MAIN_SUPERSEDED',
  'FORBIDDEN',
  'INVALID_PIN',
  'SERVER',
  'VALIDATION',
  'CONTRACT',
  'UNKNOWN'
]

test('every error code has a user-facing message in both languages', () => {
  for (const code of CODES) {
    const key = userMessageKey(new AppError(code)).replace('errors:', '')
    for (const lang of ['es', 'en'] as const) {
      const text = (resources[lang].errors as unknown as Record<string, string>)[key]
      assert.ok(text && text.length > 0, `${lang} ${code} -> ${key}`)
    }
  }
})

test('only connectivity failures mean "show the last copy and retry"', () => {
  assert.equal(new AppError('NETWORK').isConnectivity, true)
  assert.equal(new AppError('TIMEOUT').isConnectivity, true)
  for (const code of CODES.filter((c) => c !== 'NETWORK' && c !== 'TIMEOUT')) {
    assert.equal(new AppError(code).isConnectivity, false, code)
  }
})

test('unknown throwables become UNKNOWN errors; AppErrors pass through untouched', () => {
  const original = new AppError('FORBIDDEN', 'x')
  assert.equal(toAppError(original), original)
  assert.equal(toAppError(new Error('boom')).code, 'UNKNOWN')
  assert.equal(toAppError('boom').detail, 'boom')
})
