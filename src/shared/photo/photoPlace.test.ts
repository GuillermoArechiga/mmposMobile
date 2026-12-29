/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cloudPhotoImage, lanPhotoImage, onOwnPhotos, ownPhotos, photoOf, photosHere, type PhotoPlace } from './photoPlace.ts'

const ID = 'a2a5e2f0-5c0e-4f5e-9a39-0c1d2e3f4a5b'

test('the cloud copy is public and may stay on disk', () => {
  assert.deepEqual(cloudPhotoImage('https://api', ID, 'full'), { uri: `https://api/photos/${ID}/full.webp`, cachePolicy: 'memory-disk' })
})

test("the main's copy carries the device's sign-in outside the address and is kept in memory only", () => {
  const image = lanPhotoImage({ url: 'http://192.168.0.2:45678', token: 'secret' }, ID, 'thumb')
  assert.deepEqual(image, { uri: `http://192.168.0.2:45678/photos/${ID}/thumb.webp`, headers: { 'x-local-token': 'secret' }, cachePolicy: 'memory' })
})

test('what is not a photo id asks for nothing', () => {
  for (const id of ['', 'x', '../health', ID.toUpperCase()]) assert.equal(cloudPhotoImage('https://api', id, 'thumb'), null, id)
})

test("a variation shows its own photo, or its product's", () => {
  assert.equal(photoOf({ photoId: 'item' }, { photoId: 'own' }), 'own')
  assert.equal(photoOf({ photoId: 'item' }, { photoId: null }), 'item')
  assert.equal(photoOf({ photoId: null }), null)
})

test('this device answers with its own photos while it is the main, and says when that changes', () => {
  let changes = 0
  const stop = onOwnPhotos(() => void changes++)
  const place: PhotoPlace = { image: () => null, enabled: async () => true, save: async ({ id }) => id }
  photosHere(place)
  assert.equal(ownPhotos(), place)
  photosHere(null)
  assert.equal(ownPhotos(), null)
  stop()
  photosHere(null)
  assert.equal(changes, 2)
})
