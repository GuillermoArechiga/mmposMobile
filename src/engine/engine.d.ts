/** Types for engine.js. The copied desktop engine is plain JavaScript; the app only sees what is declared here. */
export type EngineSqlite = {
  exec: (sql: string) => void
  run: (sql: string, params: unknown) => { changes: number }
  get: (sql: string, params: unknown) => unknown
  all: (sql: string, params: unknown) => unknown[]
}
export type EngineRequest = { path: string; method?: 'GET' | 'POST'; body?: Record<string, unknown> }
/** One device connected to this one. The engine sets `onData` and `onClose` as it receives it. */
export type LanConnection = {
  /** This device's address on that connection. */
  localAddress: string
  write: (bytes: Uint8Array) => void
  close: () => void
  onData: (bytes: Uint8Array) => void
  onClose: () => void
}
/** The folder of this location's photos. Names are plain file names. */
export type PhotoFiles = {
  /** Null when it is not there. */
  read: (name: string) => Promise<Uint8Array | null>
  write: (name: string, bytes: Uint8Array) => Promise<void>
  /** Takes the place of `to` if it exists. */
  rename: (from: string, to: string) => Promise<void>
  /** Nothing happens when it is not there. */
  remove: (name: string) => Promise<void>
  /** Times in ms. */
  list: () => Promise<{ name: string; modifiedAt: number }[]>
  removeAll: () => Promise<void>
  hasRoomFor: (size: number) => boolean
}
export type PhotoServer = {
  /** Is there a session that may send this location's photos? */
  canUpload: () => boolean
  isEnabled: () => Promise<boolean>
  /** Throws an Error with the answer's `status` and its code as the message; `offline` is true when nobody answered. */
  upload: (photoId: string, bytes: Uint8Array, type: string) => Promise<void>
  /** Null when the server does not have it; throws when it cannot be asked. */
  download: (photoId: string, size: 'thumb' | 'full') => Promise<Uint8Array | null>
}
export type EnginePlatform = {
  sqlite: EngineSqlite
  randomUUID: () => string
  randomBytes: (length: number) => Uint8Array
  sha256: (text: string) => Promise<string>
  /** Throws SyncServerUnavailableError without a connection, or an Error with the server's code as its message. */
  restRequest: (input: EngineRequest) => Promise<unknown>
  graphql: (input: { query: string; variables: Record<string, unknown> }) => Promise<unknown>
  /** Accepts connections on `port` of every network this device is on, until the returned function is called. */
  listen: (input: { port: number; onConnection: (connection: LanConnection) => void; onFailed: (reason: string) => void }) => () => void
  /** Resolves once the printer took every byte. */
  sendToPrinter: (input: { address: string; port: number; bytes: Uint8Array }) => Promise<void>
  /** Only tests that have nothing to do with photos leave it out. */
  photos?: { files: PhotoFiles; server: PhotoServer }
}
export type EngineStatus = {
  /** Everything needed to sell has been downloaded at least once. */
  downloaded: boolean
  /** Changes and photos only this device has. */
  pending: number
  /** Of those, the ones the server keeps rejecting. */
  blocked: number
  items: number
  staff: number
  businessName: string | null
  currency: string | null
  /** Set once the subscription and its grace days are over: the main stops selling. */
  subscriptionEnded: 'expired' | 'canceled' | null
  subscription: { expiresAt: string | null; daysLeft: number | null; inGracePeriod: boolean } | null
}

export const HISTORY_DAYS: number
export function openEngine(input: EnginePlatform & { deviceIdentifier: string }): void
export function closeEngine(): void
export function syncAll(options?: { onTable?: (index: number, total: number) => void }): Promise<string[]>
/** The server kept a product without its code, because another one already has it. */
export type SyncWarning = { field: 'sku' | 'barcode'; code: string; ownerName?: string | null; itemName?: string | null }
export function takeSyncWarnings(): SyncWarning[]
export function uploadPending(): Promise<number>
/** Clears the business's data to download it again; more than 0 = changes not sent yet, so nothing was cleared. */
export function clearForResync(): Promise<number>
export function bindDevice(input: { businessId: string | null; locationId: string; posType: 'RETAIL' | 'RESTAURANT' }): Promise<void>
export function engineStatus(): EngineStatus

type Row = Record<string, unknown> & { id: string }
export const orders: {
  createOrder: (input: { locationId: string; shiftId: string; userId: string; tableId: string | null }) => Promise<Row>
  addItem: (input: { orderId: string; itemId: string; variationId: string | null; unitPrice: number; quantity: number; modifiers: unknown[]; userId: string }) => Promise<Row>
  removeItem: (id: string, actor: { userId: string }) => Promise<Row>
  addPayment: (input: { orderId: string; method: string; amount: number; userId: string }) => Promise<Row>
  getById: (id: string) => Promise<Row>
}
export const shifts: {
  openShift: (input: { locationId: string; userId: string; openingCash: number }) => Promise<Row>
  getActive: (input: { locationId: string }) => Promise<Row | null>
  closeShift: (input: { shiftId: string; userId: string; closingCash: number }) => Promise<Row>
}
