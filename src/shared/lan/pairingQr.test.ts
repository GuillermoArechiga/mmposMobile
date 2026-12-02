/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parsePairingQr } from './pairingQr.ts'

test('reads the main pairing QR: every address and the PIN', () => {
  const qr = JSON.stringify({ t: 'mmpos-pair', v: 1, urls: ['http://192.168.0.10:45678', 'http://10.0.0.5:45678'], pin: '123456' })
  assert.deepEqual(parsePairingQr(qr), { urls: ['http://192.168.0.10:45678', 'http://10.0.0.5:45678'], pin: '123456' })
})

test('anything else is not a pairing code', () => {
  assert.equal(parsePairingQr('7501039122105'), null)
  assert.equal(parsePairingQr('{"t":"other","urls":["http://a"],"pin":"123456"}'), null)
  assert.equal(parsePairingQr(JSON.stringify({ t: 'mmpos-pair', urls: ['http://a:45678'], pin: '12' })), null)
  assert.equal(parsePairingQr(JSON.stringify({ t: 'mmpos-pair', urls: [], pin: '123456' })), null)
})
