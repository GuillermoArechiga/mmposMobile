// COPY of mmPosApp/src/main/db/services/user/userSync.js (npm run engine). Do not edit here.
import { addToOutbox } from '../serviceUtils.js'

// passwordHash, pinHash, rfidCode are stripped from general update payloads.
// Credential changes use addCredentialToOutbox() so they get their own outbox
// slot and never collide with (or get overwritten by) a concurrent field update.
export function toSyncPayload(user) {
  const rest = { ...user }
  delete rest.passwordHash
  delete rest.pinHash
  delete rest.rfidCode
  delete rest.language
  return rest
}

export function addCredentialToOutbox(userId, fields) {
  addToOutbox('user', 'UPDATE', { id: userId, ...fields }, { slotKey: `user-credential:${userId}` })
}
