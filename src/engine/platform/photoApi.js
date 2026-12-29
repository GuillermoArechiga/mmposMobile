import { platform } from './platform.js'

const server = () => platform().photos.server

/** Photos on the server through the app's connection, which signs itself in (features/mainPos/services/photoServer.ts). */
export const photoApi = {
  canUpload: () => server().canUpload(),
  isEnabled: async () => server().isEnabled(),
  upload: async (photoId, bytes, type) => server().upload(photoId, bytes, type),
  download: async (photoId, size) => server().download(photoId, size)
}
