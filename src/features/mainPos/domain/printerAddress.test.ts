import { test } from 'node:test'
import assert from 'node:assert/strict'
import { findPrinters, parsePrinterAddress, printerAddressText } from './printerAddress.ts'

test('an address is an IPv4 with an optional port', () => {
  assert.deepEqual(parsePrinterAddress(' 192.168.1.50 '), { address: '192.168.1.50', port: 9100 })
  assert.deepEqual(parsePrinterAddress('192.168.1.50:9101'), { address: '192.168.1.50', port: 9101 })
  for (const wrong of ['', 'printer', '192.168.1', '192.168.1.256', '192.168.1.5:0', '192.168.1.5:70000']) assert.equal(parsePrinterAddress(wrong), null)
  assert.equal(printerAddressText({ address: '10.0.0.5', port: 9100 }), '10.0.0.5')
  assert.equal(printerAddressText({ address: '10.0.0.5', port: 9101 }), '10.0.0.5:9101')
})

test('the search asks every other address once and lists the ones that answer in order', async () => {
  const asked: string[] = []
  const found = await findPrinters('192.168.1.20', async (address, port) => {
    asked.push(address)
    assert.equal(port, 9100)
    return ['192.168.1.200', '192.168.1.5'].includes(address)
  })
  assert.deepEqual(found, ['192.168.1.5', '192.168.1.200'])
  assert.equal(new Set(asked).size, 253)
  assert.equal(asked.length, 253)
})
