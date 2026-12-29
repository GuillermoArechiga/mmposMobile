/** The desktop's photo files (its photoStore.js) in the location's folder on this phone. */
import { platform } from './platform.js'

export const PHOTO_DISK_FULL = 'PHOTO_DISK_FULL'
const PARTIAL = '.part'
let parts = 0

const files = () => platform().photos.files

function checked(name) {
  if (!name || name.startsWith('.') || /[/\\]/.test(name)) throw new Error('Invalid photo file name')
  return name
}

export const photoStore = {
  /** The file's bytes, or null when it is not there. */
  read: async (name) => files().read(checked(name)),

  /** All or nothing: a reader never sees half a file. Throws PHOTO_DISK_FULL when there is no room. */
  async write(name, bytes) {
    // The same folder until the end, whatever is opened meanwhile.
    const folder = files()
    const partial = `${checked(name)}.${Date.now()}-${++parts}${PARTIAL}`
    try {
      await folder.write(partial, bytes)
      await folder.rename(partial, name)
    } catch (err) {
      await folder.remove(partial).catch(() => {})
      throw folder.hasRoomFor(bytes.length) ? err : new Error(PHOTO_DISK_FULL)
    }
  },

  remove: async (name) => files().remove(checked(name)),

  /** `[{ name, modifiedAt }]`, times in ms. */
  list: async () => files().list(),

  removeAll: async () => files().removeAll()
}
