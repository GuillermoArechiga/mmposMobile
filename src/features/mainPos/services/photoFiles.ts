import { Directory, File, Paths } from 'expo-file-system'
import type { PhotoFiles } from '../../../engine/engine.js'
import type { ClaimedMain } from '../domain/mainClaim.ts'

/** Below this, a phone starts failing in other ways too. */
const SPARE_BYTES = 1024 * 1024

/**
 * The photos of the location this device is the main of, in a folder of its own, like its database. In the documents
 * and not in the cache, which the system may empty: a picture may still have to be uploaded.
 */
export function photoFiles({ locationId }: ClaimedMain): PhotoFiles & { uriOf: (name: string) => string | null } {
  const folder = new Directory(Paths.document, `mmpos-main-${locationId}-photos`)
  const at = (name: string) => new File(folder, name)
  return {
    uriOf(name) {
      const file = at(name)
      return file.exists ? file.uri : null
    },
    async read(name) {
      const file = at(name)
      return file.exists ? file.bytes() : null
    },
    async write(name, bytes) {
      folder.create({ intermediates: true, idempotent: true })
      const file = at(name)
      // A piece of a larger buffer is copied, so that only that piece is written.
      await file.write(bytes.byteLength === bytes.buffer.byteLength ? bytes : bytes.slice())
      if (file.size !== bytes.length) throw new Error('The photo was not written whole')
    },
    rename: (from, to) => at(from).move(at(to), { overwrite: true }),
    async remove(name) {
      const file = at(name)
      if (file.exists) file.delete()
    },
    async list() {
      if (!folder.exists) return []
      // Without a date it counts as new: old files nothing uses are deleted.
      return folder.list().flatMap((file) => (file instanceof File ? [{ name: file.name, modifiedAt: file.lastModified ?? Date.now() }] : []))
    },
    async removeAll() {
      if (folder.exists) folder.delete()
    },
    hasRoomFor: (size) => Paths.availableDiskSpace > size + SPARE_BYTES
  }
}
