/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { retailActivity } from './activity.ts'

const idle = { paying: false, checkingPrice: false, choosingHeld: false, searching: false, notFound: false, hasItems: false }

test('with nothing open, the status is about the sale', () => {
  assert.equal(retailActivity(idle), 'ready')
  assert.equal(retailActivity({ ...idle, hasItems: true }), 'selling')
})

test('a code that was not found shows even during a sale and with the code still in the search box', () => {
  assert.equal(retailActivity({ ...idle, hasItems: true, notFound: true }), 'notFound')
  assert.equal(retailActivity({ ...idle, notFound: true, searching: true }), 'notFound')
})

test('what is open on top wins', () => {
  assert.equal(retailActivity({ ...idle, hasItems: true, searching: true, checkingPrice: true }), 'price')
  assert.equal(retailActivity({ ...idle, hasItems: true, searching: true, choosingHeld: true }), 'held')
  assert.equal(retailActivity({ ...idle, hasItems: true, searching: true, paying: true }), 'paying')
})
