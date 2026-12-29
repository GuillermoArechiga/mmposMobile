/**
 * Where product photos come from and go to. Every screen shows and saves photos through a place, so a new one (this
 * device being the main) is added here and no screen changes. The contract is mmPosBackend/docs/product-photos-contract.md.
 */
export type PhotoSize = 'thumb' | 'full'

/** What expo-image needs to show one. `memory` never reaches the phone's storage. */
export type PhotoImage = { uri: string; headers?: Record<string, string>; cachePolicy: 'memory' | 'memory-disk' }

export type PhotoSource = {
  /** Null when this place cannot show it (then the screen looks as it does without a photo). */
  image: (photoId: string, size: PhotoSize) => PhotoImage | null
}

/** A picture ready to be saved: already small, with an id of its own. */
export type ReadyPhoto = { id: string; uri: string; bytes: Uint8Array; type: 'image/webp' | 'image/jpeg' }

/** A place that also takes new photos. */
export type PhotoPlace = PhotoSource & {
  /** Whether forms offer to add photos. */
  enabled: () => Promise<boolean>
  /** The id it is saved with, for the product: the main gives it its own. Sending the same one twice is harmless. */
  save: (photo: ReadyPhoto) => Promise<string>
}

/** The main serves photos to linked devices from this LAN API version. */
export const PHOTOS_MIN_API_VERSION = 8

const PHOTO_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

export const isPhotoId = (value: string): boolean => PHOTO_ID.test(value)

const photoPath = (photoId: string, size: PhotoSize): string | null => (isPhotoId(photoId) ? `/photos/${photoId}/${size}.webp` : null)

/** The cloud's copy: public to whoever has the id and never changes, so it may stay on disk. */
export function cloudPhotoImage(apiUrl: string, photoId: string, size: PhotoSize): PhotoImage | null {
  const path = photoPath(photoId, size)
  return path ? { uri: `${apiUrl}${path}`, cachePolicy: 'memory-disk' } : null
}

/** The main's copy, asked for as a linked device. Kept in memory only: linked modes store no business data. */
export function lanPhotoImage(link: { url: string; token: string }, photoId: string, size: PhotoSize): PhotoImage | null {
  const path = photoPath(photoId, size)
  return path ? { uri: `${link.url}${path}`, headers: { 'x-local-token': link.token }, cachePolicy: 'memory' } : null
}

/** A variation without a photo shows its product's. */
export const photoOf = (item: { photoId: string | null }, variation?: { photoId: string | null } | null): string | null => variation?.photoId ?? item.photoId

let own: PhotoPlace | null = null
const listeners = new Set<() => void>()

/** While this device is itself the main, its own files answer (the photos' `answerHere`, shared/lan/rpc.ts). Null to stop. */
export function photosHere(place: PhotoPlace | null): void {
  own = place
  listeners.forEach((listener) => listener())
}

export const ownPhotos = (): PhotoPlace | null => own

export function onOwnPhotos(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
