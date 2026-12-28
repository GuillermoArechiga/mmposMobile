import { ImageManipulator, SaveFormat } from 'expo-image-manipulator'
import { getDocumentAsync } from 'expo-document-picker'
import { launchImageLibraryAsync } from 'expo-image-picker'
import { LOGO_MAX_FILE_BYTES, LOGO_WORK_SIZE, LogoError, logoFromPixels } from '@/engine/ticketLogoImage'
import { pngPixels } from '../domain/pngPixels'

export type LogoSource = 'photos' | 'files'
export type ChosenPicture = { uri: string; size: number | null }

const fromBase64 = (text: string) => Uint8Array.from(atob(text), (char) => char.charCodeAt(0))

export const ticketLogoService = {
  /** The picture the user picks, or null if they change their mind. The system's own pickers need no permission. */
  async choose(source: LogoSource): Promise<ChosenPicture | null> {
    if (source === 'photos') {
      const picked = await launchImageLibraryAsync({ mediaTypes: 'images' })
      return picked.canceled ? null : { uri: picked.assets[0].uri, size: picked.assets[0].fileSize ?? null }
    }
    const picked = await getDocumentAsync({ type: 'image/*' })
    return picked.canceled ? null : { uri: picked.assets[0].uri, size: picked.assets[0].size ?? null }
  },

  /** Any picture the phone can open → the logo as it prints. Throws a LogoError when it can't be one. */
  async convert({ uri, size }: ChosenPicture): Promise<string> {
    if (size !== null && size > LOGO_MAX_FILE_BYTES) throw new LogoError('logoTooBig')
    let pixels
    try {
      // Shrunk while it is opened: a large photo would not fit in the memory of a small phone.
      const picture = await ImageManipulator.manipulate(uri, { maxWidth: LOGO_WORK_SIZE, maxHeight: LOGO_WORK_SIZE }).renderAsync()
      const { base64 } = await picture.saveAsync({ format: SaveFormat.PNG, base64: true })
      pixels = pngPixels(fromBase64(base64 ?? ''))
    } catch {
      throw new LogoError('logoFailed')
    }
    return logoFromPixels(pixels)
  }
}
