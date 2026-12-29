import { Platform } from 'react-native'
import * as SecureStore from 'expo-secure-store'

const KEY = 'pinRecoveryOwner'
/**
 * Only the faces and fingerprints saved when it was written open it: never the phone's passcode, and not one added
 * later by somebody who knows the passcode (both systems then make it unreadable).
 */
const locked = (prompt: string): SecureStore.SecureStoreOptions => ({
  keychainService: 'pin-recovery',
  requireAuthentication: true,
  authenticationPrompt: prompt,
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY
})

/** Whether this phone has a face or a fingerprint saved. */
export function hasBiometrics(): boolean {
  try {
    return SecureStore.canUseBiometricAuthentication()
  } catch {
    return false
  }
}

/** Asks for the face or fingerprint. True when it is accepted and `userId` is who turned it on. */
export async function confirmOwner(userId: string, prompt: string): Promise<boolean> {
  try {
    return (await SecureStore.getItemAsync(KEY, locked(prompt))) === userId
  } catch {
    return false
  }
}

/** Ties the recovery to this administrator, once their face or fingerprint is accepted. */
export async function rememberOwner(userId: string, prompt: string): Promise<boolean> {
  try {
    await SecureStore.deleteItemAsync(KEY, locked(prompt))
    await SecureStore.setItemAsync(KEY, userId, locked(prompt))
  } catch {
    return false
  }
  // Android asks on writing; iOS only on reading.
  return Platform.OS === 'android' || confirmOwner(userId, prompt)
}
