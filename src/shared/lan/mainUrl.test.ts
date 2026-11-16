/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DEFAULT_MAIN_PORT, isValidPin, normalizeMainUrl } from './mainUrl.ts'

test('a bare IP gets the scheme and the main device port', () => {
  assert.equal(normalizeMainUrl('192.168.0.232'), `http://192.168.0.232:${DEFAULT_MAIN_PORT}`)
  assert.equal(normalizeMainUrl('  192.168.0.232  '), `http://192.168.0.232:${DEFAULT_MAIN_PORT}`)
})

test('an explicit port and scheme are kept; a trailing slash is dropped', () => {
  assert.equal(normalizeMainUrl('192.168.0.232:4100'), 'http://192.168.0.232:4100')
  assert.equal(normalizeMainUrl('http://caja.local:45678/'), 'http://caja.local:45678')
})

test('anything that is not a plausible host is rejected', () => {
  for (const bad of ['', '   ', 'not a host', 'http://', '192.168.0.1:99999', 'a b.local', '192.168.0.1:abc']) {
    assert.equal(normalizeMainUrl(bad), null, bad)
  }
})

test('a PIN is exactly six digits', () => {
  assert.equal(isValidPin('123456'), true)
  assert.equal(isValidPin(' 123456 '), true)
  for (const bad of ['12345', '1234567', '12345a', '', '１２３４５６']) assert.equal(isValidPin(bad), false, bad)
})
