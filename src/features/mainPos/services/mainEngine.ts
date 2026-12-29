import { requireOptionalNativeModule } from 'expo'
import * as Crypto from 'expo-crypto'
import * as SecureStore from 'expo-secure-store'
import * as SQLite from 'expo-sqlite'
import { z } from 'zod'
import { AppError } from '../../../shared/api/errors.ts'
import { answerQueriesHere, gql } from '../../../shared/api/gql.ts'
import { rest } from '../../../shared/api/rest.ts'
import { answerHere } from '../../../shared/lan/rpc.ts'
import { useStaffSession } from '../../../shared/lan/staffSession.ts'
import { memoryCache } from '../../../shared/query/memoryCache.ts'
import { bindDevice, clearForResync, closeEngine, engineStatus, openEngine, syncAll, takeSyncWarnings, uploadPending, type EngineRequest, type EngineSqlite } from '../../../engine/engine.js'
import { isPairingPinWaiting, linkedDevices, PAIRING_PIN_MS, showToCustomer, startHosting, stopHosting } from '../../../engine/hosting.js'
import { answersOperation } from '../../../engine/admin.js'
import {
  askAdmin,
  callPos,
  forgetPrintProblems,
  hasOpenShift,
  keepStaffSession,
  onPosChange,
  onPrintProblems,
  posState,
  printProblems,
  resetForgottenPin,
  retryPrints,
  STAFF_SESSION_IDLE_MS
} from '../../../engine/pos.js'
import { forgetPhotos, onPhotoAvailable, photosEnabled, readPhoto, savePhoto, startPhotos } from '../../../engine/photos.js'
import { useAuthStore } from '../../auth/store/useAuthStore.ts'
import { maySync, type ClaimedMain } from '../domain/mainClaim.ts'
import { engineError } from './engineError.ts'
import { createListen, type LanServerNative } from './lanServer.ts'
import { createLocalAnswers, createLocalClient } from './localClient.ts'
import { deviceIdentifier } from './mainService.ts'
import { showOwnPhotos } from './ownPhotos.ts'
import { photoFiles } from './photoFiles.ts'
import { createPhotoServer } from './photoServer.ts'
import { sendToPrinter } from './printerSocket.ts'

const KEY = 'mmpos.main.dbkey'
const KEYCHAIN = {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY
}
/** A first download carries the whole catalog and every stock movement. */
const SYNC_TIMEOUT_MS = 120_000

/** Null on Android and in a build made before the module: that device cannot be other devices' main. */
const lanServer = requireOptionalNativeModule<LanServerNative>('LanServer')

const onStaffLocked = () => useStaffSession.getState().end('main')
const localClient = createLocalClient({ callPos, posState, onStaffLocked })
const localAnswers = createLocalAnswers({
  answers: answersOperation,
  askAdmin,
  onStaffLocked
})

let native: SQLite.SQLiteDatabase | null = null
let hidePhotos: (() => void) | null = null

/** Is SQLCipher built in? (app.config.js adds it to builds that offer the main POS.) */
function canEncrypt(): boolean {
  const probe = SQLite.openDatabaseSync(':memory:', { useNewConnection: true })
  try {
    return Boolean(probe.getFirstSync('PRAGMA cipher_version'))
  } finally {
    probe.closeSync()
  }
}

// One file per location, so another location's data can never be opened by mistake.
const fileName = (claimed: ClaimedMain, encrypted: boolean) => `mmpos-main-${claimed.locationId}${encrypted ? '' : '-plain'}.db`

async function databaseKey(): Promise<string> {
  const stored = await SecureStore.getItemAsync(KEY, KEYCHAIN)
  if (stored) return stored
  const created = Array.from(Crypto.getRandomBytes(32), (byte) => byte.toString(16).padStart(2, '0')).join('')
  await SecureStore.setItemAsync(KEY, created, KEYCHAIN)
  return created
}

function connection(db: SQLite.SQLiteDatabase): EngineSqlite {
  type Params = SQLite.SQLiteBindParams
  return {
    exec: (sql) => db.execSync(sql),
    run: (sql, params) => ({
      changes: db.runSync(sql, params as Params).changes
    }),
    get: (sql, params) => db.getFirstSync(sql, params as Params),
    all: (sql, params) => db.getAllSync(sql, params as Params)
  }
}

/** The engine reads failures the way the desktop's restClient reports them: the server's code as the message. */
async function restRequest({ path, method, body }: EngineRequest): Promise<unknown> {
  try {
    return await rest.request({
      path,
      method,
      body,
      timeoutMs: SYNC_TIMEOUT_MS,
      schema: { safeParse: (data) => ({ success: true, data }) }
    })
  } catch (err) {
    throw engineError(err)
  }
}

/** From here on the sales screens read and write this device's database; nothing another main answered stays. */
function sellHere(here: boolean) {
  answerHere(here ? localClient : null)
  answerQueriesHere(here ? localAnswers : null)
  useStaffSession.getState().end('user')
  memoryCache.clear()
}

/** Answering the devices linked to this main. failed: tried again by useHosting. */
export type HostingState = 'off' | 'on' | 'failed' | 'unsupported'
let hostingState: HostingState = lanServer ? 'off' : 'unsupported'
const hostingListeners = new Set<() => void>()
function setHosting(state: HostingState) {
  if (hostingState === state || !lanServer) return
  hostingState = state
  hostingListeners.forEach((listener) => listener())
}

const hosting = {
  start() {
    if (!native || !lanServer || hostingState === 'on') return
    setHosting('on')
    startHosting({
      onFailed: (reason) => {
        console.warn('Linked devices cannot reach this main:', reason)
        setHosting('failed')
      }
    })
  },
  stop() {
    stopHosting()
    setHosting('off')
  },
  state: () => hostingState,
  onChange(listener: () => void) {
    hostingListeners.add(listener)
    return () => void hostingListeners.delete(listener)
  },
  devices: linkedDevices,
  isPinWaiting: isPairingPinWaiting,
  pinLifeMs: PAIRING_PIN_MS,
  showToCustomer,
  qrCode: (text: string) => lanServer?.qrCode(text) ?? null
}

function close() {
  hosting.stop()
  hidePhotos?.()
  hidePhotos = null
  sellHere(false)
  closeEngine()
  native?.closeSync()
  native = null
}

/** This device's own database for the location it is the main of, on the desktop's engine. */
export const mainEngine = {
  async open(claimed: ClaimedMain): Promise<void> {
    if (native) return
    const encrypted = canEncrypt()
    // Sales, prices and staff PIN hashes: never written in the clear outside a development build.
    if (!encrypted && !__DEV__) throw new Error('This build cannot encrypt the database')
    const key = await databaseKey()
    const identifier = await deviceIdentifier(claimed.businessId)
    const db = SQLite.openDatabaseSync(fileName(claimed, encrypted), {
      useNewConnection: true
    })
    native = db
    const files = photoFiles(claimed)
    try {
      if (encrypted) db.execSync(`PRAGMA key = "x'${key}'"`)
      // FULL: a charged sale is on disk before the screen says so, even if the battery dies right after.
      db.execSync('PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL; PRAGMA busy_timeout = 5000')
      openEngine({
        deviceIdentifier: identifier,
        sqlite: connection(db),
        randomUUID: () => Crypto.randomUUID(),
        randomBytes: (length) => Crypto.getRandomBytes(length),
        sha256: (text) => Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, text),
        restRequest,
        graphql: ({ query, variables }) => gql.request(query, variables, { schema: z.unknown() }),
        // Never asked for without the module: hosting.start() stops before.
        listen: lanServer ? createListen(lanServer) : () => () => {},
        sendToPrinter,
        photos: {
          files,
          server: createPhotoServer({
            ...rest,
            canUpload: () => maySync(claimed, useAuthStore.getState())
          })
        }
      })
      sellHere(true)
      hidePhotos = showOwnPhotos({
        uriOf: files.uriOf,
        enabled: photosEnabled,
        save: savePhoto,
        read: readPhoto,
        onAvailable: onPhotoAvailable
      })
      startPhotos()
    } catch (err) {
      close()
      throw err
    }
  },
  status: engineStatus,
  onChange: onPosChange,
  hosting,
  /** What did not print: which printers, and printing it again or forgetting it. */
  printing: {
    problems: printProblems,
    onChange: onPrintProblems,
    retry: retryPrints,
    forget: forgetPrintProblems
  },
  /** Only after the server accepted that administrator's password (useMainPosStore.confirmPassword), or their face or fingerprint if they turned it on. */
  async resetForgottenPin(userId: string, pin: string): Promise<void> {
    try {
      await resetForgottenPin(userId, pin)
    } catch (err) {
      throw new AppError('VALIDATION', 'resetForgottenPin', err instanceof Error ? err.message : String(err))
    }
  },
  staffIdleMs: STAFF_SESSION_IDLE_MS,
  keepStaffSession,
  syncAll,
  takeSyncWarnings,
  uploadPending,
  clearForResync,
  hasOpenShift: ({ locationId }: ClaimedMain) => hasOpenShift(locationId),
  bind: ({ businessId, locationId, posType }: ClaimedMain) => bindDevice({ businessId, locationId, posType }),

  /** Removes the location's data, its photos and its key from this device. */
  async wipe(claimed: ClaimedMain): Promise<void> {
    if (native) {
      await forgetPhotos()
      close()
    }
    // Also when its database could not be opened.
    await photoFiles(claimed)
      .removeAll()
      .catch((err) => console.warn('Could not delete the photos:', err instanceof Error ? err.message : err))
    for (const encrypted of [true, false]) {
      try {
        SQLite.deleteDatabaseSync(fileName(claimed, encrypted))
      } catch {
        // it was never created
      }
    }
    await SecureStore.deleteItemAsync(KEY, KEYCHAIN)
  }
}
