/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { AppError } from '../../../shared/api/errors.ts'
import type { ReadyPhoto } from '../../../shared/photo/photoPlace.ts'
import { createPhotoUpload, PhotoError, productsUsing, uploadProblem, type PhotoState } from './photoUpload.ts'

const ready = (id: string) => async (): Promise<ReadyPhoto> => ({ id, uri: `file:///${id}.webp`, bytes: Uint8Array.of(1), type: 'image/webp' })

function setup(photoId: string | null = null) {
  const states: PhotoState[] = []
  const sent: string[] = []
  const saved: (string | null)[] = []
  const answers: (Error | Promise<void> | undefined)[] = []
  const commits: (Error | undefined)[] = []
  const photo = createPhotoUpload({
    photoId,
    upload: async ({ id }) => {
      sent.push(id)
      const answer = answers.shift()
      if (answer instanceof Error) throw answer
      await answer
      return id
    },
    onState: (state) => void states.push(state)
  })
  const commit = async (id: string | null) => {
    const answer = commits.shift()
    if (answer) throw answer
    saved.push(id)
  }
  return { photo, commit, answers, commits, sent, saved, states, last: () => states[states.length - 1] }
}

test('a photo is uploaded first and then written on the product', async () => {
  const s = setup('old')
  await s.photo.use(ready('new'), s.commit)
  assert.deepEqual(s.states.map((x) => [x.phase, x.photoId]), [['converting', 'old'], ['uploading', 'old'], ['idle', 'new']])
  assert.deepEqual([s.sent, s.saved], [['new'], ['new']])
})

test('saving waits for a photo on its way', async () => {
  const s = setup()
  let arrive = () => {}
  s.answers.push(new Promise<void>((resolve) => (arrive = resolve)))
  void s.photo.use(ready('new'), s.commit)
  let result: { settled: boolean; photoId: string | null } | null = null
  const waiting = s.photo.settle().then((r) => (result = r))
  await new Promise((resolve) => setImmediate(resolve))
  assert.equal(result, null)
  arrive()
  await waiting
  assert.deepEqual(result, { settled: true, photoId: 'new' })
})

test('a failed upload keeps the picture: the same one is sent again, with the same id', async () => {
  const s = setup('old')
  s.answers.push(new AppError('NETWORK'))
  await s.photo.use(ready('new'), s.commit)
  assert.deepEqual(s.last(), { photoId: 'old', preview: 'file:///new.webp', phase: 'failed', problem: 'offline' })
  assert.deepEqual(await s.photo.settle(), { settled: false, photoId: 'old' })
  assert.deepEqual(s.saved, [])
  await s.photo.retry(s.commit)
  assert.deepEqual([s.sent, s.saved, s.last().phase], [['new', 'new'], ['new'], 'idle'])
})

test('giving up a failed photo saves without it: the product keeps what it had', async () => {
  const s = setup('old')
  s.answers.push(new AppError('SERVER', 'HTTP 503', 'PHOTOS_DISABLED'))
  await s.photo.use(ready('new'), s.commit)
  s.photo.giveUp()
  assert.deepEqual(s.last(), { photoId: 'old', preview: null, phase: 'idle', problem: null })
  assert.deepEqual(await s.photo.settle(), { settled: true, photoId: 'old' })
})

test('uploaded but not written on the product: it says so and can be tried again', async () => {
  const s = setup()
  s.commits.push(new AppError('VALIDATION', null, 'Item not found'))
  await s.photo.use(ready('new'), s.commit)
  assert.deepEqual([s.last().phase, s.last().problem, s.last().photoId], ['failed', 'notSaved', null])
  await s.photo.retry(s.commit)
  assert.deepEqual([s.saved, s.last().photoId], [['new'], 'new'])
})

test('removing writes null; if that fails the photo is still there', async () => {
  const s = setup('old')
  s.commits.push(new AppError('TIMEOUT'))
  await s.photo.remove(s.commit)
  assert.deepEqual([s.last().phase, s.last().photoId, s.last().problem], ['failed', 'old', 'offline'])
  await s.photo.retry(s.commit)
  assert.deepEqual([s.saved, s.last().photoId, s.last().phase], [[null], null, 'idle'])
})

test('a file that is not a picture changes nothing and does not hold the save', async () => {
  const s = setup('old')
  await s.photo.use(async () => {
    throw new Error('decode')
  }, s.commit)
  assert.deepEqual([s.last().problem, s.last().photoId], ['notPicture', 'old'])
  await s.photo.use(async () => {
    throw new PhotoError('tooBig')
  }, s.commit)
  assert.equal(s.last().problem, 'tooBig')
  assert.deepEqual(await s.photo.settle(), { settled: true, photoId: 'old' })
  assert.deepEqual(s.sent, [])
})

test('one change at a time', async () => {
  const s = setup()
  const first = s.photo.use(ready('one'), s.commit)
  await Promise.all([first, s.photo.use(ready('two'), s.commit), s.photo.remove(s.commit)])
  assert.deepEqual([s.sent, s.saved], [['one'], ['one']])
})

test("the server's refusals in words", () => {
  const refusal = (code: string) => uploadProblem(new AppError('VALIDATION', null, code))
  assert.deepEqual(['PHOTO_INVALID', 'PHOTO_TOO_LARGE', 'SUBSCRIPTION_REQUIRED', 'PHOTO_ID_TAKEN'].map(refusal), ['notPicture', 'tooBig', 'subscription', 'unavailable'])
  assert.equal(uploadProblem(new Error('x')), 'unavailable')
})

test('how many products share an extra: linked now, deleted products aside', () => {
  const uses = (modifierId: string, isActive = true, deletedAt: string | null = null) => ({ deletedAt, modifiers: [{ isActive, modifierId }] })
  assert.equal(productsUsing([uses('m'), uses('m'), uses('m', false), uses('m', true, '2026-01-01'), uses('other')], 'm'), 2)
  assert.equal(productsUsing([uses('m')], null), 0)
})
