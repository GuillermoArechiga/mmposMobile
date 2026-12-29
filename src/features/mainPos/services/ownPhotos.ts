import { AppError } from '../../../shared/api/errors.ts'
import { isPhotoId, photosHere, type PhotoPlace, type ReadyPhoto } from '../../../shared/photo/photoPlace.ts'

type Deps = {
  /** Where a file of this device is, or null when it is not there. */
  uriOf: (name: string) => string | null
  enabled: () => Promise<boolean>
  save: (input: { bytes: Uint8Array }) => Promise<{ success: true; photoId: string } | { success: false; message: string }>
  read: (photoId: string, size: 'full') => Promise<unknown>
  onAvailable: (listener: (photoId: string) => void) => () => void
}

/** A first download brings hundreds: the screens look again once for many. */
const SETTLE_MS = 300
/** A large photo that could not be downloaded is not asked for again on every repaint. */
const ASK_AGAIN_MS = 60_000

/** This device's photos on its own screens while it is the main. Returns how to stop. */
export function showOwnPhotos({ uriOf, enabled, save, read, onAvailable }: Deps): () => void {
  const saved = new WeakMap<ReadyPhoto, string>()
  const askedAt = new Map<string, number>()
  let timer: ReturnType<typeof setTimeout> | null = null
  let stopped = false

  const place: PhotoPlace = {
    // The engine's file names (its photoManager.js): what the server made, or the picture as it was chosen here.
    image(photoId, size) {
      if (!isPhotoId(photoId)) return null
      const find = (name: string) => uriOf(`${photoId}.${name}`)
      let uri = find(`${size}.webp`) ?? find('original')
      if (!uri && size === 'full') {
        askForFull(photoId)
        // The small one meanwhile.
        uri = find('thumb.webp')
      }
      return uri ? { uri, cachePolicy: 'memory' } : null
    },
    enabled,
    async save(photo) {
      const known = saved.get(photo)
      if (known) return known
      const result = await save({ bytes: photo.bytes })
      if (!result.success) throw new AppError('VALIDATION', 'savePhoto', result.message)
      saved.set(photo, result.photoId)
      return result.photoId
    }
  }

  // Another object: that is how the screens know they have to look again.
  const refresh = () => {
    if (stopped) return
    timer ??= setTimeout(() => {
      timer = null
      photosHere({ ...place })
    }, SETTLE_MS)
  }

  function askForFull(photoId: string) {
    if (stopped || Date.now() - (askedAt.get(photoId) ?? 0) < ASK_AGAIN_MS) return
    askedAt.set(photoId, Date.now())
    read(photoId, 'full').then(
      (photo) => {
        if (photo) refresh()
      },
      () => {}
    )
  }

  const unsubscribe = onAvailable(refresh)
  photosHere(place)
  return () => {
    stopped = true
    if (timer) clearTimeout(timer)
    unsubscribe()
    photosHere(null)
  }
}
