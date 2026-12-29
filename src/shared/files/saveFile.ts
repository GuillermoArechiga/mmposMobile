import { Platform, Share } from 'react-native'
import { Directory, File, Paths } from 'expo-file-system'

const canceled = (err: unknown) => (err as { code?: string } | null)?.code === 'ERR_PICKER_CANCELLED'

/** The desktop's "save as": Android asks for the folder; iOS opens its sheet (save to Files, send, print). */
export async function saveFile(name: string, bytes: Uint8Array, mimeType: string): Promise<void> {
  if (Platform.OS === 'android') {
    const folder = await Directory.pickDirectoryAsync().catch((err: unknown) => {
      if (canceled(err)) return null
      throw err
    })
    await folder?.createFile(name, mimeType).write(bytes)
    return
  }
  const file = new File(Paths.cache, name)
  await file.write(bytes)
  await Share.share({ url: file.uri })
}
