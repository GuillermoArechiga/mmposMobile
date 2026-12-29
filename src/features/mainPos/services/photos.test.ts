/// <reference types="node" />
/** Photos on a main phone: the real engine on a real SQLite and real files, against a small stand-in for the server. */
import { after, before, beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { __resetPhotosForTest } from '../../../engine/desktop/main/lib/photos/photoManager.js'
import { closeEngine, engineStatus, openEngine, uploadPending, type EngineRequest, type PhotoFiles } from '../../../engine/engine.js'
import { countWaitingPhotos, forgetPhotos, onPhotoAvailable, photosEnabled, readPhoto, savePhoto, startPhotos, wakePhotos } from '../../../engine/photos.js'
import { invoke } from '../../../engine/platform/electron.js'
import { photoStore } from '../../../engine/platform/photoStore.js'
import '../../../engine/pos.js'
import { AppError } from '../../../shared/api/errors.ts'
import { createRestClient } from '../../../shared/api/restClient.ts'
import { onOwnPhotos, ownPhotos, type ReadyPhoto } from '../../../shared/photo/photoPlace.ts'
import { showOwnPhotos } from './ownPhotos.ts'
import { createPhotoServer } from './photoServer.ts'

const bytesOf = (...start: number[]) => Uint8Array.from({ length: 40 }, (_, i) => start[i] ?? 0)
const jpeg = bytesOf(0xff, 0xd8, 0xff)
const webp = bytesOf(0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50)
const ID = 'a2a5e2f0-5c0e-4f5e-9a39-0c1d2e3f4a5b'

type Sent = { method: string; path: string; headers: Record<string, string>; body: unknown }
let native: DatabaseSync
let root: string
let folder: string
let room: number
let failRename: boolean
let sent: Sent[]
let uploads: { payload: { photoId?: string | null; variations: { photoId?: string }[]; modifiers: { modifier: { photoId?: string } }[] } }[]
let online: boolean
let signedIn: boolean
let respond: (sent: Sent) => Response
let expired: number

const files: PhotoFiles = {
  read: async (name) => (existsSync(join(folder, name)) ? new Uint8Array(readFileSync(join(folder, name))) : null),
  async write(name, bytes) {
    mkdirSync(folder, { recursive: true })
    writeFileSync(join(folder, name), bytes.slice(0, room))
    if (bytes.length > room) throw new Error('no space')
  },
  async rename(from, to) {
    if (failRename) throw new Error('rename')
    renameSync(join(folder, from), join(folder, to))
  },
  remove: async (name) => rmSync(join(folder, name), { force: true }),
  list: async () => stored().map((name) => ({ name, modifiedAt: statSync(join(folder, name)).mtimeMs })),
  removeAll: async () => rmSync(folder, { recursive: true, force: true }),
  hasRoomFor: (size) => size <= room
}
const stored = () => (existsSync(folder) ? readdirSync(folder).sort() : [])
const uriOf = (name: string) => (existsSync(join(folder, name)) ? `file://${join(folder, name)}` : null)

const json = (status: number, body: object) => new Response(JSON.stringify(body), { status })
/** What a server with photos answers: it has every photo asked for. */
const normal = ({ path }: Sent) => (path === '/photos/status' ? json(200, { enabled: true }) : path.endsWith('.webp') ? new Response(webp) : json(200, { success: true }))

const client = createRestClient({
  baseUrl: 'http://api',
  appVersion: '1.0.0',
  getAccessToken: async () => 'token',
  refresh: async () => null,
  onSessionExpired: () => void expired++,
  fetchImpl: (async (url: string, init: RequestInit) => {
    if (!online) throw new TypeError('Network request failed')
    const request = { method: init.method ?? 'GET', path: url.replace('http://api', ''), headers: (init.headers ?? {}) as Record<string, string>, body: init.body }
    sent.push(request)
    return respond(request)
  }) as unknown as typeof fetch
})
const server = createPhotoServer({ ...client, canUpload: () => signedIn })

async function restRequest({ path, body }: EngineRequest) {
  if (!online || path !== '/sync/upload') throw new Error('offline')
  const { transactions } = body as { transactions: { id: string; table: string }[] }
  uploads.push(...(transactions.filter(({ table }) => table === 'item') as unknown as typeof uploads))
  return { success: true, processedIds: transactions.map(({ id }) => id), errors: [] }
}

const console_ = { log: console.log, warn: console.warn, error: console.error }
before(() => {
  console.log = console.warn = console.error = () => {}
  root = mkdtempSync(join(tmpdir(), 'mmpos-photos-'))
})
beforeEach(() => {
  closeEngine()
  __resetPhotosForTest()
  native?.close()
  native = new DatabaseSync(':memory:')
  folder = join(root, randomUUID())
  room = Infinity
  failRename = false
  sent = []
  uploads = []
  online = signedIn = true
  respond = normal
  expired = 0
  type Bind = Parameters<ReturnType<DatabaseSync['prepare']>['run']>
  const bind = (params: unknown) => params as unknown as Bind
  openEngine({
    deviceIdentifier: 'main-1',
    sqlite: {
      exec: (sql) => native.exec(sql),
      run: (sql, params) => ({ changes: Number(native.prepare(sql).run(...bind(params)).changes) }),
      get: (sql, params) => native.prepare(sql).get(...bind(params)),
      all: (sql, params) => native.prepare(sql).all(...bind(params))
    },
    randomUUID,
    randomBytes: (n) => randomBytes(n),
    sha256: async (text) => createHash('sha256').update(text).digest('hex'),
    restRequest,
    graphql: async () => null,
    listen: () => () => {},
    sendToPrinter: async () => {},
    photos: { files, server }
  })
})
after(() => {
  Object.assign(console, console_)
  closeEngine()
  native.close()
  rmSync(root, { recursive: true, force: true })
})

const posts = () => sent.filter(({ method }) => method === 'POST')
async function saved(bytes = jpeg) {
  const result = await savePhoto({ bytes })
  assert.ok(result.success)
  await wakePhotos()
  return result.photoId
}
const useIn = (photoId: string) => native.prepare(`INSERT INTO item (id, name, price, photoId) VALUES (?, 'x', 1, ?)`).run(randomUUID(), photoId)

test('a file is stored whole or not at all, also when it replaces another', async () => {
  await photoStore.write('a.webp', webp)
  failRename = true
  await assert.rejects(photoStore.write('a.webp', jpeg), /rename/)
  failRename = false
  room = 10
  await assert.rejects(photoStore.write('a.webp', jpeg), /^Error: PHOTO_DISK_FULL$/)
  assert.deepEqual(await photoStore.read('a.webp'), webp)
  assert.deepEqual(stored(), ['a.webp'])
  room = Infinity
  await photoStore.write('a.webp', jpeg)
  assert.deepEqual(await photoStore.read('a.webp'), jpeg)
})

test('the files are listed with their dates, and only plain names are taken', async () => {
  assert.deepEqual(await photoStore.list(), [])
  assert.equal(await photoStore.read('b.webp'), null)
  await photoStore.remove('b.webp')
  await photoStore.write('b.webp', webp)
  const [file] = await photoStore.list()
  assert.equal(file.name, 'b.webp')
  assert.ok(Math.abs(Date.now() - file.modifiedAt) < 5000)
  for (const name of ['', '..', '.hidden', '../db', 'a/b', 'a\\b']) {
    await assert.rejects(photoStore.read(name), /Invalid photo file name/)
    await assert.rejects(photoStore.write(name, webp), /Invalid photo file name/)
    await assert.rejects(photoStore.remove(name), /Invalid photo file name/)
  }
  await photoStore.removeAll()
  assert.deepEqual(stored(), [])
})

test("the server's answers reach the engine with their status, code and whether anybody answered", async () => {
  const refusal = async (answer: () => Response) => {
    respond = answer
    const err = await server.upload(ID, webp, 'image/webp').then(() => null, (e) => e)
    return [err?.status, err?.message, err?.offline]
  }
  assert.deepEqual(await refusal(() => json(409, { message: 'PHOTO_ID_TAKEN' })), [409, 'PHOTO_ID_TAKEN', false])
  assert.deepEqual(await refusal(() => new Response('<html>', { status: 413 })), [413, 'SERVER', false])
  assert.deepEqual(await refusal(() => json(503, { message: 'PHOTOS_DISABLED' })), [503, 'PHOTOS_DISABLED', false])
  assert.deepEqual(await refusal(() => json(401, { message: 'Unauthorized' })), [401, 'SESSION_EXPIRED', false])
  assert.equal((await refusal(() => new Response('<html>', { status: 502 })))[2], true)
  // A wifi's sign-in page is not the server taking the photo.
  assert.deepEqual(await refusal(() => new Response('<html>')), [undefined, 'CONTRACT', false])
  online = false
  assert.equal((await refusal(normal as () => Response))[2], true)
  await assert.rejects(server.isEnabled(), { code: 'SYNC_SERVER_UNAVAILABLE' })
  await assert.rejects(server.download(ID, 'thumb'), { code: 'SYNC_SERVER_UNAVAILABLE' })

  online = true
  expired = 0
  respond = () => json(404, { message: 'Not found' })
  assert.deepEqual([await server.isEnabled(), await server.download(ID, 'thumb')], [false, null])
  respond = () => new Response('', { status: 401 })
  await assert.rejects(server.download(ID, 'thumb'), { code: 'SYNC_SERVER_UNAVAILABLE' })
  assert.equal(expired, 0)
})

test('without internet a photo is kept, shown and counted; back online it is sent once, as it was', async () => {
  online = false
  const photoId = await saved()
  assert.deepEqual(stored(), [`${photoId}.original`])
  assert.deepEqual((await readPhoto(photoId, 'thumb'))?.bytes, jpeg)
  assert.deepEqual([countWaitingPhotos(), engineStatus().pending], [1, 1])
  assert.equal(await uploadPending(), 1)

  online = true
  await wakePhotos()
  assert.deepEqual(posts().map(({ path, headers, body }) => [path, headers['Content-Type'], headers.Authorization, body]), [[`/photos/${photoId}`, 'image/jpeg', 'Bearer token', jpeg]])
  assert.equal(await uploadPending(), 0)
  assert.equal(posts().length, 1)
})

test('it is not sent without a session of this business, and a refusal for good is not repeated', async () => {
  signedIn = false
  await saved()
  assert.deepEqual([posts().length, countWaitingPhotos()], [0, 1])
  signedIn = true
  respond = (request) => (request.method === 'POST' ? json(400, { message: 'PHOTO_INVALID' }) : normal(request))
  await wakePhotos()
  await wakePhotos()
  assert.deepEqual([posts().length, countWaitingPhotos()], [1, 0])
})

test('a product, its variation and its extra are saved offline with their photos, and sent with them', async () => {
  online = false
  const [item, variation, extra] = [await saved(), await saved(), await saved()]
  const created = (await invoke('item:create', [{ name: 'Café', price: 10, productType: 'VARIATION', photoId: item, variations: [{ name: 'Chico', price: 10, photoId: variation }] }])) as { id: string }
  const now = (await invoke('item:getById', [created.id])) as object
  await invoke('item:applyChange', [{ ...now, modifiers: [{ id: randomUUID(), itemId: created.id, isActive: 1, modifier: { id: randomUUID(), name: 'Leche', price: 5, photoId: extra } }] }])

  const read = (await invoke('item:getById', [created.id])) as { photoId: string; variations: { photoId: string }[]; modifiers: { modifier: { photoId: string } }[] }
  assert.deepEqual([read.photoId, read.variations[0].photoId, read.modifiers[0].modifier.photoId], [item, variation, extra])

  online = true
  await wakePhotos()
  assert.equal(await uploadPending(), 0)
  assert.deepEqual(posts().map(({ path }) => path).sort(), [item, variation, extra].map((id) => `/photos/${id}`).sort())
  const { payload } = uploads[uploads.length - 1]
  assert.deepEqual([payload.photoId, payload.variations[0].photoId, payload.modifiers[0].modifier.photoId], [item, variation, extra])
})

test('leaving the location forgets its photos, also one still arriving', async () => {
  await saved()
  let arrive = () => {}
  const arrived = new Promise<void>((resolve) => (arrive = resolve))
  const { download } = server
  let asked = () => {}
  const asking = new Promise<void>((resolve) => (asked = resolve))
  server.download = async (...input) => {
    asked()
    await arrived
    return download(...input)
  }
  useIn(ID)
  const working = wakePhotos()
  await asking
  await forgetPhotos()
  arrive()
  await working
  server.download = download
  assert.deepEqual(stored(), [])
})

test('closing stops the background work', async () => {
  startPhotos()
  closeEngine()
  // Nothing keeps running: the test process could not end.
  assert.throws(() => countWaitingPhotos(), /not open/)
})

test("this device's screens: the picture as chosen, then the server's, and a large one when it is opened", async () => {
  online = false
  let changes = 0
  const unsubscribe = onOwnPhotos(() => void changes++)
  const stop = showOwnPhotos({ uriOf, enabled: photosEnabled, save: savePhoto, read: readPhoto, onAvailable: onPhotoAvailable })
  const image = (id: string, size: 'thumb' | 'full') => ownPhotos()?.image(id, size)?.uri.split(`${id}.`)[1] ?? null
  const settled = async () => {
    const before = changes
    for (let i = 0; i < 100 && changes === before; i++) await new Promise((resolve) => setTimeout(resolve, 20))
    assert.equal(changes, before + 1)
  }
  const photo: ReadyPhoto = { id: ID, uri: 'file:///x', bytes: jpeg, type: 'image/jpeg' }
  const id = await ownPhotos()!.save(photo)
  assert.notEqual(id, ID)
  // The product could not be saved and the form tries again: the same photo, not a second one.
  assert.equal(await ownPhotos()!.save(photo), id)
  assert.equal(countWaitingPhotos(), 1)
  assert.deepEqual([image(id, 'thumb'), image(id, 'full'), image(ID, 'thumb'), image('../db', 'full')], ['original', 'original', null, null])
  await assert.rejects(ownPhotos()!.save({ ...photo, bytes: new Uint8Array(40) }), (err) => err instanceof AppError && err.serverMessage === 'PHOTO_INVALID')

  await wakePhotos()
  online = true
  useIn(ID)
  await wakePhotos()
  await settled()
  assert.equal(image(ID, 'thumb'), 'thumb.webp')
  assert.equal(image(ID, 'full'), 'thumb.webp')
  await settled()
  assert.equal(image(ID, 'full'), 'full.webp')
  assert.equal(await ownPhotos()!.enabled(), true)

  stop()
  unsubscribe()
  assert.equal(ownPhotos(), null)
})
