import { z } from 'zod'
import type { PhotoServer } from '../../../engine/engine.js'
import { SyncServerUnavailableError } from '../../../engine/platform/restClient.js'
import type { createRestClient } from '../../../shared/api/restClient.ts'
import { flag } from '../../../shared/api/schema.ts'
import { engineError } from './engineError.ts'

const statusSchema = z.object({ enabled: flag })
const savedSchema = z.object({ success: z.literal(true) })

/** A phone's upload on a slow connection. */
const UPLOAD_TIMEOUT_MS = 60_000

type Deps = Pick<ReturnType<typeof createRestClient>, 'request' | 'download'> & { canUpload: () => boolean }

/** The server's side of a main's photos, as the engine asks for it (the desktop's photoApi.js). It decides by `status`. */
export function createPhotoServer({ request, download, canUpload }: Deps): PhotoServer {
  return {
    canUpload,
    async isEnabled() {
      try {
        return (await request({ path: '/photos/status', schema: statusSchema })).enabled
      } catch (err) {
        const error = engineError(err)
        // A server from before photos.
        if (error.status === 404) return false
        throw error
      }
    },
    async upload(photoId, bytes, type) {
      try {
        await request({ path: `/photos/${photoId}`, method: 'POST', bytes: { data: bytes, type }, schema: savedSchema, timeoutMs: UPLOAD_TIMEOUT_MS })
      } catch (err) {
        const error = engineError(err)
        throw Object.assign(error, { offline: error instanceof SyncServerUnavailableError })
      }
    },
    async download(photoId, size) {
      try {
        return await download(`/photos/${photoId}/${size}.webp`)
      } catch (err) {
        throw new SyncServerUnavailableError(engineError(err).message)
      }
    }
  }
}
