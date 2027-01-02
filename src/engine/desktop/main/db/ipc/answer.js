// COPY of mmPosApp/src/main/db/ipc/answer.js (npm run engine). Do not edit here.
import { ipcMain } from '../../../../platform/electron.js'

/** Answers a request from the screens. What goes wrong is logged here and reaches the screen as its message. */
export function answer(channel, handler) {
  ipcMain.handle(channel, async (...args) => {
    try {
      return await handler(...args)
    } catch (err) {
      console.error(`${channel} error`, err)
      throw new Error(err.message)
    }
  })
}
