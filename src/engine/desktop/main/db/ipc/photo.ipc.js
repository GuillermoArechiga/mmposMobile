// COPY of mmPosApp/src/main/db/ipc/photo.ipc.js (npm run engine). Do not edit here.
import { ipcMain } from '../../../../platform/electron.js'
import { photosEnabled, savePhoto } from '../../lib/photos/photoManager.js'

export function registerPhotoIPC() {
  // Not available to linked devices (stationChannels.js), like creating and editing products from a computer.
  ipcMain.handle('photo:save', (_, input) => savePhoto(input))

  ipcMain.handle('photo:status', async () => ({ success: true, enabled: await photosEnabled() }))
}
