/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { AppError, endsSession } from './errors.ts'
import { createGqlClient } from './gqlClient.ts'

const answering = (status: number, body: string) =>
  createGqlClient({
    url: 'http://test',
    getAccessToken: async () => 'token',
    refresh: async () => null,
    onSessionExpired: () => {},
    fetchImpl: (async () => new Response(body, { status })) as typeof fetch
  })

test('a server in trouble counts as not reaching it, never as an ended session', async () => {
  for (const [status, body] of [[502, '<html>Bad gateway</html>'], [500, '{"errors":[{"message":"boom"}]}'], [200, 'not json']] as const) {
    await assert.rejects(answering(status, body).request('query { me }'), (error: AppError) => error.isConnectivity && !endsSession(error))
  }
})

test('only the server saying the session is over ends it', () => {
  assert.equal(endsSession(new AppError('SESSION_EXPIRED')), true)
  assert.equal(endsSession(new AppError('VALIDATION', null, 'Unauthorized')), true)
  assert.equal(endsSession(new AppError('VALIDATION', null, 'INTERNAL_SERVER_ERROR')), false)
  assert.equal(endsSession(new AppError('CONTRACT')), false)
})
