/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { deflateSync } from 'node:zlib'
import { LogoError, logoFromPixels } from '../../../engine/ticketLogoImage.js'
import { pngPixels } from './pngPixels.ts'

const chunk = (type: string, body: Uint8Array) => {
  const out = Buffer.alloc(body.length + 12)
  out.writeUInt32BE(body.length)
  out.write(type, 4)
  out.set(body, 8)
  return out
}

/** A PNG whose rows (filter byte first) are already filtered; the data is split in two chunks, as phones do. */
function png({ width, rows, depth = 8, color = 6, interlaced = 0 }: { width: number; rows: number[][]; depth?: number; color?: number; interlaced?: number }) {
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width)
  header.writeUInt32BE(rows.length, 4)
  header.set([depth, color, 0, 0, interlaced], 8)
  const data = deflateSync(Buffer.from(rows.flat()))
  return new Uint8Array(Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', header), chunk('IDAT', data.subarray(0, 5)), chunk('IDAT', data.subarray(5)), chunk('IEND', Buffer.alloc(0))]))
}

test('undoes every row filter', () => {
  // Grey, 3 wide: the same row 10 20 30 stored with each of the five filters.
  const rows = [
    [0, 10, 20, 30],
    [1, 10, 10, 10],
    [2, 0, 0, 0],
    [3, 5, 5, 5],
    [4, 0, 0, 0]
  ]
  const { data, width, height } = pngPixels(png({ width: 3, rows, color: 0 }))
  assert.deepEqual([width, height], [3, 5])
  for (let y = 0; y < 5; y++) assert.deepEqual([...data.subarray(y * 12, y * 12 + 12)], [10, 10, 10, 255, 20, 20, 20, 255, 30, 30, 30, 255])
})

test('reads colors with and without transparency, in 8 and 16 bits', () => {
  assert.deepEqual([...pngPixels(png({ width: 1, rows: [[0, 1, 2, 3, 4]] })).data], [1, 2, 3, 4])
  assert.deepEqual([...pngPixels(png({ width: 1, rows: [[0, 1, 2, 3]], color: 2 })).data], [1, 2, 3, 255])
  assert.deepEqual([...pngPixels(png({ width: 1, rows: [[0, 9, 7]], color: 4 })).data], [9, 9, 9, 7])
  assert.deepEqual([...pngPixels(png({ width: 1, rows: [[0, 1, 99, 2, 99, 3, 99, 4, 99]], depth: 16 })).data], [1, 2, 3, 4])
})

test('refuses what it cannot read instead of drawing noise', () => {
  assert.throws(() => pngPixels(png({ width: 1, rows: [[0, 1]], color: 3 })))
  assert.throws(() => pngPixels(png({ width: 1, rows: [[0, 1, 2, 3, 4]], interlaced: 1 })))
  assert.throws(() => pngPixels(new Uint8Array(4)))
})

test('a white logo without background becomes a dark one that fits the paper', () => {
  const row = [0, ...Array.from({ length: 60 }, (_, x) => (x < 5 ? [0, 0, 0, 0] : [255, 255, 255, 255])).flat()]
  const logo = logoFromPixels(pngPixels(png({ width: 60, rows: Array.from({ length: 30 }, () => row) })))
  const bytes = Buffer.from(logo.split(',')[1], 'base64')
  assert.deepEqual([bytes.readInt32LE(18), bytes.readInt32LE(22)], [110, 60])
  assert.equal(bytes[62], 0xff)
})

test('a blank picture says why', () => {
  const blank = png({ width: 20, rows: Array.from({ length: 20 }, () => [0, ...Array<number>(80).fill(255)]) })
  assert.throws(() => logoFromPixels(pngPixels(blank)), (error: unknown) => error instanceof LogoError && error.code === 'logoEmpty')
})
