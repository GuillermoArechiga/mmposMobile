import { useMemo, useSyncExternalStore } from 'react'
import { Image } from 'expo-image'
import { z } from 'zod'
import { toAppError } from '../api/errors.ts'
import { rest } from '../api/rest.ts'
import { flag } from '../api/schema.ts'
import { API_URL } from '../config/env.ts'
import { peekLink, useLinkStore } from '../lan/linkStore.ts'
import { isAnsweredHere } from '../lan/rpc.ts'
import { registerResettableStore } from '../store/resettable.ts'
import { cloudPhotoImage, lanPhotoImage, onOwnPhotos, ownPhotos, PHOTOS_MIN_API_VERSION, type PhotoPlace, type PhotoSource } from './photoPlace.ts'
import { useMenuPhotosStore } from './useMenuPhotosStore.ts'

const statusSchema = z.object({ enabled: flag })
const savedSchema = z.object({ success: z.literal(true) })

/** A phone's upload on a slow connection. */
const UPLOAD_TIMEOUT_MS = 60_000

const cloudPhotos: PhotoPlace = {
  image: (photoId, size) => cloudPhotoImage(API_URL, photoId, size),
  async enabled() {
    try {
      return (await rest.request({ path: '/photos/status', schema: statusSchema })).enabled
    } catch (err) {
      const error = toAppError(err)
      if (error.isConnectivity) throw error
      // A server from before photos.
      return false
    }
  },
  async save({ id, bytes, type }) {
    await rest.request({ path: `/photos/${id}`, method: 'POST', bytes: { data: bytes, type }, schema: savedSchema, timeoutMs: UPLOAD_TIMEOUT_MS })
    return id
  }
}

/** Where the product forms and lists read and save photos: the cloud, unless this device's own files answer. */
export function useFormPhotos(): PhotoPlace {
  return useSyncExternalStore(onOwnPhotos, ownPhotos) ?? cloudPhotos
}

/**
 * Where the selling screens read photos: the linked main, or this device while it is the main. Null when they are not
 * shown: turned off on this device, or a main older than photos.
 */
export function useMenuPhotos(): PhotoSource | null {
  const show = useMenuPhotosStore((s) => s.show)
  const own = useSyncExternalStore(onOwnPhotos, ownPhotos)
  const mainUrl = useLinkStore((s) => (s.status === 'linked' && !isAnsweredHere() && (s.apiVersion ?? 0) >= PHOTOS_MIN_API_VERSION ? s.url : null))
  const linked = useMemo<PhotoSource | null>(() => {
    if (!mainUrl) return null
    return {
      image(photoId, size) {
        const link = peekLink()
        return link ? lanPhotoImage({ ...link, url: mainUrl }, photoId, size) : null
      }
    }
  }, [mainUrl])
  return show ? (own ?? linked) : null
}

// Unlinking or signing out leaves no photo of that business behind.
registerResettableStore(() => {
  void Image.clearMemoryCache()
  void Image.clearDiskCache()
})
