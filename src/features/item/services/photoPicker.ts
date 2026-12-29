import * as Crypto from 'expo-crypto'
import { ImageManipulator, SaveFormat, type ImageRef } from 'expo-image-manipulator'
import { launchCameraAsync, launchImageLibraryAsync, requestCameraPermissionsAsync, type ImagePickerResult } from 'expo-image-picker'
import type { ReadyPhoto } from '@/shared/photo/photoPlace'
import { PHOTO_MAX_FILE_BYTES, PHOTO_UPLOAD_SIZE, PhotoError } from '../domain/photoUpload'

export type PhotoOrigin = 'camera' | 'gallery'
export type PickedPhoto = { uri: string; size: number | null }

const QUALITY = 0.9
const fromBase64 = (text: string) => Uint8Array.from(atob(text), (char) => char.charCodeAt(0))

async function encoded(picture: ImageRef, format: SaveFormat.WEBP | SaveFormat.JPEG) {
  const { uri, base64 } = await picture.saveAsync({ format, compress: QUALITY, base64: true })
  if (!base64) throw new PhotoError('notPicture')
  return { uri, bytes: fromBase64(base64) }
}

export const photoPicker = {
  /** The picture taken or chosen, or null if they change their mind. Only the camera needs a permission, asked here. */
  async choose(origin: PhotoOrigin): Promise<PickedPhoto | null> {
    let picked: ImagePickerResult
    if (origin === 'camera') {
      const permission = await requestCameraPermissionsAsync()
      if (!permission.granted) throw new PhotoError('cameraDenied')
      try {
        picked = await launchCameraAsync({ mediaTypes: 'images' })
      } catch {
        throw new PhotoError('cameraUnavailable')
      }
    } else picked = await launchImageLibraryAsync({ mediaTypes: 'images' })
    return picked.canceled ? null : { uri: picked.assets[0].uri, size: picked.assets[0].fileSize ?? null }
  },

  /** Any picture the phone can open → small enough to upload, with its new id. */
  async prepare({ uri, size }: PickedPhoto): Promise<ReadyPhoto> {
    if (size !== null && size > PHOTO_MAX_FILE_BYTES) throw new PhotoError('tooBig')
    // Shrunk while it is opened (a large photo would not fit in the memory of a small phone) and never enlarged.
    const picture = await ImageManipulator.manipulate(uri, { maxWidth: PHOTO_UPLOAD_SIZE, maxHeight: PHOTO_UPLOAD_SIZE }).renderAsync()
    const id = Crypto.randomUUID().toLowerCase()
    try {
      return { id, type: 'image/webp', ...(await encoded(picture, SaveFormat.WEBP)) }
    } catch {
      return { id, type: 'image/jpeg', ...(await encoded(picture, SaveFormat.JPEG)) }
    }
  }
}
